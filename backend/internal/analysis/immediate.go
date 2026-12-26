package analysis

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file runs an immediate analysis and « Relancer » (analyze-and-retry, design D1 to D4,
// D8, D9, D11, D12): one item sent at once by a direct call to the Messages API, at the
// standard price, with the request the nightly batch would carry for it, its answer applied by
// the code of a result line; or an item put back in the nightly queue, without any call.

const (
	// DirectAnalysisTimeout bounds an immediate analysis once it holds the pass: the step of a reel
	// (ReelTimeout) and what it may run past it (reelOverrun), then request building, image copy,
	// call and writes (design D9, reel-images D8). The call keeps its whole DirectCallTimeout.
	DirectAnalysisTimeout = ReelTimeout + reelOverrun + DirectCallTimeout
	// reelOverrun is what the step of a reel may run past its bound: every step of it starts only
	// when its whole time remains, but a write after an answer has its 10 s (writeTimeout), and a
	// child ends after its context.
	reelOverrun = 15 * time.Second
	// DirectCallTimeout bounds the direct call itself, under the transport's response header
	// timeout, which a non-streaming answer waits for whole (design D9).
	DirectCallTimeout = 3 * time.Minute
	// MaxMessageBody bounds the body of a direct call: the Messages API's request size limit,
	// 128 MB (https://platform.claude.com/docs/en/api/errors, read on 2026-11-30; design D4).
	MaxMessageBody int64 = 128_000_000
	// directCallReserve is the time an immediate analysis must have left to make another call, the
	// one that asks a rejected answer again or the second pass (haiku-5-5 design D8, D11).
	directCallReserve = 90 * time.Second
	// invalidRequestType is the only error type of a refused call that counts an attempt: the
	// request is the item's fault (design D10).
	invalidRequestType = "invalid_request_error"
)

// Refusals of an immediate analysis and of « Relancer », one per problem type of the contract
// (design D1). An unknown, deleted or another user's item answers an error wrapping
// store.ErrNotFound.
var (
	// ErrPrivate: the item is private; it is never sent nor reanalysed (RG-12, RG-14).
	ErrPrivate = errors.New("the item is private")
	// ErrLinkOnly: the site of the item refuses the AI; it is never sent either (RG-112, RG-125).
	ErrLinkOnly = errors.New("the item is link-only")
	// ErrNotReady: the item is still being extracted (RG-33).
	ErrNotReady = errors.New("the item is still being extracted")
	// ErrSubmitted: the item is in tonight's batch (RG-33).
	ErrSubmitted = errors.New("the item is in tonight's batch")
	// ErrBusy: another analysis runs: an immediate analysis, the nightly pass, the follow-up or
	// the reconciliation (design D2).
	ErrBusy = errors.New("another analysis is running")
	// ErrBudgetReached: the month's spend reached MONTHLY_BUDGET_USD (RG-81).
	ErrBudgetReached = errors.New("the month's AI budget is reached")
	// ErrUnavailable: no usable answer can come from the AI service (no API key, an error
	// status, no answer, an unreadable answer, the request not built, the backend stopping):
	// nothing written, no attempt (design D10).
	ErrUnavailable = errors.New("no usable answer can come from the AI service")
	// ErrNotRetryable: « Relancer » on an item neither failed nor analysed (RG-35).
	ErrNotRetryable = errors.New("the item is neither failed nor analysed")
)

// Outcome classes of the log line of an immediate analysis, of a retry and of « Relancer », besides the
// outcomes of a result line (itemAnalyzed, itemInvalid…) and the classes shared with the pass
// (outcomeNoAPIKey, outcomeLinkOnly, outcomeBudget, outcomeCopier, outcomeStorage, outcomeStopped,
// outcomeFailed). Classes only: never an item content, an answer nor a message.
const (
	immediateNotFound    = "not_found"
	immediatePrivate     = "private_item"
	immediateNotReady    = "not_ready"
	immediateSubmitted   = "already_submitted"
	immediateBusy        = "analysis_busy"
	immediateTooLarge    = "too_large"
	immediateNoAnswer    = "no_answer"
	immediateServerError = "server_error"
	immediateRejected    = "rejected"
	immediateBilling     = "billing"
	immediateUnreadable  = "unreadable"
	immediateQueued      = "queued"
	immediateNotRetry    = "not_retryable"
	costNotRecorded      = "cost_not_recorded"
	itemCostNotAdded     = "item_cost_not_added"
	outcomeNoTime        = "no_time"
	outcomeChanged       = "changed" // deleted, queued again, analysed: no longer what the call is for
)

// immediateLine is the log line of one immediate analysis, or of the call that asks a rejected
// answer again: ids, classes, tokens, cost and duration (RG-92).
type immediateLine struct {
	userID, itemID string
	// again tells the call that follows a rejected answer, for an item that waits only.
	again           bool
	outcome, reason string
	status          int
	errorType       string
	usage           *Usage
	costUSD         float64
	removedMembers  int          // unknown members removed from the answer (RG-35)
	movedMembers    int          // unknown members that became free sections (RG-103)
	ficheAsText     bool         // the fiche was written as a text (RG-35)
	removedLinks    int          // links that are not in the source removed from the fiche (RG-37)
	leftOut         int          // other categories of the answer left out (RG-50)
	emptied         emptiedTexts // texts of the capture note that were not kept (RG-155)
	level           slog.Level
	err             error
	start           time.Time

	// What follows the call, not logged: whether it was sent, got no usable answer, has a cost that
	// could not be recorded, or an answer to ask again (RG-35).
	sent, noAnswer, unrecorded, rejected bool
}

// Analyze analyses the item itemID of userID now (design D1, D12) and returns it as the call
// left it. The refusals come in a fixed order, before anything is sent: the item (unknown,
// private, link-only, queued, submitted), the API key, another analysis running, the month's spend. A
// reel not listened to or looked at yet is first (reel.go). The request is the nightly batch's, from
// the stored content; its privacy is checked again just before the call. The call is sent once, under a context detached from ctx: a client that
// leaves does not abort a call that may be billed; Abort does. An answered call records its
// cost before its outcome is written, as a result line's. A rejected answer is asked again once
// (RG-35, retry.go). The fiche written is then checked against its source and completed by one
// second pass at most (RG-39, second_pass.go), which never takes it back. One log line per call.
func (p *Pass) Analyze(ctx context.Context, userID, itemID string) (store.Item, error) {
	line := &immediateLine{userID: userID, itemID: itemID, start: p.cfg.Now(), level: slog.LevelInfo}
	item, err := p.analyze(ctx, line)
	p.logImmediate(ctx, line)
	return item, err
}

func (p *Pass) analyze(ctx context.Context, line *immediateLine) (store.Item, error) {
	userID, itemID := line.userID, line.itemID
	refuse := func(outcome string, err error) (store.Item, error) {
		line.outcome, line.level = outcome, slog.LevelWarn
		return store.Item{}, err
	}
	// 1. The item, before anything is locked: a private item never waits for nor takes the lock.
	if _, err := p.refusal(ctx, line); err != nil {
		return store.Item{}, err
	}
	// 2. An API key, a pass still open.
	if p.cfg.Analyzer == nil {
		return refuse(outcomeNoAPIKey, ErrUnavailable)
	}
	if p.closed.Load() || p.life.Err() != nil {
		return refuse(outcomeStopped, ErrUnavailable)
	}
	// 3. One analysis at a time, without waiting (design D2).
	if !p.mu.TryLock() {
		return refuse(immediateBusy, ErrBusy)
	}
	defer p.mu.Unlock()
	if p.afterLock != nil {
		p.afterLock()
	}
	// Abort may have come between the check above and the lock (a shutdown starting).
	if p.closed.Load() || p.life.Err() != nil {
		return refuse(outcomeStopped, ErrUnavailable)
	}
	// 4. The item again, read under the lock.
	item, err := p.refusal(ctx, line)
	if err != nil {
		return store.Item{}, err
	}
	// 5. The month's spend, under the lock: no other call nor batch passes it meanwhile. A batch
	// without a recorded cost does not block (design D12).
	if err := p.underBudget(ctx, line); err != nil {
		return store.Item{}, err
	}

	// From here the work no longer depends on the client: bounded, ended by Abort.
	bound := p.analysisBound()
	hasTime := p.timeLeft(p.cfg.Now().Add(bound))
	work, cancel := context.WithTimeout(context.WithoutCancel(ctx), bound)
	defer cancel()
	stop := context.AfterFunc(p.life, cancel)
	defer stop()

	// 6. The voice and the screen of a reel not listened to or looked at yet, which the request then
	// holds (RG-106, RG-107). Whatever they give, the analysis goes on, with the time of its call.
	(&reelPass{p: p}).run(work, userID, item)

	// 7. The call and its outcome.
	reqs, err := p.requestsOf(work, line)
	if err != nil {
		return store.Item{}, err
	}
	defer func() { _ = reqs.Close() }() // the data of its unnamed files goes with them
	analysed, err := p.ask(work, line, reqs, item)
	if err != nil || line.unrecorded { // an unrecorded spend must not repeat (RG-81)
		return analysed, err
	}

	// 8. Within the same bound, the rejected answer asked again (RG-35), or the check of the fiche
	// and its second pass, with the same system bytes (RG-39, haiku-5-5 design D8). Whatever they
	// give, the first answer is applied.
	switch {
	case line.rejected:
		p.askAgain(work, userID, itemID, hasTime)
	case line.outcome == itemAnalyzed:
		p.complete(work, userID, itemID, func() (*Requests, error) { return reqs, nil }, hasTime)
	default:
		return analysed, nil
	}
	return p.asLeft(ctx, analysed)
}

// analysisBound is DirectAnalysisTimeout for the bounds of p: the step of a reel, what it may run past
// it, and the whole time of the call.
func (p *Pass) analysisBound() time.Duration {
	reel := ReelTimeout
	if p.cfg.Reels != nil {
		reel = p.cfg.Reels.ReelTimeout
	}
	return reel + reelOverrun + p.cfg.CallTimeout
}

// underBudget refuses the call of line when the month's spend reached the budget (RG-81).
func (p *Pass) underBudget(ctx context.Context, line *immediateLine) error {
	reached, err := p.budgetReached(ctx, line.userID)
	switch {
	case err != nil && p.stopping(ctx):
		_, err := p.unavailable(line, outcomeStopped, nil)
		return err
	case err != nil:
		line.outcome, line.level, line.err = outcomeFailed, slog.LevelError, err
		return fmt.Errorf("analyze item: %w", err)
	case reached:
		line.outcome, line.level = outcomeBudget, slog.LevelWarn
		return ErrBudgetReached
	}
	return nil
}

// requestsOf returns a request writer for the call of line, with the référentiel read now.
func (p *Pass) requestsOf(work context.Context, line *immediateLine) (*Requests, error) {
	reqs, outcome, err := p.newRequests(work, line.userID, MaxMessageBody)
	if err != nil {
		if p.stopping(work) {
			outcome = outcomeStopped
		}
		_, err := p.unavailable(line, outcome, err)
		return nil, err
	}
	return reqs, nil
}

// ask sends the request of item, which reqs writes, once by a direct call, and applies its answer
// as a result line of a batch: the one path of an immediate analysis and of a rejected answer asked
// again. It returns the item as written; line has the rest.
func (p *Pass) ask(work context.Context, line *immediateLine, reqs *Requests, item store.AnalysisQueueItem) (store.Item, error) {
	bodyW, bodyR, err := p.cfg.Temp.NewFile()
	if err != nil {
		return p.unavailable(line, outcomeStorage, fmt.Errorf("%w: body file: %w", errStorage, err))
	}
	defer closeFiles(bodyW, bodyR)
	var size int64
	for {
		// 1. The request of the nightly batch, as one call's params (design D4).
		if size, err = p.writeCall(work, line, reqs, item, bodyW); err != nil {
			return store.Item{}, err
		}
		// 2. The last checks before the send, those of the titles last. One that may no longer leave asks
		// for the request again, with another référentiel: twice at most, the second one shows none (RG-12).
		withdrawn, err := p.lastChecks(work, line, reqs)
		if err != nil {
			return store.Item{}, err
		}
		if !withdrawn {
			break
		}
		if err := reqs.Renew(work, p.cfg.Store); err != nil {
			return p.unavailable(line, buildOutcome(err), err)
		}
	}

	// 3. The call, once.
	sentAt := p.cfg.Now()
	line.sent = true
	callCtx, cancelCall := context.WithTimeout(work, p.cfg.CallTimeout)
	answer, err := p.cfg.Analyzer.Message(callCtx, io.NewSectionReader(bodyR, 0, size), size)
	cancelCall()
	prov := p.provenance()
	if err != nil {
		if isRequestFault(err) {
			// One attempt, as an errored line (design D10).
			line.status, line.errorType = 400, invalidRequestType
			return p.applyCall(work, line, callTarget(prov, item.UserNote), Result{CustomID: item.ID, Kind: ResultErrored, ErrorType: invalidRequestType})
		}
		// No usable answer: nothing written, no attempt, no cost (decision Q7).
		line.noAnswer = true
		return p.unavailable(line, p.noAnswerClass(err, line), nil)
	}

	// 4. The cost first, then the outcome: an item deleted or a write that fails keeps its cost.
	answer.CustomID = item.ID
	usage := answer.Usage
	line.usage, line.costUSD = &usage, CallCost(usage, p.cfg.Prices)
	if err := p.recordCall(work, line.userID, item.ID, usage, line.costUSD, sentAt); err != nil {
		// The database is failing: a few cents lost is the accepted bound (decision Q7).
		line.unrecorded = true
		p.cfg.Logger.Error("immediate analysis: cost not recorded", slog.String("user_id", line.userID),
			slog.String("item_id", item.ID), slog.String("outcome", costNotRecorded), slog.String("error", err.Error()))
	}
	return p.applyCall(work, line, callTarget(prov, item.UserNote), answer)
}

// writeCall writes the request of item with reqs, then in w, emptied, the params of its direct call,
// and returns their size.
func (p *Pass) writeCall(work context.Context, line *immediateLine, reqs *Requests, item store.AnalysisQueueItem, w *os.File) (int64, error) {
	refuse := func(outcome string, err error) (int64, error) {
		_, err = p.unavailable(line, outcome, err)
		return 0, err
	}
	added, err := reqs.Add(work, item)
	switch {
	case errors.Is(err, ErrItemGone):
		line.outcome, line.level = immediateNotFound, slog.LevelWarn
		return 0, fmt.Errorf("analyze item: %w", store.ErrNotFound)
	case err != nil && p.stopping(work):
		return refuse(outcomeStopped, err)
	case err != nil:
		return refuse(buildOutcome(err), err)
	case !added:
		return refuse(immediateTooLarge, nil)
	}
	if err := emptyFile(w); err != nil {
		return refuse(outcomeStorage, err)
	}
	size, err := reqs.WriteParams(w, item.ID)
	if err != nil {
		return refuse(outcomeStorage, err)
	}
	return size, nil
}

// lastChecks runs the checks that come right before the call of line: the item may have been made
// private or deleted while its request was built (RG-12), and the call before this one may have
// reached the budget (RG-81). withdrawn tells that the title of an item the référentiel of reqs shows
// may no longer leave (RG-12).
func (p *Pass) lastChecks(work context.Context, line *immediateLine, reqs *Requests) (withdrawn bool, err error) {
	if p.cfg.beforeSend != nil {
		p.cfg.beforeSend(work, line.userID, line.itemID)
	}
	if p.stopping(work) {
		_, err := p.unavailable(line, outcomeStopped, nil)
		return false, err
	}
	if _, err := p.refusal(work, line); err != nil {
		return false, err
	}
	if err := p.underBudget(work, line); err != nil {
		return false, err
	}
	withdrawn, err = p.cfg.Store.TitleWithdrawn(work, line.userID, reqs.ShownItems())
	// Abort may have come while the items were read.
	if p.stopping(work) {
		_, err := p.unavailable(line, outcomeStopped, nil)
		return false, err
	}
	if err != nil {
		_, err := p.unavailable(line, outcomeFailed, err)
		return false, err
	}
	return withdrawn, nil
}

// provenance is what the requests of the pass are built with (RG-64).
func (p *Pass) provenance() store.Provenance {
	return store.Provenance{Model: p.cfg.Model, PromptVersion: p.cfg.Prompt.Version, EnvelopeVersion: p.cfg.Prompt.EnvelopeVersion}
}

// recordCall records the tokens and the cost of an answered direct call (RG-80), even when ctx is
// done, and adds the cost to its item (RG-105). A cost the item alone refuses is logged and is no
// error: the month counts it, so the next calls may go on (RG-81).
func (p *Pass) recordCall(ctx context.Context, userID, itemID string, usage Usage, costUSD float64, sentAt time.Time) error {
	wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	prov := p.provenance()
	_, err := p.cfg.Store.RecordAnalysisCall(wctx, userID, store.NewAnalysisCall{
		ItemID: itemID, Model: prov.Model, PromptVersion: prov.PromptVersion, EnvelopeVersion: prov.EnvelopeVersion,
		Tokens: batchTokens(usage), CostUSD: costUSD, SentAt: sentAt,
	})
	if errors.Is(err, store.ErrItemCostNotAdded) {
		p.cfg.Logger.Error("direct call: cost not added to its item", slog.String("user_id", userID),
			slog.String("item_id", itemID), slog.String("outcome", itemCostNotAdded), slog.String("error", err.Error()))
		return nil
	}
	return err
}

// isRequestFault tells whether err, of a direct call, is a refusal of that very request: a 400
// about billing, credit or a spend limit is not, and is no usable answer (design D10).
func isRequestFault(err error) bool {
	var rejected *RejectedError
	return errors.As(err, &rejected) && rejected.Status == 400 && rejected.Type == invalidRequestType && !rejected.Billing
}

// stopping tells whether the work of an immediate analysis must end: its bound passed, or Abort
// came. Abort cancels p.life at once but reaches work through context.AfterFunc, whose function
// runs in a goroutine of its own, maybe not yet: p.life is read too, so that an Abort returned
// before the last check, just before the call, is always seen and nothing is sent. A later
// Abort cuts the call in flight, once that goroutine cancels work.
func (p *Pass) stopping(work context.Context) bool {
	return work.Err() != nil || p.life.Err() != nil
}

// refusal reads the item of line and refuses it when it may not be sent now: unknown, deleted
// or another user's, private, link-only, queued or submitted (design D12 step 1); for a rejected answer asked
// again, anything but waiting.
func (p *Pass) refusal(ctx context.Context, line *immediateLine) (store.AnalysisQueueItem, error) {
	item, err := p.cfg.Store.ItemForAnalysis(ctx, line.userID, line.itemID)
	refuse := func(outcome string, err error) (store.AnalysisQueueItem, error) {
		line.outcome, line.level = outcome, slog.LevelWarn
		return store.AnalysisQueueItem{}, err
	}
	switch {
	case errors.Is(err, store.ErrNotFound):
		return refuse(immediateNotFound, fmt.Errorf("analyze item: %w", store.ErrNotFound))
	case err != nil && (ctx.Err() != nil || p.life.Err() != nil):
		// The analysis is stopping (Abort, a shutdown): no usable answer, not a failure.
		_, err := p.unavailable(line, outcomeStopped, nil)
		return store.AnalysisQueueItem{}, err
	case err != nil:
		line.outcome, line.level, line.err = outcomeFailed, slog.LevelError, err
		return store.AnalysisQueueItem{}, fmt.Errorf("analyze item: %w", err)
	case item.IsPrivate:
		return refuse(immediatePrivate, ErrPrivate)
	case item.LinkOnly: // right after the privacy: both say « never », the others « not now »
		return refuse(outcomeLinkOnly, ErrLinkOnly)
	case item.Status == capture.StatusQueued:
		return refuse(immediateNotReady, ErrNotReady)
	case item.Status == "submitted":
		return refuse(immediateSubmitted, ErrSubmitted)
	case item.Status != "extracted" && item.Status != "analyzed" && item.Status != "failed":
		return refuse(immediateNotReady, ErrNotReady)
	case line.again && item.Status != "extracted":
		return refuse(outcomeChanged, errNotWaiting)
	}
	return item, nil
}

// unavailable refuses with ErrUnavailable, the class outcome logged.
func (p *Pass) unavailable(line *immediateLine, outcome string, err error) (store.Item, error) {
	line.outcome, line.level, line.err = outcome, slog.LevelWarn, err
	if outcome == outcomeFailed || outcome == outcomeStorage || outcome == outcomeCopier {
		line.level = slog.LevelError
	}
	return store.Item{}, ErrUnavailable
}

// noAnswerClass is the class of a call without usable answer, its status and error type set on
// line: the error of the service is never logged, only its class.
func (p *Pass) noAnswerClass(err error, line *immediateLine) string {
	var (
		rejected *RejectedError
		server   *ServerError
	)
	switch {
	case p.life.Err() != nil:
		return outcomeStopped
	case errors.As(err, &rejected) && rejected.Billing:
		line.status, line.errorType = rejected.Status, rejected.Type
		return immediateBilling
	case errors.As(err, &rejected):
		line.status, line.errorType = rejected.Status, rejected.Type
		return immediateRejected
	case errors.As(err, &server):
		line.status, line.errorType = server.Status, server.Type
		return immediateServerError
	case errors.Is(err, ErrUnreadableAnswer):
		return immediateUnreadable
	}
	return immediateNoAnswer
}

// applyCall applies the answer r of the direct call target as a result line (design D3) and returns the
// item as written: ErrNotFound when it was deleted during the call (RG-79).
func (p *Pass) applyCall(ctx context.Context, line *immediateLine, target resultTarget, r Result) (store.Item, error) {
	wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	applied, err := p.applyResult(wctx, line.userID, target, true, r)
	if err != nil {
		line.outcome, line.level, line.err = outcomeFailed, slog.LevelError, err
		return store.Item{}, fmt.Errorf("analyze item: %w", err)
	}
	line.outcome, line.reason, line.rejected = applied.Outcome, applied.Reason, applied.Rejected
	line.removedMembers, line.movedMembers, line.ficheAsText = applied.RemovedMembers, applied.MovedMembers, applied.FicheAsText
	line.removedLinks, line.leftOut, line.emptied = applied.RemovedLinks, applied.LeftOutCategories, applied.Emptied
	if applied.ErrorType == errorTypeStore {
		line.errorType, line.err, line.level = errorTypeStore, applied.Err, slog.LevelError
	}
	if applied.Outcome == itemDeleted {
		return store.Item{}, fmt.Errorf("analyze item: deleted during the call: %w", store.ErrNotFound)
	}
	item, err := p.cfg.Store.Item(wctx, line.userID, line.itemID)
	if err != nil {
		return store.Item{}, fmt.Errorf("analyze item: %w", err)
	}
	return item, nil
}

// logImmediate writes the line of an immediate analysis or of a rejected answer asked again.
func (p *Pass) logImmediate(ctx context.Context, line *immediateLine) {
	attrs := []slog.Attr{
		slog.String("user_id", line.userID), slog.String("item_id", line.itemID), slog.String("outcome", line.outcome),
		slog.Int64("duration_ms", p.cfg.Now().Sub(line.start).Milliseconds()),
	}
	if line.reason != "" {
		attrs = append(attrs, slog.String("reason", line.reason))
	}
	if line.status != 0 {
		attrs = append(attrs, slog.Int("status", line.status))
	}
	if line.errorType != "" {
		attrs = append(attrs, slog.String("error_type", line.errorType))
	}
	if line.removedMembers > 0 {
		attrs = append(attrs, slog.Int("removed_members", line.removedMembers))
	}
	if line.movedMembers > 0 {
		attrs = append(attrs, slog.Int("moved_members", line.movedMembers))
	}
	if line.ficheAsText {
		attrs = append(attrs, slog.Int("fiche_as_text", 1))
	}
	if line.removedLinks > 0 {
		attrs = append(attrs, slog.Int("removed_links", line.removedLinks))
	}
	if line.leftOut > 0 {
		attrs = append(attrs, slog.Int("left_out_categories", line.leftOut))
	}
	attrs = append(attrs, line.emptied.attrs()...)
	if line.usage != nil {
		attrs = append(attrs, usageAttrs(*line.usage, line.costUSD)...)
	}
	if line.err != nil {
		// The errors here name ids and columns at most (store, requests.go); the AI service's
		// are never logged, only their class.
		attrs = append(attrs, slog.String("error", line.err.Error()))
	}
	msg := "immediate analysis"
	if line.again {
		msg = "analysis retry"
	}
	p.cfg.Logger.LogAttrs(ctx, line.level, msg, attrs...)
}

// usageAttrs are the tokens and the cost of a direct call, for its log line.
func usageAttrs(u Usage, costUSD float64) []slog.Attr {
	return []slog.Attr{
		slog.Int64("input_tokens", u.Input), slog.Int64("output_tokens", u.Output),
		slog.Int64("cache_write_tokens", u.CacheWrite5m+u.CacheWrite1h), slog.Int64("cache_read_tokens", u.CacheRead),
		slog.Float64("cost_usd", costUSD),
	}
}

// Retry puts the item itemID of userID back in the nightly queue (« Relancer », RG-35, design
// D8): a failed item with its attempts reset, an analysed one for a reanalysis next night, its
// fiche kept until then. It sends nothing, so neither the budget nor the lock is involved. It
// answers ErrPrivate, ErrNotRetryable or an error wrapping store.ErrNotFound, and writes one
// log line.
func (p *Pass) Retry(ctx context.Context, userID, itemID string) (store.Item, error) {
	start := p.cfg.Now()
	item, err := p.cfg.Store.RetryItem(ctx, userID, itemID)
	outcome, level := immediateQueued, slog.LevelInfo
	switch {
	case err == nil:
	case errors.Is(err, store.ErrPrivate):
		outcome, level, err = immediatePrivate, slog.LevelWarn, fmt.Errorf("retry item: %w", ErrPrivate)
	case errors.Is(err, store.ErrNotRetryable):
		outcome, level, err = immediateNotRetry, slog.LevelWarn, fmt.Errorf("retry item: %w", ErrNotRetryable)
	case errors.Is(err, store.ErrNotFound):
		outcome, level = immediateNotFound, slog.LevelWarn
	default:
		outcome, level = outcomeFailed, slog.LevelError
	}
	attrs := []slog.Attr{
		slog.String("user_id", userID), slog.String("item_id", itemID), slog.String("outcome", outcome),
		slog.Int64("duration_ms", p.cfg.Now().Sub(start).Milliseconds()),
	}
	if level == slog.LevelError {
		attrs = append(attrs, slog.String("error", err.Error()))
	}
	p.cfg.Logger.LogAttrs(ctx, level, "retry item", attrs...)
	if err != nil {
		return store.Item{}, err
	}
	return item, nil
}

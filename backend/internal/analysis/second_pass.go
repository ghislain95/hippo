package analysis

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file checks a fiche just written against its source and completes it by one direct call
// (RG-39, haiku-5-5 design D6 to D8). The first fiche is stored before: whatever fails here leaves
// it, and counts no attempt. The caller holds the pass mutex and has an Analyzer.

// directCallsBound is the time the direct calls of a follow-up may take: none starts after it
// (design D8, D11).
const directCallsBound = 30 * time.Minute

// secondCompleted is the outcome of a second pass whose fiche replaced the first one, besides the
// classes it shares with an immediate analysis (itemInvalid, itemCut, itemErrored, outcomeBudget,
// outcomeStopped, outcomeFailed, outcomeNoTime, outcomeChanged, immediatePrivate, and those of
// noAnswerClass) and the refusals of factcheck.Compare; secondLeftOut is that of one refused because it
// brings back what the capture note left out (RG-155), which factcheck.Compare does not know.
const (
	secondCompleted = "completed"
	secondLeftOut   = "left_out"
)

// secondPass is one second pass, and its log line: ids, classes, counts, tokens, cost and
// duration only, never a passage, a fact, a fiche nor an error message (ADR-0027).
type secondPass struct {
	userID, itemID string
	outcome        string
	// before and after are the numbers of missing facts of the stored fiche; after is lower only
	// when the second fiche replaced the first one.
	before, after  int
	removedMembers int
	movedMembers   int
	ficheAsText    bool
	removedLinks   int
	errorType      string
	usage          *Usage
	costUSD        float64
	level          slog.Level
	start          time.Time
	// blocked tells that the call was not made for a reason that holds for the next items too;
	// unavailable that it got no usable answer, or that its cost could not be recorded.
	blocked, unavailable bool
}

// complete runs the second pass of the item itemID of userID, whose first fiche was just written,
// and returns nil when there is none to make: nothing missing, a poor content, an image, an
// item gone. requests gives the writer of the request, whose référentiel goes to the
// AI. hasTime tells whether a call may still start. ctx ends the work; its error is never the
// caller's.
func (p *Pass) complete(ctx context.Context, userID, itemID string, requests func() (*Requests, error), hasTime func() bool) *secondPass {
	s := &secondPass{userID: userID, itemID: itemID, level: slog.LevelInfo, start: p.cfg.Now()}
	if !p.runSecondPass(ctx, s, requests, hasTime) {
		return nil
	}
	p.logSecondPass(ctx, s)
	return s
}

// runSecondPass fills s and tells whether the fiche needed a second pass.
func (p *Pass) runSecondPass(ctx context.Context, s *secondPass, requests func() (*Requests, error), hasTime func() bool) bool {
	end := func(outcome string, level slog.Level) bool {
		s.outcome, s.level = outcome, level
		return true
	}
	// failed ends the pass on an error of the store or of a temporary file, a stop excepted.
	failed := func() bool {
		if p.stopping(ctx) {
			s.blocked = true
			return end(outcomeStopped, slog.LevelWarn)
		}
		s.errorType = errorTypeStore
		return end(outcomeFailed, slog.LevelError)
	}

	// 1. One read of the item, its content and its fiche: the check and the request use it.
	item, err := p.cfg.Store.ItemForCompletion(ctx, s.userID, s.itemID)
	switch {
	case errors.Is(err, store.ErrNotFound):
		return false
	case err != nil:
		return failed()
	}
	checked, ok := checkedItem(item)
	if !ok {
		return false
	}
	missing, err := factcheck.Check(checked, item.FicheJSON)
	if err != nil {
		return failed()
	}
	if missing.Facts == 0 {
		return false
	}
	s.before, s.after = missing.Facts, missing.Facts

	// 2. The request.
	if !hasTime() {
		s.blocked = true
		return end(outcomeNoTime, slog.LevelInfo)
	}
	if item.IsPrivate {
		return end(immediatePrivate, slog.LevelInfo) // its batch left before: nothing is even written
	}
	reqs, err := requests()
	if err != nil {
		return failed()
	}
	bodyW, bodyR, err := p.cfg.Temp.NewFile()
	if err != nil {
		return failed()
	}
	defer closeFiles(bodyW, bodyR)
	var size int64
	for {
		if err := emptyFile(bodyW); err != nil {
			return failed()
		}
		if size, err = reqs.WriteCompletion(bodyW, item, missing.Passages); err != nil {
			return failed()
		}

		// 3. The last checks before the send (RG-12, RG-81), those of the titles last: one that may no
		// longer leave asks for the request again, twice at most (analysis-prompt-13 design D2).
		if p.cfg.beforeSecond != nil {
			p.cfg.beforeSecond(ctx, s.userID, s.itemID)
		}
		outcome, withdrawn, err := p.refuseSecond(ctx, s, item.AnalyzedAt, reqs)
		if err != nil {
			return failed()
		}
		if outcome != "" {
			return end(outcome, slog.LevelInfo)
		}
		if !withdrawn {
			break
		}
		if err := reqs.Renew(ctx, p.cfg.Store); err != nil {
			return failed()
		}
	}

	// 4. The call, once, then its cost, whatever becomes of its answer.
	sentAt := p.cfg.Now()
	callCtx, cancelCall := context.WithTimeout(ctx, p.cfg.CallTimeout)
	answer, err := p.cfg.Analyzer.Message(callCtx, io.NewSectionReader(bodyR, 0, size), size)
	cancelCall()
	if err != nil {
		if isRequestFault(err) {
			return end(itemErrored, slog.LevelWarn)
		}
		s.unavailable = true
		if p.stopping(ctx) {
			return end(outcomeStopped, slog.LevelWarn)
		}
		return end(p.noAnswerClass(err, &immediateLine{}), slog.LevelWarn)
	}
	s.usage, s.costUSD = &answer.Usage, CallCost(answer.Usage, p.cfg.Prices)
	recorded := p.recordCall(ctx, s.userID, s.itemID, answer.Usage, s.costUSD, sentAt) == nil

	// 5. The second fiche, when it loses nothing.
	p.applySecond(ctx, s, item, checked, answer)
	if !recorded {
		// An unrecorded spend must not repeat (RG-81).
		s.unavailable, s.errorType, s.level = true, costNotRecorded, slog.LevelError
	}
	return true
}

// checkedItem returns what the check reads of item, and whether a second pass may complete its
// fiche (RG-39): a link or a note, still analyzed, its content sufficient (RG-37).
func checkedItem(item store.CompletionItem) (factcheck.Item, bool) {
	if item.Status != "analyzed" || !item.ContentOK {
		return factcheck.Item{}, false
	}
	checked, ok := sourceOf(item.AnalysisQueueItem, item.Sources())
	return checked, ok && checked.HasText()
}

// refuseSecond reads again, just before the second call, what may forbid it (design D7, in this
// order): a stop, the item deleted, private, or no longer analyzed with the fiche of analyzedAt,
// the month's spend at the budget. It returns the outcome class of the refusal, "" when the call
// may be made, unless withdrawn: the title of an item the référentiel of reqs shows may no longer
// leave.
func (p *Pass) refuseSecond(ctx context.Context, s *secondPass, analyzedAt time.Time, reqs *Requests) (outcome string, withdrawn bool, err error) {
	if p.stopping(ctx) {
		s.blocked = true
		return outcomeStopped, false, nil
	}
	item, err := p.cfg.Store.ItemForCompletion(ctx, s.userID, s.itemID)
	switch {
	case errors.Is(err, store.ErrNotFound):
		return outcomeChanged, false, nil
	case err != nil:
		return "", false, err
	case item.IsPrivate:
		return immediatePrivate, false, nil
	case item.Status != "analyzed" || !item.AnalyzedAt.Equal(analyzedAt):
		return outcomeChanged, false, nil
	}
	reached, err := p.budgetReached(ctx, s.userID)
	if err != nil {
		return "", false, err
	}
	if reached {
		s.blocked = true
		return outcomeBudget, false, nil
	}
	if withdrawn, err = p.cfg.Store.TitleWithdrawn(ctx, s.userID, reqs.ShownItems()); err != nil {
		return "", false, err
	}
	if p.stopping(ctx) { // Abort may have come while the items were read
		s.blocked = true
		return outcomeStopped, false, nil
	}
	return "", withdrawn, nil
}

// applySecond replaces the fiche of item by that of answer when the answer is valid, loses nothing of it
// (design D7, acceptance 1 to 4) and does not bring back what the capture note left out (RG-155). Nothing
// else of the answer is used.
func (p *Pass) applySecond(ctx context.Context, s *secondPass, item store.CompletionItem, checked factcheck.Item, answer Result) {
	s.level = slog.LevelInfo
	if answer.StopReason == "max_tokens" {
		s.outcome = itemCut
		return
	}
	second, repaired, reason := p.validate(answer)
	s.removedMembers, s.movedMembers, s.ficheAsText = repaired.Removed, repaired.Moved, repaired.FicheAsText
	if reason != "" {
		s.outcome = itemInvalid
		return
	}
	fail := func() { s.outcome, s.errorType, s.level = outcomeFailed, errorTypeStore, slog.LevelError }
	second, links, err := p.removeUnknownLinks(second, checked)
	if err != nil {
		fail()
		return
	}
	verdict, err := factcheck.Compare(checked, factcheck.Fiche{JSON: item.FicheJSON, SearchText: item.SearchText},
		factcheck.Fiche{JSON: second.FicheJSON, SearchText: second.SearchText})
	if err != nil {
		fail()
		return
	}
	if verdict.Refusal != factcheck.Accepted {
		s.outcome = string(verdict.Refusal)
		return
	}
	if item.NoteLeftOut != nil && factcheck.BringsBack(*item.NoteLeftOut, checked, item.SearchText, second.SearchText) {
		s.outcome = secondLeftOut
		return
	}
	wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	written, err := p.cfg.Store.CompleteFiche(wctx, s.userID, s.itemID, item.AnalyzedAt, p.provenance(), store.Completion{
		FicheJSON: second.FicheJSON, SearchText: second.SearchText, SchemaVersion: second.SchemaVersion,
	})
	switch {
	case err != nil:
		fail()
	case !written:
		s.outcome = outcomeChanged
	default:
		s.outcome, s.after, s.removedLinks = secondCompleted, verdict.Missing, links
	}
}

// logSecondPass writes the line of a second pass.
func (p *Pass) logSecondPass(ctx context.Context, s *secondPass) {
	attrs := []slog.Attr{
		slog.String("user_id", s.userID), slog.String("item_id", s.itemID), slog.String("outcome", s.outcome),
		slog.Int("missing_before", s.before), slog.Int("missing_after", s.after),
		slog.Int64("duration_ms", p.cfg.Now().Sub(s.start).Milliseconds()),
	}
	if s.removedMembers > 0 {
		attrs = append(attrs, slog.Int("removed_members", s.removedMembers))
	}
	if s.movedMembers > 0 {
		attrs = append(attrs, slog.Int("moved_members", s.movedMembers))
	}
	if s.ficheAsText {
		attrs = append(attrs, slog.Int("fiche_as_text", 1))
	}
	if s.removedLinks > 0 {
		attrs = append(attrs, slog.Int("removed_links", s.removedLinks))
	}
	if s.errorType != "" {
		attrs = append(attrs, slog.String("error_type", s.errorType))
	}
	if s.usage != nil {
		attrs = append(attrs, usageAttrs(*s.usage, s.costUSD)...)
	}
	p.cfg.Logger.LogAttrs(ctx, s.level, "second pass", attrs...)
}

// followedItem is an item a follow-up just settled that may need a direct call: its fiche was
// written, or its answer rejected.
type followedItem struct {
	id       string
	rejected bool
}

// followedItems are those of a user.
type followedItems struct {
	userID string
	items  []followedItem
}

// directCalls asks again the answers a follow-up just rejected (RG-35) and makes the second passes
// of the items it wrote (RG-39), one direct call after the other (design D8, D11). The référentiel
// is read again before each one, so that a tag or a category that may no longer leave does not
// (RG-12). They end at the bound of time, at a stop, at the first call without usable answer or whose
// cost cannot be recorded, and for a user at the budget. The list lives in memory: the items left are
// not taken again later, and one line per user counts them. The caller holds the pass mutex and has
// an Analyzer.
func (p *Pass) directCalls(ctx context.Context, followed []followedItems) {
	work, cancel := context.WithCancel(ctx)
	defer cancel()
	defer context.AfterFunc(p.life, cancel)()

	started, ended := p.cfg.Now(), false
	hasTime := func() bool { return p.cfg.Now().Sub(started) < directCallsBound }
	for _, f := range followed {
		var retried, completed, kept, notReached int
		start := p.cfg.Now()
		for i, item := range f.items {
			if ended || p.stopping(work) || !hasTime() {
				ended = true
				notReached += len(f.items) - i
				break
			}
			blocked := false
			var s *secondPass
			if item.rejected {
				var retry *immediateLine
				retry, s = p.askAgain(work, f.userID, item.id, hasTime)
				if retry.sent {
					retried++
				}
				blocked, ended = retry.blocked(), ended || retry.unavailable()
			} else {
				s = p.completeAlone(work, f.userID, item.id, hasTime)
			}
			switch {
			case s == nil:
			case s.blocked:
				blocked = true
			case s.outcome == secondCompleted:
				completed++
			default:
				kept++
			}
			ended = ended || s != nil && s.unavailable
			if blocked { // the budget of this user, the time, or a stop, seen again at the next one
				notReached += len(f.items) - i
				break
			}
		}
		if retried+completed+kept+notReached == 0 {
			continue
		}
		level := slog.LevelInfo
		if notReached > 0 {
			level = slog.LevelWarn
		}
		p.cfg.Logger.LogAttrs(ctx, level, "second passes", slog.String("user_id", f.userID),
			slog.Int("retried", retried), slog.Int("completed", completed), slog.Int("kept", kept),
			slog.Int("not_reached", notReached), slog.Int64("duration_ms", p.cfg.Now().Sub(start).Milliseconds()))
	}
}

// completeAlone is complete with a request writer of its own, its référentiel read now.
func (p *Pass) completeAlone(ctx context.Context, userID, itemID string, hasTime func() bool) *secondPass {
	var reqs *Requests
	defer func() {
		if reqs != nil {
			_ = reqs.Close() // the data of its unnamed files goes with them
		}
	}()
	return p.complete(ctx, userID, itemID, func() (_ *Requests, err error) {
		reqs, _, err = p.newRequests(ctx, userID, MaxMessageBody)
		return reqs, err
	}, hasTime)
}

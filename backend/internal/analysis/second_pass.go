package analysis

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file checks a fiche just written against its source and completes it by one direct call
// (RG-39, haiku-5-5 design D6 to D8). The first fiche is stored before: whatever fails here leaves
// it, and counts no attempt. The caller holds the pass mutex and has an Analyzer.

// secondPassReserve is the time an immediate analysis must have left to start a second pass
// (design D8).
const secondPassReserve = 90 * time.Second

// secondPassesBound is the time the second passes of a follow-up may take: none starts after it
// (design D8).
const secondPassesBound = 30 * time.Minute

// resourceTemplate is the template without second pass: its fiche has no place for versions nor
// commands (design D7).
const resourceTemplate = "resource"

// Outcomes of a second pass, besides the classes it shares with an immediate analysis
// (itemInvalid, itemCut, itemErrored, outcomeBudget, outcomeStopped, outcomeFailed,
// immediatePrivate, and those of noAnswerClass) and the refusals of factcheck.Compare.
const (
	secondCompleted = "completed"
	secondChanged   = "changed" // deleted, queued again: no longer analyzed with the fiche checked
	secondNoTime    = "no_time"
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
// and returns nil when there is none to make: nothing missing, a poor content, an image, a
// resource, an item gone. requests gives the writer of the request, whose référentiel goes to the
// AI. timeLeft, when not nil, is what is left of the time bound. ctx ends the work; its error is
// never the caller's.
func (p *Pass) complete(ctx context.Context, userID, itemID string, requests func() (*Requests, error), timeLeft func() time.Duration) *secondPass {
	s := &secondPass{userID: userID, itemID: itemID, level: slog.LevelInfo, start: p.cfg.Now()}
	if !p.runSecondPass(ctx, s, requests, timeLeft) {
		return nil
	}
	p.logSecondPass(ctx, s)
	return s
}

// runSecondPass fills s and tells whether the fiche needed a second pass.
func (p *Pass) runSecondPass(ctx context.Context, s *secondPass, requests func() (*Requests, error), timeLeft func() time.Duration) bool {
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
	if timeLeft != nil && timeLeft() < secondPassReserve {
		s.blocked = true
		return end(secondNoTime, slog.LevelInfo)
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
	size, err := reqs.WriteCompletion(bodyW, item, missing.Passages)
	if err != nil {
		return failed()
	}

	// 3. The last checks before the send (RG-12, RG-81).
	if p.cfg.beforeSecond != nil {
		p.cfg.beforeSecond(ctx, s.userID, s.itemID)
	}
	if outcome, err := p.refuseSecond(ctx, s, item.AnalyzedAt); err != nil {
		return failed()
	} else if outcome != "" {
		return end(outcome, slog.LevelInfo)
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
// fiche (RG-39): a link or a note, still analyzed, its content sufficient (RG-37), its template
// another than resource.
func checkedItem(item store.CompletionItem) (factcheck.Item, bool) {
	var head struct {
		Template string `json:"template"`
	}
	if item.Status != "analyzed" || !item.ContentOK || json.Unmarshal(item.FicheJSON, &head) != nil || head.Template == resourceTemplate {
		return factcheck.Item{}, false
	}
	checked := factcheck.Item{Title: item.Title}
	source := item.Content
	switch item.Kind {
	case capture.KindLink:
		if item.URL != nil {
			if clean, ok := withoutUserInfo(*item.URL); ok {
				checked.URL = clean
			}
		}
	case capture.KindNote:
		source = item.UserNote
	default:
		return factcheck.Item{}, false
	}
	if source == nil || *source == "" {
		return factcheck.Item{}, false
	}
	checked.Source = *source
	return checked, true
}

// refuseSecond reads again, just before the second call, what may forbid it (design D7, in this
// order): a stop, the item deleted, private, or no longer analyzed with the fiche of analyzedAt,
// the month's spend at the budget. It returns the outcome class of the refusal, "" when the call
// may be made.
func (p *Pass) refuseSecond(ctx context.Context, s *secondPass, analyzedAt time.Time) (string, error) {
	if p.stopping(ctx) {
		s.blocked = true
		return outcomeStopped, nil
	}
	item, err := p.cfg.Store.ItemForCompletion(ctx, s.userID, s.itemID)
	switch {
	case errors.Is(err, store.ErrNotFound):
		return secondChanged, nil
	case err != nil:
		return "", err
	case item.IsPrivate:
		return immediatePrivate, nil
	case item.Status != "analyzed" || !item.AnalyzedAt.Equal(analyzedAt):
		return secondChanged, nil
	}
	from, to := schedule.MonthBounds(p.cfg.Now(), p.cfg.Location)
	spent, err := p.cfg.Store.MonthSpend(ctx, s.userID, from, to)
	if err != nil {
		return "", err
	}
	if spent >= p.cfg.BudgetUSD {
		s.blocked = true
		return outcomeBudget, nil
	}
	if p.stopping(ctx) { // Abort may have come while the item was read
		s.blocked = true
		return outcomeStopped, nil
	}
	return "", nil
}

// applySecond replaces the fiche of item by that of answer when the answer is valid and loses
// nothing of it (design D7, acceptance 1 to 4). Nothing else of the answer is used.
func (p *Pass) applySecond(ctx context.Context, s *secondPass, item store.CompletionItem, checked factcheck.Item, answer Result) {
	s.level = slog.LevelInfo
	if answer.StopReason == "max_tokens" {
		s.outcome = itemCut
		return
	}
	second, removed, reason := p.validate(answer)
	s.removedMembers = removed
	if reason != "" {
		s.outcome = itemInvalid
		return
	}
	fail := func() { s.outcome, s.errorType, s.level = outcomeFailed, errorTypeStore, slog.LevelError }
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
	wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	written, err := p.cfg.Store.CompleteFiche(wctx, s.userID, s.itemID, item.AnalyzedAt, p.provenance(), store.Completion{
		FicheJSON: second.FicheJSON, SearchText: second.SearchText, SchemaVersion: second.SchemaVersion,
	})
	switch {
	case err != nil:
		fail()
	case !written:
		s.outcome = secondChanged
	default:
		s.outcome, s.after = secondCompleted, verdict.Missing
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
	if s.errorType != "" {
		attrs = append(attrs, slog.String("error_type", s.errorType))
	}
	if s.usage != nil {
		attrs = append(attrs, usageAttrs(*s.usage, s.costUSD)...)
	}
	p.cfg.Logger.LogAttrs(ctx, s.level, "second pass", attrs...)
}

// writtenItems are the items of a user whose fiche a follow-up just wrote.
type writtenItems struct {
	userID string
	ids    []string
}

// secondPasses makes the second passes of the items a follow-up just wrote, one direct call after
// the other (design D8). The référentiel is read again before each one, so that a tag or a category
// that may no longer leave does not (RG-12). They end at the bound of time, at a stop, at the first
// call without usable answer or whose cost cannot be recorded, and for a user at the budget. The
// list lives in memory: the items left are not completed later, and one line per user counts them.
// The caller holds the pass mutex and has an Analyzer.
func (p *Pass) secondPasses(ctx context.Context, written []writtenItems) {
	work, cancel := context.WithCancel(ctx)
	defer cancel()
	defer context.AfterFunc(p.life, cancel)()

	started, ended := p.cfg.Now(), false
	for _, w := range written {
		var completed, kept, notReached int
		start := p.cfg.Now()
		for i, itemID := range w.ids {
			if ended || p.stopping(work) || p.cfg.Now().Sub(started) >= secondPassesBound {
				ended = true
				notReached += len(w.ids) - i
				break
			}
			s := p.completeAlone(work, w.userID, itemID)
			switch {
			case s == nil:
				continue
			case s.blocked:
				notReached++
			case s.outcome == secondCompleted:
				completed++
			default:
				kept++
			}
			ended = ended || s.unavailable
			if s.blocked { // the budget of this user, or a stop, seen again at the next one
				notReached += len(w.ids) - i - 1
				break
			}
		}
		if completed+kept+notReached == 0 {
			continue
		}
		level := slog.LevelInfo
		if notReached > 0 {
			level = slog.LevelWarn
		}
		p.cfg.Logger.LogAttrs(ctx, level, "second passes", slog.String("user_id", w.userID),
			slog.Int("completed", completed), slog.Int("kept", kept), slog.Int("not_reached", notReached),
			slog.Int64("duration_ms", p.cfg.Now().Sub(start).Milliseconds()))
	}
}

// completeAlone is complete with a request writer of its own, its référentiel read now.
func (p *Pass) completeAlone(ctx context.Context, userID, itemID string) *secondPass {
	var reqs *Requests
	defer func() {
		if reqs != nil {
			_ = reqs.Close() // the data of its unnamed files goes with them
		}
	}()
	return p.complete(ctx, userID, itemID, func() (_ *Requests, err error) {
		reqs, _, err = p.newRequests(ctx, userID, MaxMessageBody)
		return reqs, err
	}, nil)
}

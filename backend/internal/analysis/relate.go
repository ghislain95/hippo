package analysis

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"time"

	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file compares the items just analysed with the fiches that share their subject, and links those
// that speak of the same thing (E9-11, RG-144, related-items design D4, D6, D7). It is the last step of
// a follow-up: the night and « Analyser maintenant » go through it alike. Its queue is a query of the
// store, so that a restart loses nothing. What the capture notes ask leaves first (asked_compare.go,
// RG-158).

const (
	// RelateTimeout bounds a comparison, asked by a capture note or not, and relateWindow the part of a
	// follow-up in which one may leave, from its start: « Analyser maintenant », which waits for the pass,
	// is refused no longer than both, and two more comparisons when a capture note asks for three.
	RelateTimeout = 20 * time.Second
	relateWindow  = time.Minute
	// relatePause is how long no comparison leaves after one that says the service answers none.
	relatePause = 6 * time.Hour
	// relateItems is the most items a follow-up reads in the queue of a user; the bounds of the
	// comparisons (store.MaxComparisonsPerDay) end it before.
	relateItems = 100
)

// What ends the comparisons of a follow-up before the end of the queue, beside the classes of
// noAnswerClass and outcomeStopped, outcomeBudget and outcomeFailed.
const (
	relateNoTime = "no_time"
	relateOfDay  = "daily_bound"
)

// relateRefused is the class of a pair whose request the service refuses, and that one only.
const relateRefused = "refused"

// refusedInARow is how many refusals one after the other, over the follow-ups, say that the service would
// refuse the request of any pair. Written as pairs without link, they would empty the queue in silence.
const refusedInARow = 3

// refusedPair is a pair of a user whose request the service refused, for a reason that may be its own:
// the next request says it, accepted or refused.
type refusedPair struct {
	userID string
	pair   store.Relation
}

func (r refusedPair) joins(older, newer store.Compared) bool {
	return r.pair.Older.ID == older.ID && r.pair.Newer.ID == newer.ID
}

// relateNext is what follows a comparison.
type relateNext int

const (
	nextPair relateNext = iota
	nextUser            // the others of this user wait
	endStep             // those of every user wait
)

// relatedLine is what the comparisons of a user did in a follow-up (design D14): counts, classes, a cost;
// never a title, a subject, a text nor a sentence.
type relatedLine struct {
	userID                    string
	start                     time.Time
	compared, links           int
	withdrawn                 int            // an item changed before the comparison left, or before its answer
	without                   map[string]int // the pairs left without link, by class
	refused                   []refusedPair  // of this follow-up: each leaves once in it, whichever item asks
	asked                     askedCounts    // the requests of the capture notes, whose calls are among compared
	inputTokens, outputTokens int64
	costUSD                   float64
	stoppedBy                 string // what ended them early, "" at the end of the queue
	status                    int
	errorType                 string
	level                     slog.Level
	err                       error // of the store: ids and columns at most
}

// relate compares what waits in the queue of each user, one comparison after the other, started being
// the start of the follow-up. It ends at the bound of time, at a stop, or at the first answer that says
// the service answers none, which pauses the comparisons of every user (relatedAfter). The caller holds
// the pass mutex, so that no analysis changes a fiche between its reading and its comparison, and has an
// Analyzer.
func (p *Pass) relate(ctx context.Context, users []string, started time.Time) {
	if p.cfg.Related == nil && p.cfg.Compare == nil || p.cfg.Now().Before(p.relatedAfter) {
		return
	}
	work, cancel := context.WithCancel(ctx)
	defer cancel()
	defer context.AfterFunc(p.life, cancel)()
	for _, userID := range users {
		line := &relatedLine{userID: userID, start: p.cfg.Now(), without: map[string]int{}, asked: askedCounts{}}
		next := p.relateUser(work, line, started.Add(relateWindow))
		p.logRelated(ctx, line)
		if next == endStep {
			return
		}
	}
}

func (p *Pass) relateUser(ctx context.Context, line *relatedLine, end time.Time) relateNext {
	if p.cfg.Compare != nil {
		if next := p.compareRequests(ctx, line, end); next != nextPair {
			return next
		}
	}
	if p.cfg.Related == nil {
		return nextUser
	}
	items, err := p.cfg.Store.ItemsToRelate(ctx, line.userID, relateItems)
	if err != nil {
		return p.relateFailed(ctx, line, err)
	}
	for _, item := range items {
		if next := p.relateItem(ctx, line, item.ID, end); next != nextPair {
			return next
		}
	}
	return nextUser
}

// relateItem compares the item itemID with its candidates, then takes it out of the queue. One made
// private or deleted since the queue was read has no candidate, and has left it.
func (p *Pass) relateItem(ctx context.Context, line *relatedLine, itemID string, end time.Time) relateNext {
	item, candidates, err := p.cfg.Store.RelatedCandidates(ctx, line.userID, itemID, linkHolds)
	if err != nil {
		return p.relateFailed(ctx, line, err)
	}
	for _, other := range candidates {
		if next := p.compare(ctx, line, item, other, end); next != nextPair {
			return next
		}
	}
	if slices.ContainsFunc(p.refused, func(r refusedPair) bool { return r.pair.Older.ID == item.ID || r.pair.Newer.ID == item.ID }) {
		return nextPair // it keeps its place until the next requests say whose fault the refusal is
	}
	if err := p.cfg.Store.FinishRelating(ctx, line.userID, item.Compared, linkHolds); err != nil {
		return p.relateFailed(ctx, line, err)
	}
	return nextPair
}

// relateEnds tells whether no comparison may leave any more in this step, at a stop or at its bound of time.
func (p *Pass) relateEnds(ctx context.Context, line *relatedLine, end time.Time) bool {
	switch {
	case p.stopping(ctx):
		line.stoppedBy = outcomeStopped
	case !p.cfg.Now().Before(end):
		line.stoppedBy = relateNoTime
	default:
		return false
	}
	return true
}

// compare asks the AI service once whether item and other speak of the same thing, and writes what it
// answers.
func (p *Pass) compare(ctx context.Context, line *relatedLine, item store.ComparedFiche, other store.Candidate, end time.Time) relateNext {
	if p.relateEnds(ctx, line, end) {
		return endStep
	}
	older, newer := item, other.ComparedFiche
	if older.ID > newer.ID {
		older, newer = newer, older
	}
	if slices.ContainsFunc(line.refused, func(r refusedPair) bool { return r.joins(older.Compared, newer.Compared) }) {
		return nextPair
	}
	pair := store.Relation{Older: older.Compared, Newer: newer.Compared, Model: p.cfg.Model, PromptVersion: p.cfg.Related.Version}
	fiches, ok := storedToCompare(older, newer, other.Subjects)
	if !ok {
		return p.writeRelation(ctx, line, pair, relateNotCompared)
	}
	body, err := relateBody(p.cfg.Model, *p.cfg.Related, fiches)
	if err != nil {
		return p.relateFailed(ctx, line, err)
	}

	call, err := p.reserveComparison(ctx, line, store.NewComparison{Item: item.Compared, Other: other.Compared}, body)
	switch {
	case errors.Is(err, store.ErrComparisonsOfAnalysis): // the answers lost count: the item leaves the queue
		return nextPair
	case errors.Is(err, store.ErrComparisonsOfDay):
		line.stoppedBy = relateOfDay
		return nextUser
	case errors.Is(err, store.ErrComparisonBudget):
		line.stoppedBy = outcomeBudget
		return nextUser
	case store.PairWithdrawn(err):
		line.withdrawn++
		return nextPair
	case err != nil:
		return p.relateFailed(ctx, line, err)
	}
	answer, err := p.sendComparison(ctx, call)
	if err != nil {
		return p.notCompared(ctx, line, pair, call, err)
	}
	if !p.settleAnswer(ctx, line, call, answer) {
		return nextUser
	}
	if next := p.requestsAccepted(ctx, line, pair); next != nextPair {
		return next
	}
	adds, class := readRelation(answer, fiches.Newer)
	pair.Adds = adds
	return p.writeRelation(ctx, line, pair, class)
}

// comparisonCall is a comparison that may leave: its highest cost is reserved.
type comparisonCall struct {
	id      int64
	body    []byte
	highest float64
}

// reserveComparison lets the comparison c leave with body, now, once ReserveComparison has read both items
// again and reserved its highest cost (RG-12, RG-81); its refusal is for the caller to judge.
func (p *Pass) reserveComparison(ctx context.Context, line *relatedLine, c store.NewComparison, body []byte) (comparisonCall, error) {
	now, call := p.cfg.Now(), comparisonCall{body: body, highest: highestRelateCost(body, p.cfg.Prices)}
	c.Model, c.MaxCostUSD, c.SentAt = p.cfg.Model, call.highest, now
	from, to := schedule.MonthBounds(now, p.cfg.Location)
	var err error
	if call.id, err = p.cfg.Store.ReserveComparison(ctx, line.userID, c, store.SpendLimits{From: from, To: to, BudgetUSD: p.cfg.BudgetUSD}); err != nil {
		return comparisonCall{}, err
	}
	line.compared++
	line.costUSD += call.highest
	return call, nil
}

func (p *Pass) sendComparison(ctx context.Context, call comparisonCall) (Result, error) {
	calling, cancel := context.WithTimeout(ctx, RelateTimeout)
	defer cancel()
	return p.cfg.Analyzer.Message(calling, bytes.NewReader(call.body), int64(len(call.body)))
}

// settleAnswer counts what answer cost, its reserve at most. It is false when the store refuses.
func (p *Pass) settleAnswer(ctx context.Context, line *relatedLine, call comparisonCall, answer Result) bool {
	line.inputTokens += answer.Usage.Input
	line.outputTokens += answer.Usage.Output
	cost := CallCost(answer.Usage, p.cfg.Prices)
	if cost > call.highest { // the reserve is an assumption, a token for 1.5 bytes (design D6)
		p.cfg.Logger.LogAttrs(ctx, slog.LevelWarn, "comparison over its reserve", slog.String("user_id", line.userID),
			slog.Int64("input_tokens", answer.Usage.Input), slog.Int64("output_tokens", answer.Usage.Output), slog.Int("body_bytes", len(call.body)),
			slog.Float64("cost_usd", cost), slog.Float64("reserved_usd", call.highest))
	}
	return p.settleComparison(ctx, line, call, store.ComparisonUsage{
		InputTokens: answer.Usage.Input, OutputTokens: answer.Usage.Output, CostUSD: min(cost, call.highest),
	})
}

// storedToCompare is the message that compares two stored fiches; ok is false for a pair that cannot be
// compared whole.
func storedToCompare(older, newer store.ComparedFiche, subjects []string) (fiches comparedFiches, ok bool) {
	before, err := ficheToCompare(older)
	if err != nil {
		return comparedFiches{}, false
	}
	after, err := ficheToCompare(newer)
	if err != nil {
		return comparedFiches{}, false
	}
	return fichesToCompare(before, after, subjects)
}

// notCompared ends call, which got no answer to read, for the reason of err (design D4).
func (p *Pass) notCompared(ctx context.Context, line *relatedLine, pair store.Relation, call comparisonCall, err error) relateNext {
	if p.stopping(ctx) {
		line.stoppedBy = outcomeStopped
		return endStep
	}
	if errors.Is(err, ErrUnreadableAnswer) { // of this pair: the next ones may be read
		if next := p.requestsAccepted(ctx, line, pair); next != nextPair {
			return next
		}
		return p.writeRelation(ctx, line, pair, relateUnreadable)
	}
	lost, ok := p.lostComparison(ctx, line, call, err)
	if !ok {
		return nextUser
	}
	if lost.alone {
		r := refusedPair{userID: line.userID, pair: pair}
		line.refused, p.refused = append(line.refused, r), append(p.refused, r)
		if len(p.refused) < refusedInARow {
			return nextPair
		}
		p.refused = nil // nothing is written: they are compared after the pause
	}
	return p.relateOut(line, lost)
}

// lostCall is why a comparison got no answer.
type lostCall struct {
	class, errorType string
	status           int
	alone            bool // the service refused this very request, and may accept the next ones
}

// lostComparison settles call, which got no answer for the reason of err. Only an error status of the client
// and an overload are known to be free; any other call may have been billed, and keeps its highest cost. It
// is false when the store refuses.
func (p *Pass) lostComparison(ctx context.Context, line *relatedLine, call comparisonCall, err error) (lostCall, bool) {
	var (
		rejected *RejectedError
		server   *ServerError
		answered immediateLine
	)
	lost := lostCall{class: p.noAnswerClass(err, &answered)}
	lost.status, lost.errorType = answered.status, answered.errorType
	free := errors.As(err, &rejected) || errors.As(err, &server) && server.Status == statusOverloaded
	lost.alone = rejected != nil && !refusesEveryRequest(rejected)
	return lost, !free || p.settleComparison(ctx, line, call, store.ComparisonUsage{})
}

// relateOut pauses the comparisons of every user: the service answers none.
func (p *Pass) relateOut(line *relatedLine, lost lostCall) relateNext {
	line.stoppedBy, line.status, line.errorType, line.level = lost.class, lost.status, lost.errorType, slog.LevelWarn
	p.relatedAfter = p.cfg.Now().Add(relatePause)
	return endStep
}

// requestsAccepted ends a row of refusals: the service has just accepted the request of accepted, so that
// it refused the pairs before it for themselves. They stay without link until a new analysis, and a request
// that fails never fails for ever; accepted has its own answer.
func (p *Pass) requestsAccepted(ctx context.Context, line *relatedLine, accepted store.Relation) relateNext {
	for _, r := range p.refused {
		if r.joins(accepted.Older, accepted.Newer) {
			continue
		}
		if _, err := p.keepRelation(ctx, r.userID, r.pair, relateRefused); err != nil {
			return p.relateFailed(ctx, line, err)
		}
	}
	p.refused = nil
	return nextPair
}

// statusOverloaded is the status of a service that has no room for a request, which it does not bill.
const statusOverloaded = 529

// refusesEveryRequest tells whether err holds for the next requests too: the key, the credit, the model
// or a rate limit, rather than this very request.
func refusesEveryRequest(err *RejectedError) bool {
	switch err.Status {
	case 401, 402, 403, 404, 429:
		return true
	}
	return err.Billing
}

// settleComparison replaces the highest cost of call by the real one, even when the backend stops meanwhile.
// It is false when the store refuses: the comparisons of the user end there.
func (p *Pass) settleComparison(ctx context.Context, line *relatedLine, call comparisonCall, used store.ComparisonUsage) bool {
	wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	err := p.cfg.Store.SettleComparison(wctx, line.userID, call.id, used)
	if err != nil && !errors.Is(err, store.ErrItemCostNotAdded) {
		p.relateFailed(wctx, line, err)
		return false
	}
	line.costUSD += used.CostUSD - call.highest
	if err != nil { // the month has the cost, the item nothing
		line.level, line.err = slog.LevelError, err
	}
	return true
}

// writeRelation writes pair, a link or a pair without link for the reason of class, and counts it.
func (p *Pass) writeRelation(ctx context.Context, line *relatedLine, pair store.Relation, class string) relateNext {
	written, err := p.keepRelation(ctx, line.userID, pair, class)
	switch {
	case err != nil:
		return p.relateFailed(context.WithoutCancel(ctx), line, err)
	case !written:
		line.withdrawn++
	case pair.Adds != "":
		line.links++
	default:
		line.without[class]++
	}
	return nextPair
}

// keepRelation writes pair of userID, even when the backend stops meanwhile: the answer is paid for. The
// error is that of the store; written is false when either item changed since it was read.
func (p *Pass) keepRelation(ctx context.Context, userID string, pair store.Relation, class string) (written bool, err error) {
	wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	if written, err = p.cfg.Store.WriteRelation(wctx, userID, pair); err != nil {
		return false, err
	}
	p.cfg.Logger.LogAttrs(ctx, slog.LevelDebug, "related pair", slog.String("user_id", userID),
		slog.String("older_id", pair.Older.ID), slog.String("newer_id", pair.Newer.ID),
		slog.Bool("written", written), slog.String("class", class))
	return written, nil
}

// relateFailed ends the comparisons of a user on an error of the store, or on a stop that cut it.
func (p *Pass) relateFailed(ctx context.Context, line *relatedLine, err error) relateNext {
	if p.stopping(ctx) {
		line.stoppedBy = outcomeStopped
		return endStep
	}
	line.stoppedBy, line.level, line.err = outcomeFailed, slog.LevelError, fmt.Errorf("relate items: %w", err)
	return nextUser
}

// logRelated writes the line of a user whose comparisons did something, at debug level when none left
// (design D14). What became of a request is never debug.
func (p *Pass) logRelated(ctx context.Context, line *relatedLine) {
	if line.compared == 0 && line.err == nil && len(line.asked) == 0 {
		if line.stoppedBy == "" && line.withdrawn == 0 && len(line.without) == 0 {
			return
		}
		line.level = slog.LevelDebug
	}
	unlinked := line.without[relateDifferent] + line.without[relateNothingMore]
	attrs := []slog.Attr{
		slog.String("user_id", line.userID), slog.Int("comparisons", line.compared), slog.Int("links", line.links),
		slog.Int("without_link", unlinked),
	}
	dropped := 0
	for _, class := range []string{relateForm, relateInvented, relateUnreadable} {
		dropped += line.without[class]
	}
	attrs = append(attrs, slog.Int("dropped", dropped))
	for _, class := range []string{relateForm, relateInvented, relateUnreadable, relateNotCompared} {
		if n := line.without[class]; n > 0 {
			attrs = append(attrs, slog.Int(class, n))
		}
	}
	if len(line.refused) > 0 {
		attrs = append(attrs, slog.Int(relateRefused, len(line.refused)))
	}
	if line.withdrawn > 0 {
		attrs = append(attrs, slog.Int("withdrawn", line.withdrawn))
	}
	attrs = append(attrs, line.asked.attrs()...)
	if waiting, err := p.cfg.Store.CountItemsToRelate(context.WithoutCancel(ctx), line.userID); err == nil {
		attrs = append(attrs, slog.Int("waiting", waiting))
	}
	attrs = append(attrs, slog.Int64("input_tokens", line.inputTokens), slog.Int64("output_tokens", line.outputTokens),
		slog.Float64("cost_usd", line.costUSD), slog.Int64("duration_ms", p.cfg.Now().Sub(line.start).Milliseconds()))
	if line.stoppedBy != "" {
		attrs = append(attrs, slog.String("stopped_by", line.stoppedBy))
	}
	if line.status != 0 {
		attrs = append(attrs, slog.Int("status", line.status))
	}
	if line.errorType != "" {
		attrs = append(attrs, slog.String("error_type", line.errorType))
	}
	if line.err != nil {
		attrs = append(attrs, slog.String("error", line.err.Error()))
	}
	p.cfg.Logger.LogAttrs(context.WithoutCancel(ctx), line.level, "related items", attrs...)
}

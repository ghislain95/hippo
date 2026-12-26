package analysis

import (
	"context"
	"errors"
	"slices"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file compares a fiche with those that its capture note names (E7-06, RG-158, capture-note design D18,
// D20), before the comparisons that Hippo makes by itself and within the same window. It makes no link and
// takes the place of none. Its queue is a query of the store, so that a restart loses nothing.

// compareRequests answers the requests of a user to compare, the oldest first. It is nextPair at the end of
// its queue: the other comparisons may leave.
func (p *Pass) compareRequests(ctx context.Context, line *relatedLine, end time.Time) relateNext {
	requests, err := p.cfg.Store.RequestsToCompare(ctx, line.userID, relateItems)
	if err != nil {
		return p.relateFailed(ctx, line, err)
	}
	for _, r := range requests {
		if next := p.compareRequest(ctx, line, r, end); next != nextPair {
			return next
		}
	}
	return nextPair
}

// pairEnd is what became of a pair of a requested comparison.
type pairEnd int

const (
	pairCompared pairEnd = iota // it gave rows
	pairNothing                 // it gave none, or is too long to leave whole
	pairOpen                    // an item changed, or the call was lost: a later follow-up may ask again
	pairSpent                   // each of its calls was lost
	pairUnpaid                  // the budget would not hold its call
	pairLater                   // the service stops, or fails: neither it nor the pairs before it are written
)

// compareRequest compares the item of r with each fiche that its words bring, then writes what the pairs
// gave, together. The step ends before the first pair or after the last, so that no answer paid is lost to
// the clock. When the money or an outage ends them early, those already compared are written; when the
// service stops, the next follow-up asks them all again.
func (p *Pass) compareRequest(ctx context.Context, line *relatedLine, r store.AskedRequest, end time.Time) relateNext {
	if p.relateEnds(ctx, line, end) {
		return endStep
	}
	item, others, err := p.cfg.Store.RequestedFiches(ctx, line.userID, r.Item.ID, r.Asked)
	switch {
	case err != nil:
		return p.relateFailed(ctx, line, err)
	case item.ID == "" || !item.AnalyzedAt.Equal(r.Item.AnalyzedAt): // it changed since the queue was read
		line.asked[askedWithdrawn]++
		return nextPair
	case len(others) == 0:
		return p.writeComparison(ctx, line, r, store.RequestNoFiche, nil)
	}
	var (
		compared []store.ComparedWith
		ends     []pairEnd
		next     relateNext
	)
	for _, other := range others {
		with, ended, after := p.comparePair(ctx, line, r, item, other)
		if ended == pairCompared {
			compared = append(compared, with)
		}
		if ends, next = append(ends, ended), after; next != nextPair || ended == pairUnpaid {
			break
		}
	}
	state := store.RequestNotSent
	switch {
	case next == nextUser, slices.Contains(ends, pairLater):
		return next
	case len(compared) > 0:
		state = store.RequestAnswered
	case slices.Contains(ends, pairUnpaid):
		state = store.RequestPostponed
	case slices.Contains(ends, pairOpen):
		return next
	case slices.Contains(ends, pairNothing):
		state = store.RequestNothing
	}
	if written := p.writeComparison(ctx, line, r, state, compared); written != nextPair {
		return written
	}
	return next
}

// comparePair asks the AI service once to set item beside other, and reads its answer.
func (p *Pass) comparePair(ctx context.Context, line *relatedLine, r store.AskedRequest, item, other store.ComparedFiche) (store.ComparedWith, pairEnd, relateNext) {
	none := store.ComparedWith{}
	if p.stopping(ctx) {
		line.stoppedBy = outcomeStopped
		return none, pairLater, endStep
	}
	request, ok, err := NewCompareRequest(p.cfg.Model, *p.cfg.Compare, item, other)
	if err != nil {
		return none, pairLater, p.relateFailed(ctx, line, err)
	}
	if !ok {
		return none, pairNothing, nextPair
	}
	call, err := p.reserveComparison(ctx, line, store.NewComparison{Item: item.Compared, Other: other.Compared, Asked: &r}, request.Body)
	switch {
	case errors.Is(err, store.ErrComparisonsOfAnalysis):
		return none, pairSpent, nextPair
	case errors.Is(err, store.ErrComparisonBudget):
		return none, pairUnpaid, nextPair
	case store.RequestWithdrawn(err):
		line.asked[askedWithdrawn]++
		return none, pairOpen, nextPair
	case err != nil:
		return none, pairLater, p.relateFailed(ctx, line, err)
	}
	line.asked[askedCalls]++

	answer, err := p.sendComparison(ctx, call)
	switch {
	case err != nil && p.stopping(ctx):
		line.stoppedBy = outcomeStopped
		return none, pairLater, endStep
	case errors.Is(err, ErrUnreadableAnswer):
		line.asked[askedUnreadable]++
		return none, pairNothing, nextPair
	case err != nil:
		lost, ok := p.lostComparison(ctx, line, call, err)
		if !ok {
			return none, pairLater, nextUser
		}
		if lost.alone {
			line.asked[askedRefused]++
			return none, pairOpen, nextPair
		}
		return none, pairOpen, p.relateOut(line, lost)
	}
	if !p.settleAnswer(ctx, line, call, answer) {
		return none, pairLater, nextUser
	}
	reading := request.Read(answer)
	for _, left := range reading.Dropped {
		line.asked[askedRow+left.Class]++
	}
	if reading.Unreadable {
		line.asked[askedUnreadable]++
	}
	if len(reading.Rows) == 0 {
		return none, pairNothing, nextPair
	}
	return store.ComparedWith{Other: other.Compared, Rows: reading.Rows}, pairCompared, nextPair
}

// writeComparison writes that the request r became state, with the fiches of its answer.
func (p *Pass) writeComparison(ctx context.Context, line *relatedLine, r store.AskedRequest, state string, fiches []store.ComparedWith) relateNext {
	if err := p.writeRequest(ctx, line.userID, line.asked, r, state, func(ctx context.Context) (bool, error) {
		return p.cfg.Store.AnswerComparison(ctx, line.userID, r, fiches, store.AnswerOrigin{Model: p.cfg.Model, PromptVersion: p.cfg.Compare.Version})
	}); err != nil {
		return p.relateFailed(context.WithoutCancel(ctx), line, err)
	}
	return nextPair
}

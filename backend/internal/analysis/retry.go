package analysis

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file asks for an answer once more when it was rejected (RG-35, haiku-5-5 design D11), in an
// immediate analysis and after the read of a batch. The rejected answer is settled before, its
// attempt counted. The caller holds the pass mutex and has an Analyzer.

// errNotWaiting: the item no longer waits for an analysis.
var errNotWaiting = errors.New("the item no longer waits for an analysis")

// askAgain sends the request of the item itemID of userID once more, whose answer was just
// rejected, then makes the second pass of the fiche it gave. The request is built again from the
// store, so that nothing that became private leaves (RG-12). hasTime tells whether a call may still
// start. It never asks a third time. Its errors are never the caller's: the item stays as the
// rejected answer left it, or as its new answer did. second is nil when there was none to make.
func (p *Pass) askAgain(work context.Context, userID, itemID string, hasTime func() bool) (retry *immediateLine, second *secondPass) {
	line := &immediateLine{userID: userID, itemID: itemID, again: true, start: p.cfg.Now(), level: slog.LevelInfo}
	p.retry(work, line, hasTime)
	if !line.sent && line.level == slog.LevelWarn && line.err == nil {
		line.level = slog.LevelInfo // an item left alone is no trouble
	}
	p.logImmediate(work, line)
	if line.outcome == itemAnalyzed && !line.unrecorded { // an unrecorded spend must not repeat (RG-81)
		second = p.completeAlone(work, userID, itemID, hasTime)
	}
	return line, second
}

// retry is askAgain without its log line nor its second pass.
func (p *Pass) retry(work context.Context, line *immediateLine, hasTime func() bool) {
	item, err := p.refusal(work, line)
	if err != nil {
		return
	}
	if !hasTime() {
		line.outcome = outcomeNoTime
		return
	}
	reqs, err := p.requestsOf(work, line)
	if err != nil {
		return
	}
	defer func() { _ = reqs.Close() }()  // the data of its unnamed files goes with them
	_, _ = p.ask(work, line, reqs, item) // what became of it is on line
}

// blocked tells that the call was not made for a reason that holds for the next items too.
func (l *immediateLine) blocked() bool {
	return !l.sent && (l.outcome == outcomeBudget || l.outcome == outcomeStopped || l.outcome == outcomeNoTime)
}

// unavailable tells that the call got no usable answer, or that its cost could not be recorded.
func (l *immediateLine) unavailable() bool { return l.sent && l.noAnswer || l.unrecorded }

// asLeft returns the item analysed as it is once the calls that followed its first one ended:
// ErrNotFound when it was deleted meanwhile, as the first answer left it when it cannot be read.
func (p *Pass) asLeft(ctx context.Context, analysed store.Item) (store.Item, error) {
	rctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	item, err := p.cfg.Store.Item(rctx, analysed.UserID, analysed.ID)
	switch {
	case errors.Is(err, store.ErrNotFound):
		return store.Item{}, fmt.Errorf("analyze item: deleted during a later call: %w", store.ErrNotFound)
	case err != nil:
		return analysed, nil //nolint:nilerr // the first answer is applied: the answer is the item it left
	}
	return item, nil
}

// timeLeft returns a hasTime that tells whether the reserve of a direct call is left before end.
func (p *Pass) timeLeft(end time.Time) func() bool {
	return func() bool { return end.Sub(p.cfg.Now()) >= directCallReserve }
}

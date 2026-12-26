package analysis

import (
	"context"
	"log/slog"

	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file holds what the two steps of the follow-up that answer the requests of the capture notes share
// (E7-06, RG-158, capture-note design D18): the write of what became of a request, and its counts.

// askedCounts are what a step did of the requests: the calls that left for them, what became of them by
// their state, and what was left out of their comparisons. Counts only: never a word of a note, a name to
// compare, a sentence, a row nor a title.
type askedCounts map[string]int

// The counts that are no state of a request.
const (
	askedCalls = "calls"
	// askedWithdrawn: the item, its note or a fiche changed before the call left, or before its answer.
	askedWithdrawn = "withdrawn"
	// askedRefused: the AI service refused a comparison, and that one only.
	askedRefused = "refused"
	// askedUnreadable: a comparison without an answer in the form asked.
	askedUnreadable = "unreadable"
	// askedRow starts the counts of the rows left out, by class.
	askedRow = "row_"
)

// attrs are the counts of c for the log line of its step, without those at zero.
func (c askedCounts) attrs() []slog.Attr {
	var attrs []slog.Attr
	for _, name := range []string{
		askedCalls, store.RequestAnswered, store.RequestNothing, store.RequestNoFiche, store.RequestNotSent, store.RequestPostponed,
		askedWithdrawn, askedRefused, askedUnreadable, askedRow + CompareForm, askedRow + CompareInvented, askedRow + CompareElsewhere,
	} {
		if n := c[name]; n > 0 {
			attrs = append(attrs, slog.Int("requests_"+name, n))
		}
	}
	return attrs
}

// writeRequest writes that the request r of userID became state, even when the backend stops meanwhile, and
// counts it; answer writes that of store.RequestAnswered. A request withdrawn since it was read gets nothing
// (RG-12). One that waits for the money says it once a month.
func (p *Pass) writeRequest(ctx context.Context, userID string, counts askedCounts, r store.AskedRequest, state string, answer func(context.Context) (bool, error)) error {
	wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	var (
		written bool
		err     error
	)
	switch state {
	case store.RequestAnswered:
		written, err = answer(wctx)
	case store.RequestPostponed:
		month, _ := schedule.MonthBounds(p.cfg.Now(), p.cfg.Location)
		written, err = p.cfg.Store.PostponeRequest(wctx, userID, r, month)
	default:
		written, err = p.cfg.Store.EndRequest(wctx, userID, r, state)
	}
	if err != nil {
		return err
	}
	switch {
	case written:
		counts[state]++
	case state != store.RequestPostponed:
		counts[askedWithdrawn]++
	}
	p.cfg.Logger.LogAttrs(ctx, slog.LevelDebug, "note request", slog.String("user_id", userID), slog.String("item_id", r.Item.ID),
		slog.String("kind", r.Kind), slog.String("state", state), slog.Bool("written", written))
	return nil
}

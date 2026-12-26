package analysis

import (
	"context"
	"errors"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file searches the web for what the capture notes ask (E7-06, RG-158, capture-note design D18, D19),
// before what the contents leave open and within the same window: the same call and the same reading, with a
// prompt of its own. Its queue is a query of the store, so that a restart loses nothing.

// searchRequests answers the requests of a user to search the web, the oldest first. It is nextWebItem at
// the end of its queue: what the contents leave open may leave.
func (p *Pass) searchRequests(ctx context.Context, line *webLogLine, end time.Time) webNext {
	searches, err := p.cfg.Store.RequestsToSearch(ctx, line.userID, webItems)
	if err != nil {
		return p.webFailed(ctx, line, err)
	}
	for _, search := range searches {
		if next := p.searchRequest(ctx, line, search, end); next != nextWebItem {
			return next
		}
	}
	return nextWebItem
}

// searchRequest asks the AI service once what a capture note asks, and writes what became of the request.
// One that got no answer still waits, until its calls are spent.
func (p *Pass) searchRequest(ctx context.Context, line *webLogLine, search store.AskedSearch, end time.Time) webNext {
	if p.webEnds(ctx, line, end) {
		return endWebStep
	}
	now := p.cfg.Now()
	request, err := NewAskedWebRequest(p.cfg.Model, *p.cfg.Asked, search.Item, search.Request.Passage, now.In(p.cfg.Location))
	if errors.Is(err, ErrRequestNotSent) { // the rest of the note changed since the analysis
		return p.writeSearch(ctx, line, search.Request, store.RequestNotSent, nil)
	}
	if err != nil {
		return p.webFailed(ctx, line, err)
	}

	answer, next, err := p.askWeb(ctx, line, search.Item, &search.Request, request, now)
	switch {
	case errors.Is(err, store.ErrWebOfAnalysis): // every call of the request was lost
		return p.writeSearch(ctx, line, search.Request, store.RequestNotSent, nil)
	case errors.Is(err, store.ErrWebCap), errors.Is(err, store.ErrWebBudget):
		return p.writeSearch(ctx, line, search.Request, store.RequestPostponed, nil)
	case store.RequestWithdrawn(err):
		line.asked[askedWithdrawn]++
		return nextWebItem
	case err != nil:
		return p.webFailed(ctx, line, err)
	case answer == nil:
		return next
	}

	reading := request.Read(*answer)
	for _, left := range reading.Dropped {
		line.dropped[left.Class]++
	}
	if reading.Cut {
		line.cut++
	}
	if len(reading.Sentences) == 0 {
		return p.writeSearch(ctx, line, search.Request, store.RequestNothing, nil)
	}
	return p.writeSearch(ctx, line, search.Request, store.RequestAnswered, reading.Sentences)
}

// writeSearch writes that the request r became state, with the sentences of its answer.
func (p *Pass) writeSearch(ctx context.Context, line *webLogLine, r store.AskedRequest, state string, sentences []store.WebSentence) webNext {
	if err := p.writeRequest(ctx, line.userID, line.asked, r, state, func(ctx context.Context) (bool, error) {
		return p.cfg.Store.AnswerSearch(ctx, line.userID, r, sentences, store.AnswerOrigin{Model: p.cfg.Model, PromptVersion: p.cfg.Asked.Version})
	}); err != nil {
		return p.webFailed(context.WithoutCancel(ctx), line, err)
	}
	return nextWebItem
}

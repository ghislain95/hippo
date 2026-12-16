package main

import (
	"context"
	"log/slog"
	"sync"
	"time"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/news"
	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// newsOptions is what the reading of the watch sources and the morning edition need (news-collect
// design D5, news-edition design D1).
type newsOptions struct {
	Store    *store.Store
	Feeds    extraction.FeedReaderOptions
	Location *time.Location // Europe/Paris
	Clock    schedule.Clock
	Logger   *slog.Logger
}

// newsStarter starts the reading of the watch sources: startNews, or its stand-in in a test.
type newsStarter func(ctx context.Context, opts newsOptions) (stop func())

// startNews gives each user the starting sources, then reads them at their reading times and makes
// the morning edition, in the background. stop cancels it, the reading or the edition under way
// included, and returns once nothing is being written any more: the store can then be closed.
func startNews(ctx context.Context, opts newsOptions) (stop func()) {
	maker := edition.NewMaker(edition.Options{
		Store: opts.Store, Location: opts.Location, Clock: opts.Clock, Logger: opts.Logger,
	})
	collector := news.NewCollector(news.Options{
		Store:      opts.Store,
		Reader:     extraction.NewFeedReader(opts.Feeds),
		Sources:    news.StartingSources(),
		Location:   opts.Location,
		Clock:      opts.Clock,
		Logger:     opts.Logger,
		AfterRound: maker.Make,
	})
	// Its own context: a server that fails without any signal stops it too.
	ctx, cancel := context.WithCancel(ctx)
	var wg sync.WaitGroup
	wg.Go(func() { collector.Run(ctx) })
	return func() {
		cancel()
		wg.Wait()
	}
}

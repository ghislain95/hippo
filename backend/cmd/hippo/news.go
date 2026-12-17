package main

import (
	"context"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/news"
	"github.com/ghislain95/hippo/backend/internal/newswriting"
	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// newsOptions is what the reading of the watch sources and the morning edition need (news-collect
// design D5, news-edition design D1, news-writing design D1).
type newsOptions struct {
	Store     *store.Store
	Catalogue store.FeedCatalogue // what each user starts with
	Feeds     extraction.FeedReaderOptions
	// Sites reads what the sites of the articles let the AI read; asked by an edition that the AI
	// tells only.
	Sites extraction.SiteReaderOptions
	// Analyzer is the client of the AI, nil without ANTHROPIC_API_KEY: the editions are then made
	// without it (RG-116).
	Analyzer analysis.Analyzer
	// Invented finds in a text the facts that its sources do not hold (RG-119). Without it nothing
	// is written: no figure leaves unchecked.
	Invented  func(text string, sources ...string) int
	BudgetUSD float64        // MONTHLY_BUDGET_USD, shared with the captures (RG-81)
	Location  *time.Location // Europe/Paris
	Clock     schedule.Clock
	Logger    *slog.Logger
}

// newsStarter starts the reading of the watch sources: startNews, or its stand-in in a test.
type newsStarter func(ctx context.Context, opts newsOptions) (stop func(), err error)

// startNews gives each user what they start with, then reads their sources at their reading times and makes
// the morning edition, in the background. stop cancels it, the reading or the edition under way
// included, and returns once nothing is being written any more: the store can then be closed. An
// error is one of the build: nothing is started.
func startNews(ctx context.Context, opts newsOptions) (stop func(), err error) {
	makerOptions := edition.Options{
		Store: opts.Store, Location: opts.Location, Clock: opts.Clock, Logger: opts.Logger,
	}
	// The field stays nil without a writer: a nil *newswriting.Writer in it would not be nil.
	if opts.Analyzer != nil && opts.Invented != nil {
		writer, err := newswriting.New(newswriting.Options{
			Caller: opts.Analyzer, Ledger: opts.Store, Invented: opts.Invented, BudgetUSD: opts.BudgetUSD,
			Location: opts.Location, Now: opts.Clock.Now, Logger: opts.Logger,
		})
		if err != nil {
			return nil, fmt.Errorf("start the morning editions: %w", err)
		}
		makerOptions.Writer = writer
		// A new reader at each try: what a site answered one morning says nothing of the next.
		makerOptions.NewSites = func() edition.Sites { return extraction.NewSiteReader(opts.Sites) }
	}
	maker := edition.NewMaker(makerOptions)
	collector := news.NewCollector(news.Options{
		Store:      opts.Store,
		Reader:     extraction.NewFeedReader(opts.Feeds),
		Catalogue:  opts.Catalogue,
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
	}, nil
}

// Package news is the domain of the watch (« veille »): the sources a user follows and the
// articles they announce, read during the day without any AI call (RG-110 to RG-113, ADR-0041).
// A watch article is not an item: it lives in its own table, outside the library, the search,
// the synchronisation, the export and the analysis. The feeds are downloaded by
// extraction.FeedReader, the only code that contacts their sites; nothing here leads to the AI.
package news

import (
	"context"
	"log/slog"
	"time"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// retryInterval is the longest wait between two rounds: a source left unrecorded (no network, a
// write refused) is asked again, and a NAS that slept past a reading time catches it up, within
// that time (design D5).
const retryInterval = 15 * time.Minute

// Options configures a Collector. Every field is required.
type Options struct {
	Store  *store.Store
	Reader *extraction.FeedReader
	// Sources is the starting list each user gets: StartingSources in production.
	Sources  []store.FeedSource
	Location *time.Location // Europe/Paris
	Clock    schedule.Clock
	// Logger receives counts, the keys of the starting list and classes of failure only: never
	// a title, a summary, an address, a host nor the text of a network error (design D12).
	Logger *slog.Logger
	// AfterRound is called at the end of every turn of the loop once the sources are
	// synchronised, rounds without any source to read included: the morning edition
	// (edition.Maker.Make, news-edition design D1). The next round waits for it.
	AfterRound func(context.Context)
}

// Collector reads the sources of every user.
type Collector struct {
	store    *store.Store
	reader   *extraction.FeedReader
	sources  []store.FeedSource
	location *time.Location
	clock    schedule.Clock
	logger   *slog.Logger

	afterRound func(context.Context)
}

// NewCollector returns a collector configured by opts.
func NewCollector(opts Options) *Collector {
	return &Collector{
		store: opts.Store, reader: opts.Reader, sources: opts.Sources,
		location: opts.Location, clock: opts.Clock, logger: opts.Logger, afterRound: opts.AfterRound,
	}
}

// Run gives each user the starting sources, then reads the sources at each reading time, until
// ctx is done. AfterRound is called in the same goroutine, never beside a reading. A reading
// under way when ctx is done is abandoned and leaves no trace. Run
// returns once nothing is being written any more, so that the store can be closed.
func (c *Collector) Run(ctx context.Context) {
	synced := false
	for {
		start := c.clock.Now()
		var err error
		if !synced {
			err = c.syncSources(ctx)
			synced = err == nil
		}
		if synced {
			err = c.Collect(ctx)
		}
		if ctx.Err() != nil {
			return
		}
		if err != nil {
			// The store's errors name tables and statements, never a value of a row.
			c.logger.ErrorContext(ctx, "news round failed", slog.String("error", err.Error()))
		}
		if synced {
			c.afterRound(ctx)
		}
		// From the start of the round: a reading time reached while it ran is not skipped.
		wait := min(nextReadingTime(start, c.location).Sub(c.clock.Now()), retryInterval)
		select {
		case <-ctx.Done():
			return
		case <-c.clock.After(wait):
		}
	}
}

// syncSources writes the starting list over the sources of each user (RG-110, design D3).
func (c *Collector) syncSources(ctx context.Context) error {
	users, err := c.store.UserIDs(ctx)
	if err != nil {
		return err
	}
	for _, userID := range users {
		counts, err := c.store.SyncFeeds(ctx, userID, c.sources)
		if err != nil {
			return err
		}
		c.logger.InfoContext(ctx, "news sources synchronised", slog.Int("added", counts.Added),
			slog.Int("changed", counts.Changed), slog.Int("deactivated", counts.Deactivated))
	}
	return nil
}

// Package news is the domain of the watch (« veille »): the sources a user follows and the
// articles they announce, read during the day without any AI call (RG-110 to RG-113, ADR-0041).
// A watch article is not an item: it lives in its own table, outside the library, the search,
// the synchronisation, the export and the analysis. The feeds are downloaded by
// extraction.FeedReader, and those the user adds found by extraction.FeedFinder, the only code that
// contacts their sites; nothing here leads to the AI. What a user follows is read and changed by
// Choices (RG-126, RG-127).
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
	// Catalogue is what each user starts with, and what corrects their sources: DefaultCatalogue().Feeds
	// in production.
	Catalogue store.FeedCatalogue
	Location  *time.Location // Europe/Paris
	Clock     schedule.Clock
	// Logger receives counts, the keys of the sources and classes of failure only: never a title, a
	// summary, an address, a host nor the text of a network error (design D12). The key of a source
	// the user added says nothing of it.
	Logger *slog.Logger
	// AfterRound is called at the end of every turn of the loop once the catalogue is
	// applied, rounds without any source to read included: the morning edition
	// (edition.Maker.Make, news-edition design D1). The next round waits for it.
	AfterRound func(context.Context)
}

// Collector reads the sources of every user.
type Collector struct {
	store     *store.Store
	reader    *extraction.FeedReader
	catalogue store.FeedCatalogue
	location  *time.Location
	clock     schedule.Clock
	logger    *slog.Logger

	afterRound func(context.Context)
}

// NewCollector returns a collector configured by opts.
func NewCollector(opts Options) *Collector {
	return &Collector{
		store: opts.Store, reader: opts.Reader, catalogue: opts.Catalogue,
		location: opts.Location, clock: opts.Clock, logger: opts.Logger, afterRound: opts.AfterRound,
	}
}

// Run gives each user what they start with, then reads the sources at each reading time, until
// ctx is done. AfterRound is called in the same goroutine, never beside a reading. A reading
// under way when ctx is done is abandoned and leaves no trace. Run
// returns once nothing is being written any more, so that the store can be closed.
func (c *Collector) Run(ctx context.Context) {
	applied := false
	for {
		start := c.clock.Now()
		var err error
		if !applied {
			err = c.applyCatalogue(ctx)
			applied = err == nil
		}
		if applied {
			err = c.Collect(ctx)
		}
		if ctx.Err() != nil {
			return
		}
		if err != nil {
			// The store's errors name tables and statements, never a value of a row.
			c.logger.ErrorContext(ctx, "news round failed", slog.String("error", err.Error()))
		}
		if applied {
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

// applyCatalogue gives each user what they start with, once, and corrects their sources (RG-110,
// news-sources design D1).
func (c *Collector) applyCatalogue(ctx context.Context) error {
	users, err := c.store.UserIDs(ctx)
	if err != nil {
		return err
	}
	for _, userID := range users {
		applied, err := c.store.ApplyCatalogue(ctx, userID, c.catalogue)
		if err != nil {
			return err
		}
		if applied.Started {
			c.logger.InfoContext(ctx, "news choices started", slog.Int("topics", applied.Topics),
				slog.Int("added", applied.Added), slog.Int("links", applied.Links), slog.Int("changed", applied.Changed))
			continue
		}
		c.logger.InfoContext(ctx, "news sources synchronised", slog.Int("changed", applied.Changed))
	}
	return nil
}

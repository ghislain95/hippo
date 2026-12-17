package news

import (
	"context"
	"errors"
	"log/slog"
	"slices"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// maxArticleAge is the age, at the reading, beyond which an article is not collected. It also
// keeps an article deleted after store.FeedEntryRetention from coming back while its source
// still announces it.
const maxArticleAge = 7 * 24 * time.Hour

// Collect does one round: for each user on their own (RG-90), it asks the sources that are due,
// one after the other, and returns once everything is saved. It calls no AI. A source whose
// reading could not be saved is logged and stays due. The error is the one of ctx when it is
// done, or of a store that cannot be read.
func (c *Collector) Collect(ctx context.Context) error {
	users, err := c.store.UserIDs(ctx)
	if err != nil {
		return err
	}
	var errs []error
	for _, userID := range users {
		err := c.collectUser(ctx, userID)
		if ctx.Err() != nil {
			return ctx.Err()
		}
		errs = append(errs, err)
	}
	return errors.Join(errs...)
}

// round is what a round did for one user. Each source counts once, in read (a whole feed),
// unchanged, partial or failed, or nowhere when nothing was recorded of it.
type round struct {
	userID                           string
	read, unchanged, partial, failed int
	added, updated, ignored          int
}

// silence is a failure without any answer, held until the end of the round: it is the one of the
// source only if another site answered (design D6).
type silence struct {
	feed    store.Feed
	at      time.Time
	failure *extraction.FeedError
}

// collectUser asks the sources of userID that are due. Without any, it logs nothing.
func (c *Collector) collectUser(ctx context.Context, userID string) error {
	start := c.clock.Now()
	feeds, err := c.store.ActiveFeeds(ctx, userID)
	if err != nil {
		return err
	}
	last := lastReadingTime(start, c.location)
	feeds = slices.DeleteFunc(feeds, func(f store.Feed) bool { return !due(f, start, last) })
	if len(feeds) == 0 {
		return nil
	}

	r := round{userID: userID}
	asked := 0
	var silences []silence
	for _, f := range feeds {
		// A round may last half an hour: the user may have cut this source, or moved it, since.
		f, err := c.store.ActiveFeed(ctx, userID, f.ID)
		if errors.Is(err, store.ErrNotFound) {
			continue
		}
		if err != nil {
			return err
		}
		asked++
		at := c.clock.Now()
		request := extraction.FeedRequest{URL: f.URL, ETag: f.ETag, LastModified: f.LastModified}
		if f.LastAttemptAt != nil && f.LastAttemptAt.After(at) {
			// Read under a clock that was wrong: articles may have been refused as too old, or
			// deleted. The whole feed is asked, not what changed since.
			request.ETag, request.LastModified = "", ""
		}
		feed, err := c.reader.Read(ctx, request)
		var failure *extraction.FeedError
		switch {
		case err == nil:
			c.saveReading(ctx, &r, f, at, feed)
		case !errors.As(err, &failure):
			return err // the service is stopping
		case failure.Answered:
			c.saveFailure(ctx, &r, f, at, failure)
		default:
			silences = append(silences, silence{feed: f, at: at, failure: failure})
		}
		if ctx.Err() != nil {
			return ctx.Err()
		}
	}
	if asked == 0 {
		return nil
	}
	outcome, level := "ok", slog.LevelInfo
	if len(silences) == asked {
		// No site answered: the network of the NAS is at fault, and every source stays due.
		outcome, level = "network", slog.LevelWarn
		silences = nil
	}
	for _, s := range silences {
		c.saveFailure(ctx, &r, s.feed, s.at, s.failure)
	}
	if ctx.Err() != nil {
		return ctx.Err()
	}
	c.logger.Log(ctx, level, "news round", slog.String("outcome", outcome),
		slog.Int("read", r.read), slog.Int("unchanged", r.unchanged), slog.Int("partial", r.partial), slog.Int("failed", r.failed),
		slog.Int("added", r.added), slog.Int("updated", r.updated), slog.Int("ignored", r.ignored),
		slog.Duration("duration", c.clock.Now().Sub(start)))
	return nil
}

// saveReading records what the site of f answered at at. The validators are kept with the
// articles of a whole feed only: after a reading in part, the next one asks for everything.
func (c *Collector) saveReading(ctx context.Context, r *round, f store.Feed, at time.Time, feed extraction.Feed) {
	entries, latest, ignored := articles(feed.Entries, f.LinkOnly, at)
	reading := store.FeedReading{Asked: &f, At: at, NotModified: feed.NotModified, LatestArticle: latest, Entries: entries}
	if !feed.Partial {
		reading.ETag, reading.LastModified = feed.ETag, feed.LastModified
	}
	saved, err := c.store.SaveReading(ctx, r.userID, f.ID, reading)
	if err != nil {
		c.notSaved(ctx, f, err)
		return
	}
	r.added += saved.Added
	r.updated += saved.Updated
	r.ignored += ignored
	switch {
	case feed.NotModified:
		r.unchanged++
	case feed.Partial:
		r.partial++
		c.logger.WarnContext(ctx, "news source read in part", slog.String("feed", f.Key))
	default:
		r.read++
	}
	if f.FailingSince != nil {
		c.logger.InfoContext(ctx, "news source recovered", slog.String("feed", f.Key), slog.String("reason", f.FailureReason))
	}
}

// saveFailure records that the reading of f at at failed.
func (c *Collector) saveFailure(ctx context.Context, r *round, f store.Feed, at time.Time, failure *extraction.FeedError) {
	if err := c.store.SaveReadingFailure(ctx, r.userID, f.ID, store.ReadingFailure{Asked: &f, At: at, Reason: failure.Reason}); err != nil {
		c.notSaved(ctx, f, err)
		return
	}
	r.failed++
	if f.FailingSince == nil {
		c.logger.WarnContext(ctx, "news source failing", slog.String("feed", f.Key),
			slog.String("reason", failure.Reason), slog.Int("status", failure.Status))
	}
}

// notSaved logs that nothing of the reading of f was recorded: the source stays due. A stop is
// no error, nor is a source the user moved, retried or turned on meanwhile: it is to read at once, and no
// source is ever deleted.
func (c *Collector) notSaved(ctx context.Context, f store.Feed, err error) {
	if ctx.Err() != nil || errors.Is(err, store.ErrNotFound) {
		return
	}
	// The store's errors name tables and statements, never a value of a row.
	c.logger.ErrorContext(ctx, "news reading not saved", slog.String("feed", f.Key), slog.String("error", err.Error()))
}

// articles returns the entries of a feed read at at that are kept, the date of the latest one, kept
// or not, and the number of those ignored for want of a title, a web link or a readable date
// (RG-113). An entry older than maxArticleAge is left out, a date to come becomes at, and of two
// entries with the same normalised link (RG-05) the first is kept. A link-only source keeps no
// summary (RG-112).
func articles(entries []extraction.FeedEntry, linkOnly bool, at time.Time) (kept []store.FeedEntry, latest time.Time, ignored int) {
	seen := map[string]bool{}
	for _, e := range entries {
		if !e.IsArticle() || e.PublishedAt.IsZero() {
			ignored++
			continue
		}
		if e.PublishedAt.After(at) {
			e.PublishedAt = at
		}
		if e.PublishedAt.After(latest) {
			latest = e.PublishedAt
		}
		if e.PublishedAt.Before(at.Add(-maxArticleAge)) {
			continue
		}
		article := store.FeedEntry{
			URL: e.URL, NormalizedURL: capture.Normalize(e.URL), Title: e.Title, Summary: e.Summary, PublishedAt: e.PublishedAt,
		}
		if seen[article.NormalizedURL] {
			continue
		}
		seen[article.NormalizedURL] = true
		if linkOnly {
			article.Summary = ""
		}
		kept = append(kept, article)
	}
	return kept, latest, ignored
}

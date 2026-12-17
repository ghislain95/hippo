package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"
)

// The sources of the watch and their articles (RG-110 to RG-113, news-collect design D2). They
// are not items: neither table is synced, and no write here advances the modification sequence.

// The sections of the watch (RG-110).
const (
	SectionGeneral = "general"
	SectionTech    = "tech"
)

// FeedSource is a source as the catalogue gives it: the facts it corrects at each start, by key
// (news-sources design D1).
type FeedSource struct {
	Key  string
	Name string
	// Media is the publisher of the source: two sources of one media count for one (RG-115).
	Media    string
	Section  string // SectionGeneral or SectionTech
	URL      string
	Site     string // the host of its site, shown
	Language string // « fr », « en »; "" when not said
	// LinkOnly: only the title, the link and the dates of its articles are kept (RG-112).
	LinkOnly bool
}

// readFeeds is the condition of a source f (feeds) that is read: not cut and, outside the general
// news, used by a followed topic (RG-111, RG-127). What is read and what feeds an edition share it.
const readFeeds = `f.active = 1 AND (f.section = '` + SectionGeneral + `'
	OR EXISTS (SELECT 1 FROM feed_topics l WHERE l.feed_id = f.id AND l.user_id = f.user_id))`

// Feed is a source to read, with what its next reading needs.
type Feed struct {
	ID       int64
	Key      string
	URL      string
	LinkOnly bool
	// ETag and LastModified are the validators the site gave with the last complete reading,
	// "" when there is none.
	ETag, LastModified string
	LastAttemptAt      *time.Time // nil: to read at once
	FailingSince       *time.Time // nil: the last reading succeeded, or there was none
	FailureReason      string     // the class of the last failure, "" when not failing
}

// ActiveFeeds returns the sources of userID to read (readFeeds), in the order they were added.
func (s *Store) ActiveFeeds(ctx context.Context, userID string) ([]Feed, error) {
	return s.activeFeeds(ctx, userID, 0)
}

// ActiveFeed returns the source id of userID as it is now, or ErrNotFound when it is not to read, or no
// longer.
func (s *Store) ActiveFeed(ctx context.Context, userID string, id int64) (Feed, error) {
	feeds, err := s.activeFeeds(ctx, userID, id)
	if err != nil {
		return Feed{}, err
	}
	if len(feeds) == 0 {
		return Feed{}, ErrNotFound
	}
	return feeds[0], nil
}

// activeFeeds reads the sources of userID to read, or the one of id alone when it is not 0.
func (s *Store) activeFeeds(ctx context.Context, userID string, id int64) ([]Feed, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, key, url, link_only, coalesce(etag, ''), coalesce(last_modified, ''),
		   last_attempt_at, failing_since, coalesce(failure_reason, '')
		 FROM feeds f WHERE f.user_id = ?1 AND (?2 = 0 OR f.id = ?2) AND `+readFeeds+` ORDER BY f.id`, userID, id)
	if err != nil {
		return nil, fmt.Errorf("list feeds: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var feeds []Feed
	for rows.Next() {
		var (
			f                Feed
			attempt, failing sql.Null[string]
		)
		if err := rows.Scan(&f.ID, &f.Key, &f.URL, &f.LinkOnly, &f.ETag, &f.LastModified,
			&attempt, &failing, &f.FailureReason); err != nil {
			return nil, fmt.Errorf("list feeds: %w", err)
		}
		for _, date := range []struct {
			raw  sql.Null[string]
			dest **time.Time
		}{{attempt, &f.LastAttemptAt}, {failing, &f.FailingSince}} {
			if !date.raw.Valid {
				continue
			}
			parsed, err := parseTime(date.raw.V)
			if err != nil {
				return nil, fmt.Errorf("list feeds: %w", err)
			}
			*date.dest = &parsed
		}
		feeds = append(feeds, f)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list feeds: %w", err)
	}
	return feeds, nil
}

// FeedEntry is a watch article as its source announced it: not an item (RG-113).
type FeedEntry struct {
	URL           string
	NormalizedURL string // RG-05, the key of an article within its source
	Title         string
	Summary       string // "" when there is none, stored as NULL
	PublishedAt   time.Time
}

// FeedReading is a successful reading of a source.
type FeedReading struct {
	// Asked is the source as it was when it was asked: nothing is saved when its address or its last
	// attempt changed since, by the user who moved it, retried it or turned it on. nil when the caller
	// does not check it.
	Asked *Feed
	// At is the time of the reading: the last attempt and the last success of the source, and
	// the collection date of its new articles.
	At time.Time
	// NotModified: the site answered that nothing changed; the stored validators stay.
	NotModified bool
	// ETag and LastModified replace the stored validators, unless NotModified; "" clears them: a
	// reading in part gives none, so that the next one asks for the whole feed.
	ETag, LastModified string
	// LatestArticle is the date of the latest entry the feed announced, kept or not; zero without
	// any.
	LatestArticle time.Time
	Entries       []FeedEntry
}

// SavedReading is what SaveReading wrote, in articles.
type SavedReading struct {
	Added, Updated int
}

// SaveReading writes a successful reading of the source feedID of userID: its articles and the
// facts about the source together, or nothing (design D9). An article already known by its
// normalised link takes the title and the summary of the reading where one differs; its link
// and its two dates are written once. The failure of the source, if any, is cleared. An unknown
// source, another user's (RG-90) or one that changed since it was asked returns ErrNotFound.
func (s *Store) SaveReading(ctx context.Context, userID string, feedID int64, reading FeedReading) (SavedReading, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return SavedReading{}, fmt.Errorf("save reading: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	at, latest := reading.At.UTC().Format(TimeLayout), ""
	if !reading.LatestArticle.IsZero() {
		latest = reading.LatestArticle.UTC().Format(TimeLayout)
	}
	var linkOnly bool
	address, attempt := reading.Asked.guard()
	// The latest article stays the latest one ever announced, but for a date left by a clock that was
	// wrong.
	err = tx.QueryRowContext(ctx,
		`UPDATE feeds SET last_attempt_at = ?1, last_success_at = ?1, failing_since = NULL, failure_reason = NULL,
		   etag          = CASE WHEN ?2 THEN etag          ELSE nullif(?3, '') END,
		   last_modified = CASE WHEN ?2 THEN last_modified ELSE nullif(?4, '') END,
		   last_article_at = nullif(max(CASE WHEN last_article_at <= ?1 THEN last_article_at ELSE '' END, ?7), '')
		 WHERE user_id = ?5 AND id = ?6 AND (?8 = '' OR url = ?8 AND last_attempt_at IS ?9) RETURNING link_only`,
		at, reading.NotModified, reading.ETag, reading.LastModified, userID, feedID, latest, address, attempt).Scan(&linkOnly)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return SavedReading{}, ErrNotFound
	case err != nil:
		return SavedReading{}, fmt.Errorf("save reading: %w", err)
	}
	saved, err := saveEntries(ctx, tx, userID, feedID, linkOnly, at, reading.Entries)
	if err != nil {
		return SavedReading{}, err
	}
	if err := tx.Commit(); err != nil {
		return SavedReading{}, fmt.Errorf("save reading: %w", err)
	}
	return saved, nil
}

// saveEntries writes the articles of a reading made at at, inside tx.
func saveEntries(ctx context.Context, tx *sql.Tx, userID string, feedID int64, linkOnly bool, at string, entries []FeedEntry) (SavedReading, error) {
	if len(entries) == 0 {
		return SavedReading{}, nil
	}
	count := func() (n int, err error) {
		err = tx.QueryRowContext(ctx,
			`SELECT COUNT(*) FROM feed_entries WHERE user_id = ? AND feed_id = ?`, userID, feedID).Scan(&n)
		return n, err
	}
	before, err := count()
	if err != nil {
		return SavedReading{}, fmt.Errorf("save reading: count articles: %w", err)
	}
	upsert, err := tx.PrepareContext(ctx,
		`INSERT INTO feed_entries (user_id, feed_id, link_only, url, normalized_url, title, summary, published_at, collected_at)
		 VALUES (?, ?, ?, ?, ?, ?, nullif(?, ''), ?, ?)
		 ON CONFLICT (user_id, feed_id, normalized_url) DO UPDATE SET title = excluded.title, summary = excluded.summary
		 WHERE title IS NOT excluded.title OR summary IS NOT excluded.summary`)
	if err != nil {
		return SavedReading{}, fmt.Errorf("save reading: articles: %w", err)
	}
	defer func() { _ = upsert.Close() }() // ends with the transaction
	written := 0
	for _, e := range entries {
		result, err := upsert.ExecContext(ctx, userID, feedID, linkOnly, e.URL, e.NormalizedURL, e.Title, e.Summary,
			e.PublishedAt.UTC().Format(TimeLayout), at)
		if err != nil {
			return SavedReading{}, fmt.Errorf("save reading: article: %w", err)
		}
		n, err := result.RowsAffected()
		if err != nil {
			return SavedReading{}, fmt.Errorf("save reading: article: %w", err)
		}
		written += int(n)
	}
	after, err := count()
	if err != nil {
		return SavedReading{}, fmt.Errorf("save reading: count articles: %w", err)
	}
	return SavedReading{Added: after - before, Updated: written - (after - before)}, nil
}

// ReadingFailure is a reading of a source that failed.
type ReadingFailure struct {
	Asked  *Feed // as in FeedReading
	At     time.Time
	Reason string // its class, never the text of an error
}

// guard gives the address and the last attempt of f, as stored, for a write to check that they have not
// changed; "" for no check when f is nil.
func (f *Feed) guard() (address string, attempt *string) {
	if f == nil {
		return "", nil
	}
	if f.LastAttemptAt != nil {
		stored := f.LastAttemptAt.UTC().Format(TimeLayout)
		attempt = &stored
	}
	return f.URL, attempt
}

// SaveReadingFailure records a failed reading of the source feedID of userID: its class, and since
// when the source fails, the first failure since its last success. A date later than the one of the
// failure, left by a clock that was wrong, becomes that one. The last success stays, and so do the
// validators, unless the last attempt is dated after the failure: what was kept under the wrong clock
// says nothing, and the next reading must give the whole feed. It returns ErrNotFound as SaveReading
// does.
func (s *Store) SaveReadingFailure(ctx context.Context, userID string, feedID int64, failure ReadingFailure) error {
	address, attempt := failure.Asked.guard()
	result, err := s.db.ExecContext(ctx,
		`UPDATE feeds SET last_attempt_at = ?1, failing_since = min(coalesce(failing_since, ?1), ?1), failure_reason = ?2,
		   etag          = CASE WHEN last_attempt_at > ?1 THEN NULL ELSE etag          END,
		   last_modified = CASE WHEN last_attempt_at > ?1 THEN NULL ELSE last_modified END
		 WHERE user_id = ?3 AND id = ?4 AND (?5 = '' OR url = ?5 AND last_attempt_at IS ?6)`,
		failure.At.UTC().Format(TimeLayout), failure.Reason, userID, feedID, address, attempt)
	if err != nil {
		return fmt.Errorf("save reading failure: %w", err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("save reading failure: %w", err)
	}
	if n == 0 {
		return ErrNotFound
	}
	return nil
}

// FeedEntryRetention is how long a watch article is kept after it was collected (RG-113).
const FeedEntryRetention = 30 * 24 * time.Hour

// feedSilence is how long a source may go without being asked before its validators are dropped
// by the purge: an active source is asked every day at least, so that a longer silence means a
// service stopped for days, or a clock that is wrong.
const feedSilence = 7 * 24 * time.Hour

// PurgeFeedEntries deletes every watch article collected before before, FeedEntryRetention ago,
// and returns how many. They leave no tombstone: they are not synced.
//
// With a clock set weeks ahead, it deletes articles that their source still announces. The
// sources not asked for feedSilence therefore lose their validators in the same transaction:
// asked in full once the clock is right, they give those articles again (design D10).
//
// Maintenance across users, like PurgeTombstones: no statement filters user_id. It reads no
// content and answers no client (the documented exception to RG-90).
func (s *Store) PurgeFeedEntries(ctx context.Context, before time.Time) (int, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, fmt.Errorf("purge feed entries: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	result, err := tx.ExecContext(ctx, `DELETE FROM feed_entries WHERE collected_at < ?`, before.UTC().Format(TimeLayout))
	if err != nil {
		return 0, fmt.Errorf("purge feed entries: %w", err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return 0, fmt.Errorf("purge feed entries: %w", err)
	}
	silent := before.Add(FeedEntryRetention - feedSilence).UTC().Format(TimeLayout)
	if _, err := tx.ExecContext(ctx,
		`UPDATE feeds SET etag = NULL, last_modified = NULL WHERE last_attempt_at < ?`, silent); err != nil {
		return 0, fmt.Errorf("purge feed entries: validators: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return 0, fmt.Errorf("purge feed entries: %w", err)
	}
	return int(n), nil
}

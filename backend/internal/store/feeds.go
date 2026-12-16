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

// FeedSource is a source as the starting list gives it: the five facts the list owns at every
// start, by key (design D3).
type FeedSource struct {
	Key  string
	Name string
	// Media is the publisher of the source: two sources of one media count for one (RG-115).
	Media   string
	Section string // SectionGeneral or SectionTech
	URL     string
	// LinkOnly: only the title, the link and the dates of its articles are kept (RG-112).
	LinkOnly bool
}

// FeedSync is what SyncFeeds changed, in sources.
type FeedSync struct {
	Added, Changed, Deactivated int
}

// SyncFeeds writes the list sources over the sources of userID, in one transaction (design D3):
// an unknown key is inserted, active; a known one takes the name, media, section, address and
// link-only of the list, active left alone; a key gone from the list becomes inactive, its
// articles kept.
// A new address or link-only value also clears the validators, the last attempt and the failure,
// so that the source is read at once and in full. A source that becomes link-only loses its
// summaries first (RG-112): the database refuses the change while one remains.
func (s *Store) SyncFeeds(ctx context.Context, userID string, sources []FeedSource) (FeedSync, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return FeedSync{}, fmt.Errorf("sync feeds: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	stored, err := storedFeeds(ctx, tx, userID)
	if err != nil {
		return FeedSync{}, err
	}
	var counts FeedSync
	listed := map[string]bool{}
	for _, source := range sources {
		listed[source.Key] = true
		current, known := stored[source.Key]
		switch {
		case !known:
			if _, err := tx.ExecContext(ctx,
				`INSERT INTO feeds (user_id, key, name, media, section, url, link_only) VALUES (?, ?, ?, ?, ?, ?, ?)`,
				userID, source.Key, source.Name, source.Media, source.Section, source.URL, source.LinkOnly); err != nil {
				return FeedSync{}, fmt.Errorf("sync feeds: insert: %w", err)
			}
			counts.Added++
		case current.FeedSource != source:
			if err := rewriteFeed(ctx, tx, userID, current, source); err != nil {
				return FeedSync{}, err
			}
			counts.Changed++
		}
	}
	for key, current := range stored {
		if listed[key] || !current.active {
			continue
		}
		if _, err := tx.ExecContext(ctx, `UPDATE feeds SET active = 0 WHERE user_id = ? AND id = ?`, userID, current.id); err != nil {
			return FeedSync{}, fmt.Errorf("sync feeds: deactivate: %w", err)
		}
		counts.Deactivated++
	}
	if err := tx.Commit(); err != nil {
		return FeedSync{}, fmt.Errorf("sync feeds: %w", err)
	}
	return counts, nil
}

// storedFeed is a source as SyncFeeds compares it with the list.
type storedFeed struct {
	FeedSource
	id     int64
	active bool
}

// storedFeeds reads every source of userID by key, the inactive ones included.
func storedFeeds(ctx context.Context, db querier, userID string) (map[string]storedFeed, error) {
	rows, err := db.QueryContext(ctx,
		`SELECT id, key, name, media, section, url, link_only, active FROM feeds WHERE user_id = ?`, userID)
	if err != nil {
		return nil, fmt.Errorf("sync feeds: read: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	stored := map[string]storedFeed{}
	for rows.Next() {
		var f storedFeed
		if err := rows.Scan(&f.id, &f.Key, &f.Name, &f.Media, &f.Section, &f.URL, &f.LinkOnly, &f.active); err != nil {
			return nil, fmt.Errorf("sync feeds: read: %w", err)
		}
		stored[f.Key] = f
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("sync feeds: read: %w", err)
	}
	return stored, nil
}

// rewriteFeed gives the stored source current the facts of source, inside tx.
func rewriteFeed(ctx context.Context, tx *sql.Tx, userID string, current storedFeed, source FeedSource) error {
	if source.LinkOnly && !current.LinkOnly {
		if _, err := tx.ExecContext(ctx,
			`UPDATE feed_entries SET summary = NULL WHERE user_id = ? AND feed_id = ?`, userID, current.id); err != nil {
			return fmt.Errorf("sync feeds: erase summaries: %w", err)
		}
	}
	// link_only reaches the articles by the cascade of their foreign key.
	if _, err := tx.ExecContext(ctx,
		`UPDATE feeds SET name = ?, media = ?, section = ?, url = ?, link_only = ? WHERE user_id = ? AND id = ?`,
		source.Name, source.Media, source.Section, source.URL, source.LinkOnly, userID, current.id); err != nil {
		return fmt.Errorf("sync feeds: update: %w", err)
	}
	if source.URL == current.URL && source.LinkOnly == current.LinkOnly {
		return nil
	}
	if _, err := tx.ExecContext(ctx,
		`UPDATE feeds SET etag = NULL, last_modified = NULL, last_attempt_at = NULL, failing_since = NULL, failure_reason = NULL
		 WHERE user_id = ? AND id = ?`, userID, current.id); err != nil {
		return fmt.Errorf("sync feeds: reset: %w", err)
	}
	return nil
}

// Feed is an active source with what its next reading needs.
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

// ActiveFeeds returns the active sources of userID, in the order they were added.
func (s *Store) ActiveFeeds(ctx context.Context, userID string) ([]Feed, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, key, url, link_only, coalesce(etag, ''), coalesce(last_modified, ''),
		   last_attempt_at, failing_since, coalesce(failure_reason, '')
		 FROM feeds WHERE user_id = ? AND active = 1 ORDER BY id`, userID)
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
	// At is the time of the reading: the last attempt and the last success of the source, and
	// the collection date of its new articles.
	At time.Time
	// NotModified: the site answered that nothing changed; the stored validators stay.
	NotModified bool
	// ETag and LastModified replace the stored validators, unless NotModified; "" clears them: a
	// reading in part gives none, so that the next one asks for the whole feed.
	ETag, LastModified string
	Entries            []FeedEntry
}

// SavedReading is what SaveReading wrote, in articles.
type SavedReading struct {
	Added, Updated int
}

// SaveReading writes a successful reading of the source feedID of userID: its articles and the
// facts about the source together, or nothing (design D9). An article already known by its
// normalised link takes the title and the summary of the reading where one differs; its link
// and its two dates are written once. The failure of the source, if any, is cleared. An unknown
// source or another user's returns ErrNotFound (RG-90).
func (s *Store) SaveReading(ctx context.Context, userID string, feedID int64, reading FeedReading) (SavedReading, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return SavedReading{}, fmt.Errorf("save reading: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	at := reading.At.UTC().Format(TimeLayout)
	var linkOnly bool
	err = tx.QueryRowContext(ctx,
		`UPDATE feeds SET last_attempt_at = ?1, last_success_at = ?1, failing_since = NULL, failure_reason = NULL,
		   etag          = CASE WHEN ?2 THEN etag          ELSE nullif(?3, '') END,
		   last_modified = CASE WHEN ?2 THEN last_modified ELSE nullif(?4, '') END
		 WHERE user_id = ?5 AND id = ?6 RETURNING link_only`,
		at, reading.NotModified, reading.ETag, reading.LastModified, userID, feedID).Scan(&linkOnly)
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

// SaveReadingFailure records a failed reading of the source feedID of userID at at: the class
// reason, and since when the source fails, the first failure since its last success. A date
// later than at, left by a clock that was wrong, becomes at. The last success stays, and so do
// the validators, unless the last attempt is dated after at: what was kept under the wrong
// clock says nothing, and the next reading must give the whole feed. An unknown source or
// another user's returns ErrNotFound (RG-90).
func (s *Store) SaveReadingFailure(ctx context.Context, userID string, feedID int64, at time.Time, reason string) error {
	result, err := s.db.ExecContext(ctx,
		`UPDATE feeds SET last_attempt_at = ?1, failing_since = min(coalesce(failing_since, ?1), ?1), failure_reason = ?2,
		   etag          = CASE WHEN last_attempt_at > ?1 THEN NULL ELSE etag          END,
		   last_modified = CASE WHEN last_attempt_at > ?1 THEN NULL ELSE last_modified END
		 WHERE user_id = ?3 AND id = ?4`,
		at.UTC().Format(TimeLayout), reason, userID, feedID)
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

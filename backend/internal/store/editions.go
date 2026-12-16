package store

import (
	"context"
	"database/sql"
	"fmt"
	"time"
)

// The morning editions of the watch (RG-114 to RG-116, news-edition design D6). They are not
// items: none of their tables is synced, and no write here advances the modification sequence.

// Edition is the edition of a day.
type Edition struct {
	Date   string // in Paris, YYYY-MM-DD
	MadeAt time.Time
	// Unread: no source could be read since the previous edition, which an empty edition alone
	// does not tell (RG-114).
	Unread bool
	// Stories are the groups of the two sections, each section in its order.
	Stories []EditionStory
}

// EditionStory is a group: the articles of one section about the same event, one at least.
type EditionStory struct {
	Section  string           // SectionGeneral or SectionTech
	Articles []EditionArticle // the first published first
}

// EditionArticle is an article as an edition tells it: a copy, which neither a later reading of
// its source nor its deletion changes. It has no summary (RG-116).
type EditionArticle struct {
	Source, Media, Title, URL string
	// NormalizedURL is the same for a page announced by two sources (RG-05): a page an edition
	// gave is not given again (RG-114).
	NormalizedURL string
	PublishedAt   time.Time
}

// EditionFacts is what decides whether an edition is due (news-edition design D2, D3). A date is
// nil when there is none.
type EditionFacts struct {
	Exists      bool       // the edition of the date was made
	Previous    *time.Time // when the last edition was made
	LastAttempt *time.Time // when an active source was last asked, with an answer or not
	LastSuccess *time.Time // when a source, active or not, was last read
}

// EditionFacts reads the facts about the edition of date, at now, for userID. A date later than
// now, left by a clock that was wrong, is ignored: it tells nothing of this morning.
func (s *Store) EditionFacts(ctx context.Context, userID, date string, now time.Time) (EditionFacts, error) {
	var (
		facts                      EditionFacts
		previous, attempt, success sql.Null[string]
	)
	if err := s.db.QueryRowContext(ctx,
		`SELECT EXISTS (SELECT 1 FROM editions WHERE user_id = ?1 AND date = ?2),
		   (SELECT max(made_at) FROM editions WHERE user_id = ?1 AND made_at <= ?3),
		   (SELECT max(last_attempt_at) FROM feeds WHERE user_id = ?1 AND active = 1 AND last_attempt_at <= ?3),
		   (SELECT max(last_success_at) FROM feeds WHERE user_id = ?1 AND last_success_at <= ?3)`,
		userID, date, now.UTC().Format(TimeLayout)).Scan(&facts.Exists, &previous, &attempt, &success); err != nil {
		return EditionFacts{}, fmt.Errorf("read edition facts: %w", err)
	}
	for _, d := range []struct {
		raw  sql.Null[string]
		dest **time.Time
	}{{previous, &facts.Previous}, {attempt, &facts.LastAttempt}, {success, &facts.LastSuccess}} {
		if !d.raw.Valid {
			continue
		}
		parsed, err := parseTime(d.raw.V)
		if err != nil {
			return EditionFacts{}, fmt.Errorf("read edition facts: %w", err)
		}
		*d.dest = &parsed
	}
	return facts, nil
}

// EditionWindow bounds the articles of an edition (news-edition design D3).
type EditionWindow struct {
	Previous *time.Time // an article collected after it is new; nil: all are
	Oldest   time.Time  // neither collected nor published before
	Now      time.Time  // not collected later, by a clock that was wrong
}

// EditionCandidate is a watch article an edition may tell.
type EditionCandidate struct {
	ID      int64
	Section string
	// New: collected since the previous edition. The others were there for it, and did not enter.
	New bool
	EditionArticle
}

// EditionCandidates returns the articles of userID in window whose page no edition kept gave yet,
// in the order they were first kept, those of the inactive sources included.
func (s *Store) EditionCandidates(ctx context.Context, userID string, window EditionWindow) ([]EditionCandidate, error) {
	previous := "" // before any date
	if window.Previous != nil {
		previous = window.Previous.UTC().Format(TimeLayout)
	}
	rows, err := s.db.QueryContext(ctx,
		`SELECT e.id, f.section, e.normalized_url, f.name, f.media, e.title, e.url, e.published_at, e.collected_at > ?2
		 FROM feed_entries e JOIN feeds f ON f.id = e.feed_id AND f.user_id = e.user_id
		 WHERE e.user_id = ?1 AND e.collected_at BETWEEN ?3 AND ?4 AND e.published_at >= ?3
		   AND e.normalized_url NOT IN (SELECT normalized_url FROM edition_articles WHERE user_id = ?1)
		 ORDER BY e.id`,
		userID, previous, window.Oldest.UTC().Format(TimeLayout), window.Now.UTC().Format(TimeLayout))
	if err != nil {
		return nil, fmt.Errorf("list edition candidates: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var candidates []EditionCandidate
	for rows.Next() {
		var (
			c         EditionCandidate
			published string
		)
		if err := rows.Scan(&c.ID, &c.Section, &c.NormalizedURL, &c.Source, &c.Media, &c.Title, &c.URL, &published, &c.New); err != nil {
			return nil, fmt.Errorf("list edition candidates: %w", err)
		}
		if c.PublishedAt, err = parseTime(published); err != nil {
			return nil, fmt.Errorf("list edition candidates: %w", err)
		}
		candidates = append(candidates, c)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list edition candidates: %w", err)
	}
	return candidates, nil
}

// SaveEdition writes the edition of userID, its groups and their articles together, or nothing
// (news-edition design D7). A second edition of the same date is refused by the database.
func (s *Store) SaveEdition(ctx context.Context, userID string, edition Edition) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("save edition: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	var editionID int64
	if err := tx.QueryRowContext(ctx,
		`INSERT INTO editions (user_id, date, made_at, unread) VALUES (?, ?, ?, ?) RETURNING id`,
		userID, edition.Date, edition.MadeAt.UTC().Format(TimeLayout), edition.Unread).Scan(&editionID); err != nil {
		return fmt.Errorf("save edition: %w", err)
	}
	positions := map[string]int{} // of the last group of each section
	for _, story := range edition.Stories {
		positions[story.Section]++
		var storyID int64
		if err := tx.QueryRowContext(ctx,
			`INSERT INTO edition_stories (user_id, edition_id, section, position) VALUES (?, ?, ?, ?) RETURNING id`,
			userID, editionID, story.Section, positions[story.Section]).Scan(&storyID); err != nil {
			return fmt.Errorf("save edition: group: %w", err)
		}
		for i, a := range story.Articles {
			if _, err := tx.ExecContext(ctx,
				`INSERT INTO edition_articles (user_id, story_id, position, source, media, title, url, normalized_url, published_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				userID, storyID, i+1, a.Source, a.Media, a.Title, a.URL, a.NormalizedURL, a.PublishedAt.UTC().Format(TimeLayout)); err != nil {
				return fmt.Errorf("save edition: article: %w", err)
			}
		}
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("save edition: %w", err)
	}
	return nil
}

// EditionRetention is how long an edition is kept after it was made (RG-114).
const EditionRetention = 30 * 24 * time.Hour

// PurgeEditions deletes every edition made before before, EditionRetention ago, and returns how
// many. Their groups and articles go with them, by the cascade of their foreign keys.
//
// Maintenance across users, like PurgeFeedEntries: the statement does not filter user_id. It
// reads no content and answers no client (the documented exception to RG-90).
func (s *Store) PurgeEditions(ctx context.Context, before time.Time) (int, error) {
	result, err := s.db.ExecContext(ctx, `DELETE FROM editions WHERE made_at < ?`, before.UTC().Format(TimeLayout))
	if err != nil {
		return 0, fmt.Errorf("purge editions: %w", err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return 0, fmt.Errorf("purge editions: %w", err)
	}
	return int(n), nil
}

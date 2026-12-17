package store

import (
	"context"
	"database/sql"
	"fmt"
	"slices"

	"github.com/ghislain95/hippo/backend/internal/naming"
)

// What the catalogue gives to the watch of a user, and what it corrects there (RG-110, RG-127,
// news-sources design D1). The catalogue itself is in internal/news.

// settingNewsStarted is the key of the settings of a user that says when they were given the
// starting choices, in TimeLayout: they are never given again, even to a user who follows nothing.
const settingNewsStarted = "news_started"

// StartingTopic is a topic a user follows from the start, with the keys of its sources.
type StartingTopic struct {
	Key, Name, Text string
	Feeds           []string
}

// FeedCatalogue is what ApplyCatalogue needs of the catalogue.
type FeedCatalogue struct {
	Known    []FeedSource    // every source, whose facts correct those a user has
	Starting []string        // the keys, in Known, of the sources every user is given once
	Topics   []StartingTopic // the topics every user is given once
	// Normalize gives the form two addresses are compared in (RG-05); nil compares them as written.
	Normalize func(address string) string
}

// AppliedCatalogue is what ApplyCatalogue wrote.
type AppliedCatalogue struct {
	Started bool // the user was given the starting choices
	Topics  int  // given
	Added   int  // sources given
	Links   int  // given
	Changed int  // sources corrected
}

// ApplyCatalogue gives userID what the catalogue starts with, the first time only, and corrects the
// sources they have that it knows, in one transaction. What the user decides is never written: a
// source cut, a link, the section of a source, the words of a topic, an address of their own. A
// source the catalogue does not know, or no longer, is left as it is, and one whose new address
// another source of theirs has keeps its own until a later start finds it free (RG-127).
func (s *Store) ApplyCatalogue(ctx context.Context, userID string, catalogue FeedCatalogue) (AppliedCatalogue, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return AppliedCatalogue{}, fmt.Errorf("apply catalogue: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	var applied AppliedCatalogue
	held, err := heldFeeds(ctx, tx, userID)
	if err != nil {
		return AppliedCatalogue{}, err
	}
	for _, source := range catalogue.Known {
		current, has := held[source.Key]
		if !has {
			continue
		}
		corrected, err := correctFeed(ctx, tx, userID, current, source, catalogue.isTaken(held, source))
		if err != nil {
			return AppliedCatalogue{}, err
		}
		if corrected != current {
			held[source.Key] = corrected
			applied.Changed++
		}
	}

	result, err := tx.ExecContext(ctx, `INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?) ON CONFLICT (user_id, key) DO NOTHING`,
		userID, settingNewsStarted, s.now().UTC().Format(TimeLayout))
	if err != nil {
		return AppliedCatalogue{}, fmt.Errorf("apply catalogue: %w", err)
	}
	first, err := result.RowsAffected()
	if err != nil {
		return AppliedCatalogue{}, fmt.Errorf("apply catalogue: %w", err)
	}
	if first == 1 {
		if err := s.startNews(ctx, tx, userID, catalogue, held, &applied); err != nil {
			return AppliedCatalogue{}, err
		}
	}
	if err := tx.Commit(); err != nil {
		return AppliedCatalogue{}, fmt.Errorf("apply catalogue: %w", err)
	}
	return applied, nil
}

// isTaken tells whether source moves to an address that another source of held has (RG-05, RG-127).
func (c FeedCatalogue) isTaken(held map[string]heldFeed, source FeedSource) bool {
	if source.URL == held[source.Key].URL {
		return false
	}
	normalize := c.Normalize
	if normalize == nil {
		normalize = func(address string) string { return address }
	}
	address := normalize(source.URL)
	for key, f := range held {
		if key != source.Key && normalize(f.URL) == address {
			return true
		}
	}
	return false
}

// startNews gives userID, inside tx, the starting sources and topics they do not have, held being
// their sources, and the links of each one given. One they have already, from before the choices or
// chosen while the reading was off, stays as it is, and so do the links between two of those.
func (s *Store) startNews(ctx context.Context, tx *sql.Tx, userID string, catalogue FeedCatalogue, held map[string]heldFeed, applied *AppliedCatalogue) error {
	applied.Started = true
	given := map[string]heldFeed{}
	for _, source := range catalogue.Known {
		if _, has := held[source.Key]; has || !slices.Contains(catalogue.Starting, source.Key) {
			continue
		}
		f := heldFeed{FeedSource: source}
		if err := tx.QueryRowContext(ctx,
			`INSERT INTO feeds (user_id, key, name, media, section, url, site, language, link_only)
			 VALUES (?, ?, ?, ?, ?, ?, ?, NULLIF(?, ''), ?) RETURNING id`,
			userID, source.Key, source.Name, source.Media, source.Section, source.URL, source.Site, source.Language, source.LinkOnly).Scan(&f.id); err != nil {
			return fmt.Errorf("apply catalogue: insert source: %w", err)
		}
		given[source.Key] = f
		applied.Added++
	}
	for _, topic := range catalogue.Topics {
		id, isNew, err := s.startTopic(ctx, tx, userID, topic)
		if err != nil {
			return err
		}
		if isNew {
			applied.Topics++
		}
		for _, key := range topic.Feeds {
			f, isGiven := given[key]
			if !isGiven {
				f = held[key]
			}
			// A general source serves no topic, whatever the catalogue says of it now.
			if f.id == 0 || f.Section != SectionTech || !isGiven && !isNew {
				continue
			}
			if _, err := tx.ExecContext(ctx, `INSERT INTO feed_topics (user_id, topic_id, feed_id) VALUES (?, ?, ?)`, userID, id, f.id); err != nil {
				return fmt.Errorf("apply catalogue: link: %w", err)
			}
			applied.Links++
		}
	}
	return nil
}

// startTopic has userID follow topic, inside tx, unless they follow one of its key or name.
func (s *Store) startTopic(ctx context.Context, tx *sql.Tx, userID string, topic StartingTopic) (id int64, isNew bool, err error) {
	nameKey := naming.CategoryKey(topic.Name)
	result, err := tx.ExecContext(ctx,
		`INSERT INTO topics (user_id, key, name, name_key, text, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
		userID, topic.Key, topic.Name, nameKey, topic.Text, s.now().UTC().Format(TimeLayout))
	if err != nil {
		return 0, false, fmt.Errorf("apply catalogue: insert topic: %w", err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return 0, false, fmt.Errorf("apply catalogue: insert topic: %w", err)
	}
	if err := tx.QueryRowContext(ctx, `SELECT id FROM topics WHERE user_id = ?1 AND (key = ?2 OR name_key = ?3) ORDER BY key = ?2 DESC LIMIT 1`,
		userID, topic.Key, nameKey).Scan(&id); err != nil {
		return 0, false, fmt.Errorf("apply catalogue: read topic: %w", err)
	}
	return id, n == 1, nil
}

// heldFeed is a source of a user as the catalogue corrects it.
type heldFeed struct {
	FeedSource
	id         int64
	ownAddress bool // changed by the user
}

// heldFeeds reads every source of userID by key, those that are cut included.
func heldFeeds(ctx context.Context, db querier, userID string) (map[string]heldFeed, error) {
	rows, err := db.QueryContext(ctx,
		`SELECT id, key, name, media, section, url, site, coalesce(language, ''), link_only, own_address FROM feeds WHERE user_id = ?`, userID)
	if err != nil {
		return nil, fmt.Errorf("apply catalogue: read sources: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	held := map[string]heldFeed{}
	for rows.Next() {
		var f heldFeed
		if err := rows.Scan(&f.id, &f.Key, &f.Name, &f.Media, &f.Section, &f.URL, &f.Site, &f.Language, &f.LinkOnly, &f.ownAddress); err != nil {
			return nil, fmt.Errorf("apply catalogue: read sources: %w", err)
		}
		held[f.Key] = f
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("apply catalogue: read sources: %w", err)
	}
	return held, nil
}

// correctFeed gives the source current of userID the facts of source, inside tx, and returns it as it
// is then. Its section stays, and so do its address and link-only value when the user changed the
// address or when the new one is taken by another of their sources. A new address or link-only value
// also clears the validators, the last attempt and the failure, so that the source is read at
// once and in full. A source that becomes link-only loses its summaries first (RG-112): the database
// refuses the change while one remains.
func correctFeed(ctx context.Context, tx *sql.Tx, userID string, current heldFeed, source FeedSource, taken bool) (corrected heldFeed, err error) {
	source.Section = current.Section
	own := current.ownAddress && current.URL != source.URL
	if own || taken {
		source.URL, source.LinkOnly = current.URL, current.LinkOnly
	}
	corrected = heldFeed{FeedSource: source, id: current.id, ownAddress: own}
	if corrected == current {
		return current, nil
	}
	if source.LinkOnly && !current.LinkOnly {
		if _, err := tx.ExecContext(ctx,
			`UPDATE feed_entries SET summary = NULL WHERE user_id = ? AND feed_id = ?`, userID, current.id); err != nil {
			return heldFeed{}, fmt.Errorf("apply catalogue: erase summaries: %w", err)
		}
	}
	// link_only reaches the articles by the cascade of their foreign key.
	if _, err := tx.ExecContext(ctx,
		`UPDATE feeds SET name = ?, media = ?, url = ?, site = ?, language = NULLIF(?, ''), link_only = ?, own_address = ? WHERE user_id = ? AND id = ?`,
		source.Name, source.Media, source.URL, source.Site, source.Language, source.LinkOnly, own, userID, current.id); err != nil {
		return heldFeed{}, fmt.Errorf("apply catalogue: correct source: %w", err)
	}
	if source.URL == current.URL && source.LinkOnly == current.LinkOnly {
		return corrected, nil
	}
	if _, err := tx.ExecContext(ctx,
		`UPDATE feeds SET etag = NULL, last_modified = NULL, last_attempt_at = NULL, failing_since = NULL, failure_reason = NULL
		 WHERE user_id = ? AND id = ?`, userID, current.id); err != nil {
		return heldFeed{}, fmt.Errorf("apply catalogue: reset source: %w", err)
	}
	return corrected, nil
}

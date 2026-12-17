package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"slices"
	"time"
)

// What a user reads and changes of the watch: the sources, read with their state and what they bring,
// and the limits of the choices (RG-126, RG-127, news-sources design D6 to D8). Each check that reads
// the database runs in the transaction that writes. The topics are in topics.go.

var (
	// ErrAlreadyFollowed: the user follows the topic of that key, or has a source of that key or at
	// that address, its form aside (RG-05).
	ErrAlreadyFollowed = errors.New("already followed")
	// ErrUnknownFeed and ErrUnknownTopic: a change names a source or a topic that is unknown, or
	// another user's (RG-90).
	ErrUnknownFeed  = errors.New("unknown source")
	ErrUnknownTopic = errors.New("unknown topic")
	// ErrGeneralFeed: a source of the general news serves no topic (RG-110).
	ErrGeneralFeed = errors.New("a source of the general news serves no topic")
	// ErrAIRefused: a link-only source serves only a topic it is proposed for (RG-127).
	ErrAIRefused = errors.New("a link-only source serves only a topic it is proposed for")
	// ErrNewsLimit: the change would follow or read more than NewsRules allows.
	ErrNewsLimit = errors.New("limit of the topics or of the sources reached")
)

// NewsRules is what the changes of the choices need to know of the catalogue and of the limits.
type NewsRules struct {
	MaxTopics int // followed
	MaxFeeds  int // read (readFeeds)
	// Proposed tells whether the catalogue proposes the source feedKey for the topic topicKey: the
	// only topics a link-only source may serve.
	Proposed func(topicKey, feedKey string) bool
	// Normalize gives the form two addresses are compared in (RG-05).
	Normalize func(address string) string
}

// ChosenFeed is a source of a user, read or not, with its state and what it brings.
type ChosenFeed struct {
	ID int64
	FeedSource
	Active   bool // false: cut by the user
	Used     bool // a followed topic uses it
	LastWeek int  // its articles collected in the last 7 days
	Retained int  // those of the last 30 days whose page is in an edition
	// CollectedSince is when the first of those 30 days was collected, and LastArticleAt the date of the
	// latest article it ever announced. Each date is nil when not known.
	CollectedSince, LastArticleAt, LastSuccessAt, LastAttemptAt, FailingSince *time.Time
	FailureReason                                                             string // the class of the last failure, "" when not failing
}

// NewsChoices is everything a user chose of the watch.
type NewsChoices struct {
	Topics       []FollowedTopic
	Feeds        []ChosenFeed
	EditionsCost float64 // of the calls of the editions in the period asked, in US dollars
}

// NewsChoices reads the choices of userID at now, with what the editions cost in [from, to), in one
// state of the database.
func (s *Store) NewsChoices(ctx context.Context, userID string, now, from, to time.Time) (NewsChoices, error) {
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return NewsChoices{}, fmt.Errorf("read news choices: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit
	var choices NewsChoices
	if choices.Topics, err = followedTopics(ctx, tx, userID, 0); err != nil {
		return NewsChoices{}, fmt.Errorf("read news choices: %w", err)
	}
	if choices.Feeds, err = chosenFeeds(ctx, tx, userID, 0, now); err != nil {
		return NewsChoices{}, fmt.Errorf("read news choices: %w", err)
	}
	if err := tx.QueryRowContext(ctx,
		`SELECT COALESCE(SUM(cost_usd), 0) FROM edition_calls WHERE user_id = ? AND created_at >= ? AND created_at < ?`,
		userID, from.UTC().Format(TimeLayout), to.UTC().Format(TimeLayout)).Scan(&choices.EditionsCost); err != nil {
		return NewsChoices{}, fmt.Errorf("read news choices: cost: %w", err)
	}
	return choices, nil
}

// ChosenFeeds returns every source of userID at now, in the order they were added.
func (s *Store) ChosenFeeds(ctx context.Context, userID string, now time.Time) ([]ChosenFeed, error) {
	return chosenFeeds(ctx, s.db, userID, 0, now)
}

// ChosenFeed returns the source id of userID at now, or ErrNotFound, another user's included (RG-90).
func (s *Store) ChosenFeed(ctx context.Context, userID string, id int64, now time.Time) (ChosenFeed, error) {
	feeds, err := chosenFeeds(ctx, s.db, userID, id, now)
	if err != nil {
		return ChosenFeed{}, err
	}
	if len(feeds) == 0 {
		return ChosenFeed{}, ErrNotFound
	}
	return feeds[0], nil
}

// chosenFeeds reads the sources of userID at now, or the one of id alone when it is not 0.
func chosenFeeds(ctx context.Context, db querier, userID string, id int64, now time.Time) ([]ChosenFeed, error) {
	rows, err := db.QueryContext(ctx,
		`SELECT f.id, f.key, f.name, f.media, f.section, f.url, f.site, coalesce(f.language, ''), f.link_only, f.active,
		   EXISTS (SELECT 1 FROM feed_topics l WHERE l.feed_id = f.id AND l.user_id = f.user_id),
		   coalesce(e.week, 0), coalesce(e.retained, 0), e.since,
		   f.last_article_at, f.last_success_at, f.last_attempt_at, f.failing_since, coalesce(f.failure_reason, '')
		 FROM feeds f LEFT JOIN (
		   SELECT feed_id, sum(collected_at > ?3) AS week, min(collected_at) AS since,
		     sum(normalized_url IN (SELECT normalized_url FROM edition_articles WHERE user_id = ?1)) AS retained
		   FROM feed_entries WHERE user_id = ?1 AND collected_at > ?4 AND (?2 = 0 OR feed_id = ?2) GROUP BY feed_id
		 ) e ON e.feed_id = f.id
		 WHERE f.user_id = ?1 AND (?2 = 0 OR f.id = ?2) ORDER BY f.id`,
		userID, id, now.Add(-7*24*time.Hour).UTC().Format(TimeLayout), now.Add(-FeedEntryRetention).UTC().Format(TimeLayout))
	if err != nil {
		return nil, fmt.Errorf("list sources: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var feeds []ChosenFeed
	for rows.Next() {
		var (
			f                                        ChosenFeed
			since, article, success, attempt, failed sql.Null[string]
		)
		if err := rows.Scan(&f.ID, &f.Key, &f.Name, &f.Media, &f.Section, &f.URL, &f.Site, &f.Language, &f.LinkOnly, &f.Active,
			&f.Used, &f.LastWeek, &f.Retained, &since, &article, &success, &attempt, &failed, &f.FailureReason); err != nil {
			return nil, fmt.Errorf("list sources: %w", err)
		}
		for _, date := range []struct {
			raw  sql.Null[string]
			dest **time.Time
		}{{since, &f.CollectedSince}, {article, &f.LastArticleAt}, {success, &f.LastSuccessAt}, {attempt, &f.LastAttemptAt}, {failed, &f.FailingSince}} {
			if !date.raw.Valid {
				continue
			}
			parsed, err := parseTime(date.raw.V)
			if err != nil {
				return nil, fmt.Errorf("list sources: %w", err)
			}
			*date.dest = &parsed
		}
		feeds = append(feeds, f)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list sources: %w", err)
	}
	return feeds, nil
}

// NewFeed is a source to add.
type NewFeed struct {
	FeedSource
	// Also are the other addresses it answered at, through a redirect: a source held there is the same.
	Also     []string
	TopicIDs []int64 // it serves; none for a source of the general news
}

// AddFeed gives userID a source, tied to its topics, and returns its id. It refuses, nothing written,
// with ErrUnknownTopic, ErrAlreadyFollowed, ErrAIRefused and ErrNewsLimit.
func (s *Store) AddFeed(ctx context.Context, userID string, feed NewFeed, rules NewsRules) (id int64, err error) {
	err = s.changeNews(ctx, userID, rules, func(tx *sql.Tx) error {
		held, err := heldFeeds(ctx, tx, userID)
		if err != nil {
			return err
		}
		if _, has := held[feed.Key]; has || feedAt(held, rules.Normalize, append(feed.Also, feed.URL)...) != nil {
			return ErrAlreadyFollowed
		}
		if id, err = insertFeed(ctx, tx, userID, feed.FeedSource); err != nil {
			return err
		}
		for _, topicID := range feed.TopicIDs {
			if err := linkFeed(ctx, tx, userID, topicID, id, rules); errors.Is(err, ErrNotFound) {
				return ErrUnknownTopic
			} else if err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return 0, fmt.Errorf("add source: %w", err)
	}
	return id, nil
}

// FeedAddress is another address for a source.
type FeedAddress struct {
	URL      string
	Also     []string // as in NewFeed
	Site     string   // "" leaves the one the source has
	LinkOnly bool
	// Own: it is not the one the catalogue gives to the source.
	Own bool
}

// FeedChange is what a user changes of a source: nil changes nothing.
type FeedChange struct {
	Active  *bool // false cuts it
	Address *FeedAddress
}

// ChangeFeed applies change to the source id of userID, whole or not at all: its links, its articles
// and its name stay. One turned on, or given an address, is read at once. It refuses with ErrNotFound,
// another user's source included (RG-90), ErrAlreadyFollowed for the address of another source,
// ErrAIRefused and ErrNewsLimit.
func (s *Store) ChangeFeed(ctx context.Context, userID string, id int64, change FeedChange, rules NewsRules) error {
	err := s.changeNews(ctx, userID, rules, func(tx *sql.Tx) error {
		held, err := heldFeeds(ctx, tx, userID)
		if err != nil {
			return err
		}
		var current *heldFeed
		for key, f := range held {
			if f.id == id {
				current = &f
				delete(held, key) // what remains are the others
				break
			}
		}
		if current == nil {
			return ErrNotFound
		}
		if change.Address != nil {
			if feedAt(held, rules.Normalize, append(change.Address.Also, change.Address.URL)...) != nil {
				return ErrAlreadyFollowed
			}
			if err := moveFeed(ctx, tx, userID, *current, *change.Address, rules); err != nil {
				return err
			}
		}
		switch {
		case change.Active == nil:
			return nil
		case *change.Active:
			return haveRead(ctx, tx, userID, id, `UPDATE feeds SET active = 1 WHERE user_id = ? AND id = ?`, userID, id)
		}
		if _, err := tx.ExecContext(ctx, `UPDATE feeds SET active = 0 WHERE user_id = ? AND id = ?`, userID, id); err != nil {
			return fmt.Errorf("cut: %w", err)
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("change source: %w", err)
	}
	return nil
}

// moveFeed gives the source current of userID another address, inside tx. A source that is not general
// becomes link-only at the address of the catalogue alone, and for the topics it is proposed for
// (RG-127).
func moveFeed(ctx context.Context, tx *sql.Tx, userID string, current heldFeed, to FeedAddress, rules NewsRules) error {
	if to.LinkOnly && current.Section != SectionGeneral {
		topics, err := topicKeysOf(ctx, tx, userID, current.id)
		if err != nil {
			return err
		}
		if to.Own || slices.ContainsFunc(topics, func(topic string) bool { return !rules.Proposed(topic, current.Key) }) {
			return ErrAIRefused
		}
	}
	if err := eraseSummaries(ctx, tx, userID, current, to.LinkOnly); err != nil {
		return err
	}
	// link_only reaches the articles by the cascade of their foreign key.
	if _, err := tx.ExecContext(ctx,
		`UPDATE feeds SET url = ?, link_only = ?, own_address = ?, site = coalesce(nullif(?, ''), site) WHERE user_id = ? AND id = ?`,
		to.URL, to.LinkOnly, to.Own, to.Site, userID, current.id); err != nil {
		return fmt.Errorf("address: %w", err)
	}
	_, err := resetReading(ctx, tx, userID, current.id)
	return err
}

// topicKeysOf are the keys of the topics the source id of userID serves, "" for one the user created.
func topicKeysOf(ctx context.Context, db querier, userID string, id int64) (keys []string, err error) {
	rows, err := db.QueryContext(ctx,
		`SELECT coalesce(t.key, '') FROM feed_topics l JOIN topics t ON t.id = l.topic_id AND t.user_id = l.user_id
		 WHERE l.user_id = ? AND l.feed_id = ?`, userID, id)
	if err != nil {
		return nil, fmt.Errorf("topics of a source: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	for rows.Next() {
		var key string
		if err := rows.Scan(&key); err != nil {
			return nil, fmt.Errorf("topics of a source: %w", err)
		}
		keys = append(keys, key)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("topics of a source: %w", err)
	}
	return keys, nil
}

// ForgetFailure has the source id of userID read at once and in full, its failure cleared: its feed
// answered (RG-111). It returns ErrNotFound for an unknown source, another user's included (RG-90).
func (s *Store) ForgetFailure(ctx context.Context, userID string, id int64) error {
	found, err := resetReading(ctx, s.db, userID, id)
	if err != nil {
		return fmt.Errorf("forget failure: %w", err)
	}
	if !found {
		return ErrNotFound
	}
	return nil
}

// execer is the write side shared by *sql.DB and *sql.Tx.
type execer interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

// resetReading clears the validators, the last attempt and the failure of the source id of userID, so
// that it is read at once and in full. found is false for an unknown one.
func resetReading(ctx context.Context, db execer, userID string, id int64) (found bool, err error) {
	result, err := db.ExecContext(ctx,
		`UPDATE feeds SET etag = NULL, last_modified = NULL, last_attempt_at = NULL, failing_since = NULL, failure_reason = NULL
		 WHERE user_id = ? AND id = ?`, userID, id)
	if err != nil {
		return false, fmt.Errorf("reset source: %w", err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return false, fmt.Errorf("reset source: %w", err)
	}
	return n == 1, nil
}

// eraseSummaries erases the summaries of the source current of userID, inside tx, when it is about to
// become link-only (RG-112): the database refuses the change while one remains.
func eraseSummaries(ctx context.Context, tx *sql.Tx, userID string, current heldFeed, linkOnly bool) error {
	if !linkOnly || current.LinkOnly {
		return nil
	}
	if _, err := tx.ExecContext(ctx, `UPDATE feed_entries SET summary = NULL WHERE user_id = ? AND feed_id = ?`, userID, current.id); err != nil {
		return fmt.Errorf("erase summaries: %w", err)
	}
	return nil
}

// haveRead runs statement, with args, inside tx: it turns on or ties the source id of userID. A source
// that becomes to read by it is read at once, not at the next reading time, nor the next day when it
// was failing (RG-111).
func haveRead(ctx context.Context, tx *sql.Tx, userID string, id int64, statement string, args ...any) error {
	isRead := func() (read bool, err error) {
		err = tx.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM feeds f WHERE f.user_id = ? AND f.id = ? AND `+readFeeds+`)`, userID, id).Scan(&read)
		return read, err
	}
	before, err := isRead()
	if err != nil {
		return fmt.Errorf("read source: %w", err)
	}
	if _, err := tx.ExecContext(ctx, statement, args...); err != nil {
		return fmt.Errorf("have a source read: %w", err)
	}
	after, err := isRead()
	if err != nil {
		return fmt.Errorf("read source: %w", err)
	}
	if before || !after {
		return nil
	}
	if _, err := tx.ExecContext(ctx, `UPDATE feeds SET last_attempt_at = NULL WHERE user_id = ? AND id = ?`, userID, id); err != nil {
		return fmt.Errorf("have a source read: %w", err)
	}
	return nil
}

// insertFeed gives userID the source f, active and never read, inside tx.
func insertFeed(ctx context.Context, tx *sql.Tx, userID string, f FeedSource) (id int64, err error) {
	if err := tx.QueryRowContext(ctx,
		`INSERT INTO feeds (user_id, key, name, media, section, url, site, language, link_only)
		 VALUES (?, ?, ?, ?, ?, ?, ?, NULLIF(?, ''), ?) RETURNING id`,
		userID, f.Key, f.Name, f.Media, f.Section, f.URL, f.Site, f.Language, f.LinkOnly).Scan(&id); err != nil {
		return 0, fmt.Errorf("insert source: %w", err)
	}
	return id, nil
}

// feedAt is the source of held at one of addresses, compared in the form of normalize, nil without any.
func feedAt(held map[string]heldFeed, normalize func(string) string, addresses ...string) *heldFeed {
	if normalize == nil {
		normalize = func(address string) string { return address }
	}
	for _, f := range held {
		at := normalize(f.URL)
		if slices.ContainsFunc(addresses, func(address string) bool { return normalize(address) == at }) {
			return &f
		}
	}
	return nil
}

// changeNews runs change in a write transaction, and commits unless it fails or makes userID follow more
// topics, or read more sources, than rules allow. Writers are serialised (BEGIN IMMEDIATE): two changes
// at once never pass a limit together.
func (s *Store) changeNews(ctx context.Context, userID string, rules NewsRules, change func(tx *sql.Tx) error) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit
	count := func() (topics, feeds int, err error) {
		if err := tx.QueryRowContext(ctx,
			`SELECT (SELECT count(*) FROM topics WHERE user_id = ?1), (SELECT count(*) FROM feeds f WHERE f.user_id = ?1 AND `+readFeeds+`)`,
			userID).Scan(&topics, &feeds); err != nil {
			return 0, 0, fmt.Errorf("count topics and sources: %w", err)
		}
		return topics, feeds, nil
	}
	topicsBefore, feedsBefore, err := count()
	if err != nil {
		return err
	}
	if err := change(tx); err != nil {
		return err
	}
	topics, feeds, err := count()
	if err != nil {
		return err
	}
	if topics > max(rules.MaxTopics, topicsBefore) || feeds > max(rules.MaxFeeds, feedsBefore) {
		return ErrNewsLimit
	}
	return tx.Commit()
}

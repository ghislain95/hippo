package store

import (
	"cmp"
	"context"
	"database/sql"
	"fmt"
	"time"
)

// The morning editions of the watch (RG-114 to RG-119, news-edition design D6, news-writing design
// D11). They are not items: none of their tables is synced, and no write here advances the
// modification sequence.

// The importance of an event of the general news, as judged by the AI (RG-117).
const (
	ImportanceInfo      = "info"
	ImportanceNotable   = "notable"
	ImportanceImportant = "important"
	ImportanceMajor     = "major"
)

// Edition is the edition of a day.
type Edition struct {
	Date   string // in Paris, YYYY-MM-DD
	MadeAt time.Time
	// Unread: no source could be read since the previous edition, which an empty edition alone
	// does not tell (RG-114).
	Unread bool
	// Stories are the events of the two sections, each section in its order.
	Stories []EditionStory
}

// EditionStory is an event: the articles of one section that tell it, one at least, and what the AI
// made of them. Without the AI it has its articles only (RG-116).
type EditionStory struct {
	Section  string           // SectionGeneral or SectionTech
	Articles []EditionArticle // the first published first
	// Title is the one the AI wrote, 120 characters at most, "" without any.
	Title string
	// Importance is ImportanceInfo to ImportanceMajor in the general news, "" when nothing judged it.
	Importance string
	// Topic is the key of the followed topic of an event of the tech watch, "" without any, and
	// TopicName the name it had when the edition was made.
	Topic     string
	TopicName string
	Sentences []EditionSentence // the most important first
}

// The kinds of a sentence (RG-129, news-follow design D8).
const (
	SentenceFact         = "fact"
	SentenceDisagreement = "disagreement" // what the media do not say alike, in a next step only
)

// EditionSentence is a sentence the AI wrote about an event.
type EditionSentence struct {
	Text string // one line, 300 characters at most
	// Kind is SentenceFact or SentenceDisagreement; "" is a fact.
	Kind string
	// Sources are the articles it comes from: their positions in the event, from 1, each once
	// (RG-119).
	Sources []int
}

// EditionArticle is an article as an edition tells it: a copy, which neither a later reading of
// its source nor its deletion changes. It has no summary (RG-116).
type EditionArticle struct {
	Source, Media, Title, URL string
	// NormalizedURL is the same for a page announced by two sources (RG-05): a page an edition
	// gave is not given again (RG-114).
	NormalizedURL string
	PublishedAt   time.Time
	// LinkOnly: nothing of it may be sent to the AI (RG-112). A link-only source announced this page,
	// this one or another, cut or not, in any article kept, or its site refused the AI that morning (RG-121):
	// what its publisher refuses does not reach the AI through an aggregator.
	LinkOnly bool
}

// EditionFacts is what decides whether an edition is due (news-edition design D2, D3). A date is
// nil when there is none.
type EditionFacts struct {
	Exists      bool       // the edition of the date was made
	HasSources  bool       // one source at least is to read (readFeeds)
	Previous    *time.Time // when the last edition was made
	LastAttempt *time.Time // when a source to read was last asked, with an answer or not
	LastSuccess *time.Time // when a source, to read or not, was last read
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
		   EXISTS (SELECT 1 FROM feeds f WHERE f.user_id = ?1 AND `+readFeeds+`),
		   (SELECT max(made_at) FROM editions WHERE user_id = ?1 AND made_at <= ?3),
		   (SELECT max(f.last_attempt_at) FROM feeds f WHERE f.user_id = ?1 AND `+readFeeds+` AND f.last_attempt_at <= ?3),
		   (SELECT max(last_success_at) FROM feeds WHERE user_id = ?1 AND last_success_at <= ?3)`,
		userID, date, now.UTC().Format(TimeLayout)).Scan(&facts.Exists, &facts.HasSources, &previous, &attempt, &success); err != nil {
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
	New     bool
	Summary string // "" without any, and for a link-only page
	EditionArticle
}

// EditionCandidates returns the articles of userID in window whose page no edition kept gave yet,
// in the order they were first kept: those of the sources to read now (readFeeds), whenever they were
// collected (RG-127).
func (s *Store) EditionCandidates(ctx context.Context, userID string, window EditionWindow) ([]EditionCandidate, error) {
	previous := "" // before any date
	if window.Previous != nil {
		previous = window.Previous.UTC().Format(TimeLayout)
	}
	rows, err := s.db.QueryContext(ctx,
		`SELECT e.id, f.section, e.normalized_url, f.name, f.media, e.title, e.url, e.published_at, e.collected_at > ?2,
		   e.normalized_url IN (SELECT normalized_url FROM feed_entries WHERE user_id = ?1 AND link_only = 1), COALESCE(e.summary, '')
		 FROM feed_entries e JOIN feeds f ON f.id = e.feed_id AND f.user_id = e.user_id
		 WHERE e.user_id = ?1 AND `+readFeeds+` AND e.collected_at BETWEEN ?3 AND ?4 AND e.published_at >= ?3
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
		if err := rows.Scan(&c.ID, &c.Section, &c.NormalizedURL, &c.Source, &c.Media, &c.Title, &c.URL, &published, &c.New,
			&c.LinkOnly, &c.Summary); err != nil {
			return nil, fmt.Errorf("list edition candidates: %w", err)
		}
		if c.PublishedAt, err = parseTime(published); err != nil {
			return nil, fmt.Errorf("list edition candidates: %w", err)
		}
		if c.LinkOnly {
			c.Summary = ""
		}
		candidates = append(candidates, c)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list edition candidates: %w", err)
	}
	return candidates, nil
}

// ToldStory is an event as an edition told it.
type ToldStory struct {
	Title     string // "" when the event has none of its own
	Sentences []string
}

// ToldStories returns the events with a written text of the editions of userID dated from from,
// included, to to, left out (YYYY-MM-DD), in the order they were told: what an event must add to in
// order to come back (RG-114). An event shown by its titles alone is left out: some may come from a
// link-only source.
func (s *Store) ToldStories(ctx context.Context, userID, from, to string) ([]ToldStory, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT s.id, COALESCE(s.title, ''), t.text
		 FROM editions e
		 JOIN edition_stories s ON s.edition_id = e.id AND s.user_id = e.user_id
		 JOIN edition_sentences t ON t.story_id = s.id AND t.user_id = s.user_id
		 WHERE e.user_id = ? AND e.date >= ? AND e.date < ?
		 ORDER BY e.date, s.section, s.position, t.position`,
		userID, from, to)
	if err != nil {
		return nil, fmt.Errorf("list told stories: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var (
		told []ToldStory
		last int64 // the ids start at 1
	)
	for rows.Next() {
		var (
			id              int64
			title, sentence string
		)
		if err := rows.Scan(&id, &title, &sentence); err != nil {
			return nil, fmt.Errorf("list told stories: %w", err)
		}
		if id != last {
			told, last = append(told, ToldStory{Title: title}), id
		}
		current := &told[len(told)-1]
		current.Sentences = append(current.Sentences, sentence)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list told stories: %w", err)
	}
	return told, nil
}

// SaveEdition writes the edition of userID, its events, their articles and their text together, or
// nothing (news-edition design D7). The database refuses a second edition of the same date, and a
// sentence that names an article its event does not hold (RG-119).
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
	positions := map[string]int{} // of the last event of each section
	for _, story := range edition.Stories {
		positions[story.Section]++
		if err := saveStory(ctx, tx, userID, editionID, positions[story.Section], story); err != nil {
			return fmt.Errorf("save edition: %w", err)
		}
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("save edition: %w", err)
	}
	return nil
}

// saveStory writes story at position in its section, with its articles, then the sentences that
// name them.
func saveStory(ctx context.Context, tx *sql.Tx, userID string, editionID int64, position int, story EditionStory) error {
	var storyID int64
	if err := tx.QueryRowContext(ctx,
		`INSERT INTO edition_stories (user_id, edition_id, section, position, title, importance, topic, topic_name)
		 VALUES (?, ?, ?, ?, NULLIF(?, ''), NULLIF(?, ''), NULLIF(?, ''), NULLIF(?, '')) RETURNING id`,
		userID, editionID, story.Section, position, story.Title, story.Importance, story.Topic, story.TopicName).Scan(&storyID); err != nil {
		return fmt.Errorf("group: %w", err)
	}
	for i, a := range story.Articles {
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO edition_articles (user_id, story_id, position, source, media, title, url, normalized_url, published_at, link_only)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			userID, storyID, i+1, a.Source, a.Media, a.Title, a.URL, a.NormalizedURL, a.PublishedAt.UTC().Format(TimeLayout), a.LinkOnly); err != nil {
			return fmt.Errorf("article: %w", err)
		}
	}
	for i, sentence := range story.Sentences {
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO edition_sentences (user_id, story_id, position, text, kind) VALUES (?, ?, ?, ?, ?)`,
			userID, storyID, i+1, sentence.Text, cmp.Or(sentence.Kind, SentenceFact)); err != nil {
			return fmt.Errorf("sentence: %w", err)
		}
		for _, article := range sentence.Sources {
			if _, err := tx.ExecContext(ctx,
				`INSERT INTO edition_sentence_sources (user_id, story_id, sentence, article) VALUES (?, ?, ?, ?)`,
				userID, storyID, i+1, article); err != nil {
				return fmt.Errorf("source of a sentence: %w", err)
			}
		}
	}
	return nil
}

// EditionRetention is how long an edition is kept after it was made (RG-114).
const EditionRetention = 30 * 24 * time.Hour

// PurgeEditions deletes every edition made before before, EditionRetention ago, and returns how
// many. All they hold goes with them, by the cascade of their foreign keys.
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

package store

import (
	"cmp"
	"context"
	"database/sql"
	"errors"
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
	// Stories are the events of the two sections, each section in its order. The next steps of the
	// follows (Follow not 0) are saved after the other events of their section (news-follow design
	// D5), in their order.
	Stories []EditionStory
	// Followed are the follows, by their seq, active when the try started (news-follow design D10).
	// Written by SaveEdition, never read back.
	Followed []int64
	// Looked: each follow of Followed was sent to a sorting and every sorting asked answered, so that
	// one without a next step had a quiet morning (RG-128). Written by SaveEdition, never read back.
	Looked bool
	// Close are the events set aside as close to a dismissal, apart from Stories: the general news
	// first, each section in the order of the answer, MaxCloseStories at most a section (RG-140,
	// dismiss-learns design D4).
	Close []CloseStory
}

// MaxCloseStories is the number of events of a section kept as close to a dismissal (RG-140).
const MaxCloseStories = 10

// CloseStory is an event the AI set aside because it continues or resembles a dismissed event
// (RG-140): its articles, and the dismissed event it resembles. It has no title, no text, no state
// and no place.
type CloseStory struct {
	Section  string           // SectionGeneral or SectionTech
	Articles []EditionArticle // the first published first
	// DismissedID is the edition_stories.id of the dismissed event, written by SaveEdition only when it
	// is an event of the same user; 0 for none.
	DismissedID int64
	// Dismissed is that event as its edition shows it, read by KeptEdition; nil once it is deleted
	// (RG-124).
	Dismissed *DismissedRef
}

// DismissedRef is a dismissed event that a close event resembles, read from its edition, never
// copied (design D4).
type DismissedRef struct {
	Date    string // in Paris, YYYY-MM-DD
	MadeAt  time.Time
	StoryID int64
	Title   string // the shown title: its own, or the one of its first article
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
	// TopicID is the id of that topic (topics.id), 0 without any: the key « theme-N » of a created
	// topic changes when another is forgotten (dismiss-learns design D6). Written, never read back.
	TopicID   int64
	Sentences []EditionSentence // the most important first
	// Follow is the seq of the follow whose next step it is (RG-129), 0 for any other event.
	Follow int64
	// Continues is what a reading tells of the follow of a next step, nil on any other event; never
	// written.
	Continues *StoryFollow
}

// StoryFollow is the follow a next step of a kept edition continues, as its thread was when the step
// was added: a step is only ever added after the others (news-follow design D5).
type StoryFollow struct {
	ID    string // ULID chosen by the app
	Since string // the day of its first step, in Paris
	// Previous is the step before this one in its thread, nil when there is none.
	Previous *PreviousStep
}

// PreviousStep is a step of a thread by its day and its shown title.
type PreviousStep struct {
	Date, Title string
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
// among its events or its close events (RG-140), in the order they were first kept: those of the sources to read now (readFeeds), whenever they were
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
		   AND e.normalized_url NOT IN (SELECT normalized_url FROM edition_close_articles WHERE user_id = ?1)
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

// SavedEdition is what saving an edition did to the follows of its user (news-follow design D10).
type SavedEdition struct {
	Steps   int // next steps added to their threads
	Quiet   int // follows of Edition.Followed that gained a quiet morning
	Stopped int // of these, those stopped by their fourteenth
}

// maxQuietMornings is the number of quiet mornings that stops a follow (RG-128).
const maxQuietMornings = 14

// SaveEdition writes the edition of userID, its events, their articles and their text together, or
// nothing (news-edition design D7). The database refuses a second edition of the same date, and a
// sentence that names an article its event does not hold (RG-119).
//
// In the same transaction (news-follow design D10, D11): each next step is written after the other
// events of its section, linked to its follow, and copied to its thread, whose head takes its title,
// its day and no quiet morning, the follow staying as it is, stopped or not. Then, when the edition
// Looked, each follow of Followed without a next step that is still active gains a quiet morning, and
// at its fourteenth is stopped, by itself, at the time the edition was made. editions.followed_quiet
// is how many gained one, 0 without any active follow, NULL when they were not all looked for.
func (s *Store) SaveEdition(ctx context.Context, userID string, edition Edition) (SavedEdition, error) {
	saved, err := s.saveEdition(ctx, userID, edition)
	if err != nil {
		return SavedEdition{}, fmt.Errorf("save edition: %w", err)
	}
	return saved, nil
}

func (s *Store) saveEdition(ctx context.Context, userID string, edition Edition) (SavedEdition, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return SavedEdition{}, err
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	var editionID int64
	if err := tx.QueryRowContext(ctx,
		`INSERT INTO editions (user_id, date, made_at, unread, followed_quiet) VALUES (?, ?, ?, ?, NULL) RETURNING id`,
		userID, edition.Date, edition.MadeAt.UTC().Format(TimeLayout), edition.Unread).Scan(&editionID); err != nil {
		return SavedEdition{}, err
	}
	var (
		saved     SavedEdition
		positions = map[string]int{} // of the last event of each section
		continued = map[int64]bool{}
	)
	// The other events first, then the next steps: an event is followed by its place among the others
	// (news-follow design D3).
	for _, steps := range []bool{false, true} {
		for _, story := range edition.Stories {
			if (story.Follow != 0) != steps {
				continue
			}
			positions[story.Section]++
			storyID, err := saveStory(ctx, tx, userID, editionID, positions[story.Section], story)
			if err != nil {
				return SavedEdition{}, err
			}
			if steps {
				if err := saveStep(ctx, tx, userID, edition.Date, storyID, story); err != nil {
					return SavedEdition{}, err
				}
				continued[story.Follow] = true
				saved.Steps++
			}
		}
	}
	if err := saveCloseStories(ctx, tx, userID, editionID, edition.Close); err != nil {
		return SavedEdition{}, err
	}
	quiet := sql.Null[int]{V: 0, Valid: len(edition.Followed) == 0}
	if edition.Looked {
		for _, seq := range edition.Followed {
			if continued[seq] {
				continue
			}
			gained, stopped, err := quietMorning(ctx, tx, userID, seq, edition.MadeAt)
			if err != nil {
				return SavedEdition{}, err
			}
			if gained {
				saved.Quiet++
			}
			if stopped {
				saved.Stopped++
			}
		}
		quiet = sql.Null[int]{V: saved.Quiet, Valid: true}
	}
	if _, err := tx.ExecContext(ctx, `UPDATE editions SET followed_quiet = ? WHERE user_id = ? AND id = ?`,
		quiet, userID, editionID); err != nil {
		return SavedEdition{}, fmt.Errorf("quiet follows: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return SavedEdition{}, err
	}
	return saved, nil
}

// saveStep links the event storyID, the next step story of an edition of date, to its follow, and
// appends its copy to the thread (news-follow design D2, D11). The keys refuse a follow of another
// user (RG-90), and a second step of one morning.
func saveStep(ctx context.Context, tx *sql.Tx, userID, date string, storyID int64, story EditionStory) error {
	if _, err := tx.ExecContext(ctx, `INSERT INTO edition_story_follows (story_id, user_id, follow_seq) VALUES (?, ?, ?)`,
		storyID, userID, story.Follow); err != nil {
		return fmt.Errorf("link of a next step: %w", err)
	}
	body, err := encodeStep(story)
	if err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO follow_steps (user_id, follow_seq, date, body) VALUES (?, ?, ?, ?)`,
		userID, story.Follow, date, body); err != nil {
		return fmt.Errorf("step of a thread: %w", err)
	}
	result, err := tx.ExecContext(ctx,
		`UPDATE follows SET title = ?, last_step_date = ?, steps = steps + 1, quiet_mornings = 0 WHERE user_id = ? AND seq = ?`,
		shownTitle(story), date, userID, story.Follow)
	if err != nil {
		return fmt.Errorf("head of a follow: %w", err)
	}
	if n, err := result.RowsAffected(); err != nil || n != 1 {
		return errors.Join(err, errors.New("head of a follow: no such follow"))
	}
	return nil
}

// quietMorning gives the follow seq of userID a quiet morning when it is still active, and stops it
// by itself at madeAt at its fourteenth (RG-128).
func quietMorning(ctx context.Context, tx *sql.Tx, userID string, seq int64, madeAt time.Time) (gained, stopped bool, err error) {
	err = tx.QueryRowContext(ctx,
		`UPDATE follows SET quiet_mornings = quiet_mornings + 1,
		   stopped_at = CASE WHEN quiet_mornings + 1 >= ?1 THEN ?2 END,
		   stopped_by = CASE WHEN quiet_mornings + 1 >= ?1 THEN ?3 END
		 WHERE user_id = ?4 AND seq = ?5 AND stopped_at IS NULL
		 RETURNING stopped_at IS NOT NULL`,
		maxQuietMornings, madeAt.UTC().Format(TimeLayout), StoppedByQuiet, userID, seq).Scan(&stopped)
	switch {
	case errors.Is(err, sql.ErrNoRows): // stopped meanwhile, by the user
		return false, false, nil
	case err != nil:
		return false, false, fmt.Errorf("quiet morning: %w", err)
	}
	return true, stopped, nil
}

// saveStory writes story at position in its section, with its articles, then the sentences that
// name them, and returns its id.
func saveStory(ctx context.Context, tx *sql.Tx, userID string, editionID int64, position int, story EditionStory) (storyID int64, err error) {
	if err := tx.QueryRowContext(ctx,
		`INSERT INTO edition_stories (user_id, edition_id, section, position, title, importance, topic, topic_name, topic_id)
		 VALUES (?, ?, ?, ?, NULLIF(?, ''), NULLIF(?, ''), NULLIF(?, ''), NULLIF(?, ''), ?) RETURNING id`,
		userID, editionID, story.Section, position, story.Title, story.Importance, story.Topic, story.TopicName, nullID(story.TopicID)).Scan(&storyID); err != nil {
		return 0, fmt.Errorf("group: %w", err)
	}
	for i, a := range story.Articles {
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO edition_articles (user_id, story_id, position, source, media, title, url, normalized_url, published_at, link_only)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			userID, storyID, i+1, a.Source, a.Media, a.Title, a.URL, a.NormalizedURL, a.PublishedAt.UTC().Format(TimeLayout), a.LinkOnly); err != nil {
			return 0, fmt.Errorf("article: %w", err)
		}
	}
	for i, sentence := range story.Sentences {
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO edition_sentences (user_id, story_id, position, text, kind) VALUES (?, ?, ?, ?, ?)`,
			userID, storyID, i+1, sentence.Text, cmp.Or(sentence.Kind, SentenceFact)); err != nil {
			return 0, fmt.Errorf("sentence: %w", err)
		}
		for _, article := range sentence.Sources {
			if _, err := tx.ExecContext(ctx,
				`INSERT INTO edition_sentence_sources (user_id, story_id, sentence, article) VALUES (?, ?, ?, ?)`,
				userID, storyID, i+1, article); err != nil {
				return 0, fmt.Errorf("source of a sentence: %w", err)
			}
		}
	}
	return storyID, nil
}

// saveCloseStories writes the close events of the edition editionID of userID, each section in its
// order, with their articles (design D4). The dismissed event is referenced only when it is an event
// of userID (RG-90); the database refuses more than MaxCloseStories in a section.
func saveCloseStories(ctx context.Context, tx *sql.Tx, userID string, editionID int64, stories []CloseStory) error {
	positions := map[string]int{}
	for _, c := range stories {
		positions[c.Section]++
		var id int64
		if err := tx.QueryRowContext(ctx,
			`INSERT INTO edition_close_stories (user_id, edition_id, section, position, dismissed_story_id)
			 VALUES (?1, ?2, ?3, ?4, (SELECT id FROM edition_stories WHERE id = ?5 AND user_id = ?1)) RETURNING id`,
			userID, editionID, c.Section, positions[c.Section], c.DismissedID).Scan(&id); err != nil {
			return fmt.Errorf("close event: %w", err)
		}
		for i, a := range c.Articles {
			if _, err := tx.ExecContext(ctx,
				`INSERT INTO edition_close_articles (user_id, close_story_id, position, source, media, title, url, normalized_url, published_at, link_only)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				userID, id, i+1, a.Source, a.Media, a.Title, a.URL, a.NormalizedURL, a.PublishedAt.UTC().Format(TimeLayout), a.LinkOnly); err != nil {
				return fmt.Errorf("article of a close event: %w", err)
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

package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"
)

// What the user reads of the editions (news-today design D3): the last ones, one whole, and the
// date they finished it.

// EditionHead is an edition without what it tells.
type EditionHead struct {
	Date   string // in Paris, YYYY-MM-DD
	MadeAt time.Time
	// ReadAt is when the user first marked the edition read (RG-123), nil until then.
	ReadAt *time.Time
	// States are its events, in the order of the edition: the next steps first, those of the general
	// news before those of the tech watch, then the general news, then the tech watch, each in its
	// order (edition-redesign design D3). Empty, never nil, for an edition without any event.
	States []StoryState
}

// StoryState is the state of an event of an edition (RG-123, RG-133). Not synced (RG-113).
type StoryState struct {
	ID        int64 // edition_stories.id: names the event with its edition's day and made_at (design D1)
	Read      bool
	Dismissed bool // « Pas pour moi »: a mask read by nothing of the making of the editions (RG-133)
}

// StoryChange is what a gesture changes of an event: the fields not nil (design D4).
type StoryChange struct {
	// MadeAt is the made_at of the edition the event is of: another value is another edition.
	MadeAt time.Time
	// Read may not be false when Dismissed is true: a dismissed event is read (RG-133); the handler
	// refuses that pair.
	Read, Dismissed *bool
}

// KeptEdition is an edition as it is kept. Its next steps carry Follow and Continues.
type KeptEdition struct {
	Edition
	ReadAt *time.Time // as EditionHead.ReadAt
	// FollowedQuiet is how many follows looked for had no next step that morning, nil when they
	// could not all be looked for (news-follow design D10); 0 for an edition made before the follows.
	FollowedQuiet *int
	// States are the states of Stories, one each, in the same order.
	States []StoryState
}

// editionHeadColumns are the columns scanEditionHead reads.
const editionHeadColumns = `date, made_at, read_at`

// scanEditionHead reads the editionHeadColumns of a row, then its other columns into more.
func scanEditionHead(scan func(dest ...any) error, more ...any) (EditionHead, error) {
	var (
		head EditionHead
		made string
		read sql.Null[string]
	)
	if err := scan(append([]any{&head.Date, &made, &read}, more...)...); err != nil {
		return EditionHead{}, err
	}
	var err error
	if head.MadeAt, err = parseTime(made); err != nil {
		return EditionHead{}, err
	}
	if read.Valid {
		at, err := parseTime(read.V)
		if err != nil {
			return EditionHead{}, err
		}
		head.ReadAt = &at
	}
	return head, nil
}

// EditionHeads returns the editions of userID dated from from to to, both included (YYYY-MM-DD),
// the latest first, each with the states of its events. One read-only transaction reads them: a
// purge cannot cut an edition from its events.
func (s *Store) EditionHeads(ctx context.Context, userID, from, to string) ([]EditionHead, error) {
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return nil, fmt.Errorf("list editions: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit

	heads, ids, err := editionHeads(ctx, tx, userID, from, to)
	if err != nil {
		return nil, fmt.Errorf("list editions: %w", err)
	}
	for i := range heads {
		if heads[i].States, err = storyStates(ctx, tx, userID, ids[i]); err != nil {
			return nil, fmt.Errorf("list editions: %w", err)
		}
	}
	return heads, nil
}

// editionHeads reads the editions of userID dated from from to to, the latest first, without their
// states, and the id of each.
func editionHeads(ctx context.Context, tx *sql.Tx, userID, from, to string) ([]EditionHead, []int64, error) {
	rows, err := tx.QueryContext(ctx,
		`SELECT `+editionHeadColumns+`, id FROM editions WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date DESC`, userID, from, to)
	if err != nil {
		return nil, nil, err
	}
	defer func() { _ = rows.Close() }() // read only
	var (
		heads []EditionHead
		ids   []int64
	)
	for rows.Next() {
		var id int64
		head, err := scanEditionHead(rows.Scan, &id)
		if err != nil {
			return nil, nil, err
		}
		heads, ids = append(heads, head), append(ids, id)
	}
	return heads, ids, rows.Err()
}

// storyStates reads the states of the events of the edition of id of userID, in the order of the
// edition (EditionHead.States): the next steps, then the general news, then the tech watch.
func storyStates(ctx context.Context, tx *sql.Tx, userID string, editionID int64) ([]StoryState, error) {
	rows, err := tx.QueryContext(ctx,
		`SELECT s.id, s.read, s.dismissed
		 FROM edition_stories s
		 LEFT JOIN edition_story_follows l ON l.story_id = s.id AND l.user_id = s.user_id
		 WHERE s.user_id = ? AND s.edition_id = ?
		 ORDER BY l.story_id IS NULL, s.section, s.position`, userID, editionID)
	if err != nil {
		return nil, fmt.Errorf("states of the events: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	states := []StoryState{}
	for rows.Next() {
		var state StoryState
		if err := rows.Scan(&state.ID, &state.Read, &state.Dismissed); err != nil {
			return nil, fmt.Errorf("states of the events: %w", err)
		}
		states = append(states, state)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("states of the events: %w", err)
	}
	return states, nil
}

// KeptEdition returns the edition of date of userID, whole, or ErrNotFound: a day without edition,
// or another user's (RG-90). One read-only transaction reads it: a purge cannot cut it in two.
func (s *Store) KeptEdition(ctx context.Context, userID, date string) (KeptEdition, error) {
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return KeptEdition{}, fmt.Errorf("read edition: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit

	var (
		id     int64
		unread bool
		quiet  sql.Null[int]
	)
	head, err := scanEditionHead(tx.QueryRowContext(ctx,
		`SELECT `+editionHeadColumns+`, id, unread, followed_quiet FROM editions WHERE user_id = ? AND date = ?`, userID, date).Scan,
		&id, &unread, &quiet)
	if errors.Is(err, sql.ErrNoRows) {
		return KeptEdition{}, ErrNotFound
	}
	if err != nil {
		return KeptEdition{}, fmt.Errorf("read edition: %w", err)
	}
	sentences, err := editionSentences(ctx, tx, userID, ofEdition, id)
	if err != nil {
		return KeptEdition{}, fmt.Errorf("read edition: %w", err)
	}
	stories, states, err := editionStoriesWithStates(ctx, tx, userID, ofEdition, id, sentences)
	if err != nil {
		return KeptEdition{}, fmt.Errorf("read edition: %w", err)
	}
	if err := continuedFollows(ctx, tx, userID, head.Date, stories); err != nil {
		return KeptEdition{}, fmt.Errorf("read edition: %w", err)
	}
	closeStories, err := closeStoriesOf(ctx, tx, userID, id)
	if err != nil {
		return KeptEdition{}, fmt.Errorf("read edition: %w", err)
	}
	kept := KeptEdition{
		Edition: Edition{Date: head.Date, MadeAt: head.MadeAt, Unread: unread, Stories: stories, Close: closeStories},
		ReadAt:  head.ReadAt,
		States:  states,
	}
	if quiet.Valid {
		kept.FollowedQuiet = &quiet.V
	}
	return kept, nil
}

// closeStoriesOf reads the close events of the edition of id of userID, the general news first, each
// section in its order, with their articles and the dismissed event each resembles, read through its
// key from its edition, of userID too (RG-90, design D4): nil once that event is deleted.
func closeStoriesOf(ctx context.Context, tx *sql.Tx, userID string, editionID int64) ([]CloseStory, error) {
	rows, err := tx.QueryContext(ctx,
		`SELECT c.id, c.section, a.source, a.media, a.title, a.url, a.normalized_url, a.published_at, a.link_only,
		   d.id, de.date, de.made_at,
		   COALESCE(d.title, (SELECT f.title FROM edition_articles f WHERE f.story_id = d.id AND f.user_id = d.user_id ORDER BY f.position LIMIT 1))
		 FROM edition_close_stories c
		 JOIN edition_close_articles a ON a.close_story_id = c.id AND a.user_id = c.user_id
		 LEFT JOIN edition_stories d ON d.id = c.dismissed_story_id AND d.user_id = c.user_id
		 LEFT JOIN editions de ON de.id = d.edition_id AND de.user_id = d.user_id
		 WHERE c.user_id = ? AND c.edition_id = ?
		 ORDER BY c.section, c.position, a.position`, userID, editionID)
	if err != nil {
		return nil, fmt.Errorf("close events: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var (
		stories []CloseStory
		last    int64 // the ids start at 1
	)
	for rows.Next() {
		var (
			id                int64
			story             CloseStory
			article           EditionArticle
			published         string
			dismissedID       sql.Null[int64]
			date, made, title sql.Null[string]
		)
		if err := rows.Scan(&id, &story.Section, &article.Source, &article.Media, &article.Title, &article.URL, &article.NormalizedURL,
			&published, &article.LinkOnly, &dismissedID, &date, &made, &title); err != nil {
			return nil, fmt.Errorf("close events: %w", err)
		}
		if article.PublishedAt, err = parseTime(published); err != nil {
			return nil, fmt.Errorf("close events: %w", err)
		}
		if id != last {
			if dismissedID.Valid && date.Valid && made.Valid && title.Valid {
				madeAt, err := parseTime(made.V)
				if err != nil {
					return nil, fmt.Errorf("close events: %w", err)
				}
				story.DismissedID = dismissedID.V
				story.Dismissed = &DismissedRef{Date: date.V, MadeAt: madeAt, StoryID: dismissedID.V, Title: title.V}
			}
			stories, last = append(stories, story), id
		}
		current := &stories[len(stories)-1]
		current.Articles = append(current.Articles, article)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("close events: %w", err)
	}
	return stories, nil
}

// continuedFollows gives each next step of stories, of the edition of date of userID, what it
// continues: the follow, the day of its first step and the step before date, which a later step does
// not change (news-follow design D5).
func continuedFollows(ctx context.Context, tx *sql.Tx, userID, date string, stories []EditionStory) error {
	for i := range stories {
		seq := stories[i].Follow
		if seq == 0 {
			continue
		}
		follow := StoryFollow{}
		if err := tx.QueryRowContext(ctx,
			`SELECT f.id, (SELECT min(date) FROM follow_steps WHERE follow_seq = f.seq AND user_id = f.user_id)
			 FROM follows f WHERE f.user_id = ? AND f.seq = ?`, userID, seq).Scan(&follow.ID, &follow.Since); err != nil {
			return fmt.Errorf("follow of a next step: %w", err)
		}
		var previousDate, body string
		err := tx.QueryRowContext(ctx,
			`SELECT date, body FROM follow_steps WHERE user_id = ? AND follow_seq = ? AND date < ? ORDER BY date DESC LIMIT 1`,
			userID, seq, date).Scan(&previousDate, &body)
		switch {
		case errors.Is(err, sql.ErrNoRows):
		case err != nil:
			return fmt.Errorf("previous step: %w", err)
		default:
			previous, err := decodeStep(body)
			if err != nil {
				return err
			}
			follow.Previous = &PreviousStep{Date: previousDate, Title: shownTitle(previous)}
		}
		stories[i].Continues = &follow
	}
	return nil
}

// storyScope is the events editionStories and editionSentences read: those of the edition of an id,
// or the event of an id (news-follow design D2). Its queries are constants.
type storyScope struct{ stories, sentences string }

// The statements of the events and of their sentences, but for the condition on edition_stories s.
const (
	storiesSelect = `SELECT s.id, s.read, s.dismissed, s.section, COALESCE(s.title, ''), COALESCE(s.importance, ''), COALESCE(s.topic, ''), COALESCE(s.topic_name, ''),
		   COALESCE(l.follow_seq, 0), a.source, a.media, a.title, a.url, a.normalized_url, a.published_at, a.link_only
		 FROM edition_stories s
		 JOIN edition_articles a ON a.story_id = s.id AND a.user_id = s.user_id
		 LEFT JOIN edition_story_follows l ON l.story_id = s.id AND l.user_id = s.user_id
		 WHERE s.user_id = ? AND `
	storiesOrder    = ` ORDER BY s.section, s.position, a.position`
	sentencesSelect = `SELECT t.story_id, t.position, t.text, t.kind, a.article
		 FROM edition_stories s
		 JOIN edition_sentences t ON t.story_id = s.id AND t.user_id = s.user_id
		 LEFT JOIN edition_sentence_sources a ON a.story_id = t.story_id AND a.sentence = t.position AND a.user_id = t.user_id
		 WHERE s.user_id = ? AND `
	sentencesOrder = ` ORDER BY t.story_id, t.position, a.article`
)

var (
	ofEdition = storyScope{
		stories: storiesSelect + `s.edition_id = ?` + storiesOrder, sentences: sentencesSelect + `s.edition_id = ?` + sentencesOrder,
	}
	ofStory = storyScope{stories: storiesSelect + `s.id = ?` + storiesOrder, sentences: sentencesSelect + `s.id = ?` + sentencesOrder}
)

// editionStories reads the events of userID that scope names by id, general news then tech watch,
// each section in its order, with their articles and those of sentences, by the id of the event.
func editionStories(ctx context.Context, tx *sql.Tx, userID string, scope storyScope, id int64, sentences map[int64][]EditionSentence) ([]EditionStory, error) {
	stories, _, err := editionStoriesWithStates(ctx, tx, userID, scope, id, sentences)
	return stories, err
}

// editionStoriesWithStates is editionStories, with the state of each event, in the same order.
func editionStoriesWithStates(ctx context.Context, tx *sql.Tx, userID string, scope storyScope, id int64,
	sentences map[int64][]EditionSentence,
) ([]EditionStory, []StoryState, error) {
	rows, err := tx.QueryContext(ctx, scope.stories, userID, id)
	if err != nil {
		return nil, nil, fmt.Errorf("events: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var (
		stories []EditionStory
		states  []StoryState
		last    int64 // the ids start at 1
	)
	for rows.Next() {
		var (
			state     StoryState
			story     EditionStory
			article   EditionArticle
			published string
		)
		if err := rows.Scan(&state.ID, &state.Read, &state.Dismissed, &story.Section, &story.Title, &story.Importance, &story.Topic, &story.TopicName, &story.Follow,
			&article.Source, &article.Media, &article.Title, &article.URL, &article.NormalizedURL, &published, &article.LinkOnly); err != nil {
			return nil, nil, fmt.Errorf("events: %w", err)
		}
		if article.PublishedAt, err = parseTime(published); err != nil {
			return nil, nil, fmt.Errorf("events: %w", err)
		}
		if state.ID != last {
			story.Sentences = sentences[state.ID]
			stories, states, last = append(stories, story), append(states, state), state.ID
		}
		current := &stories[len(stories)-1]
		current.Articles = append(current.Articles, article)
	}
	if err := rows.Err(); err != nil {
		return nil, nil, fmt.Errorf("events: %w", err)
	}
	return stories, states, nil
}

// editionSentences reads the sentences of the events of userID that scope names by id, by the id of
// their event, each with its kind and the positions of its articles.
func editionSentences(ctx context.Context, tx *sql.Tx, userID string, scope storyScope, id int64) (map[int64][]EditionSentence, error) {
	rows, err := tx.QueryContext(ctx, scope.sentences, userID, id)
	if err != nil {
		return nil, fmt.Errorf("sentences: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var (
		sentences           = map[int64][]EditionSentence{}
		lastStory, lastRank int64 // both start at 1
	)
	for rows.Next() {
		var (
			storyID, rank int64
			text, kind    string
			article       sql.Null[int]
		)
		if err := rows.Scan(&storyID, &rank, &text, &kind, &article); err != nil {
			return nil, fmt.Errorf("sentences: %w", err)
		}
		if storyID != lastStory || rank != lastRank {
			sentences[storyID] = append(sentences[storyID], EditionSentence{Text: text, Kind: kind})
			lastStory, lastRank = storyID, rank
		}
		if article.Valid {
			current := &sentences[storyID][len(sentences[storyID])-1]
			current.Sources = append(current.Sources, article.V)
		}
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("sentences: %w", err)
	}
	return sentences, nil
}

// MarkEditionRead records that userID finished the edition of date, now by the store's clock, and
// returns it as stored, or ErrNotFound: a day without edition, or another user's (RG-90). Only the
// first mark writes: sent twice, or by two iPhones, it answers the first date (RG-123). The first
// mark also makes every unread event of the edition read, in the same write; a later one changes no
// event, so that one made unread after the finish stays so (edition-redesign design D5).
func (s *Store) MarkEditionRead(ctx context.Context, userID, date string) (EditionHead, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return EditionHead{}, fmt.Errorf("mark edition read: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	result, err := tx.ExecContext(ctx, `UPDATE editions SET read_at = ? WHERE user_id = ? AND date = ? AND read_at IS NULL`,
		s.now().UTC().Format(TimeLayout), userID, date)
	if err != nil {
		return EditionHead{}, fmt.Errorf("mark edition read: %w", err)
	}
	first, err := result.RowsAffected()
	if err != nil {
		return EditionHead{}, fmt.Errorf("mark edition read: %w", err)
	}
	if first > 0 {
		if _, err := tx.ExecContext(ctx,
			`UPDATE edition_stories SET read = 1
			 WHERE user_id = ? AND read = 0 AND edition_id = (SELECT id FROM editions WHERE user_id = ? AND date = ?)`,
			userID, userID, date); err != nil {
			return EditionHead{}, fmt.Errorf("mark edition read: events: %w", err)
		}
	}
	var id int64
	head, err := scanEditionHead(tx.QueryRowContext(ctx,
		`SELECT `+editionHeadColumns+`, id FROM editions WHERE user_id = ? AND date = ?`, userID, date).Scan, &id)
	if errors.Is(err, sql.ErrNoRows) {
		return EditionHead{}, ErrNotFound
	}
	if err != nil {
		return EditionHead{}, fmt.Errorf("mark edition read: %w", err)
	}
	if head.States, err = storyStates(ctx, tx, userID, id); err != nil {
		return EditionHead{}, fmt.Errorf("mark edition read: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return EditionHead{}, fmt.Errorf("mark edition read: %w", err)
	}
	return head, nil
}

// MarkEditionStory changes the fields of change of the event storyID of the edition of date of
// userID made at change.MadeAt, in one statement, and returns its state as stored, or ErrNotFound: a
// day without edition, another user's (RG-90), another making of the edition, or an event of
// another edition (edition-redesign design D1). Only the fields sent change: for one field, the last
// mark wins (RG-102, design D4). A dismissal also reads the event (RG-133). Nothing else of the
// edition changes, nor any follow: a next step dismissed stays followed.
func (s *Store) MarkEditionStory(ctx context.Context, userID, date string, storyID int64, change StoryChange) (StoryState, error) {
	var state StoryState
	err := s.db.QueryRowContext(ctx,
		`UPDATE edition_stories
		 SET dismissed = COALESCE(?1, dismissed), read = CASE WHEN ?1 = 1 THEN 1 ELSE COALESCE(?2, read) END
		 WHERE user_id = ?3 AND id = ?4 AND edition_id = (SELECT id FROM editions WHERE user_id = ?3 AND date = ?5 AND made_at = ?6)
		 RETURNING id, read, dismissed`,
		nullBool(change.Dismissed), nullBool(change.Read), userID, storyID, date, change.MadeAt.UTC().Format(TimeLayout),
	).Scan(&state.ID, &state.Read, &state.Dismissed)
	if errors.Is(err, sql.ErrNoRows) {
		return StoryState{}, ErrNotFound
	}
	if err != nil {
		return StoryState{}, fmt.Errorf("mark event: %w", err)
	}
	return state, nil
}

// nullBool is value as SQLite reads it: 1, 0, or NULL for nil.
func nullBool(value *bool) sql.Null[bool] {
	if value == nil {
		return sql.Null[bool]{}
	}
	return sql.Null[bool]{V: *value, Valid: true}
}

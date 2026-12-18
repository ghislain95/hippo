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
}

// KeptEdition is an edition as it is kept. Its next steps carry Follow and Continues.
type KeptEdition struct {
	Edition
	ReadAt *time.Time // as EditionHead.ReadAt
	// FollowedQuiet is how many follows looked for had no next step that morning, nil when they
	// could not all be looked for (news-follow design D10); 0 for an edition made before the follows.
	FollowedQuiet *int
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
// the latest first.
func (s *Store) EditionHeads(ctx context.Context, userID, from, to string) ([]EditionHead, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT `+editionHeadColumns+` FROM editions WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date DESC`, userID, from, to)
	if err != nil {
		return nil, fmt.Errorf("list editions: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var heads []EditionHead
	for rows.Next() {
		head, err := scanEditionHead(rows.Scan)
		if err != nil {
			return nil, fmt.Errorf("list editions: %w", err)
		}
		heads = append(heads, head)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list editions: %w", err)
	}
	return heads, nil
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
	stories, err := editionStories(ctx, tx, userID, ofEdition, id, sentences)
	if err != nil {
		return KeptEdition{}, fmt.Errorf("read edition: %w", err)
	}
	if err := continuedFollows(ctx, tx, userID, head.Date, stories); err != nil {
		return KeptEdition{}, fmt.Errorf("read edition: %w", err)
	}
	kept := KeptEdition{
		Edition: Edition{Date: head.Date, MadeAt: head.MadeAt, Unread: unread, Stories: stories},
		ReadAt:  head.ReadAt,
	}
	if quiet.Valid {
		kept.FollowedQuiet = &quiet.V
	}
	return kept, nil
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
	storiesSelect = `SELECT s.id, s.section, COALESCE(s.title, ''), COALESCE(s.importance, ''), COALESCE(s.topic, ''), COALESCE(s.topic_name, ''),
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
	rows, err := tx.QueryContext(ctx, scope.stories, userID, id)
	if err != nil {
		return nil, fmt.Errorf("events: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var (
		stories []EditionStory
		last    int64 // the ids start at 1
	)
	for rows.Next() {
		var (
			storyID   int64
			story     EditionStory
			article   EditionArticle
			published string
		)
		if err := rows.Scan(&storyID, &story.Section, &story.Title, &story.Importance, &story.Topic, &story.TopicName, &story.Follow,
			&article.Source, &article.Media, &article.Title, &article.URL, &article.NormalizedURL, &published, &article.LinkOnly); err != nil {
			return nil, fmt.Errorf("events: %w", err)
		}
		if article.PublishedAt, err = parseTime(published); err != nil {
			return nil, fmt.Errorf("events: %w", err)
		}
		if storyID != last {
			story.Sentences = sentences[storyID]
			stories, last = append(stories, story), storyID
		}
		current := &stories[len(stories)-1]
		current.Articles = append(current.Articles, article)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("events: %w", err)
	}
	return stories, nil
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
// first mark writes: sent twice, or by two iPhones, it answers the first date (RG-123).
func (s *Store) MarkEditionRead(ctx context.Context, userID, date string) (EditionHead, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return EditionHead{}, fmt.Errorf("mark edition read: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	if _, err := tx.ExecContext(ctx, `UPDATE editions SET read_at = ? WHERE user_id = ? AND date = ? AND read_at IS NULL`,
		s.now().UTC().Format(TimeLayout), userID, date); err != nil {
		return EditionHead{}, fmt.Errorf("mark edition read: %w", err)
	}
	head, err := scanEditionHead(tx.QueryRowContext(ctx,
		`SELECT `+editionHeadColumns+` FROM editions WHERE user_id = ? AND date = ?`, userID, date).Scan)
	if errors.Is(err, sql.ErrNoRows) {
		return EditionHead{}, ErrNotFound
	}
	if err != nil {
		return EditionHead{}, fmt.Errorf("mark edition read: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return EditionHead{}, fmt.Errorf("mark edition read: %w", err)
	}
	return head, nil
}

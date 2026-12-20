package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/ghislain95/hippo/backend/internal/naming"
)

// The topics of the watch a user follows (RG-126, news-sources design D2). They are not synced: no
// write here advances the modification sequence.

// The weights of a followed topic (RG-141, dismiss-learns design D5): 3, 2 or 1 of the places of
// Ta veille. Changed by the user only.
const (
	WeightMore   = "more"
	WeightNormal = "normal"
	WeightLess   = "less"
)

// Topic is a followed topic: what interests the user, in their words.
type Topic struct {
	ID   int64
	Key  string // in the catalogue, "" for a topic the user created
	Name string
	Text string
	// Weight is WeightMore, WeightNormal or WeightLess; WeightNormal when it is followed. Kept by
	// Hippo: never sent to the AI (RG-141).
	Weight string
}

// Topics returns the topics userID follows, in the order they were followed.
func (s *Store) Topics(ctx context.Context, userID string) ([]Topic, error) {
	return topicsOf(ctx, s.db, userID)
}

func topicsOf(ctx context.Context, db querier, userID string) ([]Topic, error) {
	rows, err := db.QueryContext(ctx,
		`SELECT id, coalesce(key, ''), name, text, weight FROM topics WHERE user_id = ? ORDER BY id`, userID)
	if err != nil {
		return nil, fmt.Errorf("list topics: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var topics []Topic
	for rows.Next() {
		var t Topic
		if err := rows.Scan(&t.ID, &t.Key, &t.Name, &t.Text, &t.Weight); err != nil {
			return nil, fmt.Errorf("list topics: %w", err)
		}
		topics = append(topics, t)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list topics: %w", err)
	}
	return topics, nil
}

// FollowedTopic is a topic with the sources that serve it.
type FollowedTopic struct {
	Topic
	FeedIDs []int64 // those that are cut included
}

// followedTopics reads the topics of userID with their sources, or the one of id alone when it is not 0.
func followedTopics(ctx context.Context, db querier, userID string, id int64) ([]FollowedTopic, error) {
	all, err := topicsOf(ctx, db, userID)
	if err != nil {
		return nil, err
	}
	var topics []FollowedTopic
	index := map[int64]int{}
	for _, t := range all {
		if id == 0 || t.ID == id {
			index[t.ID] = len(topics)
			topics = append(topics, FollowedTopic{Topic: t})
		}
	}
	rows, err := db.QueryContext(ctx, `SELECT topic_id, feed_id FROM feed_topics WHERE user_id = ? ORDER BY topic_id, feed_id`, userID)
	if err != nil {
		return nil, fmt.Errorf("list links: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	for rows.Next() {
		var topicID, feedID int64
		if err := rows.Scan(&topicID, &feedID); err != nil {
			return nil, fmt.Errorf("list links: %w", err)
		}
		if i, wanted := index[topicID]; wanted {
			topics[i].FeedIDs = append(topics[i].FeedIDs, feedID)
		}
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list links: %w", err)
	}
	return topics, nil
}

// followedTopic reads the topic id of userID with its sources, or ErrNotFound.
func followedTopic(ctx context.Context, db querier, userID string, id int64) (FollowedTopic, error) {
	topics, err := followedTopics(ctx, db, userID, id)
	if err != nil {
		return FollowedTopic{}, err
	}
	if len(topics) == 0 {
		return FollowedTopic{}, ErrNotFound
	}
	return topics[0], nil
}

// NewTopic is a topic to follow.
type NewTopic struct {
	Key        string // in the catalogue, "" for one the user creates
	Name, Text string
	FeedIDs    []int64      // sources the user has
	Feeds      []FeedSource // sources of the catalogue, given to the user when they have them not
}

// FollowTopic has userID follow a topic with its sources, and returns it. A source of the catalogue the
// user has by its key, or at its address, is the one they have; one that was cut is read again. It
// refuses, nothing written, with ErrAlreadyFollowed, ErrNameTaken, ErrUnknownFeed, ErrGeneralFeed,
// ErrAIRefused and ErrNewsLimit.
func (s *Store) FollowTopic(ctx context.Context, userID string, topic NewTopic, rules NewsRules) (followed FollowedTopic, err error) {
	err = s.changeNews(ctx, userID, rules, func(tx *sql.Tx) error {
		var has bool
		if err := tx.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM topics WHERE user_id = ? AND key = ?)`, userID, topic.Key).Scan(&has); err != nil {
			return fmt.Errorf("read topic: %w", err)
		}
		if has {
			return ErrAlreadyFollowed
		}
		nameKey := naming.CategoryKey(topic.Name)
		if err := checkTopicNameFree(ctx, tx, userID, nameKey, 0); err != nil {
			return err
		}
		var id int64
		if err := tx.QueryRowContext(ctx,
			`INSERT INTO topics (user_id, key, name, name_key, text, created_at) VALUES (?, NULLIF(?, ''), ?, ?, ?, ?) RETURNING id`,
			userID, topic.Key, topic.Name, nameKey, topic.Text, s.now().UTC().Format(TimeLayout)).Scan(&id); err != nil {
			return fmt.Errorf("insert topic: %w", err)
		}
		feedIDs, err := feedsFor(ctx, tx, userID, topic, rules)
		if err != nil {
			return err
		}
		for _, feedID := range feedIDs {
			if err := linkFeed(ctx, tx, userID, id, feedID, rules); errors.Is(err, ErrNotFound) {
				return ErrUnknownFeed
			} else if err != nil {
				return err
			}
		}
		followed, err = followedTopic(ctx, tx, userID, id)
		return err
	})
	if err != nil {
		return FollowedTopic{}, fmt.Errorf("follow topic: %w", err)
	}
	return followed, nil
}

// feedsFor are the ids of the sources named by topic, inside tx, those of the catalogue userID has not
// being given to them.
func feedsFor(ctx context.Context, tx *sql.Tx, userID string, topic NewTopic, rules NewsRules) ([]int64, error) {
	held, err := heldFeeds(ctx, tx, userID)
	if err != nil {
		return nil, err
	}
	ids := append([]int64(nil), topic.FeedIDs...)
	for _, source := range topic.Feeds {
		f, has := held[source.Key]
		if !has {
			if at := feedAt(held, rules.Normalize, source.URL); at != nil {
				f = *at
			} else {
				f = heldFeed{FeedSource: source}
				if f.id, err = insertFeed(ctx, tx, userID, source); err != nil {
					return nil, err
				}
			}
			held[source.Key] = f
		}
		ids = append(ids, f.id)
	}
	return ids, nil
}

// checkTopicNameFree fails with ErrNameTaken when another topic of userID than id has the normalised
// name nameKey (RG-54).
func checkTopicNameFree(ctx context.Context, tx *sql.Tx, userID, nameKey string, id int64) error {
	var taken bool
	if err := tx.QueryRowContext(ctx,
		`SELECT EXISTS (SELECT 1 FROM topics WHERE user_id = ? AND name_key = ? AND id <> ?)`, userID, nameKey, id).Scan(&taken); err != nil {
		return fmt.Errorf("read topic names: %w", err)
	}
	if taken {
		return ErrNameTaken
	}
	return nil
}

// TopicEdit is what a user changes of a topic: nil, or false, changes nothing.
type TopicEdit struct {
	Name, Text *string
	// Weight is one of the Weight constants; the database refuses any other (RG-141).
	Weight *string
	// DeclineLess records that the proposal of less room for the topic is declined, now by the store's
	// clock: it is not made again for 30 days (RG-141, design D7).
	DeclineLess bool
}

// UpdateTopic changes the topic id of userID and returns it, in one transaction. It refuses with
// ErrNotFound, another user's topic included (RG-90), and ErrNameTaken.
func (s *Store) UpdateTopic(ctx context.Context, userID string, id int64, edit TopicEdit) (FollowedTopic, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return FollowedTopic{}, fmt.Errorf("update topic: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit
	topic, err := followedTopic(ctx, tx, userID, id)
	if err != nil {
		return FollowedTopic{}, fmt.Errorf("update topic: %w", err)
	}
	if edit.Name != nil {
		topic.Name = *edit.Name
	}
	if edit.Text != nil {
		topic.Text = *edit.Text
	}
	if edit.Weight != nil {
		topic.Weight = *edit.Weight
	}
	declined := sql.Null[string]{}
	if edit.DeclineLess {
		declined = sql.Null[string]{V: s.now().UTC().Format(TimeLayout), Valid: true}
	}
	nameKey := naming.CategoryKey(topic.Name)
	if err := checkTopicNameFree(ctx, tx, userID, nameKey, id); err != nil {
		return FollowedTopic{}, fmt.Errorf("update topic: %w", err)
	}
	if _, err := tx.ExecContext(ctx,
		`UPDATE topics SET name = ?, name_key = ?, text = ?, weight = ?, less_declined_at = COALESCE(?, less_declined_at)
		 WHERE user_id = ? AND id = ?`,
		topic.Name, nameKey, topic.Text, topic.Weight, declined, userID, id); err != nil {
		return FollowedTopic{}, fmt.Errorf("update topic: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return FollowedTopic{}, fmt.Errorf("update topic: %w", err)
	}
	return topic, nil
}

// UnfollowTopic forgets the topic id of userID, its words and its links: its sources stay. It returns
// ErrNotFound for an unknown one, another user's included (RG-90).
func (s *Store) UnfollowTopic(ctx context.Context, userID string, id int64) error {
	// Its links go by the cascade of their foreign key.
	result, err := s.db.ExecContext(ctx, `DELETE FROM topics WHERE user_id = ? AND id = ?`, userID, id)
	if err != nil {
		return fmt.Errorf("unfollow topic: %w", err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("unfollow topic: %w", err)
	}
	if n == 0 {
		return ErrNotFound
	}
	return nil
}

// LinkFeed ties the source feedID of userID to their topic topicID, now or before; one that was cut is
// read again. It refuses with ErrNotFound, another user's topic or source included (RG-90),
// ErrGeneralFeed, ErrAIRefused and ErrNewsLimit.
func (s *Store) LinkFeed(ctx context.Context, userID string, topicID, feedID int64, rules NewsRules) error {
	if err := s.changeNews(ctx, userID, rules, func(tx *sql.Tx) error {
		return linkFeed(ctx, tx, userID, topicID, feedID, rules)
	}); err != nil {
		return fmt.Errorf("link source: %w", err)
	}
	return nil
}

// linkFeed is LinkFeed inside tx, its limits aside.
func linkFeed(ctx context.Context, tx *sql.Tx, userID string, topicID, feedID int64, rules NewsRules) error {
	var (
		topicKey, feedKey, section string
		linkOnly                   bool
	)
	err := tx.QueryRowContext(ctx,
		`SELECT coalesce(t.key, ''), f.key, f.section, f.link_only FROM topics t JOIN feeds f ON f.user_id = t.user_id
		 WHERE t.user_id = ? AND t.id = ? AND f.id = ?`, userID, topicID, feedID).Scan(&topicKey, &feedKey, &section, &linkOnly)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return ErrNotFound
	case err != nil:
		return fmt.Errorf("read topic and source: %w", err)
	case section == SectionGeneral:
		return ErrGeneralFeed
	case linkOnly && !rules.Proposed(topicKey, feedKey):
		return ErrAIRefused
	}
	// Two statements, each counted: the first leaves a source that is cut unread.
	if err := haveRead(ctx, tx, userID, feedID,
		`INSERT INTO feed_topics (user_id, topic_id, feed_id) VALUES (?, ?, ?) ON CONFLICT DO NOTHING`, userID, topicID, feedID); err != nil {
		return err
	}
	return haveRead(ctx, tx, userID, feedID, `UPDATE feeds SET active = 1 WHERE user_id = ? AND id = ?`, userID, feedID)
}

// UnlinkFeed unties the source feedID of userID from their topic topicID, now or before. The source is
// never cut. It returns ErrNotFound for an unknown topic or source, another user's included (RG-90).
func (s *Store) UnlinkFeed(ctx context.Context, userID string, topicID, feedID int64) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("unlink source: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit
	var known bool
	if err := tx.QueryRowContext(ctx,
		`SELECT EXISTS (SELECT 1 FROM topics t JOIN feeds f ON f.user_id = t.user_id WHERE t.user_id = ? AND t.id = ? AND f.id = ?)`,
		userID, topicID, feedID).Scan(&known); err != nil {
		return fmt.Errorf("unlink source: %w", err)
	}
	if !known {
		return ErrNotFound
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM feed_topics WHERE user_id = ? AND topic_id = ? AND feed_id = ?`, userID, topicID, feedID); err != nil {
		return fmt.Errorf("unlink source: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("unlink source: %w", err)
	}
	return nil
}

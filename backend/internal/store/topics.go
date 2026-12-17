package store

import (
	"context"
	"fmt"
)

// The topics of the watch a user follows (RG-126, news-sources design D2). They are not synced: no
// write here advances the modification sequence.

// Topic is a followed topic: what interests the user, in their words.
type Topic struct {
	ID   int64
	Key  string // in the catalogue, "" for a topic the user created
	Name string
	Text string
}

// Topics returns the topics userID follows, in the order they were followed.
func (s *Store) Topics(ctx context.Context, userID string) ([]Topic, error) {
	return topicsOf(ctx, s.db, userID)
}

func topicsOf(ctx context.Context, db querier, userID string) ([]Topic, error) {
	rows, err := db.QueryContext(ctx,
		`SELECT id, coalesce(key, ''), name, text FROM topics WHERE user_id = ? ORDER BY id`, userID)
	if err != nil {
		return nil, fmt.Errorf("list topics: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var topics []Topic
	for rows.Next() {
		var t Topic
		if err := rows.Scan(&t.ID, &t.Key, &t.Name, &t.Text); err != nil {
			return nil, fmt.Errorf("list topics: %w", err)
		}
		topics = append(topics, t)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list topics: %w", err)
	}
	return topics, nil
}

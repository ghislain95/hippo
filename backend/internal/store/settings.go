package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"
)

// settingLastReviewAt is the key of the settings of a user that holds their review date
// (RG-71), in TimeLayout. No row means no review yet.
const settingLastReviewAt = "last_review_at"

// lastReviewAt reads the review date of userID inside the caller's transaction, nil before any
// review (RG-70, RG-90).
func lastReviewAt(ctx context.Context, db querier, userID string) (*time.Time, error) {
	var raw string
	err := db.QueryRowContext(ctx,
		`SELECT value FROM settings WHERE user_id = ? AND key = ?`, userID, settingLastReviewAt).Scan(&raw)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return nil, nil
	case err != nil:
		return nil, fmt.Errorf("read last review: %w", err)
	}
	date, err := parseTime(raw)
	if err != nil {
		return nil, fmt.Errorf("read last review: %w", err)
	}
	return &date, nil
}

// UpdateLastReview applies next to the review date of userID, in one write transaction (POST
// /api/review/done, morning-review design D2), and returns the stored date. next gets the date
// read in the transaction, nil before any review, and the store's clock; the rule lives in
// internal/review. Writers are serialised, so two completions at once both see a stored date.
// The date is written only when it differs from the stored one, at the stored precision; a date
// the storage format cannot read back is an error and writes nothing. It is the only writer of
// the review date and advances no modification sequence: settings is not synced (ADR-0035).
func (s *Store) UpdateLastReview(ctx context.Context, userID string, next func(current *time.Time, now time.Time) time.Time) (time.Time, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return time.Time{}, fmt.Errorf("update last review: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	current, err := lastReviewAt(ctx, tx, userID)
	if err != nil {
		return time.Time{}, fmt.Errorf("update last review: %w", err)
	}
	value := next(current, s.now().UTC()).UTC().Format(TimeLayout)
	stored, err := parseTime(value)
	if err != nil {
		return time.Time{}, fmt.Errorf("update last review: %w", err)
	}
	if current != nil && stored.Equal(*current) {
		return stored, nil // nothing to commit
	}
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?)
		 ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value`,
		userID, settingLastReviewAt, value); err != nil {
		return time.Time{}, fmt.Errorf("update last review: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return time.Time{}, fmt.Errorf("update last review: %w", err)
	}
	return stored, nil
}

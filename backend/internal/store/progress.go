package store

import (
	"context"
	"fmt"
	"time"
)

// Reading is the reading state of an item (RG-75, RG-76): its read status (to_read,
// in_progress, read), its position from 0 to 1, the date it was first read and the date of its
// last reading write (read_progress_at), nil when absent.
type Reading struct {
	Status     string
	Progress   float64
	ReadAt     *time.Time
	ProgressAt *time.Time
}

// UpdateReading applies next to the reading state of the live item itemID of userID, in one
// write transaction (PUT /api/items/{item_id}/progress, edit-and-delete design D5). next gets
// the state read in the transaction and the store's clock, and returns the new state; the rule
// lives in internal/editing. The state is written, with a new change_seq and updated_at, only
// when it differs from the one read, dates compared at the stored precision; otherwise nothing
// is written. Nothing else of the item changes: neither its processing status, its fiche, its
// privacy nor user_edited (RG-11, RG-61). It returns the item as stored, or ErrNotFound for an
// unknown, deleted or another user's item (RG-90), next not being called then.
func (s *Store) UpdateReading(ctx context.Context, userID, itemID string, next func(current Reading, now time.Time) Reading) (Item, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Item{}, fmt.Errorf("update reading: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	item, err := itemByID(ctx, tx, userID, itemID)
	if err != nil {
		return Item{}, err
	}
	now := s.now().UTC()
	current := Reading{Status: item.ReadStatus, Progress: item.ReadProgress, ReadAt: item.ReadAt, ProgressAt: item.ReadProgressAt}
	result := next(current, now)
	if sameReading(current, result) {
		return item, nil // nothing to commit
	}

	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return Item{}, err
	}
	if _, err := tx.ExecContext(ctx,
		`UPDATE items SET read_status = ?, read_progress = ?, read_at = ?, read_progress_at = ?, updated_at = ?, change_seq = ?
		 WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
		result.Status, result.Progress, storedTime(result.ReadAt), storedTime(result.ProgressAt), now.Format(TimeLayout), seq,
		userID, itemID); err != nil {
		return Item{}, fmt.Errorf("update reading: %w", err)
	}
	if item, err = itemByID(ctx, tx, userID, itemID); err != nil {
		return Item{}, err
	}
	if err := tx.Commit(); err != nil {
		return Item{}, fmt.Errorf("update reading: %w", err)
	}
	return item, nil
}

// sameReading tells whether a and b are the same state once stored.
func sameReading(a, b Reading) bool {
	return a.Status == b.Status && a.Progress == b.Progress &&
		equalPtr(storedTime(a.ReadAt), storedTime(b.ReadAt)) && equalPtr(storedTime(a.ProgressAt), storedTime(b.ProgressAt))
}

// storedTime is the stored form of a nullable date (TimeLayout, UTC), nil for none.
func storedTime(at *time.Time) *string {
	if at == nil {
		return nil
	}
	value := at.UTC().Format(TimeLayout)
	return &value
}

package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"
)

var (
	// ErrNoSharePreview: the item is no post whose preview the iPhone makes (RG-154).
	ErrNoSharePreview = errors.New("item takes no share preview")
	// ErrSubmitted: the item is in the batch of the night, written without what comes now (RG-33).
	ErrSubmitted = errors.New("item is in the batch of the night")
)

// AddSharePreview adds in, the preview the iPhone made of a shared post, to the item itemID of userID as
// its image (RG-154, link-preview design D2), in one write transaction with a new revision of the item, so
// that the next sync answers it (ADR-0035). takes tells whether the address of a link names such a post.
//
// kept is false, without error, when the item already holds an image: the first one stays and nothing is
// written. It returns, in this order, ErrNotFound for an unknown, deleted or another user's item (RG-90),
// ErrPrivate (RG-12), ErrNoSharePreview, ErrLinkOnly (RG-125) and ErrSubmitted; nothing is written then
// either. The caller removes the file whenever kept is false.
//
// An analysed item goes back to the queue of the night as RetryItem puts it, once since it holds one
// preview at most; any other keeps its status and its attempts. The cover is to be made again, from the
// preview: the extraction may have settled that the link has none, which is final otherwise (RG-147).
func (s *Store) AddSharePreview(ctx context.Context, userID, itemID string, in NewAsset, takes func(rawURL string) bool) (kept bool, err error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return false, fmt.Errorf("add share preview: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	item, err := itemByID(ctx, tx, userID, itemID)
	if err != nil {
		return false, fmt.Errorf("add share preview: %w", err)
	}
	switch {
	case item.IsPrivate:
		return false, fmt.Errorf("add share preview: %w", ErrPrivate)
	case item.Kind != "link" || item.URL == nil || !takes(*item.URL):
		return false, fmt.Errorf("add share preview: %w", ErrNoSharePreview)
	case item.LinkOnly:
		return false, fmt.Errorf("add share preview: %w", ErrLinkOnly)
	case len(item.Assets) > 0:
		return false, nil
	case item.Status == "submitted":
		return false, fmt.Errorf("add share preview: %w", ErrSubmitted)
	}

	now := s.now().UTC()
	if err := insertAsset(ctx, tx, userID, itemID, in, now); err != nil {
		return false, fmt.Errorf("add share preview: %w", err)
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM item_covers WHERE user_id = ? AND item_id = ?`, userID, itemID); err != nil {
		return false, fmt.Errorf("add share preview: forget the cover: %w", err)
	}
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return false, fmt.Errorf("add share preview: %w", err)
	}
	if item.Status == "analyzed" {
		err = requeue(ctx, tx, userID, itemID, now, seq)
	} else {
		_, err = tx.ExecContext(ctx, `UPDATE items SET updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			now.Format(TimeLayout), seq, userID, itemID)
	}
	if err != nil {
		return false, fmt.Errorf("add share preview: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return false, fmt.Errorf("add share preview: %w", err)
	}
	return true, nil
}

// requeue puts the item id of userID, failed or analysed and public, back in the queue of the nightly
// batch inside tx: extracted without batch, with no attempt and no last error, the rest kept until its
// reanalysis (RG-35). seq comes from nextChangeSeq in the same transaction.
func requeue(ctx context.Context, tx *sql.Tx, userID, id string, now time.Time, seq int64) error {
	result, err := tx.ExecContext(ctx,
		`UPDATE items SET status = 'extracted', batch_id = NULL, attempts = 0, last_error = NULL, updated_at = ?, change_seq = ?
		 WHERE user_id = ? AND id = ? AND status IN ('failed', 'analyzed') AND is_private = 0 AND deleted_at IS NULL`,
		now.Format(TimeLayout), seq, userID, id)
	if err != nil {
		return fmt.Errorf("requeue item: %w", err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("requeue item: %w", err)
	}
	if n != 1 {
		// The caller read the item so in this transaction: a programming error.
		return fmt.Errorf("requeue item: %d rows written, want 1", n)
	}
	return nil
}

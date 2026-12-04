package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
)

// TagMerge is what MergeTag did: the target as a sync reads it, and what the merge moved.
type TagMerge struct {
	Target SyncTag
	// AlreadyMerged tells a merge sent again once done: nothing was written.
	AlreadyMerged bool
	// MovedItems counts the live items that carried the tag; Reunited those of them that carried
	// the target too, and keep it once.
	MovedItems, Reunited int
}

// MergeTag merges userID's tag id into userID's live tag targetID, in one write transaction, all
// or nothing (E4-08, RG-58, RG-74, manage-types-and-tags design D6). Every live item of userID
// carrying the tag, private ones included, carries the target instead, once: the tag is removed
// from the items that carry the target too, and replaced by it on the others, so that the search
// index refreshes each item once and no item carries more tags than before. Each item gets a new
// updated_at and change_seq only: its corrections by hand, pin, fiche, status and analysis date
// stay, and no item is queued. The former names of the tag, and its own name, become former names
// of the target. The tag is then a tombstone, written last so that every moved item comes before
// it in a sync, named "-" (the tags.name CHECK forbids an empty name, and "-" is never a
// normalised tag), with merged_into_id the target. Every statement filters by user_id (RG-90).
//
// It returns, in this order, ErrNotFound for an unknown, purged or another user's tag; for a tag
// already merged, the final tag with AlreadyMerged when the target's merges end where its own
// end, else ErrNotFound; ErrInvalidMergeTarget for a merge into itself; ErrUnknownTag for a
// target that is no live tag of userID. Nothing is written then.
func (s *Store) MergeTag(ctx context.Context, userID string, id, targetID int64) (TagMerge, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return TagMerge{}, fmt.Errorf("merge tag %d: %w", id, err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	var (
		name    string
		deleted bool
	)
	err = tx.QueryRowContext(ctx,
		`SELECT name, deleted_at IS NOT NULL FROM tags WHERE user_id = ? AND id = ?`, userID, id).Scan(&name, &deleted)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return TagMerge{}, ErrNotFound
	case err != nil:
		return TagMerge{}, fmt.Errorf("merge tag %d: %w", id, err)
	case deleted:
		return tagMergedAlready(ctx, tx, userID, id, targetID)
	case targetID == id:
		return TagMerge{}, ErrInvalidMergeTarget
	}
	var live bool
	if err := tx.QueryRowContext(ctx,
		`SELECT EXISTS (SELECT 1 FROM tags WHERE user_id = ? AND id = ? AND deleted_at IS NULL)`, userID, targetID).Scan(&live); err != nil {
		return TagMerge{}, fmt.Errorf("merge tag %d: read the target: %w", id, err)
	}
	if !live {
		return TagMerge{}, ErrUnknownTag
	}

	date := s.now().UTC().Format(TimeLayout)
	merged, err := moveTagItems(ctx, tx, userID, id, targetID, date)
	if err != nil {
		return TagMerge{}, fmt.Errorf("merge tag %d into %d: %w", id, targetID, err)
	}
	if _, err := tx.ExecContext(ctx,
		`UPDATE tag_former_names SET tag_id = ? WHERE user_id = ? AND tag_id = ?`, targetID, userID, id); err != nil {
		return TagMerge{}, fmt.Errorf("merge tag %d into %d: move former names: %w", id, targetID, err)
	}
	if err := recordFormerName(ctx, tx, userID, name, targetID, date); err != nil {
		return TagMerge{}, fmt.Errorf("merge tag %d into %d: %w", id, targetID, err)
	}
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return TagMerge{}, err
	}
	if _, err := tx.ExecContext(ctx,
		`UPDATE tags SET name = '-', merged_into_id = ?, deleted_at = ?, updated_at = ?, change_seq = ?
		 WHERE user_id = ? AND id = ? AND deleted_at IS NULL`, targetID, date, date, seq, userID, id); err != nil {
		return TagMerge{}, fmt.Errorf("merge tag %d into %d: tombstone: %w", id, targetID, err)
	}
	if merged.Target, err = syncTagOf(ctx, tx, userID, targetID); err != nil {
		return TagMerge{}, err
	}
	if err := tx.Commit(); err != nil {
		return TagMerge{}, fmt.Errorf("merge tag %d into %d: %w", id, targetID, err)
	}
	return merged, nil
}

// tagMergedAlready answers a merge of userID's tag id, which is not live, into targetID: the same
// merge sent again because its answer was lost, when the merges of both end at one live tag of
// userID, which it answers. It returns ErrNotFound otherwise, a tombstone without redirection
// included.
func tagMergedAlready(ctx context.Context, tx *sql.Tx, userID string, id, targetID int64) (TagMerge, error) {
	final, found, err := finalTag(ctx, tx, userID, id)
	switch {
	case err != nil:
		return TagMerge{}, err
	case !found:
		return TagMerge{}, ErrNotFound
	}
	targetFinal, found, err := finalTag(ctx, tx, userID, targetID)
	switch {
	case err != nil:
		return TagMerge{}, err
	case !found || targetFinal != final:
		return TagMerge{}, ErrNotFound
	}
	answer, err := syncTagOf(ctx, tx, userID, final)
	if err != nil {
		return TagMerge{}, err
	}
	return TagMerge{Target: answer, AlreadyMerged: true}, nil
}

// moveTagItems makes every live item of userID carrying the tag id carry targetID instead, once,
// and gives each a new updated_at and change_seq, by item id. It returns the counts of the merge.
func moveTagItems(ctx context.Context, tx *sql.Tx, userID string, id, targetID int64, date string) (TagMerge, error) {
	ids, err := queryIDs(ctx, tx,
		`SELECT it.item_id FROM item_tags it JOIN items i ON i.id = it.item_id AND i.user_id = it.user_id
		 WHERE it.user_id = ? AND it.tag_id = ? AND i.deleted_at IS NULL ORDER BY it.item_id`, userID, id)
	if err != nil {
		return TagMerge{}, fmt.Errorf("read items to move: %w", err)
	}
	merged := TagMerge{MovedItems: len(ids)}
	if len(ids) == 0 {
		return merged, nil
	}
	// The items that carry both lose the tag: an update would break their primary key.
	reunited, err := tx.ExecContext(ctx,
		`DELETE FROM item_tags WHERE user_id = ? AND tag_id = ?
		   AND item_id IN (SELECT it.item_id FROM item_tags it JOIN items i ON i.id = it.item_id AND i.user_id = it.user_id
		                    WHERE it.user_id = ? AND it.tag_id = ? AND i.deleted_at IS NULL)`, userID, id, userID, targetID)
	if err != nil {
		return TagMerge{}, fmt.Errorf("reunite items: %w", err)
	}
	n, err := reunited.RowsAffected()
	if err != nil {
		return TagMerge{}, fmt.Errorf("reunite items: %w", err)
	}
	merged.Reunited = int(n)
	// One statement for the others: the trigger items_fts_tag_au refreshes each search row once.
	if _, err := tx.ExecContext(ctx,
		`UPDATE item_tags SET tag_id = ? WHERE user_id = ? AND tag_id = ?
		   AND item_id IN (SELECT id FROM items WHERE user_id = ? AND deleted_at IS NULL)`, targetID, userID, id, userID); err != nil {
		return TagMerge{}, fmt.Errorf("move items: %w", err)
	}
	update, err := tx.PrepareContext(ctx,
		`UPDATE items SET updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ? AND deleted_at IS NULL`)
	if err != nil {
		return TagMerge{}, fmt.Errorf("move items: %w", err)
	}
	defer func() { _ = update.Close() }() // the transaction closes it anyway
	for _, itemID := range ids {
		seq, err := nextChangeSeq(ctx, tx)
		if err != nil {
			return TagMerge{}, err
		}
		if _, err := update.ExecContext(ctx, date, seq, userID, itemID); err != nil {
			return TagMerge{}, fmt.Errorf("move item %s: %w", itemID, err)
		}
	}
	return merged, nil
}

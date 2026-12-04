package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
)

// ContentTypeMerge is what MergeContentType did: the target as a sync reads it, with the
// caller's count, and what the merge moved.
type ContentTypeMerge struct {
	Target SyncContentType
	// SourceID is the id of the merged type, for the logs: never its key.
	SourceID int64
	// AlreadyMerged tells a merge sent again once done: nothing was written.
	AlreadyMerged bool
	// MovedItems counts the items moved, every user's; Users the users who had some.
	MovedItems, Users int
}

// MergeContentType merges the proposed content type key into the live type targetKey, active or
// proposed, in one write transaction, all or nothing (E4-08, RG-57, RG-72, manage-types-and-tags
// design D4). Every live item of the type, of every user, private ones included, moves to the
// target: its type_id, updated_at and change_seq only, each item with its own change_seq, by
// user then by id. Its fiche, status, pin, annotations, reading, analysis date and corrections by
// hand stay, and no item is queued (Q6): a type corrected by hand stays locked, on the target
// (RG-61). The target keeps its name and status. The type is then a tombstone, written last so
// that every moved item comes before it in a sync, that keeps its key, its template flag and the
// target (merged_into_id), its name and reason cleared.
//
// Content types are shared (ADR-0022): the merge writes every user's items, from the request of
// userID, a limit of V1 (Q1). Listing the users is the one maintenance exception of this write
// (conventions-backend « Stockage SQLite »); every statement on items filters by user_id
// (RG-90). userID gives the count of the answer.
//
// It returns, in this order, ErrNotFound for an unknown or purged key; for a type already merged,
// the final type with AlreadyMerged when the requested target ends where the type ends, else
// ErrNotFound; ErrInvalidMergeTarget for a merge into itself; ErrUnknownContentType for a target
// that is no live type; ErrTypeNotProposed for an active type. Nothing is written then.
func (s *Store) MergeContentType(ctx context.Context, userID, key, targetKey string) (ContentTypeMerge, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return ContentTypeMerge{}, fmt.Errorf("merge content type: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	var (
		sourceID int64
		status   string
		deleted  bool
	)
	err = tx.QueryRowContext(ctx,
		`SELECT id, status, deleted_at IS NOT NULL FROM content_types WHERE key = ?`, key).Scan(&sourceID, &status, &deleted)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return ContentTypeMerge{}, ErrNotFound
	case err != nil:
		return ContentTypeMerge{}, fmt.Errorf("merge content type: read the type: %w", err)
	case deleted:
		return typeMergedAlready(ctx, tx, userID, sourceID, targetKey)
	}
	if targetKey == key {
		return ContentTypeMerge{}, ErrInvalidMergeTarget
	}
	target, err := liveTypeByKey(ctx, tx, targetKey)
	switch {
	case errors.Is(err, ErrNotFound):
		return ContentTypeMerge{}, ErrUnknownContentType
	case err != nil:
		return ContentTypeMerge{}, err
	case status != "proposed":
		return ContentTypeMerge{}, ErrTypeNotProposed
	}

	merged := ContentTypeMerge{SourceID: sourceID}
	date := s.now().UTC().Format(TimeLayout)
	if merged.MovedItems, merged.Users, err = moveTypeItems(ctx, tx, sourceID, target.id, date); err != nil {
		return ContentTypeMerge{}, fmt.Errorf("merge content type %d into %d: %w", sourceID, target.id, err)
	}
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return ContentTypeMerge{}, err
	}
	if _, err := tx.ExecContext(ctx,
		`UPDATE content_types SET name = '', proposal_reason = NULL, merged_into_id = ?, deleted_at = ?, updated_at = ?, change_seq = ?
		 WHERE id = ? AND deleted_at IS NULL`, target.id, date, date, seq, sourceID); err != nil {
		return ContentTypeMerge{}, fmt.Errorf("merge content type %d into %d: tombstone: %w", sourceID, target.id, err)
	}
	if merged.Target, err = syncContentTypeOf(ctx, tx, userID, targetKey); err != nil {
		return ContentTypeMerge{}, err
	}
	if err := tx.Commit(); err != nil {
		return ContentTypeMerge{}, fmt.Errorf("merge content type %d into %d: %w", sourceID, target.id, err)
	}
	return merged, nil
}

// typeMergedAlready answers a merge of the type sourceID, which is not live, into targetKey: the
// same merge sent again because its answer was lost, when the merges of both end at one live
// type, which it answers. It returns ErrNotFound otherwise, a tombstone without redirection
// included.
func typeMergedAlready(ctx context.Context, tx *sql.Tx, userID string, sourceID int64, targetKey string) (ContentTypeMerge, error) {
	final, found, err := finalType(ctx, tx, sourceID)
	switch {
	case err != nil:
		return ContentTypeMerge{}, err
	case !found:
		return ContentTypeMerge{}, ErrNotFound
	}
	var targetID int64
	err = tx.QueryRowContext(ctx, `SELECT id FROM content_types WHERE key = ?`, targetKey).Scan(&targetID)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return ContentTypeMerge{}, ErrNotFound
	case err != nil:
		return ContentTypeMerge{}, fmt.Errorf("merge content type %d: read the target: %w", sourceID, err)
	}
	targetFinal, found, err := finalType(ctx, tx, targetID)
	if err != nil {
		return ContentTypeMerge{}, err
	}
	if !found || targetFinal != final {
		return ContentTypeMerge{}, ErrNotFound
	}
	var finalKey string
	if err := tx.QueryRowContext(ctx, `SELECT key FROM content_types WHERE id = ?`, final).Scan(&finalKey); err != nil {
		return ContentTypeMerge{}, fmt.Errorf("merge content type %d: read the final type: %w", sourceID, err)
	}
	answer, err := syncContentTypeOf(ctx, tx, userID, finalKey)
	if err != nil {
		return ContentTypeMerge{}, err
	}
	return ContentTypeMerge{Target: answer, SourceID: sourceID, AlreadyMerged: true}, nil
}

// moveTypeItems moves every live item of the type sourceID, of every user, to targetID: the
// type, updated_at and change_seq only, by user then by item id. No trigger of the search index
// fires: the type is not searched. It returns the number of items and of users who had some.
//
// Maintenance exception (manage-types-and-tags design D4, T6): the users are read without a
// filter, since a type is shared by all of them (ADR-0022); each statement on items filters by
// the user_id read (RG-90).
func moveTypeItems(ctx context.Context, tx *sql.Tx, sourceID, targetID int64, date string) (moved, users int, err error) {
	userIDs, err := queryIDs(ctx, tx, `SELECT id FROM users ORDER BY id`)
	if err != nil {
		return 0, 0, fmt.Errorf("read users: %w", err)
	}
	update, err := tx.PrepareContext(ctx,
		`UPDATE items SET type_id = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ? AND deleted_at IS NULL`)
	if err != nil {
		return 0, 0, fmt.Errorf("move items: %w", err)
	}
	defer func() { _ = update.Close() }() // the transaction closes it anyway
	for _, userID := range userIDs {
		ids, err := queryIDs(ctx, tx,
			`SELECT id FROM items WHERE user_id = ? AND type_id = ? AND deleted_at IS NULL ORDER BY id`, userID, sourceID)
		if err != nil {
			return 0, 0, fmt.Errorf("read items to move: %w", err)
		}
		if len(ids) > 0 {
			users++
		}
		for _, id := range ids {
			seq, err := nextChangeSeq(ctx, tx)
			if err != nil {
				return 0, 0, err
			}
			if _, err := update.ExecContext(ctx, targetID, date, seq, userID, id); err != nil {
				return 0, 0, fmt.Errorf("move item %s: %w", id, err)
			}
			moved++
		}
	}
	return moved, users, nil
}

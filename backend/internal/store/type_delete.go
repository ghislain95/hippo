package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
)

// DeleteContentType deletes for good the content type key, active or proposed, in one write
// transaction (E9-08, RG-57, RG-72, RG-79, content-type-create design D4): its row stays as a
// tombstone without content until the purge (writeTypeTombstone), which leads nowhere, so that its
// key is free at once (freeTypeKey, checkType). It returns the id of the type, for the logs, and
// tells whether it deleted it: a type already deleted or merged, and not purged yet, is false
// without error, and nothing is written.
//
// It returns, in this order, ErrNotFound for an unknown or purged key; ErrTypeHasTemplate for a type
// with its own template; ErrTypeNotEmpty while a live item of any user has the type, private ones
// included: an item never loses its type by a deletion. Nothing is written then.
//
// Content types are shared (ADR-0022): the deletion holds for every user, a limit of V1. Listing the
// users is the same maintenance exception as a merge's (moveTypeItems, conventions-backend
// « Stockage SQLite »); every statement on items filters by user_id (RG-90).
func (s *Store) DeleteContentType(ctx context.Context, key string) (deleted bool, id int64, err error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return false, 0, fmt.Errorf("delete content type: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	var hasTemplate, gone bool
	err = tx.QueryRowContext(ctx,
		`SELECT id, has_template, deleted_at IS NOT NULL FROM content_types WHERE key = ?`, key).Scan(&id, &hasTemplate, &gone)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return false, 0, ErrNotFound
	case err != nil:
		return false, 0, fmt.Errorf("delete content type: read the type: %w", err)
	case gone:
		return false, id, nil // already a tombstone: nothing to commit
	case hasTemplate:
		return false, id, ErrTypeHasTemplate
	}
	used, err := typeUsed(ctx, tx, id)
	switch {
	case err != nil:
		return false, id, fmt.Errorf("delete content type %d: %w", id, err)
	case used:
		return false, id, ErrTypeNotEmpty
	}
	if err := writeTypeTombstone(ctx, tx, id, nil, s.now().UTC().Format(TimeLayout)); err != nil {
		return false, id, fmt.Errorf("delete content type: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return false, id, fmt.Errorf("delete content type %d: %w", id, err)
	}
	return true, id, nil
}

// typeUsed tells whether a live item of any user has the type id.
//
// Maintenance exception (content-type-create design D4), as moveTypeItems: the users are read
// without a filter, since a type is shared by all of them (ADR-0022); each statement on items
// filters by the user_id read (RG-90).
func typeUsed(ctx context.Context, tx *sql.Tx, id int64) (bool, error) {
	userIDs, err := queryIDs(ctx, tx, `SELECT id FROM users ORDER BY id`)
	if err != nil {
		return false, fmt.Errorf("read users: %w", err)
	}
	for _, userID := range userIDs {
		var used bool
		if err := tx.QueryRowContext(ctx,
			`SELECT EXISTS (SELECT 1 FROM items WHERE user_id = ? AND type_id = ? AND deleted_at IS NULL)`, userID, id).Scan(&used); err != nil {
			return false, fmt.Errorf("read the items of the type: %w", err)
		}
		if used {
			return true, nil
		}
	}
	return false, nil
}

// writeTypeTombstone makes the live content type id a tombstone without content, with a new
// change_seq (RG-79): no name, description nor reason; key, status and has_template stay. A merged
// type keeps mergedInto, a type the caller read live in tx (manage-types-and-tags design D2); nil
// for one deleted by hand, which leads nowhere.
func writeTypeTombstone(ctx context.Context, tx *sql.Tx, id int64, mergedInto *int64, date string) error {
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx,
		`UPDATE content_types SET name = '', description = NULL, proposal_reason = NULL, merged_into_id = ?, deleted_at = ?,
		   updated_at = ?, change_seq = ?
		 WHERE id = ? AND deleted_at IS NULL`, mergedInto, date, date, seq, id); err != nil {
		return fmt.Errorf("write the tombstone of content type %d: %w", id, err)
	}
	return nil
}

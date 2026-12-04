package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"github.com/ghislain95/hippo/backend/internal/naming"
)

// ContentType is a content type (RG-57). Content types are shared by every user (ADR-0022):
// content_types is the only table read without user_id. The seven starting types are seeded by
// the migration 00006_analysis.sql, ids 1 to 7 in the order of docs/metier.md section 7.
type ContentType struct {
	ID          int64
	Key         string
	Name        string
	Status      string // active or proposed
	HasTemplate bool
	ChangeSeq   int64
}

// ContentTypes returns the content types that are not deleted, by id (creation order).
func (s *Store) ContentTypes(ctx context.Context) ([]ContentType, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, key, name, status, has_template, change_seq FROM content_types WHERE deleted_at IS NULL ORDER BY id`)
	if err != nil {
		return nil, fmt.Errorf("list content types: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	types := []ContentType{}
	for rows.Next() {
		var ct ContentType
		if err := rows.Scan(&ct.ID, &ct.Key, &ct.Name, &ct.Status, &ct.HasTemplate, &ct.ChangeSeq); err != nil {
			return nil, fmt.Errorf("list content types: %w", err)
		}
		types = append(types, ct)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list content types: %w", err)
	}
	return types, nil
}

// insertProposedType inserts a type proposed by the AI inside tx, without template, with its
// own change_seq, and returns its id (RG-57). Shared by every user (ADR-0022; design D15, a V1
// limit). The caller checked that no type holds the key.
func insertProposedType(ctx context.Context, tx *sql.Tx, p ProposedType, date string) (int64, error) {
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return 0, err
	}
	var id int64
	if err := tx.QueryRowContext(ctx,
		`INSERT INTO content_types (key, name, status, has_template, proposal_reason, updated_at, change_seq)
		 VALUES (?, ?, 'proposed', 0, ?, ?, ?) RETURNING id`, p.Key, p.Name, p.Reason, date, seq).Scan(&id); err != nil {
		return 0, fmt.Errorf("insert proposed type: %w", err)
	}
	return id, nil
}

// ErrTypeNotProposed is returned for a merge of an active content type: only a proposed one is
// merged (RG-72).
var ErrTypeNotProposed = errors.New("content type not proposed")

// ContentTypeEdit is the edit of a content type by a user (PATCH /api/content-types/{type_key},
// manage-types-and-tags design D3, D4). The forms (trimming, length) are applied by the caller
// (internal/classification).
type ContentTypeEdit struct {
	// Name is the new name, trimmed; nil leaves it.
	Name *string
	// Accept makes a proposed type active (RG-72).
	Accept bool
}

// typeRow holds the columns of a live content type an edit may write, comparable by ==.
type typeRow struct {
	id     int64
	name   string
	status string
}

// ListContentTypes returns every live content type, active and proposed, by id, as a sync reads
// it, with the number of userID's live items of each, private ones included, in one read-only
// transaction (E4-08). Content types are shared by every user (ADR-0022); a merged type is not
// answered (RG-72).
func (s *Store) ListContentTypes(ctx context.Context, userID string) ([]SyncContentType, error) {
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return nil, fmt.Errorf("list content types: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit
	rows, err := tx.QueryContext(ctx, `SELECT key FROM content_types WHERE deleted_at IS NULL ORDER BY id`)
	if err != nil {
		return nil, fmt.Errorf("list content types: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	keys := []any{}
	for rows.Next() {
		var key string
		if err := rows.Scan(&key); err != nil {
			return nil, fmt.Errorf("list content types: %w", err)
		}
		keys = append(keys, key)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list content types: %w", err)
	}
	return syncContentTypes(ctx, tx, userID, keys)
}

// UpdateContentType applies edit to the live content type key in one write transaction, all or
// nothing (E4-08, RG-72, manage-types-and-tags design D4), and returns it as a sync reads it with
// userID's count. A name changes when it differs from the stored name trimmed: the AI's edge
// spaces are no change. Only a real change is checked against the other live types, active or
// proposed, by their normalised names (RG-54): ErrNameTaken. A name change and edit.Accept make a
// proposed type active, its reason kept; no status goes back. The key never changes. An edit that
// changes nothing writes nothing; otherwise the type gets one new change_seq and updated_at.
// Content types are shared by every user (ADR-0022): the edit holds for every one of them. It
// returns ErrNotFound for an unknown, merged or purged key.
func (s *Store) UpdateContentType(ctx context.Context, userID, key string, edit ContentTypeEdit) (SyncContentType, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return SyncContentType{}, fmt.Errorf("update content type: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	current, err := liveTypeByKey(ctx, tx, key)
	if err != nil {
		return SyncContentType{}, err
	}
	next := current
	if edit.Name != nil && *edit.Name != strings.TrimSpace(current.name) {
		if err := checkTypeNameFree(ctx, tx, current.id, *edit.Name); err != nil {
			return SyncContentType{}, err
		}
		next.name, next.status = *edit.Name, "active"
	}
	if edit.Accept {
		next.status = "active"
	}
	if next == current {
		return syncContentTypeOf(ctx, tx, userID, key) // nothing to commit
	}
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return SyncContentType{}, err
	}
	date := s.now().UTC().Format(TimeLayout)
	if _, err := tx.ExecContext(ctx,
		`UPDATE content_types SET name = ?, status = ?, updated_at = ?, change_seq = ? WHERE id = ? AND deleted_at IS NULL`,
		next.name, next.status, date, seq, current.id); err != nil {
		return SyncContentType{}, fmt.Errorf("update content type %d: %w", current.id, err)
	}
	updated, err := syncContentTypeOf(ctx, tx, userID, key)
	if err != nil {
		return SyncContentType{}, err
	}
	if err := tx.Commit(); err != nil {
		return SyncContentType{}, fmt.Errorf("update content type %d: %w", current.id, err)
	}
	return updated, nil
}

// liveTypeByKey reads the live content type key, or ErrNotFound. Content types are shared
// (ADR-0022): no user_id.
func liveTypeByKey(ctx context.Context, q querier, key string) (typeRow, error) {
	var row typeRow
	err := q.QueryRowContext(ctx,
		`SELECT id, name, status FROM content_types WHERE key = ? AND deleted_at IS NULL`, key).Scan(&row.id, &row.name, &row.status)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return typeRow{}, ErrNotFound
	case err != nil:
		return typeRow{}, fmt.Errorf("read content type: %w", err)
	}
	return row, nil
}

// checkTypeNameFree fails with ErrNameTaken when another live content type than id, active or
// proposed, has the normalised name of name (RG-54, RG-72). The dozen rows are compared in Go:
// no index holds the normalised name of a type, since the AI may already have proposed two of
// the same name (manage-types-and-tags T7).
func checkTypeNameFree(ctx context.Context, tx *sql.Tx, id int64, name string) error {
	rows, err := tx.QueryContext(ctx, `SELECT name FROM content_types WHERE deleted_at IS NULL AND id <> ?`, id)
	if err != nil {
		return fmt.Errorf("read content type names: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	key := naming.CategoryKey(name)
	for rows.Next() {
		var other string
		if err := rows.Scan(&other); err != nil {
			return fmt.Errorf("read content type names: %w", err)
		}
		if naming.CategoryKey(other) == key {
			return ErrNameTaken
		}
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("read content type names: %w", err)
	}
	return nil
}

// syncContentTypeOf reads the live content type key as a sync reads it, with userID's count, in
// tx.
func syncContentTypeOf(ctx context.Context, tx *sql.Tx, userID, key string) (SyncContentType, error) {
	types, err := syncContentTypes(ctx, tx, userID, []any{key})
	if err != nil {
		return SyncContentType{}, err
	}
	return types[0], nil // inOrder answers a row per key
}

// finalType returns the live content type that id is, or ends at following merged_into_id
// (RG-57, RG-72, manage-types-and-tags design D2); false when there is none: an unknown id, or a
// tombstone without redirection. Content types are shared: no user_id (ADR-0022). At most one
// row of a chain is live, the last: only a deleted row has a redirection. UNION ends even a
// forged cycle.
func finalType(ctx context.Context, q querier, id int64) (int64, bool, error) {
	var target int64
	err := q.QueryRowContext(ctx,
		`WITH RECURSIVE hops (id, next_id, live) AS (
		   SELECT id, merged_into_id, deleted_at IS NULL FROM content_types WHERE id = ?
		   UNION
		   SELECT c.id, c.merged_into_id, c.deleted_at IS NULL FROM content_types c JOIN hops h ON c.id = h.next_id
		 )
		 SELECT id FROM hops WHERE live`, id).Scan(&target)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return 0, false, nil
	case err != nil:
		return 0, false, fmt.Errorf("follow merged content type: %w", err)
	}
	return target, true, nil
}

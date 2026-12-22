package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strconv"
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
	Description *string // when to use it, written by the user and given to the AI (RG-52, RG-57)
	Status      string  // active or proposed
	HasTemplate bool
	ChangeSeq   int64
}

// ContentTypes returns the content types that are not deleted, by id (creation order).
func (s *Store) ContentTypes(ctx context.Context) ([]ContentType, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, key, name, description, status, has_template, change_seq FROM content_types WHERE deleted_at IS NULL ORDER BY id`)
	if err != nil {
		return nil, fmt.Errorf("list content types: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	types := []ContentType{}
	for rows.Next() {
		var (
			ct          ContentType
			description sql.Null[string]
		)
		if err := rows.Scan(&ct.ID, &ct.Key, &ct.Name, &description, &ct.Status, &ct.HasTemplate, &ct.ChangeSeq); err != nil {
			return nil, fmt.Errorf("list content types: %w", err)
		}
		ct.Description = ptr(description)
		types = append(types, ct)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list content types: %w", err)
	}
	return types, nil
}

// insertProposedType writes a type proposed by the AI inside tx, without template nor description,
// with its own change_seq, and returns its id (RG-57). Shared by every user (ADR-0022; design D15, a
// V1 limit). The caller checked the key (checkType): no row holds it, or only a tombstone that
// leads to no live type, whose row the proposal takes back (reviveType).
func insertProposedType(ctx context.Context, tx *sql.Tx, p ProposedType, date string) (int64, error) {
	content := typeContent{name: p.Name, reason: nullOf(&p.Reason), status: "proposed"}
	var id int64
	err := tx.QueryRowContext(ctx,
		`SELECT id FROM content_types WHERE key = ? AND deleted_at IS NOT NULL`, p.Key).Scan(&id)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return insertType(ctx, tx, p.Key, content, date)
	case err != nil:
		return 0, fmt.Errorf("read content type key: %w", err)
	}
	return id, reviveType(ctx, tx, id, content, date)
}

// ErrTypeHasTemplate is returned for a merge or a deletion of a content type with its own template,
// a starting type among them: neither is allowed (RG-72).
var ErrTypeHasTemplate = errors.New("content type with its own template")

// ErrTypeNotEmpty is returned for a deletion of a content type that a live item of any user has
// (RG-72). It tells nothing of whose item it is.
var ErrTypeNotEmpty = errors.New("content type not empty")

// ContentTypeEdit is the edit of a content type by a user (PATCH /api/content-types/{type_key},
// manage-types-and-tags design D3, D4). The forms (trimming, length) are applied by the caller
// (internal/classification).
type ContentTypeEdit struct {
	// Name is the new name, trimmed; nil leaves it.
	Name *string
	// Description is the new description, trimmed; a nil value clears it (content-type-create).
	Description Change[string]
	// Accept makes a proposed type active (RG-72).
	Accept bool
}

// typeRow holds the columns of a live content type an edit may write, comparable by ==.
type typeRow struct {
	id          int64
	name        string
	description sql.Null[string]
	status      string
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

// ContentTypeCreate is a content type as a user creates it (POST /api/content-types,
// content-type-create design D2). The forms are applied by the caller (internal/classification).
type ContentTypeCreate struct {
	// Name is the name, trimmed.
	Name string
	// Description is when to use the type, trimmed; nil for none.
	Description *string
	// Key is the key made from the name (naming.TypeKey), before any suffix.
	Key string
}

// CreateContentType creates an active content type without its own template, in one write
// transaction, and returns it as a sync reads it, with userID's count, 0 (E9-08, RG-57, RG-72,
// content-type-create design D2). It returns ErrNameTaken for a name another live type has once
// normalised (RG-54), and writes nothing then.
//
// The type gets the first free key among c.Key, c.Key_2, c.Key_3…, within naming.MaxTypeKeyLength:
// one no row holds, or the tombstone of a type deleted by hand, whose row it then takes back
// (reviveType, design D3). A key a live or a merged type holds is not free for a creation, since the
// answers of the AI still follow a merge (RG-57), nor is generic, the name of the generic template. The write
// lock of the transaction keeps two creations from taking one key.
//
// Content types are shared by every user (ADR-0022): the type is created for every one of them.
func (s *Store) CreateContentType(ctx context.Context, userID string, c ContentTypeCreate) (SyncContentType, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return SyncContentType{}, fmt.Errorf("create content type: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	if err := checkTypeNameFree(ctx, tx, 0, c.Name); err != nil { // 0 is no type: all are compared
		return SyncContentType{}, err
	}
	content := typeContent{name: c.Name, description: nullOf(c.Description), status: "active"}
	date := s.now().UTC().Format(TimeLayout)
	key, deletedID, err := freeTypeKey(ctx, tx, c.Key)
	if err != nil {
		return SyncContentType{}, err
	}
	if deletedID != 0 {
		err = reviveType(ctx, tx, deletedID, content, date)
	} else {
		_, err = insertType(ctx, tx, key, content, date)
	}
	if err != nil {
		return SyncContentType{}, err
	}
	created, err := syncContentTypeOf(ctx, tx, userID, key)
	if err != nil {
		return SyncContentType{}, err
	}
	if err := tx.Commit(); err != nil {
		return SyncContentType{}, fmt.Errorf("create content type: %w", err)
	}
	return created, nil
}

// freeTypeKey returns the first key free for a creation among base, base_2, base_3…, base cut so
// that the suffix fits, and the id of the type deleted by hand that holds it, 0 when no row does.
func freeTypeKey(ctx context.Context, tx *sql.Tx, base string) (key string, deletedID int64, err error) {
	for n := 1; ; n++ {
		key = base
		if n > 1 {
			suffix := "_" + strconv.Itoa(n)
			key = naming.CutTypeKey(base, naming.MaxTypeKeyLength-len(suffix)) + suffix
		}
		if key == genericTemplate {
			continue
		}
		var (
			id   int64
			free bool
		)
		err := tx.QueryRowContext(ctx,
			`SELECT id, deleted_at IS NOT NULL AND merged_into_id IS NULL FROM content_types WHERE key = ?`, key).Scan(&id, &free)
		switch {
		case errors.Is(err, sql.ErrNoRows):
			return key, 0, nil
		case err != nil:
			return "", 0, fmt.Errorf("read content type key: %w", err)
		case free:
			return key, id, nil
		}
	}
}

// typeContent is what a new content type holds beside its key, inserted or revived. It has no
// template of its own.
type typeContent struct {
	name        string
	description sql.Null[string]
	reason      sql.Null[string] // of a proposal of the AI
	status      string
}

// insertType inserts a content type without its own template inside tx, with its own change_seq,
// and returns its id. The caller checked that no row holds the key.
func insertType(ctx context.Context, tx *sql.Tx, key string, c typeContent, date string) (int64, error) {
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return 0, err
	}
	var id int64
	if err := tx.QueryRowContext(ctx,
		`INSERT INTO content_types (key, name, description, status, has_template, proposal_reason, updated_at, change_seq)
		 VALUES (?, ?, ?, ?, 0, ?, ?, ?) RETURNING id`, key, c.name, c.description, c.status, c.reason, date, seq).Scan(&id); err != nil {
		return 0, fmt.Errorf("insert content type: %w", err)
	}
	return id, nil
}

// reviveType makes the tombstone id a live type again, with the content c only, no redirection and a
// new change_seq (content-type-create design D3): its key is unique and the sync names a type by its
// key, so its row comes back rather than a second one. A sync started before the deletion or after it
// answers one live row. The caller checked that the tombstone leads to no live type: the redirection
// of a merge still followed is never cut (RG-57).
func reviveType(ctx context.Context, tx *sql.Tx, id int64, c typeContent, date string) error {
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx,
		`UPDATE content_types SET name = ?, description = ?, status = ?, has_template = 0, proposal_reason = ?,
		   merged_into_id = NULL, deleted_at = NULL, updated_at = ?, change_seq = ?
		 WHERE id = ? AND deleted_at IS NOT NULL`,
		c.name, c.description, c.status, c.reason, date, seq, id); err != nil {
		return fmt.Errorf("revive content type %d: %w", id, err)
	}
	return nil
}

// UpdateContentType applies edit to the live content type key in one write transaction, all or
// nothing (E4-08, RG-72, manage-types-and-tags design D4), and returns it as a sync reads it with
// userID's count. A name changes when it differs from the stored name trimmed: the AI's edge
// spaces are no change. Only a real change is checked against the other live types, active or
// proposed, by their normalised names (RG-54): ErrNameTaken. A name change and edit.Accept make a
// proposed type active, its reason kept; no status goes back, and a description accepts nothing. The
// key never changes. An edit that changes nothing writes nothing; otherwise the type gets one new
// change_seq and updated_at. Content types are shared by every user (ADR-0022): the edit holds for
// every one of them. It returns ErrNotFound for an unknown, merged, deleted or purged key.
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
	if edit.Description.Set {
		next.description = nullOf(edit.Description.Value)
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
		`UPDATE content_types SET name = ?, description = ?, status = ?, updated_at = ?, change_seq = ? WHERE id = ? AND deleted_at IS NULL`,
		next.name, next.description, next.status, date, seq, current.id); err != nil {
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
		`SELECT id, name, description, status FROM content_types WHERE key = ? AND deleted_at IS NULL`, key).Scan(
		&row.id, &row.name, &row.description, &row.status)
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

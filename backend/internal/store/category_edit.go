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

// ErrNameTaken is returned for a name another live row has once normalised: a category of the
// user under the same parent (RG-54, RG-74), a content type, active or proposed (RG-72), or a tag
// of the user (RG-74).
var ErrNameTaken = errors.New("name taken")

// ErrCategoryTooDeep is returned for a write that would make a third level of categories (RG-51).
var ErrCategoryTooDeep = errors.New("category too deep")

// ErrCategoryNotEmpty is returned for the deletion of a category that holds a live item or a live
// subcategory (RG-74).
var ErrCategoryNotEmpty = errors.New("category not empty")

// CategoryEdit is the edit of a category by its user (PATCH /api/categories/{category_id},
// manage-categories design D4). A nil pointer, or a Change not Set, leaves the member as it is. The
// forms (trimming, lengths, colour) are applied by the caller (internal/classification).
type CategoryEdit struct {
	// Name is the new name, trimmed.
	Name *string
	// ParentID is a live root of the user, active or proposed; cleared, the category is a root.
	ParentID Change[int64]
	// Description is trimmed; cleared, none.
	Description Change[string]
	// Color is #RRGGBB in upper case; cleared, the category inherits its root's (RG-59).
	Color Change[string]
	// Accept makes a proposed category active (RG-72).
	Accept bool
}

// UpdateCategory applies edit to the live category id of userID in one write transaction, all or
// nothing (E4-07, manage-categories design D4, D5), and returns it as a sync reads it. It returns
// ErrNotFound for an unknown, deleted, merged or another user's category; then, for a parent that
// changes, ErrUnknownCategory when it is no live category of the user and ErrCategoryTooDeep when
// it would make a third level (RG-51); then ErrNameTaken when the normalised name is taken under
// the final parent (RG-54, RG-74), whatever is taken under the old one. A name that differs from
// the stored one trimmed, and edit.Accept, make a proposed category active, its reason kept;
// nothing else does, and no status goes back (RG-72). An edit that changes nothing writes nothing;
// otherwise the category gets one new change_seq and updated_at. When the displayed colour of a
// root changes, its live subcategories without a colour of their own are written after it, with
// nothing but a change_seq and updated_at of their own (RG-59).
func (s *Store) UpdateCategory(ctx context.Context, userID string, id int64, edit CategoryEdit) (SyncCategory, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return SyncCategory{}, fmt.Errorf("update category %d: %w", id, err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	current, err := categoryByID(ctx, tx, userID, id)
	if err != nil {
		return SyncCategory{}, err
	}
	next := planCategory(current, edit)
	if err := checkCategoryPlan(ctx, tx, userID, current, next); err != nil {
		return SyncCategory{}, err
	}
	if next == current {
		return syncCategory(ctx, tx, userID, id) // nothing to commit
	}

	date := s.now().UTC().Format(TimeLayout)
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return SyncCategory{}, err
	}
	_, err = tx.ExecContext(ctx,
		`UPDATE categories SET name = ?, name_key = ?, parent_id = ?, description = ?, color = ?, status = ?, updated_at = ?,
		   change_seq = ?
		 WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
		next.name, next.nameKey, next.parentID, next.description, next.color, next.status, date, seq, userID, id)
	if err := asNameTaken(err); err != nil {
		return SyncCategory{}, fmt.Errorf("update category %d: %w", id, err)
	}
	if !current.parentID.Valid && !next.parentID.Valid && current.displayColor() != next.displayColor() {
		if err := touchInheriting(ctx, tx, userID, id, date); err != nil {
			return SyncCategory{}, fmt.Errorf("update category %d: %w", id, err)
		}
	}
	updated, err := syncCategory(ctx, tx, userID, id)
	if err != nil {
		return SyncCategory{}, err
	}
	if err := tx.Commit(); err != nil {
		return SyncCategory{}, fmt.Errorf("update category %d: %w", id, err)
	}
	return updated, nil
}

// categoryRow holds the columns of a live category an edit may write, comparable by ==.
type categoryRow struct {
	id          int64
	name        string
	nameKey     string
	parentID    sql.Null[int64]
	description sql.Null[string]
	color       sql.Null[string]
	status      string
}

// displayColor is the colour a root displays (RG-59).
func (c categoryRow) displayColor() string {
	return SyncCategory{Color: ptr(c.color)}.DisplayColor()
}

// syncCategory reads the live category id of userID as a sync reads it, in tx.
func syncCategory(ctx context.Context, tx *sql.Tx, userID string, id int64) (SyncCategory, error) {
	categories, err := syncCategories(ctx, tx, userID, []any{strconv.FormatInt(id, 10)})
	if err != nil {
		return SyncCategory{}, err
	}
	return categories[0], nil // inOrder answers a row per id
}

// categoryByID reads the live category id of userID, or ErrNotFound.
func categoryByID(ctx context.Context, tx *sql.Tx, userID string, id int64) (categoryRow, error) {
	row := categoryRow{id: id}
	err := tx.QueryRowContext(ctx,
		`SELECT name, COALESCE(name_key, ''), parent_id, description, color, status FROM categories
		 WHERE user_id = ? AND id = ? AND deleted_at IS NULL`, userID, id).Scan(
		&row.name, &row.nameKey, &row.parentID, &row.description, &row.color, &row.status)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return categoryRow{}, ErrNotFound
	case err != nil:
		return categoryRow{}, fmt.Errorf("read category %d: %w", id, err)
	}
	return row, nil
}

// planCategory is the final value of every column of current after edit. A name or a description
// equal to the stored one once trimmed is kept as it is stored: the AI's edge spaces, which a form
// sends back trimmed, are no change (RG-72, manage-categories design D4).
func planCategory(current categoryRow, edit CategoryEdit) categoryRow {
	next := current
	if edit.Name != nil && *edit.Name != strings.TrimSpace(current.name) {
		next.name, next.nameKey, next.status = *edit.Name, naming.CategoryKey(*edit.Name), "active"
	}
	if edit.ParentID.Set {
		next.parentID = nullOf(edit.ParentID.Value)
	}
	if edit.Description.Set && !equalPtr(edit.Description.Value, trimmedOrNil(current.description)) {
		next.description = nullOf(edit.Description.Value)
	}
	if edit.Color.Set {
		next.color = nullOf(edit.Color.Value)
	}
	if edit.Accept {
		next.status = "active"
	}
	return next
}

// checkCategoryPlan refuses, in the order of design D5, a parent and a name that change: an
// unchanged one is not checked.
func checkCategoryPlan(ctx context.Context, tx *sql.Tx, userID string, current, next categoryRow) error {
	if next.parentID != current.parentID && next.parentID.Valid {
		if err := checkParent(ctx, tx, userID, next.parentID.V); err != nil {
			return err
		}
		if next.parentID.V == next.id {
			return ErrCategoryTooDeep
		}
		hasChildren, err := hasSubcategories(ctx, tx, userID, next.id)
		if err != nil {
			return err
		}
		if hasChildren {
			return ErrCategoryTooDeep
		}
	}
	if next.parentID != current.parentID || next.nameKey != current.nameKey {
		return checkNameFree(ctx, tx, userID, next.parentID, next.nameKey, next.id)
	}
	return nil
}

// checkParent fails with ErrUnknownCategory unless parentID is a live category of userID, active
// or proposed (RG-90), and with ErrCategoryTooDeep when it is a subcategory (RG-51).
func checkParent(ctx context.Context, tx *sql.Tx, userID string, parentID int64) error {
	parent, err := categoryByID(ctx, tx, userID, parentID)
	switch {
	case errors.Is(err, ErrNotFound):
		return ErrUnknownCategory
	case err != nil:
		return err
	case parent.parentID.Valid:
		return ErrCategoryTooDeep
	}
	return nil
}

// hasSubcategories tells whether the category id of userID has a live subcategory, active or
// proposed.
func hasSubcategories(ctx context.Context, tx *sql.Tx, userID string, id int64) (bool, error) {
	var has bool
	if err := tx.QueryRowContext(ctx,
		`SELECT EXISTS (SELECT 1 FROM categories WHERE user_id = ? AND parent_id = ? AND deleted_at IS NULL)`,
		userID, id).Scan(&has); err != nil {
		return false, fmt.Errorf("read subcategories of %d: %w", id, err)
	}
	return has, nil
}

// checkNameFree fails with ErrNameTaken when another live category of userID than id has the
// normalised name key under parentID, NULL for the roots (RG-54, RG-74).
func checkNameFree(ctx context.Context, tx *sql.Tx, userID string, parentID sql.Null[int64], key string, id int64) error {
	var taken bool
	if err := tx.QueryRowContext(ctx,
		`SELECT EXISTS (SELECT 1 FROM categories
		   WHERE user_id = ? AND COALESCE(parent_id, 0) = ? AND name_key = ? AND deleted_at IS NULL AND id <> ?)`,
		userID, parentID.V, key, id).Scan(&taken); err != nil {
		return fmt.Errorf("read category name: %w", err)
	}
	if taken {
		return ErrNameTaken
	}
	return nil
}

// asNameTaken turns a refusal of the unique index categories_user_parent_name, the safety net of
// checkNameFree, into ErrNameTaken.
func asNameTaken(err error) error {
	var violation *uniqueViolation
	if errors.As(asUniqueViolation("categories", err), &violation) {
		return ErrNameTaken
	}
	return err
}

// touchInheriting gives a new change_seq and updated_at, nothing else, to each live subcategory
// of the root rootID of userID without a colour of its own, by id: its displayed colour changed
// with its root's (RG-59), so the next sync must answer it.
func touchInheriting(ctx context.Context, tx *sql.Tx, userID string, rootID int64, date string) error {
	ids, err := categoryIDs(ctx, tx,
		`SELECT id FROM categories
		 WHERE user_id = ? AND parent_id = ? AND color IS NULL AND deleted_at IS NULL ORDER BY id`, userID, rootID)
	if err != nil {
		return fmt.Errorf("read inheriting subcategories: %w", err)
	}
	for _, id := range ids {
		seq, err := nextChangeSeq(ctx, tx)
		if err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx,
			`UPDATE categories SET updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
			date, seq, userID, id); err != nil {
			return fmt.Errorf("write inheriting subcategory %d: %w", id, err)
		}
	}
	return nil
}

// categoryIDs reads the category ids of query, in its order.
func categoryIDs(ctx context.Context, tx *sql.Tx, query string, args ...any) ([]int64, error) {
	rows, err := tx.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	var ids []int64
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

// DeleteCategory deletes the category id of userID for good, in one write transaction (E4-07,
// RG-74, manage-categories design D6, D7): the row stays as a tombstone without content until the
// purge (writeCategoryTombstone). It tells whether it deleted it, and returns ErrCategoryNotEmpty, writing nothing, while the
// category holds a live item of the user, private ones included, or a live subcategory, proposed
// ones included. A category already deleted or merged, and not purged yet, is false without error
// and writes nothing; an unknown, purged or another user's one is ErrNotFound (RG-90).
func (s *Store) DeleteCategory(ctx context.Context, userID string, id int64) (bool, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return false, fmt.Errorf("delete category %d: %w", id, err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	var deleted bool
	err = tx.QueryRowContext(ctx,
		`SELECT deleted_at IS NOT NULL FROM categories WHERE user_id = ? AND id = ?`, userID, id).Scan(&deleted)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return false, ErrNotFound
	case err != nil:
		return false, fmt.Errorf("delete category %d: %w", id, err)
	case deleted:
		return false, nil // already a tombstone: nothing to commit
	}
	var hasItems bool
	if err := tx.QueryRowContext(ctx,
		`SELECT EXISTS (SELECT 1 FROM items WHERE user_id = ? AND category_id = ? AND deleted_at IS NULL)`,
		userID, id).Scan(&hasItems); err != nil {
		return false, fmt.Errorf("delete category %d: %w", id, err)
	}
	hasChildren, err := hasSubcategories(ctx, tx, userID, id)
	if err != nil {
		return false, err
	}
	if hasItems || hasChildren {
		return false, ErrCategoryNotEmpty
	}
	if err := writeCategoryTombstone(ctx, tx, userID, id, nil, s.now().UTC().Format(TimeLayout)); err != nil {
		return false, err
	}
	if err := tx.Commit(); err != nil {
		return false, fmt.Errorf("delete category %d: %w", id, err)
	}
	return true, nil
}

// writeCategoryTombstone makes the live category id of userID a tombstone without content, with a
// new change_seq (RG-79, manage-categories design D7). A merged category keeps mergedInto, a
// category the caller read live for the same user in tx (design D2); nil for one deleted by hand.
// name_key is empty and not null, or fillCategoryKeys would fill it at each start; parent_id and
// status stay.
func writeCategoryTombstone(ctx context.Context, tx *sql.Tx, userID string, id int64, mergedInto *int64, date string) error {
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx,
		`UPDATE categories SET name = '', name_key = '', description = NULL, proposal_reason = NULL, color = NULL,
		   merged_into_id = ?, deleted_at = ?, updated_at = ?, change_seq = ?
		 WHERE user_id = ? AND id = ? AND deleted_at IS NULL`, mergedInto, date, date, seq, userID, id); err != nil {
		return fmt.Errorf("delete category %d: %w", id, err)
	}
	return nil
}

// nullOf is value as a nullable column.
func nullOf[T any](value *T) sql.Null[T] {
	if value == nil {
		return sql.Null[T]{}
	}
	return sql.Null[T]{V: *value, Valid: true}
}

// trimmedOrNil is value trimmed, nil when NULL or blank.
func trimmedOrNil(value sql.Null[string]) *string {
	trimmed := strings.TrimSpace(value.V)
	if !value.Valid || trimmed == "" {
		return nil
	}
	return &trimmed
}

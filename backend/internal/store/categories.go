package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/ghislain95/hippo/backend/internal/naming"
)

// Category is a category of a user (RG-50, RG-51): a root when ParentID is nil.
type Category struct {
	ID          int64
	Name        string
	Description *string // given to the AI (RG-52); nil for the starting sub-categories
	ParentID    *int64
	Status      string // active or proposed
	ChangeSeq   int64
}

// Categories returns the categories of userID that are not deleted, by id (creation order),
// active and proposed alike (RG-52). The référentiel orders them as a tree.
func (s *Store) Categories(ctx context.Context, userID string) ([]Category, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, name, description, parent_id, status, change_seq FROM categories
		 WHERE user_id = ? AND deleted_at IS NULL ORDER BY id`, userID)
	if err != nil {
		return nil, fmt.Errorf("list categories: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	categories := []Category{}
	for rows.Next() {
		var (
			c           Category
			description sql.Null[string]
			parentID    sql.Null[int64]
		)
		if err := rows.Scan(&c.ID, &c.Name, &description, &parentID, &c.Status, &c.ChangeSeq); err != nil {
			return nil, fmt.Errorf("list categories: %w", err)
		}
		c.Description, c.ParentID = ptr(description), ptr(parentID)
		categories = append(categories, c)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list categories: %w", err)
	}
	return categories, nil
}

// NewCategory is a category created by its user, its members in their form
// (internal/classification).
type NewCategory struct {
	Name        string
	ParentID    *int64 // nil for a root
	Description *string
	Color       *string // nil inherits the nearest one above (RG-59)
	Icon        *string // a key of the contract's list; nil inherits the nearest one above (RG-130)
}

// ListCategories returns the live categories of userID, active and proposed, by id (creation
// order), in one read-only transaction, each as a sync reads it: the colour and icon it inherits, and the
// user's live items in it and in every category below it (E4-07, RG-51, RG-59).
func (s *Store) ListCategories(ctx context.Context, userID string) ([]SyncCategory, error) {
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return nil, fmt.Errorf("list categories: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit
	ids, err := syncIDs(ctx, tx, `SELECT CAST(id AS TEXT) FROM categories WHERE user_id = ? AND deleted_at IS NULL ORDER BY id`, userID)
	if err != nil {
		return nil, fmt.Errorf("list categories: %w", err)
	}
	return syncCategories(ctx, tx, userID, ids)
}

// CreateCategory creates an active category of userID in one write transaction, with its own
// change_seq, and returns it as a sync reads it (E4-07, RG-72, manage-categories design D5). It
// writes nothing and returns ErrUnknownCategory for a parent that is no live category of the user,
// ErrNameTaken when the normalised name is taken under it (RG-54, RG-74). The parent may be at any
// level (RG-51), and its status does not change.
func (s *Store) CreateCategory(ctx context.Context, userID string, c NewCategory) (SyncCategory, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return SyncCategory{}, fmt.Errorf("create category: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	if c.ParentID != nil {
		if err := checkParent(ctx, tx, userID, *c.ParentID); err != nil {
			return SyncCategory{}, err
		}
	}
	key := naming.CategoryKey(c.Name)
	if err := checkNameFree(ctx, tx, userID, nullOf(c.ParentID), key, 0); err != nil { // no row has the id 0
		return SyncCategory{}, err
	}
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return SyncCategory{}, err
	}
	date := s.now().UTC().Format(TimeLayout)
	var id int64
	err = tx.QueryRowContext(ctx,
		`INSERT INTO categories (user_id, name, name_key, description, parent_id, status, color, icon, created_at, updated_at, change_seq)
		 VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?) RETURNING id`,
		userID, c.Name, key, c.Description, c.ParentID, c.Color, c.Icon, date, date, seq).Scan(&id)
	if err := asNameTaken(err); err != nil {
		return SyncCategory{}, fmt.Errorf("create category: %w", err)
	}
	created, err := syncCategory(ctx, tx, userID, id)
	if err != nil {
		return SyncCategory{}, err
	}
	if err := tx.Commit(); err != nil {
		return SyncCategory{}, fmt.Errorf("create category: %w", err)
	}
	return created, nil
}

// fillCategoryKeys writes the normalised name of every category that has none (design D9):
// migration 00007 adds the column, and a migration is SQL only, whose lower() folds ASCII
// only. One transaction, user by user, each statement filtered by user_id (RG-90), deleted
// categories included, without change_seq: name_key is not synced. It returns the number of
// rows filled. Two non-deleted categories of a user with the same key under the same parent
// stop the start-up with an error naming both ids, never their names.
func fillCategoryKeys(ctx context.Context, db *sql.DB) (int, error) {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return 0, fmt.Errorf("fill category keys: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	users, err := queryIDs(ctx, tx, `SELECT id FROM users ORDER BY id`)
	if err != nil {
		return 0, fmt.Errorf("fill category keys: list users: %w", err)
	}
	filled := 0
	for _, userID := range users {
		n, err := fillUserCategoryKeys(ctx, tx, userID)
		if err != nil {
			return 0, err
		}
		filled += n
	}
	if err := tx.Commit(); err != nil {
		return 0, fmt.Errorf("fill category keys: %w", err)
	}
	return filled, nil
}

// fillUserCategoryKeys fills the normalised names of the categories of userID inside tx.
func fillUserCategoryKeys(ctx context.Context, tx *sql.Tx, userID string) (int, error) {
	missing, err := categoriesWithoutKey(ctx, tx, userID)
	if err != nil {
		return 0, fmt.Errorf("fill category keys: %w", err)
	}
	for _, r := range missing {
		key := naming.CategoryKey(r.name)
		_, err := tx.ExecContext(ctx, `UPDATE categories SET name_key = ? WHERE user_id = ? AND id = ?`, key, r.userID, r.id)
		var violation *uniqueViolation
		if errors.As(asUniqueViolation("categories", err), &violation) {
			var other int64
			if lookupErr := tx.QueryRowContext(ctx,
				`SELECT id FROM categories
				 WHERE user_id = ? AND COALESCE(parent_id, 0) = ? AND name_key = ? AND deleted_at IS NULL AND id <> ?`,
				r.userID, r.parentID, key, r.id).Scan(&other); lookupErr != nil {
				return 0, fmt.Errorf("fill category keys: category %d collides: %w", r.id, lookupErr)
			}
			return 0, fmt.Errorf("fill category keys: categories %d and %d have the same normalised name under the same parent", other, r.id)
		}
		if err != nil {
			return 0, fmt.Errorf("fill category keys: category %d: %w", r.id, err)
		}
	}
	return len(missing), nil
}

// categoryWithoutKey is a category whose normalised name is not filled yet.
type categoryWithoutKey struct {
	id       int64
	userID   string
	parentID int64 // 0 for a root, as in the index categories_user_parent_name
	name     string
}

// categoriesWithoutKey reads the categories of userID without name_key inside tx.
func categoriesWithoutKey(ctx context.Context, tx *sql.Tx, userID string) ([]categoryWithoutKey, error) {
	rows, err := tx.QueryContext(ctx,
		`SELECT id, user_id, COALESCE(parent_id, 0), name FROM categories WHERE user_id = ? AND name_key IS NULL ORDER BY id`,
		userID)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	var missing []categoryWithoutKey
	for rows.Next() {
		var c categoryWithoutKey
		if err := rows.Scan(&c.id, &c.userID, &c.parentID, &c.name); err != nil {
			return nil, err
		}
		missing = append(missing, c)
	}
	return missing, rows.Err()
}

// resolveProposedCategory files a proposed category of userID inside tx and returns its id
// (design D6 step 3). Its parent is corrected first (RG-55, correctedParent). Then a non-deleted
// category of the user under the same parent with the same normalised name is reused unchanged
// (RG-54, RG-56); otherwise one is inserted proposed, without a colour nor an icon of its own (RG-59,
// RG-130), with its own change_seq. A proposal is thus on the third level at most, whatever the depth
// of the tree (RG-55).
func resolveProposedCategory(ctx context.Context, tx *sql.Tx, userID string, p ProposedCategory, date string) (int64, error) {
	parentID, err := correctedParent(ctx, tx, userID, p.ParentID)
	if err != nil {
		return 0, err
	}
	key := naming.CategoryKey(p.Name)
	var id int64
	err = tx.QueryRowContext(ctx,
		`SELECT id FROM categories
		 WHERE user_id = ? AND COALESCE(parent_id, 0) = ? AND name_key = ? AND deleted_at IS NULL`,
		userID, parentID.V, key).Scan(&id)
	if err == nil {
		return id, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return 0, fmt.Errorf("match proposed category: %w", err)
	}
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return 0, err
	}
	if err := tx.QueryRowContext(ctx,
		`INSERT INTO categories (user_id, name, name_key, description, parent_id, status, proposal_reason, created_at,
		   updated_at, change_seq)
		 VALUES (?, ?, ?, ?, ?, 'proposed', ?, ?, ?, ?) RETURNING id`,
		userID, p.Name, key, p.Description, parentID, p.Reason, date, date, seq).Scan(&id); err != nil {
		return 0, fmt.Errorf("insert proposed category: %w", err)
	}
	return id, nil
}

// maxProposalParentLevel is the deepest level of the parent of a proposed category, so that the AI
// proposes down to the third one (RG-55). A root is at level 1.
const maxProposalParentLevel = 2

// correctedParent returns the parent a proposed category of userID goes under (RG-55): NULL
// for a root. A merged parent is first replaced by the live category its merges end at (RG-74,
// manage-categories design D8), then, when this one is too deep, by the category of the
// last level allowed that it is under (proposal-depth design D1). Only a live category of the user
// counts: an unknown parent, one deleted by hand, one whose chain of parents reaches no live root,
// or another user's gives a root.
func correctedParent(ctx context.Context, tx *sql.Tx, userID string, proposed *int64) (sql.Null[int64], error) {
	root := sql.Null[int64]{}
	if proposed == nil {
		return root, nil
	}
	parentID, found, err := finalTarget(ctx, tx, userID, *proposed)
	if err != nil {
		return root, err
	}
	if !found {
		return root, nil
	}
	tree, err := readCategoryTree(ctx, tx, userID)
	if err != nil {
		return root, fmt.Errorf("read proposed parent: %w", err)
	}
	above, found := tree.upToLevel(parentID, maxProposalParentLevel)
	return sql.Null[int64]{V: above, Valid: found}, nil
}

// finalTarget returns the live category of userID that id is, or ends at following
// merged_into_id (RG-74, manage-categories design D8); false when there is none: an unknown id, a
// category deleted by hand, or one whose last target was. Every hop is filtered by user_id
// (RG-90): the column references the id alone. At most one row of a chain is live, the last:
// only a deleted row has a redirection. UNION ends even a forged cycle.
func finalTarget(ctx context.Context, q querier, userID string, id int64) (int64, bool, error) {
	var target int64
	err := q.QueryRowContext(ctx,
		`WITH RECURSIVE hops (id, next_id, live) AS (
		   SELECT id, merged_into_id, deleted_at IS NULL FROM categories WHERE user_id = ? AND id = ?
		   UNION
		   SELECT c.id, c.merged_into_id, c.deleted_at IS NULL FROM categories c JOIN hops h ON c.id = h.next_id WHERE c.user_id = ?
		 )
		 SELECT id FROM hops WHERE live`, userID, id, userID).Scan(&target)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return 0, false, nil
	case err != nil:
		return 0, false, fmt.Errorf("follow merged category: %w", err)
	}
	return target, true, nil
}

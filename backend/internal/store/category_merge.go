package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"slices"
	"strings"
)

// ErrInvalidMergeTarget is returned for a merge of a category into itself or into one of its own
// subcategories (RG-74).
var ErrInvalidMergeTarget = errors.New("invalid merge target")

// CategoryMerge is what MergeCategory did: the target as a sync reads it, and what the merge moved.
type CategoryMerge struct {
	Target SyncCategory
	// AlreadyMerged tells a merge sent again once done: nothing was written.
	AlreadyMerged bool
	// MovedItems counts the items of the category and of its reunited subcategories,
	// MovedSubcategories the subcategories moved under the target, MergedSubcategories those
	// reunited with a subcategory of the target.
	MovedItems, MovedSubcategories, MergedSubcategories int
}

// MergeCategory merges the category id of userID into the category targetID, in one write
// transaction, all or nothing (E4-07, RG-72, RG-74, manage-categories design D6). Every live item,
// private ones included, and every live subcategory of the category move to the target, except a
// subcategory whose normalised name a live subcategory of the target has: it is merged into that
// one. The category and these are then tombstones without content, which keep where they went. A
// proposed target becomes active when the category is active, and so does a subcategory merged
// into when the one that joins it is; nothing else of the target or of an item changes: name,
// description, colour; status, pin, corrections, analysis date.
//
// The rows are written, each with its own change_seq, in an order that leaves no partial copy
// with a row whose category it lacks, as long as nothing writes these rows again before the sync:
// the rows made active, the subcategories moved, the items, then the tombstones, a subcategory's
// before its root's.
//
// It returns, in this order, ErrNotFound for an unknown, deleted or another user's category,
// ErrInvalidMergeTarget for a merge into itself, ErrUnknownCategory for a target that is no live
// category of the user, ErrInvalidMergeTarget for one of its own subcategories, and
// ErrCategoryTooDeep for a subcategory as target while the category has live subcategories
// (RG-51); nothing is written then. A category already merged, and not purged yet, whose merges
// end at targetID answers it with AlreadyMerged, nothing written.
func (s *Store) MergeCategory(ctx context.Context, userID string, id, targetID int64) (CategoryMerge, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return CategoryMerge{}, fmt.Errorf("merge category %d: %w", id, err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	source, err := categoryByID(ctx, tx, userID, id)
	if errors.Is(err, ErrNotFound) {
		return mergedAlready(ctx, tx, userID, id, targetID)
	}
	if err != nil {
		return CategoryMerge{}, err
	}
	m, err := planMerge(ctx, tx, userID, source, targetID)
	if err != nil {
		return CategoryMerge{}, err
	}
	merged := CategoryMerge{MovedSubcategories: len(m.moved), MergedSubcategories: len(m.pairs) - 1}
	date := s.now().UTC().Format(TimeLayout)
	if merged.MovedItems, err = m.write(ctx, tx, userID, date); err != nil {
		return CategoryMerge{}, fmt.Errorf("merge category %d into %d: %w", id, targetID, err)
	}
	if merged.Target, err = syncCategory(ctx, tx, userID, targetID); err != nil {
		return CategoryMerge{}, err
	}
	if err := tx.Commit(); err != nil {
		return CategoryMerge{}, fmt.Errorf("merge category %d into %d: %w", id, targetID, err)
	}
	return merged, nil
}

// mergedAlready answers a merge of the category id of userID, which is not live, when its merges
// end at the live category targetID: the same merge, sent again because its answer was lost. It
// returns ErrNotFound otherwise.
func mergedAlready(ctx context.Context, tx *sql.Tx, userID string, id, targetID int64) (CategoryMerge, error) {
	target, found, err := finalTarget(ctx, tx, userID, id)
	if err != nil {
		return CategoryMerge{}, err
	}
	if !found || target != targetID {
		return CategoryMerge{}, ErrNotFound
	}
	answer, err := syncCategory(ctx, tx, userID, targetID)
	if err != nil {
		return CategoryMerge{}, err
	}
	return CategoryMerge{Target: answer, AlreadyMerged: true}, nil
}

// mergePair is a category merged into another, both live.
type mergePair struct{ from, into categoryRow }

// mergePlan is what a merge writes. pairs starts with the category and its target, then holds each
// subcategory of the category with the one of the target it joins; moved are the subcategories
// that move under the target. Both follow the ids of the subcategories.
type mergePlan struct {
	pairs []mergePair
	moved []categoryRow
}

// planMerge checks the target of a merge of source, in the order of design D5, and reads what to
// write; it writes nothing.
func planMerge(ctx context.Context, tx *sql.Tx, userID string, source categoryRow, targetID int64) (mergePlan, error) {
	if targetID == source.id {
		return mergePlan{}, ErrInvalidMergeTarget
	}
	target, err := categoryByID(ctx, tx, userID, targetID)
	switch {
	case errors.Is(err, ErrNotFound):
		return mergePlan{}, ErrUnknownCategory
	case err != nil:
		return mergePlan{}, err
	case target.parentID.Valid && target.parentID.V == source.id:
		return mergePlan{}, ErrInvalidMergeTarget
	}
	children, err := subcategories(ctx, tx, userID, source.id)
	if err != nil {
		return mergePlan{}, err
	}
	// A category with subcategories is a root: the only third level is theirs.
	if target.parentID.Valid && len(children) > 0 {
		return mergePlan{}, ErrCategoryTooDeep
	}
	targetChildren, err := subcategories(ctx, tx, userID, target.id)
	if err != nil {
		return mergePlan{}, err
	}
	byKey := make(map[string]categoryRow, len(targetChildren))
	for _, c := range targetChildren {
		byKey[c.nameKey] = c
	}
	plan := mergePlan{pairs: []mergePair{{from: source, into: target}}}
	for _, child := range children {
		if twin, ok := byKey[child.nameKey]; ok {
			plan.pairs = append(plan.pairs, mergePair{from: child, into: twin})
		} else {
			plan.moved = append(plan.moved, child)
		}
	}
	return plan, nil
}

// subcategories reads the live subcategories of the category id of userID, by id.
func subcategories(ctx context.Context, tx *sql.Tx, userID string, id int64) ([]categoryRow, error) {
	ids, err := categoryIDs(ctx, tx,
		`SELECT id FROM categories WHERE user_id = ? AND parent_id = ? AND deleted_at IS NULL ORDER BY id`, userID, id)
	if err != nil {
		return nil, fmt.Errorf("read subcategories of %d: %w", id, err)
	}
	rows := make([]categoryRow, 0, len(ids))
	for _, child := range ids {
		row, err := categoryByID(ctx, tx, userID, child)
		if err != nil {
			return nil, err
		}
		rows = append(rows, row)
	}
	return rows, nil
}

// write writes the plan in tx, in the order MergeCategory describes, and returns the number of
// items moved.
func (m mergePlan) write(ctx context.Context, tx *sql.Tx, userID, date string) (int, error) {
	for _, pair := range m.pairs {
		if pair.into.status != "proposed" || pair.from.status != "active" {
			continue
		}
		if err := writeCategoryColumn(ctx, tx, activateCategory, userID, pair.into.id, "active", date); err != nil {
			return 0, err
		}
	}
	target := m.pairs[0].into.id
	for _, child := range m.moved {
		if err := writeCategoryColumn(ctx, tx, moveCategory, userID, child.id, target, date); err != nil {
			return 0, err
		}
	}
	moved, err := m.moveItems(ctx, tx, userID, date)
	if err != nil {
		return 0, err
	}
	// The category's own tombstone last: a copy that received it before the rows of its
	// subcategories would show them at the root.
	for _, pair := range m.pairs[1:] {
		if err := writeCategoryTombstone(ctx, tx, userID, pair.from.id, &pair.into.id, date); err != nil {
			return 0, err
		}
	}
	source := m.pairs[0]
	if err := writeCategoryTombstone(ctx, tx, userID, source.from.id, &source.into.id, date); err != nil {
		return 0, err
	}
	return moved, nil
}

// The writes of a merge on a category that stays, each of one column and the dates of the sync.
const (
	activateCategory = `UPDATE categories SET status = ?, updated_at = ?, change_seq = ?
		WHERE user_id = ? AND id = ? AND deleted_at IS NULL`
	moveCategory = `UPDATE categories SET parent_id = ?, updated_at = ?, change_seq = ?
		WHERE user_id = ? AND id = ? AND deleted_at IS NULL`
)

// writeCategoryColumn runs statement, one of the two above, on the live category id of userID with
// value and a new change_seq.
func writeCategoryColumn(ctx context.Context, tx *sql.Tx, statement, userID string, id int64, value any, date string) error {
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, statement, value, date, seq, userID, id); err != nil {
		return fmt.Errorf("write category %d: %w", id, err)
	}
	return nil
}

// itemMove is an item and the category it goes to.
type itemMove struct {
	itemID     string
	categoryID int64
}

// moveItems moves every live item of the merged categories to the category each joins, in the
// order of the items' ids: the category, updated_at and change_seq only. No trigger of the search
// index fires. It returns their number.
func (m mergePlan) moveItems(ctx context.Context, tx *sql.Tx, userID, date string) (int, error) {
	moves, err := m.itemMoves(ctx, tx, userID)
	if err != nil {
		return 0, fmt.Errorf("read items to move: %w", err)
	}
	if len(moves) == 0 {
		return 0, nil
	}
	update, err := tx.PrepareContext(ctx,
		`UPDATE items SET category_id = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ? AND deleted_at IS NULL`)
	if err != nil {
		return 0, fmt.Errorf("move items: %w", err)
	}
	defer func() { _ = update.Close() }() // the transaction closes it anyway
	for _, move := range moves {
		seq, err := nextChangeSeq(ctx, tx)
		if err != nil {
			return 0, err
		}
		if _, err := update.ExecContext(ctx, move.categoryID, date, seq, userID, move.itemID); err != nil {
			return 0, fmt.Errorf("move item %s: %w", move.itemID, err)
		}
	}
	return len(moves), nil
}

// mergedItemsSelect reads the live items of a user in some categories, followed by the placeholders
// of their ids.
const mergedItemsSelect = `SELECT id, category_id FROM items WHERE user_id = ? AND deleted_at IS NULL AND category_id IN `

// itemMoves reads the live items of userID in the merged categories, by id.
func (m mergePlan) itemMoves(ctx context.Context, tx *sql.Tx, userID string) ([]itemMove, error) {
	into := make(map[int64]int64, len(m.pairs))
	args := []any{userID}
	for _, pair := range m.pairs {
		into[pair.from.id] = pair.into.id
		args = append(args, pair.from.id)
	}
	rows, err := tx.QueryContext(ctx, mergedItemsSelect+placeholders(len(m.pairs)), args...)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	var moves []itemMove
	for rows.Next() {
		var (
			move itemMove
			from int64
		)
		if err := rows.Scan(&move.itemID, &from); err != nil {
			return nil, err
		}
		move.categoryID = into[from]
		moves = append(moves, move)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	slices.SortFunc(moves, func(a, b itemMove) int { return strings.Compare(a.itemID, b.itemID) })
	return moves, nil
}

package store

import (
	"cmp"
	"context"
	"database/sql"
	"errors"
	"fmt"
	"maps"
	"slices"
)

// ErrInvalidMergeTarget is returned for a merge of a category into itself or into a category below
// it, at any level (RG-51, RG-74).
var ErrInvalidMergeTarget = errors.New("invalid merge target")

// CategoryMerge is what MergeCategory did: the target as a sync reads it, and what the merge moved.
type CategoryMerge struct {
	Target SyncCategory
	// AlreadyMerged tells a merge sent again once done: nothing was written.
	AlreadyMerged bool
	// MovedItems counts the items of the category and of its reunited subcategories, their main one
	// or another, MovedSubcategories the subcategories given another parent, MergedSubcategories
	// those reunited with one of the same name, both at every level.
	MovedItems, MovedSubcategories, MergedSubcategories int
}

// MergeCategory merges the category id of userID into the category targetID, in one write
// transaction, all or nothing (E4-07, RG-72, RG-74, category-levels design D5). Every live item,
// private ones included, and every live category directly under the category, with all it holds,
// move to the target, except one whose normalised name a live category directly under the target
// has: it is merged into that one, and the categories under these two are reunited in the same
// way, level after level (planMerge). The target takes the place of the category among the other
// categories of an item too, which is then in the target once, as its main category when either was
// (secondary-categories design D4). The category and those merged are then tombstones without
// content, which keep where they went. A proposed target becomes active when the category is
// active, and so does a subcategory merged into when the one that joins it is; nothing else of the
// target or of an item changes: name, description, colour, icon, position; status, pin, corrections, analysis
// date. A category that moves loses its position (RG-132).
//
// The rows are written, each with its own change_seq, in an order that leaves no partial copy
// with a row whose category it lacks, as long as nothing writes these rows again before the sync:
// the rows made active, the subcategories moved, those below whose displayed colour or icon
// changed, the items, then the tombstones, the deepest first, the category's own last.
//
// It returns, in this order, ErrNotFound for an unknown, deleted or another user's category,
// ErrInvalidMergeTarget for a merge into itself, ErrUnknownCategory for a target that is no live
// category of the user, and ErrInvalidMergeTarget for a category below it, at any level (RG-51);
// nothing is written then. A category already merged, and not purged yet, whose merges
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
	tree, err := readCategoryTree(ctx, tx, userID)
	if err != nil {
		return CategoryMerge{}, fmt.Errorf("merge category %d: %w", id, err)
	}
	m, err := planMerge(ctx, tx, userID, tree, source, targetID)
	if err != nil {
		return CategoryMerge{}, err
	}
	merged := CategoryMerge{MovedSubcategories: len(m.moved), MergedSubcategories: len(m.pairs) - 1}
	date := s.now().UTC().Format(TimeLayout)
	if merged.MovedItems, err = m.write(ctx, tx, userID, tree, date); err != nil {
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

// mergePair is a category merged into another, both live, and how many levels below the merged
// category of the request it is.
type mergePair struct {
	from, into categoryRow
	depth      int
}

// categoryMove is a category that moves under another parent, with all it holds.
type categoryMove struct{ id, parentID int64 }

// mergePlan is what a merge writes. pairs starts with the category and its target, then holds each
// category reunited with the one it joins, level after level; moved are the categories that move
// under the target of a pair. Both follow the order of the pairs, then the ids.
type mergePlan struct {
	pairs []mergePair
	moved []categoryMove
}

// planMerge checks the target of a merge of source, in the order of the contract, and plans what to
// write from tree, the live categories of userID read in tx; it writes nothing.
func planMerge(ctx context.Context, tx *sql.Tx, userID string, tree categoryTree, source categoryRow, targetID int64) (mergePlan, error) {
	if targetID == source.id {
		return mergePlan{}, ErrInvalidMergeTarget
	}
	target, err := categoryByID(ctx, tx, userID, targetID)
	switch {
	case errors.Is(err, ErrNotFound):
		return mergePlan{}, ErrUnknownCategory
	case err != nil:
		return mergePlan{}, err
	case tree.isBelow(targetID, source.id):
		return mergePlan{}, ErrInvalidMergeTarget
	}
	return reunite(tree, source, target), nil
}

// reunite walks the branches of source and target together (RG-74, category-levels design D5).
// Each category directly under the first of a pair joins the one of the same normalised name
// directly under the second, which makes a new pair, or moves under the second with all it holds.
//
// source never counts as a twin: merged into a category above it, it is itself among the children
// reunited, and it is about to go. It is the only merged category that can be there: target is not
// below it, so no second of a pair is either. A category already walked is skipped, so that a loop
// ends.
func reunite(tree categoryTree, source, target categoryRow) mergePlan {
	plan := mergePlan{pairs: []mergePair{{from: source, into: target}}}
	seen := map[int64]bool{source.id: true}
	for i := 0; i < len(plan.pairs); i++ {
		pair := plan.pairs[i]
		twins := map[string]categoryRow{}
		for _, c := range tree.children(pair.into.id) {
			if c.id != source.id {
				twins[c.nameKey] = c
			}
		}
		for _, child := range tree.children(pair.from.id) {
			if seen[child.id] {
				continue
			}
			seen[child.id] = true
			if twin, ok := twins[child.nameKey]; ok {
				plan.pairs = append(plan.pairs, mergePair{from: child, into: twin, depth: pair.depth + 1})
			} else {
				plan.moved = append(plan.moved, categoryMove{id: child.id, parentID: pair.into.id})
			}
		}
	}
	return plan
}

// write writes the plan in tx, in the order MergeCategory describes, and returns the number of
// items moved. before is the tree the plan was made from.
func (m mergePlan) write(ctx context.Context, tx *sql.Tx, userID string, before categoryTree, date string) (int, error) {
	if err := releaseName(ctx, tx, userID, m.pairs[0].from.id); err != nil {
		return 0, err
	}
	for _, pair := range m.pairs {
		if pair.into.status != "proposed" || pair.from.status != "active" {
			continue
		}
		if err := writeCategoryColumn(ctx, tx, activateCategory, userID, pair.into.id, "active", date); err != nil {
			return 0, err
		}
	}
	movedIDs := make([]int64, 0, len(m.moved))
	for _, move := range m.moved {
		if err := writeCategoryColumn(ctx, tx, moveCategory, userID, move.id, move.parentID, date); err != nil {
			return 0, err
		}
		movedIDs = append(movedIDs, move.id)
	}
	if err := writeChangedDisplays(ctx, tx, userID, before, movedIDs, date); err != nil {
		return 0, err
	}
	moved, err := m.moveItems(ctx, tx, userID, date)
	if err != nil {
		return 0, err
	}
	// The deepest first, the merged category last: a copy that received the tombstone of a category
	// before those of the categories below it would show them at the root.
	deepestFirst := slices.SortedStableFunc(slices.Values(m.pairs), func(a, b mergePair) int { return cmp.Compare(b.depth, a.depth) })
	for _, pair := range deepestFirst {
		if err := writeCategoryTombstone(ctx, tx, userID, pair.from.id, &pair.into.id, date); err != nil {
			return 0, err
		}
	}
	return moved, nil
}

// releaseName sets the normalised name of the live category id of userID to NULL, which the unique
// index ignores. One about to be merged: the one of the same name it holds may have to take its
// place under the same parent, while its tombstone must stay the last row written. One an
// arrangement gives another parent: its name may be swapped with that of another one moved.
// name_key is not synced, so no change_seq is taken. writeCategoryTombstone writes the empty key, or
// arrangementPlan.write the name back, in the same transaction: no reader and no start-up
// (fillCategoryKeys) sees the NULL.
func releaseName(ctx context.Context, tx *sql.Tx, userID string, id int64) error {
	if _, err := tx.ExecContext(ctx,
		`UPDATE categories SET name_key = NULL WHERE user_id = ? AND id = ? AND deleted_at IS NULL`, userID, id); err != nil {
		return fmt.Errorf("release the name of category %d: %w", id, err)
	}
	return nil
}

// The writes of a merge on a category that stays, each of one value and the dates of the sync. A
// category given another parent arrives among its new siblings without a position (RG-132).
const (
	activateCategory = `UPDATE categories SET status = ?, updated_at = ?, change_seq = ?
		WHERE user_id = ? AND id = ? AND deleted_at IS NULL`
	moveCategory = `UPDATE categories SET parent_id = ?, position = NULL, updated_at = ?, change_seq = ?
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

// itemMove is an item and the categories the merge leaves it.
type itemMove struct {
	itemID string
	to     filing
	// othersChange tells whether its other categories change.
	othersChange bool
}

// moveItems moves every live item of the merged categories, its main one or another, to the
// category each joins, in the order of the items' ids, each written once: its categories,
// updated_at and change_seq only, user_edited staying. No trigger of the search index fires. It
// returns their number.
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
		if _, err := update.ExecContext(ctx, move.to.main, date, seq, userID, move.itemID); err != nil {
			return 0, fmt.Errorf("move item %s: %w", move.itemID, err)
		}
		if !move.othersChange {
			continue
		}
		if err := replaceSecondaryCategories(ctx, tx, userID, move.itemID, move.to.others); err != nil {
			return 0, fmt.Errorf("move item %s: %w", move.itemID, err)
		}
	}
	return len(moves), nil
}

// itemMoves reads the live items of userID one of whose categories is merged, by id, and what the
// merge leaves of each: the merged categories give their place to those they join, then the rule of
// an edit applies (filing).
func (m mergePlan) itemMoves(ctx context.Context, tx *sql.Tx, userID string) ([]itemMove, error) {
	into := make(map[int64]int64, len(m.pairs))
	from := make([]any, 0, len(m.pairs))
	for _, pair := range m.pairs {
		into[pair.from.id] = pair.into.id
		from = append(from, pair.from.id)
	}
	mains, err := itemsFiledIn(ctx, tx, userID, from)
	if err != nil {
		return nil, err
	}
	itemIDs := slices.Sorted(maps.Keys(mains))
	moves := make([]itemMove, 0, len(itemIDs))
	for chunk := range slices.Chunk(itemIDs, bulkChunk) {
		args := make([]any, 0, len(chunk)+1)
		args = append(args, userID)
		for _, itemID := range chunk {
			args = append(args, itemID)
		}
		others, err := bulkSecondaryCategories(ctx, tx, placeholders(len(chunk)), args)
		if err != nil {
			return nil, err
		}
		for _, itemID := range chunk {
			current := newFiling(mains[itemID], others[itemID])
			to := current.merged(into)
			moves = append(moves, itemMove{itemID: itemID, to: to, othersChange: !slices.Equal(to.others, current.others)})
		}
	}
	return moves, nil
}

// The reads of the live items of a user in some categories, as their main one, then as another, each
// followed by the placeholders of the ids of these categories.
const (
	itemsMainlyInSelect = `SELECT id, category_id FROM items WHERE user_id = ? AND deleted_at IS NULL AND category_id IN `
	itemsAlsoInSelect   = `SELECT DISTINCT i.id, i.category_id FROM item_categories ic JOIN items i ON i.id = ic.item_id AND i.user_id = ic.user_id
		WHERE ic.user_id = ? AND i.deleted_at IS NULL AND ic.category_id IN `
)

// itemsFiledIn reads the live items of userID in one of categoryIDs, as their main category or
// another, with their main one.
func itemsFiledIn(ctx context.Context, tx *sql.Tx, userID string, categoryIDs []any) (map[string]*int64, error) {
	mains := map[string]*int64{}
	args := append([]any{userID}, categoryIDs...)
	for _, query := range []string{itemsMainlyInSelect, itemsAlsoInSelect} {
		if err := readItemsFiledIn(ctx, tx, query+placeholders(len(categoryIDs)), args, mains); err != nil {
			return nil, err
		}
	}
	return mains, nil
}

// readItemsFiledIn adds the items query answers to mains, with their main category.
func readItemsFiledIn(ctx context.Context, tx *sql.Tx, query string, args []any, mains map[string]*int64) error {
	rows, err := tx.QueryContext(ctx, query, args...)
	if err != nil {
		return err
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	for rows.Next() {
		var (
			itemID string
			main   sql.Null[int64]
		)
		if err := rows.Scan(&itemID, &main); err != nil {
			return err
		}
		mains[itemID] = ptr(main)
	}
	return rows.Err()
}

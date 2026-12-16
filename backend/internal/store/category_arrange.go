package store

import (
	"context"
	"database/sql"
	"fmt"
	"maps"
	"slices"
)

// CategoryMove gives the category ID another parent, nil for a root.
type CategoryMove struct {
	ID       int64
	ParentID *int64
}

// CategoryOrder lists siblings, the categories directly under ParentID, nil for the roots, in
// their order.
type CategoryOrder struct {
	ParentID *int64
	IDs      []int64
}

// CategoryArrangement is what a user changes of their tree at once (PATCH /api/categories, RG-132):
// the moves first, then the orders. Its form (ids from 1, nothing given twice, no empty order) is
// checked by the caller (internal/classification).
type CategoryArrangement struct {
	Moves  []CategoryMove
	Orders []CategoryOrder
}

// CategoryArranged counts what ArrangeCategories did: the categories given another parent, those
// that took a place in an order, changed or not, and the rows written.
type CategoryArranged struct{ Moved, Ordered, Written int }

// ArrangeCategories applies a to the categories of userID in one write transaction, all or nothing
// (RG-51, RG-132, category-order design D3, D4). A category that changes parent loses its position;
// a move to the parent it has changes nothing. Once the moves are applied, the categories of an
// order that are under its parent take the positions 1, 2, 3 and so on, and their other siblings
// lose theirs; one that is elsewhere stays there. No status, name, colour, icon nor item changes.
//
// It returns, in this order and for the tree a would give, ErrUnknownCategory for a category or a
// parent that is no live category of the user (RG-90), ErrCategoryLoop for a moved category that
// would be below itself, and ErrNameTaken for one that would join a sibling of the same normalised
// name (RG-54); nothing is written then.
//
// Each category whose parent, position or displayed colour or icon changes is written once, with
// its own change_seq, after the one above it (fromTheTop): a copy that received some of the rows
// only holds no loop that a did not find. When nothing changes, nothing is written.
func (s *Store) ArrangeCategories(ctx context.Context, userID string, a CategoryArrangement) (CategoryArranged, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return CategoryArranged{}, fmt.Errorf("arrange categories: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	before, err := readCategoryTree(ctx, tx, userID)
	if err != nil {
		return CategoryArranged{}, fmt.Errorf("arrange categories: %w", err)
	}
	plan, err := planArrangement(before, a)
	if err != nil {
		return CategoryArranged{}, err
	}
	arranged := CategoryArranged{Moved: len(plan.moved), Ordered: plan.ordered}
	if arranged.Written, err = plan.write(ctx, tx, userID, before, s.now().UTC().Format(TimeLayout)); err != nil {
		return CategoryArranged{}, fmt.Errorf("arrange categories: %w", err)
	}
	if arranged.Written == 0 {
		return arranged, nil // nothing to commit
	}
	if err := tx.Commit(); err != nil {
		return CategoryArranged{}, fmt.Errorf("arrange categories: %w", err)
	}
	return arranged, nil
}

// arrangementPlan is the tree an arrangement gives, the categories whose parent it changes, and the
// number of those that take a place in an order.
type arrangementPlan struct {
	after   categoryTree
	moved   []int64
	ordered int
}

// planArrangement builds the tree a gives from before, the live categories of one user, and checks
// it; it writes nothing.
func planArrangement(before categoryTree, a CategoryArrangement) (arrangementPlan, error) {
	if !before.holds(a) {
		return arrangementPlan{}, ErrUnknownCategory
	}
	rows := maps.Clone(before.rows)
	var plan arrangementPlan
	for _, move := range a.Moves {
		row, parent := rows[move.ID], nullOf(move.ParentID)
		if row.parentID == parent {
			continue
		}
		row.parentID, row.position = parent, sql.Null[int]{}
		rows[move.ID] = row
		plan.moved = append(plan.moved, move.ID)
	}
	plan.after = newCategoryTree(rows)
	for _, id := range plan.moved {
		// A loop stored by other means is refused only when the category moved is in it: moving one
		// of its categories to the root repairs it.
		if parent := rows[id].parentID; parent.Valid && (parent.V == id || plan.after.isBelow(parent.V, id)) {
			return arrangementPlan{}, ErrCategoryLoop
		}
	}
	for _, id := range plan.moved {
		for _, sibling := range plan.after.children(rows[id].parentID.V) {
			if sibling.id != id && sibling.nameKey == rows[id].nameKey {
				return arrangementPlan{}, ErrNameTaken
			}
		}
	}
	for _, order := range a.Orders {
		plan.ordered += plan.after.order(nullOf(order.ParentID).V, order.IDs)
	}
	return plan, nil
}

// holds tells whether every category and parent a names is in the tree.
func (t categoryTree) holds(a CategoryArrangement) bool {
	var ids []int64
	parent := func(id *int64) {
		if id != nil {
			ids = append(ids, *id)
		}
	}
	for _, move := range a.Moves {
		ids = append(ids, move.ID)
		parent(move.ParentID)
	}
	for _, order := range a.Orders {
		ids = append(ids, order.IDs...)
		parent(order.ParentID)
	}
	return !slices.ContainsFunc(ids, func(id int64) bool {
		_, live := t.rows[id]
		return !live
	})
}

// order gives the categories directly under parent, 0 for the roots, the positions 1, 2, 3 and so
// on in the order of ids, and none to those ids does not hold. An id that is elsewhere is skipped.
// It returns the number of positions given.
func (t categoryTree) order(parent int64, ids []int64) int {
	for _, id := range t.childIDs[parent] {
		row := t.rows[id]
		row.position = sql.Null[int]{}
		t.rows[id] = row
	}
	last := 0
	for _, id := range ids {
		row := t.rows[id]
		if row.parentID.V != parent {
			continue // moved elsewhere meanwhile: it stays there
		}
		last++
		row.position = sql.Null[int]{V: last, Valid: true}
		t.rows[id] = row
	}
	return last
}

// fromTheTop returns the ids of the tree, each once, a category after the one above it: the roots
// and what is below them, then what no root reaches, under a category that is not live, then on a
// loop, from its lowest id.
func (t categoryTree) fromTheTop() []int64 {
	byID := slices.Sorted(maps.Keys(t.rows))
	tops := slices.Clone(t.childIDs[0])
	for _, id := range byID {
		if parent := t.rows[id].parentID; parent.Valid {
			if _, live := t.rows[parent.V]; !live {
				tops = append(tops, id)
			}
		}
	}
	for _, id := range byID {
		if parent := t.rows[id].parentID; parent.Valid && (parent.V == id || t.isBelow(parent.V, id)) {
			tops = append(tops, id)
		}
	}
	ids, seen := make([]int64, 0, len(byID)), map[int64]bool{}
	for _, top := range tops {
		if seen[top] {
			continue
		}
		for _, id := range append([]int64{top}, t.below(top)...) {
			seen[id] = true
			ids = append(ids, id)
		}
	}
	return ids
}

// The writes of an arrangement on a live category: a new place among its siblings, with the
// normalised name releaseName may have taken away, or the dates of the sync alone.
const (
	placeCategory = `UPDATE categories SET parent_id = ?, position = ?, name_key = ?, updated_at = ?, change_seq = ?
		WHERE user_id = ? AND id = ? AND deleted_at IS NULL`
	advanceCategory = `UPDATE categories SET updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ? AND deleted_at IS NULL`
)

// write writes in tx the categories of userID the plan changes from before, in the order of
// fromTheTop, and returns their number. The names of the categories that change parent are released
// first, so that two names swapped between two parents never meet in the unique index.
func (p arrangementPlan) write(ctx context.Context, tx *sql.Tx, userID string, before categoryTree, date string) (int, error) {
	for _, id := range p.moved {
		if err := releaseName(ctx, tx, userID, id); err != nil {
			return 0, err
		}
	}
	written := 0
	for _, id := range p.after.fromTheTop() {
		row := p.after.rows[id]
		placed := row != before.rows[id]
		if !placed && p.after.display(id) == before.display(id) {
			continue
		}
		seq, err := nextChangeSeq(ctx, tx)
		if err != nil {
			return 0, err
		}
		if placed {
			_, err = tx.ExecContext(ctx, placeCategory, row.parentID, row.position, row.nameKey, date, seq, userID, id)
		} else {
			_, err = tx.ExecContext(ctx, advanceCategory, date, seq, userID, id)
		}
		if err := asNameTaken(err); err != nil {
			return 0, fmt.Errorf("write category %d: %w", id, err)
		}
		written++
	}
	return written, nil
}

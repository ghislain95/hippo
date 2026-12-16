package store

import (
	"context"
	"database/sql"
	"fmt"
	"maps"
	"slices"
)

// categoryTree is the live categories of one user, at any depth (RG-51, category-levels design
// D1). It answers every question about the shape of the tree: what is below a category, the one it
// is under at a level, the colour and the icon it inherits. No write of the store makes a loop, but
// every walk keeps the ids it has seen, so that it ends even on one written in the database by
// other means.
type categoryTree struct {
	rows map[int64]categoryRow
	// childIDs are the ids directly under a category, by id; under 0, those of the roots.
	childIDs map[int64][]int64
}

// readCategoryTree reads the live categories of userID, active and proposed, in tx. A category
// whose parent is not live is in the tree, under no category of it.
func readCategoryTree(ctx context.Context, tx *sql.Tx, userID string) (categoryTree, error) {
	rows, err := tx.QueryContext(ctx,
		`SELECT id, name, COALESCE(name_key, ''), parent_id, description, color, icon, position, status FROM categories
		 WHERE user_id = ? AND deleted_at IS NULL`, userID)
	if err != nil {
		return categoryTree{}, fmt.Errorf("read category tree: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	live := map[int64]categoryRow{}
	for rows.Next() {
		var c categoryRow
		if err := rows.Scan(&c.id, &c.name, &c.nameKey, &c.parentID, &c.description, &c.color, &c.icon, &c.position, &c.status); err != nil {
			return categoryTree{}, fmt.Errorf("read category tree: %w", err)
		}
		live[c.id] = c
	}
	if err := rows.Err(); err != nil {
		return categoryTree{}, fmt.Errorf("read category tree: %w", err)
	}
	return newCategoryTree(live), nil
}

// newCategoryTree is the tree of rows, live categories of one user by id.
func newCategoryTree(rows map[int64]categoryRow) categoryTree {
	tree := categoryTree{rows: rows, childIDs: map[int64][]int64{}}
	for _, id := range slices.Sorted(maps.Keys(rows)) {
		parent := rows[id].parentID.V
		tree.childIDs[parent] = append(tree.childIDs[parent], id)
	}
	return tree
}

// children returns the categories directly under id, by id.
func (t categoryTree) children(id int64) []categoryRow {
	children := make([]categoryRow, 0, len(t.childIDs[id]))
	for _, child := range t.childIDs[id] {
		children = append(children, t.rows[child])
	}
	return children
}

// below returns the ids of every category below id, at every level: each parent before its
// children, by id within a parent. id itself is never among them, not even on a loop.
func (t categoryTree) below(id int64) []int64 {
	var ids []int64
	seen := map[int64]bool{id: true}
	var walk func(parent int64)
	walk = func(parent int64) {
		for _, child := range t.children(parent) {
			if seen[child.id] {
				continue
			}
			seen[child.id] = true
			ids = append(ids, child.id)
			walk(child.id)
		}
	}
	walk(id)
	return ids
}

// above returns the live categories above id, the nearest first, and whether the last of them, or
// id itself when there is none, is a root: false when the chain ends on a category that is not
// live, or loops.
func (t categoryTree) above(id int64) (chain []categoryRow, rooted bool) {
	seen := map[int64]bool{}
	for current, live := t.rows[id]; live; current, live = t.rows[current.parentID.V] {
		if seen[current.id] {
			return chain, false
		}
		seen[current.id] = true
		if current.id != id {
			chain = append(chain, current)
		}
		if !current.parentID.Valid {
			return chain, true
		}
	}
	return chain, false
}

// isBelow tells whether id is below ancestor, at any level.
func (t categoryTree) isBelow(id, ancestor int64) bool {
	chain, _ := t.above(id)
	for _, c := range chain {
		if c.id == ancestor {
			return true
		}
	}
	return false
}

// upToLevel returns id when it is at level or above, and otherwise the category of that level it is
// under; a root is at level 1. False when the chain of its parents ends on a category that is not
// live, or loops.
func (t categoryTree) upToLevel(id int64, level int) (int64, bool) {
	chain, rooted := t.above(id)
	switch {
	case !rooted:
		return 0, false
	case len(chain) < level:
		return id, true
	}
	return chain[len(chain)-level].id, true
}

// inherited returns what own gives for the nearest category above id that has one, nil when none
// has.
func (t categoryTree) inherited(id int64, own func(categoryRow) sql.Null[string]) *string {
	chain, _ := t.above(id)
	for _, c := range chain {
		if value := own(c); value.Valid {
			return &value.V
		}
	}
	return nil
}

// inheritedColor returns the colour of the nearest category above id that has one, nil when none
// has (RG-59).
func (t categoryTree) inheritedColor(id int64) *string {
	return t.inherited(id, func(c categoryRow) sql.Null[string] { return c.color })
}

// inheritedIcon returns the icon of the nearest category above id that has one, nil when none has
// (RG-130).
func (t categoryTree) inheritedIcon(id int64) *string {
	return t.inherited(id, func(c categoryRow) sql.Null[string] { return c.icon })
}

// categoryDisplay is what a category shows beside its name, comparable by ==.
type categoryDisplay struct{ color, icon string }

// display is what the category id shows, its own members or those it inherits (RG-59, RG-130).
func (t categoryTree) display(id int64) categoryDisplay {
	c := SyncCategory{
		Color: ptr(t.rows[id].color), InheritedColor: t.inheritedColor(id),
		Icon: ptr(t.rows[id].icon), InheritedIcon: t.inheritedIcon(id),
	}
	return categoryDisplay{color: c.DisplayColor(), icon: c.DisplayIcon()}
}

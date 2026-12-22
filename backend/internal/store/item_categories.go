package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"slices"
)

// ErrNoMainCategory is returned by EditItem when the edit would give other categories to an item
// left without a main one (RG-50, ADR-0052): an item in À trier is in no category.
var ErrNoMainCategory = errors.New("other categories without a main one")

// filing is the categories of an item (RG-50, ADR-0052): the main one, nil in À trier, and the
// others, ascending, each once, never the main one. An item without a main one has no other.
// items.category_id holds the first, item_categories the others. An edit and a merge write both
// through newFiling, which keeps these rules. The result of an analysis does not: writeAnalysis
// writes category_id alone, when category is not in user_edited. The rules hold there because an item
// was given its others by hand, which put category in user_edited. An analysis that gives others
// itself must go through newFiling (secondary-categories design D2).
type filing struct {
	main   *int64
	others []int64
}

// newFiling is the filing of an item in main, and in others as other categories, a set.
func newFiling(main *int64, others []int64) filing {
	if main == nil {
		return filing{}
	}
	sorted := slices.Compact(slices.Sorted(slices.Values(others)))
	return filing{main: main, others: slices.DeleteFunc(sorted, func(id int64) bool { return id == *main })}
}

// filingOf is the filing of item.
func filingOf(item Item) filing { return newFiling(item.CategoryID, item.SecondaryCategoryIDs) }

// after is what an edit leaves of f (secondary-categories design D2): the main category sent, or else
// the current one; the others sent, or else the current ones, without the main one; no other without
// a main one. Others sent for an item left without a main one are refused with ErrNoMainCategory.
func (f filing) after(main Change[int64], others *[]int64) (filing, error) {
	if main.Set {
		f.main = main.Value
	}
	if others != nil {
		if f.main == nil && len(*others) > 0 {
			return filing{}, ErrNoMainCategory
		}
		f.others = *others
	}
	return newFiling(f.main, f.others), nil
}

// merged is f once each category that is a key of into gave its place to its value (RG-74, design
// D4): the item is in each target once, as its main category when either was.
func (f filing) merged(into map[int64]int64) filing {
	target := func(id int64) int64 {
		if to, ok := into[id]; ok {
			return to
		}
		return id
	}
	if f.main == nil {
		return f
	}
	main := target(*f.main)
	others := make([]int64, len(f.others))
	for i, id := range f.others {
		others[i] = target(id)
	}
	return newFiling(&main, others)
}

// equal tells whether f and g are the same categories, in the same roles.
func (f filing) equal(g filing) bool {
	return equalPtr(f.main, g.main) && slices.Equal(f.others, g.others)
}

// secondaryCategoriesOf returns the ids of the other categories of the item itemID of userID,
// ascending, as stored: a merge replaces them and a deletion is refused, so none is a deleted
// category. Never nil.
func secondaryCategoriesOf(ctx context.Context, db querier, userID, itemID string) ([]int64, error) {
	byItem, err := bulkSecondaryCategories(ctx, db, placeholders(1), []any{userID, itemID})
	if err != nil {
		return nil, err
	}
	if ids := byItem[itemID]; ids != nil {
		return ids, nil
	}
	return []int64{}, nil
}

// bulkSecondaryCategories reads the other categories of the items whose ids follow userID in args,
// ascending, by item, as secondaryCategoriesOf does for one item; an item without any is absent.
func bulkSecondaryCategories(ctx context.Context, db querier, in string, args []any) (map[string][]int64, error) {
	rows, err := db.QueryContext(ctx,
		`SELECT item_id, category_id FROM item_categories WHERE user_id = ? AND item_id IN `+in+` ORDER BY item_id, category_id`, args...)
	if err != nil {
		return nil, fmt.Errorf("list item categories: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	byItem := map[string][]int64{}
	for rows.Next() {
		var (
			itemID     string
			categoryID int64
		)
		if err := rows.Scan(&itemID, &categoryID); err != nil {
			return nil, fmt.Errorf("list item categories: %w", err)
		}
		byItem[itemID] = append(byItem[itemID], categoryID)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list item categories: %w", err)
	}
	return byItem, nil
}

// replaceSecondaryCategories sets the other categories of the item itemID of userID to others, those
// of a filing, inside tx. The item's change_seq is advanced by the caller, in the same transaction.
func replaceSecondaryCategories(ctx context.Context, tx *sql.Tx, userID, itemID string, others []int64) error {
	if _, err := tx.ExecContext(ctx, `DELETE FROM item_categories WHERE user_id = ? AND item_id = ?`, userID, itemID); err != nil {
		return fmt.Errorf("replace item categories: %w", err)
	}
	for _, id := range others {
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO item_categories (item_id, category_id, user_id) VALUES (?, ?, ?)`, itemID, id, userID); err != nil {
			return fmt.Errorf("replace item categories: %w", err)
		}
	}
	return nil
}

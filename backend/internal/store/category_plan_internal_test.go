package store

import (
	"context"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// The searches of the items of a category (filedUnder): those it is the main category of, by both
// columns of items_user_category, and those it is another category of, by item_categories_category,
// then by their ids.
var filedUnderSearches = []string{
	"MULTI-INDEX OR",
	"SEARCH i USING INDEX items_user_category (user_id=? AND category_id=?)",
	"SEARCH ic USING COVERING INDEX item_categories_category (user_id=? AND category_id=?)",
}

// everyItem is a step that reads every item of a user, whatever the index.
var everyItem = regexp.MustCompile(`(SEARCH i USING INDEX \w+ \(user_id=\?\)|SCAN i\b).*`)

// GET /api/categories reads every category with its item_count: the count searches the items of the
// category, never every item of the user once per category (secondary-categories design D3).
func TestCategoryCountQueryPlan(t *testing.T) {
	t.Parallel()
	st := openForPlans(t)
	wantInPlan(t, planOf(t, st, syncCategoriesSelect()+placeholders(1), "01JB8Z6Q4M1X2Y3Z4A5B6C7DB0", 1), filedUnderSearches...)
}

// GET /api/items?category= reads the items of the category, whatever the other filters are, never
// every item of the user (secondary-categories design D3); a search starts from its words, and reads
// each item found by its id.
func TestCategoryListQueryPlan(t *testing.T) {
	t.Parallel()
	st := openForPlans(t)
	category, key, status, read := int64(1), "tip", "analyzed", "to_read"
	filters := map[string]ListQuery{
		"alone":           {CategoryID: &category, Limit: 51},
		"the next page":   {CategoryID: &category, Limit: 51, After: &ListPosition{CreatedAt: "2026-01-01T00:00:00.000Z", ID: "01JB8Z6Q4M1X2Y3Z4A5B6C7DB0"}},
		"with the others": {CategoryID: &category, Limit: 51, TypeKey: &key, TagIDs: []int64{1}, Status: &status, ReadStatus: &read, Pinned: true},
	}
	for name, q := range filters {
		t.Run(name, func(t *testing.T) {
			query, args := listQuery("01JB8Z6Q4M1X2Y3Z4A5B6C7DB0", q)
			wantInPlan(t, planOf(t, st, query, args...), filedUnderSearches...)
		})
	}
	t.Run("a search", func(t *testing.T) {
		query, args := listQuery("01JB8Z6Q4M1X2Y3Z4A5B6C7DB0", ListQuery{CategoryID: &category, Limit: 51, Words: []string{"citron"}})
		wantInPlan(t, planOf(t, st, query, args...), "SCAN items_fts VIRTUAL TABLE", "SEARCH i USING INDEX sqlite_autoindex_items_1 (id=?)")
	})
}

// openForPlans opens a store on a database of its own, to read its query plans.
func openForPlans(t *testing.T) *Store {
	t.Helper()
	st, err := Open(context.Background(), filepath.Join(t.TempDir(), "hippo.db"))
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })
	return st
}

// wantInPlan checks that plan has each step of steps, and none that reads every item of the user.
func wantInPlan(t *testing.T, plan string, steps ...string) {
	t.Helper()
	for _, step := range steps {
		if !strings.Contains(plan, step) {
			t.Errorf("plan:\n%s\nwant %s", plan, step)
		}
	}
	if step := everyItem.FindString(plan); step != "" {
		t.Errorf("plan:\n%s\nwant no %s", plan, step)
	}
}

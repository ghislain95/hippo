package store

import (
	"path/filepath"
	"strings"
	"testing"
)

// GET /api/categories reads every category with its item_count: the count searches the items of
// the category by both columns of items_user_category, never every item of the user once per
// category.
func TestCategoryCountQueryPlan(t *testing.T) {
	st, err := Open(t.Context(), filepath.Join(t.TempDir(), "hippo.db"))
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })

	plan := planOf(t, st, syncCategoriesSelect+placeholders(1), "01JB8Z6Q4M1X2Y3Z4A5B6C7DB0", 1)
	if !strings.Contains(plan, "SEARCH i USING INDEX items_user_category (user_id=? AND category_id=?)") {
		t.Errorf("plan:\n%s\nwant a search of items by user and category", plan)
	}
}

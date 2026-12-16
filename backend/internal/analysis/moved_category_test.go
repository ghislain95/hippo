package analysis_test

import (
	"context"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// TestMovedCategoryAnswers follows the requirement « A category moves under any other, with all it
// holds » of openspec/changes/category-levels/specs/category-management/spec.md: an answer names a
// category by its id, so a move while a batch is out changes nothing for it.
func TestMovedCategoryAnswers(t *testing.T) {
	t.Parallel()
	t.Run("A category moved while a batch was out receives its answers", func(t *testing.T) {
		e := newResultsEnv(t)
		ctx := context.Background()
		tech, err := e.st.CreateCategory(ctx, e.userID, store.NewCategory{Name: "Tech"})
		if err != nil {
			t.Fatalf("CreateCategory: %v", err)
		}
		b, ids := e.submitted(t, 1)
		dev, java := e.categoryID(t, e.userID, "Dev"), e.categoryID(t, e.userID, "Java & Spring")
		if _, err := e.st.UpdateCategory(ctx, e.userID, dev, store.CategoryEdit{ParentID: store.Change[int64]{Set: true, Value: &tech.ID}}); err != nil {
			t.Fatalf("UpdateCategory: %v", err)
		}
		e.apply(t, b, choosing(t, ids[0], java))
		e.wantFiled(t, ids[0], java)
		for name, parent := range map[string]int64{"Java & Spring": dev, "Dev": tech.ID} {
			if c := e.categoryNamed(t, e.userID, name); len(c) != 1 || c[0].ParentID == nil || *c[0].ParentID != parent {
				t.Errorf("%s = %+v, want under %d", name, c, parent)
			}
		}
	})
}

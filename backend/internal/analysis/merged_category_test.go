package analysis_test

import (
	"context"
	"slices"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow the requirement « An answer naming a merged category is filed
// under its target » of openspec/changes/manage-categories/specs/item-analysis (design D8): the
// lines of a batch here, the immediate answer in internal/httpapi.

// merge merges the category named source of the user into the one named target, and returns both
// ids.
func (e *resultsEnv) merge(t *testing.T, source, target string) (int64, int64) {
	t.Helper()
	from, to := e.categoryID(t, e.userID, source), e.categoryID(t, e.userID, target)
	e.mergeIDs(t, e.userID, from, to)
	return from, to
}

// mergeIDs merges the category id of userID into target.
func (e *resultsEnv) mergeIDs(t *testing.T, userID string, id, target int64) {
	t.Helper()
	if merged, err := e.st.MergeCategory(context.Background(), userID, id, target); err != nil || merged.AlreadyMerged {
		t.Fatalf("MergeCategory = %+v, %v", merged, err)
	}
}

// choosing is a valid line of itemID choosing the category id.
func choosing(t *testing.T, itemID string, categoryID int64) analysis.Result {
	t.Helper()
	return valid(t, itemID, tipInput(categoryID))
}

// wantFiled checks that the item id of the user is analysed in the category want, without an
// attempt counted nor a correction recorded.
func (e *resultsEnv) wantFiled(t *testing.T, id string, want int64) {
	t.Helper()
	it := e.item(t, e.userID, id)
	if it.Status != "analyzed" || it.CategoryID == nil || *it.CategoryID != want || it.Attempts != 0 || len(it.UserEdited) != 0 ||
		it.FicheJSON == nil {
		t.Errorf("item %s in %v, %d attempts, user_edited %v; want analyzed in %d, none, none", it.Status, it.CategoryID, it.Attempts,
			it.UserEdited, want)
	}
}

func TestMergedCategoryAnswers(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("A line of a batch naming a merged category is filed in the target", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		cuisine, plantes := e.merge(t, "Cuisine", "Plantes")
		e.apply(t, b, choosing(t, ids[0], cuisine))
		e.wantFiled(t, ids[0], plantes)
	})

	t.Run("Successive merges are followed", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		cuisine, _ := e.merge(t, "Cuisine", "Plantes")
		_, games := e.merge(t, "Plantes", "Jeux vidéo")
		e.apply(t, b, choosing(t, ids[0], cuisine))
		e.wantFiled(t, ids[0], games)
	})

	t.Run("A subcategory reunited by a merge is followed", func(t *testing.T) {
		e := newResultsEnv(t)
		photo := storetest.AddCategory(t, e.path, e.userID, storetest.NewCategory{Name: "Photo", Status: "active"})
		dev := e.categoryID(t, e.userID, "Dev")
		theirs := storetest.AddCategory(t, e.path, e.userID, storetest.NewCategory{Name: "Outils", ParentID: &photo, Status: "active"})
		twin := storetest.AddCategory(t, e.path, e.userID, storetest.NewCategory{Name: "Outils", ParentID: &dev, Status: "active"})
		b, ids := e.submitted(t, 1)
		e.mergeIDs(t, e.userID, photo, dev)
		e.apply(t, b, choosing(t, ids[0], theirs))
		e.wantFiled(t, ids[0], twin)
	})

	t.Run("a category reunited on the third level is followed", func(t *testing.T) {
		e := newResultsEnv(t)
		dev := e.categoryID(t, e.userID, "Dev")
		photo := storetest.AddCategory(t, e.path, e.userID, storetest.NewCategory{Name: "Photo", Status: "active"})
		branch := func(root int64) int64 {
			tools := e.under(t, e.userID, root, storetest.NewCategory{Name: "Outils", Status: "active"})
			return e.under(t, e.userID, tools, storetest.NewCategory{Name: "Tests", Status: "active"})
		}
		theirs, twin := branch(photo), branch(dev)
		b, ids := e.submitted(t, 1)
		e.mergeIDs(t, e.userID, photo, dev)
		e.apply(t, b, choosing(t, ids[0], theirs))
		e.wantFiled(t, ids[0], twin)
	})

	t.Run("A subcategory moved by a merge is chosen as it is", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		java, ia := e.categoryID(t, e.userID, "Java & Spring"), e.categoryID(t, e.userID, "IA")
		e.merge(t, "Dev", "IA")
		e.apply(t, b, choosing(t, ids[0], java))
		e.wantFiled(t, ids[0], java)
		if moved := e.categoryNamed(t, e.userID, "Java & Spring"); len(moved) != 1 || moved[0].ParentID == nil || *moved[0].ParentID != ia {
			t.Errorf("Java & Spring = %+v, want under IA (%d)", moved, ia)
		}
	})

	t.Run("A merged category whose target was deleted is rejected", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		cuisine, plantes := e.merge(t, "Cuisine", "Plantes")
		if deleted, err := e.st.DeleteCategory(ctx, e.userID, plantes); err != nil || !deleted {
			t.Fatalf("DeleteCategory = %v, %v", deleted, err)
		}
		report := e.apply(t, b, choosing(t, ids[0], cuisine))
		e.wantRejected(t, ids[0], 1)
		if report.Items[0].Reason != store.RejectUnknownCategory {
			t.Errorf("reason %q, want unknown_category", report.Items[0].Reason)
		}
	})

	t.Run("A purged merged category is rejected", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		cuisine, _ := e.merge(t, "Cuisine", "Plantes")
		e.clock.Advance(31 * 24 * time.Hour)
		if counts, err := e.st.PurgeTombstones(ctx, e.clock.Now().Add(-store.TombstoneRetention)); err != nil || counts.Categories != 1 {
			t.Fatalf("PurgeTombstones = %+v, %v; want the merged category", counts, err)
		}
		e.apply(t, b, choosing(t, ids[0], cuisine))
		e.wantRejected(t, ids[0], 1)
	})

	t.Run("A correction is kept when the answer names a merged category", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		dev := e.categoryID(t, e.userID, "Dev")
		if _, err := e.st.EditItem(ctx, e.userID, ids[0], store.ItemEdit{CategoryID: store.Change[int64]{Set: true, Value: &dev}}); err != nil {
			t.Fatalf("EditItem: %v", err)
		}
		cuisine, _ := e.merge(t, "Cuisine", "Plantes")
		e.apply(t, b, choosing(t, ids[0], cuisine))
		it := e.item(t, e.userID, ids[0])
		if it.Status != "analyzed" || it.CategoryID == nil || *it.CategoryID != dev || string(it.FicheJSON) != string(tipFiche) ||
			!slices.Equal(it.UserEdited, []string{"category"}) {
			t.Errorf("item %s in %v, fiche %s, user_edited %v; want analyzed in Dev (%d), the new fiche, the correction kept",
				it.Status, it.CategoryID, it.FicheJSON, it.UserEdited, dev)
		}
	})

	t.Run("Another user's merged category is rejected", func(t *testing.T) {
		e := newResultsEnv(t)
		other := e.user(t, "other")
		b, ids := e.submitted(t, 1)
		theirs, target := e.categoryID(t, other, "Cuisine"), e.categoryID(t, other, "Plantes")
		e.mergeIDs(t, other, theirs, target)
		before, err := e.st.Categories(ctx, other)
		if err != nil {
			t.Fatal(err)
		}
		e.apply(t, b, choosing(t, ids[0], theirs))
		e.wantRejected(t, ids[0], 1)
		after, err := e.st.Categories(ctx, other)
		if err != nil || len(after) != len(before) {
			t.Fatalf("the other user's categories = %d, %v; want %d", len(after), err, len(before))
		}
		for i := range before {
			if after[i].ChangeSeq != before[i].ChangeSeq {
				t.Errorf("category %d of the other user was written", after[i].ID)
			}
		}
	})
}

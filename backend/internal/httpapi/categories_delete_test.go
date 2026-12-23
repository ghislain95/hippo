package httpapi_test

import (
	"context"
	"io"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// deleteCategory sends DELETE /api/categories/{id}.
func (f fixture) deleteCategory(t *testing.T, token string, id int64) *http.Response {
	t.Helper()
	return f.do(t, http.MethodDelete, categoryPath(id), token, "", "")
}

// deletedCategory sends DELETE /api/categories/{id} for the owner and checks its empty 204.
func (f fixture) deletedCategory(t *testing.T, id int64) {
	t.Helper()
	resp := f.deleteCategory(t, testToken, id)
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusNoContent || len(raw) != 0 {
		t.Fatalf("DELETE: status %d, body %q; want an empty 204", resp.StatusCode, raw)
	}
}

// keptCategory checks that the deletion of the owner's category id is refused, nothing written.
func (f fixture) keptCategory(t *testing.T, id int64) {
	t.Helper()
	f.refused(t, func() *http.Response { return f.deleteCategory(t, testToken, id) }, http.StatusConflict, problemCategoryNotEmpty)
	f.listed(t, id)
}

// file gives the category id to the owner's items, as the user does.
func (f fixture) file(t *testing.T, id int64, itemIDs ...string) {
	t.Helper()
	for _, itemID := range itemIDs {
		f.patchOK(t, itemID, `{"category_id": `+strconv.FormatInt(id, 10)+`}`)
	}
}

func TestDeleteCategory(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	// Requirement « Only an empty category is deleted ».
	t.Run("An empty category is deleted", func(t *testing.T) {
		f := newFixture(t)
		plantes := f.categoryID(t, "Plantes")
		f.deletedCategory(t, plantes)
		f.wantNotListed(t, plantes)
		referentiel, err := analysis.LoadReferentiel(ctx, f.store, f.userID, true)
		if err != nil || strings.Contains(referentiel.Text, "Plantes") || !strings.Contains(referentiel.Text, "Cuisine") {
			t.Errorf("référentiel (%v):\n%s\nwant it without Plantes", err, referentiel.Text)
		}
	})

	t.Run("An empty proposal is deleted", func(t *testing.T) {
		f := newFixture(t)
		item := f.propose(t, "Vins", nil)
		f.file(t, f.categoryID(t, "Dev"), item.ID)
		f.deletedCategory(t, *item.CategoryID)
		f.wantNotListed(t, *item.CategoryID)
		if r := f.review(t, testToken); len(r.ProposedCategories) != 0 {
			t.Errorf("the review still lists %v", r.ProposedCategories)
		}
	})

	t.Run("A category with an item is kept", func(t *testing.T) {
		f := newFixture(t)
		plantes := f.categoryID(t, "Plantes")
		f.file(t, plantes, f.newLink(t, testToken, false))
		f.keptCategory(t, plantes)
	})

	t.Run("A private item keeps its category", func(t *testing.T) {
		f := newFixture(t)
		plantes := f.categoryID(t, "Plantes")
		f.file(t, plantes, f.newLink(t, testToken, true))
		f.keptCategory(t, plantes)
	})

	t.Run("A proposed subcategory keeps its root from being deleted", func(t *testing.T) {
		f := newFixture(t)
		photo := idOf(t, f.created(t, members{"name": "Photo"}))
		f.proposedCategory(t, "Argentique", &photo)
		f.keptCategory(t, photo)
	})

	t.Run("A deleted item does not keep its category", func(t *testing.T) {
		f := newFixture(t)
		plantes := f.categoryID(t, "Plantes")
		gone, referencing := f.syncLink(t, testToken, false), f.syncLink(t, testToken, false)
		f.file(t, plantes, gone, referencing)
		f.deleted(t, gone)
		storetest.DeleteItem(t, f.dbPath, f.userID, referencing) // a tombstone that keeps its category
		f.deletedCategory(t, plantes)
		f.wantNotListed(t, plantes)
	})

	t.Run("A category an analysis just filled is kept", func(t *testing.T) {
		f := newFixture(t)
		plantes := f.categoryID(t, "Plantes")
		assertMembers(t, f.listed(t, plantes), map[string]any{"item_count": float64(0)})
		f.answered(t, f.newLink(t, testToken, false), store.CategoryChoice{ID: plantes})
		f.keptCategory(t, plantes)
	})

	t.Run("Another category of an item is kept", func(t *testing.T) {
		f := newFixture(t)
		maison, plantes := f.categoryID(t, "Maison & quotidien"), f.categoryID(t, "Plantes")
		id := f.syncLink(t, testToken, true)
		f.patchOK(t, id, members{"category_id": maison, "secondary_category_ids": []int64{plantes}}.json(t))
		f.keptCategory(t, plantes)
		wantCategories(t, f.listEntry(t, id), maison, plantes)
		f.patchOK(t, id, `{"secondary_category_ids": []}`)
		f.deletedCategory(t, plantes)
	})

	t.Run("a deleted subcategory does not keep its root", func(t *testing.T) {
		f := newFixture(t)
		f.deletedCategory(t, f.categoryID(t, "Lille"))
		f.deletedCategory(t, f.categoryID(t, "Voyages & sorties"))
	})

	// Requirement « Deleting a category is repeatable »; « Deleting a merged category » is in
	// categories_merge_test.go.
	t.Run("Deleting a category twice", func(t *testing.T) {
		f := newFixture(t)
		plantes := f.categoryID(t, "Plantes")
		f.deletedCategory(t, plantes)
		f.clock.Advance(time.Hour)
		f.writesNothing(t, func() { f.deletedCategory(t, plantes) })
	})

	t.Run("Deleting a purged category", func(t *testing.T) {
		f := newFixture(t)
		plantes := f.categoryID(t, "Plantes")
		f.deletedCategory(t, plantes)
		f.clock.Advance(31 * day)
		counts, err := f.store.PurgeTombstones(ctx, f.clock.Now().Add(-store.TombstoneRetention))
		if err != nil || counts.Categories != 1 {
			t.Fatalf("PurgeTombstones = %+v, %v; want the category purged", counts, err)
		}
		assertProblemType(t, f.deleteCategory(t, testToken, plantes), http.StatusNotFound, blankType)
	})

	t.Run("an unknown category is not found", func(t *testing.T) {
		f := newFixture(t)
		for _, id := range []int64{unknownCategoryID, 0, -1} {
			assertProblemType(t, f.deleteCategory(t, testToken, id), http.StatusNotFound, blankType)
		}
	})

	// Requirement « The tombstone of a category holds no content »; its merge is in
	// categories_merge_test.go.
	t.Run("A deleted category leaves no content", func(t *testing.T) {
		f := newFixture(t)
		const marker = "zanzibar"
		id := storetest.AddCategory(t, f.dbPath, f.userID, storetest.NewCategory{
			Name: marker, Description: ptrTo(marker), ProposalReason: ptrTo(marker), Status: "proposed",
		})
		storetest.SetCategoryColor(t, f.dbPath, f.userID, id, ptrTo("#AABBCC"))
		f.deletedCategory(t, id)
		rows := storetest.CategoryRows(t, f.dbPath)
		for _, line := range rows {
			if strings.Contains(line, marker) || strings.Contains(line, "#AABBCC") {
				t.Errorf("a category still holds content: %s", line)
			}
		}
		f = f.restart(t)
		if n := f.store.CategoryKeysFilled(); n != 0 {
			t.Errorf("the restart filled %d normalised names, want none", n)
		}
		if after := storetest.CategoryRows(t, f.dbPath); !slices.Equal(after, rows) {
			t.Errorf("the restart changed the categories:\nbefore %v\nafter  %v", rows, after)
		}
		// Two tombstones never collide, and the name is free.
		f.deletedCategory(t, idOf(t, f.created(t, members{"name": marker})))
		f.created(t, members{"name": marker})
	})
}

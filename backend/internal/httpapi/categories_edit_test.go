package httpapi_test

import (
	"net/http"
	"slices"
	"strconv"
	"testing"
	"time"
)

func TestEditCategory(t *testing.T) {
	t.Parallel()
	// Requirement « An edit applies every member it carries, all or nothing ».
	t.Run("Several members are applied together", func(t *testing.T) {
		f := newFixture(t)
		cloud, dev := f.categoryID(t, "Cloud"), f.categoryID(t, "Dev")
		before := f.listed(t, cloud)
		f.clock.Advance(time.Hour)
		got := f.edited(t, cloud, members{"name": "Nuage", "description": "Les nuages.", "color": "#AA0000", "parent_id": dev})
		want := map[string]any{
			"name": "Nuage", "description": "Les nuages.", "color": "#AA0000", "display_color": "#AA0000", "parent_id": float64(dev),
			"status": "active", "created_at": before["created_at"],
		}
		assertMembers(t, got, want)
		assertMembers(t, f.listed(t, cloud), want)
		if !laterThan(t, got["updated_at"], before["updated_at"]) {
			t.Errorf("updated_at %v → %v, want later", before["updated_at"], got["updated_at"])
		}
	})

	t.Run("A refused member applies none", func(t *testing.T) {
		f := newFixture(t)
		f.refusedEdit(t, f.categoryID(t, "Cloud"), members{"description": "Les nuages.", "parent_id": unknownCategoryID},
			http.StatusBadRequest, problemUnknownCategory)
	})

	t.Run("An edit that changes nothing writes nothing", func(t *testing.T) {
		f := newFixture(t)
		cuisine := f.categoryID(t, "Cuisine")
		before := f.listed(t, cuisine)
		if before["color"] != startingPalette["Cuisine"] {
			t.Fatalf("Cuisine color = %v, want its palette colour %s", before["color"], startingPalette["Cuisine"])
		}
		f.clock.Advance(time.Hour)
		f.writesNothing(t, func() {
			assertMembers(t, f.edited(t, cuisine, members{
				"name": "  Cuisine ", "description": before["description"], "parent_id": nil, "color": before["color"], "status": "active",
			}), before)
		})
	})

	// Requirement « Accepting and renaming make a proposal active ».
	t.Run("A proposal is accepted", func(t *testing.T) {
		f := newFixture(t)
		infra := f.categoryID(t, "Infra & DevOps")
		id := f.proposedCategory(t, "Kubernetes", &infra)
		got := f.edited(t, id, members{"status": "active"})
		assertMembers(t, got, map[string]any{"name": "Kubernetes", "status": "active", "proposal_reason": "Raison fictive", "parent_id": float64(infra)})
		if r := f.review(t, testToken); len(r.ProposedCategories) != 0 {
			t.Errorf("the review still lists %v", r.ProposedCategories)
		}
	})

	t.Run("Renaming a proposal accepts it", func(t *testing.T) {
		f := newFixture(t)
		id := f.proposedCategory(t, "Photo", nil)
		assertMembers(t, f.edited(t, id, members{"name": "Photographie"}),
			map[string]any{"name": "Photographie", "status": "active", "proposal_reason": "Raison fictive"})
	})

	t.Run("Changing the case of a name is a rename", func(t *testing.T) {
		f := newFixture(t)
		id := f.proposedCategory(t, "photo", nil)
		assertMembers(t, f.edited(t, id, members{"name": "Photo"}), map[string]any{"name": "Photo", "status": "active"})
	})

	t.Run("Moving, describing or recolouring does not accept", func(t *testing.T) {
		f := newFixture(t)
		infra, dev := f.categoryID(t, "Infra & DevOps"), f.categoryID(t, "Dev")
		id := f.proposedCategory(t, "Kubernetes", &infra)
		f.edited(t, id, members{"parent_id": dev})
		f.edited(t, id, members{"description": "Des conteneurs."})
		assertMembers(t, f.edited(t, id, members{"color": "#AA0000"}), map[string]any{
			"parent_id": float64(dev), "description": "Des conteneurs.", "color": "#AA0000", "status": "proposed",
		})
	})

	t.Run("Edge spaces written by the AI are no rename", func(t *testing.T) {
		f := newFixture(t)
		id := f.proposedCategory(t, " Photo", nil)
		assertMembers(t, f.edited(t, id, members{"name": "Photo", "color": "#AA0000"}), map[string]any{"color": "#AA0000", "status": "proposed"})
	})

	t.Run("Accepting a subcategory leaves its root proposed", func(t *testing.T) {
		f := newFixture(t)
		photo := f.proposedCategory(t, "Photo", nil)
		film := f.proposedCategory(t, "Argentique", &photo)
		assertMembers(t, f.edited(t, film, members{"status": "active"}), map[string]any{"status": "active"})
		assertMembers(t, f.listed(t, photo), map[string]any{"status": "proposed"})
	})

	t.Run("Accepting a category leaves every category above it proposed", func(t *testing.T) {
		f := newFixture(t)
		photo := f.proposedCategory(t, "Photo", nil)
		film := f.proposedCategory(t, "Argentique", &photo)
		lab := f.proposedCategory(t, "Labo", &film)
		assertMembers(t, f.edited(t, lab, members{"status": "active"}), map[string]any{"status": "active"})
		for _, id := range []int64{film, photo} {
			assertMembers(t, f.listed(t, id), map[string]any{"status": "proposed"})
		}
	})

	t.Run("Another status is refused", func(t *testing.T) {
		f := newFixture(t)
		cuisine := f.categoryID(t, "Cuisine")
		f.refusedEdit(t, cuisine, members{"status": "proposed"}, http.StatusBadRequest, blankType)
		assertMembers(t, f.listed(t, cuisine), map[string]any{"status": "active"})
	})
}

func TestMoveCategory(t *testing.T) {
	t.Parallel()
	// Requirement « A category moves under any other, with all it holds ».
	t.Run("A subcategory moves under another root", func(t *testing.T) {
		f := newFixture(t)
		cloud, dev := f.categoryID(t, "Cloud"), f.categoryID(t, "Dev")
		id := f.newLink(t, testToken, false)
		f.inCategory(t, cloud, id)
		before := f.storedItem(t, f.userID, id)
		assertMembers(t, f.edited(t, cloud, members{"parent_id": dev}), map[string]any{"parent_id": float64(dev), "item_count": float64(1)})
		f.wantStored(t, id, before)
		if item := f.storedItem(t, f.userID, id); item.CategoryID == nil || *item.CategoryID != cloud {
			t.Errorf("the item is in %v, want in Cloud (%d)", item.CategoryID, cloud)
		}
	})

	t.Run("A subcategory becomes a root", func(t *testing.T) {
		f := newFixture(t)
		assertMembers(t, f.edited(t, f.categoryID(t, "Cloud"), members{"parent_id": nil}), map[string]any{"parent_id": nil})
	})

	t.Run("A root without subcategory moves under a root", func(t *testing.T) {
		f := newFixture(t)
		maison := f.categoryID(t, "Maison & quotidien")
		assertMembers(t, f.edited(t, f.categoryID(t, "Cuisine"), members{"parent_id": maison}), map[string]any{"parent_id": float64(maison)})
	})

	t.Run("a category moves under a proposed root", func(t *testing.T) {
		f := newFixture(t)
		photo := f.proposedCategory(t, "Photo", nil)
		assertMembers(t, f.edited(t, f.categoryID(t, "Cuisine"), members{"parent_id": photo}), map[string]any{"parent_id": float64(photo)})
		assertMembers(t, f.listed(t, photo), map[string]any{"status": "proposed"})
	})

	t.Run("A category moves with everything below it", func(t *testing.T) {
		f := newFixture(t)
		dev, java := f.categoryID(t, "Dev"), f.categoryID(t, "Java & Spring")
		id := f.syncLink(t, testToken, false)
		capturedItem(t, f.patchItem(t, testToken, id, members{"is_pinned": true, "category_id": java}.json(t)), http.StatusOK)
		capturedItem(t, f.putProgress(t, testToken, id, `{"read_progress": 0.5}`), http.StatusOK)
		tech := f.under(t, 0, "Tech")
		before := f.storedItem(t, f.userID, id)
		if !before.IsPinned || before.ReadProgress != 0.5 || !slices.Equal(before.UserEdited, []string{"category"}) {
			t.Fatalf("item pinned %v, progress %v, user_edited %v; want pinned, read halfway, its category corrected",
				before.IsPinned, before.ReadProgress, before.UserEdited)
		}
		f.clock.Advance(time.Hour)
		assertMembers(t, f.edited(t, dev, members{"parent_id": tech}), map[string]any{"parent_id": float64(tech), "item_count": float64(1)})
		assertMembers(t, f.listed(t, java), map[string]any{"parent_id": float64(dev)})
		f.wantStored(t, id, before)
	})

	t.Run("A category moves under a subcategory", func(t *testing.T) {
		f := newFixture(t)
		cloud := f.categoryID(t, "Cloud")
		assertMembers(t, f.edited(t, f.categoryID(t, "Cuisine"), members{"parent_id": cloud}), map[string]any{"parent_id": float64(cloud)})
		assertMembers(t, f.listed(t, cloud), map[string]any{"parent_id": float64(f.categoryID(t, "Infra & DevOps"))})
	})

	t.Run("A move that would close a loop is refused", func(t *testing.T) {
		f := newFixture(t)
		dev, tech := f.categoryID(t, "Dev"), f.under(t, 0, "Tech")
		f.edited(t, dev, members{"parent_id": tech})
		rust := f.proposedCategory(t, "Rust", &dev)
		for what, parent := range map[string]int64{"under itself": tech, "under Dev": dev, "under Rust": rust} {
			t.Run(what, func(t *testing.T) {
				f.refusedEdit(t, tech, members{"parent_id": parent}, http.StatusBadRequest, problemCategoryLoop)
			})
		}
	})

	t.Run("A proposal created meanwhile follows the move", func(t *testing.T) {
		f := newFixture(t)
		cuisine, maison := f.categoryID(t, "Cuisine"), f.categoryID(t, "Maison & quotidien")
		for _, listed := range f.categories(t) {
			if listed["parent_id"] == float64(cuisine) {
				t.Fatalf("Cuisine is listed with the subcategory %v", listed["name"])
			}
		}
		f.propose(t, "Desserts", &cuisine)
		assertMembers(t, f.edited(t, cuisine, members{"parent_id": maison}), map[string]any{"parent_id": float64(maison)})
		assertMembers(t, f.listed(t, f.categoryID(t, "Desserts")), map[string]any{"parent_id": float64(cuisine), "status": "proposed"})
	})

	t.Run("An unknown parent is refused at a move", func(t *testing.T) {
		f := newFixture(t)
		cuisine := f.categoryID(t, "Cuisine")
		for what, parent := range f.unknownParents(t) {
			t.Run(what, func(t *testing.T) {
				f.refusedEdit(t, cuisine, members{"parent_id": parent}, http.StatusBadRequest, problemUnknownCategory)
				assertMembers(t, f.listed(t, cuisine), map[string]any{"parent_id": nil})
			})
		}
	})
}

// TestCategoryBodies follows the requirement « The bodies follow the contract strictly »; its merge
// is in categories_merge_test.go.
func TestCategoryBodies(t *testing.T) {
	t.Parallel()
	t.Run("A creation outside the contract is refused", func(t *testing.T) {
		f := newFixture(t)
		for _, body := range []string{
			`{}`, `{"name": null}`, `{"name": 3}`, `{"name": "Photo", "status": "proposed"}`, `{"name": "Photo"} {}`,
			`null`, `[]`, `{"name": "Photo", "parent_id": "1"}`, `{"name": "Photo", "parent_id": 1.5}`, `{"name": "Photo", "color": 3}`,
			`{"NAME": "Photo"}`, `{"Name": null}`, `{"name": "Photo", "name": null}`, `{"name": null, "name": "Photo"}`,
		} {
			t.Run(body, func(t *testing.T) {
				f.refused(t, func() *http.Response { return f.postCategory(t, testToken, body) }, http.StatusBadRequest, blankType)
			})
		}
	})

	t.Run("An edit outside the contract is refused", func(t *testing.T) {
		f := newFixture(t)
		cuisine := f.categoryID(t, "Cuisine")
		for _, body := range []string{
			`{}`, `{"name": null}`, `{"status": null}`, `{"name": null, "color": "#AA0000"}`, `{"status": null, "color": "#AA0000"}`, `{"id": 3}`, `{"name": "Photo"} {}`, `null`, `{"parent_id": "1"}`,
			`{"NAME": "Photo"}`, `{"Name": null}`, `{"Status": null, "color": "#AA0000"}`, `{"name": "Photo", "name": null}`, `{"name": null, "name": "Photo"}`,
		} {
			t.Run(body, func(t *testing.T) {
				f.refused(t, func() *http.Response { return f.patchCategory(t, testToken, cuisine, body) }, http.StatusBadRequest, blankType)
			})
		}
	})

	t.Run("The refusals come in a fixed order", func(t *testing.T) {
		f := newFixture(t)
		cuisine := f.categoryID(t, "Cuisine")
		f.refusedEdit(t, unknownCategoryID, members{"color": "red"}, http.StatusBadRequest, blankType)
		f.refusedEdit(t, unknownCategoryID, members{"icon": "fork.knife"}, http.StatusBadRequest, blankType)
		f.refusedEdit(t, unknownCategoryID, members{"name": "Cuisine"}, http.StatusNotFound, blankType)
		f.refusedEdit(t, f.categoryID(t, "Cloud"), members{"parent_id": unknownCategoryID, "name": "CI/CD"}, http.StatusBadRequest, problemUnknownCategory)
		f.refusedEdit(t, cuisine, members{"parent_id": cuisine, "name": "Plantes"}, http.StatusBadRequest, problemCategoryLoop)
	})

	t.Run("a malformed id is refused", func(t *testing.T) {
		f := newFixture(t)
		for _, id := range []string{"abc", "1.5", "99999999999999999999"} {
			wantBadRequest(t, f.do(t, http.MethodPatch, "/api/categories/"+id, testToken, "application/json", `{"name": "Photo"}`))
			wantBadRequest(t, f.do(t, http.MethodDelete, "/api/categories/"+id, testToken, "", ""))
		}
	})
}

// TestCategoryOwner follows the requirement « Only the owner manages a category » with
// TestCategoryGuards.
func TestCategoryOwner(t *testing.T) {
	t.Parallel()
	t.Run("A deleted category is not edited", func(t *testing.T) {
		f := newFixture(t)
		plantes, cuisine := f.categoryID(t, "Plantes"), f.categoryID(t, "Cuisine")
		f.deletedCategory(t, plantes)
		f.merged(t, cuisine, f.categoryID(t, "Dev"))
		for _, id := range []int64{plantes, cuisine} {
			f.refusedEdit(t, id, members{"name": "Photo"}, http.StatusNotFound, blankType)
		}
	})

	t.Run("A merged category cannot be chosen by hand", func(t *testing.T) {
		f := newFixture(t)
		cuisine := f.categoryID(t, "Cuisine")
		id := f.newLink(t, testToken, false)
		f.merged(t, cuisine, f.categoryID(t, "Plantes"))
		before := f.storedItem(t, f.userID, id)
		assertProblemType(t, f.patchItem(t, testToken, id, `{"category_id": `+strconv.FormatInt(cuisine, 10)+`}`),
			http.StatusBadRequest, problemUnknownCategory)
		f.wantStored(t, id, before)
	})

	t.Run("another user's category is neither edited nor deleted", func(t *testing.T) {
		f := newFixture(t)
		theirs := f.categoryOf(t, f.otherID, "Plantes")
		_, before := f.categoriesOf(t, otherToken)
		f.refusedEdit(t, theirs, members{"name": "Photo"}, http.StatusNotFound, blankType)
		f.refused(t, func() *http.Response { return f.deleteCategory(t, testToken, theirs) }, http.StatusNotFound, blankType)
		if _, after := f.categoriesOf(t, otherToken); after != before {
			t.Errorf("the other user's categories changed:\nbefore %s\nafter  %s", before, after)
		}
	})
}

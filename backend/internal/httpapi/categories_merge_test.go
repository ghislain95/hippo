package httpapi_test

import (
	"context"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow the merge requirements of
// openspec/changes/manage-categories/specs/category-management/spec.md: one subtest per scenario,
// named after it, grouped by requirement.

const problemInvalidMergeTarget = "urn:hippo:problem:invalid-merge-target"

func (f fixture) postMerge(t *testing.T, token string, id int64, body string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPost, categoryPath(id)+"/merge", token, "application/json", body)
}

// merged merges the owner's category id into target and returns the answered target.
func (f fixture) merged(t *testing.T, id, target int64) map[string]any {
	t.Helper()
	got := wantCategory(t, f.postMerge(t, testToken, id, members{"target_id": target}.json(t)), http.StatusOK)
	if idOf(t, got) != target {
		t.Errorf("answered category %v, want the target %d", got["id"], target)
	}
	return got
}

func (f fixture) refusedMerge(t *testing.T, id, target int64, status int, problemType string) {
	t.Helper()
	f.refused(t, func() *http.Response {
		return f.postMerge(t, testToken, id, members{"target_id": target}.json(t))
	}, status, problemType)
}

// wantIn checks that each item of the owner is in the category id.
func (f fixture) wantIn(t *testing.T, id int64, itemIDs ...string) {
	t.Helper()
	for _, itemID := range itemIDs {
		if item := f.storedItem(t, f.userID, itemID); item.CategoryID == nil || *item.CategoryID != id {
			t.Errorf("item %s is in %v, want in %d", itemID, item.CategoryID, id)
		}
	}
}

// filedIn captures n public links of the owner and gives them the category id.
func (f fixture) filedIn(t *testing.T, id int64, n int) []string {
	t.Helper()
	ids := make([]string, n)
	for i := range ids {
		ids[i] = f.syncLink(t, testToken, false)
	}
	f.file(t, id, ids...)
	return ids
}

// under is a category created by the owner under parent, a root when parent is 0.
func (f fixture) under(t *testing.T, parent int64, name string) int64 {
	t.Helper()
	body := members{"name": name}
	if parent != 0 {
		body["parent_id"] = parent
	}
	return idOf(t, f.created(t, body))
}

func TestMergeCategory(t *testing.T) {
	t.Parallel()
	// Requirement « A merge moves what the category holds, then deletes it ».
	t.Run("A proposal is merged into a category", func(t *testing.T) {
		f := newFixture(t)
		infra := f.categoryID(t, "Infra & DevOps")
		kubernetes := idOf(t, f.created(t, members{"name": "Kubernetes", "parent_id": infra, "description": "Des conteneurs.", "color": "#AA0000"}))
		k8s := f.proposedCategory(t, "K8s", &infra)
		own := f.filedIn(t, kubernetes, 1)
		public, private := f.syncLink(t, testToken, false), f.syncLink(t, testToken, true)
		f.file(t, k8s, public, private)
		before := f.listed(t, kubernetes)
		got := f.merged(t, k8s, kubernetes)
		before["item_count"] = float64(3)
		assertMembers(t, got, before)
		assertMembers(t, f.listed(t, kubernetes), before)
		f.wantIn(t, kubernetes, own[0], public, private)
		f.wantNotListed(t, k8s)
		if r := f.review(t, testToken); len(r.ProposedCategories) != 0 {
			t.Errorf("the review still lists %v", r.ProposedCategories)
		}
	})

	t.Run("A merge replaces the category among the others of an item", func(t *testing.T) {
		f := newFixture(t)
		ia, dev := f.categoryID(t, "IA"), f.categoryID(t, "Dev")
		k8s, kubernetes := f.under(t, 0, "K8s"), f.under(t, 0, "Kubernetes")
		id := f.filedAlso(t, ia, k8s, dev)
		assertMembers(t, f.merged(t, k8s, kubernetes), map[string]any{"item_count": float64(1)})
		wantCategories(t, f.listEntry(t, id), ia, dev, kubernetes)
		assertMembers(t, f.listed(t, kubernetes), map[string]any{"item_count": float64(1)})
		wantIDs(t, "Kubernetes", f.list(t, "category="+idKey(kubernetes)).IDs, id)
	})

	t.Run("An item in both categories is in the target once", func(t *testing.T) {
		f := newFixture(t)
		ia := f.categoryID(t, "IA")
		k8s, kubernetes := f.under(t, 0, "K8s"), f.under(t, 0, "Kubernetes")
		source, target, other := f.filedAlso(t, k8s, kubernetes), f.filedAlso(t, kubernetes, k8s), f.filedAlso(t, ia, k8s, kubernetes)
		f.merged(t, k8s, kubernetes)
		wantCategories(t, f.listEntry(t, source), kubernetes)
		wantCategories(t, f.listEntry(t, target), kubernetes)
		wantCategories(t, f.listEntry(t, other), ia, kubernetes)
		assertMembers(t, f.listed(t, kubernetes), map[string]any{"item_count": float64(3)})
	})

	t.Run("The other categories follow the subcategories reunited", func(t *testing.T) {
		f := newFixture(t)
		ia, dev, photo := f.categoryID(t, "IA"), f.categoryID(t, "Dev"), f.under(t, 0, "Photo")
		theirs, tools := f.under(t, photo, "Outils"), f.under(t, dev, "Outils")
		id := f.filedAlso(t, ia, theirs)
		f.merged(t, photo, dev)
		item := f.listEntry(t, id)
		wantCategories(t, item, ia, tools)
		if stored := f.storedItem(t, f.userID, id); len(stored.UserEdited) != 0 {
			t.Errorf("user_edited = %v, want empty as before", stored.UserEdited)
		}
	})

	t.Run("Subcategories move under the target", func(t *testing.T) {
		f := newFixture(t)
		dev, ia := f.categoryID(t, "Dev"), f.categoryID(t, "IA")
		java, data := f.categoryID(t, "Java & Spring"), f.categoryID(t, "Bases de données")
		f.edited(t, ia, members{"color": "#3A7D44"})
		f.edited(t, data, members{"color": "#AA0000"})
		inJava, inData := f.filedIn(t, java, 2), f.filedIn(t, data, 1)
		f.merged(t, dev, ia)
		for _, id := range []int64{java, data, f.categoryID(t, "Front & mobile"), f.categoryID(t, "Architecture & pratiques")} {
			assertMembers(t, f.listed(t, id), map[string]any{"parent_id": float64(ia)})
		}
		assertMembers(t, f.listed(t, java), map[string]any{"color": nil, "display_color": "#3A7D44", "item_count": float64(2)})
		assertMembers(t, f.listed(t, data), map[string]any{"color": "#AA0000", "display_color": "#AA0000", "item_count": float64(1)})
		f.wantIn(t, java, inJava...)
		f.wantIn(t, data, inData...)
		f.wantNotListed(t, dev)
	})

	t.Run("A subcategory is merged into its own root", func(t *testing.T) {
		f := newFixture(t)
		cloud, infra := f.categoryID(t, "Cloud"), f.categoryID(t, "Infra & DevOps")
		ids := f.filedIn(t, cloud, 1)
		f.merged(t, cloud, infra)
		f.wantIn(t, infra, ids...)
		f.wantNotListed(t, cloud)
	})

	t.Run("A root without subcategory is merged into a subcategory", func(t *testing.T) {
		f := newFixture(t)
		cuisine, tips := f.categoryID(t, "Cuisine"), f.categoryID(t, "Astuces pratiques")
		ids := f.filedIn(t, cuisine, 1)
		f.merged(t, cuisine, tips)
		f.wantIn(t, tips, ids...)
	})

	t.Run("The items go to the target, not to its subcategory of the same name", func(t *testing.T) {
		f := newFixture(t)
		infra, inner := f.categoryID(t, "Infra & DevOps"), f.categoryID(t, "Cloud")
		root := f.under(t, 0, "Cloud")
		ids := f.filedIn(t, root, 1)
		f.merged(t, root, infra)
		f.wantIn(t, infra, ids...)
		assertMembers(t, f.listed(t, inner), map[string]any{"item_count": float64(0)})
	})

	t.Run("An item being analysed moves with its category", func(t *testing.T) {
		f := newAnalysisFixture(t)
		cuisine, plantes := f.categoryID(t, "Cuisine"), f.categoryID(t, "Plantes")
		id := f.extracted(t, "a")
		f.answered(t, id, store.CategoryChoice{ID: cuisine})
		f.retry(t, testToken, id)
		batchID := f.submit(t, id)
		f.merged(t, cuisine, plantes)
		if item := f.storedItem(t, f.userID, id); item.Status != "submitted" {
			t.Errorf("the item is %s after the merge, want submitted", item.Status)
		}
		if settled, err := f.store.SettleItem(context.Background(), f.userID, batchID, id, store.OutcomeErrored, 0); err != nil || settled != store.SettledExtracted {
			t.Fatalf("SettleItem = %v, %v", settled, err)
		}
		f.wantIn(t, plantes, id)
		if item := f.storedItem(t, f.userID, id); item.Status != "extracted" || string(item.FicheJSON) != tipFiche {
			t.Errorf("item %s with fiche %s, want extracted with its fiche", item.Status, item.FicheJSON)
		}
	})

	t.Run("A merge that fails writes nothing", func(t *testing.T) {
		f := newFixture(t)
		cuisine, plantes := f.categoryID(t, "Cuisine"), f.categoryID(t, "Plantes")
		ids := f.filedIn(t, cuisine, 2)
		storetest.RefuseItemWrites(t, f.dbPath, f.userID, ids[1], "")
		f.refusedMerge(t, cuisine, plantes, http.StatusInternalServerError, blankType)
		f.wantIn(t, cuisine, ids...)
		f.listed(t, cuisine)
		// The name the merge released first is taken again.
		f.refusedCreation(t, members{"name": "cuisine"}, http.StatusConflict, problemNameTaken)
	})

	t.Run("A category with subcategories is merged into a subcategory", func(t *testing.T) {
		f := newFixture(t)
		cuisine, tips := f.categoryID(t, "Cuisine"), f.categoryID(t, "Astuces pratiques")
		desserts := f.under(t, cuisine, "Desserts")
		inCuisine, inDesserts := f.filedIn(t, cuisine, 1), f.filedIn(t, desserts, 1)
		assertMembers(t, f.merged(t, cuisine, tips), map[string]any{"item_count": float64(2)})
		f.wantIn(t, tips, inCuisine...)
		f.wantIn(t, desserts, inDesserts...)
		assertMembers(t, f.listed(t, desserts), map[string]any{"name": "Desserts", "parent_id": float64(tips)})
		f.wantNotListed(t, cuisine)
	})

	t.Run("A subcategory moved by a merge keeps what is below it", func(t *testing.T) {
		f := newFixture(t)
		java, ia := f.categoryID(t, "Java & Spring"), f.categoryID(t, "IA")
		boot := f.under(t, java, "Spring Boot")
		id := f.filedIn(t, boot, 1)[0]
		before := f.storedItem(t, f.userID, id)
		f.clock.Advance(time.Hour)
		f.merged(t, f.categoryID(t, "Dev"), ia)
		assertMembers(t, f.listed(t, java), map[string]any{"parent_id": float64(ia), "item_count": float64(1)})
		assertMembers(t, f.listed(t, boot), map[string]any{"parent_id": float64(java)})
		f.wantStored(t, id, before)
	})

	// Requirement « A merge reunites the subcategories of the same name ».
	t.Run("Subcategories of the same normalised name are reunited", func(t *testing.T) {
		f := newFixture(t)
		dev := f.categoryID(t, "Dev")
		tools := idOf(t, f.created(t, members{"name": "Outils", "parent_id": dev, "description": "Les outils.", "color": "#AA0000"}))
		photo := f.under(t, 0, "Photo")
		theirs, film := f.under(t, photo, "OUTILS"), f.under(t, photo, "Argentique")
		inTools, inTheirs, inFilm := f.filedIn(t, tools, 2), f.filedIn(t, theirs, 1), f.filedIn(t, film, 1)
		f.merged(t, photo, dev)
		assertMembers(t, f.listed(t, tools), map[string]any{
			"name": "Outils", "description": "Les outils.", "color": "#AA0000", "parent_id": float64(dev), "item_count": float64(3),
		})
		assertMembers(t, f.listed(t, film), map[string]any{"parent_id": float64(dev), "item_count": float64(1)})
		f.wantIn(t, tools, append(inTools, inTheirs...)...)
		f.wantIn(t, film, inFilm...)
		f.wantNotListed(t, photo, theirs)
	})

	t.Run("A deleted subcategory of the target reunites nothing", func(t *testing.T) {
		f := newFixture(t)
		dev := f.categoryID(t, "Dev")
		f.deletedCategory(t, f.under(t, dev, "Outils"))
		photo := f.under(t, 0, "Photo")
		tools := f.under(t, photo, "Outils")
		f.merged(t, photo, dev)
		assertMembers(t, f.listed(t, tools), map[string]any{"name": "Outils", "parent_id": float64(dev)})
	})

	t.Run("Subcategories are reunited level after level", func(t *testing.T) {
		f := newFixture(t)
		dev := f.categoryID(t, "Dev")
		tools := f.under(t, dev, "Outils")
		tests := f.under(t, tools, "Tests")
		photo := f.under(t, 0, "Photo")
		theirTools := f.under(t, photo, "outils")
		theirTests, retouch := f.under(t, theirTools, "TESTS"), f.under(t, theirTools, "Retouche")
		items := map[int64]string{}
		for _, id := range []int64{dev, tools, tests, photo, theirTools, theirTests, retouch} {
			items[id] = f.filedIn(t, id, 1)[0]
		}
		f.merged(t, photo, dev)
		f.wantIn(t, dev, items[dev], items[photo])
		f.wantIn(t, tools, items[tools], items[theirTools])
		f.wantIn(t, tests, items[tests], items[theirTests])
		f.wantIn(t, retouch, items[retouch])
		assertMembers(t, f.listed(t, tools), map[string]any{"name": "Outils", "parent_id": float64(dev), "item_count": float64(5)})
		assertMembers(t, f.listed(t, tests), map[string]any{"name": "Tests", "parent_id": float64(tools), "item_count": float64(2)})
		assertMembers(t, f.listed(t, retouch), map[string]any{"name": "Retouche", "parent_id": float64(tools), "item_count": float64(1)})
		f.wantNotListed(t, photo, theirTools, theirTests)
	})

	t.Run("A category merged into its parent gives its place to the one of the same name it holds", func(t *testing.T) {
		f := newFixture(t)
		infra, cloud := f.categoryID(t, "Infra & DevOps"), f.categoryID(t, "Cloud")
		lower := f.under(t, cloud, "cloud")
		inCloud, inLower := f.filedIn(t, cloud, 1), f.filedIn(t, lower, 1)
		f.merged(t, cloud, infra)
		f.wantIn(t, infra, inCloud...)
		f.wantIn(t, lower, inLower...)
		assertMembers(t, f.listed(t, lower), map[string]any{"name": "cloud", "parent_id": float64(infra), "item_count": float64(1)})
		f.wantNotListed(t, cloud)
	})

	t.Run("A category merged above its parent is reunited with the branch it leaves", func(t *testing.T) {
		f := newFixture(t)
		tech := f.under(t, 0, "Tech")
		dev := f.under(t, tech, "Dev")
		tools := f.under(t, dev, "Outils")
		secondDev := f.under(t, tools, "Dev")
		secondTools := f.under(t, secondDev, "Outils")
		inDev, inTools := f.filedIn(t, secondDev, 1), f.filedIn(t, secondTools, 1)
		f.merged(t, tools, tech)
		f.wantIn(t, dev, inDev...)
		f.wantIn(t, secondTools, inTools...)
		assertMembers(t, f.listed(t, secondTools), map[string]any{"name": "Outils", "parent_id": float64(dev), "item_count": float64(1)})
		f.wantNotListed(t, tools, secondDev)
	})

	// Requirement « An active category makes the proposal it is merged into active ».
	t.Run("An active category makes a proposed target active", func(t *testing.T) {
		f := newFixture(t)
		recettes := f.proposedCategory(t, "Recettes", nil)
		assertMembers(t, f.merged(t, f.categoryID(t, "Cuisine"), recettes),
			map[string]any{"status": "active", "proposal_reason": "Raison fictive"})
	})

	t.Run("A proposal leaves a proposed target proposed", func(t *testing.T) {
		f := newFixture(t)
		one, two := f.proposedCategory(t, "Recettes", nil), f.proposedCategory(t, "Plats", nil)
		assertMembers(t, f.merged(t, one, two), map[string]any{"status": "proposed"})
	})

	t.Run("Each reunited pair is considered on its own", func(t *testing.T) {
		f := newFixture(t)
		source, target := f.proposedCategory(t, "Photo", nil), f.proposedCategory(t, "Image", nil)
		f.under(t, source, "Outils")
		f.proposedCategory(t, "Argentique", &source)
		tools, film := f.proposedCategory(t, "Outils", &target), f.proposedCategory(t, "Argentique", &target)
		f.merged(t, source, target)
		for id, status := range map[int64]string{tools: "active", film: "proposed", target: "proposed"} {
			assertMembers(t, f.listed(t, id), map[string]any{"status": status})
		}
	})

	t.Run("A subcategory made active leaves its root proposed", func(t *testing.T) {
		f := newFixture(t)
		root := f.proposedCategory(t, "Photo", nil)
		sub := f.proposedCategory(t, "Argentique", &root)
		assertMembers(t, f.merged(t, f.categoryID(t, "Cuisine"), sub), map[string]any{"status": "active"})
		assertMembers(t, f.listed(t, root), map[string]any{"status": "proposed"})
	})

	t.Run("A pair reunited two levels down is considered on its own", func(t *testing.T) {
		f := newFixture(t)
		source, target := f.proposedCategory(t, "Photo", nil), f.proposedCategory(t, "Image", nil)
		theirTools, tools := f.proposedCategory(t, "Outils", &source), f.proposedCategory(t, "Outils", &target)
		f.under(t, theirTools, "Tests")
		tests := f.proposedCategory(t, "Tests", &tools)
		f.merged(t, source, target)
		for id, status := range map[int64]string{tests: "active", tools: "proposed", target: "proposed"} {
			assertMembers(t, f.listed(t, id), map[string]any{"status": status})
		}
	})

	// Requirement « A merge keeps pins, corrections and analyses ».
	t.Run("Pins and corrections are kept", func(t *testing.T) {
		f := newFixture(t)
		cuisine, plantes := f.categoryID(t, "Cuisine"), f.categoryID(t, "Plantes")
		pinned := f.filedIn(t, cuisine, 1)[0]
		f.patchOK(t, pinned, `{"is_pinned": true}`)
		plain := f.syncLink(t, testToken, false)
		f.answered(t, plain, store.CategoryChoice{ID: cuisine})
		edited := f.storedItem(t, f.userID, pinned).UserEdited
		analysedAt := f.storedItem(t, f.userID, plain).AnalyzedAt
		f.clock.Advance(time.Hour)
		f.merged(t, cuisine, plantes)
		wantIDs(t, "items of Plantes", f.list(t, params("category", idKey(plantes))).IDs, pinned, plain)
		after := f.storedItem(t, f.userID, pinned)
		if !after.IsPinned || !slices.Equal(after.UserEdited, edited) || !slices.Equal(edited, []string{"category"}) {
			t.Errorf("pinned %v, user_edited %v; want pinned and %v", after.IsPinned, after.UserEdited, edited)
		}
		if item := f.storedItem(t, f.userID, plain); len(item.UserEdited) != 0 || !item.AnalyzedAt.Equal(*analysedAt) {
			t.Errorf("user_edited %v, analyzed_at %v; want none and %v", item.UserEdited, item.AnalyzedAt, analysedAt)
		}
	})

	t.Run("A corrected category stays locked on the target", func(t *testing.T) {
		f := newAnalysisFixture(t)
		cuisine, plantes := f.categoryID(t, "Cuisine"), f.categoryID(t, "Plantes")
		id := f.analysedLink(t, "a", "go", "testing")
		f.file(t, cuisine, id)
		f.merged(t, cuisine, plantes)
		f.retry(t, testToken, id)
		f.answered(t, id, store.CategoryChoice{ID: f.categoryID(t, "Dev")})
		f.wantIn(t, plantes, id)
	})

	t.Run("A merge brings nothing back to the review", func(t *testing.T) {
		f := newFixture(t)
		cuisine := f.categoryID(t, "Cuisine")
		for range 2 {
			f.answered(t, f.syncLink(t, testToken, false), store.CategoryChoice{ID: cuisine})
		}
		f.clock.Advance(time.Minute)
		f.reviewedAt(t, f.userID, f.clock.Now())
		f.clock.Advance(time.Minute)
		f.merged(t, cuisine, f.categoryID(t, "Plantes"))
		if r := f.review(t, testToken); len(r.Items) != 0 {
			t.Errorf("the review lists %d items, want none", len(r.Items))
		}
		if queue, err := f.store.AnalysisQueue(context.Background(), f.userID, 200); err != nil || len(queue) != 0 {
			t.Errorf("queue = %v, %v; want empty", queue, err)
		}
	})

	// Requirement « A merge is refused when its target cannot be one ».
	t.Run("A category is not merged into itself", func(t *testing.T) {
		f := newFixture(t)
		cuisine := f.categoryID(t, "Cuisine")
		f.refusedMerge(t, cuisine, cuisine, http.StatusBadRequest, problemInvalidMergeTarget)
	})

	t.Run("A root is not merged into its own subcategory", func(t *testing.T) {
		f := newFixture(t)
		f.refusedMerge(t, f.categoryID(t, "Dev"), f.categoryID(t, "Java & Spring"), http.StatusBadRequest, problemInvalidMergeTarget)
	})

	t.Run("An unknown target is refused", func(t *testing.T) {
		f := newFixture(t)
		cuisine := f.categoryID(t, "Cuisine")
		for what, target := range f.unknownParents(t) {
			t.Run(what, func(t *testing.T) {
				f.refusedMerge(t, cuisine, target, http.StatusBadRequest, problemUnknownCategory)
				f.listed(t, cuisine)
			})
		}
	})

	t.Run("A category is not merged into a category further below", func(t *testing.T) {
		f := newFixture(t)
		tech := f.under(t, 0, "Tech")
		f.edited(t, f.categoryID(t, "Dev"), members{"parent_id": tech})
		f.refusedMerge(t, tech, f.categoryID(t, "Java & Spring"), http.StatusBadRequest, problemInvalidMergeTarget)
	})

	// Requirement « A merge sent again answers its target ».
	t.Run("A merge sent twice", func(t *testing.T) {
		f := newFixture(t)
		cuisine, plantes := f.categoryID(t, "Cuisine"), f.categoryID(t, "Plantes")
		f.filedIn(t, cuisine, 1)
		first := f.merged(t, cuisine, plantes)
		f.clock.Advance(time.Hour)
		f.writesNothing(t, func() { assertMembers(t, f.merged(t, cuisine, plantes), first) })
	})

	t.Run("A merge sent again after the target was merged", func(t *testing.T) {
		f := newFixture(t)
		cuisine, plantes, games := f.categoryID(t, "Cuisine"), f.categoryID(t, "Plantes"), f.categoryID(t, "Jeux vidéo")
		f.merged(t, cuisine, plantes)
		f.merged(t, plantes, games)
		f.writesNothing(t, func() { f.merged(t, cuisine, games) })
		f.refusedMerge(t, cuisine, f.categoryID(t, "Dev"), http.StatusNotFound, blankType)
	})

	t.Run("A merge of a category deleted by hand", func(t *testing.T) {
		f := newFixture(t)
		cuisine := f.categoryID(t, "Cuisine")
		f.deletedCategory(t, cuisine)
		f.refusedMerge(t, cuisine, f.categoryID(t, "Plantes"), http.StatusNotFound, blankType)
	})

	// Requirement « Deleting a category is repeatable », its merged half.
	t.Run("Deleting a merged category", func(t *testing.T) {
		f := newFixture(t)
		cuisine, plantes := f.categoryID(t, "Cuisine"), f.categoryID(t, "Plantes")
		id := f.newLink(t, testToken, false)
		f.merged(t, cuisine, plantes)
		f.clock.Advance(time.Hour)
		f.writesNothing(t, func() { f.deletedCategory(t, cuisine) })
		f.answered(t, id, store.CategoryChoice{ID: cuisine})
		f.wantIn(t, plantes, id)
	})

	// Requirement « The tombstone of a category holds no content », its merged half.
	t.Run("A merged category leaves no content", func(t *testing.T) {
		f := newFixture(t)
		const marker = "zanzibar"
		source, target := f.under(t, 0, marker), f.under(t, 0, "Autre")
		f.created(t, members{"name": "Outils", "parent_id": source, "description": marker})
		f.under(t, target, "Outils")
		f.merged(t, source, target)
		for _, line := range storetest.CategoryRows(t, f.dbPath) {
			if strings.Contains(line, marker) {
				t.Errorf("a category still holds content: %s", line)
			}
		}
		f.under(t, 0, marker) // the name is free
	})

	// Requirement « The bodies follow the contract strictly », its merge.
	t.Run("A merge outside the contract is refused", func(t *testing.T) {
		f := newFixture(t)
		cuisine, plantes := f.categoryID(t, "Cuisine"), idKey(f.categoryID(t, "Plantes"))
		for _, body := range []string{
			`{}`, `{"target_id": null}`, `{"target_id": 0}`, `{"target_id": -1}`, `{"target_id": ` + plantes + `, "name": "x"}`,
			`{"target_id": "` + plantes + `"}`, `{"target_id": ` + plantes + `.5}`, `{"target_id": ` + plantes + `} {}`, `null`,
			`{"TARGET_ID": ` + plantes + `}`, `{"target_id": ` + plantes + `, "target_id": null}`,
		} {
			t.Run(body, func(t *testing.T) {
				f.refused(t, func() *http.Response { return f.postMerge(t, testToken, cuisine, body) }, http.StatusBadRequest, blankType)
				f.listed(t, cuisine)
			})
		}
	})

	t.Run("the refusals of a merge come in a fixed order", func(t *testing.T) {
		f := newFixture(t)
		dev := f.categoryID(t, "Dev")
		f.refused(t, func() *http.Response { return f.postMerge(t, testToken, unknownCategoryID, `{"target_id": 0}`) }, http.StatusBadRequest, blankType)
		f.refusedMerge(t, unknownCategoryID, unknownCategoryID, http.StatusNotFound, blankType)
		f.refusedMerge(t, dev, dev, http.StatusBadRequest, problemInvalidMergeTarget)
		f.refusedMerge(t, dev, f.categoryID(t, "Java & Spring"), http.StatusBadRequest, problemInvalidMergeTarget)
		wantBadRequest(t, f.do(t, http.MethodPost, "/api/categories/abc/merge", testToken, "application/json", `{"target_id": 1}`))
	})
}

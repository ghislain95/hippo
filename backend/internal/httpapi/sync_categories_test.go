package httpapi_test

import (
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// nextCategories is the incremental sync with token, checked to hold exactly the categories ids, in
// their order.
func (f fixture) nextCategories(t *testing.T, token string, ids ...int64) syncPage {
	t.Helper()
	p := f.syncOK(t, testToken, params("sync_token", token))
	want := make([]string, 0, len(ids))
	for _, id := range ids {
		want = append(want, "categories:"+idKey(id))
	}
	wantIDs(t, "entries", p.entries(), want...)
	return p
}

// TestSyncCategoryColors follows the requirement « A category whose displayed colour changes comes
// with it » of openspec/changes/category-levels/specs/offline-sync/spec.md.
func TestSyncCategoryColors(t *testing.T) {
	t.Parallel()
	// family is a root and its live subcategory without colour, the root coloured when color is
	// set.
	family := func(t *testing.T, f fixture, color *string) (root, sub int64) {
		t.Helper()
		root = f.category(t, f.userID, "Racine", nil)
		sub = f.category(t, f.userID, "Sous", &root)
		if color != nil {
			storetest.SetCategoryColor(t, f.dbPath, f.userID, root, color)
		}
		return root, sub
	}
	next := func(t *testing.T, f fixture, token string, ids ...int64) syncPage {
		t.Helper()
		return f.nextCategories(t, token, ids...)
	}

	t.Run("A recoloured root comes with the subcategories that inherit", func(t *testing.T) {
		f := newFixture(t)
		// Written by the API, with the fixture's clock: the subcategory's updated_at is compared.
		root := idOf(t, f.created(t, members{"name": "Racine"}))
		sub := f.created(t, members{"name": "Sous", "parent_id": root})
		f.created(t, members{"name": "Colorée", "parent_id": root, "color": "#AA0000"})
		f.deletedCategory(t, idOf(t, f.created(t, members{"name": "Supprimée", "parent_id": root})))
		_, token := f.fullSync(t)
		f.clock.Advance(time.Hour)
		f.edited(t, root, members{"color": "#3A7D44"})
		p := next(t, f, token, root, idOf(t, sub))
		got := row(t, p.Categories, key(sub))
		assertMembers(t, got, map[string]any{"color": nil, "display_color": "#3A7D44", "name": "Sous", "status": "active"})
		if !laterThan(t, got["updated_at"], sub["updated_at"]) {
			t.Errorf("updated_at %v → %v, want later", sub["updated_at"], got["updated_at"])
		}
	})

	t.Run("A root that loses its colour comes with the subcategories that inherit", func(t *testing.T) {
		f := newFixture(t)
		root, sub := family(t, f, ptrTo("#3A7D44"))
		_, token := f.fullSync(t)
		f.edited(t, root, members{"color": nil})
		p := next(t, f, token, root, sub)
		for _, id := range []int64{root, sub} {
			assertMembers(t, row(t, p.Categories, idKey(id)), map[string]any{"color": nil, "display_color": devBlue})
		}
	})

	t.Run("A colour that displays the same brings the root only", func(t *testing.T) {
		f := newFixture(t)
		root, _ := family(t, f, nil)
		_, token := f.fullSync(t)
		f.edited(t, root, members{"color": devBlue})
		p := next(t, f, token, root)
		assertMembers(t, row(t, p.Categories, idKey(root)), map[string]any{"color": devBlue, "display_color": devBlue})
	})

	t.Run("A subcategory moved under a coloured root comes with its colour", func(t *testing.T) {
		f := newFixture(t)
		_, sub := family(t, f, nil)
		other := f.category(t, f.userID, "Autre", nil)
		storetest.SetCategoryColor(t, f.dbPath, f.userID, other, ptrTo("#3A7D44"))
		_, token := f.fullSync(t)
		f.edited(t, sub, members{"parent_id": other})
		p := next(t, f, token, sub)
		assertMembers(t, row(t, p.Categories, idKey(sub)), map[string]any{"color": nil, "display_color": "#3A7D44"})
	})

	t.Run("A recoloured category comes with every level that inherits from it", func(t *testing.T) {
		f := newFixture(t)
		ids := f.branch(t, "Un", "Deux", "Trois")
		red := f.category(t, f.userID, "Rouge", &ids[0])
		storetest.SetCategoryColor(t, f.dbPath, f.userID, red, ptrTo("#AA0000"))
		f.category(t, f.userID, "Sous rouge", &red)
		_, token := f.fullSync(t)
		f.edited(t, ids[0], members{"color": "#3A7D44"})
		p := next(t, f, token, ids...)
		for _, id := range ids {
			assertMembers(t, row(t, p.Categories, idKey(id)), map[string]any{"display_color": "#3A7D44"})
		}
	})

	t.Run("a recoloured subcategory comes with those below it, parent first whatever the ids", func(t *testing.T) {
		f := newFixture(t)
		ids := f.branch(t, "Un", "Deux", "Trois")
		late := f.category(t, f.userID, "Entre", &ids[1])
		storetest.SetCategoryParent(t, f.dbPath, f.userID, ids[2], &late) // the lower one has the lower id
		_, token := f.fullSync(t)
		f.edited(t, ids[1], members{"color": "#3A7D44"})
		next(t, f, token, ids[1], late, ids[2])
	})

	t.Run("A moved category brings the levels below whose colour changes", func(t *testing.T) {
		f := newFixture(t)
		ids := f.branch(t, "Un", "Deux")
		red := f.category(t, f.userID, "Rouge", &ids[0])
		storetest.SetCategoryColor(t, f.dbPath, f.userID, red, ptrTo("#AA0000"))
		target := f.category(t, f.userID, "Cible", nil)
		storetest.SetCategoryColor(t, f.dbPath, f.userID, target, ptrTo("#3A7D44"))
		for _, id := range []int64{ids[0], ids[1], red} {
			f.inCategory(t, id, f.syncLink(t, testToken, false))
		}
		_, token := f.fullSync(t)
		f.edited(t, ids[0], members{"parent_id": target})
		p := next(t, f, token, ids...)
		for _, id := range ids {
			assertMembers(t, row(t, p.Categories, idKey(id)), map[string]any{"color": nil, "display_color": "#3A7D44"})
		}
	})

	t.Run("A category moved with its own colour comes alone", func(t *testing.T) {
		f := newFixture(t)
		dev := f.categoryID(t, "Dev") // coloured by the palette
		f.filedIn(t, dev, 1)
		f.filedIn(t, f.categoryID(t, "Java & Spring"), 1)
		tech := f.under(t, 0, "Tech")
		f.edited(t, tech, members{"color": "#AA0000"})
		_, token := f.fullSync(t)
		f.edited(t, dev, members{"parent_id": tech})
		p := next(t, f, token, dev)
		assertMembers(t, row(t, p.Categories, idKey(dev)), map[string]any{"parent_id": float64(tech), "display_color": startingPalette["Dev"]})
	})

	t.Run("A merge brings the levels below whose colour changes", func(t *testing.T) {
		f := newFixture(t)
		ids := f.branch(t, "Photo", "Argentique", "Labo")
		storetest.SetCategoryColor(t, f.dbPath, f.userID, ids[0], ptrTo("#AA0000"))
		_, token := f.fullSync(t)
		f.merged(t, ids[0], f.categoryID(t, "Dev"))
		p := f.syncOK(t, testToken, params("sync_token", token))
		wantIDs(t, "entries", p.entries(), "categories:"+idKey(ids[1]), "categories:"+idKey(ids[2]), "deleted.categories:"+idKey(ids[0]))
		for _, id := range ids[1:] {
			assertMembers(t, row(t, p.Categories, idKey(id)), map[string]any{"color": nil, "display_color": startingPalette["Dev"]})
		}
	})

	t.Run("a recoloured root brings no subcategory of another user", func(t *testing.T) {
		f := newFixture(t)
		root, sub := family(t, f, nil)
		theirs := storetest.AddCategory(t, f.dbPath, f.otherID, storetest.NewCategory{Name: "Racine fictive", Status: "active"})
		storetest.AddCategory(t, f.dbPath, f.otherID, storetest.NewCategory{Name: "Sous fictive", ParentID: &theirs, Status: "active"})
		before, _ := f.categoriesOf(t, otherToken)
		_, token := f.fullSync(t)
		f.edited(t, root, members{"color": "#3A7D44"})
		next(t, f, token, root, sub)
		after, _ := f.categoriesOf(t, otherToken)
		for i := range before {
			assertMembers(t, after[i], before[i])
		}
	})
}

// TestSyncCategoryChanges follows the requirements « A change of the categories comes with the rows
// it changes » and « A merge is answered after what left the category » of the same delta.
func TestSyncCategoryChanges(t *testing.T) {
	t.Parallel()
	t.Run("A created, an edited and a deleted category come", func(t *testing.T) {
		f := newFixture(t)
		cloud, cuisine, plantes := f.categoryID(t, "Cloud"), f.categoryID(t, "Cuisine"), f.categoryID(t, "Plantes")
		_, token := f.fullSync(t)
		created := f.under(t, 0, "Photo")
		f.edited(t, cloud, members{"name": "Nuage"})
		f.deletedCategory(t, plantes)
		f.edited(t, cuisine, members{"name": "Cuisine", "parent_id": nil, "status": "active"})
		p := f.syncOK(t, testToken, params("sync_token", token))
		wantIDs(t, "entries", p.entries(), "categories:"+idKey(created), "categories:"+idKey(cloud), "deleted.categories:"+idKey(plantes))
		assertMembers(t, row(t, p.Categories, idKey(cloud)), map[string]any{"name": "Nuage"})
	})

	t.Run("A merge comes with its items, its subcategories and its tombstones", func(t *testing.T) {
		f := newFixture(t)
		dev := f.categoryID(t, "Dev")
		tools := f.under(t, dev, "Outils")
		photo := f.under(t, 0, "Photo")
		film, theirs := f.under(t, photo, "Argentique"), f.under(t, photo, "Outils")
		inPhoto, inTheirs := f.filedIn(t, photo, 1)[0], f.filedIn(t, theirs, 1)[0]
		_, token := f.fullSync(t)
		f.merged(t, photo, dev)
		p := f.syncOK(t, testToken, params("sync_token", token))
		wantSameIDs(t, "entries", p.entries(), "items:"+inPhoto, "items:"+inTheirs, "categories:"+idKey(film),
			"deleted.categories:"+idKey(photo), "deleted.categories:"+idKey(theirs))
		assertMembers(t, row(t, p.Items, inPhoto), map[string]any{"category_id": float64(dev)})
		assertMembers(t, row(t, p.Items, inTheirs), map[string]any{"category_id": float64(tools)})
		assertMembers(t, row(t, p.Categories, idKey(film)), map[string]any{"parent_id": float64(dev)})
	})

	t.Run("A merge comes with the items it is another category of", func(t *testing.T) {
		f := newFixture(t)
		ia, k8s, kubernetes := f.categoryID(t, "IA"), f.under(t, 0, "K8s"), f.under(t, 0, "Kubernetes")
		id := f.filedAlso(t, ia, k8s)
		_, token := f.fullSync(t)
		f.merged(t, k8s, kubernetes)
		p := f.syncOK(t, testToken, params("sync_token", token))
		wantIDs(t, "entries", p.entries(), "items:"+id, "deleted.categories:"+idKey(k8s))
		wantCategories(t, row(t, p.Items, id), ia, kubernetes)
	})

	t.Run("A target made active comes", func(t *testing.T) {
		f := newFixture(t)
		cuisine, root := f.categoryID(t, "Cuisine"), f.proposedCategory(t, "Recettes", nil)
		_, token := f.fullSync(t)
		f.merged(t, cuisine, root)
		p := f.syncOK(t, testToken, params("sync_token", token))
		wantIDs(t, "entries", p.entries(), "categories:"+idKey(root), "deleted.categories:"+idKey(cuisine))
		assertMembers(t, row(t, p.Categories, idKey(root)), map[string]any{"status": "active"})
	})

	t.Run("The tombstones of a merge come last", func(t *testing.T) {
		f := newFixture(t)
		source, target := f.under(t, 0, "Source"), f.proposedCategory(t, "Cible", nil)
		joined, moved := f.under(t, source, "Outils"), f.under(t, source, "Argentique")
		f.under(t, target, "Outils")
		// The item of the reunited subcategory is the oldest: the order is not that of the categories.
		inJoined := f.filedIn(t, joined, 1)
		items := append(inJoined, f.filedIn(t, source, 2)...)
		_, token := f.fullSync(t)
		f.merged(t, source, target)
		var got []string
		for _, p := range f.syncPages(t, testToken, params("sync_token", token, "limit", "1")) {
			got = append(got, p.entries()...)
		}
		want := []string{"categories:" + idKey(target), "categories:" + idKey(moved)}
		for _, id := range items {
			want = append(want, "items:"+id)
		}
		wantIDs(t, "entries", got, append(want, "deleted.categories:"+idKey(joined), "deleted.categories:"+idKey(source))...)
	})
	t.Run("The tombstones of a merge reunited on two levels come deepest first", func(t *testing.T) {
		f := newFixture(t)
		photo := f.under(t, 0, "Photo")
		tools := f.under(t, photo, "Outils")
		tests := f.under(t, tools, "Tests")
		dev := f.categoryID(t, "Dev")
		devTools := f.under(t, dev, "Outils")
		for _, id := range []int64{photo, tools, tests, dev, devTools, f.under(t, devTools, "Tests")} {
			f.filedIn(t, id, 1)
		}
		_, token := f.fullSync(t)
		f.merged(t, photo, dev)
		pages := f.syncPages(t, testToken, params("sync_token", token, "limit", "1"))
		if len(pages) != 6 {
			t.Fatalf("%d pages, want the three items moved and the three tombstones", len(pages))
		}
		var last []string
		for _, p := range pages[3:] {
			last = append(last, p.entries()...)
		}
		wantIDs(t, "last three pages", last,
			"deleted.categories:"+idKey(tests), "deleted.categories:"+idKey(tools), "deleted.categories:"+idKey(photo))
	})
}

package httpapi_test

import (
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/httpapi"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestCategoryIcons follows the requirement « A category has an icon of its own or the nearest one
// above » of openspec/changes/category-icons/specs/category-management/spec.md: one subtest per
// scenario, named after it.
func TestCategoryIcons(t *testing.T) {
	t.Parallel()
	// iconed creates a category of the owner under parent, 0 for a root, with an icon, "" for none.
	iconed := func(t *testing.T, f fixture, parent int64, name, icon string) int64 {
		t.Helper()
		id := f.under(t, parent, name)
		if icon != "" {
			f.edited(t, id, members{"icon": icon})
		}
		return id
	}

	t.Run("An icon is chosen", func(t *testing.T) {
		f := newFixture(t)
		cuisine := f.categoryID(t, "Cuisine")
		before := f.listed(t, cuisine)
		want := map[string]any{
			"icon": "carrot", "display_icon": "carrot", "name": before["name"], "color": before["color"], "description": before["description"],
			"status": "active", "parent_id": nil,
		}
		assertMembers(t, f.edited(t, cuisine, members{"icon": "carrot"}), want)
		assertMembers(t, f.listed(t, cuisine), want)
	})

	t.Run("A category is created with an icon", func(t *testing.T) {
		f := newFixture(t)
		photo := f.created(t, members{"name": "Photo", "icon": "camera"})
		assertMembers(t, photo, map[string]any{"icon": "camera", "display_icon": "camera"})
		film := f.created(t, members{"name": "Argentique", "parent_id": photo["id"]})
		assertMembers(t, film, map[string]any{"icon": nil, "display_icon": "camera"})
		assertMembers(t, f.listed(t, idOf(t, film)), film)
	})

	t.Run("The list gives the icon of the nearest category above that has one", func(t *testing.T) {
		f := newFixture(t)
		ids := f.branch(t, "Un", "Deux", "Trois", "Quatre")
		f.edited(t, ids[0], members{"icon": "book"})
		f.edited(t, ids[2], members{"icon": "film"})
		for i, want := range []map[string]any{
			{"icon": "book", "display_icon": "book"},
			{"icon": nil, "display_icon": "book"},
			{"icon": "film", "display_icon": "film"},
			{"icon": nil, "display_icon": "film"},
		} {
			assertMembers(t, f.listed(t, ids[i]), want)
		}
	})

	t.Run("A category without any icon shows the folder", func(t *testing.T) {
		f := newFixture(t)
		for _, id := range f.branch(t, "Un", "Deux") {
			assertMembers(t, f.listed(t, id), map[string]any{"icon": nil, "display_icon": "folder"})
		}
	})

	t.Run("A null icon inherits again", func(t *testing.T) {
		f := newFixture(t)
		root := iconed(t, f, 0, "Un", "book")
		sub := iconed(t, f, root, "Deux", "film")
		assertMembers(t, f.edited(t, sub, members{"icon": nil}), map[string]any{"icon": nil, "display_icon": "book"})
	})

	t.Run("The folder can be chosen against the icon above", func(t *testing.T) {
		f := newFixture(t)
		sub := iconed(t, f, iconed(t, f, 0, "Un", "book"), "Deux", "")
		assertMembers(t, f.edited(t, sub, members{"icon": "folder"}), map[string]any{"icon": "folder", "display_icon": "folder"})
	})

	t.Run("An icon outside the list is refused", func(t *testing.T) {
		f := newFixture(t)
		cuisine := f.categoryID(t, "Cuisine")
		f.edited(t, cuisine, members{"icon": "cutlery"})
		for _, icon := range []any{"fork.knife", "Carrot", "", 3} {
			f.refusedEdit(t, cuisine, members{"icon": icon}, http.StatusBadRequest, blankType)
		}
		assertMembers(t, f.listed(t, cuisine), map[string]any{"icon": "cutlery"})
		f.refusedCreation(t, members{"name": "Photo", "icon": "fork.knife"}, http.StatusBadRequest, blankType)
	})

	t.Run("Sending the current icon writes nothing", func(t *testing.T) {
		f := newFixture(t)
		cuisine := f.categoryID(t, "Cuisine")
		before := f.edited(t, cuisine, members{"icon": "carrot"})
		f.clock.Advance(time.Hour)
		f.writesNothing(t, func() { assertMembers(t, f.edited(t, cuisine, members{"icon": "carrot"}), before) })
	})

	t.Run("Choosing an icon does not accept a proposal", func(t *testing.T) {
		f := newFixture(t)
		photo := f.proposedCategory(t, "Photo", nil)
		assertMembers(t, f.edited(t, photo, members{"icon": "camera"}), map[string]any{"icon": "camera", "status": "proposed"})
	})

	t.Run("A proposed category takes the icon above it", func(t *testing.T) {
		f := newFixture(t)
		infra := f.categoryID(t, "Infra & DevOps")
		f.edited(t, infra, members{"icon": "server"})
		f.propose(t, "Kubernetes", &infra)
		want := map[string]any{"name": "Kubernetes", "status": "proposed", "icon": nil, "display_icon": "server"}
		assertMembers(t, f.listed(t, f.categoryID(t, "Kubernetes")), want)
		if r := f.review(t, testToken); len(r.ProposedCategories) != 1 {
			t.Errorf("the review lists %v, want Kubernetes", r.ProposedCategories)
		} else {
			assertMembers(t, r.ProposedCategories[0], want)
		}
	})

	t.Run("A merge keeps the icon of the target", func(t *testing.T) {
		f := newFixture(t)
		cuisine := f.categoryID(t, "Cuisine")
		f.edited(t, cuisine, members{"icon": "cutlery"})
		photo := iconed(t, f, 0, "Photo", "camera")
		film := iconed(t, f, photo, "Argentique", "")
		assertMembers(t, f.merged(t, photo, cuisine), map[string]any{"icon": "cutlery", "display_icon": "cutlery"})
		assertMembers(t, f.listed(t, film), map[string]any{"parent_id": float64(cuisine), "icon": nil, "display_icon": "cutlery"})
	})

	t.Run("Another user's icons are never answered nor inherited", func(t *testing.T) {
		f := newFixture(t)
		body := members{"name": "Jardin fictif", "icon": "book"}.json(t)
		theirs := idOf(t, wantCategory(t, f.postCategory(t, otherToken, body), http.StatusCreated))
		f.refusedEdit(t, theirs, members{"icon": "film"}, http.StatusNotFound, blankType)
		rows, _ := f.categoriesOf(t, otherToken)
		assertMembers(t, row(t, rows, idKey(theirs)), map[string]any{"icon": "book", "display_icon": "book"})
		// A row of the owner under the other user's root would be refused by the composite foreign
		// key: every category of the owner shows its own icon or the folder.
		for _, c := range f.categories(t) {
			if c["display_icon"] == "book" {
				t.Errorf("category %v displays the other user's icon", c["name"])
			}
		}
	})

	t.Run("a loop of categories inherits its icons and ends", func(t *testing.T) {
		f := newFixture(t)
		one, two := f.loopedCategories(t)
		underDeadline("an icon in the loop", func() {
			assertMembers(t, f.edited(t, one, members{"icon": "book"}), map[string]any{"icon": "book", "display_icon": "book"})
			assertMembers(t, f.listed(t, two), map[string]any{"icon": nil, "display_icon": "book"})
		})
	})
}

// TestIconKeys checks the keys the store writes itself against the contract's list, which it does not
// know (category-icons design D2).
func TestIconKeys(t *testing.T) {
	t.Parallel()
	t.Run("every key of the migration is in the contract", func(t *testing.T) {
		source, err := os.ReadFile(filepath.Join("..", "store", "migrations", "00016_category_icons.sql"))
		if err != nil {
			t.Fatal(err)
		}
		_, values, found := strings.Cut(string(source), "INSERT INTO category_icons (name, icon) VALUES")
		values, _, ended := strings.Cut(values, ";")
		pairs := regexp.MustCompile(`\('[^']+', '([^']*)'\)`).FindAllStringSubmatch(values, -1)
		if !found || !ended || len(pairs) != 24 {
			t.Fatalf("%d pairs read from the migration, want the 24 former starting categories", len(pairs))
		}
		for _, pair := range pairs {
			if !httpapi.CategoryIcon(pair[1]).Valid() {
				t.Errorf("%q is no icon of the contract", pair[1])
			}
		}
	})
}

// TestSyncCategoryIcons follows the requirement « A category whose displayed icon changes comes with
// it » of openspec/changes/category-icons/specs/offline-sync/spec.md; its scenarios on a migrated
// database are tests of the store (migrations_icons_test.go).
func TestSyncCategoryIcons(t *testing.T) {
	t.Parallel()
	t.Run("A new icon comes with every level that inherits it", func(t *testing.T) {
		f := newFixture(t)
		ids := f.branch(t, "Un", "Deux", "Trois")
		film := f.category(t, f.userID, "Film", &ids[0])
		f.edited(t, film, members{"icon": "film"})
		f.category(t, f.userID, "Sous film", &film)
		_, token := f.fullSync(t)
		f.edited(t, ids[0], members{"icon": "book"})
		p := f.nextCategories(t, token, ids...)
		for _, id := range ids {
			assertMembers(t, row(t, p.Categories, idKey(id)), map[string]any{"display_icon": "book"})
		}
	})

	t.Run("An icon that displays the same brings the category only", func(t *testing.T) {
		f := newFixture(t)
		ids := f.branch(t, "Un", "Deux")
		_, token := f.fullSync(t)
		f.edited(t, ids[0], members{"icon": "folder"})
		p := f.nextCategories(t, token, ids[0])
		assertMembers(t, row(t, p.Categories, idKey(ids[0])), map[string]any{"icon": "folder", "display_icon": "folder"})
	})

	t.Run("A moved category brings the levels below whose icon changes", func(t *testing.T) {
		f := newFixture(t)
		ids := f.branch(t, "Un", "Deux")
		film := f.category(t, f.userID, "Film", &ids[0])
		f.edited(t, film, members{"icon": "film"})
		target := f.category(t, f.userID, "Cible", nil)
		f.edited(t, target, members{"icon": "book"})
		for _, id := range []int64{ids[0], ids[1], film} {
			f.inCategory(t, id, f.syncLink(t, testToken, false))
		}
		_, token := f.fullSync(t)
		f.edited(t, ids[0], members{"parent_id": target})
		p := f.nextCategories(t, token, ids...)
		for _, id := range ids {
			assertMembers(t, row(t, p.Categories, idKey(id)), map[string]any{"icon": nil, "display_icon": "book", "display_color": devBlue})
		}
	})

	t.Run("A merge brings the levels below whose icon changes", func(t *testing.T) {
		f := newFixture(t)
		cuisine := f.categoryID(t, "Cuisine")
		f.edited(t, cuisine, members{"icon": "cutlery"})
		ids := f.branch(t, "Photo", "Argentique", "Labo")
		f.edited(t, ids[0], members{"icon": "camera", "color": startingPalette["Cuisine"]})
		_, token := f.fullSync(t)
		f.merged(t, ids[0], cuisine)
		p := f.syncOK(t, testToken, params("sync_token", token))
		wantIDs(t, "entries", p.entries(), "categories:"+idKey(ids[1]), "categories:"+idKey(ids[2]), "deleted.categories:"+idKey(ids[0]))
		for _, id := range ids[1:] {
			assertMembers(t, row(t, p.Categories, idKey(id)), map[string]any{"icon": nil, "display_icon": "cutlery", "display_color": startingPalette["Cuisine"]})
		}
	})

	t.Run("A category whose icon and colour change comes once", func(t *testing.T) {
		f := newFixture(t)
		ids := f.branch(t, "Un", "Deux")
		_, token := f.fullSync(t)
		before := storetest.CategoryRows(t, f.dbPath)
		f.edited(t, ids[0], members{"icon": "book", "color": "#3A7D44"})
		p := f.nextCategories(t, token, ids...)
		for _, id := range ids {
			assertMembers(t, row(t, p.Categories, idKey(id)), map[string]any{"display_icon": "book", "display_color": "#3A7D44"})
		}
		changed := 0
		for i, line := range storetest.CategoryRows(t, f.dbPath) {
			if line != before[i] {
				changed++
			}
		}
		if changed != 2 {
			t.Errorf("%d categories written, want the root and its subcategory", changed)
		}
	})
}

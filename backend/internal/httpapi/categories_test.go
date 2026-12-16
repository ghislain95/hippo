package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/santhosh-tekuri/jsonschema/v6"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file, categories_edit_test.go and categories_delete_test.go follow
// openspec/changes/manage-categories/specs/category-management/spec.md: one subtest per scenario,
// named after it, grouped by requirement. Proposed categories and the other user's data are written
// by storetest helpers and the store functions of the pipeline.

const (
	problemUnknownCategory  = "urn:hippo:problem:unknown-category"
	problemCategoryLoop     = "urn:hippo:problem:category-loop"
	problemNameTaken        = "urn:hippo:problem:name-taken"
	problemCategoryNotEmpty = "urn:hippo:problem:category-not-empty"
	// unknownCategoryID is an id no category has.
	unknownCategoryID = int64(999999)
	// defaultColor is the display colour of a category when neither it nor its root has one.
	defaultColor = store.DefaultCategoryColor
	// devBlue is the default category colour the deltas of category-palette name: the Dev blue
	// of the category palette.
	devBlue = "#3F71D3"
)

// startingPalette is the colour of each starting root of the category palette chosen on
// 7 December 2026 (openspec/changes/category-palette): the oracle of the tests, written apart
// from the store's starting tree.
var startingPalette = map[string]string{
	"Dev": "#3F71D3", "IA": "#895FC9", "Infra & DevOps": "#088187", "Actu tech": "#667789",
	"Maison & quotidien": "#946F04", "Cuisine": "#BC5805", "Plantes": "#32851B", "Jeux vidéo": "#AD52A7",
	"Voyages & sorties": "#C64955",
}

// members is a JSON object sent as a body.
type members map[string]any

func (m members) json(t *testing.T) string {
	t.Helper()
	raw, err := json.Marshal(m)
	if err != nil {
		t.Fatal(err)
	}
	return string(raw)
}

// categoryPath is the path of the category id.
func categoryPath(id int64) string { return "/api/categories/" + strconv.FormatInt(id, 10) }

func (f fixture) postCategory(t *testing.T, token, body string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPost, "/api/categories", token, "application/json", body)
}

func (f fixture) patchCategory(t *testing.T, token string, id int64, body string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPatch, categoryPath(id), token, "application/json", body)
}

// wantCategory checks the status of a category answer and its schema, and returns its members.
func wantCategory(t *testing.T, resp *http.Response, status int) map[string]any {
	t.Helper()
	raw, category := capturedItem(t, resp, status)
	wantSchema(t, "Category", raw)
	return category
}

// wantSchema checks that raw is a component of the contract.
func wantSchema(t *testing.T, component string, raw []byte) {
	t.Helper()
	instance, err := jsonschema.UnmarshalJSON(bytes.NewReader(raw))
	if err != nil {
		t.Fatalf("parse body: %v", err)
	}
	if err := componentSchema(t, component).Validate(instance); err != nil {
		t.Errorf("body does not match the %s schema: %v\n%s", component, err, raw)
	}
}

// created creates a category of the owner and returns it.
func (f fixture) created(t *testing.T, body members) map[string]any {
	t.Helper()
	return wantCategory(t, f.postCategory(t, testToken, body.json(t)), http.StatusCreated)
}

// edited edits the owner's category id and returns it.
func (f fixture) edited(t *testing.T, id int64, body members) map[string]any {
	t.Helper()
	return wantCategory(t, f.patchCategory(t, testToken, id, body.json(t)), http.StatusOK)
}

// idOf is the id of an answered category.
func idOf(t *testing.T, category map[string]any) int64 {
	t.Helper()
	id, ok := category["id"].(float64)
	if !ok {
		t.Fatalf("id = %#v, want a number", category["id"])
	}
	return int64(id)
}

// categories is GET /api/categories for the owner: a 200 CategoryList of the contract.
func (f fixture) categories(t *testing.T) []map[string]any {
	t.Helper()
	rows, _ := f.categoriesOf(t, testToken)
	return rows
}

// categoriesOf is categories for the owner of token, and the raw body.
func (f fixture) categoriesOf(t *testing.T, token string) ([]map[string]any, string) {
	t.Helper()
	resp := f.get(t, "/api/categories", token)
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read body: %v", err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /api/categories: status = %d, want 200; body %s", resp.StatusCode, raw)
	}
	wantSchema(t, "CategoryList", raw)
	var list struct {
		Categories []map[string]any `json:"categories"`
	}
	if err := json.Unmarshal(raw, &list); err != nil {
		t.Fatalf("decode categories: %v", err)
	}
	return list.Categories, string(raw)
}

// listed is the owner's listed category id.
func (f fixture) listed(t *testing.T, id int64) map[string]any {
	t.Helper()
	return row(t, f.categories(t), idKey(id))
}

// wantNotListed fails when one of ids is listed.
func (f fixture) wantNotListed(t *testing.T, ids ...int64) {
	t.Helper()
	listed := keys(f.categories(t))
	for _, id := range ids {
		if slices.Contains(listed, idKey(id)) {
			t.Errorf("category %d is listed", id)
		}
	}
}

// writesNothing runs do and checks that the next sync, with the token of a sync done just before,
// answers an empty page.
func (f fixture) writesNothing(t *testing.T, do func()) {
	t.Helper()
	_, token := f.fullSync(t)
	do()
	if entries := f.syncOK(t, testToken, params("sync_token", token)).entries(); len(entries) != 0 {
		t.Errorf("the next sync answers %v, want an empty page", entries)
	}
}

// refused runs do, a refused request of the owner, and checks that the list is unchanged.
func (f fixture) refused(t *testing.T, resp func() *http.Response, status int, problemType string) {
	t.Helper()
	_, before := f.categoriesOf(t, testToken)
	f.writesNothing(t, func() { assertProblemType(t, resp(), status, problemType) })
	if _, after := f.categoriesOf(t, testToken); after != before {
		t.Errorf("the list changed:\nbefore %s\nafter  %s", before, after)
	}
}

func (f fixture) refusedCreation(t *testing.T, body members, status int, problemType string) {
	t.Helper()
	f.refused(t, func() *http.Response { return f.postCategory(t, testToken, body.json(t)) }, status, problemType)
}

func (f fixture) refusedEdit(t *testing.T, id int64, body members, status int, problemType string) {
	t.Helper()
	f.refused(t, func() *http.Response { return f.patchCategory(t, testToken, id, body.json(t)) }, status, problemType)
}

// proposedCategory adds a proposed category of the owner.
func (f fixture) proposedCategory(t *testing.T, name string, parentID *int64) int64 {
	t.Helper()
	return storetest.AddCategory(t, f.dbPath, f.userID, storetest.NewCategory{
		Name: name, ParentID: parentID, Status: "proposed", ProposalReason: ptrTo("Raison fictive"),
	})
}

// propose applies, in a batch, a valid response for a new item of the owner that proposes the
// category name under parentID, and returns the item as stored.
func (f fixture) propose(t *testing.T, name string, parentID *int64) store.Item {
	t.Helper()
	id := f.newLink(t, testToken, false)
	f.answered(t, id, store.CategoryChoice{Proposed: &store.ProposedCategory{
		Name: name, ParentID: parentID, Description: "Description fictive", Reason: "Raison fictive",
	}})
	return f.storedItem(t, f.userID, id)
}

// answered applies, in a batch, a valid response for the owner's item id that chooses category.
func (f fixture) answered(t *testing.T, id string, category store.CategoryChoice) {
	t.Helper()
	written, err := f.store.WriteAnalysis(context.Background(), f.userID, f.submit(t, id), id, store.Analysis{
		Type: store.TypeChoice{Key: "tip"}, Template: "tip", Category: category, Tags: []string{"go", "testing"},
		Title: "Un titre fictif", FicheJSON: json.RawMessage(tipFiche), SearchText: "Une astuce fictive.",
		Language: "en", Freshness: "timeless", ContentOK: true, SchemaVersion: 1,
	})
	if err != nil || written.Settlement != store.SettledAnalyzed {
		t.Fatalf("WriteAnalysis = %+v, %v; want the item analysed", written, err)
	}
}

// unknownParents are the ids of a parent that answers unknown-category: one that does not exist,
// a category deleted by hand, a merged one and another user's root.
func (f fixture) unknownParents(t *testing.T) map[string]int64 {
	t.Helper()
	gone, merged := f.category(t, f.userID, "Supprimée", nil), f.category(t, f.userID, "Fusionnée", nil)
	f.deletedCategory(t, gone)
	f.merged(t, merged, f.categoryID(t, "Dev"))
	return map[string]int64{
		"unknown": unknownCategoryID, "deleted by hand": gone, "merged": merged, "another user's": f.categoryOf(t, f.otherID, "Dev"),
	}
}

// startingNames are the starting categories in creation order, a subcategory after its root and
// indented (docs/metier.md section 6).
var startingNames = []string{
	"Dev", "  Java & Spring", "  Bases de données", "  Front & mobile", "  Architecture & pratiques",
	"IA", "  Outils & agents", "  Modèles", "  Usages au quotidien",
	"Infra & DevOps", "  Conteneurs & orchestration", "  CI/CD", "  Cloud", "  Auto-hébergement",
	"Actu tech", "Maison & quotidien", "  Ménage", "  Bricolage", "  Astuces pratiques",
	"Cuisine", "Plantes", "Jeux vidéo", "Voyages & sorties", "  Lille",
}

func TestListCategories(t *testing.T) {
	t.Parallel()
	// Requirement « The categories are listed flat ».
	t.Run("The starting tree is listed", func(t *testing.T) {
		f := newFixture(t)
		rows := f.categories(t)
		if len(rows) != 24 || len(startingNames) != 24 {
			t.Fatalf("%d categories listed, want 24", len(rows))
		}
		var (
			root      any
			rootColor string
			last      int64
		)
		for i, want := range startingNames {
			name, sub := strings.CutPrefix(want, "  ")
			assertMembers(t, rows[i], map[string]any{"name": name, "status": "active", "item_count": float64(0)})
			if sub {
				assertMembers(t, rows[i], map[string]any{"parent_id": root, "color": nil, "display_color": rootColor})
			} else {
				root, rootColor = rows[i]["id"], startingPalette[name]
				assertMembers(t, rows[i], map[string]any{"parent_id": nil, "color": rootColor, "display_color": rootColor})
			}
			if id := idOf(t, rows[i]); id <= last {
				t.Errorf("category %d is listed after %d, want in creation order", id, last)
			} else {
				last = id
			}
		}
	})

	t.Run("A proposed category is listed with its reason", func(t *testing.T) {
		f := newFixture(t)
		infra := f.categoryID(t, "Infra & DevOps")
		id := f.proposedCategory(t, "Kubernetes", &infra)
		assertMembers(t, f.listed(t, id), map[string]any{
			"name": "Kubernetes", "status": "proposed", "proposal_reason": "Raison fictive", "parent_id": float64(infra),
		})
	})

	t.Run("A deleted or merged category is not listed", func(t *testing.T) {
		f := newFixture(t)
		plantes, cuisine := f.categoryID(t, "Plantes"), f.categoryID(t, "Cuisine")
		f.deletedCategory(t, plantes)
		f.merged(t, cuisine, f.categoryID(t, "Dev"))
		f.wantNotListed(t, plantes, cuisine)
		if rows := f.categories(t); len(rows) != 22 {
			t.Errorf("%d categories listed, want 22", len(rows))
		}
	})

	t.Run("The list counts live items, private ones included", func(t *testing.T) {
		f := newFixture(t)
		root := f.category(t, f.userID, "Racine", nil)
		sub := f.category(t, f.userID, "Sous", &root)
		private, gone, public := f.syncLink(t, testToken, true), f.syncLink(t, testToken, false), f.syncLink(t, testToken, false)
		f.inCategory(t, root, private, gone)
		f.inCategory(t, sub, public)
		storetest.DeleteItem(t, f.dbPath, f.userID, gone) // its tombstone still references the root
		assertMembers(t, f.listed(t, root), map[string]any{"item_count": float64(2)})
		assertMembers(t, f.listed(t, sub), map[string]any{"item_count": float64(1)})
	})

	t.Run("The list gives the colour to display", func(t *testing.T) {
		f := newFixture(t)
		root, plain := f.category(t, f.userID, "Colorée", nil), f.category(t, f.userID, "Sans couleur", nil)
		sub, plainSub := f.category(t, f.userID, "Sous", &root), f.category(t, f.userID, "Sous sans couleur", &plain)
		storetest.SetCategoryColor(t, f.dbPath, f.userID, root, ptrTo("#3A7D44"))
		assertMembers(t, f.listed(t, root), map[string]any{"color": "#3A7D44", "display_color": "#3A7D44"})
		assertMembers(t, f.listed(t, sub), map[string]any{"color": nil, "display_color": "#3A7D44"})
		assertMembers(t, f.listed(t, plain), map[string]any{"color": nil, "display_color": devBlue})
		assertMembers(t, f.listed(t, plainSub), map[string]any{"color": nil, "display_color": devBlue})
	})

	t.Run("The list counts every level below", func(t *testing.T) {
		f := newFixture(t)
		ids := f.branch(t, "Un", "Deux", "Trois", "Quatre")
		for i, id := range ids {
			f.inCategory(t, id, f.syncLink(t, testToken, i == len(ids)-1)) // the deepest one is private
		}
		for i, count := range []float64{4, 3, 2, 1} {
			assertMembers(t, f.listed(t, ids[i]), map[string]any{"item_count": count})
		}
	})

	t.Run("The list gives the colour of the nearest category above that has one", func(t *testing.T) {
		f := newFixture(t)
		ids := f.branch(t, "Un", "Deux", "Trois", "Quatre")
		storetest.SetCategoryColor(t, f.dbPath, f.userID, ids[0], ptrTo("#3A7D44"))
		storetest.SetCategoryColor(t, f.dbPath, f.userID, ids[2], ptrTo("#AA0000"))
		for i, want := range []map[string]any{
			{"color": "#3A7D44", "display_color": "#3A7D44"},
			{"color": nil, "display_color": "#3A7D44"},
			{"color": "#AA0000", "display_color": "#AA0000"},
			{"color": nil, "display_color": "#AA0000"},
		} {
			assertMembers(t, f.listed(t, ids[i]), want)
		}
	})

	t.Run("Another user's categories are never listed", func(t *testing.T) {
		f := newFixture(t)
		const marker = "Jardin marker"
		storetest.AddCategory(t, f.dbPath, f.otherID, storetest.NewCategory{Name: marker, Status: "active"})
		if _, raw := f.categoriesOf(t, testToken); strings.Contains(raw, marker) {
			t.Errorf("the list holds another user's category:\n%s", raw)
		}
		if rows, raw := f.categoriesOf(t, otherToken); len(rows) != 25 || !strings.Contains(raw, marker) {
			t.Errorf("the other user lists %d categories, want 25 with theirs", len(rows))
		}
	})

	t.Run("a category is listed as the sync answers it", func(t *testing.T) {
		f := newFixture(t)
		infra := f.categoryID(t, "Infra & DevOps")
		f.proposedCategory(t, "Kubernetes", &infra)
		pages, _ := f.fullSync(t)
		synced := all(pages).Categories
		for _, listed := range f.categories(t) {
			assertMembers(t, listed, row(t, synced, key(listed)))
		}
	})
}

// TestStartingPalette follows the requirement « The starting roots carry the colours of the
// category palette » of openspec/changes/category-palette/specs/category-management/spec.md; its
// scenarios on a migrated database are tests of the store (migrations_palette_test.go).
func TestStartingPalette(t *testing.T) {
	t.Parallel()
	t.Run("A new user's starting roots carry their palette colour", func(t *testing.T) {
		f := newFixture(t)
		rows := f.categories(t)
		if len(rows) != 24 {
			t.Fatalf("%d categories listed, want 24", len(rows))
		}
		colorOf := map[any]string{}
		roots, subs := 0, 0
		for _, r := range rows {
			if r["parent_id"] != nil {
				continue
			}
			want, ok := startingPalette[r["name"].(string)]
			if !ok {
				t.Fatalf("root %v is no starting root", r["name"])
			}
			assertMembers(t, r, map[string]any{"color": want, "display_color": want})
			colorOf[r["id"]] = want
			roots++
		}
		for _, r := range rows {
			if r["parent_id"] == nil {
				continue
			}
			assertMembers(t, r, map[string]any{"color": nil, "display_color": colorOf[r["parent_id"]]})
			subs++
		}
		if roots != 9 || subs != 15 {
			t.Errorf("%d roots and %d subcategories, want 9 and 15", roots, subs)
		}
	})
}

func TestCreateCategory(t *testing.T) {
	t.Parallel()
	// Requirement « A category is created active, at any level ».
	t.Run("A root category is created", func(t *testing.T) {
		f := newFixture(t)
		got := f.created(t, members{"name": "Photo"})
		want := map[string]any{
			"name": "Photo", "status": "active", "parent_id": nil, "description": nil, "color": nil, "proposal_reason": nil,
			"display_color": defaultColor, "item_count": float64(0),
			"created_at": f.clock.Now().Format(time.RFC3339), "updated_at": f.clock.Now().Format(time.RFC3339),
		}
		assertMembers(t, got, want)
		assertMembers(t, f.listed(t, idOf(t, got)), want)
	})

	t.Run("A subcategory is created with its description and colour", func(t *testing.T) {
		f := newFixture(t)
		dev := f.categoryID(t, "Dev")
		got := f.created(t, members{"name": "Rust", "parent_id": dev, "description": "Le langage.", "color": "#aa0000"})
		assertMembers(t, got, map[string]any{
			"name": "Rust", "parent_id": float64(dev), "description": "Le langage.", "color": "#AA0000", "display_color": "#AA0000", "status": "active",
		})
	})

	t.Run("A category created under a proposed root leaves it proposed", func(t *testing.T) {
		f := newFixture(t)
		photo := f.proposedCategory(t, "Photo", nil)
		got := f.created(t, members{"name": "Argentique", "parent_id": photo})
		assertMembers(t, got, map[string]any{"status": "active", "parent_id": float64(photo)})
		assertMembers(t, f.listed(t, photo), map[string]any{"status": "proposed"})
	})

	t.Run("An unknown parent is refused at creation", func(t *testing.T) {
		f := newFixture(t)
		for what, parent := range f.unknownParents(t) {
			t.Run(what, func(t *testing.T) {
				f.refusedCreation(t, members{"name": "Photo", "parent_id": parent}, http.StatusBadRequest, problemUnknownCategory)
			})
		}
	})

	t.Run("A category is created at any level", func(t *testing.T) {
		f := newFixture(t)
		java := f.categoryID(t, "Java & Spring")
		boot := f.created(t, members{"name": "Spring Boot", "parent_id": java})
		assertMembers(t, boot, map[string]any{"name": "Spring Boot", "parent_id": float64(java), "status": "active"})
		tests := f.created(t, members{"name": "Tests", "parent_id": idOf(t, boot)})
		assertMembers(t, tests, map[string]any{"name": "Tests", "parent_id": boot["id"], "status": "active"})
		for _, created := range []map[string]any{boot, tests} {
			assertMembers(t, f.listed(t, idOf(t, created)), created)
		}
	})

	t.Run("null members are absent ones", func(t *testing.T) {
		f := newFixture(t)
		got := f.created(t, members{"name": "Photo", "parent_id": nil, "description": nil, "color": nil})
		assertMembers(t, got, map[string]any{"parent_id": nil, "description": nil, "color": nil})
	})
}

func TestCategoryNames(t *testing.T) {
	t.Parallel()
	// Requirement « A name is unique under its parent ».
	t.Run("A name taken is refused at creation", func(t *testing.T) {
		f := newFixture(t)
		f.refusedCreation(t, members{"name": " menage", "parent_id": f.categoryID(t, "Maison & quotidien")},
			http.StatusConflict, problemNameTaken)
	})

	t.Run("A name held by a proposal is taken", func(t *testing.T) {
		f := newFixture(t)
		f.proposedCategory(t, "Photo", nil)
		f.refusedCreation(t, members{"name": "photo"}, http.StatusConflict, problemNameTaken)
	})

	t.Run("The same name is free under another parent", func(t *testing.T) {
		f := newFixture(t)
		dev := f.categoryID(t, "Dev")
		assertMembers(t, f.created(t, members{"name": "Cloud", "parent_id": dev}), map[string]any{"name": "Cloud", "parent_id": float64(dev)})
	})

	t.Run("The name of a deleted category is free", func(t *testing.T) {
		f := newFixture(t)
		plantes := f.categoryID(t, "Plantes")
		f.deletedCategory(t, plantes)
		if id := idOf(t, f.created(t, members{"name": "Plantes"})); id == plantes {
			t.Errorf("the new category has the id %d of the deleted one", id)
		}
	})

	t.Run("A created category is matched by a later proposal", func(t *testing.T) {
		f := newFixture(t)
		dev := f.categoryID(t, "Dev")
		rust := idOf(t, f.created(t, members{"name": "Rust", "parent_id": dev}))
		before := len(f.categories(t))
		item := f.propose(t, "rust", &dev)
		if item.CategoryID == nil || *item.CategoryID != rust {
			t.Errorf("item filed in %v, want in the created Rust (%d)", item.CategoryID, rust)
		}
		if after := len(f.categories(t)); after != before {
			t.Errorf("categories %d → %d, want none created", before, after)
		}
	})

	t.Run("Renaming to a taken name is refused", func(t *testing.T) {
		f := newFixture(t)
		f.refusedEdit(t, f.categoryID(t, "Cloud"), members{"name": "ci/cd"}, http.StatusConflict, problemNameTaken)
	})

	t.Run("Moving where the name is taken is refused", func(t *testing.T) {
		f := newFixture(t)
		dev := f.categoryID(t, "Dev")
		cloud := idOf(t, f.created(t, members{"name": "Cloud", "parent_id": dev}))
		f.refusedEdit(t, cloud, members{"parent_id": f.categoryID(t, "Infra & DevOps")}, http.StatusConflict, problemNameTaken)
		assertMembers(t, f.listed(t, cloud), map[string]any{"parent_id": float64(dev)})
	})

	t.Run("Only the final parent counts", func(t *testing.T) {
		f := newFixture(t)
		dev := f.categoryID(t, "Dev")
		got := f.edited(t, f.categoryID(t, "Cloud"), members{"name": "CI/CD", "parent_id": dev})
		assertMembers(t, got, map[string]any{"name": "CI/CD", "parent_id": float64(dev)})
	})

	t.Run("another user's name is free", func(t *testing.T) {
		f := newFixture(t)
		storetest.AddCategory(t, f.dbPath, f.otherID, storetest.NewCategory{Name: "Photo", Status: "active"})
		f.created(t, members{"name": "Photo"})
	})

	// Requirement « A name is trimmed and fits on one line ».
	t.Run("A name is trimmed", func(t *testing.T) {
		f := newFixture(t)
		assertMembers(t, f.created(t, members{"name": " Jeux  de société "}), map[string]any{"name": "Jeux  de société"})
	})

	t.Run("A name of 50 characters is accepted", func(t *testing.T) {
		f := newFixture(t)
		name := strings.Repeat("é", 50)
		assertMembers(t, f.created(t, members{"name": "  " + name + "  "}), map[string]any{"name": name})
	})

	t.Run("A name of 51 characters is refused", func(t *testing.T) {
		f := newFixture(t)
		name := strings.Repeat("é", 51)
		f.refusedCreation(t, members{"name": name}, http.StatusBadRequest, blankType)
		f.refusedEdit(t, f.categoryID(t, "Cuisine"), members{"name": name}, http.StatusBadRequest, blankType)
	})

	t.Run("A blank name is refused", func(t *testing.T) {
		f := newFixture(t)
		for _, name := range []string{"", "   ", "\u200b"} {
			f.refusedCreation(t, members{"name": name}, http.StatusBadRequest, blankType)
			f.refusedEdit(t, f.categoryID(t, "Cuisine"), members{"name": name}, http.StatusBadRequest, blankType)
		}
	})

	t.Run("A name on several lines is refused", func(t *testing.T) {
		f := newFixture(t)
		for _, separator := range []string{"\n", "\t", "\u0085", "\u2028", "\x00"} {
			f.refusedCreation(t, members{"name": "Jeux" + separator + "vidéo rétro"}, http.StatusBadRequest, blankType)
		}
	})
}

func TestCategoryDescriptions(t *testing.T) {
	t.Parallel()
	// Requirement « A description is trimmed and holds 200 characters at most ».
	t.Run("A description is trimmed and changed", func(t *testing.T) {
		f := newFixture(t)
		got := f.edited(t, f.categoryID(t, "Cuisine"), members{"description": " Recettes d'ici. "})
		assertMembers(t, got, map[string]any{"description": "Recettes d'ici."})
		got = f.created(t, members{"name": "Photo", "description": " Des images. "})
		assertMembers(t, got, map[string]any{"description": "Des images."})
	})

	t.Run("A blank or null description is cleared", func(t *testing.T) {
		f := newFixture(t)
		assertMembers(t, f.edited(t, f.categoryID(t, "Cuisine"), members{"description": "   "}), map[string]any{"description": nil})
		assertMembers(t, f.edited(t, f.categoryID(t, "Plantes"), members{"description": nil}), map[string]any{"description": nil})
		assertMembers(t, f.created(t, members{"name": "Photo", "description": " "}), map[string]any{"description": nil})
	})

	t.Run("A description of 201 characters is refused", func(t *testing.T) {
		f := newFixture(t)
		long := strings.Repeat("é", 201)
		f.refusedEdit(t, f.categoryID(t, "Cuisine"), members{"description": long}, http.StatusBadRequest, blankType)
		f.refusedCreation(t, members{"name": "Photo", "description": long}, http.StatusBadRequest, blankType)
	})

	t.Run("A description with a control character is refused", func(t *testing.T) {
		f := newFixture(t)
		f.refusedEdit(t, f.categoryID(t, "Cuisine"), members{"description": "Recettes\x00"}, http.StatusBadRequest, blankType)
	})
}

func TestCategoryColors(t *testing.T) {
	t.Parallel()
	// Requirement « A colour is a six-digit hexadecimal colour ».
	t.Run("A colour is stored in upper case", func(t *testing.T) {
		f := newFixture(t)
		got := f.edited(t, f.categoryID(t, "Cuisine"), members{"color": "#3a7d44"})
		assertMembers(t, got, map[string]any{"color": "#3A7D44", "display_color": "#3A7D44"})
	})

	t.Run("A null colour inherits again", func(t *testing.T) {
		f := newFixture(t)
		root := f.category(t, f.userID, "Racine", nil)
		sub := f.category(t, f.userID, "Sous", &root)
		storetest.SetCategoryColor(t, f.dbPath, f.userID, root, ptrTo("#3A7D44"))
		storetest.SetCategoryColor(t, f.dbPath, f.userID, sub, ptrTo("#AA0000"))
		assertMembers(t, f.edited(t, sub, members{"color": nil}), map[string]any{"color": nil, "display_color": "#3A7D44"})
	})

	t.Run("A malformed colour is refused", func(t *testing.T) {
		f := newFixture(t)
		for _, color := range []string{"red", "#FFF", "#GGGGGG", ""} {
			f.refusedEdit(t, f.categoryID(t, "Cuisine"), members{"color": color}, http.StatusBadRequest, blankType)
			f.refusedCreation(t, members{"name": "Photo", "color": color}, http.StatusBadRequest, blankType)
		}
	})
}

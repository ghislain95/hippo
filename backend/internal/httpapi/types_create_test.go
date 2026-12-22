package httpapi_test

import (
	"context"
	"encoding/json"
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// The tests of this file and of types_delete_test.go follow
// openspec/changes/content-type-create/specs/content-type-management/spec.md: one subtest per
// scenario, named after it, grouped by requirement. The scenarios of an answer of the AI are in
// internal/analysis (created_type_test.go).

func (f fixture) postType(t *testing.T, token, body string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPost, "/api/content-types", token, "application/json", body)
}

// createdType creates a content type as the owner and returns it.
func (f fixture) createdType(t *testing.T, body members) map[string]any {
	t.Helper()
	return wantType(t, f.postType(t, testToken, body.json(t)), http.StatusCreated)
}

func (f fixture) refusedTypeCreation(t *testing.T, body string, status int, problemType string) {
	t.Helper()
	f.refusedType(t, func() *http.Response { return f.postType(t, testToken, body) }, status, problemType)
}

// typeProposedByAnswer applies, in a batch, a valid response for a new item of the owner that
// proposes the type key, and returns the item's id.
func (f fixture) typeProposedByAnswer(t *testing.T, key, name, reason string) string {
	t.Helper()
	id := f.syncLink(t, testToken, false)
	written, err := f.store.WriteAnalysis(context.Background(), f.userID, f.submit(t, id), id, 0, store.Analysis{
		Type:     store.TypeChoice{Proposed: &store.ProposedType{Key: key, Name: name, Reason: reason}},
		Template: "generic", Category: store.CategoryChoice{ID: f.categoryID(t, "Dev")}, Tags: []string{"go", "testing"},
		Title: "Un titre fictif", FicheJSON: json.RawMessage(genericFiche), SearchText: "Un résumé fictif.",
		Language: "fr", Freshness: "timeless", ContentOK: true, SchemaVersion: 1,
	})
	if err != nil || written.Settlement != store.SettledAnalyzed {
		t.Fatalf("WriteAnalysis = %+v, %v; want the item analysed", written, err)
	}
	return id
}

func TestCreateContentType(t *testing.T) {
	t.Parallel()
	// Requirement « A content type is created with a name and when to use it ».
	t.Run("A type is created with its description", func(t *testing.T) {
		f := newFixture(t)
		got := f.createdType(t, members{"name": "  Podcast  ", "description": "  Un épisode à écouter.  "})
		assertMembers(t, got, map[string]any{
			"key": "podcast", "name": "Podcast", "description": "Un épisode à écouter.", "status": "active",
			"has_template": false, "proposal_reason": nil, "item_count": float64(0),
		})
		rows := f.contentTypes(t)
		if want := append(slices.Clone(startingTypes), "podcast"); !slices.Equal(keys(rows), want) {
			t.Fatalf("types %v, want %v", keys(rows), want)
		}
		assertMembers(t, rows[len(rows)-1], got)
	})

	t.Run("A type is created without a description", func(t *testing.T) {
		f := newFixture(t)
		for _, body := range []members{{"name": "Podcast"}, {"name": "Jeu", "description": nil}, {"name": "Film", "description": "  \n "}} {
			assertMembers(t, f.createdType(t, body), map[string]any{"name": body["name"], "description": nil})
		}
	})

	t.Run("A name another type has is refused at a creation", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		for _, name := range []string{"podcast", "Recette"} {
			f.refusedTypeCreation(t, members{"name": name}.json(t), http.StatusConflict, problemNameTaken)
		}
	})

	t.Run("A creation outside the contract is refused", func(t *testing.T) {
		f := newFixture(t)
		for _, body := range []string{
			`{}`, `{"name": null}`,
			members{"name": "   "}.json(t),
			members{"name": strings.Repeat("é", 41)}.json(t),
			members{"name": "Pod\ncast"}.json(t),
			members{"name": "Podcast", "description": strings.Repeat("é", 201)}.json(t),
			members{"name": "Podcast", "description": "Un épisode\u2028à écouter."}.json(t),
			members{"name": "Podcast", "key": "podcast"}.json(t),
			`{"name": "Podcast"} {}`,
		} {
			f.refusedTypeCreation(t, body, http.StatusBadRequest, blankType)
		}
	})

	t.Run("A created type is given to an item by hand", func(t *testing.T) {
		f := newFixture(t)
		f.createdType(t, members{"name": "Podcast"})
		id, recipe := f.extracted(t, "private"), recipeFiche(t)
		f.analyse(t, id, "recipe", recipe)
		f.patchOK(t, id, `{"is_private": true}`)
		queue := f.queueOf(t, f.userID)
		item := f.patchOK(t, id, `{"content_type": "podcast"}`)
		assertMembers(t, item, map[string]any{"content_type": "podcast", "is_private": true})
		wantFiche(t, item, recipe)
		assertMembers(t, f.listedType(t, "podcast"), map[string]any{"item_count": float64(1)})
		if got := f.queueOf(t, f.userID); !slices.Equal(got, queue) || slices.Contains(got, id) {
			t.Errorf("queue %v, want %v unchanged, without the item", got, queue)
		}
	})

	// Requirement « The server makes the key of a created type ».
	t.Run("The key comes from the name", func(t *testing.T) {
		f := newFixture(t)
		for _, c := range []struct{ name, key string }{
			{"Idée de cadeau", "idee_de_cadeau"},
			{"3D", "type_3d"},
			{"本", "type"},
			{strings.Repeat("a", 40), strings.Repeat("a", 31)},
		} {
			assertMembers(t, f.createdType(t, members{"name": c.name}), map[string]any{"key": c.key, "name": c.name})
		}
	})

	t.Run("A key taken gets a suffix", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.mergedType(t, "podcast", "resource")
		for _, c := range []struct{ name, key string }{{"Podcast", "podcast_2"}, {"Recipe", "recipe_2"}, {"Generic", "generic_2"}} {
			assertMembers(t, f.createdType(t, members{"name": c.name}), map[string]any{"key": c.key})
		}
	})

	t.Run("A renamed created type keeps its key", func(t *testing.T) {
		f := newFixture(t)
		f.createdType(t, members{"name": "Podcast"})
		assertMembers(t, f.editedType(t, "podcast", members{"name": "Émission"}), map[string]any{"key": "podcast", "name": "Émission"})
		assertMembers(t, f.createdType(t, members{"name": "Podcast"}), map[string]any{"key": "podcast_2"})
	})

	t.Run("a suffixed key stays within the 31 characters", func(t *testing.T) {
		f := newFixture(t)
		// Three names cut to the same key, whose normalised names differ.
		for i, want := range []string{strings.Repeat("a", 31), strings.Repeat("a", 29) + "_2", strings.Repeat("a", 29) + "_3"} {
			assertMembers(t, f.createdType(t, members{"name": strings.Repeat("a", 32+i)}), map[string]any{"key": want})
		}
	})
}

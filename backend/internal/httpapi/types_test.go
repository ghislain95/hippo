package httpapi_test

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file and types_merge_test.go follow
// openspec/specs/content-type-management/spec.md, changed by content-type-create: one subtest per
// scenario, named after it, grouped by requirement. Proposed types and the other user's items are
// written by storetest helpers.

const problemUnknownContentType = "urn:hippo:problem:unknown-content-type"

// startingTypes are the seven starting types, in the order of docs/metier.md section 7.
var startingTypes = []string{"tech_article", "tutorial", "tip", "recipe", "place", "resource", "note"}

// typePath is the path of the content type key.
func typePath(key string) string { return "/api/content-types/" + key }

func (f fixture) patchType(t *testing.T, token, key, body string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPatch, typePath(key), token, "application/json", body)
}

func (f fixture) postTypeMerge(t *testing.T, token, key, body string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPost, typePath(key)+"/merge", token, "application/json", body)
}

// wantType checks the status of a content type answer and its schema, and returns its members.
func wantType(t *testing.T, resp *http.Response, status int) map[string]any {
	t.Helper()
	raw, ct := capturedItem(t, resp, status)
	wantSchema(t, "ContentType", raw)
	return ct
}

// editedType edits the type key as the owner and returns it.
func (f fixture) editedType(t *testing.T, key string, body members) map[string]any {
	t.Helper()
	return wantType(t, f.patchType(t, testToken, key, body.json(t)), http.StatusOK)
}

// mergedType merges the type key into target as the owner and returns the answer.
func (f fixture) mergedType(t *testing.T, key, target string) map[string]any {
	t.Helper()
	return wantType(t, f.postTypeMerge(t, testToken, key, members{"target_key": target}.json(t)), http.StatusOK)
}

// contentTypesOf is GET /api/content-types for the owner of token, a 200 ContentTypeList of the
// contract, and the raw body.
func (f fixture) contentTypesOf(t *testing.T, token string) ([]map[string]any, string) {
	t.Helper()
	resp := f.get(t, "/api/content-types", token)
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read body: %v", err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /api/content-types: status = %d, want 200; body %s", resp.StatusCode, raw)
	}
	wantSchema(t, "ContentTypeList", raw)
	var list struct {
		ContentTypes []map[string]any `json:"content_types"`
	}
	if err := json.Unmarshal(raw, &list); err != nil {
		t.Fatalf("decode content types: %v", err)
	}
	return list.ContentTypes, string(raw)
}

// contentTypes is the owner's list.
func (f fixture) contentTypes(t *testing.T) []map[string]any {
	t.Helper()
	rows, _ := f.contentTypesOf(t, testToken)
	return rows
}

// listedType is the owner's listed type key.
func (f fixture) listedType(t *testing.T, key string) map[string]any {
	t.Helper()
	return row(t, f.contentTypes(t), key)
}

// typeNotListed fails when the type key is listed.
func (f fixture) typeNotListed(t *testing.T, key string) {
	t.Helper()
	if slices.Contains(keys(f.contentTypes(t)), key) {
		t.Errorf("content type %s is listed", key)
	}
}

// refusedType runs resp, a refused request of the owner, and checks that it writes nothing and
// leaves the list unchanged.
func (f fixture) refusedType(t *testing.T, resp func() *http.Response, status int, problemType string) {
	t.Helper()
	_, before := f.contentTypesOf(t, testToken)
	f.writesNothing(t, func() { assertProblemType(t, resp(), status, problemType) })
	if _, after := f.contentTypesOf(t, testToken); after != before {
		t.Errorf("the list changed:\nbefore %s\nafter  %s", before, after)
	}
}

func (f fixture) refusedTypeEdit(t *testing.T, key string, body string, status int, problemType string) {
	t.Helper()
	f.refusedType(t, func() *http.Response { return f.patchType(t, testToken, key, body) }, status, problemType)
}

func (f fixture) refusedTypeMerge(t *testing.T, key string, body string, status int, problemType string) {
	t.Helper()
	f.refusedType(t, func() *http.Response { return f.postTypeMerge(t, testToken, key, body) }, status, problemType)
}

// proposedType adds the proposed type key, named name, with reason, given to a new public item of
// the owner, and returns the item's id.
func (f fixture) proposedType(t *testing.T, key, name, reason string) string {
	t.Helper()
	id := f.syncLink(t, testToken, false)
	storetest.AddProposedType(t, f.dbPath, f.userID, id, storetest.NewProposedType{Key: key, Name: name, Reason: reason})
	return id
}

// typed gives the type key to new items of userID, private or not, and returns their ids.
func (f fixture) typed(t *testing.T, userID, key string, private ...bool) []string {
	t.Helper()
	token := testToken
	if userID == f.otherID {
		token = otherToken
	}
	ids := make([]string, 0, len(private))
	for _, p := range private {
		id := f.syncLink(t, token, p)
		storetest.SetItemType(t, f.dbPath, userID, id, key)
		ids = append(ids, id)
	}
	return ids
}

// typeOf is the key of the type of the item id of userID.
func (f fixture) typeOf(t *testing.T, userID, id string) string {
	t.Helper()
	if it := f.storedItem(t, userID, id); it.TypeKey != nil {
		return *it.TypeKey
	}
	return ""
}

// nextReferentiel runs the nightly pass with a new item of the owner of token, and returns the
// référentiel its request carries.
func (f fixture) nextReferentiel(t *testing.T, userID string) string {
	t.Helper()
	f.clock.Advance(1)
	id := f.extractedItem(t, userID, linkTo("https://example.com/ref/"+f.clock.Now().Format("150405.000000000")))
	var system []struct {
		Text string `json:"text"`
	}
	if err := json.Unmarshal(f.nightRequest(t, id)["system"], &system); err != nil || len(system) != 2 {
		t.Fatalf("system = %v, %v; want two blocks", system, err)
	}
	return system[1].Text
}

// referentielBlock returns the lines of the block name of the référentiel ref.
func referentielBlock(t *testing.T, ref, name string) []string {
	t.Helper()
	_, rest, ok := strings.Cut(ref, "\n<"+name+">\n")
	if !ok {
		t.Fatalf("no <%s> block in the référentiel", name)
	}
	inner, _, _ := strings.Cut(rest, "</"+name+">\n")
	return strings.Split(strings.TrimSuffix(inner, "\n"), "\n")
}

func TestListContentTypes(t *testing.T) {
	t.Parallel()
	// Requirement « The content types are listed with the user's counts ».
	t.Run("The starting types are listed", func(t *testing.T) {
		f := newFixture(t)
		rows := f.contentTypes(t)
		if !slices.Equal(keys(rows), startingTypes) {
			t.Fatalf("types %v, want %v", keys(rows), startingTypes)
		}
		for _, r := range rows {
			assertMembers(t, r, map[string]any{"status": "active", "has_template": true})
		}
	})

	t.Run("A proposed type is listed with its reason", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		rows := f.contentTypes(t)
		assertMembers(t, rows[len(rows)-1], map[string]any{
			"key": "podcast", "name": "Podcast", "status": "proposed", "has_template": false, "proposal_reason": "Raison fictive",
		})
	})

	t.Run("The list counts the user's live items only", func(t *testing.T) {
		f := newFixture(t)
		ids := f.typed(t, f.userID, "recipe", false, true, false)
		storetest.DeleteItem(t, f.dbPath, f.userID, ids[2])
		f.typed(t, f.otherID, "recipe", false, false)
		assertMembers(t, f.listedType(t, "recipe"), map[string]any{"item_count": float64(2)})
	})

	t.Run("A merged type is not listed", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.mergedType(t, "podcast", "resource")
		f.typeNotListed(t, "podcast")
	})

	t.Run("a type is listed as the sync answers it", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		pages, _ := f.fullSync(t)
		synced := all(pages).ContentTypes
		for _, listed := range f.contentTypes(t) {
			assertMembers(t, listed, row(t, synced, key(listed)))
		}
	})
}

func TestEditContentType(t *testing.T) {
	t.Parallel()
	// Requirement « An edit of a type applies its members all or nothing ».
	t.Run("An active type is renamed", func(t *testing.T) {
		f := newAnalysisFixture(t)
		got := f.editedType(t, "tip", members{"name": "Astuce rapide"})
		assertMembers(t, got, map[string]any{"key": "tip", "name": "Astuce rapide", "status": "active"})
		if lines := referentielBlock(t, f.nextReferentiel(t, f.userID), "types"); !slices.Contains(lines, "tip | Astuce rapide | active | Conseil court et pratique.") {
			t.Errorf("<types> = %v, want the line tip | Astuce rapide, with its description", lines)
		}
	})

	t.Run("An edit that changes nothing writes nothing", func(t *testing.T) {
		f := newFixture(t)
		f.editedType(t, "recipe", members{"description": nil}) // a blank one is then its current one
		before := f.listedType(t, "recipe")
		f.writesNothing(t, func() {
			assertMembers(t, f.editedType(t, "recipe", members{"name": "  Recette  ", "description": "  ", "status": "active"}), before)
		})
	})

	t.Run("A refused member applies none", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		body := members{"status": "active", "description": "Un épisode à écouter.", "name": strings.Repeat("a", 41)}
		f.refusedTypeEdit(t, "podcast", body.json(t), http.StatusBadRequest, blankType)
		assertMembers(t, f.listedType(t, "podcast"), map[string]any{"status": "proposed", "name": "Podcast", "description": nil})
	})

	// Requirement « Accepting or renaming a proposed type makes it active ».
	t.Run("A proposed type is accepted", func(t *testing.T) {
		f := newFixture(t)
		id := f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.analyse(t, id, "podcast", genericFiche)
		if proposed := f.review(t, testToken).ProposedContentTypes; !slices.Contains(keys(proposed), "podcast") {
			t.Fatalf("the review lists %v, want podcast", keys(proposed))
		}
		got := f.editedType(t, "podcast", members{"status": "active"})
		assertMembers(t, got, map[string]any{"status": "active", "name": "Podcast", "proposal_reason": "Raison fictive"})
		if proposed := f.review(t, testToken).ProposedContentTypes; slices.Contains(keys(proposed), "podcast") {
			t.Errorf("the review still lists podcast")
		}
	})

	t.Run("Renaming a proposed type accepts it", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		assertMembers(t, f.editedType(t, "podcast", members{"name": "Podcasts"}), map[string]any{"name": "Podcasts", "status": "active"})
	})

	t.Run("Changing the case of a name is a rename", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "podcast", "Raison fictive")
		assertMembers(t, f.editedType(t, "podcast", members{"name": "Podcast"}), map[string]any{"name": "Podcast", "status": "active"})
	})

	t.Run("Edge spaces written by the AI are no rename", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast ", "Raison fictive")
		f.writesNothing(t, func() {
			assertMembers(t, f.editedType(t, "podcast", members{"name": "Podcast"}), map[string]any{"status": "proposed"})
		})
	})

	t.Run("Another status is refused", func(t *testing.T) {
		f := newFixture(t)
		f.refusedTypeEdit(t, "recipe", members{"status": "proposed"}.json(t), http.StatusBadRequest, blankType)
		assertMembers(t, f.listedType(t, "recipe"), map[string]any{"status": "active"})
	})
}

func TestContentTypeNames(t *testing.T) {
	t.Parallel()
	// Requirement « The name of a type is trimmed, fits on one line and is unique ».
	t.Run("A name is trimmed", func(t *testing.T) {
		f := newFixture(t)
		assertMembers(t, f.editedType(t, "tip", members{"name": "  Astuce  du jour  "}), map[string]any{"name": "Astuce  du jour"})
	})

	t.Run("A name of 40 characters is accepted", func(t *testing.T) {
		f := newFixture(t)
		name := strings.Repeat("é", 40)
		assertMembers(t, f.editedType(t, "tip", members{"name": "  " + name + " "}), map[string]any{"name": name})
	})

	t.Run("A name of 41 characters is refused", func(t *testing.T) {
		f := newFixture(t)
		f.refusedTypeEdit(t, "tip", members{"name": strings.Repeat("é", 41)}.json(t), http.StatusBadRequest, blankType)
		assertMembers(t, f.listedType(t, "tip"), map[string]any{"name": "Astuce"})
	})

	t.Run("A blank or multi-line name is refused", func(t *testing.T) {
		f := newFixture(t)
		for _, name := range []string{"", "   ", "\u200b", "Astuce\nrapide", "Astuce\trapide", "Astuce\u2028rapide", "Astuce\x00"} {
			f.refusedTypeEdit(t, "tip", members{"name": name}.json(t), http.StatusBadRequest, blankType)
		}
	})

	t.Run("A name another type has is refused", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.refusedTypeEdit(t, "tip", members{"name": "podcast"}.json(t), http.StatusConflict, problemNameTaken)
		f.refusedTypeEdit(t, "podcast", members{"name": "Recette"}.json(t), http.StatusConflict, problemNameTaken)
		assertMembers(t, f.listedType(t, "tip"), map[string]any{"name": "Astuce"})
		assertMembers(t, f.listedType(t, "podcast"), map[string]any{"name": "Podcast", "status": "proposed"})
	})

	t.Run("The current name is no collision", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "recipes", "Recette", "Raison fictive")
		got := f.editedType(t, "recipes", members{"name": "Recette", "status": "active"})
		assertMembers(t, got, map[string]any{"key": "recipes", "name": "Recette", "status": "active"})
	})

	t.Run("The name of a merged type is free", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.mergedType(t, "podcast", "resource")
		assertMembers(t, f.editedType(t, "tip", members{"name": "Podcast"}), map[string]any{"name": "Podcast"})
	})

	t.Run("a name taken by a rival written meanwhile is refused", func(t *testing.T) {
		// The store reads the names in the transaction that writes: a name the AI writes before
		// it is seen there. Here, a second type of the same name, as the AI may write (T7).
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.proposedType(t, "podcasts", "PODCAST", "Raison fictive")
		f.refusedTypeEdit(t, "tip", members{"name": "podcast"}.json(t), http.StatusConflict, problemNameTaken)
		// Two proposed types of one name stay editable, each under its current name.
		assertMembers(t, f.editedType(t, "podcasts", members{"status": "active"}), map[string]any{"name": "PODCAST", "status": "active"})
	})
}

func TestContentTypeDescriptions(t *testing.T) {
	t.Parallel()
	// Requirement « The description of a type is trimmed and holds 200 characters at most ».
	t.Run("A starting type is described", func(t *testing.T) {
		f := newFixture(t)
		before := f.listedType(t, "tip")
		got := f.editedType(t, "tip", members{"description": "  Un geste court à refaire.  "})
		before["description"] = "Un geste court à refaire."
		assertMembers(t, got, before) // its name, its status and has_template too
		assertMembers(t, got, map[string]any{"status": "active", "has_template": true})
		assertMembers(t, f.listedType(t, "tip"), got)
	})

	t.Run("Describing a proposed type does not accept it", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		assertMembers(t, f.editedType(t, "podcast", members{"description": "Un épisode à écouter."}), map[string]any{
			"status": "proposed", "description": "Un épisode à écouter.", "proposal_reason": "Raison fictive",
		})
	})

	t.Run("A description is cleared", func(t *testing.T) {
		f := newFixture(t)
		f.createdType(t, members{"name": "Podcast", "description": "Un épisode à écouter."})
		assertMembers(t, f.editedType(t, "podcast", members{"description": nil}), map[string]any{"description": nil})
		f.writesNothing(t, func() {
			assertMembers(t, f.editedType(t, "podcast", members{"description": "   "}), map[string]any{"description": nil})
		})
	})

	t.Run("A type the AI proposes has no description", func(t *testing.T) {
		f := newFixture(t)
		f.typeProposedByAnswer(t, "podcast", "Podcast", "Raison fictive")
		assertMembers(t, f.listedType(t, "podcast"), map[string]any{
			"status": "proposed", "proposal_reason": "Raison fictive", "description": nil,
		})
	})

	t.Run("a description of 200 characters on two lines is accepted, a longer one is not", func(t *testing.T) {
		f := newFixture(t)
		description := strings.Repeat("é", 99) + "\n" + strings.Repeat("é", 100)
		assertMembers(t, f.editedType(t, "tip", members{"description": " " + description + " "}), map[string]any{"description": description})
		for _, refused := range []string{description + "é", "Un geste\u2029court", "Un geste\x00court"} {
			f.refusedTypeEdit(t, "tip", members{"description": refused}.json(t), http.StatusBadRequest, blankType)
		}
	})
}

func TestContentTypeBodies(t *testing.T) {
	t.Parallel()
	// Requirement « The type bodies follow the contract strictly ».
	t.Run("An edit outside the contract is refused", func(t *testing.T) {
		f := newFixture(t)
		for _, body := range []string{
			`{}`, `{"name": null}`, `{"status": null}`, `{"name": 3}`, `{"name": "Astuce", "key": "astuce"}`,
			`{"name": "Astuce"} {}`,
		} {
			f.refusedTypeEdit(t, "tip", body, http.StatusBadRequest, blankType)
		}
		assertMembers(t, f.listedType(t, "tip"), map[string]any{"name": "Astuce"})
	})

	t.Run("A merge outside the contract is refused", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		for _, body := range []string{`{}`, `{"target_key": null}`, `{"target_key": "Resource"}`, `{"target_key": "resource", "force": true}`} {
			f.refusedTypeMerge(t, "podcast", body, http.StatusBadRequest, blankType)
		}
		f.listedType(t, "podcast")
	})

	t.Run("A malformed key in the path is refused", func(t *testing.T) {
		f := newFixture(t)
		f.refusedTypeEdit(t, "Tip", members{"name": "Astuce"}.json(t), http.StatusBadRequest, blankType)
		f.refusedTypeMerge(t, "1podcast", members{"target_key": "resource"}.json(t), http.StatusBadRequest, blankType)
		f.refusedTypeDeletion(t, "Tip", http.StatusBadRequest, blankType)
	})
}

// wantSameStatuses checks that every item of ids of userID kept its status.
func (f fixture) wantSameStatuses(t *testing.T, userID string, before map[string]string) {
	t.Helper()
	for id, status := range before {
		if got := f.storedItem(t, userID, id).Status; got != status {
			t.Errorf("item %s is %s, want %s", id, got, status)
		}
	}
}

// statusesOf are the statuses of the items ids of userID.
func (f fixture) statusesOf(t *testing.T, userID string, ids ...string) map[string]string {
	t.Helper()
	out := map[string]string{}
	for _, id := range ids {
		out[id] = f.storedItem(t, userID, id).Status
	}
	return out
}

// queueOf is the ids of the next batch of userID.
func (f fixture) queueOf(t *testing.T, userID string) []string {
	t.Helper()
	queue, err := f.store.AnalysisQueue(context.Background(), userID, 100)
	if err != nil {
		t.Fatal(err)
	}
	ids := make([]string, len(queue))
	for i, item := range queue {
		ids[i] = item.ID
	}
	return ids
}

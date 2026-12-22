package httpapi_test

import (
	"io"
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

const (
	problemTypeHasTemplate = "urn:hippo:problem:type-has-template"
	problemTypeNotEmpty    = "urn:hippo:problem:type-not-empty"
)

func (f fixture) deleteType(t *testing.T, token, key string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodDelete, typePath(key), token, "", "")
}

// deletedType deletes the type key as the owner: a 204 without body.
func (f fixture) deletedType(t *testing.T, key string) {
	t.Helper()
	resp := f.deleteType(t, testToken, key)
	raw, err := io.ReadAll(resp.Body)
	if err != nil || resp.StatusCode != http.StatusNoContent || len(raw) != 0 {
		t.Fatalf("DELETE %s: status %d, body %q, %v; want 204 and none", key, resp.StatusCode, raw, err)
	}
}

func (f fixture) refusedTypeDeletion(t *testing.T, key string, status int, problemType string) {
	t.Helper()
	f.refusedType(t, func() *http.Response { return f.deleteType(t, testToken, key) }, status, problemType)
}

func TestDeleteContentType(t *testing.T) {
	t.Parallel()
	// Requirement « Only an empty type without its own template is deleted ».
	t.Run("An empty created type is deleted", func(t *testing.T) {
		f := newAnalysisFixture(t)
		f.createdType(t, members{"name": "Podcast", "description": "Un épisode à écouter."})
		only := f.typed(t, f.userID, "podcast", false)[0]
		if resp := f.do(t, http.MethodDelete, "/api/items/"+only, testToken, "", ""); resp.StatusCode != http.StatusNoContent {
			t.Fatalf("delete the item: status %d, want 204", resp.StatusCode)
		}
		f.deletedType(t, "podcast")
		f.typeNotListed(t, "podcast")
		id := f.syncLink(t, testToken, false)
		assertProblemType(t, f.patchItem(t, testToken, id, `{"content_type": "podcast"}`), http.StatusBadRequest, problemUnknownContentType)
		if ref := f.nextReferentiel(t, f.userID); strings.Contains(strings.ToLower(ref), "podcast") {
			t.Errorf("the référentiel names podcast:\n%s", ref)
		}
	})

	t.Run("An empty proposed type is deleted", func(t *testing.T) {
		f := newFixture(t)
		id := f.typeProposedByAnswer(t, "podcast", "Podcast", "Raison fictive")
		f.patchOK(t, id, `{"content_type": "resource"}`)
		if proposed := f.review(t, testToken).ProposedContentTypes; !slices.Contains(keys(proposed), "podcast") {
			t.Fatalf("the review lists %v, want podcast", keys(proposed))
		}
		f.deletedType(t, "podcast")
		if proposed := f.review(t, testToken).ProposedContentTypes; slices.Contains(keys(proposed), "podcast") {
			t.Error("the review still lists podcast")
		}
	})

	t.Run("A type with a private item is not deleted", func(t *testing.T) {
		f := newFixture(t)
		f.createdType(t, members{"name": "Podcast"})
		id := f.typed(t, f.userID, "podcast", true)[0]
		before := f.storedItem(t, f.userID, id)
		f.refusedTypeDeletion(t, "podcast", http.StatusConflict, problemTypeNotEmpty)
		f.assertUnchanged(t, id, before)
	})

	t.Run("A type another user has items of is not deleted", func(t *testing.T) {
		f := newFixture(t)
		f.createdType(t, members{"name": "Podcast"})
		id := f.typed(t, f.otherID, "podcast", false)[0]
		storetest.SetTitle(t, f.dbPath, f.otherID, id, "zanzibar")
		before := f.storedItem(t, f.otherID, id)
		assertMembers(t, f.listedType(t, "podcast"), map[string]any{"item_count": float64(0)})
		f.refusedTypeDeletion(t, "podcast", http.StatusConflict, problemTypeNotEmpty)
		raw, err := io.ReadAll(f.deleteType(t, testToken, "podcast").Body)
		if err != nil {
			t.Fatal(err)
		}
		for _, theirs := range []string{id, f.otherID, "zanzibar"} {
			if strings.Contains(string(raw), theirs) {
				t.Errorf("the refusal holds %s of the other user: %s", theirs, raw)
			}
		}
		if after := f.storedItem(t, f.otherID, id); !sameJSON(t, after, before) {
			t.Errorf("the other user's item changed:\n%+v\n%+v", before, after)
		}
	})

	t.Run("A type with its own template is not deleted", func(t *testing.T) {
		f := newFixture(t)
		f.refusedTypeDeletion(t, "tip", http.StatusConflict, problemTypeHasTemplate)
		f.refusedTypeDeletion(t, "book", http.StatusNotFound, blankType)
	})

	t.Run("the refusals come in a fixed order", func(t *testing.T) {
		f := newFixture(t)
		f.typed(t, f.userID, "tip", false)
		f.refusedTypeDeletion(t, "Tip", http.StatusBadRequest, blankType)
		f.refusedTypeDeletion(t, "tip", http.StatusConflict, problemTypeHasTemplate) // it holds an item too
	})

	// Requirement « Deleting a type is repeatable ».
	t.Run("A type deleted twice", func(t *testing.T) {
		f := newFixture(t)
		f.createdType(t, members{"name": "Podcast"})
		f.deletedType(t, "podcast")
		f.proposedType(t, "audio", "Audio", "Raison fictive")
		f.mergedType(t, "audio", "resource")
		f.writesNothing(t, func() {
			f.deletedType(t, "podcast")
			f.deletedType(t, "audio")
		})
		id := f.extracted(t, "a")
		f.analyse(t, id, "audio", genericFiche)
		if key := f.typeOf(t, f.userID, id); key != "resource" {
			t.Errorf("an answer naming audio is filed under %s, want resource", key)
		}
	})

	// Requirement « The key of a type deleted by hand is free at once ».
	t.Run("A deleted type is created again", func(t *testing.T) {
		f := newFixture(t)
		f.createdType(t, members{"name": "Podcast", "description": "Un épisode à écouter."})
		f.deletedType(t, "podcast")
		assertMembers(t, f.createdType(t, members{"name": "Podcast"}), map[string]any{
			"key": "podcast", "name": "Podcast", "description": nil, "status": "active", "has_template": false, "proposal_reason": nil,
			"item_count": float64(0),
		})
	})
}

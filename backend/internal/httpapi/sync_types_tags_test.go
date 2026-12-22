package httpapi_test

import (
	"context"
	"net/http"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// TestSyncTypesAndTags follows the requirements « A change of the types and tags comes with the
// rows it changes » and « A type or tag merge is answered after what left it » of
// openspec/changes/manage-types-and-tags/specs/offline-sync/spec.md (design D4, D6).
func TestSyncTypesAndTags(t *testing.T) {
	t.Parallel()
	// next is the incremental sync with token of the owner.
	next := func(t *testing.T, f fixture, token string) syncPage {
		t.Helper()
		return f.syncOK(t, testToken, params("sync_token", token))
	}
	// pagesOf follows the incremental sync with token one entry a page, and returns the entries.
	pagesOf := func(t *testing.T, f fixture, token string) []string {
		t.Helper()
		var entries []string
		for _, p := range f.syncPages(t, testToken, params("sync_token", token, "limit", "1")) {
			entries = append(entries, p.entries()...)
		}
		return entries
	}

	t.Run("An accepted and a renamed type come to every user", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		_, token := f.fullSync(t)
		wantType(t, f.patchType(t, otherToken, "podcast", `{"status": "active"}`), http.StatusOK)
		wantType(t, f.patchType(t, otherToken, "tip", `{"name": "Astuce rapide"}`), http.StatusOK)
		p := next(t, f, token)
		wantSameIDs(t, "entries", p.entries(), "content_types:podcast", "content_types:tip")
		assertMembers(t, row(t, p.ContentTypes, "podcast"), map[string]any{"status": "active"})
		assertMembers(t, row(t, p.ContentTypes, "tip"), map[string]any{"name": "Astuce rapide"})
	})

	t.Run("A type merge comes with the user's moved items and its tombstone", func(t *testing.T) {
		f := newFixture(t)
		public := f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		private := f.typed(t, f.userID, "podcast", true)[0]
		f.typed(t, f.otherID, "podcast", false)
		_, token := f.fullSync(t)
		f.mergedType(t, "podcast", "resource")
		p := next(t, f, token)
		wantSameIDs(t, "entries", p.entries(), "items:"+public, "items:"+private, "deleted.content_types:podcast")
		for _, id := range []string{public, private} {
			assertMembers(t, row(t, p.Items, id), map[string]any{"content_type": "resource"})
		}
	})

	t.Run("A tag rename comes alone", func(t *testing.T) {
		f := newFixture(t)
		golang := f.tag(t, f.userID, "golang", f.syncLink(t, testToken, false), f.syncLink(t, testToken, false))
		_, token := f.fullSync(t)
		f.renamedTag(t, golang, "go")
		p := next(t, f, token)
		wantSameIDs(t, "entries", p.entries(), "tags:"+idKey(golang))
		assertMembers(t, row(t, p.Tags, idKey(golang)), map[string]any{"name": "go", "item_count": float64(2)})
	})

	t.Run("A tag merge comes with its items and its tombstone", func(t *testing.T) {
		f := newFixture(t)
		public, private := f.syncLink(t, testToken, false), f.syncLink(t, testToken, true)
		golang, goTag := f.tag(t, f.userID, "golang", public, private), f.tag(t, f.userID, "go")
		_, token := f.fullSync(t)
		f.mergedTag(t, golang, goTag)
		p := next(t, f, token)
		wantSameIDs(t, "entries", p.entries(), "items:"+public, "items:"+private, "deleted.tags:"+idKey(golang))
		for _, id := range []string{public, private} {
			if got := tagIDsOf(t, row(t, p.Items, id)); !slices.Equal(got, []int64{goTag}) {
				t.Errorf("item %s with tag_ids %v, want go (%d)", id, got, goTag)
			}
		}
	})

	t.Run("Another user's tag changes never come", func(t *testing.T) {
		f := newFixture(t)
		theirs := f.syncLink(t, otherToken, false)
		renamed, merged, target := f.tag(t, f.otherID, "jardin", theirs), f.tag(t, f.otherID, "potager", theirs), f.tag(t, f.otherID, "legumes")
		_, token := f.fullSync(t)
		wantTag(t, f.patchTag(t, otherToken, renamed, `{"name": "jardinage"}`), http.StatusOK)
		wantTag(t, f.postTagMerge(t, otherToken, merged, members{"target_id": target}.json(t)), http.StatusOK)
		p := next(t, f, token)
		wantEmptyPage(t, "next sync", page{IDs: p.entries()})
		if p.NextCursor != nil {
			t.Errorf("next_cursor %v, want the last page", *p.NextCursor)
		}
	})

	t.Run("An edit that changes nothing does not come", func(t *testing.T) {
		f := newFixture(t)
		goTag := f.tag(t, f.userID, "go")
		_, token := f.fullSync(t)
		f.editedType(t, "tip", members{"name": "Astuce"})
		f.renamedTag(t, goTag, "Go")
		if entries := next(t, f, token).entries(); len(entries) != 0 {
			t.Errorf("the next sync answers %v, want an empty page", entries)
		}
	})

	t.Run("A created type comes to every user with its description", func(t *testing.T) {
		f := newFixture(t)
		_, token := f.fullSync(t)
		wantType(t, f.postType(t, otherToken, `{"name": "Podcast", "description": "Un épisode à écouter."}`), http.StatusCreated)
		p := next(t, f, token)
		wantSameIDs(t, "entries", p.entries(), "content_types:podcast")
		assertMembers(t, row(t, p.ContentTypes, "podcast"), map[string]any{
			"status": "active", "description": "Un épisode à écouter.", "item_count": float64(0),
		})
	})

	t.Run("A type deleted then created again comes alive only", func(t *testing.T) {
		f := newFixture(t)
		f.createdType(t, members{"name": "Podcast", "description": "Un épisode à écouter."})
		pages, first := f.fullSync(t)
		assertMembers(t, row(t, all(pages).ContentTypes, "podcast"), map[string]any{"name": "Podcast"})
		f.deletedType(t, "podcast")
		deleted := next(t, f, first)
		wantIDs(t, "entries after the deletion", deleted.entries(), "deleted.content_types:podcast")
		if deleted.SyncToken == nil {
			t.Fatal("the second sync has no token")
		}
		f.createdType(t, members{"name": "Podcast"})
		for what, token := range map[string]string{"with the first token": first, "with the second": *deleted.SyncToken} {
			p := next(t, f, token)
			wantIDs(t, "entries "+what, p.entries(), "content_types:podcast")
			assertMembers(t, row(t, p.ContentTypes, "podcast"), map[string]any{"name": "Podcast", "description": nil})
		}
	})

	t.Run("The tombstone of a type merge comes last", func(t *testing.T) {
		f := newFixture(t)
		first := f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		second := f.typed(t, f.userID, "podcast", false)[0]
		_, token := f.fullSync(t)
		f.mergedType(t, "podcast", "resource")
		items := []string{"items:" + first, "items:" + second}
		slices.Sort(items)
		wantIDs(t, "entries", pagesOf(t, f, token), append(items, "deleted.content_types:podcast")...)
	})

	t.Run("The tombstone of a tag merge comes last", func(t *testing.T) {
		f := newFixture(t)
		first, second := f.syncLink(t, testToken, false), f.syncLink(t, testToken, false)
		golang, goTag := f.tag(t, f.userID, "golang", first, second), f.tag(t, f.userID, "go")
		_, token := f.fullSync(t)
		f.mergedTag(t, golang, goTag)
		items := []string{"items:" + first, "items:" + second}
		slices.Sort(items)
		wantIDs(t, "entries", pagesOf(t, f, token), append(items, "deleted.tags:"+idKey(golang))...)
	})

	t.Run("A type key used again after the purge comes as a new type", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		_, token := f.fullSync(t)
		f.mergedType(t, "podcast", "resource")
		f.clock.Advance(31 * day)
		if counts, err := f.store.PurgeTombstones(context.Background(), f.clock.Now().Add(-store.TombstoneRetention)); err != nil ||
			counts.ContentTypes != 1 {
			t.Fatalf("PurgeTombstones = %+v, %v; want the merged type", counts, err)
		}
		f.typeProposedByAnswer(t, "podcast", "Podcast", "Raison fictive")
		wantExpired(t, f.sync(t, testToken, params("sync_token", token)))
		pages, _ := f.fullSync(t)
		assertMembers(t, row(t, all(pages).ContentTypes, "podcast"), map[string]any{"status": "proposed", "item_count": float64(1)})
	})
}

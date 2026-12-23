package store_test

import (
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestPurgeTypesAndTags follows the scenarios manage-types-and-tags adds to the requirement
// « Tombstones are purged after 30 days » of specs/item-deletion (design D9): merged types and
// tags go from the start of their chains, a target stays as long as what points at it, and a
// former name goes after 30 days, before the tags.
func TestPurgeTypesAndTags(t *testing.T) {
	t.Parallel()
	t.Run("Merged types are purged in their order", func(t *testing.T) {
		e := newResultsEnv(t)
		now := e.clock.Now()
		e.proposedType(t, "podcast", "Podcast")
		e.proposedType(t, "audio", "Audio")
		storetest.MergeContentType(t, e.path, "podcast", "audio", now.Add(-32*day))
		storetest.MergeContentType(t, e.path, "audio", "resource", now.Add(-31*day))
		resource := store.ContentTypeRowsForTest(t, e.st)[5]
		if counts := e.purge(t); counts.ContentTypes != 2 {
			t.Errorf("purged %+v, want 2 content types", counts)
		}
		for _, key := range []string{"podcast", "audio"} {
			if store.RowExistsForTest(t, e.st, "content_types", key) {
				t.Errorf("the tombstone of %s is left", key)
			}
		}
		if after := store.ContentTypeRowsForTest(t, e.st)[5]; after != resource {
			t.Errorf("resource = %+v, want %+v unchanged", after, resource)
		}
	})

	t.Run("The target of a type merge stays as long as the type merged into it", func(t *testing.T) {
		e := newResultsEnv(t)
		now := e.clock.Now()
		e.proposedType(t, "podcast", "Podcast")
		e.proposedType(t, "audio", "Audio")
		batchID, ids := e.submitted(t, e.users[0], 1)
		storetest.MergeContentType(t, e.path, "podcast", "audio", now.Add(-29*day))
		storetest.MergeContentType(t, e.path, "audio", "resource", now.Add(-31*day)) // the server's clock went back
		if counts := e.purge(t); counts.ContentTypes != 0 {
			t.Errorf("purged %+v, want no content type", counts)
		}
		for _, key := range []string{"podcast", "audio"} {
			if !store.RowExistsForTest(t, e.st, "content_types", key) {
				t.Errorf("the tombstone of %s was purged", key)
			}
		}
		got := e.mustAnalyse(t, e.users[0], batchID, ids[0], e.genericAnswer(t, "podcast"))
		if got.TypeKey == nil || *got.TypeKey != "resource" || got.Attempts != 0 {
			t.Errorf("item of type %v with %d attempts, want resource and none", got.TypeKey, got.Attempts)
		}
	})

	t.Run("Merged tags are purged in their order", func(t *testing.T) {
		e := newResultsEnv(t)
		now := e.clock.Now()
		owner := e.users[0]
		first, item := e.carried(t, owner, "golang", false)
		second, third := storetest.AddTag(t, e.path, owner, "go-lang"), storetest.AddTag(t, e.path, owner, "go")
		storetest.MergeTag(t, e.path, owner, first, second, now.Add(-32*day))
		storetest.MergeTag(t, e.path, owner, second, third, now.Add(-31*day))
		before := store.TagRowsForTest(t, e.st, owner)[2]
		counts := e.purge(t)
		if counts.Tags != 2 || counts.FormerTagNames != 2 {
			t.Errorf("purged %+v, want 2 tags and their 2 former names", counts)
		}
		for _, id := range []int64{first, second} {
			if store.RowExistsForTest(t, e.st, "tags", id) {
				t.Errorf("the tombstone of tag %d is left", id)
			}
		}
		rows := store.TagRowsForTest(t, e.st, owner)
		if len(rows) != 1 || rows[0] != before {
			t.Errorf("tags = %+v, want go %+v unchanged", rows, before)
		}
		if got := e.item(t, owner, item); !slices.Equal(got.TagIDs, []int64{third}) {
			t.Errorf("the item carries %v, want go (%d)", got.TagIDs, third)
		}
	})

	t.Run("A former tag name is purged after 30 days", func(t *testing.T) {
		e := newResultsEnv(t)
		now := e.clock.Now()
		owner := e.users[0]
		old, young := storetest.AddTag(t, e.path, owner, "go"), storetest.AddTag(t, e.path, owner, "rust")
		storetest.AddFormerTagName(t, e.path, owner, "golang", old, now.Add(-31*day))
		storetest.AddFormerTagName(t, e.path, owner, "rustlang", young, now.Add(-29*day))
		counts := e.purge(t)
		if counts.FormerTagNames != 1 || counts.PurgedThrough != 0 {
			t.Errorf("purged %+v, want one former name and no horizon", counts)
		}
		if got := storetest.FormerTagNames(t, e.path, owner); len(got) != 1 || got["rustlang"] != young {
			t.Errorf("former names %v, want rustlang only", got)
		}
	})

	t.Run("A purged tag id given again is never reached by a former name", func(t *testing.T) {
		e := newResultsEnv(t)
		now := e.clock.Now()
		owner := e.users[0]
		goTag, _ := e.carried(t, owner, "go", false)
		golang := storetest.AddTag(t, e.path, owner, "golang") // the last tag created
		storetest.MergeTag(t, e.path, owner, golang, goTag, now.Add(-31*day))
		if counts := e.purge(t); counts.Tags != 1 || counts.FormerTagNames != 1 {
			t.Fatalf("purged %+v, want golang and its former name", counts)
		}
		rust, _ := e.carried(t, owner, "rust", false)
		if rust != golang {
			t.Fatalf("rust has the id %d, want the purged %d again", rust, golang)
		}
		got := e.answeredTags(t, "golang", "api")
		e.wantTags(t, got, "golang", "api")
		if slices.Contains(got.TagIDs, rust) {
			t.Errorf("the item carries rust (%d)", rust)
		}
	})
}

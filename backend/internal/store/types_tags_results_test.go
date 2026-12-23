package store_test

import (
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestMergedTypeProposals follows the two scenarios manage-types-and-tags adds to the requirement
// « A proposed type is created without template and keeps a generic fiche » of specs/
// classification (design D7): a proposal of a key held by a merged type's tombstone.
func TestMergedTypeProposals(t *testing.T) {
	t.Parallel()
	propose := func(t *testing.T, e *resultsEnv) store.Analysis {
		t.Helper()
		a := e.genericAnswer(t, "")
		a.Type = store.TypeChoice{Proposed: &store.ProposedType{Key: "podcast", Name: "Podcast", Reason: "Raison fictive"}}
		return a
	}

	t.Run("A proposal of a merged type's key is filed under its target", func(t *testing.T) {
		e := newResultsEnv(t)
		e.proposedType(t, "podcast", "Podcast")
		storetest.MergeContentType(t, e.path, "podcast", "resource", e.clock.Now())
		batchID, ids := e.submitted(t, e.users[0], 1)
		before := len(store.ContentTypeRowsForTest(t, e.st))
		got := e.mustAnalyse(t, e.users[0], batchID, ids[0], propose(t, e))
		if after := len(store.ContentTypeRowsForTest(t, e.st)); after != before {
			t.Errorf("types %d → %d, want none created", before, after)
		}
		if got.TypeKey == nil || *got.TypeKey != "resource" || got.Attempts != 0 || string(got.FicheJSON) != string(genericFiche) {
			t.Errorf("item of type %v, %d attempts, fiche %s; want resource, none, its generic fiche", got.TypeKey, got.Attempts, got.FicheJSON)
		}
		if queued := queueIDs(t, e.st, e.users[0], 10); slices.Contains(queued, ids[0]) {
			t.Errorf("queue %v, want the item not queued", queued)
		}
	})

	t.Run("A proposal of a purged merged type's key creates a new type", func(t *testing.T) {
		e := newResultsEnv(t)
		e.proposedType(t, "podcast", "Podcast")
		storetest.MergeContentType(t, e.path, "podcast", "resource", e.clock.Now().Add(-31*day))
		if counts := e.purge(t); counts.ContentTypes != 1 {
			t.Fatalf("purged %+v, want the merged type", counts)
		}
		batchID, ids := e.submitted(t, e.users[0], 1)
		got := e.mustAnalyse(t, e.users[0], batchID, ids[0], propose(t, e))
		rows := store.ContentTypeRowsForTest(t, e.st)
		created := rows[len(rows)-1]
		if created.Key != "podcast" || created.Status != "proposed" || created.Deleted || store.RowExistsForTest(t, e.st, "content_types", "podcast") && len(rows) != 8 {
			t.Errorf("last type %+v, want a new proposed podcast", created)
		}
		if got.TypeKey == nil || *got.TypeKey != "podcast" {
			t.Errorf("item of type %v, want podcast", got.TypeKey)
		}
	})
}

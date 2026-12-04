package store_test

import (
	"context"
	"fmt"
	"slices"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The helpers of the tests of manage-types-and-tags in the store: types, tags, former names and
// the answers that meet them, on a real database.

// captured captures a new link of userID, waiting for the batch, and returns its id.
func (e *resultsEnv) captured(t *testing.T, userID string) string {
	t.Helper()
	e.n++
	e.clock.Advance(time.Second)
	full := store.Extraction{Mode: "full", ContentText: ptr("Body")}
	return extracted(t, e.st, userID, link(fmt.Sprintf("https://example.com/t/%d", e.n)), full).ID
}

// proposedType adds the proposed type key, named name, for a new item of the owner, and returns
// the type's id and the item's.
func (e *resultsEnv) proposedType(t *testing.T, key, name string) (int64, string) {
	t.Helper()
	itemID := e.captured(t, e.users[0])
	return storetest.AddProposedType(t, e.path, e.users[0], itemID, storetest.NewProposedType{Key: key, Name: name, Reason: "Raison fictive"}), itemID
}

// carried attaches a new tag name of userID to a new item of userID, public or private, and
// returns the tag's id and the item's.
func (e *resultsEnv) carried(t *testing.T, userID, name string, private bool) (int64, string) {
	t.Helper()
	tagID := storetest.AddTag(t, e.path, userID, name)
	return tagID, e.carrying(t, userID, tagID, private)
}

// carrying attaches the tag tagID of userID to a new item of userID, public or private, and
// returns the item's id.
func (e *resultsEnv) carrying(t *testing.T, userID string, tagID int64, private bool) string {
	t.Helper()
	itemID := e.captured(t, userID)
	storetest.AttachTag(t, e.path, userID, itemID, tagID)
	if private {
		if _, err := e.st.EditItem(context.Background(), userID, itemID, store.ItemEdit{IsPrivate: ptr(true)}); err != nil {
			t.Fatalf("EditItem: %v", err)
		}
	}
	return itemID
}

// answeredTags writes, in a new batch, a valid answer with tags for a new item of the owner, and
// returns the item as stored.
func (e *resultsEnv) answeredTags(t *testing.T, tags ...string) store.Item {
	t.Helper()
	batchID, ids := e.submitted(t, e.users[0], 1)
	return e.mustAnalyse(t, e.users[0], batchID, ids[0], validTip(e.categoryID(t, e.users[0], "Dev"), tags...))
}

// tagNamesOf are the names of the tags it carries, sorted.
func (e *resultsEnv) tagNamesOf(t *testing.T, it store.Item) []string {
	t.Helper()
	byID := map[int64]string{}
	for _, row := range store.TagRowsForTest(t, e.st, it.UserID) {
		byID[row.ID] = row.Name
	}
	names := make([]string, 0, len(it.TagIDs))
	for _, id := range it.TagIDs {
		names = append(names, byID[id])
	}
	slices.Sort(names)
	return names
}

// wantTags checks that it carries the tags named want, and the tag ids of ids when given.
func (e *resultsEnv) wantTags(t *testing.T, it store.Item, want ...string) {
	t.Helper()
	slices.Sort(want)
	if got := e.tagNamesOf(t, it); !slices.Equal(got, want) {
		t.Errorf("item %s carries %v, want %v", it.ID, got, want)
	}
}

// typeID is the id of the content type key, live or not.
func (e *resultsEnv) typeID(t *testing.T, key string) int64 {
	t.Helper()
	for _, row := range store.ContentTypeRowsForTest(t, e.st) {
		if row.Key == key {
			return row.ID
		}
	}
	t.Fatalf("no content type %s", key)
	return 0
}

// purge runs the purge of the tombstones older than 30 days on the clock.
func (e *resultsEnv) purge(t *testing.T) store.PurgeCounts {
	t.Helper()
	counts, err := e.st.PurgeTombstones(context.Background(), e.clock.Now().Add(-store.TombstoneRetention))
	if err != nil {
		t.Fatalf("PurgeTombstones: %v", err)
	}
	return counts
}

// genericAnswer is a valid answer of the type key, chosen, with a generic fiche.
func (e *resultsEnv) genericAnswer(t *testing.T, key string) store.Analysis {
	t.Helper()
	a := validTip(e.categoryID(t, e.users[0], "Dev"))
	a.Type, a.Template, a.FicheJSON = store.TypeChoice{Key: key}, "generic", genericFiche
	return a
}

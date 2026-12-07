package analysis_test

import (
	"context"
	"encoding/json"
	"slices"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow the requirement « An answer naming a merged type is filed under
// its target » and the modified « A response is validated in a fixed order and rejected whole »
// of openspec/changes/manage-types-and-tags/specs/item-analysis (design D7): the lines of a batch
// here, the immediate answer in internal/httpapi.

// proposeType adds the proposed type key, named name, given to the item itemID of the user.
func (e *resultsEnv) proposeType(t *testing.T, itemID, key, name string) {
	t.Helper()
	storetest.AddProposedType(t, e.path, e.userID, itemID, storetest.NewProposedType{Key: key, Name: name, Reason: "Raison fictive"})
}

// mergeType merges the content type key into targetKey with the store, as a user does.
func (e *resultsEnv) mergeType(t *testing.T, key, targetKey string) {
	t.Helper()
	if merged, err := e.st.MergeContentType(context.Background(), e.userID, key, targetKey); err != nil || merged.AlreadyMerged {
		t.Fatalf("MergeContentType = %+v, %v", merged, err)
	}
}

// genericInput is a valid input choosing the type key with a generic fiche.
func genericInput(t *testing.T, key string, categoryID int64) input {
	t.Helper()
	return tipInput(categoryID).with("type", map[string]any{"key": key}).with("fiche", exampleFiche(t, "generic"))
}

// wantTyped checks that the item id of the user is analysed with the type key, its generic fiche,
// without an attempt counted, a correction recorded, nor a place in the queue.
func (e *resultsEnv) wantTyped(t *testing.T, id, key string) store.Item {
	t.Helper()
	it := e.item(t, e.userID, id)
	if it.Status != "analyzed" || it.TypeKey == nil || *it.TypeKey != key || it.Attempts != 0 || len(it.UserEdited) != 0 ||
		!isGeneric(it.FicheJSON) {
		t.Errorf("item %s of type %v, %d attempts, user_edited %v, fiche %s; want analyzed of type %s, its generic fiche, none",
			it.Status, it.TypeKey, it.Attempts, it.UserEdited, it.FicheJSON, key)
	}
	e.wantNotQueued(t, id)
	return it
}

// isGeneric tells a fiche of the generic template.
func isGeneric(fiche json.RawMessage) bool {
	var head struct {
		Template string `json:"template"`
	}
	return fiche != nil && json.Unmarshal(fiche, &head) == nil && head.Template == "generic"
}

// wantNotQueued checks that the item id of the user waits for no batch.
func (e *resultsEnv) wantNotQueued(t *testing.T, id string) {
	t.Helper()
	queue, err := e.st.AnalysisQueue(context.Background(), e.userID, analysis.MaxBatchItems)
	if err != nil {
		t.Fatal(err)
	}
	for _, item := range queue {
		if item.ID == id {
			t.Errorf("item %s is queued", id)
		}
	}
}

func TestMergedTypeAnswers(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("A line of a batch choosing a merged type is filed under the target", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.proposeType(t, ids[0], "podcast", "Podcast")
		e.mergeType(t, "podcast", "resource")
		e.apply(t, b, valid(t, ids[0], genericInput(t, "podcast", e.categoryID(t, e.userID, "Dev"))))
		e.wantTyped(t, ids[0], "resource")
	})

	t.Run("Successive type merges are followed", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 2)
		e.proposeType(t, ids[0], "podcast", "Podcast")
		e.proposeType(t, ids[1], "audio", "Audio")
		e.mergeType(t, "podcast", "audio")
		e.mergeType(t, "audio", "resource")
		e.apply(t, b, valid(t, ids[0], genericInput(t, "podcast", e.categoryID(t, e.userID, "Dev"))))
		e.wantTyped(t, ids[0], "resource")
	})

	t.Run("A purged merged type is rejected when chosen", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.proposeType(t, ids[0], "podcast", "Podcast")
		e.mergeType(t, "podcast", "resource")
		e.clock.Advance(31 * 24 * time.Hour)
		if counts, err := e.st.PurgeTombstones(ctx, e.clock.Now().Add(-store.TombstoneRetention)); err != nil || counts.ContentTypes != 1 {
			t.Fatalf("PurgeTombstones = %+v, %v; want the merged type", counts, err)
		}
		report := e.apply(t, b, valid(t, ids[0], genericInput(t, "podcast", e.categoryID(t, e.userID, "Dev"))))
		e.wantRejectedTyped(t, ids[0], "resource")
		if report.Items[0].Reason != store.RejectUnknownType {
			t.Errorf("reason %q, want unknown_type", report.Items[0].Reason)
		}
	})

	t.Run("A merged type is followed past 30 days until its tombstone is purged", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.proposeType(t, ids[0], "podcast", "Podcast")
		e.mergeType(t, "podcast", "resource")
		e.clock.Advance(31 * 24 * time.Hour)
		e.apply(t, b, valid(t, ids[0], genericInput(t, "podcast", e.categoryID(t, e.userID, "Dev"))))
		e.wantTyped(t, ids[0], "resource")
	})

	t.Run("A corrected type is kept when the answer names a merged type", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 2)
		e.proposeType(t, ids[1], "podcast", "Podcast")
		if _, err := e.st.EditItem(ctx, e.userID, ids[0], store.ItemEdit{ContentType: ptr("tip")}); err != nil {
			t.Fatalf("EditItem: %v", err)
		}
		e.mergeType(t, "podcast", "resource")
		e.apply(t, b, valid(t, ids[0], genericInput(t, "podcast", e.categoryID(t, e.userID, "Dev"))))
		it := e.item(t, e.userID, ids[0])
		if it.Status != "analyzed" || it.TypeKey == nil || *it.TypeKey != "tip" || !isGeneric(it.FicheJSON) ||
			!slices.Equal(it.UserEdited, []string{"content_type"}) {
			t.Errorf("item %s of type %v, fiche %s, user_edited %v; want analyzed, tip kept, the new fiche", it.Status, it.TypeKey,
				it.FicheJSON, it.UserEdited)
		}
	})

	t.Run("A private item keeps the result naming a merged type", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.proposeType(t, ids[0], "podcast", "Podcast")
		if _, err := e.st.EditItem(ctx, e.userID, ids[0], store.ItemEdit{IsPrivate: ptr(true)}); err != nil {
			t.Fatalf("EditItem: %v", err)
		}
		e.mergeType(t, "podcast", "resource")
		e.apply(t, b, valid(t, ids[0], genericInput(t, "podcast", e.categoryID(t, e.userID, "Dev"))))
		it := e.wantTyped(t, ids[0], "resource")
		if !it.IsPrivate {
			t.Error("the item is no longer private")
		}
	})

	t.Run("A merged type with its own template is rejected", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.proposeType(t, ids[0], "podcast", "Podcast")
		e.mergeType(t, "podcast", "tip")
		report := e.apply(t, b, valid(t, ids[0], tipInput(e.categoryID(t, e.userID, "Dev")).with("type", map[string]any{"key": "podcast"})))
		e.wantRejectedTyped(t, ids[0], "tip")
		if report.Items[0].Reason != store.RejectTemplate {
			t.Errorf("reason %q, want template", report.Items[0].Reason)
		}
	})
}

// wantRejectedTyped checks that the item id was rejected with one attempt, nothing of the answer
// written: its type stays the one its merge moved it to.
func (e *resultsEnv) wantRejectedTyped(t *testing.T, id, key string) {
	t.Helper()
	it := e.item(t, e.userID, id)
	if it.Status != "extracted" || it.Attempts != 1 || it.LastError == nil || *it.LastError != store.LastErrorInvalidResponse ||
		it.FicheJSON != nil || it.TypeKey == nil || *it.TypeKey != key {
		t.Errorf("item %s with %d attempts, last_error %v, fiche %s, type %v; want extracted, 1, invalid_response, none, %s",
			it.Status, it.Attempts, it.LastError, it.FicheJSON, it.TypeKey, key)
	}
}

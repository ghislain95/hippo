package analysis_test

import (
	"context"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// The tests of this file follow the scenarios of content-type-management, and one of classification,
// in openspec/specs, that an answer of the AI plays: a type created by hand, the key of one deleted
// by hand, and a key merged into such a type (content-type-create design D3).

// createType creates the content type name of key with the store, as a user does.
func (e *resultsEnv) createType(t *testing.T, key, name string) {
	t.Helper()
	created, err := e.st.CreateContentType(context.Background(), e.userID,
		store.ContentTypeCreate{Name: name, Description: ptr("Un épisode à écouter."), Key: key})
	if err != nil || created.Key != key {
		t.Fatalf("CreateContentType = %+v, %v; want %s", created, err, key)
	}
}

// deleteType deletes the content type key with the store, as a user does.
func (e *resultsEnv) deleteType(t *testing.T, key string) {
	t.Helper()
	if deleted, _, err := e.st.DeleteContentType(context.Background(), key); err != nil || !deleted {
		t.Fatalf("DeleteContentType = %t, %v; want %s deleted", deleted, err, key)
	}
}

// listedType is the live content type key as the user's list answers it.
func (e *resultsEnv) listedType(t *testing.T, key string) store.SyncContentType {
	t.Helper()
	types, err := e.st.ListContentTypes(context.Background(), e.userID)
	if err != nil {
		t.Fatal(err)
	}
	i := slices.IndexFunc(types, func(ct store.SyncContentType) bool { return ct.Key == key })
	if i < 0 {
		t.Fatalf("types %v, want %s", e.typeKeys(t), key)
	}
	return types[i]
}

// proposing is a valid input that proposes the type key, named name, with a generic fiche.
func proposing(t *testing.T, key, name, reason string, categoryID int64) input {
	t.Helper()
	return genericInput(t, key, categoryID).with("type", map[string]any{"proposed": map[string]any{"key": key, "name": name, "reason": reason}})
}

func TestCreatedTypeAnswers(t *testing.T) {
	t.Parallel()

	t.Run("An answer choosing a created type takes a generic fiche", func(t *testing.T) {
		e := newResultsEnv(t)
		e.createType(t, "podcast", "Podcast")
		b, ids := e.submitted(t, 2)
		dev := e.categoryID(t, e.userID, "Dev")
		report := e.apply(t, b, valid(t, ids[0], genericInput(t, "podcast", dev)),
			valid(t, ids[1], genericInput(t, "podcast", dev).with("fiche", exampleFiche(t, "resource"))))
		e.wantTyped(t, ids[0], "podcast")
		e.wantRejected(t, ids[1], 1)
		if report.Items[1].Reason != store.RejectTemplate {
			t.Errorf("reason %q, want template", report.Items[1].Reason)
		}
	})

	t.Run("The AI proposes a deleted type again", func(t *testing.T) {
		e := newResultsEnv(t)
		e.createType(t, "podcast", "Podcast")
		e.deleteType(t, "podcast")
		b, ids := e.submitted(t, 2)
		dev := e.categoryID(t, e.userID, "Dev")
		e.apply(t, b, valid(t, ids[0], proposing(t, "podcast", "Podcast audio", "Un épisode audio.", dev)),
			valid(t, ids[1], proposing(t, "podcast", "Autre nom", "Autre raison.", dev))) // it finds the first one's type
		if got := e.listedType(t, "podcast"); got.Status != "proposed" || got.Name != "Podcast audio" || got.ProposalReason == nil ||
			*got.ProposalReason != "Un épisode audio." || got.Description != nil || got.HasTemplate || got.ItemCount != 2 {
			t.Errorf("podcast = %+v, want proposed « Podcast audio », its reason, no description, two items", got)
		}
		for _, id := range ids {
			e.wantTyped(t, id, "podcast")
		}
	})

	t.Run("An answer choosing a type deleted meanwhile is rejected", func(t *testing.T) {
		e := newResultsEnv(t)
		e.createType(t, "podcast", "Podcast")
		b, ids := e.submitted(t, 1)
		e.deleteType(t, "podcast")
		report := e.apply(t, b, valid(t, ids[0], genericInput(t, "podcast", e.categoryID(t, e.userID, "Dev"))))
		e.wantRejected(t, ids[0], 1)
		if report.Items[0].Reason != store.RejectUnknownType {
			t.Errorf("reason %q, want unknown_type", report.Items[0].Reason)
		}
		if slices.Contains(e.typeKeys(t), "podcast") {
			t.Error("podcast is live again")
		}
	})

	// Requirement « A proposed type is created without template and keeps a generic fiche ».
	t.Run("A proposal of a key merged into a type deleted since takes the key back", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 2)
		dev := e.categoryID(t, e.userID, "Dev")
		e.createType(t, "podcast", "Podcast")
		e.createType(t, "audio", "Audio")
		e.createType(t, "son", "Son")
		e.mergeType(t, "son", "audio")
		e.mergeType(t, "audio", "podcast")
		e.deleteType(t, "podcast")
		report := e.apply(t, b, valid(t, ids[0], proposing(t, "audio", "Audio", "Un son.", dev)), valid(t, ids[1], genericInput(t, "podcast", dev)))
		e.wantTyped(t, ids[0], "audio")
		if got := e.listedType(t, "audio"); got.Status != "proposed" || got.Name != "Audio" || got.ProposalReason == nil ||
			*got.ProposalReason != "Un son." || got.Description != nil || got.HasTemplate || got.ItemCount != 1 {
			t.Errorf("audio = %+v, want proposed « Audio », its reason, no description, one item", got)
		}
		e.wantRejected(t, ids[1], 1)
		if report.Items[1].Reason != store.RejectUnknownType || slices.Contains(e.typeKeys(t), "podcast") {
			t.Errorf("reason %q, types %v; want unknown_type, podcast still deleted", report.Items[1].Reason, e.typeKeys(t))
		}
		// audio is a type of its own again: podcast coming back takes nothing from it, and what was
		// merged into audio leads to it.
		e.createType(t, "podcast", "Podcast")
		again := e.sent(t, e.userID, e.newBatch(), ids[1])
		e.apply(t, again, valid(t, ids[1], genericInput(t, "son", dev)))
		e.wantTyped(t, ids[1], "audio")
	})

	t.Run("a key only chosen is not taken back when it was merged into a type deleted since", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.createType(t, "podcast", "Podcast")
		e.createType(t, "audio", "Audio")
		e.mergeType(t, "audio", "podcast")
		e.deleteType(t, "podcast")
		report := e.apply(t, b, valid(t, ids[0], genericInput(t, "audio", e.categoryID(t, e.userID, "Dev"))))
		e.wantRejected(t, ids[0], 1)
		if report.Items[0].Reason != store.RejectUnknownType || slices.Contains(e.typeKeys(t), "audio") {
			t.Errorf("reason %q, types %v; want unknown_type, audio still deleted", report.Items[0].Reason, e.typeKeys(t))
		}
	})

	t.Run("a deleted type stays deleted when the item's type was corrected by hand", func(t *testing.T) {
		e := newResultsEnv(t)
		e.createType(t, "podcast", "Podcast")
		b, ids := e.submitted(t, 1)
		if _, err := e.st.EditItem(context.Background(), e.userID, ids[0], store.ItemEdit{ContentType: ptr("tip")}); err != nil {
			t.Fatalf("EditItem: %v", err)
		}
		e.deleteType(t, "podcast")
		e.apply(t, b, valid(t, ids[0], proposing(t, "podcast", "Podcast", "Un épisode audio.", e.categoryID(t, e.userID, "Dev")).
			with("fiche", tipFiche))) // in the format of the corrected type (RG-60)
		if it := e.item(t, e.userID, ids[0]); it.Status != "analyzed" || it.TypeKey == nil || *it.TypeKey != "tip" {
			t.Errorf("item %s of type %v, want analyzed, tip kept", it.Status, it.TypeKey)
		}
		if slices.Contains(e.typeKeys(t), "podcast") {
			t.Error("podcast is live again: a corrected field proposes nothing (RG-61)")
		}
	})
}

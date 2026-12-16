package store_test

import (
	"context"
	"encoding/json"
	"errors"
	"reflect"
	"slices"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of the read and of the write of a second pass (haiku-5-5 design D7, RG-39).

// secondFiche is the fiche a second pass completed, with its search text.
var secondFiche = store.Completion{
	FicheJSON:     json.RawMessage(`{"template":"tip","summary":"A tip of 35 steps","steps":["Do it"]}`),
	SearchText:    "A tip of 35 steps\nDo it",
	SchemaVersion: 2,
}

func (e *resultsEnv) complete(t *testing.T, userID, itemID string, analyzedAt time.Time) bool {
	t.Helper()
	written, err := e.st.CompleteFiche(context.Background(), userID, itemID, analyzedAt, callProvenance, secondFiche)
	if err != nil {
		t.Fatalf("CompleteFiche: %v", err)
	}
	return written
}

func TestItemForCompletion(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("the item, its content and its fiche are read together", func(t *testing.T) {
		e := newResultsEnv(t)
		dev := e.categoryID(t, e.users[0], "Dev")
		batchID, ids := e.submitted(t, e.users[0], 1)
		it := e.mustAnalyse(t, e.users[0], batchID, ids[0], validTip(dev, "testing", "go", "a-tag"))

		got, err := e.st.ItemForCompletion(ctx, e.users[0], ids[0])
		if err != nil {
			t.Fatalf("ItemForCompletion: %v", err)
		}
		if got.ID != ids[0] || got.Kind != "link" || got.URL == nil || *got.URL != *it.URL || got.Status != "analyzed" || got.IsPrivate {
			t.Errorf("item = %+v", got.AnalysisQueueItem)
		}
		if got.Content == nil || *got.Content != "Body" || string(got.FicheJSON) != string(tipFiche) || got.SearchText != "A tip\nDo it" ||
			got.Title != it.Title || got.TypeKey != "tip" || got.CategoryID == nil || *got.CategoryID != dev || !got.ContentOK ||
			!got.AnalyzedAt.Equal(*it.AnalyzedAt) {
			t.Errorf("completion = %+v", got)
		}
		if want := []string{"a-tag", "go", "testing"}; !slices.Equal(got.Tags, want) {
			t.Errorf("tags %v, want %v", got.Tags, want)
		}
	})

	t.Run("an item private, queued again or without category is returned as it is", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.analysed(t, e.users[0])
		storetest.SetItemCategory(t, e.path, e.users[0], id, nil)
		if _, err := e.st.RetryItem(ctx, e.users[0], id); err != nil {
			t.Fatal(err)
		}
		got, err := e.st.ItemForCompletion(ctx, e.users[0], id)
		if err != nil || got.Status != "extracted" || got.CategoryID != nil {
			t.Errorf("ItemForCompletion = %+v, %v", got, err)
		}
		if _, err := e.st.SetPrivate(ctx, e.users[0], id, true); err != nil {
			t.Fatal(err)
		}
		if got, err = e.st.ItemForCompletion(ctx, e.users[0], id); err != nil || !got.IsPrivate {
			t.Errorf("ItemForCompletion = %+v, %v; want private", got, err)
		}
	})

	t.Run("an unknown, deleted, never analysed or another user's item is not found", func(t *testing.T) {
		e := newResultsEnv(t)
		deleted, theirs := e.analysed(t, e.users[0]), e.analysed(t, e.users[1])
		if _, err := e.st.DeleteItem(ctx, e.users[0], deleted); err != nil {
			t.Fatal(err)
		}
		for name, id := range map[string]string{
			"unknown": "01JB8Z6Q4M1X2Y3Z4A5B6C7DF0", "deleted": deleted, "theirs": theirs, "never analysed": e.extractedLink(t, e.users[0]),
		} {
			if _, err := e.st.ItemForCompletion(ctx, e.users[0], id); !errors.Is(err, store.ErrNotFound) {
				t.Errorf("%s: %v, want ErrNotFound", name, err)
			}
		}
	})
}

func TestCompleteFiche(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("the fiche, its search text and its versions move, nothing else", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.analysed(t, e.users[0])
		storetest.SetReading(t, e.path, e.users[0], id, "in_progress", 0.4)
		storetest.SetUserEdited(t, e.path, e.users[0], id, "category")
		before := e.item(t, e.users[0], id)
		e.clock.Advance(time.Minute)

		if !e.complete(t, e.users[0], id, *before.AnalyzedAt) {
			t.Fatal("CompleteFiche wrote nothing")
		}
		after := e.item(t, e.users[0], id)
		e.assertWritten(t, before, after)
		if string(after.FicheJSON) != string(secondFiche.FicheJSON) || *after.Model != callProvenance.Model ||
			*after.PromptVersion != int64(callProvenance.PromptVersion) || *after.EnvelopeVersion != int64(callProvenance.EnvelopeVersion) ||
			*after.SchemaVersion != 2 {
			t.Errorf("item = %+v", after)
		}
		if text := storetest.ItemAnalysisColumns(t, e.path, e.users[0], id).SearchText; text == nil || *text != secondFiche.SearchText {
			t.Errorf("search text %v", text)
		}
		after.FicheJSON, after.Model, after.PromptVersion, after.EnvelopeVersion, after.SchemaVersion, after.UpdatedAt, after.ChangeSeq =
			before.FicheJSON, before.Model, before.PromptVersion, before.EnvelopeVersion, before.SchemaVersion, before.UpdatedAt, before.ChangeSeq
		if !reflect.DeepEqual(before, after) {
			t.Errorf("something else moved:\n%+v\n%+v", before, after)
		}
	})

	t.Run("an item made private keeps the result", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.analysed(t, e.users[0])
		if _, err := e.st.SetPrivate(ctx, e.users[0], id, true); err != nil {
			t.Fatal(err)
		}
		if !e.complete(t, e.users[0], id, *e.item(t, e.users[0], id).AnalyzedAt) {
			t.Error("CompleteFiche wrote nothing on a private item")
		}
	})

	t.Run("an item queued again, analysed again, deleted or another user's is not written", func(t *testing.T) {
		e := newResultsEnv(t)
		sequence := func() int64 { return store.SequenceForTest(t, e.st) }

		queued := e.analysed(t, e.users[0])
		if _, err := e.st.RetryItem(ctx, e.users[0], queued); err != nil {
			t.Fatal(err)
		}
		again, deleted, theirs := e.analysed(t, e.users[0]), e.analysed(t, e.users[0]), e.analysed(t, e.users[1])
		first := *e.item(t, e.users[0], again).AnalyzedAt
		e.writeCall(t, e.users[0], again, validTip(e.categoryID(t, e.users[0], "Dev")))
		deletedAt := *e.item(t, e.users[0], deleted).AnalyzedAt
		if _, err := e.st.DeleteItem(ctx, e.users[0], deleted); err != nil {
			t.Fatal(err)
		}

		before := sequence()
		for name, call := range map[string]struct {
			id         string
			analyzedAt time.Time
		}{
			"queued again":   {queued, *e.item(t, e.users[0], queued).AnalyzedAt},
			"analysed again": {again, first},
			"deleted":        {deleted, deletedAt},
			"theirs":         {theirs, *e.item(t, e.users[1], theirs).AnalyzedAt},
			"unknown":        {"01JB8Z6Q4M1X2Y3Z4A5B6C7DF0", first},
		} {
			if e.complete(t, e.users[0], call.id, call.analyzedAt) {
				t.Errorf("%s: CompleteFiche wrote", name)
			}
		}
		if got := sequence(); got != before {
			t.Errorf("sequence %d → %d, want no change", before, got)
		}
	})

	t.Run("a completion without version is refused", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.analysed(t, e.users[0])
		if _, err := e.st.CompleteFiche(ctx, e.users[0], id, time.Now(), store.Provenance{}, secondFiche); err == nil {
			t.Error("CompleteFiche accepted no version")
		}
	})
}

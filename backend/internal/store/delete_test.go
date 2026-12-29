package store_test

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// fullItem is a link of the owner with every content a user or the analysis can give it: an
// extraction, a note, annotations, a pin, a category, a type, two tags, a fiche, a reading
// position and a client id.
func (e *editEnv) fullItem(t *testing.T, clientID string) store.Item {
	t.Helper()
	ctx := context.Background()
	e.n++
	item, _ := capture(t, e.st, e.owner, withClientID(link("https://example.com/full/"+clientID), clientID), nil)
	if written, err := e.st.WriteExtraction(ctx, e.owner, item.ID, store.Extraction{
		Mode: "full", Title: ptr("zanzibar title"), SiteName: ptr("Zanzibar"), ContentText: ptr("zanzibar content"),
		ReadingMinutes: ptr[int64](4),
	}); err != nil || !written {
		t.Fatalf("WriteExtraction = %v, %v", written, err)
	}
	dev := e.categoryID(t, "Dev")
	e.mustEdit(t, item.ID, store.ItemEdit{
		ContentType: ptr("tip"), CategoryID: store.Change[int64]{Set: true, Value: &dev}, Tags: &[]string{"zanzibar", "go"},
		IsPinned: ptr(true), Annotations: store.Change[string]{Set: true, Value: ptr("zanzibar annotation")},
		UserNote: store.Change[string]{Set: true, Value: ptr("zanzibar note")},
	})
	storetest.SetFicheJSON(t, e.path, e.owner, item.ID, `{"template":"tip","tip":"zanzibar"}`)
	if _, err := e.st.UpdateReading(ctx, e.owner, item.ID, func(_ store.Reading, now time.Time) store.Reading {
		return store.Reading{Status: "in_progress", Progress: 0.5, ProgressAt: &now}
	}); err != nil {
		t.Fatal(err)
	}
	if err := e.st.StartExtractionAttempt(ctx, e.owner, item.ID); err != nil {
		t.Fatal(err)
	}
	storetest.GiveVoice(t, e.st, e.owner, item.ID, e.clock.Now(), store.VoiceRead, "zanzibar spoken", 0.004)
	storetest.GiveScreen(t, e.st, e.owner, item.ID, e.clock.Now(), store.ScreenRead, "zanzibar written", "zanzibar shown", 0.003)
	storetest.SetRelatedAnalyzedAt(t, e.path, e.owner, item.ID, e.clock.Now())
	storetest.SetWebColumns(t, e.path, e.owner, item.ID, e.clock.Now(), "zanzibar found")
	storetest.SetNoteTexts(t, e.path, e.owner, item.ID, "zanzibar left out", "zanzibar added")
	return e.item(t, e.owner, item.ID)
}

// aboutSomething is a new analysed link of the owner whose subject and question hold name.
func (e *editEnv) aboutSomething(t *testing.T, name string) string {
	t.Helper()
	return e.aboutWithNote(t, name, nil)
}

// aboutWithNote is aboutSomething with the capture note note, nil for none.
func (e *editEnv) aboutWithNote(t *testing.T, name string, note *string) string {
	t.Helper()
	ctx := context.Background()
	in, nb := link("https://example.com/about/"+name), testBatch
	in.UserNote = note
	id := extracted(t, e.st, e.owner, in, store.Extraction{Mode: "full", ContentText: ptr("Body")}).ID
	if note != nil {
		nb.Notes = map[string]string{id: *note}
	}
	batchID, moved, err := e.st.SubmitBatch(ctx, e.owner, nb, []string{id})
	if err != nil || len(moved) != 1 {
		t.Fatalf("SubmitBatch = %v, %v", moved, err)
	}
	a := validTip(e.categoryID(t, "Dev"))
	a.Subjects, a.WebQuestion = []string{name}, ptr("Que voir à "+name+" ?")
	if written, err := e.st.WriteAnalysis(ctx, e.owner, batchID, id, 0, a); err != nil || written.Settlement != store.SettledAnalyzed {
		t.Fatalf("WriteAnalysis = %+v, %v", written, err)
	}
	if got := storetest.WebQuestion(t, e.path, e.owner, id); got == nil || !strings.Contains(*got, name) {
		t.Fatalf("question %v, want one about %s", got, name)
	}
	return id
}

// The note may change once more between the check of an addition and its write (openspec/changes/
// capture-note, « What the note adds comes from the note », design D2): the write compares the two.
func TestAdditionAndTheNoteOfItsWrite(t *testing.T) {
	t.Parallel()
	const checked = "Fictor déjà testé"
	for name, tc := range map[string]struct {
		note *string // the capture note at the write
		kept bool
	}{
		"the note that was checked":       {ptr(checked), true},
		"a note changed since the check":  {ptr("pour le projet X"), false},
		"a note cleared since the check":  {nil, false},
		"another note that also says it":  {ptr(checked + " hier"), false}, // not checked: dropped, the note keeps it
		"a note that differs by its case": {ptr("fictor déjà testé"), false},
	} {
		t.Run(name, func(t *testing.T) {
			e := newEditEnv(t)
			in := link("https://example.com/fictor")
			in.UserNote = tc.note
			id := extracted(t, e.st, e.owner, in, store.Extraction{Mode: "full", ContentText: ptr("Body")}).ID
			a := validTip(e.categoryID(t, "Dev"))
			a.SentNote, a.CheckedNote = ptr(checked), ptr(checked)
			a.NoteLeftOut, a.NoteAdded = ptr("le bootcamp"), ptr("Tu as déjà testé Fictor.")
			written, err := e.st.WriteCallAnalysis(context.Background(), e.owner, id, callProvenance, a)
			if err != nil || written.Settlement != store.SettledAnalyzed {
				t.Fatalf("WriteCallAnalysis = %+v, %v", written, err)
			}
			got := e.item(t, e.owner, id)
			if (got.NoteAdded != nil) != tc.kept || written.NoteAdded != tc.kept {
				t.Errorf("addition %v, told as written: %t; want it kept: %t", got.NoteAdded, written.NoteAdded, tc.kept)
			}
			if got.NoteLeftOut == nil || *got.NoteLeftOut != "le bootcamp" || !written.NoteLeftOut {
				t.Errorf("left out %v, told as written: %t; want it kept", got.NoteLeftOut, written.NoteLeftOut)
			}
		})
	}
}

// Requirement « An analysis keeps the question to search, for a link only » of
// openspec/changes/analysis-prompt-13/specs/item-analysis (RG-34).
func TestQuestionAndNote(t *testing.T) {
	t.Parallel()
	question := func(t *testing.T, e *editEnv, id string) bool {
		t.Helper()
		return storetest.WebQuestion(t, e.path, e.owner, id) != nil
	}

	t.Run("Changing the capture note clears the question", func(t *testing.T) {
		e := newEditEnv(t)
		for name, note := range map[string]*string{"Rome": ptr("pour les vacances"), "Ostie": nil} {
			id := e.aboutWithNote(t, name, ptr("pour le voyage"))
			e.mustEdit(t, id, store.ItemEdit{UserNote: store.Change[string]{Set: true, Value: note}})
			if question(t, e, id) {
				t.Errorf("%s: the question is still there", name)
			}
		}
		id := e.aboutSomething(t, "Naples")
		again, created := capture(t, e.st, e.owner, link("https://example.com/about/Naples"), appendNote("pour le voyage", nil))
		if created || again.ID != id || question(t, e, id) {
			t.Errorf("captured again with a note: item %s, created %t; want %s without a question", again.ID, created, id)
		}
	})

	t.Run("another edit, or the same note, keeps the question", func(t *testing.T) {
		e := newEditEnv(t)
		id := e.aboutWithNote(t, "Rome", ptr("pour le voyage"))
		e.mustEdit(t, id, store.ItemEdit{IsPinned: ptr(true), UserNote: store.Change[string]{Set: true, Value: ptr("pour le voyage")}})
		if !question(t, e, id) {
			t.Error("the question is gone")
		}
	})
}

// remove runs DeleteItem for userID a minute after the previous write.
func (e *editEnv) remove(t *testing.T, userID, itemID string) (store.DeletedItem, error) {
	t.Helper()
	e.clock.Advance(time.Minute)
	return e.st.DeleteItem(context.Background(), userID, itemID)
}

// TestDeleteItem follows design D6 of edit-and-delete: the item becomes a tombstone without
// content in one transaction, its dependant rows go, its asset rows are returned for the files.
func TestDeleteItem(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("a live item becomes a tombstone without content", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.fullItem(t, "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E")
		deleted, err := e.remove(t, e.owner, item.ID)
		if err != nil {
			t.Fatal(err)
		}
		if deleted.AlreadyDeleted || len(deleted.Assets) != 0 {
			t.Errorf("DeleteItem = %+v, want a first deletion without assets", deleted)
		}
		row := store.TombstoneColumnsForTest(t, e.st, e.owner, item.ID)
		now := e.clock.Now().UTC().Format(store.TimeLayout)
		for column, want := range map[string]any{"title": "", "search_text": "", "user_edited": "[]", "is_pinned": int64(0), "web_text": "", "web_removed": int64(0)} {
			if row[column] != want {
				t.Errorf("%s = %#v, want %#v", column, row[column], want)
			}
		}
		for _, column := range []string{
			"url", "normalized_url", "site_name", "user_note", "content_text", "fiche_json", "content_ok", "content_issue",
			"language", "freshness", "annotations", "reading_minutes", "type_id", "category_id", "model", "prompt_version",
			"schema_version", "envelope_version", "last_error", "read_progress_at", "analysis_cost_micro_usd",
			"voice_outcome", "voice_at", "transcript", "transcript_model",
			"screen_outcome", "screen_at", "screen_text", "screen_shown", "screen_model", "screen_prompt_version",
			"web_question", "related_analyzed_at", "note_left_out", "note_added", "given_title",
			"web_supplement", "web_searched_at", "web_model", "web_prompt_version", "web_analyzed_at",
			"passages", "shown_text",
		} {
			if row[column] != nil {
				t.Errorf("%s = %#v, want NULL", column, row[column])
			}
		}
		if row["deleted_at"] != now || row["updated_at"] != now {
			t.Errorf("deleted_at %v, updated_at %v; want both %s", row["deleted_at"], row["updated_at"], now)
		}
		if seq, _ := row["change_seq"].(int64); seq <= item.ChangeSeq || seq != store.SequenceForTest(t, e.st) {
			t.Errorf("change_seq = %d, want a new one above %d", seq, item.ChangeSeq)
		}
		for column, want := range map[string]any{
			"kind": "link", "source": "share", "status": "extracted", "is_private": int64(0),
			"created_at": item.CreatedAt.UTC().Format(store.TimeLayout), "attempts": item.Attempts,
		} {
			if row[column] != want {
				t.Errorf("%s = %#v, want %#v kept", column, row[column], want)
			}
		}
		if _, err := e.st.Item(ctx, e.owner, item.ID); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("Item after the deletion: %v, want ErrNotFound", err)
		}
	})

	t.Run("its other categories are deleted with it, those of another item stay", func(t *testing.T) {
		e := newEditEnv(t)
		ia, dev := e.categoryID(t, "IA"), e.categoryID(t, "Dev")
		gone, kept := e.filedAlso(t, ia, dev), e.filedAlso(t, ia, dev)
		if _, err := e.remove(t, e.owner, gone.ID); err != nil {
			t.Fatal(err)
		}
		rows := slices.DeleteFunc(dumpRows(t, rawDB(t, e.path)), func(line string) bool { return !strings.HasPrefix(line, "item_categories: ") })
		if len(rows) != 1 || !strings.Contains(rows[0], kept.ID) {
			t.Errorf("rows left = %v, want that of the item kept", rows)
		}
	})

	// Requirement « Deleting an item removes it for good » of
	// openspec/specs/item-deletion.
	t.Run("What the note left out and added goes with the item", func(t *testing.T) {
		e := newEditEnv(t)
		id := e.aboutSomething(t, "Ostie")
		storetest.SetNoteTexts(t, e.path, e.owner, id, "le zanzibar", "Tu as vu zanzibar.")
		if got := e.item(t, e.owner, id); got.NoteLeftOut == nil || got.NoteAdded == nil {
			t.Fatalf("texts %v and %v, want both", got.NoteLeftOut, got.NoteAdded)
		}
		if _, err := e.remove(t, e.owner, id); err != nil {
			t.Fatal(err)
		}
		for _, line := range dumpRows(t, rawDB(t, e.path)) {
			if strings.Contains(line, "zanzibar") {
				t.Errorf("the database still holds %s", line)
			}
		}
	})

	// The same requirement of openspec/changes/analysis-prompt-13/specs/item-deletion.
	t.Run("The subjects and the question go with the item", func(t *testing.T) {
		e := newEditEnv(t)
		gone, kept := e.aboutSomething(t, "zanzibar"), e.aboutSomething(t, "Ostie")
		if _, err := e.remove(t, e.owner, gone); err != nil {
			t.Fatal(err)
		}
		for _, line := range dumpRows(t, rawDB(t, e.path)) {
			if strings.Contains(line, "zanzibar") {
				t.Errorf("the database still holds %s", line)
			}
		}
		if got := storetest.Subjects(t, e.path, e.owner, kept); !slices.Equal(got, []string{"Ostie"}) {
			t.Errorf("subjects of the item kept: %q", got)
		}
	})

	t.Run("its tags, assets, extraction attempt and capture ids are deleted, the asset rows returned", func(t *testing.T) {
		e := newEditEnv(t)
		clientID := "01JB8Z6Q4M1X2Y3Z4A5B6C7D8F"
		in := image(t, e.st, e.owner, &clientID)
		img, _ := capture(t, e.st, e.owner, in, nil)
		e.mustEdit(t, img.ID, store.ItemEdit{Tags: &[]string{"zanzibar"}})
		if err := e.st.StartExtractionAttempt(ctx, e.owner, img.ID); err != nil {
			t.Fatal(err)
		}
		kept := e.fullItem(t, "01JB8Z6Q4M1X2Y3Z4A5B6C7D8G")
		deleted, err := e.remove(t, e.owner, img.ID)
		if err != nil {
			t.Fatal(err)
		}
		if len(deleted.Assets) != 1 || deleted.Assets[0].ID != in.Asset.ID || deleted.Assets[0].Path != in.Asset.Path {
			t.Errorf("assets = %+v, want the image's asset %s at %s", deleted.Assets, in.Asset.ID, in.Asset.Path)
		}
		if n := store.AssetCountForTest(t, e.st, e.owner); n != 0 {
			t.Errorf("%d asset rows, want 0", n)
		}
		if n := store.CaptureIDCountForTest(t, e.st, e.owner, img.ID); n != 0 {
			t.Errorf("%d capture ids, want 0", n)
		}
		if _, err := e.st.ServedImage(ctx, e.owner, in.Asset.ID); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("ServedImage after the deletion: %v, want ErrNotFound", err)
		}
		// The other item keeps its two tags, its attempt and its client id.
		if n := store.ItemTagRowsForTest(t, e.st, e.owner); n != 2 {
			t.Errorf("%d item_tags rows, want the other item's 2", n)
		}
		if n := store.AttemptCountForTest(t, e.st, e.owner); n != 1 {
			t.Errorf("%d extraction attempts, want the other item's 1", n)
		}
		if n := store.CaptureIDCountForTest(t, e.st, e.owner, kept.ID); n != 1 {
			t.Errorf("the other item has %d capture ids, want 1", n)
		}
		if storetest.IntegrityCheck(t, e.path) != "ok" {
			t.Error("the database fails its integrity check")
		}
	})

	t.Run("its search index row is gone", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.fullItem(t, "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E")
		if n := store.SearchIndexRowsForTest(t, e.st, item.ID); n != 1 {
			t.Fatalf("%d search index rows before, want 1", n)
		}
		if _, err := e.remove(t, e.owner, item.ID); err != nil {
			t.Fatal(err)
		}
		if n := store.SearchIndexRowsForTest(t, e.st, item.ID); n != 0 {
			t.Errorf("%d search index rows after, want 0", n)
		}
		found, err := e.st.ListItems(ctx, e.owner, store.ListQuery{Words: []string{"zanzibar"}, Limit: 10})
		if err != nil || len(found) != 0 {
			t.Errorf("search = %d items, %v; want none", len(found), err)
		}
	})

	t.Run("a second delete answers AlreadyDeleted and writes nothing", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		if _, err := e.remove(t, e.owner, item.ID); err != nil {
			t.Fatal(err)
		}
		first := store.TombstoneColumnsForTest(t, e.st, e.owner, item.ID)
		seq := store.SequenceForTest(t, e.st)
		deleted, err := e.remove(t, e.owner, item.ID)
		if err != nil || !deleted.AlreadyDeleted {
			t.Fatalf("second DeleteItem = %+v, %v; want AlreadyDeleted", deleted, err)
		}
		again := store.TombstoneColumnsForTest(t, e.st, e.owner, item.ID)
		if again["deleted_at"] != first["deleted_at"] || again["change_seq"] != first["change_seq"] || store.SequenceForTest(t, e.st) != seq {
			t.Errorf("the tombstone moved: %v/%v → %v/%v", first["deleted_at"], first["change_seq"], again["deleted_at"], again["change_seq"])
		}
	})

	t.Run("an unknown or another user's item is not found and nothing is written", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		seq := store.SequenceForTest(t, e.st)
		for what, c := range map[string]struct{ user, id string }{
			"another user's item": {e.other, item.ID},
			"an unknown item":     {e.owner, "01JB8Z6Q4M1X2Y3Z4A5B6C7D8Z"},
		} {
			if _, err := e.remove(t, c.user, c.id); !errors.Is(err, store.ErrNotFound) {
				t.Errorf("%s: err = %v, want ErrNotFound", what, err)
			}
		}
		if store.SequenceForTest(t, e.st) != seq {
			t.Error("the sequence moved")
		}
		e.item(t, e.owner, item.ID) // still live
	})

	t.Run("the normalised URL is freed: the same link captured again is a new item", func(t *testing.T) {
		e := newEditEnv(t)
		first, _ := capture(t, e.st, e.owner, link("https://example.com/a"), nil)
		if _, err := e.remove(t, e.owner, first.ID); err != nil {
			t.Fatal(err)
		}
		again, created := capture(t, e.st, e.owner, link("https://example.com/a"), nil)
		if !created || again.ID == first.ID || again.UserNote != nil {
			t.Errorf("capture after the deletion = %s, created %v; want a new item", again.ID, created)
		}
	})

	t.Run("a capture replayed with the client id of a deleted item creates a new item", func(t *testing.T) {
		e := newEditEnv(t)
		clientID := "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E"
		first, _ := capture(t, e.st, e.owner, withClientID(note("zanzibar"), clientID), nil)
		if _, err := e.remove(t, e.owner, first.ID); err != nil {
			t.Fatal(err)
		}
		again, created := capture(t, e.st, e.owner, withClientID(note("zanzibar"), clientID), nil)
		if !created || again.ID == first.ID {
			t.Errorf("replay after the deletion = %s, created %v; want a new item", again.ID, created)
		}
		replay, created := capture(t, e.st, e.owner, withClientID(note("zanzibar"), clientID), nil)
		if created || replay.ID != again.ID {
			t.Errorf("replay of the new capture = %s, created %v; want %s", replay.ID, created, again.ID)
		}
	})

	t.Run("a private submitted item keeps its privacy, status and batch", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		if written, err := e.st.WriteExtraction(ctx, e.owner, item.ID, store.Extraction{Mode: "fallback"}); err != nil || !written {
			t.Fatalf("WriteExtraction = %v, %v", written, err)
		}
		batchID, _, err := e.st.SubmitBatch(ctx, e.owner, store.NewBatch{Model: "m", PromptVersion: 1, EnvelopeVersion: 1}, []string{item.ID})
		if err != nil {
			t.Fatal(err)
		}
		if _, err := e.st.SetPrivate(ctx, e.owner, item.ID, true); err != nil {
			t.Fatal(err)
		}
		if _, err := e.remove(t, e.owner, item.ID); err != nil {
			t.Fatal(err)
		}
		row := store.TombstoneColumnsForTest(t, e.st, e.owner, item.ID)
		if row["is_private"] != int64(1) || row["status"] != "submitted" || row["batch_id"] != batchID {
			t.Errorf("tombstone private %v, %v, batch %v; want private, submitted, %s", row["is_private"], row["status"], row["batch_id"], batchID)
		}
	})
}

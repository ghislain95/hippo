package httpapi_test

import (
	"net/http"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/changes/edit-and-delete/specs/reading-progress/spec.md:
// one subtest per scenario, named after it, grouped by requirement.

// putProgress sends PUT /api/items/{id}/progress with a JSON body.
func (f fixture) putProgress(t *testing.T, token, id, body string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPut, "/api/items/"+id+"/progress", token, "application/json", body)
}

// progressOK sends a reading write of the owner and reads its 200 item, checked against the
// Item schema.
func (f fixture) progressOK(t *testing.T, id, body string) map[string]any {
	t.Helper()
	raw, item := capturedItem(t, f.putProgress(t, testToken, id, body), http.StatusOK)
	wantItemSchema(t, raw)
	return item
}

// readSince makes the owner's item id read at the date at, with the position 1, through the
// route itself.
func (f fixture) readSince(t *testing.T, id string, at time.Time) {
	t.Helper()
	now := f.clock.Now()
	f.clock.Set(at)
	f.progressOK(t, id, `{"read_status": "read", "read_progress": 1}`)
	f.clock.Set(now)
}

// listEntry is the entry of id in the owner's list.
func (f fixture) listEntry(t *testing.T, id string) map[string]any {
	t.Helper()
	for _, entry := range f.list(t, "limit=100").Entries {
		if entry["id"] == id {
			return entry
		}
	}
	t.Fatalf("the list misses %s", id)
	return nil
}

// wantSeqUnchanged checks that the stored item id moved neither its updated_at nor its
// change_seq since before.
func (f fixture) wantSeqUnchanged(t *testing.T, id string, before store.Item) {
	t.Helper()
	after := f.storedItem(t, f.userID, id)
	if after.ChangeSeq != before.ChangeSeq || !after.UpdatedAt.Equal(before.UpdatedAt) {
		t.Errorf("change_seq %d → %d, updated_at %v → %v; want both unchanged", before.ChangeSeq, after.ChangeSeq,
			before.UpdatedAt, after.UpdatedAt)
	}
}

func TestReadingProgress(t *testing.T) {
	t.Parallel()
	novemberFirst := time.Date(2026, 11, 1, 9, 0, 0, 0, time.UTC)
	decemberSecond := time.Date(2026, 12, 2, 8, 0, 0, 0, time.UTC)

	t.Run("A position sent moves the read status", func(t *testing.T) {
		t.Run("Opening a fiche to read starts it", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			before := f.storedItem(t, f.userID, id)
			item := f.progressOK(t, id, `{"read_progress": 0}`)
			assertMembers(t, item, map[string]any{"read_status": "in_progress", "read_progress": float64(0)})
			if after := f.storedItem(t, f.userID, id); after.ChangeSeq <= before.ChangeSeq {
				t.Errorf("change_seq = %d, want above %d", after.ChangeSeq, before.ChangeSeq)
			}
		})

		t.Run("The position is saved during reading", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			storetest.SetReading(t, f.dbPath, f.userID, id, "in_progress", 0.2)
			item := f.progressOK(t, id, `{"read_progress": 0.4}`)
			assertMembers(t, item, map[string]any{"read_status": "in_progress", "read_progress": 0.4})
		})

		t.Run("Reaching the end reads the fiche", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			storetest.SetReading(t, f.dbPath, f.userID, id, "in_progress", 0.5)
			f.clock.Set(decemberSecond)
			item := f.progressOK(t, id, `{"read_progress": 0.95}`)
			assertMembers(t, item, map[string]any{"read_status": "read", "read_progress": 0.95, "read_at": "2026-12-02T08:00:00Z"})
		})

		t.Run("Just before the end is still in progress", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			storetest.SetReading(t, f.dbPath, f.userID, id, "in_progress", 0.5)
			item := f.progressOK(t, id, `{"read_progress": 0.949}`)
			assertMembers(t, item, map[string]any{"read_status": "in_progress", "read_progress": 0.949, "read_at": nil})
		})

		t.Run("A read item read again stays read", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			f.readSince(t, id, novemberFirst)
			for _, body := range []string{`{"read_progress": 0.3}`, `{"read_progress": 0.98}`} {
				item := f.progressOK(t, id, body)
				assertMembers(t, item, map[string]any{"read_status": "read", "read_at": "2026-11-01T09:00:00Z"})
			}
			if stored := f.storedItem(t, f.userID, id); stored.ReadProgress != 0.98 {
				t.Errorf("read_progress = %v, want 0.98", stored.ReadProgress)
			}
		})

		t.Run("The same position writes nothing", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			storetest.SetReading(t, f.dbPath, f.userID, id, "in_progress", 0.4)
			before := f.storedItem(t, f.userID, id)
			f.clock.Advance(time.Minute)
			f.progressOK(t, id, `{"read_progress": 0.4}`)
			f.wantSeqUnchanged(t, id, before)
		})
	})

	t.Run("The user can force read or unread", func(t *testing.T) {
		t.Run("An unopened item is marked read", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			f.clock.Set(decemberSecond)
			item := f.progressOK(t, id, `{"read_status": "read"}`)
			assertMembers(t, item, map[string]any{"read_status": "read", "read_at": "2026-12-02T08:00:00Z", "read_progress": float64(0)})
		})

		t.Run("Marked read with a position", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			storetest.SetReading(t, f.dbPath, f.userID, id, "in_progress", 0.1)
			item := f.progressOK(t, id, `{"read_status": "read", "read_progress": 0.2}`)
			assertMembers(t, item, map[string]any{"read_status": "read", "read_progress": 0.2})
		})

		t.Run("A read item is marked unread", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			f.readSince(t, id, novemberFirst)
			item := f.progressOK(t, id, `{"read_status": "to_read"}`)
			assertMembers(t, item, map[string]any{"read_status": "to_read", "read_progress": float64(0), "read_at": nil})
		})

		t.Run("Marked unread wins over the position sent", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			storetest.SetReading(t, f.dbPath, f.userID, id, "in_progress", 0.5)
			item := f.progressOK(t, id, `{"read_status": "to_read", "read_progress": 0.97}`)
			assertMembers(t, item, map[string]any{"read_status": "to_read", "read_progress": float64(0), "read_at": nil})
		})

		t.Run("Marking read again keeps the first date", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			f.readSince(t, id, novemberFirst)
			before := f.storedItem(t, f.userID, id)
			f.clock.Advance(time.Minute)
			item := f.progressOK(t, id, `{"read_status": "read"}`)
			assertMembers(t, item, map[string]any{"read_at": "2026-11-01T09:00:00Z"})
			f.wantSeqUnchanged(t, id, before)
		})
	})

	t.Run("The date of the last reading write is recorded", func(t *testing.T) {
		t.Run("A position saved records its date", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			assertMembers(t, f.listEntry(t, id), map[string]any{"read_progress_at": nil})
			f.clock.Set(decemberSecond)
			item := f.progressOK(t, id, `{"read_progress": 0.3}`)
			assertMembers(t, item, map[string]any{"read_progress_at": "2026-12-02T08:00:00Z"})
			assertMembers(t, f.listEntry(t, id), map[string]any{"read_progress_at": "2026-12-02T08:00:00Z"})
		})

		t.Run("The same position keeps the date", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			f.clock.Set(time.Date(2026, 12, 1, 8, 0, 0, 0, time.UTC))
			f.progressOK(t, id, `{"read_progress": 0.4}`)
			f.clock.Set(decemberSecond)
			item := f.progressOK(t, id, `{"read_progress": 0.4}`)
			assertMembers(t, item, map[string]any{"read_progress_at": "2026-12-01T08:00:00Z"})
		})

		t.Run("Marked unread clears the date", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			f.readSince(t, id, novemberFirst)
			item := f.progressOK(t, id, `{"read_status": "to_read"}`)
			assertMembers(t, item, map[string]any{"read_progress_at": nil})
		})

		t.Run("A pin does not change the date", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			f.clock.Set(time.Date(2026, 12, 1, 8, 0, 0, 0, time.UTC))
			f.progressOK(t, id, `{"read_progress": 0.3}`)
			f.clock.Set(decemberSecond)
			item := f.patchOK(t, id, `{"is_pinned": true}`)
			assertMembers(t, item, map[string]any{"is_pinned": true, "read_status": "in_progress", "read_progress_at": "2026-12-01T08:00:00Z"})
		})
	})

	t.Run("The progress body follows the contract strictly", func(t *testing.T) {
		t.Run("Empty body", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			wantBadRequest(t, f.putProgress(t, testToken, id, `{}`))
		})

		t.Run("Position out of bounds", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			before := f.storedItem(t, f.userID, id)
			for _, body := range []string{`{"read_progress": -0.1}`, `{"read_progress": 1.01}`} {
				wantBadRequest(t, f.putProgress(t, testToken, id, body))
			}
			f.wantSeqUnchanged(t, id, before)
		})

		t.Run("In progress cannot be forced", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			wantBadRequest(t, f.putProgress(t, testToken, id, `{"read_status": "in_progress"}`))
			if stored := f.storedItem(t, f.userID, id); stored.ReadStatus != "to_read" {
				t.Errorf("read_status = %s, want to_read", stored.ReadStatus)
			}
		})

		t.Run("Null or undeclared member", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			before := f.storedItem(t, f.userID, id)
			for _, body := range []string{
				`{"read_progress": null}`, `{"read_status": null}`, `{"read_progress": 0.5, "page": 3}`,
				`{"read_progress": "0.5"}`, `{"read_progress": 0.5} {}`, `[0.5]`,
			} {
				wantBadRequest(t, f.putProgress(t, testToken, id, body))
			}
			f.wantSeqUnchanged(t, id, before)
		})
	})

	t.Run("Only the owner records progress", func(t *testing.T) {
		t.Run("Another user's item", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, otherToken, false)
			assertProblemType(t, f.putProgress(t, testToken, id, `{"read_progress": 0.5}`), http.StatusNotFound, blankType)
			if stored := f.storedItem(t, f.otherID, id); stored.ReadStatus != "to_read" || stored.ReadProgress != 0 {
				t.Errorf("the other user's item is %s at %v, want to_read at 0", stored.ReadStatus, stored.ReadProgress)
			}
		})

		t.Run("A deleted item", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			storetest.DeleteItem(t, f.dbPath, f.userID, id)
			assertProblemType(t, f.putProgress(t, testToken, id, `{"read_status": "read"}`), http.StatusNotFound, blankType)
		})
	})

	t.Run("Progress is independent of processing and privacy", func(t *testing.T) {
		t.Run("A private item not analysed yet can be read", func(t *testing.T) {
			f := newFixture(t)
			text := "Une idée à lire"
			id := f.extractedItem(t, f.userID, store.NewItem{
				Kind: "note", Source: "share", Status: "queued", Title: text, UserNote: &text, IsPrivate: true,
			})
			item := f.progressOK(t, id, `{"read_progress": 1}`)
			assertMembers(t, item, map[string]any{"read_status": "read", "is_private": true, "status": "extracted"})
			if edited := userEdited(t, item); len(edited) != 0 {
				t.Errorf("user_edited = %v, want empty", edited)
			}
		})
	})
}

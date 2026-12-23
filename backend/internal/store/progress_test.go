package store_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestUpdateReading: the reading write of PUT /progress (edit-and-delete design D5) reads the
// live item's state in the transaction, hands it to the rule with the store's clock, and writes
// only a state that differs.
func TestUpdateReading(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("a changed state is written with a new change_seq and updated_at", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		e.clock.Advance(time.Minute)
		var seen store.Reading
		var seenNow time.Time
		got, err := e.st.UpdateReading(ctx, e.owner, item.ID, func(current store.Reading, now time.Time) store.Reading {
			seen, seenNow = current, now
			return store.Reading{Status: "read", Progress: 0.96, ReadAt: &now, ProgressAt: &now}
		})
		if err != nil {
			t.Fatal(err)
		}
		if seen.Status != "to_read" || seen.Progress != 0 || seen.ReadAt != nil || seen.ProgressAt != nil {
			t.Errorf("the rule saw %+v, want the item to_read at 0 without dates", seen)
		}
		if !seenNow.Equal(e.clock.Now()) {
			t.Errorf("the rule got now %v, want the store's clock %v", seenNow, e.clock.Now())
		}
		if got.ReadStatus != "read" || got.ReadProgress != 0.96 || got.ReadAt == nil || !got.ReadAt.Equal(e.clock.Now()) ||
			got.ReadProgressAt == nil || !got.ReadProgressAt.Equal(e.clock.Now()) {
			t.Errorf("item %s at %v, read_at %v, read_progress_at %v; want read at 0.96 now", got.ReadStatus, got.ReadProgress,
				got.ReadAt, got.ReadProgressAt)
		}
		if got.ChangeSeq <= item.ChangeSeq || !got.UpdatedAt.Equal(e.clock.Now()) {
			t.Errorf("change_seq %d → %d, updated_at %v; want a new sequence and now", item.ChangeSeq, got.ChangeSeq, got.UpdatedAt)
		}
		if stored := e.item(t, e.owner, item.ID); stored.ReadStatus != "read" || stored.ChangeSeq != got.ChangeSeq {
			t.Errorf("stored item %s at seq %d, want what was answered", stored.ReadStatus, stored.ChangeSeq)
		}
	})

	t.Run("the same state writes nothing", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		storetest.SetReading(t, e.path, e.owner, item.ID, "in_progress", 0.4)
		before := e.item(t, e.owner, item.ID)
		seqBefore := store.SequenceForTest(t, e.st)
		e.clock.Advance(time.Minute)
		got, err := e.st.UpdateReading(ctx, e.owner, item.ID, func(current store.Reading, _ time.Time) store.Reading {
			return current
		})
		if err != nil {
			t.Fatal(err)
		}
		if got.ChangeSeq != before.ChangeSeq || !got.UpdatedAt.Equal(before.UpdatedAt) || store.SequenceForTest(t, e.st) != seqBefore {
			t.Errorf("change_seq %d → %d, updated_at %v → %v; want nothing written", before.ChangeSeq, got.ChangeSeq,
				before.UpdatedAt, got.UpdatedAt)
		}
	})

	t.Run("the date of the last reading write is cleared when the rule clears it", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		at := time.Date(2026, 12, 1, 8, 0, 0, 0, time.UTC)
		storetest.SetReading(t, e.path, e.owner, item.ID, "read", 1)
		storetest.SetReadProgressAt(t, e.path, e.owner, item.ID, &at)
		got, err := e.st.UpdateReading(ctx, e.owner, item.ID, func(store.Reading, time.Time) store.Reading {
			return store.Reading{Status: "to_read"}
		})
		if err != nil {
			t.Fatal(err)
		}
		if got.ReadStatus != "to_read" || got.ReadProgress != 0 || got.ReadAt != nil || got.ReadProgressAt != nil {
			t.Errorf("item %s at %v, %v, %v; want to_read at 0 without dates", got.ReadStatus, got.ReadProgress, got.ReadAt, got.ReadProgressAt)
		}
	})

	t.Run("another user's, an unknown or a deleted item is not found and nothing is written", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		deleted := e.link(t, e.owner)
		storetest.DeleteItem(t, e.path, e.owner, deleted.ID)
		seq := store.SequenceForTest(t, e.st)
		called := false
		rule := func(current store.Reading, _ time.Time) store.Reading {
			called = true
			return store.Reading{Status: "read", Progress: 1}
		}
		for what, c := range map[string]struct{ user, id string }{
			"another user's item": {e.other, item.ID},
			"an unknown item":     {e.owner, "01JB8Z6Q4M1X2Y3Z4A5B6C7D8Z"},
			"a deleted item":      {e.owner, deleted.ID},
		} {
			if _, err := e.st.UpdateReading(ctx, c.user, c.id, rule); !errors.Is(err, store.ErrNotFound) {
				t.Errorf("%s: err = %v, want ErrNotFound", what, err)
			}
		}
		if called || store.SequenceForTest(t, e.st) != seq {
			t.Errorf("rule called %v, sequence %d → %d; want nothing", called, seq, store.SequenceForTest(t, e.st))
		}
		if stored := e.item(t, e.owner, item.ID); stored.ReadStatus != "to_read" {
			t.Errorf("the owner's item is %s, want to_read", stored.ReadStatus)
		}
	})

	t.Run("the processing status, the fiche, the privacy and user_edited are left alone", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		storetest.SetUserEdited(t, e.path, e.owner, item.ID, "category")
		if _, err := e.st.SetPrivate(ctx, e.owner, item.ID, true); err != nil {
			t.Fatal(err)
		}
		before := e.item(t, e.owner, item.ID)
		got, err := e.st.UpdateReading(ctx, e.owner, item.ID, func(store.Reading, time.Time) store.Reading {
			return store.Reading{Status: "in_progress", Progress: 0.5}
		})
		if err != nil {
			t.Fatal(err)
		}
		if got.Status != before.Status || !got.IsPrivate || len(got.UserEdited) != 1 || got.Title != before.Title {
			t.Errorf("item %s, private %v, user_edited %v; want %s, private, [category]", got.Status, got.IsPrivate, got.UserEdited, before.Status)
		}
	})
}

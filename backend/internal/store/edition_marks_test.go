package store_test

import (
	"errors"
	"reflect"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The state of the events and the swipe setting (edition-redesign design D1 to D5, D13). The
// scenarios themselves are proved through the API (internal/httpapi, editions_marks_test.go and
// gestures_test.go); here, what the store guarantees.

func boolOf(v bool) *bool { return &v }

// statesOf reads the states of the edition of date of userID, in the order of its stories.
func statesOf(t *testing.T, st *store.Store, userID, date string) []store.StoryState {
	t.Helper()
	return kept(t, st, userID, date).States
}

func TestMarkEditionStory(t *testing.T) {
	t.Parallel()
	t.Run("changes the fields sent alone, and a dismissal reads the event", func(t *testing.T) {
		st, _, userID, _ := readingStore(t)
		storetest.AddEdition(t, st, userID, writtenOf("2026-12-16", editionTime))
		id := statesOf(t, st, userID, "2026-12-16")[0].ID
		for _, step := range []struct {
			change store.StoryChange
			want   store.StoryState
		}{
			{store.StoryChange{Read: boolOf(true)}, store.StoryState{ID: id, Read: true}},
			{store.StoryChange{Read: boolOf(false)}, store.StoryState{ID: id}},
			{store.StoryChange{Dismissed: boolOf(true)}, store.StoryState{ID: id, Read: true, Dismissed: true}},
			{store.StoryChange{Read: boolOf(false)}, store.StoryState{ID: id, Dismissed: true}},
			// Read is ignored when Dismissed is true: the handler refuses the pair before.
			{store.StoryChange{Read: boolOf(false), Dismissed: boolOf(true)}, store.StoryState{ID: id, Read: true, Dismissed: true}},
			{store.StoryChange{Dismissed: boolOf(false)}, store.StoryState{ID: id, Read: true}},
			{store.StoryChange{}, store.StoryState{ID: id, Read: true}},
		} {
			step.change.MadeAt = editionTime
			got, err := st.MarkEditionStory(t.Context(), userID, "2026-12-16", id, step.change)
			if err != nil || got != step.want {
				t.Errorf("MarkEditionStory(%+v) = %+v, %v; want %+v", step.change, got, err, step.want)
			}
		}
	})

	t.Run("finds neither an event of another user, of another day nor of another making", func(t *testing.T) {
		st, path, userID, otherID := readingStore(t)
		storetest.AddEdition(t, st, otherID, editionOf("2026-12-16", editionTime))
		storetest.AddEdition(t, st, userID, editionOf("2026-12-15", editionTime))
		storetest.AddEdition(t, st, userID, editionOf("2026-12-16", editionTime))
		theirs := statesOf(t, st, otherID, "2026-12-16")[0].ID
		before := statesOf(t, st, userID, "2026-12-15")[0].ID
		own := statesOf(t, st, userID, "2026-12-16")[0].ID
		rows := storetest.EditionStoryStates(t, path)
		for what, c := range map[string]struct {
			date string
			id   int64
			made bool
		}{
			"an event of another user":     {"2026-12-16", theirs, true},
			"an event of another day":      {"2026-12-16", before, true},
			"another making of the day":    {"2026-12-16", own, false},
			"a day without edition":        {"2026-12-14", own, true},
			"an event that does not exist": {"2026-12-16", 999999, true},
		} {
			change := store.StoryChange{MadeAt: editionTime.Add(-1), Dismissed: boolOf(true)}
			if c.made {
				change.MadeAt = editionTime
			}
			if got, err := st.MarkEditionStory(t.Context(), userID, c.date, c.id, change); !errors.Is(err, store.ErrNotFound) || got != (store.StoryState{}) {
				t.Errorf("%s: MarkEditionStory = %+v, %v; want ErrNotFound", what, got, err)
			}
		}
		if after := storetest.EditionStoryStates(t, path); !reflect.DeepEqual(after, rows) {
			t.Errorf("states %v, want %v unchanged", after, rows)
		}
	})

	t.Run("changes nothing of the edition but the state of the event", func(t *testing.T) {
		st, path, userID, _ := readingStore(t)
		edition := writtenOf("2026-12-16", editionTime)
		storetest.AddEdition(t, st, userID, edition)
		id := statesOf(t, st, userID, "2026-12-16")[1].ID
		if _, err := st.MarkEditionStory(t.Context(), userID, "2026-12-16", id, store.StoryChange{MadeAt: editionTime, Dismissed: boolOf(true)}); err != nil {
			t.Fatal(err)
		}
		wantEditions(t, path, userID, edition)
		if got := kept(t, st, userID, "2026-12-16"); got.ReadAt != nil {
			t.Errorf("the edition is read at %v", got.ReadAt)
		}
	})
}

func TestMarkEditionReadEvents(t *testing.T) {
	t.Parallel()
	t.Run("the first mark reads the unread events, a later one none", func(t *testing.T) {
		st, _, userID, otherID := readingStore(t)
		storetest.AddEdition(t, st, userID, editionOf("2026-12-16", editionTime))
		storetest.AddEdition(t, st, otherID, editionOf("2026-12-16", editionTime))
		ids := statesOf(t, st, userID, "2026-12-16")
		mark := func(id int64, change store.StoryChange) {
			t.Helper()
			change.MadeAt = editionTime
			if _, err := st.MarkEditionStory(t.Context(), userID, "2026-12-16", id, change); err != nil {
				t.Fatal(err)
			}
		}
		mark(ids[2].ID, store.StoryChange{Dismissed: boolOf(true)})
		mark(ids[2].ID, store.StoryChange{Read: boolOf(false)})
		head, err := st.MarkEditionRead(t.Context(), userID, "2026-12-16")
		want := []store.StoryState{{ID: ids[0].ID, Read: true}, {ID: ids[1].ID, Read: true}, {ID: ids[2].ID, Read: true, Dismissed: true}}
		if err != nil || !reflect.DeepEqual(head.States, want) {
			t.Errorf("MarkEditionRead = %+v, %v; want the states %+v", head, err, want)
		}
		mark(ids[0].ID, store.StoryChange{Read: boolOf(false)})
		head, err = st.MarkEditionRead(t.Context(), userID, "2026-12-16")
		want[0].Read = false
		if err != nil || !reflect.DeepEqual(head.States, want) {
			t.Errorf("a second MarkEditionRead = %+v, %v; want the states %+v", head, err, want)
		}
		for _, s := range statesOf(t, st, otherID, "2026-12-16") {
			if s.Read || s.Dismissed {
				t.Errorf("the other user's event %+v changed", s)
			}
		}
	})
}

func TestEditionGestures(t *testing.T) {
	t.Parallel()
	t.Run("gives the defaults to a user who never changed it, and each user their own", func(t *testing.T) {
		st, _, userID, otherID := readingStore(t)
		read := func(id string) store.EditionGestures {
			t.Helper()
			got, err := st.EditionGestures(t.Context(), id)
			if err != nil {
				t.Fatal(err)
			}
			return got
		}
		if got := read(userID); got != store.DefaultEditionGestures() || got != (store.EditionGestures{Right: store.GestureRead, Left: store.GestureDismiss}) {
			t.Errorf("setting %+v, want the defaults", got)
		}
		for _, g := range []store.EditionGestures{{Right: store.GestureKeep, Left: store.GestureNone}, {Right: store.GestureFollow, Left: store.GestureFollow}} {
			if got, err := st.SetEditionGestures(t.Context(), userID, g); err != nil || got != g {
				t.Errorf("SetEditionGestures(%+v) = %+v, %v", g, got, err)
			}
			if got := read(userID); got != g {
				t.Errorf("setting %+v, want %+v", got, g)
			}
		}
		if got := read(otherID); got != store.DefaultEditionGestures() {
			t.Errorf("the other user's setting %+v, want the defaults", got)
		}
	})

	t.Run("refuses an unknown action and keeps the setting", func(t *testing.T) {
		st, _, userID, _ := readingStore(t)
		g := store.EditionGestures{Right: store.GestureKeep, Left: store.GestureDismiss}
		if _, err := st.SetEditionGestures(t.Context(), userID, g); err != nil {
			t.Fatal(err)
		}
		if _, err := st.SetEditionGestures(t.Context(), userID, store.EditionGestures{Right: "archive", Left: store.GestureNone}); err == nil {
			t.Error("an unknown action is stored")
		}
		if got, err := st.EditionGestures(t.Context(), userID); err != nil || got != g {
			t.Errorf("setting %+v, %v; want %+v", got, err, g)
		}
	})
}

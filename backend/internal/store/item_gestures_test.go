package store_test

import (
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// The swipe setting of « À lire » (reading-gestures design D2). The scenarios of item-gestures are
// proven through the API (httpapi/item_gestures_test.go); here, what the store guarantees.

func TestItemGestures(t *testing.T) {
	t.Parallel()
	t.Run("gives the defaults to a user who never changed it, and each user their own", func(t *testing.T) {
		st, _, userID, otherID := readingStore(t)
		read := func(id string) store.ItemGestures {
			t.Helper()
			got, err := st.ItemGestures(t.Context(), id)
			if err != nil {
				t.Fatal(err)
			}
			return got
		}
		if got := read(userID); got != store.DefaultItemGestures() || got != (store.ItemGestures{Right: store.ItemGestureRead, Left: store.ItemGesturePin}) {
			t.Errorf("setting %+v, want the defaults", got)
		}
		for _, g := range []store.ItemGestures{
			{Right: store.ItemGestureAnnotate, Left: store.ItemGestureNone},
			{Right: store.ItemGestureCorrect, Left: store.ItemGestureCorrect},
		} {
			if got, err := st.SetItemGestures(t.Context(), userID, g); err != nil || got != g {
				t.Errorf("SetItemGestures(%+v) = %+v, %v", g, got, err)
			}
			if got := read(userID); got != g {
				t.Errorf("setting %+v, want %+v", got, g)
			}
		}
		if got := read(otherID); got != store.DefaultItemGestures() {
			t.Errorf("the other user's setting %+v, want the defaults", got)
		}
	})

	t.Run("refuses an unknown action and keeps the setting", func(t *testing.T) {
		st, _, userID, _ := readingStore(t)
		g := store.ItemGestures{Right: store.ItemGesturePin, Left: store.ItemGestureRead}
		if _, err := st.SetItemGestures(t.Context(), userID, g); err != nil {
			t.Fatal(err)
		}
		if _, err := st.SetItemGestures(t.Context(), userID, store.ItemGestures{Right: store.GestureKeep, Left: store.ItemGestureNone}); err == nil {
			t.Error("an action of the editions is stored for « À lire »")
		}
		if got, err := st.ItemGestures(t.Context(), userID); err != nil || got != g {
			t.Errorf("setting %+v, %v; want %+v", got, err, g)
		}
	})

	t.Run("leaves the setting of the editions as it is", func(t *testing.T) {
		st, _, userID, _ := readingStore(t)
		if _, err := st.SetItemGestures(t.Context(), userID, store.ItemGestures{Right: store.ItemGestureNone, Left: store.ItemGestureNone}); err != nil {
			t.Fatal(err)
		}
		if got, err := st.EditionGestures(t.Context(), userID); err != nil || got != store.DefaultEditionGestures() {
			t.Errorf("edition setting %+v, %v; want the defaults", got, err)
		}
	})
}

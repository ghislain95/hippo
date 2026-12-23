package store_test

import (
	"context"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestReadProgressAt: the date of the last reading write (change edit-and-delete, design D5) is
// read by the detail and the list, nil until written.
func TestReadProgressAt(t *testing.T) {
	t.Parallel()
	t.Run("the detail and the list read the date of the last reading write", func(t *testing.T) {
		e := newListEnv(t)
		ctx := context.Background()
		read, never := e.item(t, e.owner, ""), e.item(t, e.owner, "")
		at := time.Date(2026, 12, 1, 8, 0, 0, 0, time.UTC)
		storetest.SetReadProgressAt(t, e.path, e.owner, read, &at)

		item, err := e.st.Item(ctx, e.owner, read)
		if err != nil {
			t.Fatal(err)
		}
		if item.ReadProgressAt == nil || !item.ReadProgressAt.Equal(at) {
			t.Errorf("Item read_progress_at = %v, want %v", item.ReadProgressAt, at)
		}
		for _, listed := range e.items(t, e.owner, store.ListQuery{}) {
			switch listed.ID {
			case read:
				if listed.ReadProgressAt == nil || !listed.ReadProgressAt.Equal(at) {
					t.Errorf("listed read_progress_at = %v, want %v", listed.ReadProgressAt, at)
				}
			case never:
				if listed.ReadProgressAt != nil {
					t.Errorf("listed read_progress_at of an item never read = %v, want nil", listed.ReadProgressAt)
				}
			}
		}
	})
}

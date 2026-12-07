package analysis_test

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// deleteItem deletes the item id of userID as DELETE /api/items/{item_id} does, through the
// store.
func (e *env) deleteItem(ctx context.Context, t *testing.T, userID, id string) {
	t.Helper()
	if _, err := e.st.DeleteItem(ctx, userID, id); err != nil {
		t.Errorf("DeleteItem: %v", err)
	}
}

// wantGone checks that the item id of userID answers not found.
func (e *env) wantGone(t *testing.T, userID, id string) {
	t.Helper()
	if _, err := e.st.Item(context.Background(), userID, id); !errors.Is(err, store.ErrNotFound) {
		t.Errorf("Item(%s) = %v, want ErrNotFound", id, err)
	}
}

// TestPassDeletedItems follows the requirement « A deleted item is never sent to the AI » of
// openspec/changes/edit-and-delete/specs/item-analysis/spec.md (design D7): one subtest per
// scenario, named after it.
func TestPassDeletedItems(t *testing.T) {
	t.Parallel()
	t.Run("An item deleted after submission and before the send is left out of the send", func(t *testing.T) {
		e := newPassEnv(t)
		userID := e.user(t, "owner")
		deleted := e.link(t, userID, "https://example.com/late-deleted-5c1d", ptr("NOTE-LATE-DELETED-5c1d"), store.Extraction{
			Mode: "full", Title: ptr("TITLE-LATE-DELETED-5c1d"), ContentText: ptr("CONTENT-LATE-DELETED-5c1d"),
		})
		other := e.link(t, userID, "https://example.com/other", nil, full)
		var seq int64
		cfg := e.passConfig(t)
		analysis.WithAfterSubmit(&cfg, func(ctx context.Context, user, _ string) {
			if it := e.item(t, user, deleted); it.Status != "submitted" {
				t.Errorf("the item is %s at the hook, want submitted", it.Status)
			}
			e.deleteItem(ctx, t, user, deleted)
			seq = storetest.TombstoneOf(t, e.path, user, deleted).ChangeSeq
		})
		e.run(t, cfg)

		bodies := e.ai.Bodies()
		if len(bodies) != 1 || fmt.Sprint(bodies[0].IDs()) != fmt.Sprint([]string{other}) {
			t.Fatalf("sent %v in %d bodies, want one batch with only %s", e.sentIDs(), len(bodies), other)
		}
		for _, marker := range []string{deleted, "late-deleted-5c1d", "NOTE-LATE-DELETED", "TITLE-LATE-DELETED", "CONTENT-LATE-DELETED"} {
			if bytes.Contains(bodies[0].Raw, []byte(marker)) {
				t.Errorf("the body contains %q", marker)
			}
		}
		e.wantGone(t, userID, deleted)
		if ts := storetest.TombstoneOf(t, e.path, userID, deleted); ts.BatchID != nil || ts.ChangeSeq != seq {
			t.Errorf("the tombstone has batch %v and seq %d, want no batch and seq %d unchanged", ts.BatchID, ts.ChangeSeq, seq)
		}
		b := e.batches(t, userID)
		if len(b) != 1 || b[0].Status != store.BatchInProgress || b[0].ItemCount != 1 {
			t.Fatalf("batches = %+v, want one in progress with 1 item", b)
		}
		if it := e.item(t, userID, other); it.Status != "submitted" || it.BatchID == nil || *it.BatchID != b[0].ID {
			t.Errorf("the other item is %s with batch %v, want submitted with %s", it.Status, it.BatchID, b[0].ID)
		}
		for _, line := range e.logLines(t) {
			if raw := fmt.Sprint(line); bytes.Contains([]byte(raw), []byte("LATE-DELETED")) {
				t.Errorf("log line %v holds content of the deleted item", line)
			}
		}
	})

	t.Run("When every item of the batch is deleted, nothing is sent", func(t *testing.T) {
		e := newPassEnv(t)
		userID := e.user(t, "owner")
		ids := []string{e.link(t, userID, "https://example.com/a", nil, full), e.link(t, userID, "https://example.com/b", nil, full)}
		cfg := e.passConfig(t)
		analysis.WithAfterSubmit(&cfg, func(ctx context.Context, user, _ string) {
			for _, id := range ids {
				e.deleteItem(ctx, t, user, id)
			}
		})
		e.run(t, cfg)
		if e.ai.Calls() != 0 {
			t.Errorf("%d calls, want none", e.ai.Calls())
		}
		for _, id := range ids {
			e.wantGone(t, userID, id)
		}
		if b := e.batches(t, userID); len(b) != 1 || b[0].Status != store.BatchFailed {
			t.Errorf("batches = %+v, want one failed", b)
		}
	})

	t.Run("A deleted item is not put back in the queue by a failed batch", func(t *testing.T) {
		e := newPassEnv(t)
		userID := e.user(t, "owner")
		id := e.link(t, userID, "https://example.com/a", nil, full)
		var seq int64
		e.ai.OnCreate(func(ctx context.Context) { // the deletion arrives during the send
			e.deleteItem(ctx, t, userID, id)
			seq = storetest.TombstoneOf(t, e.path, userID, id).ChangeSeq
		})
		e.ai.Script(analysistest.Reject)
		e.run(t, e.passConfig(t))
		if b := e.batches(t, userID); len(b) != 1 || b[0].Status != store.BatchFailed {
			t.Fatalf("batches = %+v, want one failed", b)
		}
		e.wantGone(t, userID, id)
		if ts := storetest.TombstoneOf(t, e.path, userID, id); ts.Status == "extracted" || ts.ChangeSeq != seq {
			t.Errorf("the tombstone is %s at seq %d, want it left out of the put-back at seq %d", ts.Status, ts.ChangeSeq, seq)
		}

		e.ai.OnCreate(nil)
		e.clock.Advance(24 * time.Hour)
		e.run(t, e.passConfig(t))
		if creates := e.ai.Creates(); creates != 1 {
			t.Errorf("%d creates after the next night, want only the refused one", creates)
		}
	})
}

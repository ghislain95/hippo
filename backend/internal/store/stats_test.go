package store_test

import (
	"context"
	"fmt"
	"maps"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// statsStatuses are the processing statuses of the CHECK of items.status.
var statsStatuses = []string{"queued", "extracted", "submitted", "analyzed", "failed"}

// atStatus captures a note of userID and sets its processing status by SQL.
func atStatus(t *testing.T, st *store.Store, path, userID, status string, private bool) string {
	t.Helper()
	in := note("marker " + status) // a note is never a duplicate (RG-04)
	in.IsPrivate = private
	item, _ := capture(t, st, userID, in, keepNote)
	if status != "queued" {
		var analyzedAt *time.Time
		if status == "analyzed" {
			analyzedAt = ptr(time.Date(2026, 10, 27, 9, 0, 0, 0, time.UTC))
		}
		storetest.SetAnalysisState(t, path, userID, item.ID, status, analyzedAt, 0)
	}
	return item.ID
}

func readStats(t *testing.T, st *store.Store, userID string, from, to time.Time) store.Stats {
	t.Helper()
	stats, err := st.Stats(context.Background(), userID, from, to)
	if err != nil {
		t.Fatalf("Stats: %v", err)
	}
	return stats
}

func byStatus(counts ...int) map[string]int {
	m := make(map[string]int, len(statsStatuses))
	for i, status := range statsStatuses {
		m[status] = counts[i]
	}
	return m
}

func TestStats(t *testing.T) {
	t.Parallel()
	// November 2026 in Paris time.
	from := time.Date(2026, 10, 31, 23, 0, 0, 0, time.UTC)
	to := time.Date(2026, 11, 30, 23, 0, 0, 0, time.UTC)

	t.Run("every status is answered, zero when the user has no item", func(t *testing.T) {
		st, _ := storetest.OpenWithPath(t)
		owner := newUser(t, st, "owner")
		got := readStats(t, st, owner, from, to)
		if !maps.Equal(got.ByStatus, byStatus(0, 0, 0, 0, 0)) || got.Queue != 0 || got.MonthSpend != 0 {
			t.Errorf("Stats = %+v, want every status at 0, no queue and no spend", got)
		}
	})

	t.Run("counts the live items by status, private ones included, deleted ones nowhere", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		owner := newUser(t, st, "owner")
		for _, status := range statsStatuses {
			atStatus(t, st, path, owner, status, false)
			atStatus(t, st, path, owner, status, true)
		}
		atStatus(t, st, path, owner, "analyzed", false)
		for _, status := range statsStatuses {
			storetest.DeleteItem(t, path, owner, atStatus(t, st, path, owner, status, false))
		}
		got := readStats(t, st, owner, from, to)
		if want := byStatus(2, 2, 2, 3, 2); !maps.Equal(got.ByStatus, want) {
			t.Errorf("ByStatus = %v, want %v", got.ByStatus, want)
		}
		if got.Queue != 1 {
			t.Errorf("Queue = %d, want 1 (the public extracted item)", got.Queue)
		}
	})

	t.Run("the queue is what the nightly selection reads, without its cap", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		owner := newUser(t, st, "owner")
		for range 3 {
			atStatus(t, st, path, owner, "extracted", false)
		}
		atStatus(t, st, path, owner, "extracted", true)
		atStatus(t, st, path, owner, "queued", false)
		atStatus(t, st, path, owner, "submitted", false)
		storetest.DeleteItem(t, path, owner, atStatus(t, st, path, owner, "extracted", false))
		got := readStats(t, st, owner, from, to)
		selected, err := st.AnalysisQueue(context.Background(), owner, 2)
		if err != nil {
			t.Fatalf("AnalysisQueue: %v", err)
		}
		all, err := st.AnalysisQueue(context.Background(), owner, 1000)
		if err != nil {
			t.Fatalf("AnalysisQueue: %v", err)
		}
		if got.Queue != 3 || len(all) != 3 || len(selected) != 2 {
			t.Errorf("Queue = %d, selection without cap %d, with a cap of 2 %d; want 3, 3 and 2", got.Queue, len(all), len(selected))
		}
	})

	t.Run("the spend is the month's spend of the budget guards", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		owner, other := newUser(t, st, "owner"), newUser(t, st, "other")
		for i, b := range []struct {
			user    string
			created time.Time
			cost    *float64
		}{
			{owner, from.Add(-time.Millisecond), ptr(1.0)}, // the month before
			{owner, from, ptr(0.25)},
			{owner, to.Add(-time.Millisecond), ptr(0.5)},
			{owner, to, ptr(7.0)},             // the month after
			{owner, from.Add(time.Hour), nil}, // cost not recorded yet
			{other, from.Add(time.Hour), ptr(3.0)},
		} {
			storetest.InsertBatch(t, path, b.user, storetest.Batch{
				ID: fmt.Sprintf("01JB8Z6Q4M1X2Y3Z4A5B6C7DC%d", i), Status: "ended", AnthropicBatchID: ptr(fmt.Sprintf("msgbatch_%d", i)),
				ItemCount: 1, CostUSD: b.cost, CreatedAt: b.created,
			})
		}
		for i, c := range []struct {
			user    string
			created time.Time
			cost    float64
		}{
			{owner, from.Add(30 * time.Minute), 0.125},
			{owner, from.Add(-time.Minute), 4.0}, // the month before
			{other, from.Add(time.Hour), 9.0},
		} {
			storetest.InsertAnalysisCall(t, path, c.user, storetest.AnalysisCall{
				ID: fmt.Sprintf("01JB8Z6Q4M1X2Y3Z4A5B6C7DE%d", i), ItemID: "01JB8Z6Q4M1X2Y3Z4A5B6C7DF0",
				Input: 1000, Output: 200, CostUSD: c.cost, CreatedAt: c.created,
			})
		}
		got := readStats(t, st, owner, from, to)
		if got.MonthSpend != 0.875 {
			t.Errorf("MonthSpend = %v, want 0.875 (batches of 0.25 and 0.50, a call of 0.125)", got.MonthSpend)
		}
		guard, err := st.MonthSpend(context.Background(), owner, from, to)
		if err != nil || guard != got.MonthSpend {
			t.Errorf("MonthSpend of the guards = %v, %v; want the same %v", guard, err, got.MonthSpend)
		}
		if got := readStats(t, st, other, from, to); got.MonthSpend != 12 {
			t.Errorf("MonthSpend of the other user = %v, want 12", got.MonthSpend)
		}
	})

	t.Run("another user's items and spend are not counted", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		owner, other := newUser(t, st, "owner"), newUser(t, st, "other")
		for _, status := range statsStatuses {
			atStatus(t, st, path, other, status, false)
			atStatus(t, st, path, other, status, true)
		}
		storetest.InsertBatch(t, path, other, storetest.Batch{
			ID: "01JB8Z6Q4M1X2Y3Z4A5B6C7DC0", Status: "ended", AnthropicBatchID: ptr("msgbatch_0"),
			ItemCount: 1, CostUSD: ptr(3.0), CreatedAt: from.Add(time.Hour),
		})
		got := readStats(t, st, owner, from, to)
		if !maps.Equal(got.ByStatus, byStatus(0, 0, 0, 0, 0)) || got.Queue != 0 || got.MonthSpend != 0 {
			t.Errorf("Stats of the owner = %+v, want nothing of the other user", got)
		}
		if got := readStats(t, st, other, from, to); !maps.Equal(got.ByStatus, byStatus(2, 2, 2, 2, 2)) || got.Queue != 1 || got.MonthSpend != 3 {
			t.Errorf("Stats of the other user = %+v, want 2 at each status, a queue of 1 and 3 spent", got)
		}
	})
}

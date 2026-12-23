package store

import (
	"path/filepath"
	"testing"
)

func TestMicroUSD(t *testing.T) {
	t.Parallel()
	for costUSD, want := range map[float64]int64{
		0: 0, 0.0143: 14_300, 0.0286: 28_600, 0.0021: 2_100, 0.0000014: 1, 0.0000016: 2, 0.0000004: 0, 1.234567: 1_234_567,
	} {
		if got := microUSD(costUSD); got != want {
			t.Errorf("microUSD(%v) = %d, want %d", costUSD, got, want)
		}
	}
}

func TestRaiseItemCost(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	st, err := Open(ctx, filepath.Join(t.TempDir(), "hippo.db"))
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })
	userID, err := st.CreateUser(ctx, "owner", "hash")
	if err != nil {
		t.Fatal(err)
	}
	item, _, err := st.CaptureItem(ctx, userID, NewItem{Kind: "note", Source: "manual", Status: "queued", Title: "n"}, nil)
	if err != nil {
		t.Fatal(err)
	}
	for _, step := range []struct {
		costUSD float64
		raised  bool
		want    int64 // 0: NULL
	}{{0, false, 0}, {0.0143, true, 14_300}, {0.0286, true, 42_900}, {0, false, 42_900}} {
		tx, err := st.db.BeginTx(ctx, nil)
		if err != nil {
			t.Fatal(err)
		}
		raised, err := raiseItemCost(ctx, tx, userID, item.ID, step.costUSD)
		if err != nil || raised != step.raised {
			t.Errorf("raiseItemCost(%v) = %t, %v; want %t", step.costUSD, raised, err, step.raised)
		}
		if err := tx.Commit(); err != nil {
			t.Fatal(err)
		}
		got, err := st.Item(ctx, userID, item.ID)
		if err != nil {
			t.Fatal(err)
		}
		if cost := got.AnalysisCostMicroUSD; (cost == nil) != (step.want == 0) || cost != nil && *cost != step.want {
			t.Errorf("cost after %v = %v, want %d", step.costUSD, cost, step.want)
		}
	}
}

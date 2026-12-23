package store_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file check the two writers of the cost of an item (RG-105, analysis-cost design
// D2, D3). The scenarios of the specification run through the pass, in internal/analysis, and the
// API, in internal/httpapi.

func wantItemCost(t *testing.T, item store.Item, want int64) {
	t.Helper()
	switch got := item.AnalysisCostMicroUSD; {
	case got == nil && want != 0:
		t.Errorf("no cost, want %d millionths", want)
	case got != nil && *got != want:
		t.Errorf("cost = %d millionths, want %d", *got, want)
	}
}

func TestItemCostOfALine(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	for _, outcome := range []store.Outcome{
		store.OutcomeRequeue, store.OutcomeCut, store.OutcomeInvalid, store.OutcomeStorageFailed,
	} {
		t.Run("a billed line settled as "+string(outcome)+" adds its cost once", func(t *testing.T) {
			e := newResultsEnv(t)
			batchID, ids := e.submitted(t, e.users[0], 1)
			for range 2 {
				if _, err := e.st.SettleItem(ctx, e.users[0], batchID, ids[0], outcome, 0.001); err != nil {
					t.Fatal(err)
				}
			}
			wantItemCost(t, e.item(t, e.users[0], ids[0]), 1000)
		})
	}

	t.Run("a response the database steps reject adds its cost", func(t *testing.T) {
		e := newResultsEnv(t)
		batchID, ids := e.submitted(t, e.users[0], 1)
		unknown := validTip(e.categoryID(t, e.users[0], "Dev"))
		unknown.Type.Key = "unknown"
		written, err := e.st.WriteAnalysis(ctx, e.users[0], batchID, ids[0], 0.001, unknown)
		if err != nil || written.Reason != store.RejectUnknownType {
			t.Fatalf("WriteAnalysis = %+v, %v; want the type rejected", written, err)
		}
		wantItemCost(t, e.item(t, e.users[0], ids[0]), 1000)
	})

	t.Run("a deleted item gets nothing", func(t *testing.T) {
		e := newResultsEnv(t)
		batchID, ids := e.submitted(t, e.users[0], 1)
		if _, err := e.st.DeleteItem(ctx, e.users[0], ids[0]); err != nil {
			t.Fatal(err)
		}
		before := storetest.TombstoneOf(t, e.path, e.users[0], ids[0])
		if settled, err := e.st.SettleItem(ctx, e.users[0], batchID, ids[0], store.OutcomeInvalid, 0.001); err != nil || settled != store.SettledDeleted {
			t.Fatalf("SettleItem = %s, %v", settled, err)
		}
		if after := storetest.TombstoneOf(t, e.path, e.users[0], ids[0]); after.CostMicroUSD != nil || after.ChangeSeq != before.ChangeSeq {
			t.Errorf("tombstone %+v, was %+v; want it unchanged", after, before)
		}
	})
}

func TestItemCostOfACall(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	callOf := func(itemID string, costUSD float64, at time.Time) store.NewAnalysisCall {
		return store.NewAnalysisCall{
			ItemID: itemID, Model: "claude-haiku-4-5", PromptVersion: 3, EnvelopeVersion: 1, CostUSD: costUSD, SentAt: at,
		}
	}

	t.Run("a call raises the cost of its item alone, in a new revision", func(t *testing.T) {
		e := newResultsEnv(t)
		id, neighbour := e.extractedLink(t, e.users[0]), e.extractedLink(t, e.users[0])
		before, untouched := e.item(t, e.users[0], id), e.item(t, e.users[0], neighbour)
		e.clock.Advance(time.Minute)
		if _, err := e.st.RecordAnalysisCall(ctx, e.users[0], callOf(id, 0.0286, e.clock.Now())); err != nil {
			t.Fatal(err)
		}
		after := e.item(t, e.users[0], id)
		wantItemCost(t, after, 28600)
		e.assertWritten(t, before, after)
		if after.Status != before.Status || after.Attempts != before.Attempts {
			t.Errorf("item %s with %d attempts, want only its cost changed", after.Status, after.Attempts)
		}
		if got := e.item(t, e.users[0], neighbour); got.AnalysisCostMicroUSD != nil || got.ChangeSeq != untouched.ChangeSeq {
			t.Errorf("neighbour %+v, want it unchanged", got)
		}
	})

	t.Run("a call that cost nothing leaves the item as it is", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		before := e.item(t, e.users[0], id)
		if _, err := e.st.RecordAnalysisCall(ctx, e.users[0], callOf(id, 0, e.clock.Now())); err != nil {
			t.Fatal(err)
		}
		if after := e.item(t, e.users[0], id); after.AnalysisCostMicroUSD != nil || after.ChangeSeq != before.ChangeSeq {
			t.Errorf("cost %v, seq %d → %d; want nothing written", after.AnalysisCostMicroUSD, before.ChangeSeq, after.ChangeSeq)
		}
	})

	t.Run("a call naming another user's item counts for neither", func(t *testing.T) {
		e := newResultsEnv(t)
		theirs := e.extractedLink(t, e.users[1])
		before := e.item(t, e.users[1], theirs)
		if _, err := e.st.RecordAnalysisCall(ctx, e.users[0], callOf(theirs, 0.002, e.clock.Now())); err != nil {
			t.Fatal(err)
		}
		if after := e.item(t, e.users[1], theirs); after.AnalysisCostMicroUSD != nil || after.ChangeSeq != before.ChangeSeq {
			t.Errorf("their item has the cost %v, seq %d → %d; want it unchanged", after.AnalysisCostMicroUSD, before.ChangeSeq, after.ChangeSeq)
		}
	})

	for _, refusal := range []struct {
		at     string
		refuse func(t testing.TB, path, userID, itemID string)
	}{
		{"its first write", func(t testing.TB, path, userID, itemID string) {
			t.Helper()
			storetest.RefuseItemWrites(t, path, userID, itemID, "")
		}},
		{"its revision, once the cost is raised", storetest.RefuseItemRevision},
	} {
		t.Run("a cost the item refuses at "+refusal.at+" keeps the row and draws no sequence", func(t *testing.T) {
			e := newResultsEnv(t)
			id := e.extractedLink(t, e.users[0])
			before, sequence := e.item(t, e.users[0], id), store.SequenceForTest(t, e.st)
			refusal.refuse(t, e.path, e.users[0], id)
			callID, err := e.st.RecordAnalysisCall(ctx, e.users[0], callOf(id, 0.002, e.clock.Now()))
			if !errors.Is(err, store.ErrItemCostNotAdded) {
				t.Errorf("RecordAnalysisCall = %v, want ErrItemCostNotAdded", err)
			}
			if calls := storetest.AnalysisCalls(t, e.path, e.users[0]); len(calls) != 1 || calls[0].ID != callID || calls[0].CostUSD != 0.002 {
				t.Errorf("calls %+v, want the one of id %q", calls, callID)
			}
			if after := e.item(t, e.users[0], id); after.AnalysisCostMicroUSD != nil || after.ChangeSeq != before.ChangeSeq {
				t.Errorf("item %+v, want it unchanged", after)
			}
			if got := store.SequenceForTest(t, e.st); got != sequence {
				t.Errorf("sequence %d → %d, want it unchanged", sequence, got)
			}
		})
	}
}

package httpapi_test

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"net/http"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/httpapi"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of GET /api/stats (stats, E4-11): one subtest per scenario of
// openspec/changes/stats/specs/statistics/spec.md, named after it, grouped by requirement. The
// fixtures read the time from a fixed clock, 27 October 2026 unless a scenario sets it.

// statsMembers and statusMembers are the members the contract requires in Stats.
var (
	statsMembers  = []string{"budget_reached", "failed_count", "items_by_status", "month_cost_usd", "monthly_budget_usd", "queue_size"}
	statusMembers = []string{"analyzed", "extracted", "failed", "queued", "submitted"}
)

// statsOf reads the statistics of the owner of token, checks the 200 and that every member of
// the contract is present, and returns them.
func (f fixture) statsOf(t *testing.T, token string) httpapi.Stats {
	t.Helper()
	resp := f.get(t, "/api/stats", token)
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /api/stats: status %d, body %s; want 200", resp.StatusCode, raw)
	}
	var members map[string]json.RawMessage
	if err := json.Unmarshal(raw, &members); err != nil {
		t.Fatalf("decode stats: %v", err)
	}
	var byStatus map[string]json.RawMessage
	if err := json.Unmarshal(members["items_by_status"], &byStatus); err != nil {
		t.Fatalf("decode items_by_status: %v", err)
	}
	if got, want := memberNames(members), strings.Join(statsMembers, ","); got != want {
		t.Errorf("members %s, want %s", got, want)
	}
	if got, want := memberNames(byStatus), strings.Join(statusMembers, ","); got != want {
		t.Errorf("items_by_status members %s, want %s", got, want)
	}
	var s httpapi.Stats
	if err := json.Unmarshal(raw, &s); err != nil {
		t.Fatalf("decode stats: %v", err)
	}
	return s
}

func memberNames[T any](members map[string]T) string {
	names := make([]string, 0, len(members))
	for name := range members {
		names = append(names, name)
	}
	sort.Strings(names)
	return strings.Join(names, ",")
}

// statusCounts are the counts of items_by_status, in a comparable form.
type statusCounts struct{ queued, extracted, submitted, analyzed, failed int }

func countsOf(s httpapi.Stats) statusCounts {
	b := s.ItemsByStatus
	return statusCounts{b.Queued, b.Extracted, b.Submitted, b.Analyzed, b.Failed}
}

// wantCounts checks items_by_status, and that failed_count equals its failed (RG-35).
func wantCounts(t *testing.T, s httpapi.Stats, want statusCounts) {
	t.Helper()
	if got := countsOf(s); got != want {
		t.Errorf("items_by_status = %+v, want %+v", got, want)
	}
	if s.FailedCount != s.ItemsByStatus.Failed {
		t.Errorf("failed_count = %d, items_by_status.failed = %d; want them equal", s.FailedCount, s.ItemsByStatus.Failed)
	}
}

// wantCost checks month_cost_usd, to the float sum of the recorded costs.
func wantCost(t *testing.T, s httpapi.Stats, want float64) {
	t.Helper()
	if math.Abs(s.MonthCostUsd-want) > 1e-9 {
		t.Errorf("month_cost_usd = %v, want %v", s.MonthCostUsd, want)
	}
}

// queuedItem captures a link of userID that waits for its extraction (no extraction worker runs
// in the fixture).
func (f fixture) queuedItem(t *testing.T, userID, name string) string {
	t.Helper()
	it, _, err := f.store.CaptureItem(context.Background(), userID, linkTo("https://example.com/"+name), nil)
	if err != nil {
		t.Fatalf("CaptureItem: %v", err)
	}
	return it.ID
}

// atEveryStatus gives userID an item at each processing status and a second analysed one, all
// public, and returns their ids.
func (f fixture) atEveryStatus(t *testing.T, userID string) []string {
	t.Helper()
	marker := fmt.Sprintf("marker-%s-", userID)
	queued := f.queuedItem(t, userID, marker+"queued")
	extracted := f.extractedItem(t, userID, linkTo("https://example.com/"+marker+"extracted"))
	submitted := f.extractedItem(t, userID, linkTo("https://example.com/"+marker+"submitted"))
	storetest.SetAnalysisState(t, f.dbPath, userID, submitted, "submitted", nil, 0)
	analyzedAt := f.clock.Now().Add(-time.Hour)
	var analysed []string
	for i := range 2 {
		id := f.extractedItem(t, userID, linkTo(fmt.Sprintf("https://example.com/%sanalyzed-%d", marker, i)))
		storetest.SetAnalysisState(t, f.dbPath, userID, id, "analyzed", &analyzedAt, 0)
		analysed = append(analysed, id)
	}
	failed := f.extractedItem(t, userID, linkTo("https://example.com/"+marker+"failed"))
	storetest.SetAnalysisState(t, f.dbPath, userID, failed, "failed", nil, 3)
	return append([]string{queued, extracted, submitted, failed}, analysed...)
}

// batchSpent records an ended batch of userID sent at sentAt that cost cost.
func (f fixture) batchSpent(t *testing.T, userID, id string, sentAt time.Time, cost float64) {
	t.Helper()
	storetest.InsertBatch(t, f.dbPath, userID, storetest.Batch{
		ID: id, Status: store.BatchEnded, AnthropicBatchID: ptrTo("msgbatch_" + id),
		ItemCount: 1, CostUSD: &cost, CreatedAt: sentAt,
	})
}

// callSpent records an immediate analysis of userID sent at sentAt that cost cost.
func (f fixture) callSpent(t *testing.T, userID, id string, sentAt time.Time, cost float64) {
	t.Helper()
	storetest.InsertAnalysisCall(t, f.dbPath, userID, storetest.AnalysisCall{
		ID: id, ItemID: "01JB8Z6Q4M1X2Y3Z4A5B6C7DF0", Input: 1000, Output: 200, CostUSD: cost, CreatedAt: sentAt,
	})
}

func TestStats(t *testing.T) {
	t.Parallel()
	t.Run("Items are counted by processing status", func(t *testing.T) {
		t.Run("Items are counted at each status", func(t *testing.T) {
			f := newFixture(t)
			f.atEveryStatus(t, f.userID)
			s := f.statsOf(t, testToken)
			wantCounts(t, s, statusCounts{queued: 1, extracted: 1, submitted: 1, analyzed: 2, failed: 1})
			if s.FailedCount != 1 {
				t.Errorf("failed_count = %d, want 1", s.FailedCount)
			}
		})

		t.Run("Private items are counted by status", func(t *testing.T) {
			f := newFixture(t)
			waiting := linkTo("https://example.com/private-waiting")
			waiting.IsPrivate = true
			f.extractedItem(t, f.userID, waiting)
			f.private(t, f.analysedLink(t, "private-analysed"), true)
			s := f.statsOf(t, testToken)
			wantCounts(t, s, statusCounts{extracted: 1, analyzed: 1})
			if s.QueueSize != 0 {
				t.Errorf("queue_size = %d, want 0: a private item is never in the queue (RG-12)", s.QueueSize)
			}
		})

		t.Run("A deleted item is not counted", func(t *testing.T) {
			f := newFixture(t)
			f.deleted(t, f.failed(t, "deleted"))
			s := f.statsOf(t, testToken)
			wantCounts(t, s, statusCounts{})
			if s.FailedCount != 0 {
				t.Errorf("failed_count = %d, want 0", s.FailedCount)
			}
		})

		t.Run("A user without items reads zeros", func(t *testing.T) {
			f := newFixture(t)
			s := f.statsOf(t, testToken)
			wantCounts(t, s, statusCounts{})
			wantCost(t, s, 0)
			if s.QueueSize != 0 || s.FailedCount != 0 || s.BudgetReached || s.MonthlyBudgetUsd != testBudgetUSD {
				t.Errorf("stats = %+v, want no queue, no failure, the budget of %v not reached", s, testBudgetUSD)
			}
		})
	})

	t.Run("The queue is what the next nightly batch would select", func(t *testing.T) {
		t.Run("Only extracted public items are in the queue", func(t *testing.T) {
			f := newFixture(t)
			f.queuedItem(t, f.userID, "queued")
			f.extracted(t, "public-1")
			f.extracted(t, "public-2")
			private := linkTo("https://example.com/private")
			private.IsPrivate = true
			f.extractedItem(t, f.userID, private)
			storetest.SetAnalysisState(t, f.dbPath, f.userID, f.extracted(t, "submitted"), "submitted", nil, 0)
			s := f.statsOf(t, testToken)
			if s.QueueSize != 2 {
				t.Errorf("queue_size = %d, want 2", s.QueueSize)
			}
			if queue := f.queueOf(t, f.userID); len(queue) != s.QueueSize {
				t.Errorf("the nightly selection holds %d items, queue_size %d; want the same", len(queue), s.QueueSize)
			}
		})

		t.Run("A queued reanalysis is in the queue", func(t *testing.T) {
			f := newAnalysisFixture(t)
			id := f.analysedLink(t, "reanalysed")
			_, item := capturedItem(t, f.retry(t, testToken, id), http.StatusOK)
			assertMembers(t, item, map[string]any{"status": "extracted"})
			s := f.statsOf(t, testToken)
			if s.QueueSize != 1 || s.ItemsByStatus.Extracted != 1 || s.ItemsByStatus.Analyzed != 0 {
				t.Errorf("queue_size = %d, items_by_status = %+v; want the reanalysis queued and extracted", s.QueueSize, countsOf(s))
			}
		})

		t.Run("The queue is not capped at the size of a batch", func(t *testing.T) {
			f := newFixture(t)
			for i := range analysis.MaxBatchItems + 1 {
				f.extracted(t, fmt.Sprintf("uncapped-%d", i))
			}
			s := f.statsOf(t, testToken)
			if s.QueueSize != 201 || analysis.MaxBatchItems != 200 {
				t.Errorf("queue_size = %d with a batch of %d at most; want 201", s.QueueSize, analysis.MaxBatchItems)
			}
		})
	})

	t.Run("The cost of the month is the spend the budget guards read", func(t *testing.T) {
		t.Run("Batches and immediate analyses of the month are added", func(t *testing.T) {
			f := newFixture(t)
			now := f.clock.Now() // 27 October 2026
			f.batchSpent(t, f.userID, "01JB8Z6Q4M1X2Y3Z4A5B6C7G01", now.Add(-48*time.Hour), 0.40)
			f.callSpent(t, f.userID, "01JB8Z6Q4M1X2Y3Z4A5B6C7G02", now.Add(-time.Hour), 0.05)
			f.batchSpent(t, f.userID, "01JB8Z6Q4M1X2Y3Z4A5B6C7G03", now.AddDate(0, -1, 0), 1)
			s := f.statsOf(t, testToken)
			wantCost(t, s, 0.40+0.05)
			if s.BudgetReached || s.MonthlyBudgetUsd != 5 {
				t.Errorf("budget_reached = %t, monthly_budget_usd = %v; want false with a budget of 5", s.BudgetReached, s.MonthlyBudgetUsd)
			}
		})

		t.Run("The month follows Paris time", func(t *testing.T) {
			f := newFixture(t)
			// 1 November 2026 at 0:30 in Paris.
			f.callSpent(t, f.userID, "01JB8Z6Q4M1X2Y3Z4A5B6C7G04", time.Date(2026, 10, 31, 23, 30, 0, 0, time.UTC), 0.05)
			f.clock.Set(time.Date(2026, 11, 15, 10, 0, 0, 0, time.UTC))
			wantCost(t, f.statsOf(t, testToken), 0.05)
		})

		t.Run("A batch counts in the month it was sent", func(t *testing.T) {
			f := newFixture(t)
			// Sent on 31 October 2026 at 23:30 in Paris, ended (its cost recorded) on 1 November.
			ended := time.Date(2026, 11, 1, 8, 0, 0, 0, time.UTC)
			cost := 0.40
			storetest.InsertBatch(t, f.dbPath, f.userID, storetest.Batch{
				ID: "01JB8Z6Q4M1X2Y3Z4A5B6C7G05", Status: store.BatchEnded, AnthropicBatchID: ptrTo("msgbatch_G05"),
				ItemCount: 1, CostUSD: &cost, CreatedAt: time.Date(2026, 10, 31, 22, 30, 0, 0, time.UTC), EndedAt: &ended,
			})
			f.clock.Set(time.Date(2026, 11, 15, 10, 0, 0, 0, time.UTC))
			wantCost(t, f.statsOf(t, testToken), 0)
		})

		t.Run("The budget reached is flagged", func(t *testing.T) {
			f := newFixture(t)
			now := f.clock.Now()
			f.batchSpent(t, f.userID, "01JB8Z6Q4M1X2Y3Z4A5B6C7G06", now.Add(-72*time.Hour), 2)
			f.batchSpent(t, f.userID, "01JB8Z6Q4M1X2Y3Z4A5B6C7G07", now.Add(-24*time.Hour), 3)
			s := f.statsOf(t, testToken)
			if s.MonthCostUsd != 5 || s.MonthlyBudgetUsd != 5 || !s.BudgetReached {
				t.Errorf("month_cost_usd = %v, monthly_budget_usd = %v, budget_reached = %t; want 5, 5 and true",
					s.MonthCostUsd, s.MonthlyBudgetUsd, s.BudgetReached)
			}
		})

		t.Run("A budget of zero is reached at once", func(t *testing.T) {
			f := newAnalysisFixture(t, func(cfg *analysis.PassConfig) { cfg.BudgetUSD = 0 })
			s := f.statsOf(t, testToken)
			wantCost(t, s, 0)
			if s.MonthlyBudgetUsd != 0 || !s.BudgetReached {
				t.Errorf("monthly_budget_usd = %v, budget_reached = %t; want 0 and true", s.MonthlyBudgetUsd, s.BudgetReached)
			}
			// The guard of an immediate analysis agrees: no analysis may be sent (RG-81).
			assertProblemType(t, f.analyzeNow(t, testToken, f.extracted(t, "zero")), http.StatusConflict, problemBudgetExceeded)
			if f.ai.Calls() != 0 {
				t.Errorf("%d calls to the AI, want none", f.ai.Calls())
			}
		})

		t.Run("The calls of the editions are added", func(t *testing.T) {
			f := newFixture(t)
			now := f.clock.Now() // 27 October 2026
			f.batchSpent(t, f.userID, "01JB8Z6Q4M1X2Y3Z4A5B6C7G11", now.Add(-48*time.Hour), 0.40)
			storetest.AddEditionCall(t, f.store, f.userID, now.Add(-2*time.Hour), 0.015)
			storetest.AddEditionCall(t, f.store, f.userID, now.Add(-time.Hour), 0.005)
			storetest.AddEditionCall(t, f.store, f.userID, now.AddDate(0, -1, 0), 0.50)
			wantCost(t, f.statsOf(t, testToken), 0.42)
		})

		t.Run("The transcriptions are added", func(t *testing.T) {
			f := newFixture(t)
			now := f.clock.Now() // 27 October 2026
			f.batchSpent(t, f.userID, "01JB8Z6Q4M1X2Y3Z4A5B6C7G11", now.Add(-48*time.Hour), 0.40)
			storetest.InsertTranscription(t, f.dbPath, f.userID, now.Add(-2*time.Hour), 0.015)
			storetest.InsertTranscription(t, f.dbPath, f.userID, now.Add(-time.Hour), 0.005)
			storetest.InsertTranscription(t, f.dbPath, f.userID, now.AddDate(0, -1, 0), 0.50)
			wantCost(t, f.statsOf(t, testToken), 0.42)
		})

		t.Run("The screen calls are added", func(t *testing.T) {
			f := newFixture(t)
			now := f.clock.Now() // 27 October 2026
			f.batchSpent(t, f.userID, "01JB8Z6Q4M1X2Y3Z4A5B6C7G11", now.Add(-48*time.Hour), 0.40)
			storetest.InsertScreenCall(t, f.dbPath, f.userID, now.Add(-2*time.Hour), 0.015)
			storetest.InsertScreenCall(t, f.dbPath, f.userID, now.Add(-time.Hour), 0.005)
			storetest.InsertScreenCall(t, f.dbPath, f.userID, now.AddDate(0, -1, 0), 0.50)
			wantCost(t, f.statsOf(t, testToken), 0.42)
		})

		t.Run("The comparisons are added", func(t *testing.T) {
			f := newFixture(t)
			now := f.clock.Now() // 27 October 2026
			f.batchSpent(t, f.userID, "01JB8Z6Q4M1X2Y3Z4A5B6C7G11", now.Add(-48*time.Hour), 0.40)
			storetest.InsertComparisonCall(t, f.dbPath, f.userID, now.Add(-2*time.Hour), 0.015)
			storetest.InsertComparisonCall(t, f.dbPath, f.userID, now.Add(-time.Hour), 0.005)
			storetest.InsertComparisonCall(t, f.dbPath, f.userID, now.AddDate(0, -1, 0), 0.50)
			wantCost(t, f.statsOf(t, testToken), 0.42)
		})

		t.Run("The web searches are added", func(t *testing.T) {
			f := newFixture(t)
			now := f.clock.Now() // 27 October 2026
			f.batchSpent(t, f.userID, "01JB8Z6Q4M1X2Y3Z4A5B6C7G11", now.Add(-48*time.Hour), 0.40)
			storetest.InsertWebCall(t, f.dbPath, f.userID, unknownItemID, now.Add(-2*time.Hour), 0.015)
			storetest.InsertWebCall(t, f.dbPath, f.userID, unknownItemID, now.Add(-time.Hour), 0.005)
			storetest.InsertWebCall(t, f.dbPath, f.userID, unknownItemID, now.AddDate(0, -1, 0), 0.50)
			wantCost(t, f.statsOf(t, testToken), 0.42)
		})
	})

	t.Run("Statistics belong to the user and send nothing", func(t *testing.T) {
		t.Run("Another user's items and spend are not counted", func(t *testing.T) {
			f := newFixture(t)
			f.atEveryStatus(t, f.otherID)
			waiting := linkTo("https://example.com/other-private")
			waiting.IsPrivate = true
			f.extractedItem(t, f.otherID, waiting)
			f.batchSpent(t, f.otherID, "01JB8Z6Q4M1X2Y3Z4A5B6C7G08", f.clock.Now().Add(-time.Hour), 3)
			f.callSpent(t, f.otherID, "01JB8Z6Q4M1X2Y3Z4A5B6C7G09", f.clock.Now().Add(-time.Hour), 0.5)
			storetest.AddEditionCall(t, f.store, f.otherID, f.clock.Now().Add(-time.Hour), 0.25)
			storetest.InsertTranscription(t, f.dbPath, f.otherID, f.clock.Now().Add(-time.Hour), 0.125)
			storetest.InsertScreenCall(t, f.dbPath, f.otherID, f.clock.Now().Add(-time.Hour), 0.0625)
			storetest.InsertComparisonCall(t, f.dbPath, f.otherID, f.clock.Now().Add(-time.Hour), 0.03125)
			storetest.InsertWebCall(t, f.dbPath, f.otherID, unknownItemID, f.clock.Now().Add(-time.Hour), 0.015625)
			s := f.statsOf(t, testToken)
			wantCounts(t, s, statusCounts{})
			wantCost(t, s, 0)
			if s.QueueSize != 0 || s.FailedCount != 0 || s.BudgetReached {
				t.Errorf("stats = %+v, want nothing of the other user", s)
			}
			// The other user reads their own.
			theirs := f.statsOf(t, otherToken)
			wantCounts(t, theirs, statusCounts{queued: 1, extracted: 2, submitted: 1, analyzed: 2, failed: 1})
			wantCost(t, theirs, 3.984375)
			if theirs.QueueSize != 1 {
				t.Errorf("queue_size of the other user = %d, want 1", theirs.QueueSize)
			}
		})

		t.Run("Reading the statistics sends nothing to the AI", func(t *testing.T) {
			f := newAnalysisFixture(t)
			ids := []string{f.extracted(t, "marker-waiting-1"), f.extracted(t, "marker-waiting-2")}
			private := linkTo("https://example.com/marker-private")
			private.IsPrivate = true
			ids = append(ids, f.extractedItem(t, f.userID, private))
			f.batchSpent(t, f.userID, "01JB8Z6Q4M1X2Y3Z4A5B6C7G10", f.clock.Now().Add(-time.Hour), 1)
			before := make([]store.Item, len(ids))
			for i, id := range ids {
				before[i] = f.storedItem(t, f.userID, id)
			}
			s := f.statsOf(t, testToken)
			if s.QueueSize != 2 || s.BudgetReached {
				t.Fatalf("queue_size = %d, budget_reached = %t; want 2 items waiting and the budget not reached", s.QueueSize, s.BudgetReached)
			}
			if f.ai.Calls() != 0 || f.ai.Messages() != 0 {
				t.Errorf("%d calls, %d messages; want no request to the AI", f.ai.Calls(), f.ai.Messages())
			}
			for i, id := range ids {
				after := f.storedItem(t, f.userID, id)
				if after.Status != before[i].Status || after.ChangeSeq != before[i].ChangeSeq || !after.UpdatedAt.Equal(before[i].UpdatedAt) {
					t.Errorf("item %d changed: %s seq %d → %s seq %d", i, before[i].Status, before[i].ChangeSeq, after.Status, after.ChangeSeq)
				}
			}
			if logs := f.logs.String(); strings.Contains(logs, "marker") || strings.Contains(logs, "example.com") {
				t.Errorf("logs hold item content:\n%s", logs)
			}
		})

		t.Run("Statistics need the token", func(t *testing.T) {
			f := newFixture(t)
			assertProblem(t, f.get(t, "/api/stats", ""), http.StatusUnauthorized)
		})
	})
}

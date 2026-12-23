package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/analysis/anthropic"
	"github.com/ghislain95/hippo/backend/internal/analysis/envelopetest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of POST /api/items/{item_id}/analyze and /retry (analyze-and-retry, tasks 6.2 to
// 6.4): the real handler, the real store and the real analysis pass over the fake AI service.

const (
	problemPrivateItem     = "urn:hippo:problem:private-item"
	problemLinkOnlyItem    = "urn:hippo:problem:link-only-item"
	problemNotReady        = "urn:hippo:problem:not-ready"
	problemSubmitted       = "urn:hippo:problem:already-submitted"
	problemBusy            = "urn:hippo:problem:analysis-busy"
	problemUnavailable     = "urn:hippo:problem:analysis-unavailable"
	problemBudgetExceeded  = "urn:hippo:problem:budget-exceeded"
	problemNotRetryable    = "urn:hippo:problem:not-retryable"
	newTipFiche            = `{"template":"tip","tip":"Une nouvelle astuce fictive.","steps":["Faire cela."],"materials":[],"warnings":[]}`
	invalidRequestType     = "invalid_request_error"
	analyzePathFormat      = "/api/items/%s/analyze"
	retryPathFormat        = "/api/items/%s/retry"
	immediateAnalysisEvent = "immediate analysis"
)

func (f fixture) analyzeNow(t *testing.T, token, id string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPost, fmt.Sprintf(analyzePathFormat, id), token, "", "")
}

func (f fixture) retry(t *testing.T, token, id string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPost, fmt.Sprintf(retryPathFormat, id), token, "", "")
}

// extractedItem captures in for userID through the store and writes its extraction: an item
// waiting for the nightly batch.
func (f fixture) extractedItem(t *testing.T, userID string, in store.NewItem) string {
	t.Helper()
	ctx := context.Background()
	it, _, err := f.store.CaptureItem(ctx, userID, in, nil)
	if err != nil {
		t.Fatalf("CaptureItem: %v", err)
	}
	if written, err := f.store.WriteExtraction(ctx, userID, it.ID, store.Extraction{
		Mode: "full", ContentText: ptrTo("Le contenu extrait de la page."),
	}); err != nil || !written {
		t.Fatalf("WriteExtraction = %v, %v", written, err)
	}
	return it.ID
}

// linkTo is a link capture of rawURL.
func linkTo(rawURL string) store.NewItem {
	return store.NewItem{Kind: "link", Source: "share", Status: "queued", Title: "example.com", URL: &rawURL, NormalizedURL: &rawURL}
}

// extracted is an extracted public link of the owner at a URL of its own.
func (f fixture) extracted(t *testing.T, name string) string {
	t.Helper()
	return f.extractedItem(t, f.userID, linkTo("https://example.com/"+name))
}

// failed is an extracted link of the owner set failed after three invalid responses.
func (f fixture) failed(t *testing.T, name string) string {
	t.Helper()
	id := f.extracted(t, name)
	storetest.SetAnalysisState(t, f.dbPath, f.userID, id, "failed", nil, 3)
	storetest.SetLastError(t, f.dbPath, f.userID, id, store.LastErrorInvalidResponse)
	return id
}

// classifyInput is a valid classify_item input of a tip in Dev with fiche.
func (f fixture) classifyInput(t *testing.T, fiche string) json.RawMessage {
	t.Helper()
	raw, err := json.Marshal(envelopetest.Filled(map[string]any{
		"type": map[string]any{"key": "tip"}, "category": map[string]any{"id": f.categoryID(t, "Dev")},
		"tags": []any{"go", "testing"}, "title": "Un titre fictif", "fiche": json.RawMessage(fiche),
		"language": "en", "freshness": "timeless", "content_ok": true, "content_issue": nil,
	}))
	if err != nil {
		t.Fatal(err)
	}
	return raw
}

// validAnswer is a valid answer of a direct call with fiche.
func (f fixture) validAnswer(t *testing.T, fiche string) analysistest.Answer {
	t.Helper()
	return analysistest.Answered(analysis.Result{
		StopReason: "tool_use", ToolCalls: []analysis.ToolCall{{Name: "classify_item", Input: f.classifyInput(t, fiche)}},
		Usage: analysis.Usage{Input: 1000, Output: 200},
	})
}

// textAnswer is an answer holding only text: an invalid response.
var textAnswer = analysistest.Answered(analysis.Result{StopReason: "end_turn", Usage: analysis.Usage{Input: 1000, Output: 20}})

// spent records an ended batch of userID costing cost this Paris month (October 2026).
func (f fixture) spent(t *testing.T, userID string, cost float64) {
	t.Helper()
	storetest.InsertBatch(t, f.dbPath, userID, storetest.Batch{
		ID: "01JB8Z6Q4M1X2Y3Z4A5B6C7G00", Status: store.BatchEnded, AnthropicBatchID: ptrTo("msgbatch_spent"),
		ItemCount: 1, CostUSD: &cost, CreatedAt: f.clock.Now().Add(-24 * time.Hour),
	})
}

// held sends the analysis of id in a goroutine, the fake holding its call, and returns once
// the call waits; wait returns the status of the answer.
func (f fixture) held(t *testing.T, id string) (release func(), wait func() int) {
	t.Helper()
	release, answer := f.heldAnswer(t, id)
	return release, func() int { status, _ := answer(); return status }
}

// heldAnswer is held, and wait returns the status and the body of the answer.
func (f fixture) heldAnswer(t *testing.T, id string) (release func(), wait func() (int, []byte)) {
	t.Helper()
	started, release := f.ai.HoldMessages()
	t.Cleanup(release)
	type answer struct {
		status int
		body   []byte
	}
	done := make(chan answer, 1)
	go func() {
		req, err := http.NewRequestWithContext(context.Background(), http.MethodPost, f.server.URL+fmt.Sprintf(analyzePathFormat, id), nil)
		if err != nil {
			done <- answer{}
			return
		}
		req.Header.Set("Authorization", "Bearer "+testToken)
		resp, err := f.server.Client().Do(req)
		if err != nil {
			done <- answer{}
			return
		}
		body, _ := io.ReadAll(resp.Body) // a cut body fails the caller's decoding
		_ = resp.Body.Close()
		done <- answer{resp.StatusCode, body}
	}()
	<-started
	return release, func() (int, []byte) { a := <-done; return a.status, a.body }
}

// unchanged checks that the stored item of userID did not change since before.
func (f fixture) unchanged(t *testing.T, userID, id string, before store.Item) {
	t.Helper()
	after := f.storedItem(t, userID, id)
	if after.ChangeSeq != before.ChangeSeq || after.Status != before.Status || after.Attempts != before.Attempts ||
		!after.UpdatedAt.Equal(before.UpdatedAt) || after.IsPrivate != before.IsPrivate {
		t.Errorf("item %s changed: %s, %d attempts, seq %d → %s, %d, %d", id, before.Status, before.Attempts, before.ChangeSeq,
			after.Status, after.Attempts, after.ChangeSeq)
	}
}

// nightRequest runs the nightly pass and returns the parsed params of the request of id, or
// fails the test when the batch does not carry it.
func (f fixture) nightRequest(t *testing.T, id string) map[string]json.RawMessage {
	t.Helper()
	if err := f.pass.Run(context.Background()); err != nil {
		t.Fatalf("Run: %v", err)
	}
	for _, b := range f.ai.Bodies() {
		var body struct {
			Requests []struct {
				CustomID string                     `json:"custom_id"`
				Params   map[string]json.RawMessage `json:"params"`
			} `json:"requests"`
		}
		if err := json.Unmarshal(b.Raw, &body); err != nil {
			t.Fatal(err)
		}
		for _, r := range body.Requests {
			if r.CustomID == id {
				return r.Params
			}
		}
	}
	t.Fatalf("the nightly batch does not carry %s", id)
	return nil
}

// nightCarries runs the nightly pass and tells whether its batch carries id.
func (f fixture) nightCarries(t *testing.T, id string) bool {
	t.Helper()
	if err := f.pass.Run(context.Background()); err != nil {
		t.Fatalf("Run: %v", err)
	}
	for _, b := range f.ai.Bodies() {
		if slices.Contains(b.IDs(), id) {
			return true
		}
	}
	return false
}

func TestAnalyzeItem(t *testing.T) {
	t.Parallel()
	t.Run("An item can be analysed now", func(t *testing.T) {
		t.Run("An extracted item is analysed now", func(t *testing.T) {
			f := newAnalysisFixture(t)
			id := f.extracted(t, "a")
			f.ai.ScriptMessages(f.validAnswer(t, newTipFiche))
			raw, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
			assertMembers(t, item, map[string]any{"id": id, "status": "analyzed", "model": "claude-haiku-5-5", "attempts": float64(0)})
			wantFiche(t, item, newTipFiche)
			wantItemSchema(t, raw)
			if item["analyzed_at"] == nil || item["prompt_version"] == nil {
				t.Errorf("analyzed_at %v, prompt_version %v; want both set", item["analyzed_at"], item["prompt_version"])
			}
			if f.ai.Messages() != 1 {
				t.Errorf("%d calls, want exactly 1", f.ai.Messages())
			}
		})

		t.Run("A failed item is analysed now", func(t *testing.T) {
			f := newAnalysisFixture(t)
			id := f.failed(t, "a")
			f.ai.ScriptMessages(f.validAnswer(t, newTipFiche))
			_, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
			assertMembers(t, item, map[string]any{"status": "analyzed", "attempts": float64(0), "last_error": nil})
		})

		t.Run("An analysed item is reanalysed now", func(t *testing.T) {
			f := newAnalysisFixture(t)
			id := f.extracted(t, "a")
			f.analyse(t, id, "tip", tipFiche, "go", "testing")
			before := f.storedItem(t, f.userID, id)
			f.clock.Advance(time.Hour)
			f.ai.ScriptMessages(f.validAnswer(t, newTipFiche))
			_, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
			assertMembers(t, item, map[string]any{"status": "analyzed"})
			wantFiche(t, item, newTipFiche)
			after := f.storedItem(t, f.userID, id)
			if !after.AnalyzedAt.After(*before.AnalyzedAt) || after.ChangeSeq <= before.ChangeSeq {
				t.Errorf("analyzed_at %v → %v, seq %d → %d; want later and greater", before.AnalyzedAt, after.AnalyzedAt,
					before.ChangeSeq, after.ChangeSeq)
			}
		})
	})

	t.Run("An immediate analysis is refused in a fixed order", func(t *testing.T) {
		t.Run("Without a token nothing is analysed", func(t *testing.T) {
			f := newAnalysisFixture(t)
			id := f.extracted(t, "a")
			before := f.storedItem(t, f.userID, id)
			assertProblem(t, f.analyzeNow(t, "", id), http.StatusUnauthorized)
			f.unchanged(t, f.userID, id, before)
			if f.ai.Messages() != 0 {
				t.Errorf("%d calls, want none", f.ai.Messages())
			}
		})

		t.Run("Another user's item is not analysed", func(t *testing.T) {
			f := newAnalysisFixture(t)
			theirs := f.extractedItem(t, f.otherID, linkTo("https://example.com/theirs"))
			before := f.storedItem(t, f.otherID, theirs)
			assertProblem(t, f.analyzeNow(t, testToken, theirs), http.StatusNotFound)
			f.unchanged(t, f.otherID, theirs, before)
			if f.ai.Messages() != 0 {
				t.Errorf("%d calls, want none", f.ai.Messages())
			}
		})

		t.Run("An unknown or deleted item is not analysed", func(t *testing.T) {
			f := newAnalysisFixture(t)
			deleted := f.extracted(t, "a")
			storetest.DeleteItem(t, f.dbPath, f.userID, deleted)
			for _, id := range []string{unknownItemID, deleted} {
				assertProblem(t, f.analyzeNow(t, testToken, id), http.StatusNotFound)
			}
			if f.ai.Messages() != 0 {
				t.Errorf("%d calls, want none", f.ai.Messages())
			}
		})

		t.Run("An item still being extracted is refused", func(t *testing.T) {
			f := newAnalysisFixture(t)
			id := f.newLink(t, testToken, false)
			assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemNotReady)
			if f.ai.Messages() != 0 {
				t.Errorf("%d calls, want none", f.ai.Messages())
			}
		})

		t.Run("An item in tonight's batch is refused", func(t *testing.T) {
			f := newAnalysisFixture(t)
			id := f.extracted(t, "a")
			batchID := f.submit(t, id)
			assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemSubmitted)
			if it := f.storedItem(t, f.userID, id); it.BatchID == nil || *it.BatchID != batchID || f.ai.Messages() != 0 {
				t.Errorf("batch %v, %d calls; want the batch kept and no call", it.BatchID, f.ai.Messages())
			}
		})

		t.Run("Without an API key the analysis is unavailable", func(t *testing.T) {
			f := newAnalysisFixture(t, func(cfg *analysis.PassConfig) { cfg.Analyzer = nil })
			id := f.extracted(t, "a")
			before := f.storedItem(t, f.userID, id)
			assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusServiceUnavailable, problemUnavailable)
			f.unchanged(t, f.userID, id, before)
		})

		t.Run("A private item is refused before the budget", func(t *testing.T) {
			f := newAnalysisFixture(t)
			f.spent(t, f.userID, 5)
			in := linkTo("https://example.com/private")
			in.IsPrivate = true
			id := f.extractedItem(t, f.userID, in)
			assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemPrivateItem)
		})

		t.Run("A link-only item is refused before the budget", func(t *testing.T) {
			f := newAnalysisFixture(t)
			f.spent(t, f.userID, 5)
			id := f.linkOnlyItem(t, "https://le-cap.example.com/a")
			before := f.storedItem(t, f.userID, id)
			assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemLinkOnlyItem)
			f.unchanged(t, f.userID, id, before)
			if f.ai.Messages() != 0 {
				t.Errorf("%d calls, want none", f.ai.Messages())
			}
		})

		t.Run("A private link-only item answers private first", func(t *testing.T) {
			f := newAnalysisFixture(t)
			id := f.linkOnlyItem(t, "https://le-cap.example.com/a")
			f.patchOK(t, id, `{"is_private": true}`)
			assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemPrivateItem)
		})

		t.Run("An item being extracted is refused before the budget", func(t *testing.T) {
			f := newAnalysisFixture(t)
			f.spent(t, f.userID, 5)
			id := f.newLink(t, testToken, false)
			assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemNotReady)
		})

		t.Run("A running analysis is refused before the budget", func(t *testing.T) {
			f := newAnalysisFixture(t)
			f.spent(t, f.userID, 5)
			id := f.extracted(t, "a")
			// A batch whose send has an unknown outcome: the pass reconciles it first, and the
			// item is analysed while the pass lists the batches.
			storetest.InsertBatch(t, f.dbPath, f.userID, storetest.Batch{
				ID: "01JB8Z6Q4M1X2Y3Z4A5B6C7G01", Status: store.BatchPending, ItemCount: 1, CreatedAt: f.clock.Now().Add(-time.Hour),
			})
			var during *http.Response
			f.ai.OnList(func(context.Context) { during = f.analyzeNow(t, testToken, id) })
			if err := f.pass.Run(context.Background()); err != nil {
				t.Fatalf("Run: %v", err)
			}
			if during == nil {
				t.Fatal("the pass listed no batch")
			}
			assertProblemType(t, during, http.StatusConflict, problemBusy)
		})
	})

	t.Run("A private item is never sent by an immediate analysis", func(t *testing.T) {
		t.Run("Private items at every status are never sent", func(t *testing.T) {
			f := newAnalysisFixture(t)
			ctx := context.Background()
			markers := map[string]string{}
			for _, status := range []string{"queued", "extracted", "submitted", "analyzed", "failed"} {
				marker := "MARKER-PRIVATE-" + status
				in := linkTo("https://example.com/" + marker)
				in.Title, in.UserNote = marker, ptrTo(marker)
				var id string
				if status == "queued" {
					it, _, err := f.store.CaptureItem(ctx, f.userID, in, nil)
					if err != nil {
						t.Fatal(err)
					}
					id = it.ID
				} else {
					id = f.extractedItem(t, f.userID, in)
				}
				switch status {
				case "submitted":
					f.submit(t, id)
				case "analyzed":
					f.analyse(t, id, "tip", tipFiche, "go", "testing")
				case "failed":
					storetest.SetAnalysisState(t, f.dbPath, f.userID, id, "failed", nil, 3)
				}
				if _, err := f.store.SetPrivate(ctx, f.userID, id, true); err != nil {
					t.Fatal(err)
				}
				markers[id] = marker
			}
			f.ai.ScriptMessages(f.validAnswer(t, newTipFiche))
			for id := range markers {
				assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemPrivateItem)
			}
			if f.ai.Calls() != 0 {
				t.Errorf("the AI service received %d calls, want none", f.ai.Calls())
			}
		})
	})

	t.Run("An immediate analysis respects the monthly budget", func(t *testing.T) {
		t.Run("Budget reached, no immediate call", func(t *testing.T) {
			f := newAnalysisFixture(t)
			f.spent(t, f.userID, 5)
			id := f.extracted(t, "a")
			before := f.storedItem(t, f.userID, id)
			assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemBudgetExceeded)
			f.unchanged(t, f.userID, id, before)
			if f.ai.Messages() != 0 {
				t.Errorf("%d calls, want none", f.ai.Messages())
			}
			if !strings.Contains(f.logs.String(), `"outcome":"budget_reached"`) {
				t.Errorf("no log line with the reason budget_reached in:\n%s", f.logs.String())
			}
		})

		t.Run("The calls of the editions count for an immediate analysis", func(t *testing.T) {
			f := newAnalysisFixture(t)
			f.spent(t, f.userID, 4.5)
			storetest.AddEditionCall(t, f.store, f.userID, f.clock.Now().Add(-time.Hour), 0.5)
			id := f.extracted(t, "a")
			before := f.storedItem(t, f.userID, id)
			assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemBudgetExceeded)
			f.unchanged(t, f.userID, id, before)
			if f.ai.Messages() != 0 {
				t.Errorf("%d calls, want none", f.ai.Messages())
			}
		})
	})

	t.Run("The transcriptions count for an immediate analysis", func(t *testing.T) {
		f := newAnalysisFixture(t)
		f.spent(t, f.userID, 4.5)
		storetest.InsertTranscription(t, f.dbPath, f.userID, f.clock.Now().Add(-time.Hour), 0.5)
		id := f.extracted(t, "a")
		before := f.storedItem(t, f.userID, id)
		assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemBudgetExceeded)
		f.unchanged(t, f.userID, id, before)
		if f.ai.Messages() != 0 {
			t.Errorf("%d calls, want none", f.ai.Messages())
		}
	})

	t.Run("The screen calls count for an immediate analysis", func(t *testing.T) {
		f := newAnalysisFixture(t)
		f.spent(t, f.userID, 4.5)
		storetest.InsertScreenCall(t, f.dbPath, f.userID, f.clock.Now().Add(-time.Hour), 0.5)
		id := f.extracted(t, "a")
		before := f.storedItem(t, f.userID, id)
		assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemBudgetExceeded)
		f.unchanged(t, f.userID, id, before)
		if f.ai.Messages() != 0 {
			t.Errorf("%d calls, want none", f.ai.Messages())
		}
	})

	t.Run("The comparisons count for an immediate analysis", func(t *testing.T) {
		f := newAnalysisFixture(t)
		f.spent(t, f.userID, 4.5)
		storetest.InsertComparisonCall(t, f.dbPath, f.userID, f.clock.Now().Add(-time.Hour), 0.5)
		id := f.extracted(t, "a")
		before := f.storedItem(t, f.userID, id)
		assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemBudgetExceeded)
		f.unchanged(t, f.userID, id, before)
		if f.ai.Messages() != 0 {
			t.Errorf("%d calls, want none", f.ai.Messages())
		}
	})

	t.Run("One analysis runs at a time", func(t *testing.T) {
		t.Run("Two immediate analyses at once", func(t *testing.T) {
			f := newAnalysisFixture(t)
			first, second := f.extracted(t, "a"), f.extracted(t, "b")
			f.ai.ScriptMessages(f.validAnswer(t, newTipFiche))
			release, wait := f.held(t, first)
			assertProblemType(t, f.analyzeNow(t, testToken, second), http.StatusConflict, problemBusy)
			release()
			if status := wait(); status != http.StatusOK {
				t.Errorf("first analysis answered %d, want 200", status)
			}
			if f.ai.Messages() != 1 {
				t.Errorf("%d calls, want exactly 1", f.ai.Messages())
			}
		})
	})

	t.Run("The outcome of a direct call follows the batch outcomes", func(t *testing.T) {
		t.Run("An invalid response counts an attempt", func(t *testing.T) {
			f := newAnalysisFixture(t)
			id := f.extracted(t, "a")
			f.ai.ScriptMessages(textAnswer, analysistest.ServerFailure(529, "overloaded_error")) // it is asked again
			_, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
			assertMembers(t, item, map[string]any{"status": "extracted", "attempts": float64(1), "last_error": "invalid_response"})
			if _, ok := item["fiche"]; ok && item["fiche"] != nil {
				t.Errorf("fiche = %v, want none", item["fiche"])
			}
		})
	})

	t.Run("A direct call outlives its client and stops with the backend", func(t *testing.T) {
		t.Run("A client that leaves does not cancel the call", func(t *testing.T) {
			f := newAnalysisFixture(t)
			id := f.extracted(t, "a")
			f.ai.ScriptMessages(f.validAnswer(t, newTipFiche))
			started, release := f.ai.HoldMessages()
			t.Cleanup(release)
			ctx, cancel := context.WithCancel(context.Background())
			done := make(chan error, 1)
			go func() {
				req, err := http.NewRequestWithContext(ctx, http.MethodPost, f.server.URL+fmt.Sprintf(analyzePathFormat, id), nil)
				if err == nil {
					req.Header.Set("Authorization", "Bearer "+testToken)
					var resp *http.Response
					if resp, err = f.server.Client().Do(req); err == nil {
						_ = resp.Body.Close()
					}
				}
				done <- err
			}()
			<-started
			cancel()
			if err := <-done; err == nil {
				t.Fatal("the client's request did not end with its context")
			}
			release()
			// The nightly pass takes the lock once the analysis returned: a point after it.
			if err := f.pass.Run(context.Background()); err != nil {
				t.Fatal(err)
			}
			if it := f.storedItem(t, f.userID, id); it.Status != "analyzed" {
				t.Errorf("item %s, want analyzed", it.Status)
			}
			if calls := storetest.AnalysisCalls(t, f.dbPath, f.userID); len(calls) != 1 {
				t.Errorf("%d costs recorded, want the call's", len(calls))
			}
		})
	})
}

func TestRetryItem(t *testing.T) {
	t.Parallel()
	t.Run("A failed item is queued again", func(t *testing.T) {
		f := newAnalysisFixture(t)
		id := f.failed(t, "a")
		before := f.storedItem(t, f.userID, id)
		f.clock.Advance(time.Minute)
		raw, item := capturedItem(t, f.retry(t, testToken, id), http.StatusOK)
		wantItemSchema(t, raw)
		assertMembers(t, item, map[string]any{"id": id, "status": "extracted", "attempts": float64(0), "last_error": nil})
		after := f.storedItem(t, f.userID, id)
		// The storetest helpers stamp their writes with the real clock: the store's is compared.
		if !after.UpdatedAt.Equal(f.clock.Now()) || after.ChangeSeq <= before.ChangeSeq {
			t.Errorf("updated_at %v, seq %d → %d; want %v and greater", after.UpdatedAt, before.ChangeSeq, after.ChangeSeq, f.clock.Now())
		}
		if !f.nightCarries(t, id) {
			t.Error("the nightly batch does not carry the item")
		}
	})

	t.Run("A too long item gets one more try at the doubled cap", func(t *testing.T) {
		f := newAnalysisFixture(t)
		id := f.failed(t, "a")
		storetest.SetLastError(t, f.dbPath, f.userID, id, store.LastErrorTooLong)
		storetest.SetIncompleteRetried(t, f.dbPath, f.userID, id)
		_, item := capturedItem(t, f.retry(t, testToken, id), http.StatusOK)
		assertMembers(t, item, map[string]any{"status": "extracted", "last_error": nil})
		if got := string(f.nightRequest(t, id)["max_tokens"]); got != "18000" {
			t.Errorf("nightly cap %s, want 18000", got)
		}
	})

	t.Run("An analysed item is queued for a reanalysis", func(t *testing.T) {
		f := newAnalysisFixture(t)
		id := f.extracted(t, "a")
		f.analyse(t, id, "tip", tipFiche, "go", "testing")
		before := f.storedItem(t, f.userID, id)
		_, item := capturedItem(t, f.retry(t, testToken, id), http.StatusOK)
		assertMembers(t, item, map[string]any{"status": "extracted"})
		wantFiche(t, item, tipFiche)
		if after := f.storedItem(t, f.userID, id); !after.AnalyzedAt.Equal(*before.AnalyzedAt) {
			t.Errorf("analyzed_at %v → %v, want the same", before.AnalyzedAt, after.AnalyzedAt)
		}
		if !f.nightCarries(t, id) {
			t.Error("the nightly batch does not carry the item")
		}
	})

	t.Run("Queuing again sends nothing", func(t *testing.T) {
		f := newAnalysisFixture(t)
		failed, analysed := f.failed(t, "a"), f.extracted(t, "b")
		f.analyse(t, analysed, "tip", tipFiche, "go", "testing")
		for _, id := range []string{failed, analysed} {
			capturedItem(t, f.retry(t, testToken, id), http.StatusOK)
		}
		if f.ai.Calls() != 0 {
			t.Errorf("the AI service received %d calls, want none", f.ai.Calls())
		}
	})

	t.Run("A private item is not queued again", func(t *testing.T) {
		f := newAnalysisFixture(t)
		failed, analysed := f.failed(t, "a"), f.extracted(t, "b")
		f.analyse(t, analysed, "tip", tipFiche, "go", "testing")
		for _, id := range []string{failed, analysed} {
			if _, err := f.store.SetPrivate(context.Background(), f.userID, id, true); err != nil {
				t.Fatal(err)
			}
			before := f.storedItem(t, f.userID, id)
			assertProblemType(t, f.retry(t, testToken, id), http.StatusConflict, problemPrivateItem)
			f.unchanged(t, f.userID, id, before)
		}
	})

	t.Run("Items that are not failed nor analysed are not queued again", func(t *testing.T) {
		f := newAnalysisFixture(t)
		queued := f.newLink(t, testToken, false)
		extracted, submitted := f.extracted(t, "b"), f.extracted(t, "c")
		f.submit(t, submitted)
		for _, id := range []string{queued, extracted, submitted} {
			before := f.storedItem(t, f.userID, id)
			assertProblemType(t, f.retry(t, testToken, id), http.StatusConflict, problemNotRetryable)
			f.unchanged(t, f.userID, id, before)
		}
	})

	t.Run("Another user's item is not queued again", func(t *testing.T) {
		f := newAnalysisFixture(t)
		theirs := f.extractedItem(t, f.otherID, linkTo("https://example.com/theirs"))
		storetest.SetAnalysisState(t, f.dbPath, f.otherID, theirs, "failed", nil, 3)
		assertProblem(t, f.retry(t, testToken, theirs), http.StatusNotFound)
		if it := f.storedItem(t, f.otherID, theirs); it.Status != "failed" {
			t.Errorf("other user's item %s, want failed", it.Status)
		}
	})

	t.Run("An unknown item is not queued again", func(t *testing.T) {
		f := newAnalysisFixture(t)
		assertProblem(t, f.retry(t, testToken, unknownItemID), http.StatusNotFound)
	})
}

func TestQueuedReanalysisPrivacy(t *testing.T) {
	t.Parallel()
	t.Run("An extracted item without fiche made private stays extracted", func(t *testing.T) {
		f := newAnalysisFixture(t)
		id := f.extracted(t, "a")
		_, item := capturedItem(t, f.patchItem(t, testToken, id, `{"is_private": true}`), http.StatusOK)
		assertMembers(t, item, map[string]any{"is_private": true, "status": "extracted"})
	})

	t.Run("A queued reanalysis made private goes back to its fiche", func(t *testing.T) {
		f := newAnalysisFixture(t)
		id := f.extracted(t, "a")
		f.analyse(t, id, "tip", tipFiche, "go", "testing")
		capturedItem(t, f.retry(t, testToken, id), http.StatusOK)
		f.ai.ScriptMessages(textAnswer, analysistest.ServerFailure(529, "overloaded_error")) // it is asked again
		_, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
		assertMembers(t, item, map[string]any{"status": "extracted", "attempts": float64(1)})
		before := f.storedItem(t, f.userID, id)

		_, item = capturedItem(t, f.patchItem(t, testToken, id, `{"is_private": true}`), http.StatusOK)
		assertMembers(t, item, map[string]any{"is_private": true, "status": "analyzed", "attempts": float64(0), "last_error": nil})
		wantFiche(t, item, tipFiche)
		after := f.storedItem(t, f.userID, id)
		if !after.AnalyzedAt.Equal(*before.AnalyzedAt) || after.ChangeSeq <= before.ChangeSeq {
			t.Errorf("analyzed_at %v → %v, seq %d → %d; want the same date and a greater seq", before.AnalyzedAt, after.AnalyzedAt,
				before.ChangeSeq, after.ChangeSeq)
		}
	})

	t.Run("A cancelled reanalysis made public again queues nothing", func(t *testing.T) {
		f := newAnalysisFixture(t)
		id := f.extracted(t, "a")
		f.analyse(t, id, "tip", tipFiche, "go", "testing")
		capturedItem(t, f.retry(t, testToken, id), http.StatusOK)
		capturedItem(t, f.patchItem(t, testToken, id, `{"is_private": true}`), http.StatusOK)
		_, item := capturedItem(t, f.patchItem(t, testToken, id, `{"is_private": false}`), http.StatusOK)
		assertMembers(t, item, map[string]any{"is_private": false, "status": "analyzed"})
		if f.nightCarries(t, id) {
			t.Error("the nightly batch carries the item")
		}
	})
}

// TestImmediateAnalysisLogs is the scenario « Immediate analysis logs carry no content », with
// the real Anthropic client against a local server: the key and the API's message are really
// handled.
func TestImmediateAnalysisLogs(t *testing.T) {
	t.Parallel()
	t.Run("Immediate analysis logs carry no content", func(t *testing.T) {
		const (
			apiKey     = "sk-ant-MARKER-KEY-of-the-log-test-7f3a"
			apiMessage = "MARKER-API-MESSAGE-quoting-MARKER-CONTENT"
			ficheText  = "MARKER-FICHE-TEXT"
			answerText = "MARKER-RESPONSE-TEXT"
		)
		var (
			answers []string
			next    int
		)
		ai := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			_, _ = io.Copy(io.Discard, r.Body)
			w.Header().Set("Content-Type", "application/json")
			answer := answers[next]
			next++
			if strings.HasPrefix(answer, "400:") {
				w.WriteHeader(http.StatusBadRequest)
				answer = strings.TrimPrefix(answer, "400:")
			}
			_, _ = io.WriteString(w, answer)
		}))
		t.Cleanup(ai.Close)
		client, err := anthropic.New(apiKey, anthropic.WithBaseURL(ai.URL), anthropic.WithHTTPClient(ai.Client()))
		if err != nil {
			t.Fatal(err)
		}
		f := newAnalysisFixture(t, func(cfg *analysis.PassConfig) { cfg.Analyzer = client })
		fiche := `{"template":"tip","tip":"` + ficheText + `","steps":["Faire cela."],"materials":[],"warnings":[]}`
		message := func(content string) string {
			return `{"id":"msg_01","type":"message","role":"assistant","model":"claude-haiku-4-5","content":[` + content +
				`],"stop_reason":"tool_use","usage":{"input_tokens":1000,"output_tokens":200}}`
		}
		answers = []string{
			message(`{"type":"tool_use","id":"t1","name":"classify_item","input":` + string(f.classifyInput(t, fiche)) + `}`),
			message(`{"type":"text","text":"` + answerText + `"}`),
			`400:{"type":"error","error":{"type":"invalid_request_error","message":"` + apiMessage + `"}}`,
		}
		values := []string{apiKey, apiMessage, ficheText, answerText}
		var ids []string
		for i := range answers {
			marker := fmt.Sprintf("MARKER-ITEM-%d", i)
			in := linkTo("https://example.com/" + marker)
			in.Title, in.UserNote = marker+"-TITLE", ptrTo(marker+"-NOTE")
			ids = append(ids, f.extractedItem(t, f.userID, in))
			values = append(values, marker)
		}
		answers = slices.Insert(answers, 2, answers[1]) // the rejected answer is asked again
		for _, id := range ids {
			capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
		}
		capturedItem(t, f.retry(t, testToken, ids[0]), http.StatusOK)

		logs := f.logs.String()
		for _, value := range append(values, "Le contenu extrait") {
			if strings.Contains(logs, value) {
				t.Errorf("the logs contain %q", value)
			}
		}
		lines := map[string]map[string]any{}
		for line := range strings.SplitSeq(strings.TrimSpace(logs), "\n") {
			var fields map[string]any
			if err := json.Unmarshal([]byte(line), &fields); err != nil {
				t.Fatalf("log line is not JSON: %q", line)
			}
			if fields["msg"] == immediateAnalysisEvent {
				lines[fields["item_id"].(string)] = fields
			}
		}
		for i, id := range ids {
			line, ok := lines[id]
			if !ok {
				t.Errorf("no immediate analysis line for item %d", i)
				continue
			}
			if line["outcome"] == nil || line["duration_ms"] == nil {
				t.Errorf("line %v, want an outcome and a duration", line)
			}
			if i < 2 && (line["input_tokens"] != float64(1000) || line["cost_usd"] == nil) {
				t.Errorf("line %v, want the tokens and the cost of the answered call", line)
			}
		}
		if lines[ids[2]]["error_type"] != invalidRequestType || lines[ids[2]]["status"] != float64(400) {
			t.Errorf("line of the refused request %v, want status 400 and its type", lines[ids[2]])
		}
		if !bytes.Contains([]byte(logs), []byte(`"msg":"retry item"`)) {
			t.Error("no retry line")
		}
	})
}

// TestReanalysisSearchIndex checks, after both changes merged, that a reanalysis is found by its
// new fiche and no longer by the old one, through the search index of read-api (its triggers on
// title and search_text; objection 21 of the adversarial pass of analyze-and-retry).
func TestReanalysisSearchIndex(t *testing.T) {
	t.Parallel()
	ficheWith := func(word string) string {
		return `{"template":"tip","tip":"Une astuce ` + word + `.","steps":["Faire cela."],"materials":[],"warnings":[]}`
	}

	t.Run("an immediate reanalysis is found by its new fiche", func(t *testing.T) {
		f := newAnalysisFixture(t)
		id := f.extracted(t, "a")
		f.analyse(t, id, "tip", ficheWith("ancienmot"), "go", "testing")
		storetest.SetSearchText(t, f.dbPath, f.userID, id, "Une astuce ancienmot.") // as the pass flattens it
		if got := f.search(t, "ancienmot").IDs; !slices.Equal(got, []string{id}) {
			t.Fatalf("search of the old fiche before = %v, want [%s]", got, id)
		}
		f.ai.ScriptMessages(f.validAnswer(t, ficheWith("zephyrine")))
		capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
		if got := f.search(t, "zephyrine").IDs; !slices.Equal(got, []string{id}) {
			t.Errorf("search of the new fiche = %v, want [%s]", got, id)
		}
		if got := f.search(t, "ancienmot").IDs; len(got) != 0 {
			t.Errorf("search of the old fiche = %v, want nothing", got)
		}
	})

	t.Run("a nightly reanalysis is found by its new fiche", func(t *testing.T) {
		f := newAnalysisFixture(t)
		id := f.extracted(t, "a")
		f.analyse(t, id, "tip", ficheWith("ancienmot"), "go", "testing")
		storetest.SetSearchText(t, f.dbPath, f.userID, id, "Une astuce ancienmot.") // as the pass flattens it
		if got := f.search(t, "ancienmot").IDs; !slices.Equal(got, []string{id}) {
			t.Fatalf("search of the old fiche before = %v, want [%s]", got, id)
		}
		capturedItem(t, f.retry(t, testToken, id), http.StatusOK)
		ctx := context.Background()
		if err := f.pass.Run(ctx); err != nil {
			t.Fatalf("Run: %v", err)
		}
		batches, err := f.store.BatchesToFollow(ctx, f.userID)
		if err != nil || len(batches) != 1 || batches[0].AnthropicBatchID == nil {
			t.Fatalf("batches to follow = %+v, %v; want the nightly batch", batches, err)
		}
		result := analysis.Result{
			CustomID: id, Kind: analysis.ResultSucceeded, StopReason: "tool_use",
			ToolCalls: []analysis.ToolCall{{Name: "classify_item", Input: f.classifyInput(t, ficheWith("zephyrine"))}},
		}
		f.ai.ScriptStates(*batches[0].AnthropicBatchID, analysistest.Ended(f.clock.Now()))
		f.ai.ScriptResults(*batches[0].AnthropicBatchID, analysistest.Download{Lines: analysistest.Lines(result)})
		if err := f.pass.Follow(ctx); err != nil {
			t.Fatalf("Follow: %v", err)
		}
		if it := f.storedItem(t, f.userID, id); it.Status != "analyzed" {
			t.Fatalf("item %s after the batch, want analyzed", it.Status)
		}
		if got := f.search(t, "zephyrine").IDs; !slices.Equal(got, []string{id}) {
			t.Errorf("search of the new fiche = %v, want [%s]", got, id)
		}
		if got := f.search(t, "ancienmot").IDs; len(got) != 0 {
			t.Errorf("search of the old fiche = %v, want nothing", got)
		}
	})
}

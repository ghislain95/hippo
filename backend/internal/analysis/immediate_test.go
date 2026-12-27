package analysis_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"image/jpeg"
	"net/http"
	"net/http/httptest"
	"os"
	"runtime"
	"slices"
	"sync/atomic"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file run an immediate analysis through the real pass (Pass.Analyze), the
// fake AI service and a real database (analyze-and-retry, tasks 5.2 and 5.3). The HTTP route
// and the refusal order seen by a client are tested in internal/httpapi.

// immediateEnv is a results env with the pass whose Analyze the tests call.
type immediateEnv struct {
	*resultsEnv
	pass *analysis.Pass
}

func newImmediateEnv(t *testing.T) *immediateEnv {
	t.Helper()
	e := &immediateEnv{resultsEnv: newResultsEnv(t)}
	e.pass = e.newPass(t, e.cfg)
	return e
}

// newPass returns a pass of cfg, closed at the end of the test.
func (e *immediateEnv) newPass(t *testing.T, cfg analysis.PassConfig) *analysis.Pass {
	t.Helper()
	pass, err := analysis.NewPass(cfg)
	if err != nil {
		t.Fatalf("NewPass: %v", err)
	}
	t.Cleanup(pass.Close)
	return pass
}

func (e *immediateEnv) analyze(id string) (store.Item, error) {
	return e.pass.Analyze(context.Background(), e.userID, id)
}

// mustAnalyze analyses id now and fails the test unless it answered an item.
func (e *immediateEnv) mustAnalyze(t *testing.T, id string) store.Item {
	t.Helper()
	it, err := e.analyze(id)
	if err != nil {
		t.Fatalf("Analyze: %v", err)
	}
	return it
}

// validTip is a valid answer of a direct call choosing tip in Dev, with usage.
func (e *immediateEnv) validTip(t *testing.T, usage analysis.Usage) analysis.Result {
	t.Helper()
	r := valid(t, "", tipInput(e.categoryID(t, e.userID, "Dev")).with("fiche", otherTipFiche))
	r.CustomID, r.Usage = "", usage
	return r
}

// answer scripts the next direct calls.
func (e *immediateEnv) answer(results ...analysis.Result) {
	answers := make([]analysistest.Answer, len(results))
	for i, r := range results {
		answers[i] = analysistest.Answered(r)
	}
	e.ai.ScriptMessages(answers...)
}

// answerOnce answers the next direct call with r, and no later one: a rejected answer is asked again
// (retry_test.go).
func (e *immediateEnv) answerOnce(r analysis.Result) {
	e.ai.ScriptMessages(analysistest.Answered(r), analysistest.ServerFailure(529, "overloaded_error"))
}

// textOnly is an answer holding only text: rejected (no tool call).
func textOnly(usage analysis.Usage) analysis.Result {
	return analysis.Result{Kind: analysis.ResultSucceeded, StopReason: "end_turn", Usage: usage}
}

// cutAnswer is an answer stopped at its output cap.
func cutAnswer(usage analysis.Usage) analysis.Result {
	return analysis.Result{Kind: analysis.ResultSucceeded, StopReason: "max_tokens", Usage: usage}
}

// directRequest parses the body of a direct call as the params of a batch request.
func directRequest(t *testing.T, raw []byte) request {
	t.Helper()
	var r request
	if err := json.Unmarshal([]byte(`{"custom_id":"direct","params":`+string(raw)+`}`), &r); err != nil {
		t.Fatalf("the body of the call is not JSON params: %v", err)
	}
	return r
}

// onlyCall returns the body of the single direct call received.
func (e *immediateEnv) onlyCall(t *testing.T) []byte {
	t.Helper()
	bodies := e.ai.MessageBodies()
	if len(bodies) != 1 {
		t.Fatalf("%d direct calls, want 1", len(bodies))
	}
	return bodies[0]
}

// calls are the immediate analysis rows of the user.
func (e *immediateEnv) calls(t *testing.T) []storetest.AnalysisCall {
	t.Helper()
	return storetest.AnalysisCalls(t, e.path, e.userID)
}

// analysedLink captures rawURL with note, sends it in a batch and applies a valid tip.
func (e *immediateEnv) analysedLink(t *testing.T, rawURL string, note *string) string {
	t.Helper()
	id := e.link(t, e.userID, rawURL, note, full)
	b := e.sent(t, e.userID, e.newBatch(), id)
	e.apply(t, b, valid(t, id, tipInput(e.categoryID(t, e.userID, "Dev"))))
	return id
}

// failedLink is an extracted link set failed with attempts attempts.
func (e *immediateEnv) failedLink(t *testing.T, attempts int) string {
	t.Helper()
	id := e.items(t, e.userID, 1)[0]
	storetest.SetAnalysisState(t, e.path, e.userID, id, "failed", nil, attempts)
	storetest.SetLastError(t, e.path, e.userID, id, store.LastErrorInvalidResponse)
	return id
}

// held starts the analysis of id in a goroutine, the fake holding the call, and returns once
// the call waits; wait returns its outcome after release.
func (e *immediateEnv) held(t *testing.T, id string) (release func(), wait func() (store.Item, error)) {
	t.Helper()
	started, release := e.ai.HoldMessages()
	t.Cleanup(release)
	type outcome struct {
		item store.Item
		err  error
	}
	done := make(chan outcome, 1)
	go func() {
		it, err := e.analyze(id)
		done <- outcome{it, err}
	}()
	<-started
	return release, func() (store.Item, error) {
		o := <-done
		return o.item, o.err
	}
}

func TestImmediateRequest(t *testing.T) {
	t.Parallel()
	t.Run("An extracted item is analysed now", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		e.answer(e.validTip(t, analysis.Usage{Input: 100, Output: 20}))

		it := e.mustAnalyze(t, id)
		if it.Status != "analyzed" || string(it.FicheJSON) != string(otherTipFiche) || it.AnalyzedAt == nil ||
			*it.Model != testModel || *it.PromptVersion != int64(e.prompt.Version) || *it.EnvelopeVersion != int64(e.prompt.EnvelopeVersion) ||
			it.TypeKey == nil || *it.TypeKey != "tip" {
			t.Errorf("item %+v; want analyzed as a tip with the configured versions", it)
		}
		if e.ai.Messages() != 1 || e.ai.Creates() != 0 {
			t.Errorf("%d direct calls and %d batches, want exactly one call", e.ai.Messages(), e.ai.Creates())
		}
	})

	t.Run("The call carries the request of the nightly batch", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.link(t, e.userID, "https://example.com/page", ptr("Une note de capture"), full)
		reqs := e.requests(t, e.userID, 0)
		queue, err := e.st.AnalysisQueue(context.Background(), e.userID, 200)
		if err != nil || len(queue) != 1 {
			t.Fatalf("AnalysisQueue = %v, %v", queue, err)
		}
		if added, err := reqs.Add(context.Background(), queue[0]); err != nil || !added {
			t.Fatalf("Add = %v, %v", added, err)
		}
		var want bytes.Buffer
		if _, err := reqs.WriteParams(&want, id); err != nil {
			t.Fatal(err)
		}
		e.answer(e.validTip(t, analysis.Usage{Input: 100}))

		e.mustAnalyze(t, id)
		got := e.onlyCall(t)
		if !bytes.Equal(got, want.Bytes()) {
			t.Errorf("call body:\n%s\nwant the params of the nightly request:\n%s", got, want.Bytes())
		}
		if bytes.Contains(got, []byte("custom_id")) {
			t.Error("the call carries a custom_id")
		}
		r := directRequest(t, got)
		p := r.Params.parsed
		if p.Model != testModel || p.MaxTokens != 12000 || p.ToolChoice["type"] != "auto" || len(p.System) != 2 ||
			p.System[1].CacheControl["type"] != "ephemeral" || len(p.Messages) != 1 {
			t.Errorf("params = model %s, cap %d, tool choice %v, %d system blocks, %d messages", p.Model, p.MaxTokens,
				p.ToolChoice, len(p.System), len(p.Messages))
		}
	})

	t.Run("A retried cut item is called with the doubled cap", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		storetest.SetIncompleteRetried(t, e.path, e.userID, id)
		e.answer(e.validTip(t, analysis.Usage{}))
		e.mustAnalyze(t, id)
		if got := directRequest(t, e.onlyCall(t)).Params.parsed.MaxTokens; got != 18000 {
			t.Errorf("output cap %d, want 18000", got)
		}
	})

	t.Run("An image is sent as its reduced copy", func(t *testing.T) {
		e := newImmediateEnv(t)
		original := imagetest.QuadrantJPEG(4000, 3000)
		id, file := e.image(t, e.userID, original, "image/jpeg", nil)
		e.answer(e.validTip(t, analysis.Usage{}))
		e.mustAnalyze(t, id)
		images := directRequest(t, e.onlyCall(t)).images(t)
		if len(images) != 1 {
			t.Fatalf("%d images, want 1", len(images))
		}
		img, err := jpeg.Decode(bytes.NewReader(images[0]))
		if err != nil || img.Bounds().Dx() != 1568 || img.Bounds().Dy() != 1176 {
			t.Errorf("image %v, %v; want a JPEG of 1568 × 1176", err, img.Bounds())
		}
		stored, err := os.ReadFile(file)
		if err != nil || !bytes.Equal(stored, original) {
			t.Errorf("stored file changed (%v)", err)
		}
	})

	t.Run("A failed item is analysed now", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.failedLink(t, 3)
		e.answer(e.validTip(t, analysis.Usage{}))
		if it := e.mustAnalyze(t, id); it.Status != "analyzed" || it.Attempts != 0 || it.LastError != nil {
			t.Errorf("item %s, attempts %d, last_error %v; want analyzed, 0, null", it.Status, it.Attempts, it.LastError)
		}
	})

	t.Run("An analysed item is reanalysed now", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.analysed(t)
		before := e.item(t, e.userID, id)
		e.clock.Advance(time.Hour)
		e.answer(e.validTip(t, analysis.Usage{}))
		it := e.mustAnalyze(t, id)
		if it.Status != "analyzed" || string(it.FicheJSON) != string(otherTipFiche) || !it.AnalyzedAt.After(*before.AnalyzedAt) ||
			it.ChangeSeq <= before.ChangeSeq {
			t.Errorf("item %s, fiche %s, analyzed_at %v, seq %d; want the new fiche, later, greater", it.Status, it.FicheJSON,
				it.AnalyzedAt, it.ChangeSeq)
		}
	})

	t.Run("A reanalysis starts from the stored content", func(t *testing.T) {
		var hits atomic.Int32
		page := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			hits.Add(1)
			_, _ = w.Write([]byte("<html><body>Un autre texte</body></html>"))
		}))
		t.Cleanup(page.Close)
		e := newImmediateEnv(t)
		id := e.analysedLink(t, page.URL+"/page", nil)
		e.answer(e.validTip(t, analysis.Usage{}))
		e.mustAnalyze(t, id)
		content := directRequest(t, e.onlyCall(t)).content(t)
		if len(content) != 1 || !bytes.Contains([]byte(content[0].Text), []byte("Le contenu")) ||
			bytes.Contains([]byte(content[0].Text), []byte("Un autre texte")) {
			t.Errorf("message %+v, want the stored content", content)
		}
		if hits.Load() != 0 {
			t.Errorf("%d requests to the link's URL, want none", hits.Load())
		}
	})
}

func TestImmediateBudget(t *testing.T) {
	t.Parallel()
	budget := []struct {
		name    string
		now     time.Time
		batches map[time.Time]float64
		calls   map[time.Time]float64
		sent    bool
	}{
		{
			"Budget reached, no immediate call", passStart,
			map[time.Time]float64{passStart.Add(-48 * time.Hour): 2.5, passStart.Add(-24 * time.Hour): 2.5},
			nil, false,
		},
		{
			"Immediate analyses count in the spend", passStart,
			map[time.Time]float64{passStart.Add(-48 * time.Hour): 4.98},
			map[time.Time]float64{passStart.Add(-time.Hour): 0.02},
			false,
		},
		{"Spend below the budget allows the call", passStart, map[time.Time]float64{passStart.Add(-48 * time.Hour): 4.99}, nil, true},
		// 00:30 in Paris on 1 February 2027 (23:30 UTC on 31 January).
		{
			"Last month's immediate analyses do not count", time.Date(2027, 3, 1, 9, 0, 0, 0, time.UTC), nil,
			map[time.Time]float64{time.Date(2027, 1, 31, 23, 30, 0, 0, time.UTC): 5},
			true,
		},
		{
			"The month of an immediate analysis follows Paris time", time.Date(2027, 2, 2, 9, 0, 0, 0, time.UTC), nil,
			map[time.Time]float64{time.Date(2027, 1, 31, 23, 30, 0, 0, time.UTC): 5},
			false,
		},
	}
	for _, tc := range budget {
		t.Run(tc.name, func(t *testing.T) {
			e := newImmediateEnv(t)
			n := 0
			for created, cost := range tc.batches {
				endedBatch(t, e.passEnv, e.userID, n, created, cost)
				n++
			}
			id := e.items(t, e.userID, 1)[0]
			for created, cost := range tc.calls {
				storetest.InsertAnalysisCall(t, e.path, e.userID, storetest.AnalysisCall{
					ID: fmt.Sprintf("01JB8Z6Q4M1X2Y3Z4A5B6C7F%02d", n), ItemID: id, CostUSD: cost, CreatedAt: created,
				})
				n++
			}
			e.clock.Set(tc.now)
			before := e.item(t, e.userID, id)
			e.answer(e.validTip(t, analysis.Usage{}))

			_, err := e.analyze(id)
			if tc.sent {
				if err != nil || e.ai.Messages() != 1 {
					t.Errorf("Analyze = %v, %d calls; want the call", err, e.ai.Messages())
				}
				return
			}
			if !errors.Is(err, analysis.ErrBudgetReached) || e.ai.Messages() != 0 {
				t.Errorf("Analyze = %v, %d calls; want ErrBudgetReached and no call", err, e.ai.Messages())
			}
			if after := e.item(t, e.userID, id); after.ChangeSeq != before.ChangeSeq || after.Status != "extracted" {
				t.Errorf("item changed: %s, seq %d → %d", after.Status, before.ChangeSeq, after.ChangeSeq)
			}
			e.wantLog(t, map[string]string{"user_id": e.userID, "item_id": id, "outcome": "budget_reached"})
		})
	}

	t.Run("Another user's spend does not count for an immediate analysis", func(t *testing.T) {
		e := newImmediateEnv(t)
		other := e.user(t, "other")
		endedBatch(t, e.passEnv, other, 0, passStart.Add(-time.Hour), 3)
		storetest.InsertAnalysisCall(t, e.path, other, storetest.AnalysisCall{
			ID: "01JB8Z6Q4M1X2Y3Z4A5B6C7F99", ItemID: "01JB8Z6Q4M1X2Y3Z4A5B6C7F98", CostUSD: 2, CreatedAt: passStart.Add(-time.Hour),
		})
		id := e.items(t, e.userID, 1)[0]
		e.answer(e.validTip(t, analysis.Usage{}))
		if _, err := e.analyze(id); err != nil || e.ai.Messages() != 1 {
			t.Errorf("Analyze = %v, %d calls; want the call", err, e.ai.Messages())
		}
	})

	t.Run("The calls of the editions count for an immediate analysis", func(t *testing.T) {
		e := newImmediateEnv(t)
		endedBatch(t, e.passEnv, e.userID, 0, passStart.Add(-48*time.Hour), 4.5)
		storetest.AddEditionCall(t, e.st, e.userID, passStart.Add(-time.Hour), 0.5)
		id := e.items(t, e.userID, 1)[0]
		e.answer(e.validTip(t, analysis.Usage{}))
		if _, err := e.analyze(id); !errors.Is(err, analysis.ErrBudgetReached) || e.ai.Messages() != 0 {
			t.Errorf("Analyze = %v, %d calls; want ErrBudgetReached and no call", err, e.ai.Messages())
		}
	})

	t.Run("A batch in progress does not block an immediate analysis", func(t *testing.T) {
		e := newImmediateEnv(t)
		endedBatch(t, e.passEnv, e.userID, 0, passStart.Add(-48*time.Hour), 1)
		storetest.InsertBatch(t, e.path, e.userID, storetest.Batch{
			ID: "01JB8Z6Q4M1X2Y3Z4A5B6C7E50", Status: store.BatchInProgress, AnthropicBatchID: ptr("msgbatch_running"),
			ItemCount: 1, CreatedAt: passStart.Add(-time.Hour),
		})
		id := e.items(t, e.userID, 1)[0]
		e.answer(e.validTip(t, analysis.Usage{}))
		if _, err := e.analyze(id); err != nil || e.ai.Messages() != 1 {
			t.Errorf("Analyze = %v, %d calls; want the call", err, e.ai.Messages())
		}
	})
}

func TestImmediateOneAtATime(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("The nightly pass holds the analysis", func(t *testing.T) {
		e := newImmediateEnv(t)
		e.items(t, e.userID, 1)
		var (
			id     string
			during error
		)
		e.ai.OnCreate(func(context.Context) {
			id = e.items(t, e.userID, 1)[0] // captured during the send, out of the batch
			_, during = e.analyze(id)
		})
		if err := e.pass.Run(ctx); err != nil {
			t.Fatalf("Run: %v", err)
		}
		if !errors.Is(during, analysis.ErrBusy) || e.ai.Messages() != 0 {
			t.Errorf("Analyze during the send = %v, %d calls; want ErrBusy and no call", during, e.ai.Messages())
		}
		e.wantStatus(t, e.userID, id, "extracted")
	})

	t.Run("Two immediate analyses at once", func(t *testing.T) {
		e := newImmediateEnv(t)
		ids := e.items(t, e.userID, 2)
		e.answer(e.validTip(t, analysis.Usage{}))
		release, wait := e.held(t, ids[0])
		if _, err := e.analyze(ids[1]); !errors.Is(err, analysis.ErrBusy) {
			t.Errorf("second Analyze = %v, want ErrBusy", err)
		}
		release()
		if _, err := wait(); err != nil {
			t.Errorf("first Analyze = %v", err)
		}
		if e.ai.Messages() != 1 {
			t.Errorf("%d calls, want exactly 1", e.ai.Messages())
		}
	})

	t.Run("The nightly pass waits for an immediate analysis", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		other := e.items(t, e.userID, 1)[0]
		e.answer(e.validTip(t, analysis.Usage{}))
		release, wait := e.held(t, id)
		ran := make(chan error, 1)
		go func() { ran <- e.pass.Run(ctx) }()
		select {
		case err := <-ran:
			t.Fatalf("the nightly pass ran (%v) during the call", err)
		default:
		}
		release()
		if it, err := wait(); err != nil || it.Status != "analyzed" {
			t.Fatalf("Analyze = %s, %v; want analyzed", it.Status, err)
		}
		if err := <-ran; err != nil {
			t.Fatalf("Run: %v", err)
		}
		if got := e.sentIDs(); !slices.Equal(got, []string{other}) {
			t.Errorf("the nightly batch carries %v, want only %s", got, other)
		}
	})
}

func TestImmediatePrivacy(t *testing.T) {
	t.Parallel()
	t.Run("An item made private while its request is built is not sent", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		cfg := e.cfg
		analysis.WithBeforeSend(&cfg, func(ctx context.Context, userID, itemID string) {
			if _, err := e.st.SetPrivate(ctx, userID, itemID, true); err != nil {
				t.Errorf("SetPrivate: %v", err)
			}
		})
		e.pass = e.newPass(t, cfg)
		e.answer(e.validTip(t, analysis.Usage{Input: 100}))
		if _, err := e.analyze(id); !errors.Is(err, analysis.ErrPrivate) {
			t.Errorf("Analyze = %v, want ErrPrivate", err)
		}
		if e.ai.Messages() != 0 || len(e.calls(t)) != 0 {
			t.Errorf("%d calls, %d costs; want none", e.ai.Messages(), len(e.calls(t)))
		}
		if it := e.item(t, e.userID, id); it.Status != "extracted" || !it.IsPrivate {
			t.Errorf("item %s, private %v; want extracted and private", it.Status, it.IsPrivate)
		}
	})

	t.Run("An item deleted while its request is built is not sent", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		cfg := e.cfg
		analysis.WithBeforeSend(&cfg, func(_ context.Context, userID, itemID string) {
			storetest.DeleteItem(t, e.path, userID, itemID)
		})
		e.pass = e.newPass(t, cfg)
		if _, err := e.analyze(id); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("Analyze = %v, want ErrNotFound", err)
		}
		if e.ai.Messages() != 0 {
			t.Errorf("%d calls, want none", e.ai.Messages())
		}
	})

	t.Run("Private items at every status are never sent", func(t *testing.T) {
		e := newImmediateEnv(t)
		markers := map[string]string{}
		for _, status := range []string{"queued", "extracted", "submitted", "analyzed", "failed"} {
			marker := "MARKER-PRIVATE-" + status
			var id string
			switch status {
			case "queued":
				it, _, err := e.st.CaptureItem(context.Background(), e.userID, store.NewItem{
					Kind: "note", Source: "share", Status: "queued", Title: marker, UserNote: ptr(marker),
				}, nil)
				if err != nil {
					t.Fatal(err)
				}
				id = it.ID
			default:
				id = e.link(t, e.userID, "https://example.com/"+marker, ptr(marker), full)
				switch status {
				case "submitted":
					e.sent(t, e.userID, e.newBatch(), id)
				case "analyzed":
					b := e.sent(t, e.userID, e.newBatch(), id)
					e.apply(t, b, valid(t, id, tipInput(e.categoryID(t, e.userID, "Dev"))))
				case "failed":
					storetest.SetAnalysisState(t, e.path, e.userID, id, "failed", nil, 3)
				}
			}
			if _, err := e.st.SetPrivate(context.Background(), e.userID, id, true); err != nil {
				t.Fatal(err)
			}
			markers[id] = marker
		}
		e.answer(e.validTip(t, analysis.Usage{}))
		for id, marker := range markers {
			if _, err := e.analyze(id); !errors.Is(err, analysis.ErrPrivate) {
				t.Errorf("%s: Analyze = %v, want ErrPrivate", marker, err)
			}
		}
		if e.ai.Messages() != 0 {
			t.Errorf("%d direct calls, want none", e.ai.Messages())
		}
		for _, body := range e.ai.MessageBodies() {
			for id, marker := range markers {
				if bytes.Contains(body, []byte(id)) || bytes.Contains(body, []byte(marker)) {
					t.Errorf("a call carries %s", marker)
				}
			}
		}
	})
}

func TestImmediateOutcomes(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("An invalid response counts an attempt", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		e.answerOnce(textOnly(analysis.Usage{Input: 100}))
		it := e.mustAnalyze(t, id)
		if it.Status != "extracted" || it.Attempts != 1 || it.LastError == nil || *it.LastError != store.LastErrorInvalidResponse ||
			it.FicheJSON != nil {
			t.Errorf("item %s, attempts %d, last_error %v; want extracted, 1, invalid_response, no fiche", it.Status, it.Attempts, it.LastError)
		}
	})

	t.Run("A rejected response creates no proposal", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		broken := tipInput(0).with("category", kubernetes(e.categoryID(t, e.userID, "Infra & DevOps"))).
			with("tags", []any{"alpha", "beta"}).with("fiche", json.RawMessage(`{"template":"tip"}`))
		e.answerOnce(valid(t, "", broken))
		if it := e.mustAnalyze(t, id); it.Attempts != 1 || it.Status != "extracted" {
			t.Errorf("item %s with %d attempts, want one attempt", it.Status, it.Attempts)
		}
		if len(e.categoryNamed(t, e.userID, "Kubernetes")) != 0 {
			t.Error("a category Kubernetes was created")
		}
		if _, ok := storetest.TagIDs(t, e.path, e.userID)["alpha"]; ok {
			t.Error("a tag alpha was created")
		}
	})

	t.Run("An invalid reanalysis keeps the fiche and goes back to the queue", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.analysed(t)
		e.answerOnce(textOnly(analysis.Usage{}))
		it := e.mustAnalyze(t, id)
		if it.Status != "extracted" || it.Attempts != 1 || *it.LastError != store.LastErrorInvalidResponse || string(it.FicheJSON) != string(tipFiche) {
			t.Errorf("item %s, attempts %d, fiche %s; want extracted, 1, the old fiche", it.Status, it.Attempts, it.FicheJSON)
		}
		if err := e.pass.Run(ctx); err != nil {
			t.Fatal(err)
		}
		if got := e.sentIDs(); !slices.Contains(got, id) {
			t.Errorf("the next nightly batch carries %v, want %s", got, id)
		}
	})

	t.Run("The third invalid response fails the item", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		storetest.SetAnalysisState(t, e.path, e.userID, id, "extracted", nil, 2)
		e.answerOnce(textOnly(analysis.Usage{}))
		if it := e.mustAnalyze(t, id); it.Status != "failed" || it.Attempts != 3 || *it.LastError != store.LastErrorInvalidResponse {
			t.Errorf("item %s, attempts %d; want failed, 3", it.Status, it.Attempts)
		}
	})

	t.Run("A failed item counts its attempts from zero", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.failedLink(t, 3)
		e.answerOnce(textOnly(analysis.Usage{}))
		if it := e.mustAnalyze(t, id); it.Status != "extracted" || it.Attempts != 1 || *it.LastError != store.LastErrorInvalidResponse {
			t.Errorf("item %s, attempts %d; want extracted, 1", it.Status, it.Attempts)
		}
	})

	t.Run("A request the service refuses as invalid counts an attempt", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		e.ai.ScriptMessages(analysistest.Rejected(400, "invalid_request_error"))
		it := e.mustAnalyze(t, id)
		if it.Status != "extracted" || it.Attempts != 1 || *it.LastError != store.LastErrorRequestErrored {
			t.Errorf("item %s, attempts %d, last_error %v; want extracted, 1, request_errored", it.Status, it.Attempts, it.LastError)
		}
		if len(e.calls(t)) != 0 {
			t.Errorf("%d costs recorded, want none", len(e.calls(t)))
		}
	})

	t.Run("A first cut response is retried with a doubled cap", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		storetest.SetAnalysisState(t, e.path, e.userID, id, "extracted", nil, 1)
		e.answer(cutAnswer(analysis.Usage{}))
		if it := e.mustAnalyze(t, id); it.Status != "extracted" || it.Attempts != 1 || it.FicheJSON != nil {
			t.Errorf("item %s, attempts %d; want extracted, 1, no fiche", it.Status, it.Attempts)
		}
		if err := e.pass.Run(ctx); err != nil {
			t.Fatal(err)
		}
		bodies := e.ai.Bodies()
		if len(bodies) != 1 {
			t.Fatalf("%d batches, want 1", len(bodies))
		}
		var b body
		if err := json.Unmarshal(bodies[0].Raw, &b); err != nil {
			t.Fatal(err)
		}
		if got := b.of(t, id).Params.parsed.MaxTokens; got != 18000 {
			t.Errorf("nightly cap %d, want 18000", got)
		}
	})

	t.Run("A cut reanalysis keeps the fiche", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.analysed(t)
		e.answer(cutAnswer(analysis.Usage{}), e.validTip(t, analysis.Usage{}))
		if it := e.mustAnalyze(t, id); it.Status != "extracted" || string(it.FicheJSON) != string(tipFiche) {
			t.Errorf("item %s, fiche %s; want extracted with the old fiche", it.Status, it.FicheJSON)
		}
		e.mustAnalyze(t, id)
		if got := directRequest(t, e.ai.MessageBodies()[1]).Params.parsed.MaxTokens; got != 18000 {
			t.Errorf("next request cap %d, want 18000", got)
		}
	})

	t.Run("A second cut response fails the item", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		storetest.SetAnalysisState(t, e.path, e.userID, id, "extracted", nil, 1)
		storetest.SetIncompleteRetried(t, e.path, e.userID, id)
		e.answer(cutAnswer(analysis.Usage{}))
		it := e.mustAnalyze(t, id)
		if it.Status != "failed" || *it.LastError != store.LastErrorTooLong || it.Attempts != 1 {
			t.Errorf("item %s, last_error %v, attempts %d; want failed, too_long, 1", it.Status, it.LastError, it.Attempts)
		}
		if sources, err := e.st.ItemSource(ctx, e.userID, id); err != nil || sources.Content == nil {
			t.Errorf("content %v, %v; want it kept", sources.Content, err)
		}
	})

	t.Run("A stop during the call writes nothing", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		before := e.item(t, e.userID, id)
		e.answer(e.validTip(t, analysis.Usage{Input: 100}))
		_, wait := e.held(t, id)
		e.pass.Close() // without releasing the call: the stop does not wait for the answer
		if _, err := wait(); !errors.Is(err, analysis.ErrUnavailable) {
			t.Errorf("Analyze = %v, want ErrUnavailable", err)
		}
		if after := e.item(t, e.userID, id); after.ChangeSeq != before.ChangeSeq || after.Status != "extracted" {
			t.Errorf("item %s, seq %d → %d; want unchanged", after.Status, before.ChangeSeq, after.ChangeSeq)
		}
		if len(e.calls(t)) != 0 {
			t.Errorf("%d costs recorded, want none", len(e.calls(t)))
		}
		if _, err := e.analyze(id); !errors.Is(err, analysis.ErrUnavailable) {
			t.Errorf("Analyze after Close = %v, want ErrUnavailable", err)
		}
	})
}

func TestImmediateChangesDuringTheCall(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("An item made private during the call keeps its result", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		e.answer(e.validTip(t, analysis.Usage{}))
		release, wait := e.held(t, id)
		if _, err := e.st.SetPrivate(ctx, e.userID, id, true); err != nil {
			t.Fatal(err)
		}
		release()
		it, err := wait()
		if err != nil || it.Status != "analyzed" || it.FicheJSON == nil || !it.IsPrivate {
			t.Errorf("Analyze = %s, private %v, %v; want analyzed, private", it.Status, it.IsPrivate, err)
		}
	})

	t.Run("A correction made during the call is kept", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		e.answer(e.validTip(t, analysis.Usage{}))
		release, wait := e.held(t, id)
		storetest.SetUserEdited(t, e.path, e.userID, id, "category") // filed in À trier by hand
		release()
		if it, err := wait(); err != nil || it.Status != "analyzed" || it.CategoryID != nil {
			t.Errorf("Analyze = %s in category %v, %v; want analyzed, still in À trier", it.Status, it.CategoryID, err)
		}
	})

	t.Run("An item queued for the night during the call is analysed by the call", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.analysed(t)
		e.answer(e.validTip(t, analysis.Usage{}))
		release, wait := e.held(t, id)
		if _, err := e.st.RetryItem(ctx, e.userID, id); err != nil {
			t.Fatal(err)
		}
		release()
		if it, err := wait(); err != nil || it.Status != "analyzed" || string(it.FicheJSON) != string(otherTipFiche) {
			t.Errorf("Analyze = %s with %s, %v; want analyzed with the new fiche", it.Status, it.FicheJSON, err)
		}
		if err := e.pass.Run(ctx); err != nil {
			t.Fatal(err)
		}
		if slices.Contains(e.sentIDs(), id) {
			t.Error("the nightly batch carries the item")
		}
	})

	t.Run("A deleted item's call is dropped and paid", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		r := valid(t, "", tipInput(0).with("category", kubernetes(e.categoryID(t, e.userID, "Infra & DevOps"))).
			with("tags", []any{"alpha", "beta"}))
		r.Usage = analysis.Usage{Input: 1000, Output: 200}
		e.answer(r)
		release, wait := e.held(t, id)
		storetest.DeleteItem(t, e.path, e.userID, id)
		release()
		if _, err := wait(); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("Analyze = %v, want ErrNotFound", err)
		}
		if len(e.categoryNamed(t, e.userID, "Kubernetes")) != 0 {
			t.Error("a category Kubernetes was created")
		}
		if _, ok := storetest.TagIDs(t, e.path, e.userID)["alpha"]; ok {
			t.Error("a tag alpha was created")
		}
		if calls := e.calls(t); len(calls) != 1 || calls[0].Input != 1000 || calls[0].ItemID != id {
			t.Errorf("costs %+v, want the call's", calls)
		}
	})

	t.Run("An immediate reanalysis keeps the user's fields", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.analysedLink(t, "https://example.com/noted", ptr("Une note de capture"))
		storetest.AttachTag(t, e.path, e.userID, id, storetest.AddTag(t, e.path, e.userID, "perso"))
		storetest.SetUserEdited(t, e.path, e.userID, id, "category", "tags")
		storetest.SetAnnotations(t, e.path, e.userID, id, new("Une annotation"))
		storetest.SetPinned(t, e.path, e.userID, id, true)
		storetest.SetReading(t, e.path, e.userID, id, "in_progress", 0.6)
		before := e.item(t, e.userID, id)
		r := valid(t, "", tipInput(e.categoryID(t, e.userID, "Plantes")).with("fiche", otherTipFiche).with("tags", []any{"alpha", "beta"}))
		e.answer(r)

		it := e.mustAnalyze(t, id)
		if it.Status != "analyzed" || string(it.FicheJSON) != string(otherTipFiche) || it.CategoryID == nil || before.CategoryID == nil || *it.CategoryID != *before.CategoryID ||
			!slices.Equal(it.TagIDs, before.TagIDs) || *it.Annotations != "Une annotation" || *it.UserNote != "Une note de capture" ||
			!it.IsPinned || it.ReadStatus != "in_progress" || it.ReadProgress != 0 {
			t.Errorf("item %+v; want the new fiche, the user's fields kept, position 0", it)
		}
	})

	t.Run("A cut immediate reanalysis of an item made private goes back to its fiche", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.analysed(t)
		e.answer(cutAnswer(analysis.Usage{}))
		release, wait := e.held(t, id)
		if _, err := e.st.SetPrivate(ctx, e.userID, id, true); err != nil {
			t.Fatal(err)
		}
		release()
		if it, err := wait(); err != nil || it.Status != "analyzed" || !it.IsPrivate || string(it.FicheJSON) != string(tipFiche) {
			t.Errorf("Analyze = %s, private %v, fiche %s, %v; want analyzed, private, the old fiche", it.Status, it.IsPrivate, it.FicheJSON, err)
		}
		if err := e.pass.Run(ctx); err != nil {
			t.Fatal(err)
		}
		if slices.Contains(e.sentIDs(), id) {
			t.Error("the nightly batch carries the item")
		}
	})
}

func TestImmediateCost(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		name   string
		answer func(e *immediateEnv, t *testing.T, u analysis.Usage) analysis.Result
		usage  analysis.Usage
	}{
		{"The cost follows the standard price", func(e *immediateEnv, t *testing.T, u analysis.Usage) analysis.Result {
			return e.validTip(t, u)
		}, analysis.Usage{Input: 10000, Output: 2000, CacheWrite5m: 4000, CacheRead: 36000}},
		{"A rejected response is paid", func(_ *immediateEnv, _ *testing.T, u analysis.Usage) analysis.Result {
			return textOnly(u)
		}, analysis.Usage{Input: 1000, Output: 200}},
		{"A cut response is paid", func(_ *immediateEnv, _ *testing.T, u analysis.Usage) analysis.Result {
			return cutAnswer(u)
		}, analysis.Usage{Input: 1000, Output: 6000}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			e := newImmediateEnv(t)
			id := e.items(t, e.userID, 1)[0]
			e.answerOnce(tc.answer(e, t, tc.usage))
			e.mustAnalyze(t, id)
			want := analysis.CallCost(tc.usage, e.cfg.Prices)
			calls := e.calls(t)
			if len(calls) != 1 || calls[0].Input != tc.usage.Input || calls[0].Output != tc.usage.Output ||
				calls[0].CacheCreation != tc.usage.CacheWrite5m || calls[0].CacheRead != tc.usage.CacheRead || !sameCost(calls[0].CostUSD, want) ||
				calls[0].ItemID != id || calls[0].Model != testModel || !calls[0].CreatedAt.Equal(e.clock.Now()) {
				t.Fatalf("costs %+v, want one row with the usage and %v", calls, want)
			}
			if tc.name == "The cost follows the standard price" && !sameCost(calls[0].CostUSD, 0.0286) {
				t.Errorf("cost %v, want 0.0286", calls[0].CostUSD)
			}
			from := time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)
			if spent, err := e.st.MonthSpend(context.Background(), e.userID, from, from.AddDate(0, 1, 0)); err != nil || !sameCost(spent, want) {
				t.Errorf("MonthSpend = %v, %v; want %v", spent, err, want)
			}
		})
	}
}

func TestRetry(t *testing.T) {
	t.Parallel()
	t.Run("queues a failed item again and logs it, without calling the AI service", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.failedLink(t, 3)
		it, err := e.pass.Retry(context.Background(), e.userID, id)
		if err != nil || it.Status != "extracted" || it.Attempts != 0 {
			t.Errorf("Retry = %s, %d, %v; want extracted, 0", it.Status, it.Attempts, err)
		}
		if e.ai.Calls() != 0 {
			t.Errorf("%d calls, want none", e.ai.Calls())
		}
		e.wantLog(t, map[string]string{"user_id": e.userID, "item_id": id, "outcome": "queued"})
	})

	t.Run("maps the refusals of the store", func(t *testing.T) {
		e := newImmediateEnv(t)
		private := e.failedLink(t, 3)
		if _, err := e.st.SetPrivate(context.Background(), e.userID, private, true); err != nil {
			t.Fatal(err)
		}
		extracted := e.items(t, e.userID, 1)[0]
		for _, tc := range []struct {
			id   string
			want error
		}{{private, analysis.ErrPrivate}, {extracted, analysis.ErrNotRetryable}, {"01JB8Z6Q4M1X2Y3Z4A5B6C7DZZ", store.ErrNotFound}} {
			if _, err := e.pass.Retry(context.Background(), e.userID, tc.id); !errors.Is(err, tc.want) {
				t.Errorf("Retry(%s) = %v, want %v", tc.id, err, tc.want)
			}
		}
	})
}

func TestImmediateRefusals(t *testing.T) {
	t.Parallel()
	t.Run("refuses an unknown, deleted or another user's item, then by status, before the key and the lock", func(t *testing.T) {
		e := newImmediateEnv(t)
		other := e.user(t, "other")
		theirs := e.link(t, other, "https://example.com/theirs", nil, full)
		deleted := e.items(t, e.userID, 1)[0]
		storetest.DeleteItem(t, e.path, e.userID, deleted)
		queued, _, err := e.st.CaptureItem(context.Background(), e.userID, store.NewItem{
			Kind: "note", Source: "share", Status: "queued", Title: "n", UserNote: ptr("n"),
		}, nil)
		if err != nil {
			t.Fatal(err)
		}
		submitted := e.items(t, e.userID, 1)[0]
		e.sent(t, e.userID, e.newBatch(), submitted)
		for _, tc := range []struct {
			id   string
			want error
		}{
			{"01JB8Z6Q4M1X2Y3Z4A5B6C7DZZ", store.ErrNotFound},
			{deleted, store.ErrNotFound},
			{theirs, store.ErrNotFound},
			{queued.ID, analysis.ErrNotReady},
			{submitted, analysis.ErrSubmitted},
		} {
			if _, err := e.analyze(tc.id); !errors.Is(err, tc.want) {
				t.Errorf("Analyze(%s) = %v, want %v", tc.id, err, tc.want)
			}
		}
		if e.ai.Messages() != 0 {
			t.Errorf("%d calls, want none", e.ai.Messages())
		}
	})

	t.Run("Without an API key the analysis is unavailable", func(t *testing.T) {
		e := newImmediateEnv(t)
		cfg := e.cfg
		cfg.Analyzer = nil
		e.pass = e.newPass(t, cfg)
		id := e.items(t, e.userID, 1)[0]
		if _, err := e.analyze(id); !errors.Is(err, analysis.ErrUnavailable) {
			t.Errorf("Analyze = %v, want ErrUnavailable", err)
		}
		e.wantLog(t, map[string]string{"item_id": id, "outcome": "no_api_key"})
	})
}

// privateDuringCopy is the image copier of the pass, which checks the item Privé while it
// copies its image (RG-12 test): the copy itself is the real one.
type privateDuringCopy struct {
	analysis.ImageCopier
	makePrivate func(ctx context.Context)
}

func (c privateDuringCopy) Copy(ctx context.Context, asset, out *os.File) (imagecopy.Result, error) {
	c.makePrivate(ctx)
	return c.ImageCopier.Copy(ctx, asset, out)
}

func (c privateDuringCopy) CopyPreview(ctx context.Context, asset, out *os.File) (imagecopy.Result, error) {
	c.makePrivate(ctx)
	return c.ImageCopier.CopyPreview(ctx, asset, out)
}

// TestImmediateStops is not parallel: one of its scenarios runs on one processor
// (runtime.GOMAXPROCS), a setting of the whole process.
func TestImmediateStops(t *testing.T) {
	t.Run("a stop right after the lock is taken answers unavailable", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		analysis.SetAfterLock(e.pass, e.pass.Abort)
		if _, err := e.analyze(id); !errors.Is(err, analysis.ErrUnavailable) {
			t.Errorf("Analyze = %v, want ErrUnavailable", err)
		}
		if e.ai.Messages() != 0 {
			t.Errorf("%d calls, want none", e.ai.Messages())
		}
		e.wantLog(t, map[string]string{"item_id": id, "outcome": "stopped"})
	})

	t.Run("a stop while the request is built answers unavailable", func(t *testing.T) {
		// On one processor, the function context.AfterFunc starts when Abort cancels the pass
		// almost never runs before the checks that follow the hook: a check that misses an Abort
		// already returned fails here nearly every time, not only on a loaded machine.
		defer runtime.GOMAXPROCS(runtime.GOMAXPROCS(1))
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		var pass *analysis.Pass
		cfg := e.cfg
		analysis.WithBeforeSend(&cfg, func(context.Context, string, string) { pass.Abort() })
		pass = e.newPass(t, cfg)
		e.pass = pass
		before := e.item(t, e.userID, id)
		if _, err := e.analyze(id); !errors.Is(err, analysis.ErrUnavailable) {
			t.Errorf("Analyze = %v, want ErrUnavailable", err)
		}
		if after := e.item(t, e.userID, id); e.ai.Messages() != 0 || after.ChangeSeq != before.ChangeSeq {
			t.Errorf("%d calls, seq %d → %d; want nothing sent nor written", e.ai.Messages(), before.ChangeSeq, after.ChangeSeq)
		}
		e.wantLog(t, map[string]string{"item_id": id, "outcome": "stopped"})
	})
}

func TestImmediatePrivateImage(t *testing.T) {
	t.Parallel()
	t.Run("An item made private while its request is built is not sent", func(t *testing.T) {
		e := newImmediateEnv(t)
		id, _ := e.image(t, e.userID, imagetest.QuadrantJPEG(640, 480), "image/jpeg", ptr("MARKER-IMAGE-NOTE"))
		cfg := e.cfg
		cfg.Copier = privateDuringCopy{ImageCopier: cfg.Copier, makePrivate: func(ctx context.Context) {
			if _, err := e.st.SetPrivate(ctx, e.userID, id, true); err != nil {
				t.Errorf("SetPrivate: %v", err)
			}
		}}
		e.pass = e.newPass(t, cfg)
		e.answer(e.validTip(t, analysis.Usage{}))
		if _, err := e.analyze(id); !errors.Is(err, analysis.ErrPrivate) {
			t.Errorf("Analyze = %v, want ErrPrivate", err)
		}
		if e.ai.Calls() != 0 || len(e.calls(t)) != 0 {
			t.Errorf("%d calls, %d costs; want none", e.ai.Calls(), len(e.calls(t)))
		}
	})
}

func TestImmediateStoreFailures(t *testing.T) {
	t.Parallel()
	markers := []string{"MARKER-STORE-TITLE", "MARKER-STORE-NOTE", "Une nouvelle astuce", "Le contenu"}
	wantNoContent := func(t *testing.T, e *immediateEnv) {
		t.Helper()
		for _, marker := range markers {
			if bytes.Contains(e.logs.Bytes(), []byte(marker)) {
				t.Errorf("the logs contain %q", marker)
			}
		}
	}
	newItem := func(t *testing.T, e *immediateEnv) string {
		t.Helper()
		return e.capture(t, e.userID, store.NewItem{
			Kind: "link", Source: "share", Status: "queued", Title: "MARKER-STORE-TITLE",
			URL: ptr("https://example.com/store"), UserNote: ptr("MARKER-STORE-NOTE"),
		}, full)
	}
	fiche := json.RawMessage(`{"template":"tip","tip":"Une nouvelle astuce fictive.","steps":["Faire cela."],"materials":[],"warnings":[]}`)

	t.Run("a cost the store cannot record is logged and the answer still applied", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := newItem(t, e)
		storetest.RefuseAnalysisCalls(t, e.path, e.userID)
		r := valid(t, "", tipInput(e.categoryID(t, e.userID, "Dev")).with("fiche", fiche))
		r.Usage = analysis.Usage{Input: 1000, Output: 200}
		e.answer(r)
		if it := e.mustAnalyze(t, id); it.Status != "analyzed" {
			t.Errorf("item %s, want analyzed", it.Status)
		}
		e.wantLog(t, map[string]string{"item_id": id, "outcome": "cost_not_recorded", "level": "ERROR"})
		wantNoContent(t, e)
	})

	t.Run("a valid answer the store cannot write counts one attempt", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := newItem(t, e)
		storetest.RefuseItemWrites(t, e.path, e.userID, id, "analyzed")
		e.answer(valid(t, "", tipInput(e.categoryID(t, e.userID, "Dev")).with("fiche", fiche)))
		it := e.mustAnalyze(t, id)
		if it.Status != "extracted" || it.Attempts != 1 || it.LastError == nil || *it.LastError != store.LastErrorStorageFailed {
			t.Errorf("item %s, attempts %d, last_error %v; want extracted, 1, storage_failed", it.Status, it.Attempts, it.LastError)
		}
		e.wantLog(t, map[string]string{"item_id": id, "msg": "immediate analysis", "outcome": "invalid", "error_type": "store"})
		wantNoContent(t, e)
	})
}

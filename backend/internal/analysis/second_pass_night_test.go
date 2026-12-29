package analysis_test

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file complete the fiches of a batch by second passes, once its results are
// read (RG-39, haiku-5-5 design D8), on a real database. Each content says « Batch size 20: 7900
// jobs per second » and each first fiche lacks 7900.

// nightEnv is a results env whose user has a batch of links whose content is throughputs.
type nightEnv struct {
	*resultsEnv
	batch store.Batch
	ids   []string
	pass  *analysis.Pass
}

func newNightEnv(t *testing.T, n int) *nightEnv {
	t.Helper()
	e := &nightEnv{resultsEnv: newResultsEnv(t)}
	e.ids = e.jobs(t, e.userID, n)
	e.batch = e.sent(t, e.userID, e.newBatch(), e.ids...)
	e.pass = newFollowPass(t, e.cfg)
	return e
}

// jobs captures n links of userID whose content is throughputs.
func (e *resultsEnv) jobs(t *testing.T, userID string, n int) []string {
	t.Helper()
	ids := make([]string, n)
	for i := range n {
		ids[i] = e.link(t, userID, fmt.Sprintf("https://example.com/jobs/%s/%d", userID, i), nil, source(throughputs))
	}
	return ids
}

// line is the result of id with fiche.
func (e *nightEnv) line(t *testing.T, id string, text string) analysis.Result {
	t.Helper()
	r := e.tipAnswer(t, tipOf(text))
	r.CustomID = id
	return r
}

// allLacking ends the batch with, for each item, a fiche that lacks 7900, and answers every direct
// call with the one that holds it.
func (e *nightEnv) allLacking(t *testing.T) {
	t.Helper()
	lines := make([]analysis.Result, len(e.ids))
	for i, id := range e.ids {
		lines[i] = e.line(t, id, throughputsFirst)
	}
	e.ended(e.batch, lines...)
	e.ai.ScriptMessages(analysistest.Answered(e.tipAnswer(t, tipOf(throughputsSecond))))
}

func (e *nightEnv) follow(t *testing.T) {
	t.Helper()
	if err := e.pass.Follow(context.Background()); err != nil {
		t.Fatalf("Follow: %v", err)
	}
}

// wantFiches checks that the items are analysed, those of completed with the second fiche and the
// others with the first one, after calls direct calls.
func (e *nightEnv) wantFiches(t *testing.T, calls int, completed ...bool) {
	t.Helper()
	for i, id := range e.ids {
		want := tipOf(throughputsFirst)
		if completed[i] {
			want = tipOf(throughputsSecond)
		}
		it := e.item(t, e.userID, id)
		if it.Status != "analyzed" || it.Attempts != 0 || it.LastError != nil || string(it.FicheJSON) != string(want) {
			t.Errorf("item %d is %s with %d attempts and the fiche %s, want analyzed with %s", i, it.Status, it.Attempts, it.FicheJSON, want)
		}
	}
	if got := e.ai.Messages(); got != calls {
		t.Errorf("%d direct calls, want %d", got, calls)
	}
}

// wantCounts checks the line of the second passes of a follow-up.
func (e *nightEnv) wantCounts(t *testing.T, completed, kept, notReached int) {
	t.Helper()
	var lines []map[string]any
	for _, line := range e.logLines(t) {
		if line["msg"] == "second passes" {
			lines = append(lines, line)
		}
	}
	if len(lines) != 1 {
		t.Fatalf("%d lines of second passes, want 1 in:\n%s", len(lines), e.logs)
	}
	if l := lines[0]; l["user_id"] != e.userID || l["completed"] != float64(completed) || l["kept"] != float64(kept) ||
		l["not_reached"] != float64(notReached) {
		t.Errorf("line %v, want %d completed, %d kept, %d not reached", l, completed, kept, notReached)
	}
}

// « The second passes of a batch follow the read of its results ».
func TestNightSecondPasses(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("The items of a batch are completed one after the other", func(t *testing.T) {
		e := newNightEnv(t, 3)
		e.ended(e.batch, e.line(t, e.ids[0], throughputsFirst), e.line(t, e.ids[1], throughputsSecond), e.line(t, e.ids[2], throughputsFirst))
		e.ai.ScriptMessages(analysistest.Answered(e.tipAnswer(t, tipOf(throughputsSecond))))
		running := 0
		e.ai.OnMessage(func(_ context.Context, n int) {
			running++
			if running > 1 {
				t.Error("two direct calls at once")
			}
			if n == 0 {
				if c := storetest.BatchClosingOf(t, e.path, e.userID, e.batch.ID); c.Status != store.BatchEnded || c.CostUSD == nil {
					t.Errorf("batch %+v at the first direct call, want ended with its cost", c)
				}
			}
			running--
		})
		e.follow(t)
		e.wantFiches(t, 2, true, true, true)
		e.wantCounts(t, 2, 0, 0)
		if calls := storetest.AnalysisCalls(t, e.path, e.userID); len(calls) != 2 || calls[0].ItemID != e.ids[0] || calls[1].ItemID != e.ids[2] ||
			calls[0].CostUSD != 0.002 {
			t.Errorf("costs %+v, want one per direct call at the standard price", calls)
		}
	})

	t.Run("nothing missing makes no call and no line", func(t *testing.T) {
		e := newNightEnv(t, 1)
		e.ended(e.batch, e.line(t, e.ids[0], throughputsSecond))
		e.follow(t)
		e.wantFiches(t, 0, true)
		if strings.Contains(e.logs.String(), "second pass") {
			t.Errorf("a second pass is logged:\n%s", e.logs)
		}
	})

	t.Run("A cut read still completes the items it wrote", func(t *testing.T) {
		e := newNightEnv(t, 2)
		lines := analysistest.Lines(e.line(t, e.ids[0], throughputsFirst), e.line(t, e.ids[1], throughputsSecond))
		e.ai.ScriptStates(*e.batch.AnthropicBatchID, analysistest.Ended(e.clock.Now()))
		e.ai.ScriptResults(*e.batch.AnthropicBatchID, analysistest.Download{Lines: lines, Cut: true, CutAfter: 1}, analysistest.Download{Lines: lines})
		e.ai.ScriptMessages(analysistest.Answered(e.tipAnswer(t, tipOf(throughputsSecond))))
		e.follow(t)
		if it := e.item(t, e.userID, e.ids[0]); string(it.FicheJSON) != string(tipOf(throughputsSecond)) {
			t.Errorf("fiche %s after the cut read, want the second one", it.FicheJSON)
		}
		e.wantStatus(t, e.userID, e.ids[1], "submitted")
		e.follow(t)
		e.wantFiches(t, 1, true, true)
	})

	t.Run("The nightly send comes before the second passes", func(t *testing.T) {
		e := newNightEnv(t, 1)
		e.allLacking(t)
		waiting := e.items(t, e.userID, 1)
		e.ai.OnMessage(func(context.Context, int) {
			if got := e.sentIDs(); !slices.Equal(got, waiting) {
				t.Errorf("batches sent before the direct call: %v, want %v", got, waiting)
			}
		})
		if err := e.pass.Run(ctx); err != nil {
			t.Fatal(err)
		}
		e.wantFiches(t, 1, true)
		e.wantCounts(t, 1, 0, 0)
	})

	t.Run("a night that sends nothing makes its second passes too", func(t *testing.T) {
		e := newNightEnv(t, 1)
		e.allLacking(t)
		if err := e.pass.Run(ctx); err != nil {
			t.Fatal(err)
		}
		e.wantFiches(t, 1, true)
	})

	t.Run("The second passes of the night are bounded in time", func(t *testing.T) {
		e := newNightEnv(t, 3)
		e.allLacking(t)
		e.ai.OnMessage(func(context.Context, int) { e.clock.Advance(16 * time.Minute) })
		e.follow(t)
		e.wantFiches(t, 2, true, true, false)
		e.wantCounts(t, 2, 0, 1)
	})

	t.Run("An unavailable service ends the second passes of the night", func(t *testing.T) {
		e := newNightEnv(t, 2)
		e.allLacking(t)
		e.replaceService(t, analysistest.ServerFailure(529, "overloaded_error"))
		e.follow(t)
		e.wantFiches(t, 1, false, false)
		e.wantCounts(t, 0, 1, 1)
	})

	t.Run("a refusal about billing ends the second passes of the night", func(t *testing.T) {
		e := newNightEnv(t, 2)
		e.allLacking(t)
		e.replaceService(t, analysistest.Answer{Rejected: &analysis.RejectedError{Status: 400, Type: "invalid_request_error", Billing: true}})
		e.follow(t)
		e.wantFiches(t, 1, false, false)
	})

	t.Run("A request refused for one item does not end the others", func(t *testing.T) {
		e := newNightEnv(t, 2)
		e.allLacking(t)
		e.replaceService(t, analysistest.Rejected(400, "invalid_request_error"), analysistest.Answered(e.tipAnswer(t, tipOf(throughputsSecond))))
		e.follow(t)
		e.wantFiches(t, 2, false, true)
		e.wantCounts(t, 1, 1, 0)
	})

	t.Run("A stop during the second passes leaves the first fiches", func(t *testing.T) {
		for name, stop := range map[string]func(e *nightEnv, cancel context.CancelFunc){
			"the context of the follow-up": func(_ *nightEnv, cancel context.CancelFunc) { cancel() },
			"Abort":                        func(e *nightEnv, _ context.CancelFunc) { e.pass.Abort() },
		} {
			t.Run(name, func(t *testing.T) {
				e := newNightEnv(t, 2)
				e.allLacking(t)
				started, _ := e.ai.HoldMessages()
				ctx, cancel := context.WithCancel(ctx)
				defer cancel()
				go func() { <-started; stop(e, cancel) }()
				if err := e.pass.Follow(ctx); err != nil && !errors.Is(err, context.Canceled) {
					t.Fatal(err)
				}
				e.wantFiches(t, 1, false, false)
				e.wantCounts(t, 0, 1, 1)
				if calls := storetest.AnalysisCalls(t, e.path, e.userID); len(calls) != 0 {
					t.Errorf("costs %+v recorded, want none", calls)
				}
				// A restarted backend follows nothing again.
				e.pass = newFollowPass(t, e.cfg)
				e.follow(t)
				e.wantFiches(t, 1, false, false)
			})
		}
	})

	t.Run("A tag that became private is not sent by a later second pass", func(t *testing.T) {
		e := newNightEnv(t, 2)
		e.allLacking(t)
		carrier := e.items(t, e.userID, 1)[0]
		storetest.AddTagsCarriedBy(t, e.path, e.userID, []string{"secret-tag"}, carrier)
		e.ai.OnMessage(func(ctx context.Context, n int) {
			if n == 0 {
				if _, err := e.st.SetPrivate(ctx, e.userID, carrier, true); err != nil {
					t.Errorf("SetPrivate: %v", err)
				}
			}
		})
		e.follow(t)
		e.wantFiches(t, 2, true, true)
		bodies := e.ai.MessageBodies()
		if !strings.Contains(string(bodies[0]), "secret-tag") {
			t.Error("the first call lacks the tag, still public: the test proves nothing")
		}
		if strings.Contains(string(bodies[1]), "secret-tag") {
			t.Error("the second call carries the tag of a private item")
		}
	})
}

// replaceService gives the env a service that keeps the script of the batch and answers the direct
// calls with answers.
func (e *nightEnv) replaceService(t *testing.T, answers ...analysistest.Answer) {
	t.Helper()
	lines := make([]analysis.Result, len(e.ids))
	for i, id := range e.ids {
		lines[i] = e.line(t, id, throughputsFirst)
	}
	e.ai = analysistest.New(e.clock.Now)
	e.ended(e.batch, lines...)
	e.ai.ScriptMessages(answers...)
	e.cfg.Analyzer = e.ai
	e.pass = newFollowPass(t, e.cfg)
}

// The nightly scenarios of the requirements about privacy, the budget, the versions and the review.
func TestNightSecondPassRules(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("A batch item made private is not sent by a second pass", func(t *testing.T) {
		e := newNightEnv(t, 1)
		e.allLacking(t)
		if _, err := e.st.SetPrivate(ctx, e.userID, e.ids[0], true); err != nil {
			t.Fatal(err)
		}
		e.follow(t)
		e.wantFiches(t, 0, false)
		if !e.item(t, e.userID, e.ids[0]).IsPrivate {
			t.Error("the item is not private")
		}
	})

	t.Run("an item made private just before its second call is not sent", func(t *testing.T) {
		e := newNightEnv(t, 2)
		e.allLacking(t)
		cfg := e.cfg
		analysis.WithBeforeSecond(&cfg, func(ctx context.Context, userID, itemID string) {
			if itemID == e.ids[0] {
				if _, err := e.st.SetPrivate(ctx, userID, itemID, true); err != nil {
					t.Errorf("SetPrivate: %v", err)
				}
			}
		})
		e.pass = newFollowPass(t, cfg)
		e.follow(t)
		e.wantFiches(t, 1, false, true)
	})

	t.Run("The budget is reached between two second passes of the night", func(t *testing.T) {
		e := newNightEnv(t, 2)
		e.allLacking(t)
		// The batch costs 0.002 $ (two lines at half price), the first second pass 0.002 $.
		endedBatch(t, e.passEnv, e.userID, 0, passStart.Add(-48*time.Hour), 4.997)
		e.follow(t)
		e.wantFiches(t, 1, true, false)
	})

	t.Run("The second passes not reached are counted", func(t *testing.T) {
		e := newNightEnv(t, 3)
		e.allLacking(t)
		endedBatch(t, e.passEnv, e.userID, 0, passStart.Add(-48*time.Hour), 4.996)
		e.follow(t)
		e.wantFiches(t, 1, true, false, false)
		e.wantCounts(t, 1, 0, 2)
	})

	t.Run("A cost that cannot be recorded ends the second passes of the night", func(t *testing.T) {
		e := newNightEnv(t, 2)
		e.allLacking(t)
		storetest.RefuseAnalysisCalls(t, e.path, e.userID)
		e.follow(t)
		e.wantFiches(t, 1, true, false)
		e.wantLog(t, map[string]string{"msg": "second pass", "error_type": "cost_not_recorded", "level": "ERROR"})
	})

	t.Run("A completed fiche records the versions of its second pass", func(t *testing.T) {
		e := &nightEnv{resultsEnv: newResultsEnv(t)}
		e.ids = e.jobs(t, e.userID, 1)
		e.batch = e.sent(t, e.userID, store.NewBatch{Model: "claude-haiku-4-5", PromptVersion: 3, EnvelopeVersion: 3}, e.ids...)
		e.pass = newFollowPass(t, e.cfg)
		e.allLacking(t)
		e.follow(t)
		e.wantFiches(t, 1, true)
		if it := e.item(t, e.userID, e.ids[0]); *it.Model != "claude-haiku-5-5" || *it.PromptVersion != 15 {
			t.Errorf("model %s, prompt version %d; want claude-haiku-5-5 and 15", *it.Model, *it.PromptVersion)
		}
	})

	t.Run("A completed fiche is not reviewed twice", func(t *testing.T) {
		e := newNightEnv(t, 1)
		e.allLacking(t)
		e.ai.OnMessage(func(ctx context.Context, _ int) {
			review, err := e.st.ReadReview(ctx, e.userID)
			if err != nil || len(review.Items) != 1 {
				t.Errorf("review = %+v, %v; want the item", review.Items, err)
			}
			e.clock.Advance(time.Minute)
			if _, _, err := e.st.UpdateLastReview(ctx, e.userID, func(_ *time.Time, now time.Time) time.Time { return now }, nil); err != nil {
				t.Errorf("UpdateLastReview: %v", err)
			}
			e.clock.Advance(time.Minute)
		})
		e.follow(t)
		e.wantFiches(t, 1, true)
		if review, err := e.st.ReadReview(ctx, e.userID); err != nil || len(review.Items) != 0 {
			t.Errorf("next review = %+v, %v; want nothing", review.Items, err)
		}
	})

	t.Run("The second passes of the night hold the analysis", func(t *testing.T) {
		e := newNightEnv(t, 1)
		e.allLacking(t)
		other := e.items(t, e.userID, 1)[0]
		e.ai.OnMessage(func(ctx context.Context, _ int) {
			if _, err := e.pass.Analyze(ctx, e.userID, other); !errors.Is(err, analysis.ErrBusy) {
				t.Errorf("Analyze = %v, want ErrBusy", err)
			}
		})
		e.follow(t)
		e.wantFiches(t, 1, true)
		e.wantStatus(t, e.userID, other, "extracted")
	})

	t.Run("A second pass reads and writes only its user's items", func(t *testing.T) {
		e := newNightEnv(t, 1)
		e.allLacking(t)
		second := e.user(t, "second")
		theirs := e.link(t, second, "https://example.com/theirs", nil, source("Contenu de l'autre : 4321 clés."))
		storetest.AddTagsCarriedBy(t, e.path, second, []string{"their-tag"}, e.items(t, second, 1)[0])
		storetest.AddTagsCarriedBy(t, e.path, e.userID, []string{"owner-tag"}, e.items(t, e.userID, 1)[0])
		storetest.AddCategory(t, e.path, second, storetest.NewCategory{Name: "Their category", Status: "active"})
		b := e.sent(t, second, e.newBatch(), theirs)
		dev := e.categoryID(t, second, "Dev")
		lacking := valid(t, theirs, tipInput(dev).with("fiche", tipOf("Contenu de l'autre, sans chiffre.")))
		e.ended(b, lacking)
		e.ai.ScriptMessages(analysistest.Answered(valid(t, "", tipInput(dev).with("fiche", tipOf("Contenu de l'autre, avec 4321 clés.")))))
		e.follow(t)

		e.wantFiches(t, 2, true)
		if it := e.item(t, second, theirs); string(it.FicheJSON) != string(tipOf("Contenu de l'autre, avec 4321 clés.")) {
			t.Errorf("their fiche %s, want the second one", it.FicheJSON)
		}
		owners, others := string(e.ai.MessageBodies()[0]), string(e.ai.MessageBodies()[1])
		if strings.Contains(owners, "4321") {
			owners, others = others, owners
		}
		for _, theirOwn := range []string{"4321", "their-tag", "Their category", "example.com/theirs"} {
			if strings.Contains(owners, theirOwn) || !strings.Contains(others, theirOwn) {
				t.Errorf("%q is not only in the call of its user", theirOwn)
			}
		}
		for _, ours := range []string{"7900", "owner-tag"} {
			if !strings.Contains(owners, ours) || strings.Contains(others, ours) {
				t.Errorf("%q is not only in the call of its user", ours)
			}
		}
		for userID, id := range map[string]string{e.userID: e.ids[0], second: theirs} {
			if calls := storetest.AnalysisCalls(t, e.path, userID); len(calls) != 1 || calls[0].ItemID != id {
				t.Errorf("costs of %s: %+v, want that of its item", userID, calls)
			}
		}
	})
}

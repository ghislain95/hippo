package promptev_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/promptev"
)

// The tests of the second pass (RG-39) and of the repeated runs of the eval set (haiku-5-5 design
// D9). The content of these cases holds a figure, 60, that tipAnswer lacks.

const lostPassage = "Chauffer à 60 degrés."

// lackingCases are link cases whose content says lostPassage.
func lackingCases(t *testing.T, names ...string) []promptev.Case {
	t.Helper()
	folder := t.TempDir()
	content := linkInput["content"].(string) + " " + lostPassage
	for _, name := range names {
		writeCase(t, folder, name, linkInput.with("content", content), linkExpected.with("must_contain", []string{"60"}), nil)
	}
	return load(t, folder)
}

// completedAnswer is tipAnswer with the lost figure: 2 000 tokens in, 300 out.
func completedAnswer(t *testing.T) analysis.Result {
	t.Helper()
	fiche := object{
		"template": "tip", "tip": "Le vinaigre blanc chaud, à 60 degrés, dissout le calcaire.",
		"steps": []string{"Laisser agir **15 minutes**."}, "materials": []string{"Vinaigre blanc"}, "warnings": []string{},
	}
	r := answered(t, tipAnswer().with("fiche", fiche))
	r.Usage = analysis.Usage{Input: 2000, Output: 300}
	return r
}

func TestSecondPassOfACase(t *testing.T) {
	t.Parallel()
	t.Run("both calls are metered and the completed fiche is judged", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())), analysistest.Answered(completedAnswer(t)))
		run := play(t, service, lackingCases(t, "01-link"), nil)
		r := run.Results[0]
		if service.Messages() != 2 || r.Outcome != promptev.OutcomeValid || len(r.Failures) != 0 {
			t.Fatalf("%d calls, result %+v", service.Messages(), r)
		}
		if s := r.Second; s.Outcome != "completed" || s.Before.Facts != 1 || !slices.Equal(s.Before.Passages, []string{lostPassage}) || s.After.Facts != 0 {
			t.Errorf("second pass = %+v", s)
		}
		// 0.0015 $, then 2 000 tokens at 1 $ and 300 at 5 $ per million.
		if !near(r.CostUSD, 0.005) || !near(run.SpentUSD, 0.005) || r.Usage.Input != 3000 || r.Usage.Output != 400 {
			t.Errorf("cost %v, spent %v, usage %+v; want both calls", r.CostUSD, run.SpentUSD, r.Usage)
		}
		if r.Answer.OutputTokens != 300 {
			t.Errorf("output %d tokens, want those of the fiche judged", r.Answer.OutputTokens)
		}
	})

	t.Run("a dropped second answer leaves the first fiche to judge, with the reason", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer()))) // the same again
		r := play(t, service, lackingCases(t, "01-link"), nil).Results[0]
		if r.Outcome != promptev.OutcomeValid || len(r.Failures) != 1 || !r.Failures[0].Blocking || r.Answer.OutputTokens != 100 {
			t.Errorf("result = %+v, want the first fiche and its blocking failure", r)
		}
		if s := r.Second; s.Outcome != "nothing_added" || s.After.Facts != 1 {
			t.Errorf("second pass = %+v", s)
		}
	})

	t.Run("a first fiche written as a text is read as the analysis reads it", func(t *testing.T) {
		t.Parallel()
		fiche, err := json.Marshal(tipAnswer()["fiche"])
		if err != nil {
			t.Fatal(err)
		}
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer().with("fiche", string(fiche)+`, "best_time": ""}`))), analysistest.Answered(completedAnswer(t)))
		r := play(t, service, lackingCases(t, "01-link"), nil).Results[0]
		if r.Outcome != promptev.OutcomeValid || len(r.Failures) != 0 || r.RejectedAnswers != 0 || r.Second.Before.Facts != 1 || r.Second.After.Facts != 0 {
			t.Errorf("result = %+v, want the fiche read, then completed", r)
		}
	})

	t.Run("a fiche that lacks nothing gets no second call", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())))
		r := play(t, service, linkCases(t, "01-link"), nil).Results[0]
		if service.Messages() != 1 || r.Second.Outcome != "" || r.Second.Before.Facts != 0 {
			t.Errorf("%d calls, second pass %+v", service.Messages(), r.Second)
		}
	})

	t.Run("a case whose second pass does not fit under the cap is not judged and stops the run", func(t *testing.T) {
		t.Parallel()
		cases := lackingCases(t, "01-link", "02-link")
		// Without an answer, a run counts the bound of the first call of the case.
		bound := play(t, analysistest.New(nil), cases[:1], nil).Results[0].BoundUSD
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())), analysistest.Answered(completedAnswer(t)))
		cfg := config(t, service)
		cfg.MaxUSD = bound + 0.001
		run, err := promptev.Play(context.Background(), cfg, cases)
		if !errors.Is(err, promptev.ErrCap) || service.Messages() != 1 {
			t.Fatalf("Play = %v after %d calls", err, service.Messages())
		}
		if len(run.Results) != 1 || len(run.NotPlayed) != 1 || run.NotPlayed[0].Case.Name != "02-link" {
			t.Fatalf("run = %+v", run)
		}
		if r := run.Results[0]; r.Outcome != promptev.OutcomeNotJudged || len(r.Failures) != 0 || !near(r.CostUSD, 0.0015) || len(r.Answer.Fiche) != 0 {
			t.Errorf("result = %+v, want it not judged, its first call paid", r)
		}
		if run.SpentUSD > cfg.MaxUSD {
			t.Errorf("spent %v over the cap %v", run.SpentUSD, cfg.MaxUSD)
		}
		text := report(t, run, cases[0].Folder)
		wantAll(t, text, "01-link (model-a)", "**non jugé**", "| model-a | 0 | 0 | 0 | 1 |", "plafond")
		if strings.Contains(text, "### Fiche 01-link") {
			t.Error("the report shows the first fiche of a case not judged")
		}
	})

	t.Run("the cost of the first call counts before the second is admitted", func(t *testing.T) {
		t.Parallel()
		cases := lackingCases(t, "01-link")
		first := answered(t, tipAnswer())
		first.Usage = analysis.Usage{Input: 10_000, Output: 2000} // 0.02 $
		// Without an answer to the second call, the bounds of both are known.
		unanswered := analysistest.New(nil)
		unanswered.ScriptMessages(analysistest.Answered(first), analysistest.ServerFailure(529, "overloaded_error"))
		both := play(t, unanswered, cases, nil).Results[0].BoundUSD
		firstBound := play(t, analysistest.New(nil), cases, nil).Results[0].BoundUSD
		secondBound := both - firstBound

		for _, tt := range []struct {
			name  string
			cap   float64
			calls int
		}{
			{"the second bound fits the cap, not what the first call left", secondBound + 0.01, 1},
			{"the second bound fits what the first call left", secondBound + 0.0201, 2},
		} {
			service := analysistest.New(nil)
			service.ScriptMessages(analysistest.Answered(first), analysistest.Answered(completedAnswer(t)))
			cfg := config(t, service)
			cfg.MaxUSD = tt.cap
			if firstBound > tt.cap {
				t.Fatalf("the first bound %v is over the cap %v: the test proves nothing", firstBound, tt.cap)
			}
			run, err := promptev.Play(context.Background(), cfg, cases)
			if service.Messages() != tt.calls || errors.Is(err, promptev.ErrCap) != (tt.calls == 1) {
				t.Errorf("%s: Play = %v after %d calls, want %d calls", tt.name, err, service.Messages(), tt.calls)
			}
			if run.SpentUSD > cfg.MaxUSD {
				t.Errorf("%s: spent %v over the cap %v", tt.name, run.SpentUSD, cfg.MaxUSD)
			}
		}
	})

	t.Run("a second call without answer leaves the case not judged and the run goes on", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())), analysistest.ServerFailure(529, "overloaded_error"),
			analysistest.Answered(answered(t, tipAnswer())), analysistest.Answered(completedAnswer(t)))
		run := play(t, service, lackingCases(t, "01-link", "02-link"), nil)
		first, second := run.Results[0], run.Results[1]
		if first.Outcome != promptev.OutcomeNotJudged || first.Reason != "server_error" || first.CostKnown || first.CostUSD <= 0.0015 {
			t.Errorf("first = %+v, want not judged, the bound of the second call counted", first)
		}
		if second.Outcome != promptev.OutcomeValid || second.Second.Outcome != "completed" {
			t.Errorf("second = %+v", second)
		}
		if n := run.Totals("model-a", "").NotJudged; n != 1 {
			t.Errorf("%d cases not judged, want 1", n)
		}
	})

	t.Run("a key refused at the second call stops the run", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())), analysistest.Rejected(401, "authentication_error"))
		run, err := promptev.Play(context.Background(), config(t, service), lackingCases(t, "01-link", "02-link"))
		if !errors.Is(err, promptev.ErrAccess) || len(run.Results) != 1 || run.Results[0].Outcome != promptev.OutcomeNotJudged || !near(run.SpentUSD, 0.0015) {
			t.Errorf("Play = %+v, %v", run, err)
		}
	})
}

func TestRuns(t *testing.T) {
	t.Parallel()
	t.Run("each case is played once per run, each time on a new database", func(t *testing.T) {
		t.Parallel()
		proposal := tipAnswer().with("category", object{"proposed": object{
			"name": "Calcaire", "parent_id": 16, "description": "Le calcaire.", "reason": "Aucune catégorie.",
		}}).with("tags", []string{"joint-silicone", "douche"})
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, proposal)))
		run := play(t, service, linkCases(t, "01-link", "02-link"), func(c *promptev.Config) { c.Runs = 3 })
		var got []string
		for _, r := range run.Results {
			got = append(got, fmt.Sprintf("%d/%s", r.Run, r.Case.Name))
			if !r.Answer.CategoryProposed {
				t.Errorf("run %d of %s: %+v, want the proposal made anew", r.Run, r.Case.Name, r.Answer)
			}
		}
		if strings.Join(got, " ") != "1/01-link 1/02-link 2/01-link 2/02-link 3/01-link 3/02-link" {
			t.Errorf("results = %v", got)
		}
		for i, body := range service.MessageBodies() {
			if strings.Contains(string(body), "joint-silicone") {
				t.Errorf("call %d sees the proposals of an earlier one", i)
			}
		}
		if !near(run.SpentUSD, 6*0.0015) {
			t.Errorf("spent %v", run.SpentUSD)
		}
	})

	t.Run("a blocking failure in any run blocks, and the report gives each run", func(t *testing.T) {
		t.Parallel()
		cases := lackingCases(t, "01-link")
		service := analysistest.New(nil)
		service.ScriptMessages(
			analysistest.Answered(answered(t, tipAnswer())), analysistest.Answered(completedAnswer(t)),
			analysistest.Answered(answered(t, tipAnswer())), // both calls of the second run
		)
		run := play(t, service, cases, func(c *promptev.Config) { c.Runs = 2 })
		if totals := run.Totals("model-a", ""); totals.Cases != 2 || totals.Blocking != 1 {
			t.Errorf("totals = %+v, want two judged and one blocking failure", totals)
		}
		wantAll(t, report(t, run, cases[0].Folder),
			"Essais par cas : 2.",
			"| 01-link | 1 | model-a | réussi |", "| 1 → 0 | complétée |",
			"| 01-link | 2 | model-a | **bloquant** (1) |", "| 1 → 1 | gardée la première : `nothing_added` |",
			"### 01-link — model-a, essai 1", "### 01-link — model-a, essai 2", "- manquait : `"+lostPassage+"`",
			"- manque encore : `"+lostPassage+"`", "### Fiche 01-link — model-a, essai 2")
	})

	t.Run("a run cut short names the runs left", func(t *testing.T) {
		t.Parallel()
		cases := linkCases(t, "01-link")
		cfg := config(t, analysistest.New(nil))
		cfg.Runs, cfg.MaxUSD = 2, 0.000001
		run, err := promptev.Play(context.Background(), cfg, cases)
		if !errors.Is(err, promptev.ErrCap) || len(run.NotPlayed) != 2 {
			t.Fatalf("Play = %+v, %v", run, err)
		}
		wantAll(t, report(t, run, cases[0].Folder), "01-link (model-a, essai 1), 01-link (model-a, essai 2)")
	})

	t.Run("a dry run estimates both calls of each run", func(t *testing.T) {
		t.Parallel()
		folder := t.TempDir()
		writeCase(t, folder, "01-link", linkInput, linkExpected, nil)
		writeCase(t, folder, "02-reel", linkInput.without("content").with("extraction", "fallback"), linkExpected, nil)
		dry := func(c *promptev.Config) { c.DryRun, c.Analyzer, c.Runs = true, nil, 3 }
		run := play(t, nil, load(t, folder), dry)
		if len(run.Results) != 6 || run.SpentUSD != 0 {
			t.Fatalf("run = %+v", run)
		}
		link, reel := run.Results[0], run.Results[1]
		// The second call: its whole output cap, 12 000 tokens at 5 $ per million, and at least the
		// input of the first one. A link without content has nothing to check.
		if link.BoundUSD < reel.BoundUSD+12000*5/1e6 || link.LikelyUSD < 1.5*reel.LikelyUSD {
			t.Errorf("link %v and %v, link without content %v and %v; want a second call for the first only", link.LikelyUSD, link.BoundUSD,
				reel.LikelyUSD, reel.BoundUSD)
		}
	})

	t.Run("a number of runs below one is refused", func(t *testing.T) {
		t.Parallel()
		cfg := config(t, analysistest.New(nil))
		cfg.Runs = -1
		if _, err := promptev.Play(context.Background(), cfg, linkCases(t, "01-link")); err == nil {
			t.Error("Play accepted -1 runs")
		}
	})
}

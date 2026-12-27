package promptev_test

import (
	"bytes"
	"context"
	"errors"
	"io"
	"math"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/promptev"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// play plays cases on service with cfg changed by change, and fails the test on an error.
func play(t *testing.T, service *analysistest.Analyzer, cases []promptev.Case, change func(*promptev.Config)) promptev.Run {
	t.Helper()
	cfg := config(t, service)
	if change != nil {
		change(&cfg)
	}
	run, err := promptev.Play(context.Background(), cfg, cases)
	if err != nil {
		t.Fatalf("Play: %v", err)
	}
	return run
}

func near(a, b float64) bool { return math.Abs(a-b) < 1e-12 }

func TestPlay(t *testing.T) {
	t.Parallel()
	t.Run("a valid answer is written, read back and checked", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())))
		run := play(t, service, linkCases(t, "01-link"), nil)
		if len(run.Results) != 1 || len(run.NotPlayed) != 0 {
			t.Fatalf("run = %+v", run)
		}
		r := run.Results[0]
		if r.Outcome != promptev.OutcomeValid || len(r.Failures) != 0 || r.Model != "model-a" {
			t.Errorf("result = %+v", r)
		}
		if a := r.Answer; a.TypeKey != "tip" || a.CategoryPath != "Maison & quotidien › Ménage" ||
			strings.Join(a.Tags, " ") != "calcaire menage" || !a.ContentOK || a.Freshness != "timeless" {
			t.Errorf("answer = %+v", a)
		}
		// 1 000 tokens at 1 $ and 100 at 5 $ per million.
		if !near(r.CostUSD, 0.0015) || !near(run.SpentUSD, 0.0015) || !r.CostKnown {
			t.Errorf("cost = %v, spent %v", r.CostUSD, run.SpentUSD)
		}
		// The request is the production one: the text of the case in the <element> block.
		body := string(service.MessageBodies()[0])
		for _, want := range []string{`"model":"model-a"`, "titre_original: Détartrer une douche", "site: Maison Claire", "Laisser agir 15 minutes."} {
			if !strings.Contains(body, want) {
				t.Errorf("the request lacks %q", want)
			}
		}
	})

	t.Run("a failed check is kept with its answer", func(t *testing.T) {
		t.Parallel()
		folder := t.TempDir()
		writeCase(t, folder, "01-link", linkInput, linkExpected.with("must_contain", []string{"15 heures"}), nil)
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())))
		r := play(t, service, load(t, folder), nil).Results[0]
		if r.Outcome != promptev.OutcomeValid || len(r.Failures) != 1 || !r.Failures[0].Blocking {
			t.Errorf("result = %+v", r)
		}
	})

	rejected := []struct {
		name    string
		answer  func(t *testing.T) analysistest.Answer
		outcome promptev.Outcome
		reason  string
		calls   int // a rejected answer is asked again
	}{
		{"an answer out of the schema", func(t *testing.T) analysistest.Answer {
			return analysistest.Answered(answered(t, tipAnswer().without("title")))
		}, promptev.OutcomeInvalid, "schema", 2},
		{"a category the user does not have", func(t *testing.T) analysistest.Answer {
			return analysistest.Answered(answered(t, tipAnswer().with("category", object{"id": 999})))
		}, promptev.OutcomeInvalid, "unknown_category", 2},
		{"a cut answer", func(t *testing.T) analysistest.Answer {
			cut := answered(t, tipAnswer())
			cut.StopReason = "max_tokens"
			return analysistest.Answered(cut)
		}, promptev.OutcomeCut, "", 1},
		{"a refusal of the model", func(*testing.T) analysistest.Answer {
			return analysistest.Answered(analysis.Result{StopReason: "refusal", Usage: analysis.Usage{Input: 1000, Output: 100}})
		}, promptev.OutcomeRefused, "stop_reason", 1},
		{"a request the service refuses", func(*testing.T) analysistest.Answer {
			return analysistest.Rejected(400, "invalid_request_error")
		}, promptev.OutcomeInvalid, "invalid_request_error", 1},
	}
	for _, tt := range rejected {
		t.Run(tt.name+" is a blocking failure with its reason", func(t *testing.T) {
			t.Parallel()
			service := analysistest.New(nil)
			answer := tt.answer(t)
			service.ScriptMessages(answer)
			r := play(t, service, linkCases(t, "01-link"), nil).Results[0]
			if r.Outcome != tt.outcome || r.Reason != tt.reason {
				t.Errorf("outcome = %s, reason %q; want %s, %q", r.Outcome, r.Reason, tt.outcome, tt.reason)
			}
			if len(r.Failures) != 1 || !r.Failures[0].Blocking {
				t.Errorf("failures = %+v, want one blocking", r.Failures)
			}
			if calls := answer.Result.ToolCalls; len(calls) > 0 && !bytes.Equal(r.RawInput, calls[0].Input) {
				t.Errorf("raw input = %s", r.RawInput)
			}
			if got := service.Messages(); got != tt.calls {
				t.Errorf("%d calls, want %d", got, tt.calls)
			}
			if answer.Rejected == nil && !near(r.CostUSD, 0.0015*float64(tt.calls)) {
				t.Errorf("cost = %v: a rejected answer is paid all the same", r.CostUSD)
			}
		})
	}

	t.Run("a call without answer counts its bound and fails no check", func(t *testing.T) {
		t.Parallel()
		run := play(t, analysistest.New(nil), linkCases(t, "01-link"), nil)
		r := run.Results[0]
		if r.Outcome != promptev.OutcomeNoAnswer || len(r.Failures) != 0 || r.CostKnown {
			t.Errorf("result = %+v", r)
		}
		if !near(run.SpentUSD, r.BoundUSD) || r.BoundUSD <= 0 {
			t.Errorf("spent = %v, want the bound %v", run.SpentUSD, r.BoundUSD)
		}
	})

	t.Run("a refused key stops the run", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Rejected(401, "authentication_error"))
		run, err := promptev.Play(context.Background(), config(t, service), linkCases(t, "01-link", "02-link"))
		if !errors.Is(err, promptev.ErrAccess) || service.Messages() != 1 || run.SpentUSD != 0 {
			t.Errorf("Play = %+v, %v after %d calls", run, err, service.Messages())
		}
		if len(run.Results) != 0 || len(run.NotPlayed) != 2 {
			t.Errorf("results = %d, not played = %d", len(run.Results), len(run.NotPlayed))
		}
	})

	t.Run("a model the service does not know stops the run", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Rejected(404, "not_found_error"))
		run, err := promptev.Play(context.Background(), config(t, service), linkCases(t, "01-link", "02-link"))
		if !errors.Is(err, promptev.ErrUnknownModel) || service.Messages() != 1 || len(run.Results) != 0 || len(run.NotPlayed) != 2 {
			t.Errorf("Play = %+v, %v after %d calls", run, err, service.Messages())
		}
	})

	t.Run("two cases do not share a proposed category nor its tags", func(t *testing.T) {
		t.Parallel()
		proposal := tipAnswer().with("category", object{"proposed": object{
			"name": "Calcaire", "parent_id": 16, "description": "Le calcaire.", "reason": "Aucune catégorie.",
		}}).with("tags", []string{"joint-silicone", "douche"})
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, proposal)))
		run := play(t, service, linkCases(t, "01-link", "02-link"), nil)
		for _, r := range run.Results {
			if a := r.Answer; a.CategoryPath != "Maison & quotidien › Calcaire" || !a.CategoryProposed {
				t.Errorf("%s: answer = %+v", r.Case.Name, a)
			}
		}
		if second := string(service.MessageBodies()[1]); strings.Contains(second, "Calcaire |") || strings.Contains(second, "joint-silicone") {
			t.Error("the second case sees the proposals of the first one")
		}
	})

	t.Run("every case is played on every model", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())))
		run := play(t, service, linkCases(t, "01-link", "02-link"), func(c *promptev.Config) { c.Models = []promptev.Model{modelA, modelB} })
		var got []string
		for _, r := range run.Results {
			got = append(got, r.Case.Name+"/"+r.Model)
		}
		if strings.Join(got, " ") != "01-link/model-a 01-link/model-b 02-link/model-a 02-link/model-b" {
			t.Errorf("results = %q", got)
		}
		if !near(run.SpentUSD, 2*0.0015+2*0.003) {
			t.Errorf("spent = %v", run.SpentUSD)
		}
	})

	t.Run("a note and an image are sent as captures are", func(t *testing.T) {
		t.Parallel()
		folder := t.TempDir()
		writeCase(t, folder, "01-note", object{"kind": "note", "user_note": "Penser au vinaigre."}, linkExpected, nil)
		writeCase(t, folder, "02-image", object{"kind": "image", "image": "photo.png", "user_note": "La douche"}, linkExpected,
			map[string][]byte{"photo.png": imagetest.PNG(64, 32)})
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())))
		run := play(t, service, load(t, folder), nil)
		if len(run.Results) != 2 || run.Results[0].Outcome != promptev.OutcomeValid || run.Results[1].Outcome != promptev.OutcomeValid {
			t.Fatalf("results = %+v", run.Results)
		}
		note, image := string(service.MessageBodies()[0]), string(service.MessageBodies()[1])
		if !strings.Contains(note, `forme: note`) || !strings.Contains(note, "Penser au vinaigre.") {
			t.Error("the note is not in its request")
		}
		if !strings.Contains(image, `"type":"image"`) || !strings.Contains(image, "note_de_capture: La douche") {
			t.Error("the image or its note is not in its request")
		}
	})

	t.Run("the shared preview of a post is sent with its link", func(t *testing.T) {
		t.Parallel()
		folder := t.TempDir()
		writeCase(t, folder, "01-post", redditInput, linkExpected, map[string][]byte{"preview.png": imagetest.PNG(1024, 1024)})
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())))
		run := play(t, service, load(t, folder), nil)
		if len(run.Results) != 1 || run.Results[0].Outcome != promptev.OutcomeValid {
			t.Fatalf("results = %+v", run.Results)
		}
		request := string(service.MessageBodies()[0])
		if !strings.Contains(request, "forme: link") || !strings.Contains(request, "site: Reddit · r/example") || strings.Count(request, `"type":"image"`) != 1 {
			t.Error("the post or its preview is not in its request")
		}
	})

	t.Run("an image that cannot be copied is never sent", func(t *testing.T) {
		t.Parallel()
		for name, input := range map[string]object{"01-image": {"kind": "image", "image": "photo.png"}, "01-post": redditInput.with("image", "photo.png")} {
			folder := t.TempDir()
			writeCase(t, folder, name, input, linkExpected, map[string][]byte{"photo.png": imagetest.PNG(64, 32)[:60]})
			service := analysistest.New(nil)
			_, err := promptev.Play(context.Background(), config(t, service), load(t, folder))
			if err == nil || !strings.Contains(err.Error(), name) || service.Messages() != 0 {
				t.Errorf("%s: Play = %v after %d calls", name, err, service.Messages())
			}
		}
	})

	t.Run("a stop during a call ends it and keeps what was played", func(t *testing.T) {
		t.Parallel()
		ctx, cancel := context.WithCancel(context.Background())
		defer cancel()
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())))
		cases, cfg := linkCases(t, "01-link", "02-link", "03-link"), config(t, service)
		var started <-chan struct{}
		cfg.Progress = func(promptev.Result) {
			if started == nil {
				started, _ = service.HoldMessages()
				go func() { <-started; cancel() }()
			}
		}
		run, err := promptev.Play(ctx, cfg, cases)
		if !errors.Is(err, context.Canceled) || len(run.Results) != 2 || len(run.NotPlayed) != 1 {
			t.Fatalf("Play = %d results, %d not played, %v", len(run.Results), len(run.NotPlayed), err)
		}
		if r := run.Results[1]; r.Outcome != promptev.OutcomeNoAnswer || !near(run.SpentUSD, 0.0015+r.BoundUSD) {
			t.Errorf("the call cut may be billed: spent %v, result %+v", run.SpentUSD, r)
		}
	})
}

// breaking is a service that answers, and runs broken just before: during the call.
type breaking struct {
	*analysistest.Analyzer
	broken func()
}

func (b breaking) Message(ctx context.Context, body io.ReadSeeker, size int64) (analysis.Result, error) {
	b.broken()
	return b.Analyzer.Message(ctx, body, size)
}

// TestPaidAnswerKept sets TMPDIR, to reach the data directory of a case: it is not parallel.
func TestPaidAnswerKept(t *testing.T) {
	// playBroken plays two cases, the data directory of the first one broken during its call.
	playBroken := func(t *testing.T, broken func(parent, dir string)) (promptev.Run, error) {
		t.Helper()
		parent := t.TempDir()
		t.Setenv("TMPDIR", parent)
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())))
		cfg := config(t, breaking{service, func() {
			dirs, err := filepath.Glob(filepath.Join(parent, "hippo-evalprompt-*"))
			if err != nil || len(dirs) != 1 {
				t.Fatalf("data directories = %v, %v", dirs, err)
			}
			broken(parent, dirs[0])
		}})
		return promptev.Play(context.Background(), cfg, linkCases(t, "01-link", "02-link"))
	}
	check := func(t *testing.T, run promptev.Run, err error, want promptev.Outcome) {
		t.Helper()
		if err == nil || len(run.Results) != 1 || len(run.NotPlayed) != 1 || run.NotPlayed[0].Case.Name != "02-link" {
			t.Fatalf("Play = %+v, %v", run, err)
		}
		r := run.Results[0]
		if r.Outcome != want || !near(r.CostUSD, 0.0015) || !r.CostKnown || !near(run.SpentUSD, 0.0015) || len(r.RawInput) == 0 {
			t.Errorf("result = %+v, spent %v; want %s at its real cost", r, run.SpentUSD, want)
		}
		if text := report(t, run, r.Case.Folder); !strings.Contains(text, "| model-a |") || !strings.Contains(text, "0,0015 $") {
			t.Errorf("the report lacks the cost:\n%s", text)
		}
	}

	t.Run("a store that fails after a paid answer keeps the answer and its cost", func(t *testing.T) {
		run, err := playBroken(t, func(_, dir string) {
			ctx, path := context.Background(), filepath.Join(dir, "hippo.db")
			st, err := store.Open(ctx, path)
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = st.Close() }()
			users, err := st.UserIDs(ctx)
			if err != nil || len(users) != 1 {
				t.Fatalf("users = %v, %v", users, err)
			}
			items, err := st.AnalysisQueue(ctx, users[0], 2)
			if err != nil || len(items) != 1 {
				t.Fatalf("items = %v, %v", items, err)
			}
			storetest.RefuseItemWrites(t, path, users[0], items[0].ID, "")
		})
		check(t, run, err, promptev.OutcomeNoAnswer)
	})

	t.Run("a data directory that cannot be removed keeps the result", func(t *testing.T) {
		if os.Geteuid() == 0 {
			t.Skip("root removes from a read-only folder")
		}
		run, err := playBroken(t, func(parent, _ string) {
			if err := os.Chmod(parent, 0o500); err != nil {
				t.Fatal(err)
			}
			t.Cleanup(func() { _ = os.Chmod(parent, 0o700) })
		})
		check(t, run, err, promptev.OutcomeValid)
	})
}

func TestSpendingCap(t *testing.T) {
	t.Parallel()
	t.Run("a call whose worst case passes the cap is not sent", func(t *testing.T) {
		t.Parallel()
		cases := linkCases(t, "01-link", "02-link", "03-link")
		// Without an answer, a case makes one call only: its bound is the one of that call.
		bound := play(t, analysistest.New(nil), cases[:1], nil).Results[0].BoundUSD

		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())))
		cfg := config(t, service)
		cfg.MaxUSD = bound + 0.0015 // the first call and its real cost leave room for exactly one more
		run, err := promptev.Play(context.Background(), cfg, cases)
		if !errors.Is(err, promptev.ErrCap) || service.Messages() != 2 || len(run.Results) != 2 {
			t.Fatalf("Play = %v after %d calls", err, service.Messages())
		}
		if len(run.NotPlayed) != 1 || run.NotPlayed[0].Case.Name != "03-link" || run.NotPlayed[0].Model != "model-a" {
			t.Errorf("not played = %+v", run.NotPlayed)
		}
		if run.SpentUSD > cfg.MaxUSD {
			t.Errorf("spent %v over the cap %v", run.SpentUSD, cfg.MaxUSD)
		}
	})

	t.Run("a cap that is no positive number is refused", func(t *testing.T) {
		t.Parallel()
		for _, limit := range []float64{0, -1, math.NaN(), math.Inf(1)} {
			service := analysistest.New(nil)
			cfg := config(t, service)
			cfg.MaxUSD = limit
			if _, err := promptev.Play(context.Background(), cfg, linkCases(t, "01-link")); err == nil || service.Messages() != 0 {
				t.Errorf("cap %v: Play = %v after %d calls", limit, err, service.Messages())
			}
		}
	})

	t.Run("a dry run calls nothing and estimates every case", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		run := play(t, service, linkCases(t, "01-link", "02-link"), func(c *promptev.Config) {
			c.DryRun, c.Analyzer, c.MaxUSD = true, nil, 0.000001
		})
		if service.Calls() != 0 || len(run.Results) != 2 || run.SpentUSD != 0 {
			t.Fatalf("run = %+v after %d calls", run, service.Calls())
		}
		for _, r := range run.Results {
			if r.Outcome != promptev.OutcomeEstimated || r.LikelyUSD <= 0 || r.BoundUSD <= r.LikelyUSD {
				t.Errorf("result = %+v", r)
			}
		}
	})

	t.Run("a real run without a service is refused", func(t *testing.T) {
		t.Parallel()
		cfg := config(t, nil)
		cfg.Analyzer = nil
		if _, err := promptev.Play(context.Background(), cfg, linkCases(t, "01-link")); err == nil {
			t.Error("Play accepted a real run without a service")
		}
	})

	t.Run("an image counts its visual tokens, not its bytes", func(t *testing.T) {
		t.Parallel()
		folder := t.TempDir()
		writeCase(t, folder, "01-image", object{"kind": "image", "image": "photo.jpg"}, linkExpected,
			map[string][]byte{"photo.jpg": imagetest.QuadrantJPEG(1200, 1200)})
		writeCase(t, folder, "02-note", object{"kind": "note", "user_note": "x"}, linkExpected, nil)
		run := play(t, analysistest.New(nil), load(t, folder), nil) // no answer: one call per case
		diff := run.Results[0].BoundUSD - run.Results[1].BoundUSD
		// 4 784 tokens at 1.25 $ per million, and the few dozen bytes the two requests differ by.
		if want := 4784 * 1.25 / 1e6; math.Abs(diff-want) > 0.0001 {
			t.Errorf("an image adds %v to the bound, want about %v", diff, want)
		}
	})
}

func TestModelCost(t *testing.T) {
	t.Parallel()
	m := promptev.Model{
		Name: "m", Prices: analysis.Prices{InputPerMTok: 1, OutputPerMTok: 5},
		Long: &promptev.LongPrompt{Over: 100_000, Prices: analysis.Prices{InputPerMTok: 2, OutputPerMTok: 10}},
	}
	tests := []struct {
		name  string
		usage analysis.Usage
		want  float64
	}{
		{"a prompt at the threshold pays the standard prices", analysis.Usage{Input: 100_000, Output: 1000}, 0.105},
		{"a prompt over it pays the higher ones, output included", analysis.Usage{Input: 100_001, Output: 1000}, 0.210002},
		{"cache reads and writes count in the prompt", analysis.Usage{Input: 1, CacheRead: 100_000}, 0.020002},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			if got := m.Cost(tt.usage); !near(got, tt.want) {
				t.Errorf("cost = %v, want %v", got, tt.want)
			}
		})
	}
}

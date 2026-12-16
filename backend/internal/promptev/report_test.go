package promptev_test

import (
	"bytes"
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/promptev"
)

var reportDay = time.Date(2026, 12, 15, 22, 0, 0, 0, time.UTC)

func report(t *testing.T, run promptev.Run, folder string) string {
	t.Helper()
	var buf bytes.Buffer
	if err := run.WriteReport(&buf, folder, reportDay); err != nil {
		t.Fatalf("WriteReport: %v", err)
	}
	return buf.String()
}

func wantAll(t *testing.T, text string, wants ...string) {
	t.Helper()
	for _, want := range wants {
		if !strings.Contains(text, want) {
			t.Errorf("the report lacks %q:\n%s", want, text)
		}
	}
}

func TestReport(t *testing.T) {
	t.Parallel()
	t.Run("two models are compared", func(t *testing.T) {
		t.Parallel()
		cases := linkCases(t, "01-link")
		service := analysistest.New(nil)
		invalid := tipAnswer().with("title", "Titre `|` à lire").with("freshness", "sometimes")
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())), analysistest.Answered(answered(t, invalid)))
		run := play(t, service, cases, func(c *promptev.Config) { c.Models = []promptev.Model{modelA, modelB} })
		text := report(t, run, cases[0].Folder)
		wantAll(
			t, text,
			"2026-12-15",
			"| model-a | 1 | 0 | 0 | 0 | 1000 | 100 | 0,0015 $ |",
			"| model-b | 1 | 1 | 0 | 0 | 2000 | 200 | 0,0060 $ |",           // a rejected answer is asked again
			"### 01-link — model-b", "`schema`", `"freshness": "sometimes"`, // the reason and the raw answer
			"Laisser agir **15 minutes**.", // the fiche, for the human reading
		)
	})

	t.Run("a case without an answer is said at the top and is not counted as judged", func(t *testing.T) {
		t.Parallel()
		cases := linkCases(t, "01-link", "02-link")
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())), analysistest.ServerFailure(529, "overloaded_error"))
		text := report(t, play(t, service, cases, nil), cases[0].Folder)
		wantAll(t, text, "| model-a | 1 | 0 | 0 | 1 |", "sans réponse", "overloaded_error")
		top, _, _ := strings.Cut(text, "## Résumé")
		wantAll(t, top, "1 cas sans réponse", "02-link (model-a)", "rejouer")
	})

	t.Run("a report holds its own folder only", func(t *testing.T) {
		t.Parallel()
		public, personal := linkCases(t, "01-public"), linkCases(t, "01-personal")
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())))
		run := play(t, service, append(public, personal...), nil)
		if text := report(t, run, public[0].Folder); strings.Contains(text, "personal") || !strings.Contains(text, "01-public") {
			t.Errorf("the report of the public cases:\n%s", text)
		}
	})

	t.Run("a stopped run says why and what it did not play", func(t *testing.T) {
		t.Parallel()
		cases := linkCases(t, "01-link")
		cfg := config(t, analysistest.New(nil))
		cfg.MaxUSD = 0.000001
		run, err := promptev.Play(context.Background(), cfg, cases)
		if !errors.Is(err, promptev.ErrCap) {
			t.Fatalf("Play = %v", err)
		}
		wantAll(t, report(t, run, cases[0].Folder), "plafond", "01-link (model-a)")
	})
}

func TestCreateReport(t *testing.T) {
	t.Parallel()
	folder := t.TempDir()
	var names []string
	for range 3 {
		file, err := promptev.CreateReport(folder, reportDay, 4, false)
		if err != nil {
			t.Fatalf("CreateReport: %v", err)
		}
		if err := file.Close(); err != nil {
			t.Fatal(err)
		}
		names = append(names, filepath.Base(file.Name()))
	}
	if got := strings.Join(names, " "); got != "2026-12-15-prompt-v4.md 2026-12-15-prompt-v4-2.md 2026-12-15-prompt-v4-3.md" {
		t.Errorf("reports = %s", got)
	}
	if entries, err := os.ReadDir(filepath.Join(folder, "reports")); err != nil || len(entries) != 3 {
		t.Errorf("reports folder: %d files, %v", len(entries), err)
	}
}

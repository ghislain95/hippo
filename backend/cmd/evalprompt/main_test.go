package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/analysis/envelopetest"
	"github.com/ghislain95/hippo/backend/internal/config"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/promptev"
)

const testKey = "test-key-never-printed"

// TestMain makes the test binary the child that copies an image, as main does.
func TestMain(m *testing.M) {
	if len(os.Args) > 1 && os.Args[1] == imagecopy.ChildCommand {
		syscall.Exit(imagecopy.RunChild(os.Stdin, os.Stdout))
	}
	os.Exit(m.Run())
}

// folderWith returns a folder of cases holding one note, « secret-text » in it, per name.
func folderWith(t *testing.T, names ...string) string {
	t.Helper()
	folder := t.TempDir()
	for _, name := range names {
		dir := filepath.Join(folder, name)
		if err := os.Mkdir(dir, 0o750); err != nil {
			t.Fatal(err)
		}
		for file, content := range map[string]string{
			"input.json":    `{"kind": "note", "user_note": "secret-text"}`,
			"expected.json": `{"types": ["note"], "categories": ["Dev"], "must_contain": ["secret-text"]}`,
		} {
			if err := os.WriteFile(filepath.Join(dir, file), []byte(content), 0o600); err != nil {
				t.Fatal(err)
			}
		}
	}
	return folder
}

// noteAnswer is a valid answer holding idea.
func noteAnswer(idea string) analysistest.Answer {
	input, _ := json.Marshal(envelopetest.Filled(map[string]any{
		"type": map[string]any{"key": "note"}, "category": map[string]any{"id": 1}, "tags": []string{"un", "deux"},
		"title": "Une note", "fiche": map[string]any{"template": "note", "idea": idea, "key_points": []string{}, "leads": []string{}},
		"language": "fr", "freshness": "timeless", "content_ok": true, "content_issue": nil,
	}))
	return analysistest.Answered(analysis.Result{
		StopReason: "tool_use", ToolCalls: []analysis.ToolCall{{Name: "classify_item", Input: input}},
		Usage: analysis.Usage{Input: 1000, Output: 100},
	})
}

// command runs the command on service, with testKey as its key when service is not nil.
func command(t *testing.T, service *analysistest.Analyzer, args ...string) (string, error) {
	t.Helper()
	var out bytes.Buffer
	getenv := func(name string) string {
		if name == "ANTHROPIC_API_KEY" && service != nil {
			return testKey
		}
		return ""
	}
	err := run(context.Background(), args, getenv, &out, func(key string) (analysis.Analyzer, error) {
		if key != testKey {
			t.Errorf("the service is opened with another key")
		}
		return service, nil
	})
	if strings.Contains(out.String(), testKey) || (err != nil && strings.Contains(err.Error(), testKey)) {
		t.Error("the key is printed")
	}
	if strings.Contains(out.String(), "secret-text") {
		t.Error("the text of a case is printed")
	}
	return out.String(), err
}

func reports(t *testing.T, folder string) []string {
	t.Helper()
	files, err := filepath.Glob(filepath.Join(folder, "reports", "*.md"))
	if err != nil {
		t.Fatal(err)
	}
	return files
}

func TestRun(t *testing.T) {
	t.Parallel()
	t.Run("a dry run needs no key, opens no service and writes no report", func(t *testing.T) {
		t.Parallel()
		folder := folderWith(t, "01-note", "02-note")
		out, err := command(t, nil, "-dir", folder, "-dry-run", "-models", "claude-haiku-4-5 claude-haiku-5-5")
		if err != nil || len(reports(t, folder)) != 0 {
			t.Fatalf("run = %v, reports %v", err, reports(t, folder))
		}
		for _, want := range []string{"nothing was sent", "claude-haiku-5-5", "02-note", "at most", "likely"} {
			if !strings.Contains(out, want) {
				t.Errorf("the output lacks %q:\n%s", want, out)
			}
		}
	})

	t.Run("thinking is on unless refused, and both the output and the report say it", func(t *testing.T) {
		t.Parallel()
		for _, args := range [][]string{nil, {"-thinking=false"}} {
			folder := folderWith(t, "01-note")
			mode, suffix := "thinking: on", ".md"
			if args != nil {
				mode, suffix = "thinking: off", "-no-thinking.md"
			}
			out, err := command(t, nil, append(args, "-dir", folder, "-dry-run")...)
			if err != nil || !strings.Contains(out, mode) {
				t.Errorf("dry run %v = %v, want %q in\n%s", args, err, mode, out)
			}
			service := analysistest.New(nil)
			service.ScriptMessages(noteAnswer("secret-text"))
			out, err = command(t, service, append(args, "-dir", folder)...)
			files := reports(t, folder)
			if err != nil || !strings.Contains(out, mode) || len(files) != 1 || strings.HasSuffix(files[0], "-no-thinking.md") != (args != nil) || !strings.HasSuffix(files[0], suffix) {
				t.Errorf("run %v = %v, reports %v\n%s", args, err, files, out)
			}
			if got := strings.Contains(string(service.MessageBodies()[0]), `"thinking":{`); got != (args == nil) {
				t.Errorf("run %v: thinking in the request: %t", args, got)
			}
		}
	})

	t.Run("a real run without a key is refused", func(t *testing.T) {
		t.Parallel()
		folder := folderWith(t, "01-note")
		if _, err := command(t, nil, "-dir", folder); err == nil || !strings.Contains(err.Error(), "ANTHROPIC_API_KEY") {
			t.Errorf("run = %v", err)
		}
		if len(reports(t, folder)) != 0 {
			t.Error("a report was created")
		}
	})

	t.Run("each folder gets its own report", func(t *testing.T) {
		t.Parallel()
		folder, personal := folderWith(t, "01-note", "02-note"), folderWith(t, "01-personal")
		service := analysistest.New(nil)
		service.ScriptMessages(noteAnswer("secret-text"))
		out, err := command(t, service, "-dir", folder, "-extra-dir", personal, "-cases", "01")
		if err != nil || service.Messages() != 2 {
			t.Fatalf("run = %v after %d calls\n%s", err, service.Messages(), out)
		}
		public, own := reports(t, folder), reports(t, personal)
		if len(public) != 1 || len(own) != 1 {
			t.Fatalf("reports = %v, %v", public, own)
		}
		text, err := os.ReadFile(public[0])
		if err != nil || strings.Contains(string(text), "personal") || !strings.Contains(string(text), "01-note") {
			t.Errorf("public report (%v):\n%s", err, text)
		}
	})

	t.Run("a blocking failure fails the command and keeps the report", func(t *testing.T) {
		t.Parallel()
		folder := folderWith(t, "01-note")
		service := analysistest.New(nil)
		service.ScriptMessages(noteAnswer("autre chose"))
		if _, err := command(t, service, "-dir", folder); err == nil || !strings.Contains(err.Error(), "1 blocking") {
			t.Errorf("run = %v", err)
		}
		if len(reports(t, folder)) != 1 {
			t.Error("no report")
		}
	})

	t.Run("a case without an answer fails the command", func(t *testing.T) {
		t.Parallel()
		folder := folderWith(t, "01-note", "02-note")
		service := analysistest.New(nil)
		service.ScriptMessages(noteAnswer("secret-text"), analysistest.ServerFailure(503, "api_error"))
		_, err := command(t, service, "-dir", folder)
		if err == nil || !strings.Contains(err.Error(), "1 case without an answer: play it again") || len(reports(t, folder)) != 1 {
			t.Errorf("run = %v, reports %v", err, reports(t, folder))
		}
	})

	t.Run("an invalid cap leaves no report", func(t *testing.T) {
		t.Parallel()
		for _, limit := range []string{"0", "-1", "NaN", "Inf"} {
			folder := folderWith(t, "01-note")
			service := analysistest.New(nil)
			_, err := command(t, service, "-dir", folder, "-max-usd", limit)
			if err == nil || service.Messages() != 0 || len(reports(t, folder)) != 0 {
				t.Errorf("cap %s: run = %v, reports %v", limit, err, reports(t, folder))
			}
		}
	})

	t.Run("the default model is the one of production, at its price", func(t *testing.T) {
		t.Parallel()
		out, err := command(t, nil, "-dir", folderWith(t, "01-note"), "-dry-run")
		if err != nil || !strings.Contains(out, "total "+config.DefaultAnalysisModel+":") {
			t.Fatalf("run = %v\n%s", err, out)
		}
		models, err := selectModels(config.DefaultAnalysisModel, "")
		if err != nil || models[0].Prices != (analysis.Prices{
			InputPerMTok: config.DefaultInputPricePerMTok, OutputPerMTok: config.DefaultOutputPricePerMTok,
		}) {
			t.Errorf("models = %+v, %v; want the default prices of the service", models, err)
		}
	})

	t.Run("the cases are played as many times as asked", func(t *testing.T) {
		t.Parallel()
		folder := folderWith(t, "01-note")
		out, err := command(t, nil, "-dir", folder, "-dry-run", "-runs", "3")
		if err != nil || strings.Count(out, "01-note") != 3 || !strings.Contains(out, "run 3") {
			t.Errorf("dry run = %v\n%s\nwant three estimates", err, out)
		}
		one, err := command(t, nil, "-dir", folder, "-dry-run")
		if err != nil || strings.Count(one, "01-note") != 1 {
			t.Errorf("dry run = %v\n%s\nwant one estimate", err, one)
		}
		service := analysistest.New(nil)
		out, err = command(t, service, "-dir", folder, "-runs", "2")
		if err == nil || !strings.Contains(err.Error(), "2 cases") || service.Messages() != 2 {
			t.Errorf("run = %v after %d calls\n%s\nwant two cases not judged", err, service.Messages(), out)
		}
		for _, runs := range []string{"0", "-1"} {
			if _, err := command(t, nil, "-dir", folder, "-dry-run", "-runs", runs); err == nil {
				t.Errorf("%s runs accepted", runs)
			}
		}
	})

	t.Run("the cap stops the run and keeps the report", func(t *testing.T) {
		t.Parallel()
		folder := folderWith(t, "01-note")
		service := analysistest.New(nil)
		_, err := command(t, service, "-dir", folder, "-max-usd", "0.0001")
		if !errors.Is(err, promptev.ErrCap) || service.Messages() != 0 || len(reports(t, folder)) != 1 {
			t.Errorf("run = %v after %d calls, reports %v", err, service.Messages(), reports(t, folder))
		}
	})

	t.Run("a model without a known price is refused, unless its price is given", func(t *testing.T) {
		t.Parallel()
		folder := folderWith(t, "01-note")
		if _, err := command(t, nil, "-dir", folder, "-dry-run", "-models", "other"); err == nil || !strings.Contains(err.Error(), `"other"`) {
			t.Errorf("run = %v", err)
		}
		if _, err := command(t, nil, "-dir", folder, "-dry-run", "-models", "other", "-prices", "other=1/5"); err != nil {
			t.Errorf("run with a price = %v", err)
		}
		for _, prices := range []string{"other", "other=1", "other=0/5", "other=NaN/5", "other=1/Inf", "=1/5"} {
			if _, err := command(t, nil, "-dir", folder, "-dry-run", "-models", "other", "-prices", prices); err == nil {
				t.Errorf("prices %q accepted", prices)
			}
		}
	})

	t.Run("a second folder inside a repository is refused", func(t *testing.T) {
		t.Parallel()
		repository := folderWith(t, "01-note")
		if err := os.WriteFile(filepath.Join(repository, ".git"), []byte("gitdir: elsewhere"), 0o600); err != nil {
			t.Fatal(err)
		}
		link := filepath.Join(t.TempDir(), "link")
		if err := os.Symlink(repository, link); err != nil {
			t.Fatal(err)
		}
		for _, folder := range []string{repository, filepath.Join(repository, "01-note"), link} {
			_, err := command(t, nil, "-dir", folderWith(t, "02-note"), "-extra-dir", folder, "-dry-run")
			if err == nil || !strings.Contains(err.Error(), "repository") {
				t.Errorf("%s: run = %v", folder, err)
			}
		}
	})
}

func TestKnownPrices(t *testing.T) {
	t.Parallel()
	// Read on https://platform.claude.com/docs/en/about-claude/pricing on 2026-12-15.
	short, long := analysis.Usage{Input: 100_000, Output: 1_000_000}, analysis.Usage{Input: 100_001, Output: 1_000_000}
	for _, tt := range []struct {
		model       string
		short, long float64
	}{{"claude-haiku-4-5", 5.1, 5.100001}, {"claude-haiku-5-5", 0.51, 2.5500005}} {
		models, err := selectModels(tt.model, "")
		if err != nil || len(models) != 1 {
			t.Fatalf("selectModels(%s) = %v, %v", tt.model, models, err)
		}
		if s, l := models[0].Cost(short), models[0].Cost(long); s < tt.short-1e-9 || s > tt.short+1e-9 || l < tt.long-1e-9 || l > tt.long+1e-9 {
			t.Errorf("%s = %v and %v, want %v and %v", tt.model, s, l, tt.short, tt.long)
		}
	}
}

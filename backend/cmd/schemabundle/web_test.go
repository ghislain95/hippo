package main

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const (
	webDir     = "../../../docs/prompt/web"
	webOutFile = "../../internal/analysis/prompt/web.gen.json"
)

// webPrompt is a prompt of the web search made for the tests.
const webPrompt = "# Consigne\n\n- **Version** : 4 (`prompt_version = 4`)\n\n## Historique\n\n## Partie fixe\n\n" +
	"```text\nCherche <vite>.\nSinon, réponds : RIEN\n```\n\n## Partie finale\n\nAprès l'objet.\n\n```text\nCite <chaque> page.\n```\n"

// writeWebPrompt writes text as the prompt of a directory of the test.
func writeWebPrompt(t *testing.T, text string) string {
	t.Helper()
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "prompt.md"), []byte(text), 0o600); err != nil {
		t.Fatal(err)
	}
	return dir
}

// The prompt of the web search (web-supplement, design D15).
func TestWebCopy(t *testing.T) {
	t.Run("holds the prompt as it is written, with its version", func(t *testing.T) {
		raw, err := WebCopy(writeWebPrompt(t, webPrompt))
		if err != nil {
			t.Fatalf("WebCopy: %v", err)
		}
		var copied webCopy
		decoder := json.NewDecoder(bytes.NewReader(raw))
		decoder.DisallowUnknownFields()
		if err := decoder.Decode(&copied); err != nil {
			t.Fatalf("parse copy: %v", err)
		}
		if want := (webCopy{PromptVersion: 4, Fixed: "Cherche <vite>.\nSinon, réponds : RIEN", Final: "Cite <chaque> page."}); copied != want {
			t.Errorf("copy = %+v, want %+v", copied, want)
		}
	})

	t.Run("matches the committed copy", func(t *testing.T) {
		raw, err := WebCopy(webDir)
		if err != nil {
			t.Fatalf("WebCopy: %v", err)
		}
		committed, err := os.ReadFile(webOutFile)
		if err != nil {
			t.Fatalf("read committed copy: %v", err)
		}
		if !bytes.Equal(raw, committed) {
			t.Error("the committed copy of the prompt of the web search is out of date: run make generate")
		}
	})

	for name, change := range map[string][2]string{
		"without version":               {"`prompt_version = ", "`version = "},
		"without fixed part":            {"## Partie fixe", "## Partie"},
		"without final part":            {"## Partie finale", "## Partie"},
		"with an empty final part":      {"Cite <chaque> page.", " "},
		"with two texts in one part":    {"Après l'objet.", "```text\nAprès l'objet.\n```"},
		"that never says RIEN":          {"RIEN", "rien"},
		"whose text is in two versions": {"(`prompt_version = 4`)", "(`prompt_version = 4`, `prompt_version = 5`)"},
	} {
		t.Run("a prompt "+name+" fails", func(t *testing.T) {
			_, err := WebCopy(writeWebPrompt(t, strings.Replace(webPrompt, change[0], change[1], 1)))
			if err == nil || !strings.Contains(err.Error(), "prompt.md") {
				t.Errorf("WebCopy() error = %v, want one naming prompt.md", err)
			}
		})
	}

	t.Run("a missing file fails", func(t *testing.T) {
		if _, err := WebCopy(t.TempDir()); err == nil {
			t.Error("WebCopy() of an empty directory: no error")
		}
	})
}

func TestRunWeb(t *testing.T) {
	args := func(web, webOut string, more ...string) []string {
		return append([]string{
			"-schemas", schemasDir, "-examples", examplesDir, "-out", bundleFile, "-openapi-out", openAPIFile,
			"-prompt", promptFile, "-prompt-out", promptOutFile, "-edition", editionDir, "-edition-out", editionOutFile,
			"-screen", screenDir, "-screen-out", screenOutFile, "-related", relatedDir, "-related-out", relatedOutFile,
			"-web", web, "-web-out", webOut,
			"-asked", askedDir, "-asked-out", askedOutFile, "-compare", compareDir, "-compare-out", compareOutFile,
		}, more...)
	}

	t.Run("check fails on a prompt of the web search changed without its copy", func(t *testing.T) {
		err := run(args(writeWebPrompt(t, webPrompt), webOutFile, "-check"), &bytes.Buffer{})
		if err == nil || !strings.Contains(err.Error(), webOutFile) {
			t.Errorf("run -check error = %v, want %s out of date", err, webOutFile)
		}
	})

	t.Run("requires the flags of the web search", func(t *testing.T) {
		err := run(args(webDir, ""), &bytes.Buffer{})
		if err == nil || !strings.Contains(err.Error(), "-web-out") {
			t.Errorf("run without -web-out: error = %v", err)
		}
	})
}

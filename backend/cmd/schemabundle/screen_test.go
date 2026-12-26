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
	screenDir     = "../../../docs/prompt/screen"
	screenOutFile = "../../internal/analysis/prompt/screen.gen.json"
)

// copyScreen copies the reading prompts to a directory of the test, the file name changed by
// mutate unless it is "".
func copyScreen(t *testing.T, name string, mutate func(string) string) string {
	t.Helper()
	dir := t.TempDir()
	for _, file := range []string{"README.md", "choose-prompt.md", "read-prompt.md"} {
		raw, err := os.ReadFile(filepath.Join(screenDir, file))
		if err != nil {
			t.Fatal(err)
		}
		content := string(raw)
		if file == name {
			if content = mutate(content); content == string(raw) {
				t.Fatalf("the mutation of %s changed nothing", file)
			}
		}
		if err := os.WriteFile(filepath.Join(dir, file), []byte(content), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	return dir
}

// The reading prompts of the screen of a reel (reel-images, design D4, D10).
func TestScreenCopy(t *testing.T) {
	raw, err := ScreenCopy(screenDir)
	if err != nil {
		t.Fatalf("ScreenCopy: %v", err)
	}

	t.Run("holds the system text, the choice and the reading, as they are written, with their version", func(t *testing.T) {
		var copied struct {
			PromptVersion int    `json:"prompt_version"`
			System        string `json:"system"`
			Choose        string `json:"choose"`
			Read          string `json:"read"`
		}
		decoder := json.NewDecoder(bytes.NewReader(raw))
		decoder.DisallowUnknownFields()
		if err := decoder.Decode(&copied); err != nil {
			t.Fatalf("parse copy: %v", err)
		}
		if copied.PromptVersion != 1 {
			t.Errorf("version %d, want 1", copied.PromptVersion)
		}
		for file, got := range map[string]string{"README.md": copied.System, "choose-prompt.md": copied.Choose, "read-prompt.md": copied.Read} {
			source, err := os.ReadFile(filepath.Join(screenDir, file))
			if err != nil {
				t.Fatal(err)
			}
			if want := fenceOfFixedPart(t, string(source)); got != want {
				t.Errorf("%s: a fixed part of %d bytes; want the fence of %d bytes", file, len(got), len(want))
			}
		}
		if !strings.Contains(copied.Read, "\nMONTRÉ\n") || !strings.Contains(copied.Read, "\nÉCRIT À L'ÉCRAN\n") || !strings.Contains(copied.Choose, `{"choix": [`) {
			t.Error("the prompts lost the headings or the JSON the code reads")
		}
	})

	t.Run("matches the committed copy", func(t *testing.T) {
		committed, err := os.ReadFile(screenOutFile)
		if err != nil {
			t.Fatalf("read committed copy: %v", err)
		}
		if !bytes.Equal(raw, committed) {
			t.Error("the committed copy of the reading prompts is out of date: run make generate")
		}
	})

	for _, tc := range []struct {
		name, file string
		mutate     func(string) string
		message    string
	}{
		{"a prompt without version fails", "read-prompt.md", func(s string) string {
			return strings.Replace(s, "`prompt_version = ", "`version = ", 1)
		}, "read-prompt.md"},
		{"prompts of two versions fail", "choose-prompt.md", func(s string) string {
			return strings.Replace(s, "`prompt_version = 1`", "`prompt_version = 2`", 1)
		}, "choose-prompt.md"},
		{"a system text without fixed part fails", "README.md", func(s string) string {
			return strings.Replace(s, "## Partie fixe", "## Partie", 1)
		}, "README.md"},
		{"a reading without its heading MONTRÉ fails", "read-prompt.md", func(s string) string {
			return strings.Replace(s, "\nMONTRÉ\n", "\nMONTRE\n", 1)
		}, "read-prompt.md"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := ScreenCopy(copyScreen(t, tc.file, tc.mutate)); err == nil || !strings.Contains(err.Error(), tc.message) {
				t.Errorf("ScreenCopy() error = %v, want one naming %q", err, tc.message)
			}
		})
	}
}

func TestRunScreen(t *testing.T) {
	args := func(screen, screenOut string, more ...string) []string {
		return append([]string{
			"-schemas", schemasDir, "-examples", examplesDir, "-out", bundleFile, "-openapi-out", openAPIFile,
			"-prompt", promptFile, "-prompt-out", promptOutFile, "-edition", editionDir, "-edition-out", editionOutFile,
			"-screen", screen, "-screen-out", screenOut, "-related", relatedDir, "-related-out", relatedOutFile, "-web", webDir, "-web-out", webOutFile,
			"-asked", askedDir, "-asked-out", askedOutFile, "-compare", compareDir, "-compare-out", compareOutFile,
		}, more...)
	}

	t.Run("check fails on a reading prompt changed without its copy", func(t *testing.T) {
		changed := copyScreen(t, "read-prompt.md", func(s string) string { return strings.Replace(s, "Rien de deviné.", "Rien.", 1) })
		err := run(args(changed, screenOutFile, "-check"), &bytes.Buffer{})
		if err == nil || !strings.Contains(err.Error(), screenOutFile) {
			t.Errorf("run -check error = %v, want %s out of date", err, screenOutFile)
		}
	})

	t.Run("requires the flags of the screen", func(t *testing.T) {
		err := run(args(screenDir, ""), &bytes.Buffer{})
		if err == nil || !strings.Contains(err.Error(), "-screen-out") {
			t.Errorf("run without -screen-out: error = %v", err)
		}
	})
}

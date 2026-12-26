package main

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

const (
	editionDir     = "../../../docs/prompt/edition"
	editionOutFile = "../../internal/newswriting/prompt/prompt.gen.json"
)

// copyEdition copies the prompts and schemas of the editions to a directory of the test, the file
// name changed by mutate unless it is "".
func copyEdition(t *testing.T, name string, mutate func(string) string) string {
	t.Helper()
	dir := t.TempDir()
	for _, file := range []string{
		"sort-prompt.md", "write-prompt.md", "sort-general.schema.json", "sort-tech.schema.json", "write-events.schema.json",
	} {
		raw, err := os.ReadFile(filepath.Join(editionDir, file))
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

func TestEditionCopy(t *testing.T) {
	raw, err := EditionCopy(editionDir)
	if err != nil {
		t.Fatalf("EditionCopy: %v", err)
	}

	t.Run("holds both prompts and the three tools, as they are written", func(t *testing.T) {
		type promptPart struct {
			PromptVersion int    `json:"prompt_version"`
			Fixed         string `json:"fixed"`
		}
		var copied struct {
			Sort  promptPart                 `json:"sort"`
			Write promptPart                 `json:"write"`
			Tools map[string]json.RawMessage `json:"tools"`
		}
		decoder := json.NewDecoder(bytes.NewReader(raw))
		decoder.DisallowUnknownFields()
		if err := decoder.Decode(&copied); err != nil {
			t.Fatalf("parse copy: %v", err)
		}
		for file, got := range map[string]promptPart{"sort-prompt.md": copied.Sort, "write-prompt.md": copied.Write} {
			source, err := os.ReadFile(filepath.Join(editionDir, file))
			if err != nil {
				t.Fatal(err)
			}
			if want := fenceOfFixedPart(t, string(source)); got.Fixed != want || got.PromptVersion < 1 {
				t.Errorf("%s: version %d, fixed part of %d bytes; want the fence of %d bytes", file, got.PromptVersion, len(got.Fixed), len(want))
			}
		}
		if len(copied.Tools) != 3 {
			t.Errorf("%d tools, want 3", len(copied.Tools))
		}
		for tool, file := range map[string]string{
			"sort_general": "sort-general.schema.json", "sort_tech": "sort-tech.schema.json", "write_events": "write-events.schema.json",
		} {
			source, err := os.ReadFile(filepath.Join(editionDir, file))
			if err != nil {
				t.Fatal(err)
			}
			var got, want any
			if err := json.Unmarshal(copied.Tools[tool], &got); err != nil {
				t.Fatalf("tool %s: %v", tool, err)
			}
			if err := json.Unmarshal(source, &want); err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(got, want) {
				t.Errorf("the tool %s is not the schema of %s", tool, file)
			}
		}
	})

	t.Run("matches the committed copy", func(t *testing.T) {
		committed, err := os.ReadFile(editionOutFile)
		if err != nil {
			t.Fatalf("read committed copy: %v", err)
		}
		if !bytes.Equal(raw, committed) {
			t.Error("the committed copy of the prompts of the editions is out of date: run make generate")
		}
	})

	for _, tc := range []struct {
		name, file string
		mutate     func(string) string
		message    string
	}{
		{"a prompt without version fails", "write-prompt.md", func(s string) string {
			return strings.Replace(s, "`prompt_version = ", "`version = ", 1)
		}, "write-prompt.md"},
		{"a fixed part of 8,000 bytes fails", "sort-prompt.md", func(s string) string {
			return strings.Replace(s, "\n```text\n", "\n```text\n"+strings.Repeat("é", 4000)+"\n", 1)
		}, "sort-prompt.md"},
		{"a schema that is not JSON fails", "sort-tech.schema.json", func(s string) string { return s[1:] }, "sort-tech.schema.json"},
		{"a schema that is no valid schema fails", "sort-tech.schema.json", func(s string) string {
			return strings.Replace(s, `"type": "array"`, `"type": "list"`, 1)
		}, "sort-tech.schema.json"},
		{"a schema of another tool fails", "sort-general.schema.json", func(s string) string {
			return strings.Replace(s, `"title": "sort_general"`, `"title": "sort"`, 1)
		}, "sort-general.schema.json"},
		{"a schema without description fails", "write-events.schema.json", func(s string) string {
			return strings.Replace(s, `"description"`, `"$comment"`, 1)
		}, "write-events.schema.json"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := EditionCopy(copyEdition(t, tc.file, tc.mutate)); err == nil || !strings.Contains(err.Error(), tc.message) {
				t.Errorf("EditionCopy() error = %v, want one naming %q", err, tc.message)
			}
		})
	}
}

func TestRunEdition(t *testing.T) {
	args := func(edition, editionOut string, more ...string) []string {
		return append([]string{
			"-schemas", schemasDir, "-examples", examplesDir, "-out", bundleFile, "-openapi-out", openAPIFile,
			"-prompt", promptFile, "-prompt-out", promptOutFile, "-edition", edition, "-edition-out", editionOut, "-screen", screenDir, "-screen-out", screenOutFile,
			"-related", relatedDir, "-related-out", relatedOutFile, "-web", webDir, "-web-out", webOutFile,
			"-asked", askedDir, "-asked-out", askedOutFile, "-compare", compareDir, "-compare-out", compareOutFile,
		}, more...)
	}

	t.Run("check fails on a prompt of the editions changed without its copy", func(t *testing.T) {
		changed := copyEdition(t, "sort-prompt.md", func(s string) string {
			return strings.Replace(s, "Tu prépares", "Tu fais", 1)
		})
		err := run(args(changed, editionOutFile, "-check"), &bytes.Buffer{})
		if err == nil || !strings.Contains(err.Error(), editionOutFile) {
			t.Errorf("run -check error = %v, want %s out of date", err, editionOutFile)
		}
	})

	t.Run("requires the flags of the editions", func(t *testing.T) {
		err := run(args(editionDir, ""), &bytes.Buffer{})
		if err == nil || !strings.Contains(err.Error(), "-edition-out") {
			t.Errorf("run without -edition-out: error = %v", err)
		}
	})
}

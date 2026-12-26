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
	relatedDir     = "../../../docs/prompt/related"
	relatedOutFile = "../../internal/analysis/prompt/related.gen.json"
)

// copyRelated copies the prompt and the tool of the comparisons to a directory of the test, the file
// name changed by mutate.
func copyRelated(t *testing.T, name string, mutate func(string) string) string {
	t.Helper()
	dir := t.TempDir()
	for _, file := range []string{"prompt.md", "relate.schema.json"} {
		raw, err := os.ReadFile(filepath.Join(relatedDir, file))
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

// The prompt and the tool of the comparison of two fiches (related-items, design D13).
func TestRelatedCopy(t *testing.T) {
	raw, err := RelatedCopy(relatedDir)
	if err != nil {
		t.Fatalf("RelatedCopy: %v", err)
	}

	t.Run("holds the prompt and the tool, as they are written, with the version", func(t *testing.T) {
		var copied struct {
			PromptVersion int             `json:"prompt_version"`
			Fixed         string          `json:"fixed"`
			Tool          json.RawMessage `json:"tool"`
		}
		decoder := json.NewDecoder(bytes.NewReader(raw))
		decoder.DisallowUnknownFields()
		if err := decoder.Decode(&copied); err != nil {
			t.Fatalf("parse copy: %v", err)
		}
		if copied.PromptVersion != 3 {
			t.Errorf("version %d, want 3", copied.PromptVersion)
		}
		source, err := os.ReadFile(filepath.Join(relatedDir, "prompt.md"))
		if err != nil {
			t.Fatal(err)
		}
		if want := fenceOfFixedPart(t, string(source)); copied.Fixed != want {
			t.Errorf("a fixed part of %d bytes; want the fence of %d bytes", len(copied.Fixed), len(want))
		}
		schema, err := os.ReadFile(filepath.Join(relatedDir, "relate.schema.json"))
		if err != nil {
			t.Fatal(err)
		}
		var got, want any
		if err := json.Unmarshal(copied.Tool, &got); err != nil {
			t.Fatal(err)
		}
		if err := json.Unmarshal(schema, &want); err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(got, want) {
			t.Error("the tool is not the schema as written")
		}
	})

	t.Run("matches the committed copy", func(t *testing.T) {
		committed, err := os.ReadFile(relatedOutFile)
		if err != nil {
			t.Fatalf("read committed copy: %v", err)
		}
		if !bytes.Equal(raw, committed) {
			t.Error("the committed copy of the comparison prompt is out of date: run make generate")
		}
	})

	for _, tc := range []struct {
		name, file string
		mutate     func(string) string
		message    string
	}{
		{"a prompt without version fails", "prompt.md", func(s string) string {
			return strings.Replace(s, "`prompt_version = ", "`version = ", 1)
		}, "prompt.md"},
		{"a prompt without fixed part fails", "prompt.md", func(s string) string {
			return strings.Replace(s, "## Partie fixe", "## Partie", 1)
		}, "prompt.md"},
		{"a schema of another tool fails", "relate.schema.json", func(s string) string {
			return strings.Replace(s, `"title": "relate_fiches"`, `"title": "relate"`, 1)
		}, "relate.schema.json"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := RelatedCopy(copyRelated(t, tc.file, tc.mutate)); err == nil || !strings.Contains(err.Error(), tc.message) {
				t.Errorf("RelatedCopy() error = %v, want one naming %q", err, tc.message)
			}
		})
	}

	t.Run("a missing file fails", func(t *testing.T) {
		if _, err := RelatedCopy(t.TempDir()); err == nil {
			t.Error("RelatedCopy() of an empty directory: no error")
		}
	})
}

func TestRunRelated(t *testing.T) {
	args := func(related, relatedOut string, more ...string) []string {
		return append([]string{
			"-schemas", schemasDir, "-examples", examplesDir, "-out", bundleFile, "-openapi-out", openAPIFile,
			"-prompt", promptFile, "-prompt-out", promptOutFile, "-edition", editionDir, "-edition-out", editionOutFile,
			"-screen", screenDir, "-screen-out", screenOutFile, "-related", related, "-related-out", relatedOut, "-web", webDir, "-web-out", webOutFile,
			"-asked", askedDir, "-asked-out", askedOutFile, "-compare", compareDir, "-compare-out", compareOutFile,
		}, more...)
	}

	t.Run("check fails on a comparison prompt changed without its copy", func(t *testing.T) {
		changed := copyRelated(t, "prompt.md", func(s string) string {
			return strings.Replace(s, "\nDans le doute, faux.\n", "\nDans le doute, vrai.\n", 1)
		})
		err := run(args(changed, relatedOutFile, "-check"), &bytes.Buffer{})
		if err == nil || !strings.Contains(err.Error(), relatedOutFile) {
			t.Errorf("run -check error = %v, want %s out of date", err, relatedOutFile)
		}
	})

	t.Run("requires the flags of the comparisons", func(t *testing.T) {
		err := run(args(relatedDir, ""), &bytes.Buffer{})
		if err == nil || !strings.Contains(err.Error(), "-related-out") {
			t.Errorf("run without -related-out: error = %v", err)
		}
	})
}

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
	askedDir       = "../../../docs/prompt/asked"
	askedOutFile   = "../../internal/analysis/prompt/asked.gen.json"
	compareDir     = "../../../docs/prompt/compare"
	compareOutFile = "../../internal/analysis/prompt/compare.gen.json"
)

// The prompts of what a capture note asks for (capture-note, design D19, D20): the forms of their copies are
// those of the web search and of the links, whose tests are TestWebCopy and TestRelatedCopy.
func TestRequestCopies(t *testing.T) {
	for name, c := range map[string]struct {
		copyOf   func(dir string) ([]byte, error)
		dir, out string
	}{
		"asked": {WebCopy, askedDir, askedOutFile}, "compare": {CompareCopy, compareDir, compareOutFile},
	} {
		t.Run(name+" matches the committed copy", func(t *testing.T) {
			raw, err := c.copyOf(c.dir)
			if err != nil {
				t.Fatal(err)
			}
			committed, err := os.ReadFile(c.out)
			if err != nil {
				t.Fatalf("read committed copy: %v", err)
			}
			if !bytes.Equal(raw, committed) {
				t.Error("the committed copy is out of date: run make generate")
			}
		})
	}

	t.Run("the tool of a requested comparison is its own", func(t *testing.T) {
		raw, err := CompareCopy(compareDir)
		if err != nil {
			t.Fatal(err)
		}
		var copied struct{ Tool struct{ Title string } }
		if err := json.Unmarshal(raw, &copied); err != nil || copied.Tool.Title != "compare_fiches" {
			t.Errorf("tool %q, %v; want compare_fiches", copied.Tool.Title, err)
		}
		if _, err := CompareCopy(relatedDir); err == nil {
			t.Error("CompareCopy of the prompt of the links: no error")
		}
	})
}

func TestRunRequests(t *testing.T) {
	args := func(asked, askedOut, compare, compareOut string) []string {
		return []string{
			"-schemas", schemasDir, "-examples", examplesDir, "-out", bundleFile, "-openapi-out", openAPIFile,
			"-prompt", promptFile, "-prompt-out", promptOutFile, "-edition", editionDir, "-edition-out", editionOutFile,
			"-screen", screenDir, "-screen-out", screenOutFile, "-related", relatedDir, "-related-out", relatedOutFile,
			"-web", webDir, "-web-out", webOutFile, "-asked", asked, "-asked-out", askedOut, "-compare", compare, "-compare-out", compareOut, "-check",
		}
	}
	stale := filepath.Join(t.TempDir(), "stale.json")
	if err := os.WriteFile(stale, []byte("{}\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	for name, c := range map[string]struct {
		args []string
		want string
	}{
		"a requested search changed without its copy":     {args(askedDir, stale, compareDir, compareOutFile), stale},
		"a requested comparison changed without its copy": {args(askedDir, askedOutFile, compareDir, stale), stale},
		"no copy of the requested search":                 {args(askedDir, "", compareDir, compareOutFile), "-asked-out"},
		"no copy of the requested comparison":             {args(askedDir, askedOutFile, compareDir, ""), "-compare-out"},
	} {
		if err := run(c.args, &bytes.Buffer{}); err == nil || !strings.Contains(err.Error(), c.want) {
			t.Errorf("%s: error = %v, want one naming %s", name, err, c.want)
		}
	}
}

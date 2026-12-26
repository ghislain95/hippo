package promptev_test

import (
	"encoding/json"
	"fmt"
	"maps"
	"os"
	"path/filepath"
	"syscall"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/envelopetest"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/promptev"
)

// TestMain makes the test binary the child that copies an image, as in production.
func TestMain(m *testing.M) {
	if len(os.Args) > 1 && os.Args[1] == imagecopy.ChildCommand {
		// syscall.Exit: under -race, os.Exit(0) waits a second for the race detector.
		syscall.Exit(imagecopy.RunChild(os.Stdin, os.Stdout))
	}
	os.Exit(m.Run())
}

// object is a JSON object of a test, changed member by member.
type object map[string]any

func (o object) with(key string, value any) object {
	out := maps.Clone(o)
	out[key] = value
	return out
}

func (o object) without(key string) object {
	out := maps.Clone(o)
	delete(out, key)
	return out
}

func (o object) raw(t *testing.T) []byte {
	t.Helper()
	raw, err := json.Marshal(map[string]any(o))
	if err != nil {
		t.Fatal(err)
	}
	return raw
}

// linkInput and linkExpected are a valid link case, which tipAnswer passes, as redditInput is.
var (
	linkInput = object{
		"kind": "link", "url": "https://example.com/douche", "site_name": "Maison Claire", "title": "Détartrer une douche",
		"extraction": "full", "content": "Le vinaigre blanc chaud dissout le calcaire. Laisser agir 15 minutes.",
	}
	// redditInput is the link of an invented post of Reddit with its shared preview, preview.png.
	redditInput = object{
		"kind": "link", "url": "https://www.reddit.com/r/example/comments/abc1/heron_lantern/", "site_name": "Reddit · r/example",
		"title": "Heron lantern", "extraction": "fallback", "image": "preview.png",
	}
	linkExpected = object{
		"types": []string{"tip"}, "categories": []string{"Maison & quotidien › Ménage"}, "content_ok": true,
		"freshness": "timeless", "must_contain": []string{"VINAIGRE blanc"}, "must_not_contain": []string{"javel"},
		"max_output_tokens": 1000,
	}
)

// notedInput is linkInput with a capture note that leaves out, adds, and asks a search and a comparison.
var notedInput = linkInput.with("content", "Le vinaigre blanc chaud dissout le calcaire. Laisser agir 15 minutes. Le vinaigre de cidre sent moins fort.").
	with("user_note", "Sans le cidre. Nino en a un bidon de 5 litres. Cherche le prix du vinaigre et compare avec Parlotte.")

// writeCase writes the folder of a case, and files beside its two JSON files.
func writeCase(t *testing.T, folder, name string, input, expected object, files map[string][]byte) {
	t.Helper()
	dir := filepath.Join(folder, name)
	if err := os.MkdirAll(dir, 0o750); err != nil {
		t.Fatal(err)
	}
	all := map[string][]byte{}
	maps.Copy(all, files)
	if input != nil {
		all["input.json"] = input.raw(t)
	}
	if expected != nil {
		all["expected.json"] = expected.raw(t)
	}
	for file, content := range all {
		if err := os.WriteFile(filepath.Join(dir, file), content, 0o600); err != nil {
			t.Fatal(err)
		}
	}
}

// load loads the cases of folder.
func load(t *testing.T, folder string) []promptev.Case {
	t.Helper()
	cases, err := promptev.Load(folder)
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	return cases
}

// linkCases writes and loads one valid link case per name.
func linkCases(t *testing.T, names ...string) []promptev.Case {
	t.Helper()
	folder := t.TempDir()
	for _, name := range names {
		writeCase(t, folder, name, linkInput, linkExpected, nil)
	}
	return load(t, folder)
}

// tipAnswer is a valid classify_item input: a tip filed in Ménage, the 17th starting category.
func tipAnswer() object {
	return envelopetest.Filled(object{
		"type": object{"key": "tip"}, "category": object{"id": 17}, "tags": []string{"menage", "calcaire"},
		"title": "Détartrer une douche au vinaigre",
		"fiche": object{
			"template": "tip", "tip": "Le vinaigre blanc chaud dissout le calcaire.",
			"steps": []string{"Laisser agir **15 minutes**."}, "materials": []string{"Vinaigre blanc"}, "warnings": []string{},
		},
		"language": "fr", "freshness": "timeless", "content_ok": true, "content_issue": nil,
	})
}

// answered is the message that calls classify_item with in: 1 000 tokens in, 100 out.
func answered(t *testing.T, in object) analysis.Result {
	t.Helper()
	return analysis.Result{
		StopReason: "tool_use", ToolCalls: []analysis.ToolCall{{Name: "classify_item", Input: in.raw(t)}},
		Usage: analysis.Usage{Input: 1000, Output: 100},
	}
}

// ficheAsText is answer with its fiche written as a text, which goes on with the members of the answer
// named swallowed: the answer lacks them (RG-35).
func ficheAsText(t *testing.T, answer object, swallowed ...string) object {
	t.Helper()
	text := string(answer["fiche"].(object).raw(t))
	for _, name := range swallowed {
		value, err := json.Marshal(answer[name])
		if err != nil {
			t.Fatal(err)
		}
		text += fmt.Sprintf(", %q: %s", name, value)
		answer = answer.without(name)
	}
	return answer.with("fiche", text+"}")
}

// modelA and modelB are two models at 1 and 5, then 2 and 10 dollars per million tokens.
var (
	modelA = promptev.Model{Name: "model-a", Prices: analysis.Prices{InputPerMTok: 1, OutputPerMTok: 5}}
	modelB = promptev.Model{Name: "model-b", Prices: analysis.Prices{InputPerMTok: 2, OutputPerMTok: 10}}
)

// config plays cases on modelA, through service, with a cap no test reaches by accident.
func config(t *testing.T, service analysis.Analyzer) promptev.Config {
	t.Helper()
	p, err := prompt.Load()
	if err != nil {
		t.Fatal(err)
	}
	return promptev.Config{
		Analyzer: service, Models: []promptev.Model{modelA}, Prompt: p, MaxUSD: 10,
		CopierCommand: []string{os.Args[0], imagecopy.ChildCommand},
	}
}

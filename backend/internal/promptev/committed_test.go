package promptev_test

import (
	"context"
	"encoding/json"
	"maps"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/promptev"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// askedByThePrompt are the words that a fiche must hold because the prompt asks for them, whatever the
// input says: the mark of a doubtful quantity (reel-voice design D10), and the one of an amount only
// seen on screen (reel-images design D10).
var askedByThePrompt = []string{"à vérifier dans la vidéo", "vu à l'écran"}

// TestCommittedCases checks the fictional cases of the repository without any call: a case that
// cannot be played, or that expects what its own input does not hold, is found here, not during
// a paid run.
func TestCommittedCases(t *testing.T) {
	t.Parallel()
	cases := load(t, filepath.Join("..", "..", "testdata", "eval")) // fails when there is none

	ctx := context.Background()
	st := storetest.Open(t)
	types, err := st.ContentTypes(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var typeKeys []string
	for _, ct := range types {
		typeKeys = append(typeKeys, ct.Key)
	}
	// The paths of each tree the cases name.
	paths := map[string][]string{}
	for _, c := range cases {
		if _, ok := paths[c.Input.Tree]; ok {
			continue
		}
		tree, err := c.Tree()
		if err != nil {
			t.Fatal(err)
		}
		userID, err := st.CreateUserWithTree(ctx, "owner "+c.Input.Tree, "hash "+c.Input.Tree, tree)
		if err != nil {
			t.Fatal(err)
		}
		categories, err := st.Categories(ctx, userID)
		if err != nil {
			t.Fatal(err)
		}
		paths[c.Input.Tree] = slices.Collect(maps.Values(promptev.CategoryPaths(categories)))
	}

	for _, c := range cases {
		t.Run(c.Name, func(t *testing.T) {
			t.Parallel()
			for _, key := range c.Expected.Types {
				if !c.Expected.MayProposeType && !slices.Contains(typeKeys, key) {
					t.Errorf("types: %q is no starting type", key)
				}
			}
			for _, want := range c.Expected.Categories {
				if !slices.Contains(paths[c.Input.Tree], want) && !c.Expected.MayProposeCategory {
					t.Errorf("categories: %q is no category of its tree", want)
				}
			}
			for _, parent := range c.Expected.ProposedUnder {
				if !slices.Contains(paths[c.Input.Tree], parent) {
					t.Errorf("proposed_under: %q is no category of its tree", parent)
				}
			}
			if c.Input.Kind != "image" {
				source := strings.Join([]string{c.Input.URL, c.Input.SiteName, c.Input.Title, c.Input.Content, c.Input.Transcript, c.Input.ScreenText, c.Input.ScreenShown, c.Input.UserNote}, "\n")
				for _, text := range c.Expected.MustContain {
					if slices.Contains(askedByThePrompt, text) {
						continue
					}
					if !strings.Contains(strings.ToLower(source), strings.ToLower(text)) {
						t.Errorf("must_contain: %q is not in the input", text)
					}
				}
				for _, code := range c.Expected.CodeVerbatim {
					if !strings.Contains(source, code) {
						t.Errorf("code_verbatim: %q is not in the input", code)
					}
				}
			}
			run := play(t, nil, []promptev.Case{c}, func(cfg *promptev.Config) { cfg.DryRun, cfg.Analyzer = true, nil })
			if len(run.Results) != 1 || run.Results[0].Outcome != promptev.OutcomeEstimated {
				t.Errorf("the request of the case is not built: %+v", run)
			}
		})
	}
}

// TestCommittedScreenBeforeVoice: when the voice and the screen disagree, the figure of the screen comes
// first (RG-107), so case 59 refuses a fiche that puts the voice first, however it is written.
func TestCommittedScreenBeforeVoice(t *testing.T) {
	t.Parallel()
	cases := load(t, filepath.Join("..", "..", "testdata", "eval"))
	at := slices.IndexFunc(cases, func(c promptev.Case) bool { return c.Name == "59-reel-screen-voice-disagree" })
	if at < 0 {
		t.Fatal("no case 59")
	}
	for text, refused := range map[string]bool{
		"Four à 180 °C (la voix dit 200 degrés), à vérifier dans la vidéo":           false,
		"Four à 180 °C (vu à l'écran, la voix dit 200 °C), à vérifier dans la vidéo": false,
		"Four à 200 °C (180 °C à l'écran), à vérifier dans la vidéo":                 true,
		"Four à 200 degrés (180 °C à l'écran), à vérifier dans la vidéo":             true,
		"Four à 200 degrés (l'écran dit 180 °C), à vérifier dans la vidéo":           true,
	} {
		fiche, err := json.Marshal(map[string]string{"template": "tip", "tip": text})
		if err != nil {
			t.Fatal(err)
		}
		failures := promptev.Check(cases[at].Expected, promptev.Answer{TypeKey: "tip", CategoryPath: "Cuisine", Fiche: fiche})
		if got := slices.ContainsFunc(failures, func(f promptev.Failure) bool { return f.Check == "texte interdit présent" }); got != refused {
			t.Errorf("%q: refused %v, want %v", text, got, refused)
		}
	}
}

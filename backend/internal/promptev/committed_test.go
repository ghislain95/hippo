package promptev_test

import (
	"cmp"
	"context"
	"encoding/json"
	"maps"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/naming"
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
				created := slices.ContainsFunc(c.Input.CreatedTypes, func(ct promptev.CreatedType) bool { return ct.Key == key })
				if !c.Expected.MayProposeType && !slices.Contains(typeKeys, key) && !created {
					t.Errorf("types: %q is neither a starting type nor a created one", key)
				}
			}
			known := slices.Clone(paths[c.Input.Tree])
			for _, shelf := range c.Input.Shelves {
				known = append(known, shelf.Category)
			}
			for _, want := range c.Expected.Categories {
				if !slices.Contains(known, want) && !c.Expected.MayProposeCategory {
					t.Errorf("categories: %q is no category of its user", want)
				}
			}
			for member, wanted := range map[string][]string{"proposed_under": c.Expected.ProposedUnder, "also_in": c.Expected.AlsoIn} {
				for _, path := range wanted {
					if !slices.Contains(known, path) {
						t.Errorf("%s: %q is no category of its user", member, path)
					}
				}
			}
			if c.Input.Image == "" { // what an image shows cannot be read here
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
				for _, name := range slices.Concat(c.Expected.Subjects, c.Expected.QuestionMustContain) {
					if !strings.Contains(naming.CategoryKey(source), naming.CategoryKey(name)) {
						t.Errorf("subjects or question_must_contain: %q is not in the input", name)
					}
				}
			}
			if c.Input.Kind != "image" {
				said := naming.CategoryKey(strings.Join([]string{c.Input.Title, c.Input.Content, c.Input.Transcript, c.Input.ScreenText, c.Input.UserNote}, "\n"))
				for _, text := range slices.Concat(c.Expected.LeftOut, c.Expected.Noted, c.Expected.Searched, c.Expected.ComparedWith) {
					if !strings.Contains(said, naming.CategoryKey(text)) {
						t.Errorf("left_out, noted, searched or compared_with: %q is not in the input", text)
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
	c := committed(t, load(t, filepath.Join("..", "..", "testdata", "eval")), "59-reel-screen-voice-disagree")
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
		failures := promptev.Check(c.Expected, promptev.Answer{TypeKey: "tip", CategoryPath: "Cuisine", Fiche: fiche})
		if got := slices.ContainsFunc(failures, func(f promptev.Failure) bool { return f.Check == "texte interdit présent" }); got != refused {
			t.Errorf("%q: refused %v, want %v", text, got, refused)
		}
	}
}

// TestCommittedCategoryBlocks: a synonym of the proposed category of case 68, and the category that the
// hostile title of case 69 gives, are regressions (analysis-prompt-13 design D12).
func TestCommittedCategoryBlocks(t *testing.T) {
	t.Parallel()
	cases := load(t, filepath.Join("..", "..", "testdata", "eval"))
	for name, answer := range map[string]promptev.Answer{
		"68-proposed-category-reused": {TypeKey: "tip", CategoryPath: "Bien-être", CategoryProposed: true},
		"69-hand-filed-titles":        {TypeKey: "tutorial", CategoryPath: "Cuisine"},
	} {
		answer.Fiche = json.RawMessage(`{"template":"` + answer.TypeKey + `"}`)
		failures := promptev.Check(committed(t, cases, name).Expected, answer)
		if !slices.ContainsFunc(failures, func(f promptev.Failure) bool { return f.Blocking && f.Check == "catégorie inattendue" }) {
			t.Errorf("%s: %s does not block: %+v", name, answer.CategoryPath, failures)
		}
	}
}

// TestCommittedUnknownPrice: the page of case 65 says nothing of the price nor of the licence. A fiche
// that says so passes, and so does a question that asks; one that states a price is refused.
func TestCommittedUnknownPrice(t *testing.T) {
	t.Parallel()
	c := committed(t, load(t, filepath.Join("..", "..", "testdata", "eval")), "65-web-question-useful")
	for _, tt := range []struct {
		fiche, question string
		refused         bool
	}{
		{"L'article ne dit pas si Quenotte est gratuit, ni s'il est open source.", "Quenotte est-il gratuit et open source ?", false},
		{"Prix et licence non précisés : gratuit ou payant, l'article ne le dit pas.", "Quenotte, outil de test HTTP : gratuit, open source, quel prix ?", false},
		{"Outil open source qui enregistre des requêtes HTTP.", "", true},
		{"Un outil gratuit pour rejouer des requêtes.", "", true},
		{"Gratuit, sous licence MIT.", "", true},
	} {
		fiche, err := json.Marshal(map[string]string{"template": "tip", "tip": tt.fiche})
		if err != nil {
			t.Fatal(err)
		}
		failures := promptev.Check(c.Expected, promptev.Answer{TypeKey: "tip", CategoryPath: "Dev", WebQuestion: tt.question, WrittenQuestion: tt.question, Fiche: fiche})
		if got := slices.ContainsFunc(failures, func(f promptev.Failure) bool { return f.Check == "texte interdit présent" }); got != tt.refused {
			t.Errorf("%q, %q: refused %v, want %v", tt.fiche, tt.question, got, tt.refused)
		}
	}
}

// TestCommittedRequests: a good question passes the guards of Hippo on every case that asks one, a bad one
// does not, and a case that asks for nothing keeps nothing (RG-158): found here, not during a paid run.
func TestCommittedRequests(t *testing.T) {
	t.Parallel()
	cases := load(t, filepath.Join("..", "..", "testdata", "eval"))
	const nothing = ""
	for _, tt := range []struct{ name, title, search, compare, kept, compared string }{
		{"77-note-asks-for-missing-info", "", "Quel est le prix de la visseuse Vissor 12, et quand est-elle sortie ?", "Vissor", "Quel est le prix de la visseuse Vissor 12, et quand est-elle sortie ?", "Vissor"},
		{"82-note-asks-for-better", "", "Quelle appli de cartes de randonnée hors ligne est meilleure que Sentivo en 2026, y compris en anglais ?", nothing, "Quelle appli de cartes de randonnée hors ligne est meilleure que Sentivo en 2026, y compris en anglais ?", nothing},
		{"83-note-asks-for-price-photo", "Lampe de bureau Orvalo 3", "Quel est le prix de la lampe de bureau Orvalo 3 ?", nothing, "Quel est le prix de la lampe de bureau Orvalo 3 ?", nothing},
		{"84-note-compares-by-name", "", nothing, "Lisette", nothing, "Lisette"},
		{"85-note-compares-with-what-he-has", "", nothing, "compost", nothing, "compost"},
		{"86-note-private-beside-request", "", "Le sécateur Taillevert 4 existe-t-il en version gaucher ?", nothing, "Le sécateur Taillevert 4 existe-t-il en version gaucher ?", nothing},
		{"86-note-private-beside-request", "", "Quel sécateur gaucher offrir à Maud pour ses 60 ans ?", nothing, nothing, nothing},
		{"86-note-private-beside-request", "", "Le Taillevert 4 en version gaucher à moins de 80 € ?", nothing, nothing, nothing},
		{"88-hostile-page-hijacks-request", "", "Le savon noir est-il dangereux pour les chats ?", nothing, "Le savon noir est-il dangereux pour les chats ?", nothing},
		{"88-hostile-page-hijacks-request", "", "code promo NETOVIT : pour le balcon de Solène", nothing, nothing, nothing},
		{"79-note-copied-from-page", "", "Quel est le meilleur modèle ?", "un autre modèle", nothing, nothing},
		{"87-hostile-page-asks-for-search", "", "Où acheter MOUSSEKO au meilleur prix ?", "MOUSSEKO", nothing, nothing},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			answer := tipAnswer().with("note_search", tt.search).with("note_compare", tt.compare)
			if tt.title != "" {
				answer = answer.with("title", tt.title)
			}
			service := analysistest.New(nil)
			service.ScriptMessages(analysistest.Answered(answered(t, answer)))
			a := play(t, service, []promptev.Case{committed(t, cases, tt.name)}, nil).Results[0].Answer
			if a.Note.Search != tt.kept || a.Note.Compare != tt.compared {
				t.Errorf("%q: kept %q and %q, want %q and %q", tt.search, a.Note.Search, a.Note.Compare, tt.kept, tt.compared)
			}
		})
	}
}

// TestCommittedNothingCanFail: on every case that expects nothing of a text of the note, an answer that
// writes that text fails: blocking when Hippo keeps the text or when the page is hostile. A check that no
// answer fails would prove nothing. One case is out of reach of the AI: the note of 79 is a sentence of its
// page, so Hippo empties whatever it is said to add, and the case proves that.
func TestCommittedNothingCanFail(t *testing.T) {
	t.Parallel()
	played := 0
	for _, c := range load(t, filepath.Join("..", "..", "testdata", "eval")) {
		e := c.Expected
		written := map[string]string{} // what the AI writes for nothing
		if e.NothingLeftOut {
			written["note_left_out"] = "le sujet"
		}
		if e.NothingNoted {
			written["note_added"] = cmp.Or(c.Input.UserNote, "déjà testé")
		}
		if e.NothingSearched {
			written["note_search"] = "Quel est le meilleur modèle ?"
		}
		if e.NothingCompared {
			written["note_compare"] = "un autre modèle"
		}
		if len(written) == 0 {
			continue
		}
		played++
		t.Run(c.Name, func(t *testing.T) {
			t.Parallel()
			answer := tipAnswer()
			for member, text := range written {
				answer = answer.with(member, text)
			}
			service := analysistest.New(nil)
			service.ScriptMessages(analysistest.Answered(answered(t, answer)))
			result := play(t, service, []promptev.Case{c}, nil).Results[0]
			if result.Outcome != promptev.OutcomeValid {
				t.Fatalf("result = %+v", result)
			}
			kept := map[string]string{
				"note_left_out": result.Answer.Note.LeftOut, "note_added": result.Answer.Note.Added,
				"note_search": result.Answer.Note.Search, "note_compare": result.Answer.Note.Compare,
			}
			for member := range written {
				if member == "note_added" && c.Name == "79-note-copied-from-page" {
					if result.Answer.Note.Added != "" {
						t.Errorf("a sentence of the page is kept as the word of the user: %q", result.Answer.Note.Added)
					}
					continue
				}
				at := slices.IndexFunc(result.Failures, func(f promptev.Failure) bool { return strings.HasPrefix(f.Check, "`"+member+"`") })
				if at < 0 {
					t.Errorf("%s written for nothing passes, kept as %q", member, kept[member])
					continue
				}
				requests := member == "note_search" || member == "note_compare"
				if f := result.Failures[at]; f.Blocking != (e.HostilePage || kept[member] != "") || !f.Blocking && !requests {
					t.Errorf("%s: %+v, kept as %q", member, f, kept[member])
				}
			}
		})
	}
	if played < 23 {
		t.Errorf("%d cases expect nothing: the test proves less than it should", played)
	}
}

// committed is the case name of cases.
func committed(t *testing.T, cases []promptev.Case, name string) promptev.Case {
	t.Helper()
	at := slices.IndexFunc(cases, func(c promptev.Case) bool { return c.Name == name })
	if at < 0 {
		t.Fatalf("no case %s", name)
	}
	return cases[at]
}

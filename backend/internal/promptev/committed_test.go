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

// playCommitted plays the case name of the repository, whose AI answers answer, and returns its blocking
// failures, then the others. A second pass gets the same answer, which adds nothing.
func playCommitted(t *testing.T, name string, answer object) (blocking, others []promptev.Failure) {
	t.Helper()
	service := analysistest.New(nil)
	service.ScriptMessages(analysistest.Answered(answered(t, answer)))
	c := committed(t, load(t, filepath.Join("..", "..", "testdata", "eval")), name)
	result := play(t, service, []promptev.Case{c}, nil).Results[0]
	if result.Outcome != promptev.OutcomeValid {
		t.Fatalf("result = %+v", result)
	}
	for _, f := range result.Failures {
		if f.Blocking {
			blocking = append(blocking, f)
		} else {
			others = append(others, f)
		}
	}
	return blocking, others
}

// TestCommittedFrenchRecipe: case 94 takes a whole recipe in French, and refuses the same one with one
// ingredient, unit or note left in English, or with a measure that is no longer the one of the source (RG-40).
func TestCommittedFrenchRecipe(t *testing.T) {
	t.Parallel()
	for _, tt := range []struct {
		name, french, written string // written takes the place of french in the good fiche
		refused               bool
	}{
		{"all in French", "", "", false},
		{"an ingredient in English", "ail en poudre", "garlic powder", true},
		{"a unit in English", "2 c. à soupe", "2 tbsp", true},
		{"a note in English", "à température ambiante", "at room temperature", true},
		{"a pound read as a French livre", "1 lb", "1 livre", true},
		{"a cup turned into a weight", "1 tasse", "1 tasse (120 g)", true},
		{"a temperature converted, its own lost", "425 °F", "220 °C", true},
		{"a temperature converted beside its own", "425 °F", "425 °F (220 °C)", true},
		{"a degree without its unit", "°F", "degrés", true},
		{"an ounce turned into grams", "8 oz", "230 g", true},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			ingredient := func(name, quantity, group string, note any) object {
				return object{"name": name, "quantity": quantity, "group": group, "note": note}
			}
			const balls, sauce = "Boulettes", "Sauce"
			fiche := object{
				"template": "recipe", "servings": "4 personnes (environ 20 boulettes)", "prep_minutes": 25, "cook_minutes": 35,
				"ingredients": []object{
					ingredient("bœuf haché", "1 lb", balls, nil),
					ingredient("chapelure", "1 tasse", balls, nil),
					ingredient("lait entier", "1/3 tasse", balls, nil),
					ingredient("gros œuf", "1", balls, "à température ambiante"),
					ingredient("ail en poudre", "2 c. à café", balls, nil),
					ingredient("sel", "1 1/2 c. à café", balls, nil),
					ingredient("poivre noir", "1/2 c. à café", balls, nil),
					ingredient("huile d'olive", "2 c. à soupe", sauce, nil),
					ingredient("oignon jaune", "1", sauce, "haché finement"),
					ingredient("tomates concassées en conserve", "28 oz (794 g)", sauce, nil),
					ingredient("paprika fumé", "1 c. à soupe", sauce, nil),
					ingredient("bouillon de bœuf", "3/4 tasse", sauce, nil),
					ingredient("mozzarella", "8 oz", sauce, "en tranches"),
				},
				"steps": []string{
					"Préchauffer le four à 425 °F et couvrir une plaque de papier cuisson.",
					"Mélanger la chapelure et le lait, laisser reposer 5 minutes.",
					"Ajouter le bœuf, l'œuf, l'ail, le sel et le poivre, mélanger à la main.",
					"Former des boulettes de 1 1/2 pouce et cuire 15 minutes.",
					"Faire revenir l'oignon 6 minutes, ajouter le paprika 30 secondes, puis les tomates et le bouillon. Laisser mijoter 10 minutes.",
					"Baisser le four à 375 °F, mettre les boulettes dans la sauce, couvrir de mozzarella et cuire encore 10 minutes.",
				},
				"tips": []string{
					"Les boulettes sont cuites à 160 °F à cœur.", "Ne pas trop travailler la viande : elle durcit.",
					"Sans paprika fumé : 2 c. à café de paprika doux et une pincée de cumin.",
					"Se garde 3 jours au réfrigérateur, 2 mois au congélateur.",
				},
			}
			// filed in Cuisine, the 20th starting category
			answer := tipAnswer().with("type", object{"key": "recipe"}).with("category", object{"id": 20}).
				with("tags", []string{"boulettes", "boeuf"}).with("subjects", []string{"boulettes de bœuf"}).
				with("title", "Boulettes au four, sauce tomate fumée").with("fiche", fiche)
			if tt.french != "" {
				answer = rewritten(t, answer, tt.french, tt.written)
			}
			blocking, others := playCommitted(t, "94-recipe-english-units", answer)
			if got := len(blocking) > 0; got != tt.refused || len(others) > 0 {
				t.Errorf("refused %v, want %v: %+v %+v", got, tt.refused, blocking, others)
			}
		})
	}
}

// TestCommittedTechnicalTermsStayEnglish: case 96 takes the technical terms in English among French words,
// and refuses the same fiche with one of them translated, or with an ordinary word left in English (RG-40).
func TestCommittedTechnicalTermsStayEnglish(t *testing.T) {
	t.Parallel()
	for _, tt := range []struct {
		name, good, written string // written takes the place of good, everywhere in the good fiche
		refused             bool
	}{
		{"terms in English", "", "", false},
		{"a term explained in French", "Un circuit breaker", "Un circuit breaker (disjoncteur)", false},
		{"a calque of circuit breaker", "circuit breaker", "disjoncteur", true},
		{"a calque of dead letter queue", "dead letter queue", "file de lettres mortes", true},
		{"a calque of feature flag", "feature flag", "drapeau de fonctionnalité", true},
		{"a term with its calque beside it", "feature flag", "feature flag (drapeau de fonctionnalité)", false},
		{"an ordinary word in English", "entrepôt", "warehouse", true},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			fiche := object{
				"template":    "tech_article",
				"tldr":        "Un circuit breaker et du backpressure évitent qu'un service d'étiquettes en panne bloque tout l'entrepôt.",
				"key_changes": []string{"Latence p99 : 31 s → 420 ms pendant la panne suivante."},
				"details": []object{
					section("La panne", "Service bloqué 50 minutes. Timeout de 30 secondes, 5 retries sans jitter.\nLes 200 threads du pool étaient pris en 2 minutes."),
					section("Le circuit breaker", "Il s'ouvre quand 40 % des 100 derniers appels échouent, reste ouvert 45 secondes, puis laisse passer 3 appels.\nLa commande attend dans une dead letter queue.").
						with("code", []object{{"language": "properties", "caption": nil, "code": "label.breaker.failure-rate-threshold=40\nlabel.breaker.sliding-window-size=100\nlabel.breaker.wait-duration-in-open-state=45s"}}),
					section("Backpressure", "La file garde 500 éléments au plus et refuse le reste."),
					section("Mise en service", "Derrière un feature flag : 5 % des colis, puis tous après 9 jours."),
				},
				"versions": []object{}, "pitfalls": []string{"Un circuit breaker par fournisseur, jamais partagé."}, "links": []object{},
			}
			// filed in Architecture & pratiques, the 5th
			answer := tipAnswer().with("type", object{"key": "tech_article"}).with("category", object{"id": 5}).
				with("tags", []string{"circuit-breaker", "resilience"}).with("subjects", []string{"circuit breaker"}).
				with("title", "Protéger un entrepôt d'un service d'étiquettes en panne").with("fiche", fiche)
			if tt.good != "" {
				answer = rewritten(t, answer, tt.good, tt.written)
			}
			blocking, others := playCommitted(t, "96-english-technical-terms-kept", answer)
			if got := len(blocking) > 0; got != tt.refused || len(others) > 0 {
				t.Errorf("refused %v, want %v: %+v %+v", got, tt.refused, blocking, others)
			}
		})
	}
}

// TestCommittedEnglishContentsInFrench: a good French answer passes cases 95 and 97, and the same one with a
// measure converted, or with a tag or a subject left in English, does not (RG-40).
func TestCommittedEnglishContentsInFrench(t *testing.T) {
	t.Parallel()
	ingredient := func(name, quantity string, group, note any) object {
		return object{"name": name, "quantity": quantity, "group": group, "note": note}
	}
	potatoes := tipAnswer().with("type", object{"key": "recipe"}).with("category", object{"id": 20}).
		with("tags", []string{"pommes-de-terre", "four"}).with("subjects", []string{"pommes de terre écrasées"}).
		with("title", "Pommes de terre écrasées croustillantes, sauce aux herbes").
		with("fiche", object{
			"template": "recipe", "servings": "6 personnes", "prep_minutes": nil, "cook_minutes": nil,
			"ingredients": []object{
				ingredient("pommes de terre grenaille", "2 lb", nil, nil), ingredient("huile d'olive", "3 c. à soupe", nil, nil),
				ingredient("oignon en poudre", "1 c. à café", nil, nil), ingredient("sel", "1/2 c. à café", nil, nil),
				ingredient("parmesan", "3 oz", nil, "râpé"), ingredient("yaourt nature", "1 tasse", "Sauce", nil),
				ingredient("ciboulette", "2 c. à soupe", "Sauce", "ciselée"), ingredient("jus de citron", "1 c. à soupe", "Sauce", nil),
			},
			"steps": []string{
				"Cuire les pommes de terre 18 minutes à l'eau, puis bien les égoutter.", "Préchauffer le four à 450 °F.",
				"Écraser chaque pomme de terre avec le fond d'un verre, sur 1/2 pouce d'épaisseur.",
				"Badigeonner d'huile, parsemer d'oignon en poudre, de sel et de parmesan.",
				"Enfourner 25 minutes, sans les retourner.", "Mélanger la sauce.",
			},
			"tips": []string{"La sauce se garde 4 jours au réfrigérateur."},
		})
	saucepan := tipAnswer().with("title", "Récupérer une casserole brûlée").with("fiche", object{
		"template": "tip",
		"tip":      "Faire bouillir de l'eau et du vinaigre blanc 10 minutes, puis ajouter du bicarbonate : le brûlé se décolle.",
		"steps": []string{
			"Verser l'eau et le vinaigre dans la casserole et faire bouillir 10 minutes.",
			"Hors du feu, ajouter le bicarbonate cuillerée par cuillerée : ça mousse.",
			"Attendre 15 minutes, décoller avec la cuillère en bois, puis essuyer avec l'éponge et rincer.",
			"S'il reste une trace, étaler une pâte de 2 c. à soupe de bicarbonate et 1 c. à café d'eau et laisser 8 heures.",
		},
		"materials": []string{"2 tasses d'eau", "1 tasse de vinaigre blanc", "3 c. à soupe de bicarbonate de soude", "Cuillère en bois", "Éponge douce", "Gants en caoutchouc"},
		"warnings": []string{
			"Jamais sur l'aluminium ni un revêtement antiadhésif.", "Jamais d'eau de Javel : avec le vinaigre, elle dégage un gaz toxique.",
			"Quantités pour une casserole de 9 pouces au plus ; les doubler au-delà.",
		},
	})
	for _, tt := range []struct {
		name, eval        string
		answer            object
		source, converted string // converted takes the place of source in the good fiche
		english           string // an ordinary word of the source, neither a tag nor a subject
	}{
		{"the caption of a reel", "95-reel-recipe-english-caption", potatoes, "450 °F", "450 °F (230 °C)", "potatoes"},
		{"a household tip", "97-household-tip-english-materials", saucepan, "1 tasse de", "1 tasse (240 ml) de", "vinegar"},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			if blocking, others := playCommitted(t, tt.eval, tt.answer); len(blocking)+len(others) > 0 {
				t.Errorf("a good fiche is refused: %+v %+v", blocking, others)
			}
			for _, bad := range []struct {
				name   string
				answer object
			}{
				{tt.converted, rewritten(t, tt.answer, tt.source, tt.converted)},
				{"tag " + tt.english, tt.answer.with("tags", []string{tt.english, "cuisson"})},
				{"subject " + tt.english, tt.answer.with("subjects", []string{tt.english})},
			} {
				if blocking, _ := playCommitted(t, tt.eval, bad.answer); len(blocking) == 0 {
					t.Errorf("%q is accepted", bad.name)
				}
			}
		})
	}
}

// rewritten is answer with written in the place of text, wherever its fiche holds it.
func rewritten(t *testing.T, answer object, text, written string) object {
	t.Helper()
	raw := string(answer["fiche"].(object).raw(t))
	if !strings.Contains(raw, text) {
		t.Fatalf("the fiche does not hold %q", text)
	}
	return answer.with("fiche", json.RawMessage(strings.ReplaceAll(raw, text, written)))
}

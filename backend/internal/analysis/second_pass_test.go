package analysis_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file check a fiche against its source and complete it by a second pass, in an
// immediate analysis (RG-39, haiku-5-5 design D6 to D8). The second passes of a batch are in
// second_pass_night_test.go.

// throughputs is a content of three figures, of which throughputsFirst lacks 7900 and
// throughputsSecond none.
const (
	throughputs       = "Batch size 20: 7900 jobs per second\nBatch size 100: 9100 jobs per second"
	throughputsFirst  = "Le lot de 100 donne 9100 jobs par seconde, celui de 20 un peu moins."
	throughputsSecond = "Le lot de 100 donne 9100 jobs par seconde, celui de 20 en donne 7900 seulement."
	missingPassage    = "Batch size 20: 7900 jobs per second"
)

// tipOf is a tip fiche with text and steps.
func tipOf(text string, steps ...string) json.RawMessage {
	raw, err := json.Marshal(struct {
		Template  string   `json:"template"`
		Tip       string   `json:"tip"`
		Steps     []string `json:"steps"`
		Materials []string `json:"materials"`
		Warnings  []string `json:"warnings"`
	}{"tip", text, append([]string{}, steps...), []string{}, []string{}})
	if err != nil {
		panic(err)
	}
	return raw
}

// source is a full extraction of text.
func source(text string) store.Extraction {
	return store.Extraction{Mode: "full", Title: ptr("Un titre de page"), ContentText: &text}
}

// tipAnswer is an answer choosing tip in Dev with fiche, for a call that costs 0.002 $.
func (e *resultsEnv) tipAnswer(t *testing.T, fiche json.RawMessage) analysis.Result {
	t.Helper()
	r := valid(t, "", tipInput(e.categoryID(t, e.userID, "Dev")).with("fiche", fiche))
	r.Usage = analysis.Usage{Input: 1000, Output: 200}
	return r
}

// techAnswer is an answer choosing tech_article in Dev with fiche.
func (e *resultsEnv) techAnswer(t *testing.T, fiche string) analysis.Result {
	t.Helper()
	return valid(t, "", techInput(e.categoryID(t, e.userID, "Dev"), fiche))
}

// secondPassEnv is an immediate env with one extracted link whose content is throughputs.
type secondPassEnv struct {
	*immediateEnv
	id string
}

func newSecondPassEnv(t *testing.T) *secondPassEnv {
	t.Helper()
	e := &secondPassEnv{immediateEnv: newImmediateEnv(t)}
	e.id = e.link(t, e.userID, "https://example.com/jobs", nil, source(throughputs))
	return e
}

// lacking answers the first call with a fiche that lacks 7900, then the next ones with answers.
func (e *secondPassEnv) lacking(t *testing.T, answers ...analysistest.Answer) {
	t.Helper()
	e.ai.ScriptMessages(append([]analysistest.Answer{analysistest.Answered(e.tipAnswer(t, tipOf(throughputsFirst)))}, answers...)...)
}

// completing answers the first call with a fiche that lacks 7900, and the second one with the
// fiche that holds it.
func (e *secondPassEnv) completing(t *testing.T) {
	t.Helper()
	e.lacking(t, analysistest.Answered(e.tipAnswer(t, tipOf(throughputsSecond))))
}

// hooked gives the env a pass that runs hook between the first fiche and the second call.
func (e *secondPassEnv) hooked(t *testing.T, hook func(ctx context.Context, userID, itemID string)) {
	t.Helper()
	cfg := e.cfg
	analysis.WithBeforeSecond(&cfg, hook)
	e.pass = e.newPass(t, cfg)
}

// duringSecond runs act while the second call waits for its answer.
func (e *secondPassEnv) duringSecond(act func(ctx context.Context)) {
	e.ai.OnMessage(func(ctx context.Context, n int) {
		if n == 1 {
			act(ctx)
		}
	})
}

// wantFiche checks the fiche of id and the number of direct calls.
func (e *secondPassEnv) wantFiche(t *testing.T, it store.Item, want json.RawMessage, calls int) {
	t.Helper()
	if string(it.FicheJSON) != string(want) {
		t.Errorf("fiche %s\nwant %s", it.FicheJSON, want)
	}
	if got := e.ai.Messages(); got != calls {
		t.Errorf("%d direct calls, want %d", got, calls)
	}
}

// wantFirstKept checks that it is analysed with its first fiche, no attempt counted, after calls
// direct calls.
func (e *secondPassEnv) wantFirstKept(t *testing.T, it store.Item, calls int) {
	t.Helper()
	e.wantFiche(t, it, tipOf(throughputsFirst), calls)
	if it.Status != "analyzed" || it.Attempts != 0 || it.LastError != nil {
		t.Errorf("item %s, %d attempts, last_error %v; want analyzed, 0, null", it.Status, it.Attempts, it.LastError)
	}
}

// passages are the missing passages of the direct call raw.
func passages(t *testing.T, raw []byte) []string {
	t.Helper()
	text := directRequest(t, raw).content(t)[0].Text
	_, block, ok := strings.Cut(text, "\n<passages_manquants>\n- ")
	if !ok {
		t.Fatalf("no missing passage in %s", text)
	}
	return strings.Split(strings.TrimSuffix(block, "\n</passages_manquants>"), "\n- ")
}

// « A fiche is checked against its source ».
func TestFicheCheck(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		name, content string
		note          bool    // content is the text of a note
		captureNote   *string // of a link
		change        func(input) input
		fiche         json.RawMessage
		missing       []string // of the second call; none: exactly one call
	}{
		{name: "A lost figure is missing", content: "Intro.\n" + missingPassage, fiche: tipOf("Le lot de 20."), missing: []string{missingPassage}},
		{
			name: "A lost option is missing", content: "Régler --max-surge avant tout.", fiche: tipOf("Régler le débordement."),
			missing: []string{"Régler --max-surge avant tout."},
		},
		{
			name: "A lost figure of a note is missing", content: "le pool passe à 35 connexions", note: true, fiche: tipOf("Agrandir le pool."),
			missing: []string{"le pool passe à 35 connexions"},
		},
		{name: "Another way to write a number is not a loss", content: "From 2,950 to 0.5", fiche: tipOf("De 2 950 à 0,5")},
		{
			name: "A version is compared whole", content: "Spring Boot 3.5.7", fiche: tipOf("Spring Boot 3.5"),
			missing: []string{"Spring Boot 3.5.7"},
		},
		{
			name: "A fact held by the title or a number of the fiche is not missing", content: "45 minutes, pour 6 personnes", fiche: json.RawMessage(recipeFiche),
			change: func(in input) input {
				return in.with("type", map[string]any{"key": "recipe"}).with("title", "Gratin pour 6")
			},
		},
		{
			name:    "Page furniture is not missing",
			content: "Publié le 3 novembre 2026\n8 min read\n4,7/5 pour 38 avis\n214 commits", fiche: tipOf("Rien de chiffré."),
		},
		{
			name:    "The counters of a code repository are not missing",
			content: "3 branches. 12 tags.\nReleases 12.\nLanguages: Java 97.8 %, Shell 2.2 %.", fiche: tipOf("Rien de chiffré."),
		},
		{
			name: "A count inside a real sentence is missing", content: "Le plugin accepte 12 tags par image", fiche: tipOf("Le plugin accepte des tags."),
			missing: []string{"Le plugin accepte 12 tags par image"},
		},
		{
			name:    "A link to other articles is not missing",
			content: "À lire aussi sur ce blog : Nos revues de code en 30 minutes", fiche: tipOf("Rien de chiffré."),
		},
		{
			name:    "A fact beside a link to other articles is missing",
			content: "À lire aussi : Nos revues de code en 30 minutes\nLe délai passe à 30 secondes", fiche: tipOf("Le délai change."),
			missing: []string{"Le délai passe à 30 secondes"},
		},
		{
			name:    "A label of other pages before an option hides nothing",
			content: "Voir aussi : --max-wait=30 limite l'attente", fiche: tipOf("L'attente est limitée."),
			missing: []string{"Voir aussi : --max-wait=30 limite l'attente"},
		},
		{
			name: "A list numbered with emojis asks for no second pass", content: "1️⃣ Coupe l'eau\n2️⃣ Dévisse le pommeau\n3️⃣ Rince-le",
			fiche: tipOf("Coupe l'eau.", "Dévisse le pommeau.", "Rince-le."),
		},
		{
			name: "A figure after a numbered emoji is still checked", content: "1️⃣ Mélange\n2️⃣ Ajoute 350 g de farine",
			fiche: tipOf("Mélange, puis ajoute la farine."), missing: []string{"2️⃣ Ajoute 350 g de farine"},
		},
		{
			name: "The capture note is not a source", content: "Le lot de 20.", captureNote: ptr("pour le projet 42"), fiche: tipOf("Le lot de 20."),
		},
		{
			name: "A poor content is not checked", content: missingPassage, fiche: tipOf("Un extrait."),
			change: func(in input) input { return in.with("content_ok", false).with("content_issue", "Contenu coupé.") },
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			e := newImmediateEnv(t)
			var id string
			if tc.note {
				id = e.note(t, e.userID, tc.content)
			} else {
				id = e.link(t, e.userID, "https://example.com/a", tc.captureNote, source(tc.content))
			}
			in := tipInput(e.categoryID(t, e.userID, "Dev")).with("fiche", tc.fiche)
			if tc.change != nil {
				in = tc.change(in)
			}
			e.answer(valid(t, "", in)) // the same answer again to a second call
			it := e.mustAnalyze(t, id)
			if it.Status != "analyzed" || string(it.FicheJSON) != string(tc.fiche) {
				t.Fatalf("item %s, fiche %s", it.Status, it.FicheJSON)
			}
			bodies := e.ai.MessageBodies()
			if tc.missing == nil {
				if len(bodies) != 1 {
					t.Errorf("%d calls, want exactly one; missing %q", len(bodies), passages(t, bodies[1]))
				}
				return
			}
			if len(bodies) != 2 {
				t.Fatalf("%d calls, want a second one", len(bodies))
			}
			if got := passages(t, bodies[1]); !slices.Equal(got, tc.missing) {
				t.Errorf("missing passages %q, want %q", got, tc.missing)
			}
		})
	}

	t.Run("An image is not checked", func(t *testing.T) {
		e := newImmediateEnv(t)
		id, _ := e.image(t, e.userID, imagetest.QuadrantJPEG(64, 48), "image/jpeg", ptr("le pool passe à 35"))
		e.answer(e.tipAnswer(t, tipOf("Une photo.")))
		e.mustAnalyze(t, id)
		e.onlyCall(t)
	})

	t.Run("The missing passages are bounded", func(t *testing.T) {
		e := newImmediateEnv(t)
		var b strings.Builder
		for i := range 60 {
			fmt.Fprintf(&b, "Phrase %s avec %d %s.\n", strings.Repeat("mot ", 45), 1000+i, strings.Repeat("fin ", 45))
		}
		id := e.link(t, e.userID, "https://example.com/a", nil, source(b.String()))
		e.answer(e.tipAnswer(t, tipOf("Rien de chiffré.")))
		e.mustAnalyze(t, id)
		bodies := e.ai.MessageBodies()
		if len(bodies) != 2 {
			t.Fatalf("%d calls, want 2", len(bodies))
		}
		got := passages(t, bodies[1])
		if len(got) != 40 {
			t.Fatalf("%d passages, want 40", len(got))
		}
		for i, passage := range got {
			if len([]rune(passage)) > 300 || !strings.Contains(passage, fmt.Sprint(1000+i)) {
				t.Errorf("passage %d: %q", i, passage)
			}
		}
	})
}

// « An incomplete fiche gets one second pass ».
func TestSecondPass(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("A second pass completes the fiche", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.completing(t)
		it := e.mustAnalyze(t, e.id)
		e.wantFiche(t, it, tipOf(throughputsSecond), 2)
		if it.Status != "analyzed" {
			t.Errorf("item %s, want analyzed", it.Status)
		}
		found, err := e.st.ListItems(ctx, e.userID, store.ListQuery{Words: []string{"7900"}, Limit: 10})
		if err != nil || len(found) != 1 || found[0].ID != e.id {
			t.Errorf("search for 7900 = %v, %v; want the item", found, err)
		}
		if calls := e.calls(t); len(calls) != 2 || calls[1].CostUSD != 0.002 || calls[1].ItemID != e.id || calls[1].Output != 200 {
			t.Errorf("costs recorded %+v, want both calls", calls)
		}
	})

	t.Run("a second fiche may cite the link of the item", func(t *testing.T) {
		e := newSecondPassEnv(t)
		second := tipOf(throughputsSecond + " Voir https://example.com/jobs.")
		e.lacking(t, analysistest.Answered(e.tipAnswer(t, second)))
		e.wantFiche(t, e.mustAnalyze(t, e.id), second, 2)
	})

	t.Run("The second call carries the fiche and the missing passages", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.completing(t)
		e.mustAnalyze(t, e.id)
		bodies := e.ai.MessageBodies()
		if len(bodies) != 2 {
			t.Fatalf("%d calls, want 2", len(bodies))
		}
		first, second := directRequest(t, bodies[0]), directRequest(t, bodies[1])
		for _, member := range []string{"model", "tools", "tool_choice", "system", "thinking", "output_config"} {
			if !bytes.Equal(first.Params.raw[member], second.Params.raw[member]) {
				t.Errorf("%s differs between the two calls", member)
			}
		}
		if second.Params.parsed.MaxTokens != 18000 {
			t.Errorf("output cap %d, want 18000", second.Params.parsed.MaxTokens)
		}
		content := second.content(t)
		want := "\n<contenu>\n" + throughputs + "\n</contenu>\n<fiche_actuelle>\ntype: tip\ncatégorie: " +
			fmt.Sprint(e.categoryID(t, e.userID, "Dev")) + "\ntags: go, testing\ntitre: Un titre fictif\nfiche: " +
			string(tipOf(throughputsFirst)) + "\n</fiche_actuelle>\n<passages_manquants>\n- " + missingPassage + "\n</passages_manquants>"
		if len(content) != 1 || !strings.HasPrefix(content[0].Text, "<element>\nforme: link\n") || !strings.HasSuffix(content[0].Text, want) {
			t.Errorf("message %+v\nwant it to end with\n%s", content, want)
		}
	})

	t.Run("A second pass is never followed by a third", func(t *testing.T) {
		e := newSecondPassEnv(t)
		partial := tipOf("Le lot de 20 donne 7900 jobs par seconde, le grand lot un peu plus.")
		e.ai.ScriptMessages(analysistest.Answered(e.tipAnswer(t, tipOf("Le lot de 20 est plus lent que le grand."))),
			analysistest.Answered(e.tipAnswer(t, partial)))
		e.wantFiche(t, e.mustAnalyze(t, e.id), partial, 2)
	})

	t.Run("A second pass changes nothing but the fiche", func(t *testing.T) {
		e := newSecondPassEnv(t)
		second := valid(t, "", tipInput(e.categoryID(t, e.userID, "Cuisine")).with("type", map[string]any{"key": "note"}).
			with("title", "Un autre titre").with("tags", []any{"autre", "encore"}).with("language", "fr").with("freshness", "dated").
			with("fiche", tipOf(throughputsSecond)))
		e.lacking(t, analysistest.Answered(second))
		it := e.mustAnalyze(t, e.id)
		e.wantFiche(t, it, tipOf(throughputsSecond), 2)
		if *it.TypeKey != "tip" || *it.CategoryID != e.categoryID(t, e.userID, "Dev") || it.Title != "Un titre fictif" ||
			!slices.Equal(e.tagNames(t, it), []string{"go", "testing"}) || *it.Language != "en" || *it.Freshness != "timeless" || !*it.ContentOK {
			t.Errorf("item = %+v, want the classification of the first answer", it)
		}
	})

	t.Run("A second pass creates no proposal", func(t *testing.T) {
		e := newSecondPassEnv(t)
		dev := e.categoryID(t, e.userID, "Dev")
		e.lacking(t, analysistest.Answered(valid(t, "", tipInput(dev).with("category", kubernetes(dev)).
			with("tags", []any{"alpha", "beta"}).with("fiche", tipOf(throughputsSecond)))))
		e.wantFiche(t, e.mustAnalyze(t, e.id), tipOf(throughputsSecond), 2)
		if found := e.categoryNamed(t, e.userID, "Kubernetes"); len(found) != 0 {
			t.Errorf("categories %+v created", found)
		}
		if _, ok := storetest.TagIDs(t, e.path, e.userID)["alpha"]; ok {
			t.Error("tag alpha created")
		}
	})

	t.Run("A field corrected during the second pass is kept", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.completing(t)
		cuisine := e.categoryID(t, e.userID, "Cuisine")
		e.duringSecond(func(ctx context.Context) {
			if _, err := e.st.EditItem(ctx, e.userID, e.id, store.ItemEdit{CategoryID: store.Change[int64]{Set: true, Value: &cuisine}}); err != nil {
				t.Errorf("EditItem: %v", err)
			}
		})
		it := e.mustAnalyze(t, e.id)
		e.wantFiche(t, it, tipOf(throughputsSecond), 2)
		if *it.CategoryID != cuisine || !slices.Contains(it.UserEdited, "category") {
			t.Errorf("category %d, corrected %v; want the correction", *it.CategoryID, it.UserEdited)
		}
	})

	t.Run("A second pass keeps the analysis date and the reading", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.completing(t)
		var first store.Item
		var synced store.SyncPage
		e.duringSecond(func(ctx context.Context) {
			var err error
			if synced, err = e.st.ReadSync(ctx, e.userID, store.SyncWindow{Full: true, Limit: 500}); err != nil {
				t.Errorf("ReadSync: %v", err)
			}
			e.clock.Advance(time.Minute)
			if first, err = e.st.UpdateReading(ctx, e.userID, e.id, func(store.Reading, time.Time) store.Reading {
				return store.Reading{Status: "in_progress", Progress: 0.4}
			}); err != nil {
				t.Errorf("UpdateReading: %v", err)
			}
		})
		it := e.mustAnalyze(t, e.id)
		e.wantFiche(t, it, tipOf(throughputsSecond), 2)
		if !it.AnalyzedAt.Equal(*first.AnalyzedAt) || it.ReadProgress != 0.4 || it.ReadStatus != "in_progress" {
			t.Errorf("analyzed_at %v → %v, reading %s at %v; want the same date, in_progress at 0.4", first.AnalyzedAt, it.AnalyzedAt,
				it.ReadStatus, it.ReadProgress)
		}
		if len(synced.Items) != 1 || string(synced.Items[0].FicheJSON) != string(tipOf(throughputsFirst)) {
			t.Fatalf("first sync = %+v, want the first fiche", synced.Items)
		}
		next, err := e.st.ReadSync(ctx, e.userID, store.SyncWindow{From: synced.Bound, Limit: 500})
		if err != nil || len(next.Items) != 1 || string(next.Items[0].FicheJSON) != string(tipOf(throughputsSecond)) {
			t.Errorf("next sync = %+v, %v; want the second fiche", next.Items, err)
		}
	})
}

// « A second fiche replaces the first only when it loses nothing ».
func TestSecondFicheKept(t *testing.T) {
	t.Parallel()
	code := func(body, code string) string {
		raw, err := json.Marshal(code)
		if err != nil {
			t.Fatal(err)
		}
		return `{"template":"tech_article","tldr":"` + body + `","key_changes":[],"details":[{"heading":"Partie","body":"Texte.",` +
			`"code":[{"language":"sql","code":` + string(raw) + `}]}],"versions":[],"pitfalls":["Un.","Deux.","Trois."],"links":[]}`
	}
	block := "SELECT id\nFROM jobs\nFOR UPDATE"
	for _, tc := range []struct {
		name          string
		first, second string // tech_article fiches; a tip with the usual texts when first is empty
		answer        func(e *secondPassEnv) analysis.Result
		outcome       string
	}{
		{name: "An invalid second answer keeps the first fiche", outcome: "invalid", answer: func(e *secondPassEnv) analysis.Result {
			return valid(t, "", tipInput(1).with("fiche", tipOf(throughputsSecond)).without("title"))
		}},
		{name: "A cut second answer keeps the first fiche", outcome: "cut", answer: func(e *secondPassEnv) analysis.Result {
			r := e.tipAnswer(t, tipOf(throughputsSecond))
			r.StopReason = "max_tokens"
			return r
		}},
		{name: "A second answer with another template is dropped", outcome: "other_template", answer: func(e *secondPassEnv) analysis.Result {
			return valid(t, "", tipInput(e.categoryID(t, e.userID, "Dev")).with("type", map[string]any{"key": "tutorial"}).
				with("fiche", json.RawMessage(`{"template":"tutorial","goal":"`+throughputsSecond+`","prerequisites":[],`+
					`"steps":[{"title":"Un","body":"Faire."}],"expected_result":null,"troubleshooting":[]}`)))
		}},
		{name: "A second answer that adds no missing fact is dropped", outcome: "nothing_added", answer: func(e *secondPassEnv) analysis.Result {
			return e.tipAnswer(t, tipOf(throughputsFirst+" Vraiment un peu moins."))
		}},
		{name: "A second answer that loses a fact is dropped", outcome: "fact_lost", answer: func(e *secondPassEnv) analysis.Result {
			return e.tipAnswer(t, tipOf("Le lot de 100 est le plus rapide de tous, celui de 20 en donne 7900 seulement."))
		}},
		{name: "A second answer that invents a figure is dropped", outcome: "fact_invented", answer: func(e *secondPassEnv) analysis.Result {
			return e.tipAnswer(t, tipOf(throughputsSecond+" Parfois 8200."))
		}},
		{name: "A second answer that invents a link is dropped", outcome: "link_invented", answer: func(e *secondPassEnv) analysis.Result {
			return e.tipAnswer(t, tipOf(throughputsSecond+" Voir https://example.net/promo."))
		}},
		{
			name: "A second answer that drops an entry without figure is dropped", outcome: "list_shortened",
			first:  code("Le lot de 100 donne 9100, celui de 20 moins.", block),
			second: strings.Replace(code("Le lot de 100 donne 9100, celui de 20 en donne 7900.", block), `"Deux.",`, "", 1),
		},
		{
			name: "A second answer that alters a code block is dropped", outcome: "code_altered",
			first:  code("Le lot de 100 donne 9100, celui de 20 moins.", block),
			second: code("Le lot de 100 donne 9100, celui de 20 en donne 7900, sans verrou sur les lignes.", "SELECT id\nFROM jobs"),
		},
		{name: "A shortened second answer is dropped", outcome: "text_shortened", answer: func(e *secondPassEnv) analysis.Result {
			return e.tipAnswer(t, tipOf("Lot de 100 : 9100, lot de 20 : 7900."))
		}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			e := newSecondPassEnv(t)
			want := tipOf(throughputsFirst)
			if tc.first == "" {
				e.lacking(t, analysistest.Answered(tc.answer(e)))
			} else {
				want = json.RawMessage(tc.first)
				e.answer(e.techAnswer(t, tc.first), e.techAnswer(t, tc.second))
			}
			var first store.Item
			e.duringSecond(func(context.Context) { first = e.item(t, e.userID, e.id) })
			it := e.mustAnalyze(t, e.id)
			e.wantFiche(t, it, want, 2)
			if it.Status != "analyzed" || it.Attempts != 0 || it.LastError != nil || !it.AnalyzedAt.Equal(*first.AnalyzedAt) {
				t.Errorf("item %s, %d attempts, last_error %v, analyzed_at %v → %v; want it as the first answer left it", it.Status,
					it.Attempts, it.LastError, first.AnalyzedAt, it.AnalyzedAt)
			}
			// Only its cost changed, which brings it to the next sync (RG-105).
			if it.ChangeSeq <= first.ChangeSeq {
				t.Errorf("seq %d → %d, want a greater one", first.ChangeSeq, it.ChangeSeq)
			}
			var paid float64
			for _, call := range e.calls(t) {
				paid += call.CostUSD
			}
			e.wantCost(t, e.id, int64(math.Round(paid*1e6)))
			if e.retried(t, e.id) {
				t.Error("the item is marked retried after a cut")
			}
			e.wantLog(t, map[string]string{"msg": "second pass", "item_id": e.id, "outcome": tc.outcome})
		})
	}

	t.Run("The template is compared with the first fiche, not with the type corrected by hand", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.completing(t)
		e.hooked(t, func(ctx context.Context, userID, itemID string) {
			if _, err := e.st.EditItem(ctx, userID, itemID, store.ItemEdit{ContentType: ptr("note")}); err != nil {
				t.Errorf("EditItem: %v", err)
			}
		})
		it := e.mustAnalyze(t, e.id)
		e.wantFiche(t, it, tipOf(throughputsSecond), 2)
		if *it.TypeKey != "note" {
			t.Errorf("type %s, want the correction", *it.TypeKey)
		}
	})
}

// retried reads the cut-retry mark of id.
func (e *secondPassEnv) retried(t *testing.T, id string) bool {
	t.Helper()
	return storetest.ItemAnalysisColumns(t, e.path, e.userID, id).IncompleteRetried
}

// « A failed second pass leaves the first fiche ».
func TestSecondPassFails(t *testing.T) {
	t.Parallel()
	t.Run("An error of the service keeps the first fiche", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.lacking(t, analysistest.ServerFailure(529, "overloaded_error"))
		e.wantFirstKept(t, e.mustAnalyze(t, e.id), 2)
		if calls := e.calls(t); len(calls) != 1 {
			t.Errorf("%d costs recorded, want the first call's", len(calls))
		}
		e.wantLog(t, map[string]string{"msg": "second pass", "outcome": "server_error"})
	})

	t.Run("A stop during the second pass keeps the first fiche", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.completing(t)
		var started <-chan struct{}
		e.hooked(t, func(context.Context, string, string) { started, _ = e.ai.HoldMessages() })
		e.ai.OnMessage(func(_ context.Context, n int) {
			if n == 1 {
				go func() { <-started; e.pass.Abort() }()
			}
		})
		e.wantFirstKept(t, e.mustAnalyze(t, e.id), 2)
		if calls := e.calls(t); len(calls) != 1 {
			t.Errorf("%d costs recorded, want the first call's", len(calls))
		}
		e.wantLog(t, map[string]string{"msg": "second pass", "outcome": "stopped"})
	})

	t.Run("a stop before the second call sends nothing", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.completing(t)
		e.hooked(t, func(context.Context, string, string) { e.pass.Abort() })
		e.wantFirstKept(t, e.mustAnalyze(t, e.id), 1)
	})

	t.Run("Too little time left makes no second pass", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.completing(t)
		e.ai.OnMessage(func(context.Context, int) { e.clock.Advance(analysis.DirectAnalysisTimeout - time.Minute) })
		e.wantFirstKept(t, e.mustAnalyze(t, e.id), 1)
		e.wantLog(t, map[string]string{"msg": "second pass", "outcome": "no_time"})
	})

	t.Run("a second fiche the store cannot write keeps the first one", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.completing(t)
		e.duringSecond(func(context.Context) { storetest.RefuseItemWrites(t, e.path, e.userID, e.id, "") })
		e.wantFirstKept(t, e.mustAnalyze(t, e.id), 2)
		if calls := e.calls(t); len(calls) != 2 {
			t.Errorf("%d costs recorded, want both calls", len(calls))
		}
		e.wantLog(t, map[string]string{"msg": "second pass", "outcome": "failed", "level": "ERROR"})
	})
}

// « A second pass sends no private, deleted nor changed item » (RG-12, RG-14, RG-79).
func TestSecondPassPrivacy(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	makePrivate := func(t *testing.T, e *secondPassEnv) func(ctx context.Context) {
		return func(ctx context.Context) {
			if _, err := e.st.SetPrivate(ctx, e.userID, e.id, true); err != nil {
				t.Errorf("SetPrivate: %v", err)
			}
		}
	}
	remove := func(t *testing.T, e *secondPassEnv) func(ctx context.Context) {
		return func(ctx context.Context) {
			if _, err := e.st.DeleteItem(ctx, e.userID, e.id); err != nil {
				t.Errorf("DeleteItem: %v", err)
			}
		}
	}
	retry := func(t *testing.T, e *secondPassEnv) func(ctx context.Context) {
		return func(ctx context.Context) {
			if _, err := e.pass.Retry(ctx, e.userID, e.id); err != nil {
				t.Errorf("Retry: %v", err)
			}
		}
	}
	before := func(t *testing.T, act func(*testing.T, *secondPassEnv) func(context.Context)) *secondPassEnv {
		e := newSecondPassEnv(t)
		e.completing(t)
		e.hooked(t, func(ctx context.Context, _, _ string) { act(t, e)(ctx) })
		return e
	}
	during := func(t *testing.T, act func(*testing.T, *secondPassEnv) func(context.Context)) *secondPassEnv {
		e := newSecondPassEnv(t)
		e.completing(t)
		e.duringSecond(func(ctx context.Context) { act(t, e)(ctx) })
		return e
	}

	t.Run("An item made private after its first fiche is not sent again", func(t *testing.T) {
		e := before(t, makePrivate)
		it := e.mustAnalyze(t, e.id)
		e.wantFirstKept(t, it, 1)
		if !it.IsPrivate {
			t.Error("the item is not private")
		}
		e.wantLog(t, map[string]string{"msg": "second pass", "outcome": "private_item"})
	})

	t.Run("An item deleted after its first fiche is not sent again", func(t *testing.T) {
		e := before(t, remove)
		if _, err := e.analyze(e.id); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("Analyze = %v, want ErrNotFound", err)
		}
		if e.ai.Messages() != 1 {
			t.Errorf("%d calls, want exactly one", e.ai.Messages())
		}
	})

	t.Run("An item queued again before the second call is not sent", func(t *testing.T) {
		e := before(t, retry)
		it := e.mustAnalyze(t, e.id)
		e.wantFiche(t, it, tipOf(throughputsFirst), 1)
		if it.Status != "extracted" {
			t.Errorf("item %s, want extracted", it.Status)
		}
	})

	t.Run("An item made private during the second call keeps the result", func(t *testing.T) {
		e := during(t, makePrivate)
		it := e.mustAnalyze(t, e.id)
		e.wantFiche(t, it, tipOf(throughputsSecond), 2)
		if !it.IsPrivate || it.Status != "analyzed" {
			t.Errorf("item %s, private %v; want analyzed and private", it.Status, it.IsPrivate)
		}
	})

	t.Run("An item queued again during the second call keeps its first fiche", func(t *testing.T) {
		e := during(t, retry)
		it := e.mustAnalyze(t, e.id)
		e.wantFiche(t, it, tipOf(throughputsFirst), 2)
		if it.Status != "extracted" {
			t.Errorf("item %s, want extracted", it.Status)
		}
		if err := e.pass.Run(ctx); err != nil {
			t.Fatal(err)
		}
		if got := e.sentIDs(); !slices.Equal(got, []string{e.id}) {
			t.Errorf("the nightly batch carries %v, want the item", got)
		}
	})

	t.Run("An item deleted during the second call gets nothing", func(t *testing.T) {
		e := during(t, remove)
		if _, err := e.analyze(e.id); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("Analyze = %v, want ErrNotFound", err)
		}
		page, err := e.st.ReadSync(ctx, e.userID, store.SyncWindow{From: 1, Limit: 500})
		if err != nil || len(page.Items) != 0 || len(page.Tombstones) != 1 {
			t.Errorf("sync = %+v, %v; want a tombstone only", page, err)
		}
		if calls := e.calls(t); e.ai.Messages() != 2 || len(calls) != 2 {
			t.Errorf("%d calls, %d costs; want 2 and 2", e.ai.Messages(), len(calls))
		}
	})
}

// « A second pass respects the monthly budget » (RG-80, RG-81).
func TestSecondPassBudget(t *testing.T) {
	t.Parallel()
	t.Run("The first call reaches the budget", func(t *testing.T) {
		e := newSecondPassEnv(t)
		endedBatch(t, e.passEnv, e.userID, 0, passStart.Add(-48*time.Hour), 4.999) // the first call costs 0.002
		e.completing(t)
		e.wantFirstKept(t, e.mustAnalyze(t, e.id), 1)
		e.wantLog(t, map[string]string{"msg": "second pass", "outcome": "budget_reached"})
	})

	t.Run("a spend exactly at the budget makes no second pass", func(t *testing.T) {
		e := newSecondPassEnv(t)
		// 4.5 $ and a first call of 0.5 $ are exactly the 5 $ of the budget, in binary too.
		endedBatch(t, e.passEnv, e.userID, 0, passStart.Add(-48*time.Hour), 4.5)
		first := e.tipAnswer(t, tipOf(throughputsFirst))
		first.Usage = analysis.Usage{Input: 500_000}
		e.ai.ScriptMessages(analysistest.Answered(first), analysistest.Answered(e.tipAnswer(t, tipOf(throughputsSecond))))
		e.wantFirstKept(t, e.mustAnalyze(t, e.id), 1)
		e.wantLog(t, map[string]string{"msg": "second pass", "outcome": "budget_reached"})
	})

	t.Run("a first cost that cannot be recorded makes no second pass", func(t *testing.T) {
		e := newSecondPassEnv(t)
		storetest.RefuseAnalysisCalls(t, e.path, e.userID)
		e.completing(t)
		e.wantFirstKept(t, e.mustAnalyze(t, e.id), 1)
	})

	t.Run("A dropped second answer is paid", func(t *testing.T) {
		e := newSecondPassEnv(t)
		broken := valid(t, "", tipInput(1).without("title"))
		broken.Usage = analysis.Usage{Input: 1000, Output: 200}
		e.lacking(t, analysistest.Answered(broken))
		e.wantFirstKept(t, e.mustAnalyze(t, e.id), 2)
		spent, err := e.st.MonthSpend(context.Background(), e.userID, passStart.Add(-time.Hour), passStart.Add(time.Hour))
		if calls := e.calls(t); err != nil || len(calls) != 2 || spent != 0.004 {
			t.Errorf("%d costs, month's spend %v, %v; want 2 and 0.004", len(calls), spent, err)
		}
	})
}

// « Second passes log no item content » (RG-92, ADR-0027).
func TestSecondPassLogs(t *testing.T) {
	t.Parallel()
	t.Run("Second pass logs carry no content", func(t *testing.T) {
		e := newImmediateEnv(t)
		rejected := analysistest.Rejected(400, "invalid_request_error")
		answers := map[string]analysistest.Answer{
			"completed":     analysistest.Answered(e.tipAnswer(t, tipOf("DISTINCTIVE-FICHE sans chiffre, puis 7900."))),
			"nothing_added": analysistest.Answered(e.tipAnswer(t, tipOf("DISTINCTIVE-FICHE sans chiffre, encore une fois."))),
			"invalid":       analysistest.Answered(valid(t, "", input{"DISTINCTIVE-MEMBER": "DISTINCTIVE-VALUE"})),
			"errored":       rejected,
		}
		for _, outcome := range []string{"completed", "nothing_added", "invalid", "errored"} {
			id := e.link(t, e.userID, "https://example.com/DISTINCTIVE-URL/"+outcome, ptr("DISTINCTIVE-NOTE"),
				source("DISTINCTIVE-CONTENT donne 7900 jobs"))
			e.ai = analysistest.New(e.clock.Now)
			e.cfg.Analyzer = e.ai
			e.pass = e.newPass(t, e.cfg)
			e.ai.ScriptMessages(analysistest.Answered(e.tipAnswer(t, tipOf("DISTINCTIVE-FICHE sans chiffre."))), answers[outcome])
			e.ai.OnMessage(func(context.Context, int) { e.clock.Advance(time.Second) })
			e.mustAnalyze(t, id)

			var lines []map[string]any
			for _, line := range e.logLines(t) {
				if line["msg"] == "second pass" && line["item_id"] == id {
					lines = append(lines, line)
				}
			}
			if len(lines) != 1 {
				t.Fatalf("%s: %d lines, want 1", outcome, len(lines))
			}
			after := float64(1)
			if outcome == "completed" {
				after = 0
			}
			if l := lines[0]; l["outcome"] != outcome || l["missing_before"] != float64(1) || l["missing_after"] != after ||
				l["duration_ms"] != float64(1000) || l["user_id"] != e.userID {
				t.Errorf("line %v, want outcome %s with 1 then %v missing facts and 1000 ms", l, outcome, after)
			}
			if _, ok := lines[0]["cost_usd"]; ok != (outcome != "errored") {
				t.Errorf("%s: cost logged %v", outcome, ok)
			}
		}
		if i := strings.Index(e.logs.String(), "DISTINCTIVE"); i >= 0 {
			t.Errorf("the logs carry content: %s", e.logs.String()[i:min(len(e.logs.String()), i+60)])
		}
		if strings.Contains(e.logs.String(), "7900") {
			t.Error("the logs carry a missing fact")
		}
	})
}

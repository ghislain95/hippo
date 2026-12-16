package analysis_test

import (
	"cmp"
	"encoding/json"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
)

// « Links that are not in the source are removed » (RG-37, haiku-5-5 design D12).

// linked is a tech_article fiche with text and the links to urls.
func linked(text string, urls ...string) string {
	links := make([]map[string]string, len(urls))
	for i, u := range urls {
		links[i] = map[string]string{"label": "Lien", "url": u}
	}
	raw, err := json.Marshal(links)
	if err != nil {
		panic(err)
	}
	return `{"template":"tech_article","tldr":"` + text + `","key_changes":[],"details":[{"heading":"Partie","body":"Texte."}],"versions":[],"pitfalls":[],"links":` + string(raw) + `}`
}

func TestInventedLinks(t *testing.T) {
	t.Parallel()
	const invented = "https://docs.example.net/inventee"
	for _, tc := range []struct {
		name, content string
		url           string // of the item, https://example.com/jobs when empty
		captureNote   *string
		links, want   []string
	}{
		{
			name: "An invented link is removed", content: "Voir la documentation de Vannelle et https://vannelle.example.org/guide",
			links: []string{invented, "https://vannelle.example.org/guide"}, want: []string{"https://vannelle.example.org/guide"},
		},
		{
			name: "A link written in the source is kept", content: "Lire https://openjdk.org/jeps/491.",
			links: []string{"https://openjdk.org/jeps/491"}, want: []string{"https://openjdk.org/jeps/491"},
		},
		{
			name: "The item's own address is kept", content: "Un texte.",
			links: []string{"https://example.com/jobs", "https://example.com"}, want: []string{"https://example.com/jobs", "https://example.com"},
		},
		{
			name: "a link of the capture note is kept", content: "Un texte.", captureNote: ptr("voir aussi https://notes.example.org/a"),
			links: []string{"https://notes.example.org/a"}, want: []string{"https://notes.example.org/a"},
		},
		{
			name: "The item's own address without its tracking parameters is kept", url: "https://example.com/reel/4?utm_source=ios&igsh=abc#haut",
			content: "Un texte.", links: []string{"https://example.com/reel/4"}, want: []string{"https://example.com/reel/4"},
		},
		{
			name: "an own address with credentials is kept without them", url: "https://user:password@example.com/jobs", content: "Un texte.",
			links: []string{"https://example.com/jobs"}, want: []string{"https://example.com/jobs"},
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			e := newImmediateEnv(t)
			id := e.link(t, e.userID, cmp.Or(tc.url, "https://example.com/jobs"), tc.captureNote, source(tc.content))
			e.answer(e.techAnswer(t, linked("Résumé.", tc.links...)))
			it := e.mustAnalyze(t, id)
			if want := linked("Résumé.", tc.want...); it.Status != "analyzed" || string(it.FicheJSON) != want {
				t.Errorf("item %s, fiche %s\nwant %s", it.Status, it.FicheJSON, want)
			}
		})
	}

	t.Run("A bare address in the source is kept as a link", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.note(t, e.userID, "Un outil : github.com/exemple/outil") //nolint:misspell // French
		fiche := `{"template":"resource","name":"Outil","what_it_is":"Un outil.","use_cases":["Outiller."],"when_to_use":null,` +
			`"url":"https://github.com/exemple/outil","pricing":null,"alternatives":[]}`
		e.answer(valid(t, "", tipInput(e.categoryID(t, e.userID, "Dev")).with("type", map[string]any{"key": "resource"}).
			with("fiche", json.RawMessage(fiche))))
		if it := e.mustAnalyze(t, id); string(it.FicheJSON) != fiche {
			t.Errorf("fiche %s\nwant %s", it.FicheJSON, fiche)
		}
	})

	t.Run("An invented site is set to null", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.link(t, e.userID, "https://example.com/tables", nil, source("Le Tilleul, à Lille."))
		place := func(website string) string {
			return `{"template":"place","name":"Le Tilleul","place_kind":"restaurant","city":"Lille","address":null,"what_to_do":"Manger.",` +
				`"practical_info":[],"best_time":null,"website":` + website + `,"maps_query":"Le Tilleul Lille"}`
		}
		e.answer(valid(t, "", tipInput(e.categoryID(t, e.userID, "Dev")).with("type", map[string]any{"key": "place"}).
			with("fiche", json.RawMessage(place(`{"label":"Site","url":"`+invented+`"}`)))))
		if it := e.mustAnalyze(t, id); string(it.FicheJSON) != place("null") {
			t.Errorf("fiche %s\nwant %s", it.FicheJSON, place("null"))
		}
	})

	t.Run("The links of an image are kept", func(t *testing.T) {
		e := newImmediateEnv(t)
		id, _ := e.image(t, e.userID, imagetest.QuadrantJPEG(64, 48), "image/jpeg", nil)
		e.answer(e.techAnswer(t, linked("Résumé.", invented)))
		if it := e.mustAnalyze(t, id); string(it.FicheJSON) != linked("Résumé.", invented) {
			t.Errorf("fiche %s, want its link", it.FicheJSON)
		}
	})

	t.Run("An invented link of a second fiche is removed", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.answer(e.techAnswer(t, linked(throughputsFirst)), e.techAnswer(t, linked(throughputsSecond, invented)))
		it := e.mustAnalyze(t, e.id)
		e.wantFiche(t, it, json.RawMessage(linked(throughputsSecond)), 2)
		for _, line := range e.logLines(t) {
			if line["msg"] == "second pass" && (line["outcome"] != "completed" || line["removed_links"] != float64(1)) {
				t.Errorf("line %v, want completed with one removed link", line)
			}
		}
	})

	t.Run("an address in a text is kept, and the search text follows the stored fiche", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.link(t, e.userID, "https://example.com/jobs", nil, source("Un texte."))
		e.answer(e.techAnswer(t, linked("Voir https://texte.example.net/a.", invented)))
		if it := e.mustAnalyze(t, id); string(it.FicheJSON) != linked("Voir https://texte.example.net/a.") {
			t.Errorf("fiche %s, want the text untouched", it.FicheJSON)
		}
		stored, err := e.st.ItemForCompletion(t.Context(), e.userID, id)
		if err != nil || stored.SearchText != "Voir https://texte.example.net/a.\nPartie\nTexte." {
			t.Errorf("search text %q, %v; want that of the stored fiche", stored.SearchText, err)
		}
	})

	t.Run("addresses without a host are removed by the follow-up", func(t *testing.T) {
		e := newNightEnv(t, 3)
		dev := e.categoryID(t, e.userID, "Dev")
		lines := make([]analysis.Result, 3)
		for i, address := range []string{"https:///docs", "https://#", "https://?q=1"} {
			lines[i] = valid(t, e.ids[i], techInput(dev, linked(throughputsSecond, address)))
		}
		e.ended(e.batch, lines...)
		e.follow(t)
		for _, id := range e.ids {
			if it := e.item(t, e.userID, id); it.Status != "analyzed" || string(it.FicheJSON) != linked(throughputsSecond) {
				t.Errorf("item %s, fiche %s; want analyzed without its link", it.Status, it.FicheJSON)
			}
		}
	})

	t.Run("Removed links are counted, not named", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.answer(e.techAnswer(t, linked(throughputsSecond, invented)))
		e.mustAnalyze(t, e.id)
		night := newNightEnv(t, 1)
		night.ended(night.batch, valid(t, night.ids[0], techInput(night.categoryID(t, night.userID, "Dev"), linked(throughputsSecond, invented))))
		night.ai.ScriptMessages(analysistest.Answered(night.good(t)))
		night.follow(t)
		for msg, env := range map[string]*resultsEnv{"immediate analysis": e.resultsEnv, "analysis follow-up": night.resultsEnv} {
			counted := false
			for _, line := range env.logLines(t) {
				counted = counted || line["msg"] == msg && line["removed_links"] == float64(1)
			}
			if !counted {
				t.Errorf("no line %q counts one removed link in:\n%s", msg, env.logs)
			}
			if strings.Contains(env.logs.String(), "docs.example.net") {
				t.Errorf("the logs name the removed link:\n%s", env.logs)
			}
		}
		if it := night.item(t, night.userID, night.ids[0]); string(it.FicheJSON) != linked(throughputsSecond) {
			t.Errorf("batch fiche %s, want it without its link", it.FicheJSON)
		}
	})
}

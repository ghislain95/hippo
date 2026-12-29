package analysis_test

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/fiche"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// techInput is a valid input of a tech_article with fiche.
func techInput(categoryID int64, fiche string) input {
	return tipInput(categoryID).with("type", map[string]any{"key": "tech_article"}).with("fiche", json.RawMessage(fiche))
}

// techFiche is a valid tech_article fiche whose only section holds extra, a list of members
// that starts with a comma, and whose only code block holds codeExtra.
func techFiche(extra, codeExtra string) string {
	return `{"template":"tech_article","tldr":"Résumé.","key_changes":[],"details":[{"heading":"Partie","body":"Texte.",` +
		`"code":[{"language":"go","code":"x := 1"` + codeExtra + `}]` + extra + `}],"versions":[],"pitfalls":[],"links":[]}`
}

// The scenarios of « An empty member that says nothing is removed from a response » (haiku-5-5, design
// D5), played through a batch on a real database.
func TestUnknownEmptyMembers(t *testing.T) {
	t.Parallel()

	// analysed checks that the item id is analysed at its first attempt with the fiche want.
	analysed := func(t *testing.T, e *resultsEnv, id, want string) {
		t.Helper()
		it := e.item(t, e.userID, id)
		if it.Status != "analyzed" || it.Attempts != 0 {
			t.Fatalf("item is %s with %d attempts, want analyzed, 0", it.Status, it.Attempts)
		}
		if string(it.FicheJSON) != want {
			t.Errorf("fiche %s\nwant %s", it.FicheJSON, want)
		}
	}

	t.Run("A null unknown member does not reject the response", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.apply(t, b, valid(t, ids[0], techInput(e.categoryID(t, e.userID, "Dev"), techFiche(`,"_":null`, ""))))
		analysed(t, e, ids[0], techFiche("", ""))
	})

	t.Run("Each empty value is removed at any depth", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		fiche := `{"extra":[],` + strings.TrimPrefix(techFiche(`,"more":{}`, `,"note":null`), "{")
		e.apply(t, b, valid(t, ids[0], techInput(e.categoryID(t, e.userID, "Dev"), fiche).with("comment", "")))
		analysed(t, e, ids[0], techFiche("", ""))
	})

	t.Run("An unknown member with a value rejects the response", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		report := e.apply(t, b, valid(t, ids[0], techInput(e.categoryID(t, e.userID, "Dev"), techFiche(`,"remarque":"à vérifier"`, ""))))
		e.wantRejected(t, ids[0], 1)
		if report.Items[0].Reason != "schema" {
			t.Errorf("reason %q, want schema", report.Items[0].Reason)
		}
	})

	t.Run("An empty member of another type's fiche is removed", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		fiche := json.RawMessage(strings.TrimSuffix(string(tipFiche), "}") + `,"versions":[]}`)
		e.apply(t, b, valid(t, ids[0], tipInput(e.categoryID(t, e.userID, "Dev")).with("fiche", fiche)))
		analysed(t, e, ids[0], string(tipFiche))
	})

	t.Run("A known empty member is kept", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.apply(t, b, valid(t, ids[0], techInput(e.categoryID(t, e.userID, "Dev"), techFiche("", ""))))
		if got := string(e.item(t, e.userID, ids[0]).FicheJSON); !strings.Contains(got, `"pitfalls":[]`) {
			t.Errorf("fiche %s, want its empty pitfalls", got)
		}
	})

	t.Run("A repeated empty member rejects the response", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.apply(t, b, valid(t, ids[0], techInput(e.categoryID(t, e.userID, "Dev"), techFiche(`,"_":null,"_":null`, ""))))
		e.wantRejected(t, ids[0], 1)
	})

	t.Run("The other form of the type or of the category, empty, is removed", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		dev := e.categoryID(t, e.userID, "Dev")
		e.ended(b, valid(t, ids[0], tipInput(dev).
			with("type", json.RawMessage(`{"proposed":null,"key":"tip"}`)).
			with("category", map[string]any{"id": dev, "proposed": nil})))
		e.followAll(t, e.cfg)
		analysed(t, e, ids[0], string(tipFiche))
		it := e.item(t, e.userID, ids[0])
		if it.TypeKey == nil || *it.TypeKey != "tip" || it.CategoryID == nil || *it.CategoryID != dev {
			t.Errorf("type %v, category %v; want tip, %d", it.TypeKey, it.CategoryID, dev)
		}
		counted := false
		for _, line := range e.logLines(t) {
			counted = counted || line["msg"] == "analysis follow-up" && line["removed_members"] == float64(2)
		}
		if !counted {
			t.Errorf("no line counts two removed members:\n%s", e.logs)
		}
	})

	t.Run("An empty key beside a proposal is removed", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		fiche := `{"template":"generic","summary":"résumé","sections":[],"key_points":[]}`
		e.apply(t, b, valid(t, ids[0], tipInput(e.categoryID(t, e.userID, "Dev")).
			with("type", map[string]any{"key": "", "proposed": event["proposed"]}).with("fiche", json.RawMessage(fiche))))
		analysed(t, e, ids[0], fiche)
		if it := e.item(t, e.userID, ids[0]); it.TypeKey == nil || *it.TypeKey != "event" {
			t.Errorf("type %v, want the proposed event", it.TypeKey)
		}
	})

	t.Run("A type or a category without a filled form rejects the response", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 2)
		in := tipInput(e.categoryID(t, e.userID, "Dev"))
		e.apply(t, b, valid(t, ids[0], in.with("type", map[string]any{"proposed": nil})),
			valid(t, ids[1], in.with("category", map[string]any{"id": nil, "proposed": nil})))
		e.wantRejected(t, ids[0], 1)
		e.wantRejected(t, ids[1], 1)
	})

	t.Run("Two filled forms reject the response", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		dev := e.categoryID(t, e.userID, "Dev")
		e.apply(t, b, valid(t, ids[0], tipInput(dev).with("category", map[string]any{"id": dev, "proposed": map[string]any{
			"name": "Kotlin", "parent_id": dev, "description": "Le langage Kotlin.", "reason": "Un langage qui resservira.",
		}})))
		e.wantRejected(t, ids[0], 1)
	})

	t.Run("The search text keeps the order of the response", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		raw := json.RawMessage(`{"template":"generic","key_points":["point premier"],"_":null,"summary":"résumé second","sections":[]}`)
		e.apply(t, b, valid(t, ids[0], tipInput(e.categoryID(t, e.userID, "Dev")).with("type", event).with("fiche", raw)))
		it := e.item(t, e.userID, ids[0])
		if it.Status != "analyzed" {
			t.Fatalf("item is %s, want analyzed", it.Status)
		}
		text, err := fiche.SearchText(it.FicheJSON)
		if err != nil || text != "point premier\nrésumé second" {
			t.Errorf("search text %q, %v; want the key points before the summary", text, err)
		}
	})
}

// « An unknown member that repeats the fiche is removed » (RG-35, free-sections design D11).
func TestRepeatedUnknownMembers(t *testing.T) {
	t.Parallel()

	// analysed analyses now a link, answered by first then by good, a valid technical article.
	good := techFiche("", "")
	analysed := func(t *testing.T, first func(in input) input) (*secondPassEnv, store.Item, int64) {
		t.Helper()
		e := &secondPassEnv{immediateEnv: newImmediateEnv(t)}
		e.id = e.link(t, e.userID, "https://example.com/a", nil, source("Un contenu sans chiffre."))
		in := techInput(e.categoryID(t, e.userID, "Dev"), good)
		e.answer(valid(t, "", first(in)), valid(t, "", in))
		var attempts int64
		e.duringSecond(func(context.Context) { attempts = e.item(t, e.userID, e.id).Attempts })
		return e, e.mustAnalyze(t, e.id), attempts
	}
	// askedAgain checks that the first answer counted an attempt and that the second one was written.
	askedAgain := func(t *testing.T, first func(in input) input) {
		t.Helper()
		e, it, attempts := analysed(t, first)
		if attempts != 1 {
			t.Errorf("%d attempts after the first answer, want 1", attempts)
		}
		e.wantFiche(t, it, json.RawMessage(good), 2)
		e.wantLog(t, map[string]string{"msg": "immediate analysis", "outcome": "invalid", "reason": "schema"})
	}
	fiche := func(raw string) func(input) input {
		return func(in input) input { return in.with("fiche", json.RawMessage(raw)) }
	}

	t.Run("A summary borrowed by a recipe is removed", func(t *testing.T) {
		recipe := `{"template":"recipe","servings":"6 personnes","prep_minutes":25,"cook_minutes":null,` +
			`"ingredients":[{"name":"courge","quantity":"1,2 kg"}],"steps":["Cuire."],"tips":[]}`
		e, it, _ := analysed(t, func(in input) input {
			return in.with("type", map[string]any{"key": "recipe"}).with("fiche", json.RawMessage(
				strings.Replace(recipe, `"servings"`, `"summary":"Cuire 1,2 kg de courge pour 6 personnes.","servings"`, 1)))
		})
		e.wantFiche(t, it, json.RawMessage(recipe), 1)
		if it.Status != "analyzed" || it.Attempts != 0 {
			t.Errorf("item %s, %d attempts; want analyzed, 0", it.Status, it.Attempts)
		}
		counted := false
		for _, line := range e.logLines(t) {
			counted = counted || line["msg"] == "immediate analysis" && line["removed_members"] == float64(1)
		}
		if !counted || strings.Contains(e.logs.String(), "courge") || strings.Contains(e.logs.String(), "summary") {
			t.Errorf("want one removed member counted, neither named nor quoted:\n%s", e.logs)
		}
	})

	t.Run("An unknown member that holds a new fact rejects the answer", func(t *testing.T) {
		askedAgain(t, func(in input) input {
			return in.with("type", map[string]any{"key": "resource"}).with("fiche",
				json.RawMessage(strings.TrimSuffix(resourceFiche, "}")+`,"remarks":["Refus avec HTTP 429."]}`))
		})
	})

	t.Run("A filled unknown member inside a section rejects the answer", func(t *testing.T) {
		askedAgain(t, fiche(techFiche(`,"versions":["Texte."]`, "")))
	})

	t.Run("An unknown member of the envelope that adds nothing is removed", func(t *testing.T) {
		e, it, _ := analysed(t, func(in input) input { return in.with("category_dummy", "ignore") })
		e.wantFiche(t, it, json.RawMessage(good), 1)
		if it.Status != "analyzed" || it.Attempts != 0 {
			t.Errorf("item %s, %d attempts; want analyzed, 0", it.Status, it.Attempts)
		}
		e.wantLog(t, map[string]string{"msg": "immediate analysis", "outcome": "analyzed"})
		if strings.Contains(e.logs.String(), "ignore") || strings.Contains(e.logs.String(), "category_dummy") {
			t.Errorf("the logs name or quote the removed member:\n%s", e.logs)
		}
	})

	t.Run("A summary that says it is none is removed", func(t *testing.T) {
		for _, text := range []string{"Ignored", "placeholder"} { // as in the gate run of prompt v14
			e, it, _ := analysed(t, func(in input) input { return in.with("summary", text) })
			e.wantFiche(t, it, json.RawMessage(good), 1)
			if it.Status != "analyzed" || it.Attempts != 0 {
				t.Errorf("%s: item %s, %d attempts; want analyzed, 0", text, it.Status, it.Attempts)
			}
		}
	})

	t.Run("An unknown member of the envelope that holds a new fact rejects the answer", func(t *testing.T) {
		askedAgain(t, func(in input) input { return in.with("summary", "Refus avec HTTP 429.") })
	})

	t.Run("An unknown member that holds new words rejects the answer", func(t *testing.T) {
		for _, member := range []string{
			`"remarks":["Ne jamais mélanger avec de la javel."]`,
			`"extra_section":[{"heading":"Limites","body":"Une plaque seulement."}]`,
			`"commands":["git reset HEAD","make deploy"]`, `"command":"npm install foo"`, `"note":"Attendre quarante minutes."`,
			`"address":"place du Marché, Lille"`, `"contact":"aide@example.org"`,
		} {
			askedAgain(t, func(in input) input {
				return in.with("type", map[string]any{"key": "tip"}).with("fiche", json.RawMessage(strings.TrimSuffix(string(tipFiche), "}")+`,`+member+`}`))
			})
		}
	})

	t.Run("A new negation is no repeat", func(t *testing.T) {
		const tip = `{"template":"tip","tip":"Verser la javel dans le bac.","steps":["Fermer le tambour.","Ce n'est pas long."],"materials":[],"warnings":[]`
		askedAgain(t, func(in input) input {
			return in.with("type", map[string]any{"key": "tip"}).with("fiche",
				json.RawMessage(tip+`,"remarks":["Ne pas verser la javel dans le tambour."]}`))
		})
	})

	t.Run("A value that its letters do not tell rejects the answer", func(t *testing.T) {
		for _, member := range []string{`"size":"A4"`, `"tool":"C++"`, `"allergens":"none"`} {
			askedAgain(t, func(in input) input {
				return in.with("type", map[string]any{"key": "tip"}).with("fiche", json.RawMessage(strings.TrimSuffix(string(tipFiche), "}")+`,`+member+`}`))
			})
		}
	})

	t.Run("An unknown member that holds a new address rejects the answer", func(t *testing.T) {
		for _, member := range []string{`"url":"https://example.net/guide"`, `"summary":"Voir example.net/guide."`} {
			askedAgain(t, fiche(strings.TrimSuffix(good, "}")+`,`+member+`}`))
		}
	})

	t.Run("An unknown member that holds new code rejects the answer", func(t *testing.T) {
		askedAgain(t, func(in input) input {
			return in.with("type", map[string]any{"key": "tip"}).with("fiche", json.RawMessage(strings.TrimSuffix(string(tipFiche), "}")+
				`,"queries":[{"heading":"Requête","body":"La voici.","code":[{"language":"sql","code":"SELECT id FROM jobs"}]}]}`))
		})
	})

	t.Run("a repeated unknown member rejects the answer, even when it repeats the fiche", func(t *testing.T) {
		askedAgain(t, fiche(strings.TrimSuffix(good, "}")+`,"summary":"Résumé.","summary":"Résumé."}`))
	})
}

// « A fiche written as text is read » (RG-35, free-sections design D11).
func TestFicheWrittenAsText(t *testing.T) {
	t.Parallel()
	const text = "Une librairie DISTINCTIVE."
	written := strings.Replace(resourceFiche, "Un outil fictif.", text, 1)
	as := func(in input, after string) input {
		return in.with("type", map[string]any{"key": "resource"}).with("fiche", written+after)
	}

	t.Run("A fiche written as text is stored as an object", func(t *testing.T) {
		e := &secondPassEnv{immediateEnv: newImmediateEnv(t)}
		e.id = e.link(t, e.userID, "https://example.com/a", nil, source("Un contenu sans chiffre."))
		e.answer(valid(t, "", as(tipInput(e.categoryID(t, e.userID, "Dev")), `, "practical_info": [], "best_time": "", "maps_query": ""}`)))
		it := e.mustAnalyze(t, e.id)
		e.wantFiche(t, it, json.RawMessage(written), 1)
		if it.Status != "analyzed" || it.Attempts != 0 {
			t.Errorf("item %s, %d attempts; want analyzed, 0", it.Status, it.Attempts)
		}
		counted := false
		for _, line := range e.logLines(t) {
			counted = counted || line["msg"] == "immediate analysis" && line["fiche_as_text"] == float64(1) && line["removed_members"] == float64(3)
		}
		if !counted || strings.Contains(e.logs.String(), "DISTINCTIVE") || strings.Contains(e.logs.String(), "best_time") {
			t.Errorf("want one fiche as text and three removed members counted, nothing of them quoted:\n%s", e.logs)
		}
	})

	t.Run("The members of the envelope repeated after the fiche are left out", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 2)
		in := tipInput(e.categoryID(t, e.userID, "Dev")) // timeless, en, content_ok true
		e.ended(b, valid(t, ids[0], as(in, `, "content_ok": true, "freshness": "timeless", "language": "en", "tags_note": ""}`)), valid(t, ids[1], in))
		e.followAll(t, e.cfg)
		wantAnalysed(t, e.item(t, e.userID, ids[0]), json.RawMessage(written))
		wantAnalysed(t, e.item(t, e.userID, ids[1]), tipFiche)
		counted := 0
		for _, line := range e.logLines(t) {
			if n, ok := line["fiche_as_text"].(float64); ok && line["msg"] == "analysis follow-up" {
				counted += int(n)
			}
		}
		if counted != 1 || strings.Contains(e.logs.String(), "DISTINCTIVE") {
			t.Errorf("%d fiches as text on the line of the batch, want 1 and nothing quoted:\n%s", counted, e.logs)
		}
	})

	t.Run("The members of the envelope written after the fiche take their place", func(t *testing.T) {
		e := &secondPassEnv{immediateEnv: newImmediateEnv(t)}
		e.id = e.link(t, e.userID, "https://example.com/a", nil, source("Un contenu sans chiffre."))
		in := as(tipInput(e.categoryID(t, e.userID, "Dev")), `, "language": "de", "freshness": "dated", "content_ok": false, "content_issue": "Page coupée."}`)
		e.answer(valid(t, "", in.without("language").without("freshness").without("content_ok").without("content_issue")))
		it := e.mustAnalyze(t, e.id)
		e.wantFiche(t, it, json.RawMessage(written), 1)
		if it.Status != "analyzed" || ptrString(it.Language) != "de" || ptrString(it.Freshness) != "dated" || it.ContentOK == nil || *it.ContentOK ||
			ptrString(it.ContentIssue) != "Page coupée." {
			t.Errorf("item %+v, want the members that the text holds", it)
		}
		for _, line := range e.logLines(t) {
			if line["msg"] == "immediate analysis" && (line["fiche_as_text"] != float64(1) || line["removed_members"] != nil) {
				t.Errorf("line %v, want one fiche as text and no removed member", line)
			}
		}
	})

	t.Run("a second pass reads it too", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.lacking(t, analysistest.Answered(valid(t, "", tipInput(e.categoryID(t, e.userID, "Dev")).with("fiche", string(tipOf(throughputsSecond))))))
		e.wantFiche(t, e.mustAnalyze(t, e.id), tipOf(throughputsSecond), 2)
		for _, line := range e.logLines(t) {
			if line["msg"] == "second pass" && line["fiche_as_text"] != float64(1) {
				t.Errorf("line %v, want its fiche as text counted", line)
			}
		}
	})

	// The member that the model wrote twice in the gate runs (design D15).
	const when = `"when_to_use":"Pour une seule instance."`
	twice := strings.Replace(written, `"when_to_use":null`, when, 1)
	t.Run("A second copy of a member of the fiche is left out", func(t *testing.T) {
		for _, change := range []func(in input) input{
			func(in input) input { return in.with("fiche", twice+`, "best_time": "", `+when+`}`) },
			func(in input) input {
				return in.with("fiche", json.RawMessage(twice)).with("when_to_use", "Pour une seule instance.")
			},
		} {
			e := &secondPassEnv{immediateEnv: newImmediateEnv(t)}
			e.id = e.link(t, e.userID, "https://example.com/a", nil, source("Un contenu sans chiffre."))
			e.answer(valid(t, "", change(tipInput(e.categoryID(t, e.userID, "Dev")).with("type", map[string]any{"key": "resource"}))))
			e.wantFiche(t, e.mustAnalyze(t, e.id), json.RawMessage(twice), 1)
		}
	})

	// Each first answer is rejected with an attempt counted, then the second one is written.
	for name, fiches := range map[string][]string{
		"A second copy with another value rejects the answer":              {twice + `, "when_to_use": "Pour deux instances."}`},
		"A member of the fiche written only outside it rejects the answer": {written + `, ` + when + `}`},
		"A member of the envelope with another value rejects the answer":   {written + `, "content_ok": false}`},
		"A new fact after a fiche written as text rejects the answer":      {written + `, "remarks": ["Refus avec HTTP 429."]}`},
		"A broken fiche text rejects the answer": {
			written[:len(written)-20], strings.Replace(written, `"alternatives":[]`, `"alternatives":[{"name":"a","}"]`, 1),
			written + " Voilà la fiche.", strings.Replace(written, `"url":null`, `"url":null,"url":null`, 1),
		},
	} {
		t.Run(name, func(t *testing.T) {
			for _, fiche := range fiches {
				e := &secondPassEnv{immediateEnv: newImmediateEnv(t)}
				e.id = e.link(t, e.userID, "https://example.com/a", nil, source("Un contenu sans chiffre."))
				in := tipInput(e.categoryID(t, e.userID, "Dev"))
				e.answer(valid(t, "", in.with("type", map[string]any{"key": "resource"}).with("fiche", fiche)), valid(t, "", in))
				var attempts int64
				e.duringSecond(func(context.Context) { attempts = e.item(t, e.userID, e.id).Attempts })
				it := e.mustAnalyze(t, e.id)
				if attempts != 1 {
					t.Errorf("%d attempts after %q, want 1", attempts, fiche)
				}
				e.wantFiche(t, it, tipFiche, 2)
				if strings.Contains(e.logs.String(), "fiche_as_text") || strings.Contains(e.logs.String(), "DISTINCTIVE") {
					t.Errorf("a text that was not read is counted or quoted:\n%s", e.logs)
				}
			}
		})
	}
}

// « A useful member in the wrong place becomes a free section » (RG-35, RG-103, free-sections design D15).
func TestMisplacedMembers(t *testing.T) {
	t.Parallel()
	const (
		points  = `["Avec trois instances, 30 appels DISTINCTIVE.","Ne pas partager la limite."]`
		section = `{"heading":"Points clés","body":"Avec trois instances, 30 appels DISTINCTIVE.\nNe pas partager la limite."}`
	)
	resource := json.RawMessage(resourceFiche)
	want := withSections(resource, "["+section+"]")
	fiche := func(raw string) func(input) input {
		return func(in input) input {
			return in.with("fiche", json.RawMessage(strings.TrimSuffix(resourceFiche, "}")+raw+`}`))
		}
	}
	// moves analyses now a link of content, answered once by change of a resource, and checks that one
	// member moved, counted without a word of it.
	moves := func(t *testing.T, content string, change func(in input) input) *secondPassEnv {
		t.Helper()
		e := &secondPassEnv{immediateEnv: newImmediateEnv(t)}
		e.id = e.link(t, e.userID, "https://example.com/a", nil, source(content))
		in := tipInput(e.categoryID(t, e.userID, "Dev")).with("type", map[string]any{"key": "resource"}).with("fiche", resource)
		e.answer(valid(t, "", change(in)))
		it := e.mustAnalyze(t, e.id)
		e.wantFiche(t, it, want, 1)
		if it.Status != "analyzed" || it.Attempts != 0 {
			t.Errorf("item %s, %d attempts; want analyzed, 0", it.Status, it.Attempts)
		}
		counted := false
		for _, line := range e.logLines(t) {
			counted = counted || line["msg"] == "immediate analysis" && line["moved_members"] == float64(1)
		}
		if !counted || strings.Contains(e.logs.String(), "DISTINCTIVE") || strings.Contains(e.logs.String(), "key_points") {
			t.Errorf("want one moved member counted, neither named nor quoted:\n%s", e.logs)
		}
		return e
	}

	t.Run("Key points borrowed by a resource become a free section", func(t *testing.T) {
		e := moves(t, "Un contenu sans chiffre.", fiche(`,"key_points":`+points))
		found, err := e.st.ListItems(context.Background(), e.userID, store.ListQuery{Words: []string{"instances"}, Limit: 10})
		if err != nil || len(found) != 1 {
			t.Errorf("search for the moved text = %v, %v; want the item", found, err)
		}
	})

	t.Run("A member written beside the fiche or after its text moves too", func(t *testing.T) {
		moves(t, "Un contenu sans chiffre.", func(in input) input { return in.with("key_points", json.RawMessage(points)) })
		moves(t, "Un contenu sans chiffre.", func(in input) input {
			return in.with("fiche", resourceFiche+`, "best_time": "", "key_points": `+points+`}`)
		})
	})

	t.Run("A moved fact is held by the fiche", func(t *testing.T) {
		moves(t, "La limite permet 30 appels.", fiche(`,"key_points":`+points)) // one call: no second pass
	})

	t.Run("A moved member may be the fifth section", func(t *testing.T) {
		const own = `{"heading":"a","body":"a"},{"heading":"b","body":"b"},{"heading":"c","body":"c"},{"heading":"d","body":"d"}`
		e := &secondPassEnv{immediateEnv: newImmediateEnv(t)}
		e.id = e.link(t, e.userID, "https://example.com/a", nil, source("Un contenu sans chiffre."))
		in := tipInput(e.categoryID(t, e.userID, "Dev")).with("type", map[string]any{"key": "resource"})
		e.answer(valid(t, "", fiche(`,"extra_sections":[`+own+`],"key_points":`+points)(in)))
		it := e.mustAnalyze(t, e.id)
		e.wantFiche(t, it, withSections(resource, "["+own+","+section+"]"), 1)
		if it.Status != "analyzed" || it.Attempts != 0 {
			t.Errorf("item %s, %d attempts; want analyzed, 0", it.Status, it.Attempts)
		}
	})

	t.Run("a moved member is counted on the line of the batch", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		in := tipInput(e.categoryID(t, e.userID, "Dev")).with("type", map[string]any{"key": "resource"})
		e.ended(b, valid(t, ids[0], fiche(`,"key_points":`+points)(in)))
		e.followAll(t, e.cfg)
		wantAnalysed(t, e.item(t, e.userID, ids[0]), want)
		counted := false
		for _, line := range e.logLines(t) {
			counted = counted || line["msg"] == "analysis follow-up" && line["moved_members"] == float64(1)
		}
		if !counted {
			t.Errorf("no line counts one moved member:\n%s", e.logs)
		}
	})

	t.Run("A member that cannot be a free section rejects the answer", func(t *testing.T) {
		for name, raw := range map[string]string{
			"an unknown name": `,"remarks":` + points, "another shape": `,"key_points":{"a":"Deux mots."}`,
			"the same heading": `,"extra_sections":[` + section + `],"key_points":["Encore un point."]`,
		} {
			e := &secondPassEnv{immediateEnv: newImmediateEnv(t)}
			e.id = e.link(t, e.userID, "https://example.com/a", nil, source("Un contenu sans chiffre."))
			in := tipInput(e.categoryID(t, e.userID, "Dev")).with("type", map[string]any{"key": "resource"})
			e.answer(valid(t, "", fiche(raw)(in)), valid(t, "", in.with("fiche", resource)))
			var attempts int64
			e.duringSecond(func(context.Context) { attempts = e.item(t, e.userID, e.id).Attempts })
			it := e.mustAnalyze(t, e.id)
			if attempts != 1 {
				t.Errorf("%s: %d attempts after the first answer, want 1", name, attempts)
			}
			e.wantFiche(t, it, resource, 2)
		}
	})
}

// The scenarios of « An empty string stands for an unknown value » (haiku-5-5, design D13).
func TestEmptyStringsOfAResponse(t *testing.T) {
	t.Parallel()

	t.Run("An empty string is stored as null", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.apply(t, b, valid(t, ids[0], techInput(e.categoryID(t, e.userID, "Dev"), techFiche("", `,"caption":""`)).with("content_issue", "")))
		it := e.item(t, e.userID, ids[0])
		if it.Status != "analyzed" || it.ContentIssue != nil || string(it.FicheJSON) != techFiche("", `,"caption":null`) {
			t.Errorf("item %s, content issue %v, fiche %s; want analyzed, null, a null caption in its place", it.Status, it.ContentIssue, it.FicheJSON)
		}
		if strings.Contains(e.logs.String(), "removed_members") {
			t.Errorf("an empty string is counted as a removed member:\n%s", e.logs)
		}
	})

	t.Run("An empty string is not an address", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.link(t, e.userID, "https://example.com/a", nil, full)
		fiche := `{"template":"resource","name":"Outil","what_it_is":"Un outil.","use_cases":["Tester."],"when_to_use":"","url":"","pricing":"","alternatives":[]}`
		e.answer(valid(t, "", tipInput(e.categoryID(t, e.userID, "Dev")).with("type", map[string]any{"key": "resource"}).with("fiche", json.RawMessage(fiche))))
		it := e.mustAnalyze(t, id)
		if want := strings.ReplaceAll(fiche, `""`, "null"); it.Status != "analyzed" || string(it.FicheJSON) != want {
			t.Errorf("item %s, fiche %s\nwant analyzed, %s", it.Status, it.FicheJSON, want)
		}
		if strings.Contains(e.logs.String(), "removed_links") {
			t.Errorf("an empty string is counted as a removed link:\n%s", e.logs)
		}
	})

	t.Run("An empty string where the schema wants a text rejects the response", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.apply(t, b, valid(t, ids[0], tipInput(e.categoryID(t, e.userID, "Dev")).with("title", "")))
		e.wantRejected(t, ids[0], 1)
	})
}

// « Removed members are counted, not named » (haiku-5-5, design D5), in a batch and in an
// immediate analysis.
func TestRemovedMembersLogs(t *testing.T) {
	t.Parallel()
	withMember := func(t *testing.T, categoryID int64) input {
		return tipInput(categoryID).with("fiche", json.RawMessage(strings.TrimSuffix(string(tipFiche), "}")+`,"DISTINCTIVE":null}`))
	}
	wantCount := func(t *testing.T, e *env, msg string) {
		t.Helper()
		found := false
		for _, line := range e.logLines(t) {
			found = found || line["msg"] == msg && line["removed_members"] == float64(1)
		}
		if !found {
			t.Errorf("no line %q counts one removed member in:\n%s", msg, e.logs)
		}
		if strings.Contains(e.logs.String(), "DISTINCTIVE") {
			t.Errorf("a log line names the removed member:\n%s", e.logs)
		}
	}

	t.Run("Removed members are counted, not named", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.ended(b, valid(t, ids[0], withMember(t, e.categoryID(t, e.userID, "Dev"))))
		e.followAll(t, e.cfg)
		e.wantStatus(t, e.userID, ids[0], "analyzed")
		wantCount(t, e.env, "analysis follow-up")
	})

	t.Run("a rejected response counts its removed members too", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.ended(b, valid(t, ids[0], withMember(t, e.categoryID(t, e.userID, "Dev")).without("title")))
		e.followAll(t, e.cfg)
		e.wantRejected(t, ids[0], 1)
		wantCount(t, e.env, "analysis follow-up")
	})

	t.Run("an immediate analysis counts them on its line", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.link(t, e.userID, "https://example.com/a", nil, full)
		answer := e.validTip(t, analysis.Usage{})
		answer.ToolCalls = []analysis.ToolCall{withMember(t, e.categoryID(t, e.userID, "Dev")).call(t)}
		e.answer(answer)
		if it := e.mustAnalyze(t, id); it.Status != "analyzed" {
			t.Fatalf("item is %s, want analyzed", it.Status)
		}
		wantCount(t, e.env, "immediate analysis")
	})
}

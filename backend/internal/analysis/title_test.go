package analysis_test

import (
	"bytes"
	"encoding/json"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The title of the user around the analyses (RG-163, ADR-0060, item-title design D2, D3): what an analysis
// writes, and the mandatory test of RG-12 for the paths of an analysis, those of the comparisons and of the
// web searches being in internal/httpapi. One subtest per scenario, named after it.

const (
	// canary is a word that only the title of the user holds.
	canary    = "zanzibar"
	userTitle = "Mon " + canary + " du soir"
	pageTitle = "Tuning SQLite"
)

// retitle gives the item id of the user their own title, as the app does.
func (e *resultsEnv) retitle(t *testing.T, id, title string) {
	t.Helper()
	if _, err := e.st.EditItem(t.Context(), e.userID, id, store.ItemEdit{Title: store.Change[string]{Set: true, Value: &title}}); err != nil {
		t.Fatalf("EditItem: %v", err)
	}
}

// wantTitles checks the title shown of the item id of the user, and the one of Hippo beside it.
func (e *resultsEnv) wantTitles(t *testing.T, id, title, given string) {
	t.Helper()
	it := e.item(t, e.userID, id)
	if it.Status != "analyzed" || it.Title != title || it.GivenTitle == nil || *it.GivenTitle != given || !slices.Equal(it.UserEdited, []string{"title"}) {
		t.Errorf("item %s titled %q, given %v, user_edited %v; want analyzed, %q, %q, [title]",
			it.Status, it.Title, it.GivenTitle, it.UserEdited, title, given)
	}
}

// wantNoCanary checks every byte the AI service received, in batches batches and calls direct calls.
func (e *resultsEnv) wantNoCanary(t *testing.T, batches, calls int) {
	t.Helper()
	bodies := e.ai.MessageBodies()
	if len(e.ai.Bodies()) != batches || len(bodies) != calls {
		t.Fatalf("%d batches and %d direct calls, want %d and %d\n%s", len(e.ai.Bodies()), len(bodies), batches, calls, e.logs)
	}
	for _, b := range e.ai.Bodies() {
		bodies = append(bodies, b.Raw)
	}
	for _, raw := range bodies {
		if at := bytes.Index(raw, []byte(canary)); at >= 0 {
			t.Errorf("the AI service received the title of the user: …%s…", raw[max(0, at-120):min(len(raw), at+40)])
		}
	}
}

func TestAnalysisLeavesTheTitleOfTheUser(t *testing.T) {
	t.Parallel()

	t.Run("An analysis leaves the title of the user", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.analysed(t)
		e.retitle(t, id, userTitle)
		dev := e.categoryID(t, e.userID, "Dev")

		e.answer(valid(t, "", tipInput(dev).with("title", "Un titre du jour")))
		e.mustAnalyze(t, id)
		e.wantTitles(t, id, userTitle, "Un titre du jour")

		e.requeue(t, id)
		b := e.sent(t, e.userID, e.newBatch(), id)
		e.apply(t, b, valid(t, id, tipInput(dev).with("title", "Un titre de la nuit")))
		e.wantTitles(t, id, userTitle, "Un titre de la nuit")
	})
}

func TestTitleOfTheUserNeverLeaves(t *testing.T) {
	t.Parallel()

	t.Run("An analysis receives the title of Hippo", func(t *testing.T) {
		e := newImmediateEnv(t)
		ex := source(throughputs)
		ex.Title = ptr(pageTitle)
		id := e.link(t, e.userID, "https://example.com/jobs", nil, ex)
		e.retitle(t, id, userTitle)

		// By the night, then its second pass: the first fiche lacks a figure.
		e.run(t, e.cfg)
		lacking, complete := e.tipAnswer(t, tipOf(throughputsFirst)), analysistest.Answered(e.tipAnswer(t, tipOf(throughputsSecond)))
		night := lacking
		night.CustomID = id
		e.ended(e.batches(t, e.userID)[0], night)
		e.ai.ScriptMessages(complete, analysistest.Answered(lacking), complete)
		e.followAll(t, e.cfg)
		e.wantNoCanary(t, 1, 1)
		e.wantTitles(t, id, userTitle, "Un titre fictif")

		// At once, then its second pass; the référentiel now shows the item itself.
		e.mustAnalyze(t, id)
		e.wantNoCanary(t, 1, 3)
		e.wantTitles(t, id, userTitle, "Un titre fictif")

		first := e.requestOf(t, id).text(t)
		if !slices.Contains(elementLines(t, first), "titre_original: "+pageTitle) {
			t.Errorf("the first analysis lacks the title of the page:\n%s", first)
		}
		for _, i := range []int{0, 2} { // the second passes
			if text := directRequest(t, e.ai.MessageBodies()[i]).text(t); !strings.Contains(text, "\ntitre: Un titre fictif\n") {
				t.Errorf("a second pass lacks the title of Hippo:\n%s", text)
			}
		}
	})

	t.Run("The examples of a category are the titles of Hippo", func(t *testing.T) {
		e := newImmediateEnv(t)
		dev := e.categoryID(t, e.userID, "Dev")
		e.retitle(t, e.file(t, e.userID, filed{title: "Un élément rangé", category: dev}), userTitle)
		id := e.link(t, e.userID, "https://example.com/public", nil, full)
		e.answer(e.validTip(t, analysis.Usage{Input: 100}))
		e.mustAnalyze(t, id)
		e.link(t, e.userID, "https://example.com/night", nil, full)
		e.run(t, e.cfg)
		e.wantNoCanary(t, 1, 1)
		for what, ref := range map[string]string{
			"direct call": directRequest(t, e.onlyCall(t)).referentiel(t), "batch": sentReferentiel(t, e.onlyBatch(t)),
		} {
			if !slices.Contains(titleLines(t, ref, "Dev"), "Un élément rangé") {
				t.Errorf("%s: the title of Hippo is missing", what)
			}
		}
	})

	// The AI wrote the former title after reading the note: a word that only it holds is the note's, and that
	// of the user must not hide it (Requirement « The title of the user never leaves »).
	t.Run("a question is judged by the title of Hippo", func(t *testing.T) {
		for question, want := range map[string]string{
			"Quel aspirateur plairait à Camille ?": "", "Quel aspirateur est garanti deux ans ?": "Quel aspirateur est garanti deux ans ?",
		} {
			e := newResultsEnv(t)
			id := e.link(t, e.userID, "https://example.com/a", ptr("cadeau pour Camille"), source("Trois aspirateurs comparés."))
			dev := e.categoryID(t, e.userID, "Dev")
			e.apply(t, e.sent(t, e.userID, e.newBatch(), id), valid(t, id, tipInput(dev).with("title", "Un aspirateur pour Camille")))
			e.setNote(t.Context(), t, id, "")
			e.retitle(t, id, userTitle)
			e.requeue(t, id)
			e.apply(t, e.sent(t, e.userID, e.newBatch(), id), valid(t, id, tipInput(dev).asking(question)))
			e.wantQuestion(t, id, want)
		}
	})
}

// requestOf is the request of the item id in the only batch received.
func (e *resultsEnv) requestOf(t *testing.T, id string) request {
	t.Helper()
	var parsed body
	if err := json.Unmarshal(e.onlyBatch(t), &parsed); err != nil {
		t.Fatal(err)
	}
	return parsed.of(t, id)
}

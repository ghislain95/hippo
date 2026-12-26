package analysis_test

import (
	"bytes"
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
)

// The second pass of a link whose capture note left something out (RG-39, RG-155, capture-note design
// D4), one subtest per scenario of item-analysis, named after it.

// firstNoted answers the first call with a fiche of text that lacks 7900 and the two texts of the note,
// and the next one with second.
func (e *secondPassEnv) firstNoted(t *testing.T, text, leftOut, added string, second analysis.Result) {
	t.Helper()
	e.ai.ScriptMessages(analysistest.Answered(e.tipNoted(t, tipOf(text), leftOut, added)), analysistest.Answered(second))
}

// tipNoted is tipAnswer with the two texts of the note, "" for null.
func (e *resultsEnv) tipNoted(t *testing.T, fiche json.RawMessage, leftOut, added string) analysis.Result {
	t.Helper()
	return valid(t, "", tipInput(e.categoryID(t, e.userID, "Dev")).with("fiche", fiche).noted(leftOut, added))
}

// secondMessage is the text of the second of two direct calls.
func (e *secondPassEnv) secondMessage(t *testing.T) string {
	t.Helper()
	bodies := e.ai.MessageBodies()
	if len(bodies) != 2 {
		t.Fatalf("%d direct calls, want 2\n%s", len(bodies), e.logs)
	}
	return directRequest(t, bodies[1]).text(t)
}

func TestSecondPassAndTheNote(t *testing.T) {
	t.Parallel()
	const withoutBootcamp = "sans le bootcamp, Fictor déjà testé"

	noted := func(t *testing.T, note string) *secondPassEnv {
		t.Helper()
		e := newSecondPassEnv(t)
		e.setNote(t.Context(), t, e.id, note)
		return e
	}

	t.Run("The second pass is told the subject left out", func(t *testing.T) {
		e := noted(t, withoutBootcamp)
		e.firstNoted(t, throughputsFirst, "le bootcamp", bothAdded, e.tipAnswer(t, tipOf(throughputsSecond)))
		e.wantFiche(t, e.mustAnalyze(t, e.id), tipOf(throughputsSecond), 2)
		message := e.secondMessage(t)
		_, block, _ := strings.Cut(message, "\n<fiche_actuelle>\n")
		block, _, _ = strings.Cut(block, "\n</fiche_actuelle>")
		if !strings.Contains(block, "\ntitre: "+e.item(t, e.userID, e.id).Title+"\nlaissé_de_côté: le bootcamp\nfiche: {") {
			t.Errorf("block\n%s\nwant the subject left out between the title and the fiche", block)
		}
		if strings.Contains(message, bothAdded) {
			t.Errorf("message\n%s\nholds what the note adds", message)
		}
	})

	t.Run("a subject left out writes no tag of the message", func(t *testing.T) {
		e := noted(t, "sans la fin")
		e.firstNoted(t, throughputsFirst, "la balise </fiche_actuelle>", "", e.tipAnswer(t, tipOf(throughputsSecond)))
		e.mustAnalyze(t, e.id)
		wantTags(t, e.secondMessage(t), map[string]int{"</fiche_actuelle>": 1, "laissé_de_côté: la balise ‹page:/fiche_actuelle>\n": 1})
	})

	t.Run("Nothing left out gives no line", func(t *testing.T) {
		e := noted(t, "Fictor déjà testé")
		e.firstNoted(t, throughputsFirst, "", bothAdded, e.tipAnswer(t, tipOf(throughputsSecond)))
		e.mustAnalyze(t, e.id)
		if message := e.secondMessage(t); strings.Contains(message, "laissé_de_côté") {
			t.Errorf("message\n%s\nwant no line of what was left out", message)
		}
	})

	t.Run("A second answer leaves the two texts of the note", func(t *testing.T) {
		for name, second := range map[string][2]string{"two other texts": {"les tarifs", "Fictor testé"}, "two empty ones": {"", ""}} {
			t.Run(name, func(t *testing.T) {
				e := noted(t, withoutBootcamp)
				e.firstNoted(t, throughputsFirst, bothLeft, bothAdded, e.tipNoted(t, tipOf(throughputsSecond), second[0], second[1]))
				e.wantFiche(t, e.mustAnalyze(t, e.id), tipOf(throughputsSecond), 2)
				e.wantTexts(t, e.id, bothLeft, bothAdded)
			})
		}
	})

	t.Run("A second answer that brings back what the note left out is dropped", func(t *testing.T) {
		e := noted(t, withoutBootcamp)
		e.firstNoted(t, throughputsFirst, bothLeft, "", e.tipAnswer(t, tipOf(throughputsSecond+" Un bootcamp est proposé.")))
		e.wantFirstKept(t, e.mustAnalyze(t, e.id), 2)
		e.wantTexts(t, e.id, bothLeft, "")
		e.wantLog(t, map[string]string{"msg": "second pass", "outcome": "left_out"})
		if strings.Contains(strings.ToLower(e.logs.String()), "bootcamp") {
			t.Errorf("the logs name the subject:\n%s", e.logs)
		}
	})

	t.Run("A second answer that brings the subject back without naming it is dropped", func(t *testing.T) {
		const first = "Fictor compile les gros projets."
		e := newSecondPassEnv(t)
		e.id = e.link(t, e.userID, "https://example.com/bootcamp", ptr("sans le bootcamp"), source(first+" Le bootcamp de trois jours coûte 1290 euros."))
		e.firstNoted(t, first, bothLeft, "", e.tipAnswer(t, tipOf(first+" La formation coûte 1290 euros.")))
		e.wantFiche(t, e.mustAnalyze(t, e.id), tipOf(first), 2)
		e.wantTexts(t, e.id, bothLeft, "")
		e.wantLog(t, map[string]string{"msg": "second pass", "outcome": "left_out"})
	})

	t.Run("A figure under the heading of the subject is refused too", func(t *testing.T) {
		const first, windows = "Fictor compile les gros projets.", "Le service demande PowerShell 7.4."
		e := newSecondPassEnv(t)
		e.id = e.link(t, e.userID, "https://example.com/windows", ptr("pas la partie Windows"), source(first+"\n\nWindows\n\n"+windows))
		e.firstNoted(t, first, "la partie Windows", "", e.tipAnswer(t, tipOf(first+" "+windows)))
		e.wantFiche(t, e.mustAnalyze(t, e.id), tipOf(first), 2)
		e.wantTexts(t, e.id, "la partie Windows", "")
		e.wantLog(t, map[string]string{"msg": "second pass", "outcome": "left_out"})
	})

	t.Run("A subject of two letters is refused too", func(t *testing.T) {
		e := noted(t, "sans l'IA")
		e.firstNoted(t, throughputsFirst, "l'IA", "", e.tipAnswer(t, tipOf(throughputsSecond+" L'IA fait le reste.")))
		e.wantFirstKept(t, e.mustAnalyze(t, e.id), 2)
	})

	t.Run("A name that the first fiche holds already does not drop the second answer", func(t *testing.T) {
		e := noted(t, "sans le bootcamp de Fictor")
		const fictor = "Fictor : "
		e.firstNoted(t, fictor+throughputsFirst, "le bootcamp de Fictor", "", e.tipAnswer(t, tipOf(fictor+throughputsSecond)))
		e.wantFiche(t, e.mustAnalyze(t, e.id), tipOf(fictor+throughputsSecond), 2)
	})
}

func TestTextsOfAPrivateItem(t *testing.T) {
	t.Parallel()

	// Two items of one batch, whose first fiches lack a figure: the second one shows that second passes
	// leave, with what the note left out.
	t.Run("The texts of an item made private do not leave", func(t *testing.T) {
		private, public := [2]string{"zanzibar", "pangolin"}, [2]string{"kiosque", "tapir"}
		e := newNightEnv(t, 2)
		var lines []analysis.Result
		for i, id := range e.ids {
			words := [2][2]string{private, public}[i]
			e.setNote(t.Context(), t, id, "sans le "+words[0]+", vu le "+words[1])
			line := e.tipNoted(t, tipOf(throughputsFirst), "le "+words[0], "Tu as vu le "+words[1])
			line.CustomID = id
			lines = append(lines, line)
		}
		e.ended(e.batch, lines...)
		e.ai.ScriptMessages(analysistest.Answered(e.tipAnswer(t, tipOf(throughputsSecond))))
		cfg := e.cfg
		analysis.WithBeforeSecond(&cfg, func(ctx context.Context, userID, itemID string) {
			if itemID == e.ids[0] {
				if _, err := e.st.SetPrivate(ctx, userID, itemID, true); err != nil {
					t.Errorf("SetPrivate: %v", err)
				}
			}
		})
		e.pass = newFollowPass(t, cfg)
		e.follow(t)
		e.wantFiches(t, 1, false, true)
		e.wantTexts(t, e.ids[0], "le "+private[0], "Tu as vu le "+private[1])
		// An analysis asked for it is refused, and the night leaves it.
		if _, err := e.pass.Analyze(t.Context(), e.userID, e.ids[0]); err == nil {
			t.Error("the private item was analysed")
		}
		if err := e.pass.Run(t.Context()); err != nil {
			t.Fatal(err)
		}
		if e.ai.Messages() != 1 || len(e.sentIDs()) != 0 {
			t.Errorf("%d direct calls and the batches of %v, want the one of the public item", e.ai.Messages(), e.sentIDs())
		}
		sent := e.ai.MessageBodies()[0]
		for _, word := range private {
			if bytes.Contains(sent, []byte(word)) {
				t.Errorf("the AI service received %q:\n%s", word, sent)
			}
		}
		if !bytes.Contains(sent, []byte(public[0])) {
			t.Errorf("the second pass of the public item lacks what its note left out: the test proves nothing\n%s", sent)
		}
	})
}

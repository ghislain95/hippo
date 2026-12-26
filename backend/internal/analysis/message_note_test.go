package analysis_test

import (
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
)

// TestMessageSaysNoNote follows the requirement « The message always says whether there is a capture note »
// of item-analysis (capture-note design D5), one subtest per scenario, named after it.
func TestMessageSaysNoNote(t *testing.T) {
	t.Parallel()
	const none = "\nnote_de_capture: aucune\n"
	wantNone := func(t *testing.T, message string) {
		t.Helper()
		if block := elementBlock(t, message); !strings.HasSuffix(block, none) || strings.Count(block, "note_de_capture") != 1 {
			t.Errorf("<element> block\n%s\nwant it to end with %q", block, none)
		}
	}

	t.Run("A link without capture note says so", func(t *testing.T) {
		for name, cleared := range map[string]bool{"never written": false, "cleared": true} {
			t.Run(name, func(t *testing.T) {
				e := newResultsEnv(t)
				id := e.link(t, e.userID, "https://example.com/a", nil, source("Un article."))
				if cleared {
					e.setNote(t.Context(), t, id, "sans les prix")
					e.setNote(t.Context(), t, id, "")
				}
				wantNone(t, e.messageOf(t, id))
			})
		}
	})

	t.Run("An image without capture note says so", func(t *testing.T) {
		e := newImmediateEnv(t)
		id, _ := e.image(t, e.userID, imagetest.JPEG(64, 48), "image/jpeg", nil)
		e.answer(e.texts(t, "", "", ""))
		e.mustAnalyze(t, id)
		wantNone(t, directRequest(t, e.onlyCall(t)).content(t)[0].Text)
	})

	t.Run("The text of a note item is not its capture note", func(t *testing.T) {
		const text = "Rappeler le plombier"
		e := newResultsEnv(t)
		message := e.messageOf(t, e.note(t, e.userID, text))
		wantNone(t, message)
		if !strings.HasSuffix(message, "<contenu>\n"+text+"\n</contenu>") {
			t.Errorf("message\n%s\nwant the text in the content", message)
		}
	})

	t.Run("The second pass says so too", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.link(t, e.userID, "https://example.com/a", nil, source("Le délai passe à 45 secondes"))
		e.ai.ScriptMessages(analysistest.Answered(e.techAnswer(t, tagFiche(t, "Le délai change.", "aucun"))),
			analysistest.Answered(e.techAnswer(t, tagFiche(t, "Le délai passe à 45 secondes.", "aucun"))))
		e.mustAnalyze(t, id)
		bodies := e.ai.MessageBodies()
		if len(bodies) != 2 {
			t.Fatalf("%d calls, want 2", len(bodies))
		}
		wantNone(t, directRequest(t, bodies[1]).text(t))
	})
}

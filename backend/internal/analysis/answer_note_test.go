package analysis_test

import (
	"context"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The question an answer gives, when the capture note is no longer the one the AI read, or when a
// former title tells it (RG-12, RG-34, analysis-prompt-13 design D6): one subtest per scenario of
// « An analysis keeps the question to search, for a link only », on the batch and on a direct call.

// setNote replaces the capture note of the item id of the user, "" to erase it, as the app does.
func (e *resultsEnv) setNote(ctx context.Context, t *testing.T, id, note string) {
	t.Helper()
	var value *string
	if note != "" {
		value = &note
	}
	if _, err := e.st.EditItem(ctx, e.userID, id, store.ItemEdit{UserNote: store.Change[string]{Set: true, Value: value}}); err != nil {
		t.Errorf("EditItem: %v", err)
	}
}

func TestAnswerQuestionAndNote(t *testing.T) {
	t.Parallel()
	const (
		personal = "Quel aspirateur plairait à Camille ?"
		general  = "Quel aspirateur est garanti deux ans ?"
		content  = "Trois aspirateurs comparés."
	)
	gift := func(t *testing.T, e *resultsEnv) string {
		t.Helper()
		return e.link(t, e.userID, "https://example.com/a", ptr("cadeau pour Camille"), source(content))
	}
	asked := func(t *testing.T, e *resultsEnv, id, question string) analysis.Result {
		t.Helper()
		return valid(t, id, tipInput(e.categoryID(t, e.userID, "Dev")).asking(question))
	}
	// notes are what the user may do of the note while the AI has it: no question is kept, even one
	// that tells nothing, since what the AI read is no longer known.
	notes := map[string]string{"erased": "", "changed": "à comparer"}

	t.Run("A capture note changed during the batch drops the question", func(t *testing.T) {
		for what, note := range notes {
			t.Run(what, func(t *testing.T) {
				e := newResultsEnv(t)
				id := gift(t, e)
				b := e.sent(t, e.userID, e.newBatch(), id)
				e.setNote(t.Context(), t, id, note)
				e.apply(t, b, asked(t, e, id, personal))
				e.wantQuestion(t, id, "")
			})
		}
	})

	t.Run("A capture note changed before the batch leaves drops the question", func(t *testing.T) {
		e := newResultsEnv(t)
		id := gift(t, e)
		analysis.WithBeforeSubmit(&e.cfg, func(ctx context.Context, _ string, _ []string) { e.setNote(ctx, t, id, "") })
		e.run(t, e.cfg) // the request holds the note of before
		e.apply(t, e.batches(t, e.userID)[0], asked(t, e, id, personal))
		e.wantQuestion(t, id, "")
	})

	t.Run("A capture note changed during a direct call drops the question", func(t *testing.T) {
		for what, note := range notes {
			t.Run(what, func(t *testing.T) {
				e := newImmediateEnv(t)
				id := gift(t, e.resultsEnv)
				e.answer(asked(t, e.resultsEnv, "", personal))
				e.ai.OnMessage(func(ctx context.Context, _ int) { e.setNote(ctx, t, id, note) })
				e.mustAnalyze(t, id)
				e.wantQuestion(t, id, "")
			})
		}
	})

	t.Run("a note that did not change keeps a question that tells nothing of it", func(t *testing.T) {
		e := newResultsEnv(t)
		id := gift(t, e)
		e.run(t, e.cfg)
		if _, err := e.st.EditItem(t.Context(), e.userID, id, store.ItemEdit{IsPinned: ptr(true)}); err != nil {
			t.Fatal(err)
		}
		e.apply(t, e.batches(t, e.userID)[0], asked(t, e, id, general))
		e.wantQuestion(t, id, general)

		now := newImmediateEnv(t)
		id = gift(t, now.resultsEnv)
		now.answer(asked(t, now.resultsEnv, "", general))
		now.mustAnalyze(t, id)
		now.wantQuestion(t, id, general)
	})

	// titled is a link analysed with a title that repeats its note, erased since.
	titled := func(t *testing.T, e *resultsEnv) string {
		t.Helper()
		id := gift(t, e)
		b := e.sent(t, e.userID, e.newBatch(), id)
		e.apply(t, b, valid(t, id, tipInput(e.categoryID(t, e.userID, "Dev")).with("title", "Un aspirateur pour Camille")))
		e.setNote(t.Context(), t, id, "")
		e.requeue(t, id)
		return id
	}

	t.Run("A word that only a title of the AI has drops the question", func(t *testing.T) {
		for question, want := range map[string]string{personal: "", general: general} {
			e := newResultsEnv(t)
			id := titled(t, e)
			e.apply(t, e.sent(t, e.userID, e.newBatch(), id), asked(t, e, id, question))
			e.wantQuestion(t, id, want)

			now := newImmediateEnv(t)
			id = titled(t, now.resultsEnv)
			now.answer(asked(t, now.resultsEnv, "", question))
			now.mustAnalyze(t, id)
			now.wantQuestion(t, id, want)
		}
	})

	t.Run("a word that only the title of the page has does not", func(t *testing.T) {
		e := newResultsEnv(t)
		text := "Les nouveautés de cette version."
		id := e.link(t, e.userID, "https://example.com/b", nil, store.Extraction{Mode: "full", Title: ptr("Blender 4.2"), ContentText: &text})
		question := "Quelles sont les limites de Blender 4.2 ?"
		e.apply(t, e.sent(t, e.userID, e.newBatch(), id), asked(t, e, id, question))
		e.wantQuestion(t, id, question)
	})
}

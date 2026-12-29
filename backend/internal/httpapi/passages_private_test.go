package httpapi_test

import (
	"bytes"
	"slices"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
)

// The mandatory test of RG-12 for what a user writes in a fiche (RG-164, ADR-0062, fiche-passages design D6),
// on the paths that follow the analyses: from the capture to an AI service that keeps every byte, the
// extraction worker, the pass and SQLite being real. Those of an analysis are in
// internal/analysis/passages_test.go. One subtest per scenario of
// openspec/changes/fiche-passages/specs/item-analysis, named after it.

// passaged does to the fiche of id, the analysed item of c, everything a user can: a passage changed, one
// added, one annotated, and one of a former fiche, under « Noté par toi ». Each holds a word of its own.
func (f *comparing) passaged(t *testing.T, id string, c content) {
	t.Helper()
	item := f.detail(t, id)
	records := []members{
		did(t, item, 1, "changed", "tip", "Une astuce à moi, "+c.word+"zanzibar."),
		did(t, item, 2, "added", "steps/0", "Puis "+c.word+"pangolin."),
		did(t, item, 3, "annotated", "steps/0", "Vu, "+c.word+"wombat."),
		did(t, item, 4, "changed", "steps/0", "Avant, "+c.word+"samarcande.").with("analyzed_at", "2026-01-02T03:04:05Z"),
	}
	for _, record := range records {
		f.written(t, id, record)
	}
	wantPassages(t, f.detail(t, id), records...)
	for _, word := range wordsOfUser(c) {
		wantIDs(t, word, f.search(t, word).IDs, id) // it is in what the search reads
	}
}

func wordsOfUser(c content) []string {
	return []string{c.word + "zanzibar", c.word + "pangolin", c.word + "wombat", c.word + "samarcande"}
}

// wantFichesOfHippo checks that sent, some bodies the service received, hold the text of Hippo that the user
// of each of contents changed, and that nothing it ever received holds a word of theirs.
func (f *comparing) wantFichesOfHippo(t *testing.T, sent [][]byte, contents ...content) {
	t.Helper()
	for _, c := range contents {
		if !slices.ContainsFunc(sent, func(body []byte) bool { return bytes.Contains(body, []byte("Une astuce, "+c.word+"fiche.")) }) {
			t.Errorf("the text of Hippo for %s did not leave: the test proves nothing", c.word)
		}
		wantNoWord(t, f.received(), wordsOfUser(c)...)
	}
}

func withWeb(t *testing.T) func(*analysis.PassConfig) {
	return func(cfg *analysis.PassConfig) {
		t.Helper()
		web, err := prompt.LoadWeb()
		if err != nil {
			t.Fatal(err)
		}
		cfg.Web = &web
	}
}

func TestPassagesNeverLeave(t *testing.T) {
	t.Parallel()

	t.Run("An automatic comparison receives the fiches of Hippo", func(t *testing.T) {
		f := newRequesting(t)
		f.links(t, addsNothingCited)
		older, newer := content{"belette", []string{"Parlotte"}}, content{"albatros", []string{"Parlotte"}}
		ids := f.analysedAll(t, older, newer)
		f.passaged(t, ids[0], older)
		f.passaged(t, ids[1], newer)
		f.settled(t, 1)
		f.wantFichesOfHippo(t, f.comparisons.MessageBodies(), older, newer)
		f.wantLinks(t, ids[0], linkBody{ids[1], "completed_by", addsNothingCited})
	})

	t.Run("A comparison a note asks for receives the fiches of Hippo", func(t *testing.T) {
		f := newRequesting(t)
		other, asking := content{"belette", []string{"Parlotte"}}, content{"albatros", []string{}}
		otherID := f.analysedAll(t, other)[0]
		askingID := f.asksAs(t, asking, "Compare avec Parlotte.")
		f.passaged(t, otherID, other)
		f.passaged(t, askingID, asking)
		f.requested(t, 0, 1)
		f.wantFichesOfHippo(t, f.tables.MessageBodies(), other, asking)
		f.wantStates(t, askingID, "compare answered "+otherID)
	})

	t.Run("A web search receives the fiche of Hippo", func(t *testing.T) {
		f := newRequesting(t, withWeb(t))
		questioned, asking := content{"civette", []string{}}, content{"albatros", []string{}}
		questionedID := f.analysedAll(t, questioned)[0]
		askingID := f.asksAs(t, asking, "Cherche le prix.")
		f.passaged(t, questionedID, questioned)
		f.passaged(t, askingID, asking)
		f.requested(t, 2, 0)
		f.wantFichesOfHippo(t, f.searches.MessageBodies(), questioned, asking)
		f.wantSupplement(t, questionedID, foundPrice)
		f.wantStates(t, askingID, "web answered")
	})

	t.Run("A private item with passages sends nothing", func(t *testing.T) {
		f := newRequesting(t, withWeb(t))
		f.links(t, addsNothingCited)
		secret, public := content{"albatros", []string{"Parlotte"}}, content{"belette", []string{"Parlotte"}}
		secretID := f.asksAs(t, secret, asksBoth)
		publicID := f.analysedAll(t, public)[0]
		f.passaged(t, secretID, secret)
		f.passaged(t, publicID, public)
		f.turnPrivate(t, secretID)
		before := len(f.received())
		f.clock.Advance(24 * time.Hour)
		if err := f.pass.Run(t.Context()); err != nil {
			t.Fatalf("Run: %v", err)
		}
		if err := f.pass.Follow(t.Context()); err != nil {
			t.Fatalf("Follow: %v", err)
		}
		since := f.received()
		if len(since) != before+1 { // the search of the public one, which shows that the night runs
			t.Errorf("%d bodies left in the night, want one", len(since)-before)
		}
		f.wantFichesOfHippo(t, f.searches.MessageBodies(), public)
		wantNoWord(t, f.searches.MessageBodies(), secret.words()...)
		wantNoWord(t, slices.Concat(f.comparisons.MessageBodies(), f.tables.MessageBodies()), secret.words()...)
		wantNoWord(t, since, wordsOfUser(secret)...)
	})
}

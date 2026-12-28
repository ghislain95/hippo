package httpapi_test

import (
	"bytes"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
)

// The mandatory test of RG-12 for the title of the user (RG-163, ADR-0060, item-title design D3), on the
// paths that follow the analyses: from the capture to an AI service that keeps every byte, the extraction
// worker, the pass and SQLite being real. Those of an analysis are in internal/analysis/title_test.go. One
// subtest per scenario of openspec/changes/item-title/specs/item-analysis, named after it.

// userWord is the word that only the title given to c by its user holds.
func userWord(c content) string { return c.word + "zanzibar" }

// renamed gives id, the analysed item of c, a title of its user.
func (f *comparing) renamed(t *testing.T, id string, c content) {
	t.Helper()
	wantTitles(t, f.retitled(t, id, "Mon "+userWord(c)), "Mon "+userWord(c), "Un essai, "+c.word+"titre")
}

// wantTitlesOfHippo checks that sent, some bodies the service received, hold the title Hippo gave to each of
// contents, and that nothing it ever received holds a word of their user.
func (f *comparing) wantTitlesOfHippo(t *testing.T, sent [][]byte, contents ...content) {
	t.Helper()
	for _, c := range contents {
		if !slices.ContainsFunc(sent, func(body []byte) bool { return bytes.Contains(body, []byte("Un essai, "+c.word+"titre")) }) {
			t.Errorf("the title Hippo gave to %s did not leave: the test proves nothing", c.word)
		}
		wantNoWord(t, f.received(), userWord(c))
	}
}

func TestTitleOfTheUserNeverLeaves(t *testing.T) {
	t.Parallel()

	t.Run("A comparison receives the titles of Hippo", func(t *testing.T) {
		f := newRequesting(t)
		f.links(t, addsNothingCited)
		older, newer := content{"belette", []string{"Parlotte"}}, content{"albatros", []string{"Parlotte"}}
		olderID := f.analysedAll(t, older)[0]
		newerID := f.asksAs(t, newer, "Compare avec Parlotte.")
		f.renamed(t, olderID, older)
		f.renamed(t, newerID, newer)
		f.requested(t, 0, 1)
		if got := f.comparisons.Messages(); got != 1 {
			t.Fatalf("%d comparisons left, want 1\n%s", got, f.logs)
		}
		f.wantTitlesOfHippo(t, f.comparisons.MessageBodies(), older, newer)
		f.wantTitlesOfHippo(t, f.tables.MessageBodies(), older, newer)
		f.wantStates(t, newerID, "compare answered "+olderID)
		f.wantLinks(t, olderID, linkBody{newerID, "completed_by", addsNothingCited})
	})

	t.Run("A web search receives the title of Hippo", func(t *testing.T) {
		f := newRequesting(t, func(cfg *analysis.PassConfig) {
			web, err := prompt.LoadWeb()
			if err != nil {
				t.Fatal(err)
			}
			cfg.Web = &web
		})
		questioned, asking := content{"civette", []string{}}, content{"albatros", []string{}}
		questionedID := f.analysedAll(t, questioned)[0]
		askingID := f.asksAs(t, asking, "Cherche le prix.")
		f.renamed(t, questionedID, questioned)
		f.renamed(t, askingID, asking)
		f.requested(t, 2, 0)
		f.wantTitlesOfHippo(t, f.searches.MessageBodies(), questioned, asking)
		f.wantStates(t, askingID, "web answered")
		f.wantSupplement(t, questionedID, foundPrice)
	})

	t.Run("a note finds the fiche by the title of the user, which stays home", func(t *testing.T) {
		f := newRequesting(t)
		other := content{"belette", []string{}} // no subject: only its title can bring it
		otherID := f.analysedAll(t, other)[0]
		f.retitled(t, otherID, "Ma Parlotte, "+userWord(other))
		id := f.asksAs(t, asker, "Compare avec Parlotte.")
		f.requested(t, 0, 1)
		f.wantTitlesOfHippo(t, f.tables.MessageBodies(), other)
		f.wantStates(t, id, "compare answered "+otherID)
	})
}

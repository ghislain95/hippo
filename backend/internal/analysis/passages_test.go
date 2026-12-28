package analysis_test

import (
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/fiche"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The mandatory test of RG-12 for what a user writes in a fiche (RG-164, ADR-0062, fiche-passages design D6),
// on the paths of an analysis; those of the comparisons and of the web searches are in internal/httpapi. One
// subtest per scenario of openspec/changes/fiche-passages/specs/item-analysis, named after it.

// did is the record n of what the user does to the passage path of the fiche analysed at, on which Hippo
// wrote hippo: every text of the user holds the canary, and its number.
func did(at time.Time, n int, change, path, hippo string) fiche.Passage {
	p := fiche.Passage{ID: fmt.Sprintf("01KDPASSAGE0000000000%05d", n), Change: change, AnalyzedAt: at, Path: path, HippoText: hippo}
	if change != fiche.Removed {
		text := fmt.Sprintf("Mon %s %d", canary, n)
		p.Text = &text
	}
	return p
}

func (e *resultsEnv) passaged(t *testing.T, id string, passages ...fiche.Passage) {
	t.Helper()
	for _, p := range passages {
		if _, err := e.st.EditItem(t.Context(), e.userID, id, store.ItemEdit{Passage: &p}); err != nil {
			t.Fatalf("EditItem: %v", err)
		}
	}
}

// wantShown checks the lines of the fiche of the item id as its user reads it: those of the test hold no word
// of the user but the canary.
func (e *resultsEnv) wantShown(t *testing.T, id string, lines ...string) {
	t.Helper()
	got := storetest.ItemAnalysisColumns(t, e.path, e.userID, id).ShownText
	if got == nil || !slices.Equal(strings.Split(*got, "\n"), lines) {
		t.Errorf("shown_text = %v, want %q", got, lines)
	}
}

func TestPassagesNeverLeave(t *testing.T) {
	t.Parallel()

	t.Run("A reanalysis receives no passage", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.link(t, e.userID, "https://example.com/jobs", nil, source(throughputs))
		written := tipOf(throughputsSecond, "Relancer le banc.")
		e.answer(e.tipAnswer(t, written))
		e.mustAnalyze(t, id)
		write := func() {
			at := *e.item(t, e.userID, id).AnalyzedAt
			e.passaged(t, id, did(at, 1, fiche.Changed, "tip", throughputsSecond), did(at, 2, fiche.Added, "steps/0", "Relancer le banc."),
				did(at, 3, fiche.Annotated, "steps/0", "Relancer le banc."), did(at.Add(-time.Hour), 4, fiche.Changed, "tip", "Une ancienne astuce."))
			e.wantShown(t, id, "Mon zanzibar 1", "Relancer le banc.", "Mon zanzibar 2", "Mon zanzibar 3", "Mon zanzibar 4")
		}

		write()
		e.requeue(t, id)
		e.run(t, e.cfg)
		e.wantNoCanary(t, 1, 1)
		if text := e.requestOf(t, id).text(t); !strings.Contains(text, missingPassage) {
			t.Errorf("the request of the night lacks the content: the test proves nothing\n%s", text)
		}
		night := e.tipAnswer(t, written)
		night.CustomID = id
		e.ended(e.batches(t, e.userID)[0], night)
		e.followAll(t, e.cfg)

		write()
		e.mustAnalyze(t, id)
		e.wantNoCanary(t, 1, 2)
		if text := directRequest(t, e.ai.MessageBodies()[1]).text(t); !strings.Contains(text, missingPassage) {
			t.Errorf("the direct call lacks the content: the test proves nothing\n%s", text)
		}
	})

	t.Run("A second pass receives the fiche of Hippo", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.link(t, e.userID, "https://example.com/jobs", nil, source(throughputs))
		first := tipOf(throughputsFirst, "Relancer le banc.", "Noter le débit.")
		second := tipOf(throughputsSecond, "Vider la file.", "Relancer le banc.", "Noter le débit.")
		lacking, complete := e.tipAnswer(t, first), analysistest.Answered(e.tipAnswer(t, second))
		// The clock stands still: the passages are written on the date the next analysis will have, so that
		// they have their place between its fiche and its second pass, which nothing else separates.
		write := func() {
			at := e.clock.Now()
			e.passaged(t, id, did(at, 1, fiche.Changed, "steps/0", "Relancer le banc."), did(at, 2, fiche.Added, "steps/0", "Relancer le banc."),
				did(at, 3, fiche.Annotated, "steps/1", "Noter le débit."), did(at.Add(-time.Hour), 4, fiche.Changed, "tip", "Une ancienne astuce."))
		}
		inTheirPlace := func() {
			t.Helper()
			if got := e.item(t, e.userID, id); string(got.FicheJSON) != string(second) || !got.AnalyzedAt.Equal(e.clock.Now()) {
				t.Errorf("fiche %s of %v, want the one of the second pass", got.FicheJSON, got.AnalyzedAt)
			}
			e.wantShown(t, id, throughputsSecond, "Vider la file.", "Mon zanzibar 1", "Mon zanzibar 2", "Noter le débit.", "Mon zanzibar 3", "Mon zanzibar 4")
		}

		e.run(t, e.cfg) // by night
		night := lacking
		night.CustomID = id
		e.ended(e.batches(t, e.userID)[0], night)
		e.ai.ScriptMessages(complete, analysistest.Answered(lacking), complete)
		e.clock.Advance(time.Hour)
		write()
		e.followAll(t, e.cfg)
		e.wantNoCanary(t, 1, 1)
		inTheirPlace()

		e.clock.Advance(time.Hour) // at once
		write()
		e.mustAnalyze(t, id)
		e.wantNoCanary(t, 1, 3)
		inTheirPlace()

		for _, i := range []int{0, 2} {
			if text := directRequest(t, e.ai.MessageBodies()[i]).text(t); !strings.Contains(text, string(first)) {
				t.Errorf("a second pass lacks the fiche of Hippo: the test proves nothing\n%s", text)
			}
		}
	})
}

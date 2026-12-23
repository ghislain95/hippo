package store_test

import (
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file check, at the level of the store, what the step that compares the fiches reads
// and writes: its queue, the links a new analysis makes doubtful, the end of the comparisons of an item
// and a privacy that changes during a comparison (RG-12, RG-144, related-items design D4, D6, D7).

// addsPrice is a sentence that cites a price; pricedText is the text of a fiche that holds it.
const (
	addsPrice  = "Donne le prix, 12 € par mois."
	pricedText = "Orane coûte 12 € par mois."
)

// cited is a check that wants the figure of a sentence in the text of the newer fiche.
func cited(adds, _ string, fiche json.RawMessage) bool {
	return !strings.Contains(adds, "12 €") || strings.Contains(string(fiche), "12 €")
}

// analyseText writes an analysis of the item id of userID about Orane, whose fiche says text.
func (e *resultsEnv) analyseText(t *testing.T, userID, id, text string, subjects ...string) {
	t.Helper()
	a := validTip(e.categoryID(t, userID, "Dev"), "page-fictive")
	a.Title, a.FicheJSON, a.Subjects = "Une page fictive", ficheOf(text), subjects
	if got := e.writeCall(t, userID, id, a); got.Settlement != store.SettledAnalyzed {
		t.Fatalf("WriteCallAnalysis = %+v, want the item analysed", got)
	}
	e.clock.Advance(time.Minute)
}

// doubtfulPair is two items linked by addsPrice, which the newer one holds, then analysed again without it.
func (e *resultsEnv) doubtfulPair(t *testing.T, userID string) (older, newer string) {
	t.Helper()
	older = e.about(t, userID, "Installer Orane", "Orane")
	newer = e.extractedLink(t, userID)
	e.analyseText(t, userID, newer, pricedText, "Orane")
	storetest.Relate(t, e.st, userID, older, newer, addsPrice)
	e.clock.Advance(time.Minute)
	e.analyseText(t, userID, newer, "Orane est gratuit.", "Orane")
	return older, newer
}

// compared is the item id of userID as a comparison reads it now.
func (e *resultsEnv) compared(t *testing.T, userID, id string) store.Compared {
	t.Helper()
	return store.Compared{ID: id, AnalyzedAt: *e.item(t, userID, id).AnalyzedAt}
}

func (e *resultsEnv) finish(t *testing.T, userID, id string, holds store.Holds) {
	t.Helper()
	if err := e.st.FinishRelating(t.Context(), userID, e.compared(t, userID, id), holds); err != nil {
		t.Fatalf("FinishRelating: %v", err)
	}
}

// wantToRelate checks the queue of the first user, in its order.
func (e *resultsEnv) wantToRelate(t *testing.T, want ...string) {
	t.Helper()
	items, err := e.st.ItemsToRelate(t.Context(), e.users[0], 100)
	if err != nil {
		t.Fatalf("ItemsToRelate: %v", err)
	}
	var got []string
	for _, item := range items {
		got = append(got, item.ID)
		if !item.AnalyzedAt.Equal(*e.item(t, e.users[0], item.ID).AnalyzedAt) {
			t.Errorf("item %s analysed at %v, want its last analysis", item.ID, item.AnalyzedAt)
		}
	}
	if !slices.Equal(got, want) {
		t.Errorf("items to relate = %v, want %v", got, want)
	}
}

func setPrivate(ctx context.Context, e *resultsEnv, id string, private bool) error {
	_, err := e.st.SetPrivate(ctx, e.users[0], id, private)
	return err
}

func TestLinksThatNoLongerHold(t *testing.T) {
	t.Parallel()
	t.Run("A sentence that no longer holds is written again", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.doubtfulPair(t, e.users[0])
		sequence := store.SequenceForTest(t, e.st)
		for _, ids := range [][2]string{{newer, older}, {older, newer}} {
			_, got, err := e.st.RelatedCandidates(t.Context(), e.users[0], ids[0], cited)
			if err != nil || len(got) != 1 || got[0].ID != ids[1] {
				t.Fatalf("RelatedCandidates(%s) = %+v, %v; want the other item of the link", ids[0], got, err)
			}
		}
		// The link stays until the answer: the user still sees it, and may remove it.
		e.wantLinks(t, e.users[0], older, store.RelatedItem{ItemID: newer, Relation: store.CompletedBy, Adds: addsPrice})
		if got := store.SequenceForTest(t, e.st); got != sequence {
			t.Errorf("the sequence went from %d to %d, want nothing written by a reading", sequence, got)
		}
		storetest.Relate(t, e.st, e.users[0], older, newer, addsBackup)
		e.wantLinks(t, e.users[0], older, store.RelatedItem{ItemID: newer, Relation: store.CompletedBy, Adds: addsBackup})
	})

	t.Run("A link stays after a new analysis", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.doubtfulPair(t, e.users[0])
		e.analyseText(t, e.users[0], newer, "Toujours 12 € par mois.", "Orane")
		e.analyseText(t, e.users[0], older, "Orane, sans prix.", "Orane")
		for _, id := range []string{older, newer} {
			if _, got, err := e.st.RelatedCandidates(t.Context(), e.users[0], id, cited); err != nil || len(got) != 0 {
				t.Errorf("RelatedCandidates(%s) = %+v, %v; want none", id, got, err)
			}
			e.finish(t, e.users[0], id, cited)
		}
		e.wantLinks(t, e.users[0], older, store.RelatedItem{ItemID: newer, Relation: store.CompletedBy, Adds: addsPrice})
	})

	t.Run("the check reads the sentence, the title and the fiche of the newer item of each link of the user", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.doubtfulPair(t, e.users[0])
		e.doubtfulPair(t, e.users[1])
		for _, id := range []string{older, newer} {
			var seen [][3]string
			if _, _, err := e.st.RelatedCandidates(t.Context(), e.users[0], id, func(adds, title string, fiche json.RawMessage) bool {
				seen = append(seen, [3]string{adds, title, string(fiche)})
				return true
			}); err != nil {
				t.Fatal(err)
			}
			if want := [][3]string{{addsPrice, "Une page fictive", string(ficheOf("Orane est gratuit."))}}; !slices.Equal(seen, want) {
				t.Errorf("checked %q, want %q", seen, want)
			}
		}
	})

	t.Run("A link removed while the pair is compared again stays removed", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.doubtfulPair(t, e.users[0])
		answer := e.comparedPair(t, e.users[0], older, newer, addsBackup)
		now := e.clock.Now()
		if _, err := e.st.ReserveComparison(t.Context(), e.users[0], e.comparison(t, e.users[0], newer, older, now, 0.25), spendAt(now)); err != nil {
			t.Fatal(err)
		}
		if err := e.st.RemoveRelation(t.Context(), e.users[0], older, newer); err != nil {
			t.Fatalf("RemoveRelation = %v, want the link the user still sees removed", err)
		}
		if written, err := e.st.WriteRelation(t.Context(), e.users[0], answer); err != nil || written {
			t.Errorf("WriteRelation = %t, %v; want nothing written", written, err)
		}
		if got, want := e.states(t, e.users[0]), []string{older + " " + newer + " removed"}; !slices.Equal(got, want) {
			t.Errorf("relations %q, want %q", got, want)
		}
	})

	t.Run("an answer without sentence undoes the link", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.doubtfulPair(t, e.users[0])
		before := e.item(t, e.users[0], older)
		storetest.Relate(t, e.st, e.users[0], older, newer, "")
		e.wantLinks(t, e.users[0], older)
		e.writtenButLinks(t, before, e.item(t, e.users[0], older))
		if got, want := e.states(t, e.users[0]), []string{older + " " + newer + " none"}; !slices.Equal(got, want) {
			t.Errorf("relations %q, want %q", got, want)
		}
	})
}

func TestFinishRelating(t *testing.T) {
	t.Parallel()
	t.Run("marks the analysis, brings no item again, and the next analysis asks for new comparisons", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.linkedPair(t, e.users[0], addsBackup)
		e.wantToRelate(t, newer, older)
		beforeOlder, beforeNewer := e.item(t, e.users[0], older), e.item(t, e.users[0], newer)
		e.finish(t, e.users[0], newer, cited)
		e.wantToRelate(t, older)
		assertUnchanged(t, beforeOlder, e.item(t, e.users[0], older))
		assertUnchanged(t, beforeNewer, e.item(t, e.users[0], newer))
		e.finish(t, e.users[0], older, cited)
		e.wantToRelate(t)
		e.analyseAbout(t, e.users[0], newer, "Orane sur un NAS", "Orane")
		e.wantToRelate(t, newer)
	})

	t.Run("undoes the links that no longer hold and that nothing judged, and brings both items", func(t *testing.T) {
		for side := range 2 {
			e := newResultsEnv(t)
			older, newer := e.doubtfulPair(t, e.users[0])
			storetest.Relate(t, e.st, e.users[0], newer, e.about(t, e.users[0], "Orane et Tyl", "Orane"), addsBackup)
			theirOlder, theirNewer := e.doubtfulPair(t, e.users[1])
			beforeOlder, beforeNewer := e.item(t, e.users[0], older), e.item(t, e.users[0], newer)
			e.finish(t, e.users[0], []string{older, newer}[side], cited)
			e.wantLinks(t, e.users[0], older)
			e.writtenButLinks(t, beforeOlder, e.item(t, e.users[0], older))
			e.writtenButLinks(t, beforeNewer, e.item(t, e.users[0], newer))
			if got := e.states(t, e.users[0]); len(got) != 2 || got[0] != older+" "+newer+" none" || !strings.HasSuffix(got[1], " linked") {
				t.Errorf("relations %q, want the doubtful pair without link and the other link kept", got)
			}
			for _, r := range storetest.Relations(t, e.path, e.users[0]) {
				if r.State == store.RelationNone && r.DecidedAt.Before(*beforeNewer.AnalyzedAt) {
					t.Errorf("pair %+v, want it dated after the analyses", r)
				}
			}
			e.wantLinks(t, e.users[1], theirOlder, store.RelatedItem{ItemID: theirNewer, Relation: store.CompletedBy, Adds: addsPrice})
		}
	})

	t.Run("an analysis that is no longer the last, an item gone or of another user is not marked", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.doubtfulPair(t, e.users[0])
		read := e.compared(t, e.users[0], newer)
		e.analyseText(t, e.users[0], newer, "Encore une autre fiche.", "Orane")
		if err := e.st.FinishRelating(t.Context(), e.users[0], read, cited); err != nil {
			t.Errorf("FinishRelating = %v, want nothing done", err)
		}
		e.wantToRelate(t, newer, older)
		e.wantLinks(t, e.users[0], older, store.RelatedItem{ItemID: newer, Relation: store.CompletedBy, Adds: addsPrice})
		if err := e.st.FinishRelating(t.Context(), e.users[1], e.compared(t, e.users[0], newer), cited); err != nil {
			t.Errorf("FinishRelating of another user's item = %v, want nothing done", err)
		}
		e.wantToRelate(t, newer, older)
	})
}

func TestItemsToRelate(t *testing.T) {
	t.Parallel()
	t.Run("the item analysed last comes first, up to the limit", func(t *testing.T) {
		e := newResultsEnv(t)
		first, second, third := e.aboutSubjects(t, e.users[0], "Orane"), e.aboutSubjects(t, e.users[0], "Tyl"), e.aboutSubjects(t, e.users[0], "Pavane")
		e.aboutSubjects(t, e.users[1], "Orane")
		e.wantToRelate(t, third, second, first)
		e.analyseAbout(t, e.users[0], first, "Orane, encore", "Orane")
		e.wantToRelate(t, first, third, second)
		if got, err := e.st.ItemsToRelate(t.Context(), e.users[0], 2); err != nil || len(got) != 2 || got[0].ID != first {
			t.Errorf("ItemsToRelate(2) = %+v, %v; want the two analysed last", got, err)
		}
	})

	t.Run("An item without subject is not compared, but the links it has are checked", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.doubtfulPair(t, e.users[0])
		alone := e.aboutSubjects(t, e.users[0])
		e.analyseText(t, e.users[0], newer, "Orane est gratuit.")
		e.finish(t, e.users[0], older, everyLinkHolds)
		e.wantToRelate(t, newer)
		if _, got, err := e.st.RelatedCandidates(t.Context(), e.users[0], newer, cited); err != nil || len(got) != 0 {
			t.Errorf("RelatedCandidates = %+v, %v; want none without a subject", got, err)
		}
		e.finish(t, e.users[0], newer, cited)
		e.wantLinks(t, e.users[0], older)
		e.wantToRelate(t)
		// Neither a pair without link nor a removed one brings an item without subject.
		e.analyseText(t, e.users[0], newer, "Orane est gratuit.")
		e.analyseText(t, e.users[0], alone, "Une fiche seule.")
		e.wantToRelate(t)
	})

	t.Run("an item private, deleted or a link alone does not wait", func(t *testing.T) {
		e := newResultsEnv(t)
		private, deleted := e.aboutSubjects(t, e.users[0], "Orane"), e.aboutSubjects(t, e.users[0], "Orane")
		if err := setPrivate(t.Context(), e, private, true); err != nil {
			t.Fatal(err)
		}
		if _, err := e.st.DeleteItem(t.Context(), e.users[0], deleted); err != nil {
			t.Fatal(err)
		}
		e.wantToRelate(t)
	})

	t.Run("an item whose new analysis failed keeps its fiche and is compared, one that waits for its analysis is not", func(t *testing.T) {
		for status, waits := range map[string]bool{"analyzed": true, "failed": true, "extracted": false, "submitted": false} {
			e := newResultsEnv(t)
			id := e.aboutSubjects(t, e.users[0], "Orane")
			if _, err := rawDB(t, e.path).ExecContext(t.Context(), `UPDATE items SET status = ? WHERE user_id = ? AND id = ?`, status, e.users[0], id); err != nil {
				t.Fatal(err)
			}
			if waits {
				e.wantToRelate(t, id)
			} else {
				e.wantToRelate(t)
			}
		}
	})
}

func TestPrivacyDuringAComparison(t *testing.T) {
	t.Parallel()
	// leaving is a pair whose comparison has just left, then what it answers.
	leaving := func(t *testing.T, e *resultsEnv, older, newer string) store.Relation {
		t.Helper()
		now := e.clock.Now()
		if _, err := e.st.ReserveComparison(t.Context(), e.users[0], e.comparison(t, e.users[0], newer, older, now, 0.25), spendAt(now)); err != nil {
			t.Fatal(err)
		}
		return e.comparedPair(t, e.users[0], older, newer, addsBackup)
	}
	roundTrip := func(t *testing.T, e *resultsEnv, id string) {
		t.Helper()
		for _, private := range []bool{true, false} {
			if err := setPrivate(t.Context(), e, id, private); err != nil {
				t.Fatal(err)
			}
		}
	}

	for name, prepare := range map[string]func(t *testing.T, e *resultsEnv) (older, newer string){
		"never compared": func(t *testing.T, e *resultsEnv) (string, string) { return e.pair(t, e.users[0]) },
		"without link": func(t *testing.T, e *resultsEnv) (string, string) {
			older, newer := e.pair(t, e.users[0])
			storetest.Relate(t, e.st, e.users[0], older, newer, "")
			e.clock.Advance(time.Minute)
			e.analyseAbout(t, e.users[0], newer, "Orane sur un NAS", "Orane")
			return older, newer
		},
		"linked": func(t *testing.T, e *resultsEnv) (string, string) { return e.doubtfulPair(t, e.users[0]) },
	} {
		t.Run("An item made private while the AI service answers gets no link, public again or not: a pair "+name, func(t *testing.T) {
			for side := range 2 {
				e := newResultsEnv(t)
				older, newer := prepare(t, e)
				answer := leaving(t, e, older, newer)
				roundTrip(t, e, []string{older, newer}[side])
				if written, err := e.st.WriteRelation(t.Context(), e.users[0], answer); err != nil || written {
					t.Errorf("side %d: WriteRelation = %t, %v; want nothing written", side, written, err)
				}
				e.wantLinks(t, e.users[0], older)
				if got, want := e.states(t, e.users[0]), []string{older + " " + newer + " none"}; !slices.Equal(got, want) {
					t.Errorf("side %d: relations %q, want %q: the pair waits for the next analysis", side, got, want)
				}
				e.wantCandidates(t, newer)
				e.clock.Advance(time.Minute)
				e.analyseAbout(t, e.users[0], older, "Installer Orane", "Orane")
				e.wantCandidates(t, older, newer)
			}
		})
	}

	t.Run("a pair whose item was private since it was read does not leave", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.doubtfulPair(t, e.users[0])
		now := e.clock.Now()
		read := e.comparison(t, e.users[0], newer, older, now, 0.25)
		roundTrip(t, e, older)
		if _, err := e.st.ReserveComparison(t.Context(), e.users[0], read, spendAt(now)); !errors.Is(err, store.ErrPairWaits) {
			t.Errorf("ReserveComparison = %v, want ErrPairWaits", err)
		}
		if calls := storetest.ComparisonCalls(t, e.path, e.users[0]); len(calls) != 0 {
			t.Errorf("calls %+v, want none", calls)
		}
	})

	t.Run("only the comparisons of the day of this item leave a pair behind", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.pair(t, e.users[0])
		third, gone := e.about(t, e.users[0], "Orane 9 arrive", "Orane"), e.about(t, e.users[0], "Orane, les prix", "Orane")
		leaving(t, e, older, newer)
		e.clock.Advance(25 * time.Hour)
		leaving(t, e, older, third)
		leaving(t, e, older, gone)
		if _, err := e.st.DeleteItem(t.Context(), e.users[0], gone); err != nil {
			t.Fatal(err)
		}
		roundTrip(t, e, newer)
		if got := e.states(t, e.users[0]); len(got) != 0 {
			t.Errorf("relations %q, want none: no comparison of this item today", got)
		}
		roundTrip(t, e, older)
		if got, want := e.states(t, e.users[0]), []string{older + " " + third + " none"}; !slices.Equal(got, want) {
			t.Errorf("relations %q, want %q", got, want)
		}
	})
}

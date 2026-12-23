package store_test

import (
	"errors"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file check the pairs of items and their links (E9-11, RG-144, related-items design
// D3, D7, D9) at the level of the store. The scenarios of the specification that a client sees run
// through the API, in internal/httpapi/related_test.go.

const (
	addsBackup = "Donne la commande de sauvegarde."
	// strangerID is an identifier of no item.
	strangerID = "01JB8Z6Q4M1X2Y3Z4A5B6C7V98"
)

// about analyses a new link of userID, titled title, about subjects; the clock moves on after it.
func (e *resultsEnv) about(t *testing.T, userID, title string, subjects ...string) string {
	t.Helper()
	id := e.extractedLink(t, userID)
	e.analyseAbout(t, userID, id, title, subjects...)
	return id
}

// analyseAbout writes an analysis of the item id of userID, titled title, about subjects, without tag.
func (e *resultsEnv) analyseAbout(t *testing.T, userID, id, title string, subjects ...string) {
	t.Helper()
	a := validTip(e.categoryID(t, userID, "Dev"), "page-fictive")
	a.Title, a.Subjects = title, subjects
	if got := e.writeCall(t, userID, id, a); got.Settlement != store.SettledAnalyzed {
		t.Fatalf("WriteCallAnalysis = %+v, want the item analysed", got)
	}
	e.clock.Advance(time.Minute)
}

// pair is two analysed public items of userID, the one captured first first.
func (e *resultsEnv) pair(t *testing.T, userID string) (older, newer string) {
	t.Helper()
	return e.about(t, userID, "Installer Orane", "Orane"), e.about(t, userID, "Orane sur un NAS", "Orane")
}

// linkedPair is a pair linked by adds; the clock moves on after it.
func (e *resultsEnv) linkedPair(t *testing.T, userID, adds string) (older, newer string) {
	t.Helper()
	older, newer = e.pair(t, userID)
	storetest.Relate(t, e.st, userID, older, newer, adds)
	e.clock.Advance(time.Minute)
	return older, newer
}

// comparedPair is what a comparison of two items read of them.
func (e *resultsEnv) comparedPair(t *testing.T, userID, older, newer, adds string) store.Relation {
	t.Helper()
	return store.Relation{
		Older: store.Compared{ID: older, AnalyzedAt: *e.item(t, userID, older).AnalyzedAt},
		Newer: store.Compared{ID: newer, AnalyzedAt: *e.item(t, userID, newer).AnalyzedAt},
		Adds:  adds, Model: storetest.ComparisonModel, PromptVersion: 1,
	}
}

func (e *resultsEnv) wantLinks(t *testing.T, userID, id string, want ...store.RelatedItem) {
	t.Helper()
	if got := e.item(t, userID, id).Related; !slices.Equal(got, want) {
		t.Errorf("links of item %s = %+v, want %+v", id, got, want)
	}
}

// states are the pairs of userID with their state, in the order of Relations.
func (e *resultsEnv) states(t *testing.T, userID string) []string {
	t.Helper()
	var states []string
	for _, r := range storetest.Relations(t, e.path, userID) {
		states = append(states, r.OlderID+" "+r.NewerID+" "+r.State)
	}
	return states
}

// writtenButLinks checks that after is before with a new revision and other links, and nothing else.
func (e *resultsEnv) writtenButLinks(t *testing.T, before, after store.Item) {
	t.Helper()
	if after.ChangeSeq <= before.ChangeSeq {
		t.Errorf("change_seq %d → %d, want it advanced", before.ChangeSeq, after.ChangeSeq)
	}
	after.ChangeSeq, after.UpdatedAt, after.Related = before.ChangeSeq, before.UpdatedAt, before.Related
	if !reflect.DeepEqual(before, after) {
		t.Errorf("item\n%+v, want only its links and its revision changed:\n%+v", after, before)
	}
}

func TestWriteRelation(t *testing.T) {
	t.Parallel()
	t.Run("a link is read from both sides and touches nothing else of the items", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.pair(t, e.users[0])
		beforeOlder, beforeNewer := e.item(t, e.users[0], older), e.item(t, e.users[0], newer)
		written, err := e.st.WriteRelation(t.Context(), e.users[0], e.comparedPair(t, e.users[0], older, newer, addsBackup))
		if err != nil || !written {
			t.Fatalf("WriteRelation = %t, %v; want the link written", written, err)
		}
		e.wantLinks(t, e.users[0], older, store.RelatedItem{ItemID: newer, Relation: store.CompletedBy, Adds: addsBackup})
		e.wantLinks(t, e.users[0], newer, store.RelatedItem{ItemID: older, Relation: store.Completes, Adds: addsBackup})
		afterOlder, afterNewer := e.item(t, e.users[0], older), e.item(t, e.users[0], newer)
		e.writtenButLinks(t, beforeOlder, afterOlder)
		e.writtenButLinks(t, beforeNewer, afterNewer)
		if afterOlder.ChangeSeq == afterNewer.ChangeSeq {
			t.Errorf("both items have the revision %d, want one each", afterOlder.ChangeSeq)
		}
		if got := storetest.Relations(t, e.path, e.users[1]); len(got) != 0 {
			t.Errorf("relations of the other user = %+v, want none", got)
		}
	})

	t.Run("a pair without link brings neither item again", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.pair(t, e.users[0])
		beforeOlder, beforeNewer := e.item(t, e.users[0], older), e.item(t, e.users[0], newer)
		storetest.Relate(t, e.st, e.users[0], older, newer, "")
		assertUnchanged(t, beforeOlder, e.item(t, e.users[0], older))
		assertUnchanged(t, beforeNewer, e.item(t, e.users[0], newer))
		if got, want := e.states(t, e.users[0]), []string{older + " " + newer + " none"}; !slices.Equal(got, want) {
			t.Errorf("relations %q, want %q", got, want)
		}
		e.wantLinks(t, e.users[0], older)
	})

	t.Run("a pair judged again takes the last answer, and brings both items when a link comes or goes", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.pair(t, e.users[0])
		for _, adds := range []string{"", addsBackup, "Donne aussi le prix.", ""} {
			e.clock.Advance(time.Minute)
			e.analyseAbout(t, e.users[0], newer, "Orane sur un NAS", "Orane")
			beforeOlder, beforeNewer := e.item(t, e.users[0], older), e.item(t, e.users[0], newer)
			storetest.Relate(t, e.st, e.users[0], newer, older, adds)
			afterOlder, afterNewer := e.item(t, e.users[0], older), e.item(t, e.users[0], newer)
			if adds == "" && len(beforeOlder.Related) == 0 {
				assertUnchanged(t, beforeOlder, afterOlder)
				assertUnchanged(t, beforeNewer, afterNewer)
				continue
			}
			e.assertWritten(t, beforeOlder, afterOlder)
			e.assertWritten(t, beforeNewer, afterNewer)
			if adds == "" {
				e.wantLinks(t, e.users[0], older)
				continue
			}
			e.wantLinks(t, e.users[0], older, store.RelatedItem{ItemID: newer, Relation: store.CompletedBy, Adds: adds})
		}
	})

	t.Run("the date of a pair is never before the analyses it judged", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.pair(t, e.users[0])
		analysed := *e.item(t, e.users[0], newer).AnalyzedAt
		e.clock.Advance(-time.Hour)
		storetest.Relate(t, e.st, e.users[0], older, newer, "")
		if got := storetest.Relations(t, e.path, e.users[0])[0].DecidedAt; !got.Equal(analysed) {
			t.Errorf("decided_at = %v, want %v, the last analysis", got, analysed)
		}
	})

	t.Run("nothing is written when either item changed since it was read", func(t *testing.T) {
		for name, change := range map[string]func(t *testing.T, e *resultsEnv, id string){
			"private": func(t *testing.T, e *resultsEnv, id string) {
				if _, err := e.st.SetPrivate(t.Context(), e.users[0], id, true); err != nil {
					t.Fatal(err)
				}
			},
			"deleted": func(t *testing.T, e *resultsEnv, id string) {
				if _, err := e.st.DeleteItem(t.Context(), e.users[0], id); err != nil {
					t.Fatal(err)
				}
			},
			"analysed again": func(t *testing.T, e *resultsEnv, id string) {
				e.analyseAbout(t, e.users[0], id, "Orane, encore", "Orane")
			},
		} {
			for side := range 2 {
				e := newResultsEnv(t)
				older, newer := e.pair(t, e.users[0])
				r := e.comparedPair(t, e.users[0], older, newer, addsBackup)
				change(t, e, []string{older, newer}[side])
				sequence := store.SequenceForTest(t, e.st)
				if written, err := e.st.WriteRelation(t.Context(), e.users[0], r); err != nil || written {
					t.Errorf("%s, side %d: WriteRelation = %t, %v; want nothing written", name, side, written, err)
				}
				if got := store.SequenceForTest(t, e.st); got != sequence || len(storetest.Relations(t, e.path, e.users[0])) != 0 {
					t.Errorf("%s, side %d: the sequence went from %d to %d, or a pair was kept", name, side, sequence, got)
				}
			}
		}
	})

	t.Run("an item in link alone, unknown or of another user is in no pair", func(t *testing.T) {
		e := newResultsEnv(t)
		mine := e.about(t, e.users[0], "Installer Orane", "Orane")
		theirs := e.about(t, e.users[1], "Orane sur un NAS", "Orane")
		linkOnly := extracted(t, e.st, e.users[0], link("https://le-cap.example.com/b"), store.Extraction{Mode: "fallback", LinkOnly: true}).ID
		analysed := *e.item(t, e.users[0], mine).AnalyzedAt
		for _, id := range []string{theirs, linkOnly, strangerID} {
			r := store.Relation{
				Older: store.Compared{ID: min(mine, id), AnalyzedAt: analysed}, Newer: store.Compared{ID: max(mine, id), AnalyzedAt: analysed},
				Adds: addsBackup, Model: storetest.ComparisonModel, PromptVersion: 1,
			}
			if id == theirs {
				r.Newer.AnalyzedAt = *e.item(t, e.users[1], theirs).AnalyzedAt
			}
			if written, err := e.st.WriteRelation(t.Context(), e.users[0], r); err != nil || written {
				t.Errorf("WriteRelation with item %s = %t, %v; want nothing written", id, written, err)
			}
		}
		if got := storetest.Relations(t, e.path, e.users[0]); len(got) != 0 {
			t.Errorf("relations %+v, want none", got)
		}
	})

	t.Run("a link the user removed is never written again", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.linkedPair(t, e.users[0], addsBackup)
		if err := e.st.RemoveRelation(t.Context(), e.users[0], older, newer); err != nil {
			t.Fatal(err)
		}
		for _, adds := range []string{addsBackup, ""} {
			if written, err := e.st.WriteRelation(t.Context(), e.users[0], e.comparedPair(t, e.users[0], older, newer, adds)); err != nil || written {
				t.Errorf("WriteRelation(%q) = %t, %v; want nothing written", adds, written, err)
			}
		}
		if got, want := e.states(t, e.users[0]), []string{older + " " + newer + " removed"}; !slices.Equal(got, want) {
			t.Errorf("relations %q, want %q", got, want)
		}
	})

	t.Run("a pair out of its order, without its versions or with a sentence out of its form is refused", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.pair(t, e.users[0])
		for name, change := range map[string]func(r *store.Relation){
			"out of order":     func(r *store.Relation) { r.Older, r.Newer = r.Newer, r.Older },
			"one item":         func(r *store.Relation) { r.Newer = r.Older },
			"no item":          func(r *store.Relation) { r.Older.ID = "" },
			"no model":         func(r *store.Relation) { r.Model = "" },
			"no version":       func(r *store.Relation) { r.PromptVersion = 0 },
			"a blank sentence": func(r *store.Relation) { r.Adds = "  " },
			"two lines":        func(r *store.Relation) { r.Adds = "Une ligne.\nUne autre." },
			"201 characters":   func(r *store.Relation) { r.Adds = strings.Repeat("é", 201) },
			"not UTF-8":        func(r *store.Relation) { r.Adds = "\xff" },
		} {
			r := e.comparedPair(t, e.users[0], older, newer, addsBackup)
			change(&r)
			if written, err := e.st.WriteRelation(t.Context(), e.users[0], r); err == nil || written {
				t.Errorf("%s: WriteRelation = %t, %v; want an error", name, written, err)
			}
		}
		if got := storetest.Relations(t, e.path, e.users[0]); len(got) != 0 {
			t.Errorf("relations %+v, want none", got)
		}
		storetest.Relate(t, e.st, e.users[0], older, newer, strings.Repeat("é", 200))
	})
}

func TestRemoveRelation(t *testing.T) {
	t.Parallel()
	t.Run("a link leaves both items, its sentence is erased, and a second removal writes nothing", func(t *testing.T) {
		for _, reversed := range []bool{false, true} {
			e := newResultsEnv(t)
			older, newer := e.linkedPair(t, e.users[0], addsBackup)
			beforeOlder, beforeNewer := e.item(t, e.users[0], older), e.item(t, e.users[0], newer)
			first, second := older, newer
			if reversed {
				first, second = newer, older
			}
			if err := e.st.RemoveRelation(t.Context(), e.users[0], first, second); err != nil {
				t.Fatal(err)
			}
			afterOlder, afterNewer := e.item(t, e.users[0], older), e.item(t, e.users[0], newer)
			e.writtenButLinks(t, beforeOlder, afterOlder)
			e.writtenButLinks(t, beforeNewer, afterNewer)
			e.wantLinks(t, e.users[0], older)
			e.wantLinks(t, e.users[0], newer)
			want := []storetest.Relation{{OlderID: older, NewerID: newer, State: store.RelationRemoved, DecidedAt: e.clock.Now()}}
			if got := storetest.Relations(t, e.path, e.users[0]); !reflect.DeepEqual(got, want) {
				t.Errorf("relations %+v, want %+v", got, want)
			}
			e.clock.Advance(time.Minute)
			sequence := store.SequenceForTest(t, e.st)
			if err := e.st.RemoveRelation(t.Context(), e.users[0], second, first); err != nil {
				t.Errorf("a second removal = %v, want nil", err)
			}
			if got := store.SequenceForTest(t, e.st); got != sequence || !reflect.DeepEqual(storetest.Relations(t, e.path, e.users[0]), want) {
				t.Errorf("a second removal wrote something: the sequence went from %d to %d", sequence, got)
			}
		}
	})

	// The app may still show a link that an answer, or a privacy, undid since its last sync: the user who
	// removes it says never again.
	t.Run("a pair without link is removed for good too, and brings neither item again", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.pair(t, e.users[0])
		storetest.Relate(t, e.st, e.users[0], older, newer, "")
		beforeOlder, beforeNewer := e.item(t, e.users[0], older), e.item(t, e.users[0], newer)
		e.clock.Advance(time.Minute)
		if err := e.st.RemoveRelation(t.Context(), e.users[0], newer, older); err != nil {
			t.Fatalf("RemoveRelation = %v, want the pair removed", err)
		}
		assertUnchanged(t, beforeOlder, e.item(t, e.users[0], older))
		assertUnchanged(t, beforeNewer, e.item(t, e.users[0], newer))
		want := []storetest.Relation{{OlderID: older, NewerID: newer, State: store.RelationRemoved, DecidedAt: e.clock.Now()}}
		if got := storetest.Relations(t, e.path, e.users[0]); !reflect.DeepEqual(got, want) {
			t.Errorf("relations %+v, want %+v", got, want)
		}
	})

	t.Run("two items never compared, and items out of reach, are not found", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.pair(t, e.users[0])
		theirOlder, theirNewer := e.linkedPair(t, e.users[1], addsBackup)
		sequence := store.SequenceForTest(t, e.st)
		for name, ids := range map[string][2]string{
			"never compared":  {older, newer},
			"itself":          {older, older},
			"unknown":         {older, strangerID},
			"malformed":       {"?", older},
			"empty":           {"", ""},
			"another user's":  {theirOlder, theirNewer},
			"one of each one": {older, theirNewer},
		} {
			if err := e.st.RemoveRelation(t.Context(), e.users[0], ids[0], ids[1]); !errors.Is(err, store.ErrNotFound) {
				t.Errorf("%s: RemoveRelation = %v, want ErrNotFound", name, err)
			}
		}
		if got := store.SequenceForTest(t, e.st); got != sequence {
			t.Errorf("the sequence went from %d to %d, want nothing written", sequence, got)
		}
		e.wantLinks(t, e.users[1], theirOlder, store.RelatedItem{ItemID: theirNewer, Relation: store.CompletedBy, Adds: addsBackup})
	})

	t.Run("a link removed, whose item is private since, still answers done", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.linkedPair(t, e.users[0], addsBackup)
		if err := e.st.RemoveRelation(t.Context(), e.users[0], older, newer); err != nil {
			t.Fatal(err)
		}
		if _, err := e.st.SetPrivate(t.Context(), e.users[0], older, true); err != nil {
			t.Fatal(err)
		}
		if err := e.st.RemoveRelation(t.Context(), e.users[0], older, newer); err != nil {
			t.Errorf("RemoveRelation = %v, want nil: the link is removed for good", err)
		}
	})
}

// surrounded is an item linked to an older and to a newer one, compared without link with a third, and
// whose link with a fourth the user removed.
type surrounded struct{ id, older, newer, without, removed string }

func (e *resultsEnv) surrounded(t *testing.T, userID string) surrounded {
	t.Helper()
	var s surrounded
	s.older = e.about(t, userID, "Installer Orane", "Orane")
	s.id = e.about(t, userID, "Orane sur un NAS", "Orane")
	s.newer = e.about(t, userID, "Orane 9 arrive", "Orane")
	s.without = e.about(t, userID, "Orane, les prix", "Orane")
	s.removed = e.about(t, userID, "Orane et Tyl", "Orane")
	storetest.Relate(t, e.st, userID, s.id, s.older, addsBackup)
	storetest.Relate(t, e.st, userID, s.id, s.newer, addsBackup)
	storetest.Relate(t, e.st, userID, s.id, s.without, "")
	storetest.Relate(t, e.st, userID, s.id, s.removed, addsBackup)
	if err := e.st.RemoveRelation(t.Context(), userID, s.id, s.removed); err != nil {
		t.Fatal(err)
	}
	// A link between two others stays whatever happens to the item.
	storetest.Relate(t, e.st, userID, s.older, s.newer, addsBackup)
	e.clock.Advance(time.Minute)
	return s
}

func TestLinksOfAPrivateItem(t *testing.T) {
	t.Parallel()
	private := true
	for name, makePrivate := range map[string]func(t *testing.T, e *resultsEnv, id string) error{
		"SetPrivate": func(t *testing.T, e *resultsEnv, id string) error {
			_, err := e.st.SetPrivate(t.Context(), e.users[0], id, true)
			return err
		},
		"EditItem": func(t *testing.T, e *resultsEnv, id string) error {
			_, err := e.st.EditItem(t.Context(), e.users[0], id, store.ItemEdit{IsPrivate: &private})
			return err
		},
		"a capture again as private": func(t *testing.T, e *resultsEnv, id string) error {
			again := link(*e.item(t, e.users[0], id).URL)
			again.IsPrivate = true
			_, created, err := e.st.CaptureItem(t.Context(), e.users[0], again, keepNote)
			if created {
				t.Error("the capture made an item, want a duplicate")
			}
			return err
		},
	} {
		t.Run(name+" removes the links of the item on both sides, in the same write", func(t *testing.T) {
			e := newResultsEnv(t)
			s := e.surrounded(t, e.users[0])
			before := map[string]store.Item{}
			for _, id := range []string{s.id, s.older, s.newer, s.without, s.removed} {
				before[id] = e.item(t, e.users[0], id)
			}
			if err := makePrivate(t, e, s.id); err != nil {
				t.Fatal(err)
			}
			want := []string{
				s.older + " " + s.id + " none", s.older + " " + s.newer + " linked",
				s.id + " " + s.newer + " none", s.id + " " + s.without + " none", s.id + " " + s.removed + " removed",
			}
			if got := e.states(t, e.users[0]); !slices.Equal(got, want) {
				t.Errorf("relations %q, want %q", got, want)
			}
			e.wantLinks(t, e.users[0], s.id)
			e.wantLinks(t, e.users[0], s.older, store.RelatedItem{ItemID: s.newer, Relation: store.CompletedBy, Adds: addsBackup})
			for _, id := range []string{s.id, s.older, s.newer} {
				e.assertWritten(t, before[id], e.item(t, e.users[0], id))
			}
			for _, id := range []string{s.older, s.newer} {
				e.writtenButLinks(t, before[id], e.item(t, e.users[0], id))
			}
			assertUnchanged(t, before[s.without], e.item(t, e.users[0], s.without))
			assertUnchanged(t, before[s.removed], e.item(t, e.users[0], s.removed))
			for _, r := range storetest.Relations(t, e.path, e.users[0]) {
				if r.State == store.RelationNone && !r.DecidedAt.Equal(e.clock.Now()) {
					t.Errorf("pair %+v, want it dated of the day its item became private", r)
				}
			}
			// Public again, its links do not come back, and none of its pairs is to compare before one of
			// its items is analysed again.
			if _, err := e.st.SetPrivate(t.Context(), e.users[0], s.id, false); err != nil {
				t.Fatal(err)
			}
			e.wantLinks(t, e.users[0], s.id)
			e.wantCandidates(t, s.id)
			for _, other := range []string{s.older, s.newer, s.without} {
				for _, c := range e.candidates(t, e.users[0], other) {
					if c.ID == s.id {
						t.Errorf("item %s is to compare with the item public again, want it to wait for an analysis", other)
					}
				}
			}
			e.clock.Advance(time.Minute)
			e.analyseAbout(t, e.users[0], s.id, "Orane sur un NAS", "Orane")
			e.wantCandidates(t, s.id, s.without, s.newer, s.older)
		})
	}
}

func TestLinksOfADeletedItem(t *testing.T) {
	t.Parallel()
	t.Run("a deletion removes every pair of the item and brings the items it was linked to", func(t *testing.T) {
		e := newResultsEnv(t)
		s := e.surrounded(t, e.users[0])
		before := map[string]store.Item{}
		for _, id := range []string{s.older, s.newer, s.without, s.removed} {
			before[id] = e.item(t, e.users[0], id)
		}
		if _, err := e.st.DeleteItem(t.Context(), e.users[0], s.id); err != nil {
			t.Fatal(err)
		}
		if got, want := e.states(t, e.users[0]), []string{s.older + " " + s.newer + " linked"}; !slices.Equal(got, want) {
			t.Errorf("relations %q, want %q", got, want)
		}
		for _, id := range []string{s.older, s.newer} {
			e.assertWritten(t, before[id], e.item(t, e.users[0], id))
			e.writtenButLinks(t, before[id], e.item(t, e.users[0], id))
		}
		assertUnchanged(t, before[s.without], e.item(t, e.users[0], s.without))
		assertUnchanged(t, before[s.removed], e.item(t, e.users[0], s.removed))
	})

	t.Run("The purge of a deleted item that was linked succeeds", func(t *testing.T) {
		e := newResultsEnv(t)
		s := e.surrounded(t, e.users[0])
		now := e.clock.Now()
		storetest.InsertComparisonCall(t, e.path, e.users[0], now, 0.25)
		if _, err := e.st.DeleteItem(t.Context(), e.users[0], s.id); err != nil {
			t.Fatal(err)
		}
		e.clock.Advance(31 * 24 * time.Hour)
		if counts := e.purge(t); counts.Items != 1 {
			t.Fatalf("PurgeTombstones = %+v, want the item purged", counts)
		}
		if calls := storetest.ComparisonCalls(t, e.path, e.users[0]); len(calls) != 1 {
			t.Errorf("comparison calls %+v, want the one of before", calls)
		}
		if spent, err := e.st.MonthSpend(t.Context(), e.users[0], now.Add(-time.Hour), now.Add(time.Hour)); err != nil || spent != 0.25 {
			t.Errorf("MonthSpend = %v, %v; want 0.25: the money spent stays counted", spent, err)
		}
	})

	t.Run("the purge succeeds for a tombstone that kept its pairs", func(t *testing.T) {
		e := newResultsEnv(t)
		older, _ := e.linkedPair(t, e.users[0], addsBackup)
		if _, err := rawDB(t, e.path).ExecContext(t.Context(), `UPDATE items SET deleted_at = ? WHERE user_id = ? AND id = ?`,
			e.clock.Now().UTC().Format(store.TimeLayout), e.users[0], older); err != nil {
			t.Fatal(err)
		}
		e.clock.Advance(31 * 24 * time.Hour)
		if counts := e.purge(t); counts.Items != 1 {
			t.Errorf("PurgeTombstones = %+v, want the item purged", counts)
		}
		if got := storetest.Relations(t, e.path, e.users[0]); len(got) != 0 {
			t.Errorf("relations %+v, want none", got)
		}
	})
}

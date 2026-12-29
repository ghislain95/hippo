package store_test

import (
	"encoding/json"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/fiche"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file check « The fiches to compare are found without AI » (note-requests) at the level
// of the store. One subtest per scenario, named after it, then its corners.

// wantFiches checks the fiches of the first user to compare the item id with for asked, in their order.
func (e *resultsEnv) wantFiches(t *testing.T, id, asked string, want ...string) {
	t.Helper()
	item, fiches, err := e.st.RequestedFiches(t.Context(), e.users[0], id, asked)
	if err != nil {
		t.Fatalf("RequestedFiches(%q) = %v", asked, err)
	}
	var got []string
	for _, f := range fiches {
		got = append(got, f.ID)
		if read := e.item(t, e.users[0], f.ID); f.Title != read.Title || !f.AnalyzedAt.Equal(*read.AnalyzedAt) || string(f.Fiche) != string(read.FicheJSON) {
			t.Errorf("%q: fiche %+v, want that of its item", asked, f)
		}
	}
	if item.ID != id || !slices.Equal(got, want) {
		t.Errorf("%q: fiches of %q %v, want %v", asked, item.ID, got, want)
	}
}

func TestRequestedFiches(t *testing.T) {
	t.Parallel()
	saying := func(e *resultsEnv, title, text string, subjects ...string) string {
		return e.described(t, e.users[0], func(a *store.Analysis) {
			a.Title, a.FicheJSON, a.SearchText, a.Subjects = title, ficheOf(text), text, subjects
		})
	}

	t.Run("A fiche is found by its subject, its title or its text", func(t *testing.T) {
		e := newResultsEnv(t)
		subject := saying(e, "Dicter sans clavier", "Une appli.", "Parlotte")
		title := saying(e, "Essai de Parlotte", "Une appli.")
		text := saying(e, "Dicter au micro", "On y cite Parlotte.")
		saying(e, "Une autre page", "Une appli.")
		e.wantFiches(t, e.noted(t), "parlotte", subject, title, text)
	})

	t.Run("Each name gets its fiche", func(t *testing.T) {
		e := newResultsEnv(t)
		trivio := saying(e, "Essai de Trivio", "Une appli.")
		first, second, third := saying(e, "Parlotte un", "Une appli."), saying(e, "Parlotte deux", "Une appli."), saying(e, "Parlotte trois", "Une appli.")
		id := e.noted(t)
		e.wantFiches(t, id, "Parlotte, Trivio", third, trivio, second)
		e.wantFiches(t, id, " Trivio ,, parlotte,PARLOTTE", trivio, third, second)
		e.wantFiches(t, id, "Parlotte", third, second, first)
	})

	t.Run("a fiche that two names find is taken once", func(t *testing.T) {
		e := newResultsEnv(t)
		both, one := saying(e, "Parlotte ou Trivio", "Une appli."), saying(e, "Parlotte", "Une appli.")
		e.wantFiches(t, e.noted(t), "Trivio, Parlotte", both, one)
	})

	t.Run("the words of a name are found apart in a fiche, all of them", func(t *testing.T) {
		e := newResultsEnv(t)
		apart := saying(e, "Garder ses fichiers", "La sauvegarde d'un NAS.")
		saying(e, "Un NAS en solde", "Une appli.")
		e.wantFiches(t, e.noted(t), "sauvegarde NAS", apart)
	})

	t.Run("What the web says of an item does not find it", func(t *testing.T) {
		e := newResultsEnv(t)
		web, both := saying(e, "Dicter au micro", "Une appli."), saying(e, "Dicter au clavier", "On y cite la Wi-Fi de Pârlotte.")
		for _, id := range []string{web, both} {
			e.set(t, e.users[0], id, "web_text", "'La Wi-Fi de Parlotte est gratuite.'")
		}
		id := e.noted(t)
		e.wantFiches(t, id, "Parlotte", both)
		e.wantFiches(t, id, "wi-fi parlotte", both)
		e.wantFiches(t, id, "Parlotte gratuite") // one word in the fiche, the other on the web
		e.wantFiches(t, id, "dicter appli", web) // the title and the fiche together
	})

	// Requirement « The words of the user name no fiche to compare »
	// (openspec/changes/fiche-passages/specs/note-requests).
	t.Run("An annotation does not name a fiche", func(t *testing.T) {
		e := newResultsEnv(t)
		mine, both := saying(e, "Dicter au micro", "Une appli."), saying(e, "Dicter au clavier", "On y cite Parlotte.")
		for n, id := range []string{mine, both} {
			it := e.item(t, e.users[0], id)
			e.passaged(t, e.users[0], id, did(it, n, fiche.Annotated, "unknown", "", "Comme Parlotte, la nuit."))
		}
		id := e.noted(t)
		e.wantFiches(t, id, "Parlotte", both)
		e.wantFiches(t, id, "Parlotte nuit") // one word in the fiche, the other of the user
	})

	t.Run("a fiche is still named by what its user changed or removed", func(t *testing.T) {
		e := newResultsEnv(t)
		reads := func(text string) store.Item {
			return e.item(t, e.users[0], e.described(t, e.users[0], func(a *store.Analysis) {
				a.Title, a.SearchText, a.Subjects = "Dicter au micro", text, nil
				a.FicheJSON = json.RawMessage(`{"template":"tip","tip":"` + text + `","steps":[],"materials":[],"warnings":[]}`)
			}))
		}
		changed, removed, other := reads("On y cite Parlotte."), reads("Ici aussi Parlotte."), reads("Une appli.")
		e.passaged(t, e.users[0], changed.ID, did(changed, 1, fiche.Changed, "tip", "On y cite Parlotte.", "On y cite Trivio."))
		e.passaged(t, e.users[0], removed.ID, did(removed, 2, fiche.Removed, "tip", "Ici aussi Parlotte.", ""))
		e.passaged(t, e.users[0], other.ID, did(other, 3, fiche.Changed, "tip", "Une appli.", "Une autre appli."))
		id := e.noted(t)
		e.wantFiches(t, id, "Parlotte", removed.ID, changed.ID)
		e.wantFiches(t, id, "Trivio")
	})

	t.Run("a subject too common for the links is compared on request, and a short name too", func(t *testing.T) {
		e := newResultsEnv(t)
		var all []string
		for range 12 {
			all = append(all, saying(e, "Une page", "Une appli.", "Go"))
		}
		e.wantFiches(t, e.noted(t), "Go", all[11], all[10], all[9])
	})

	t.Run("a private, a deleted, a link kept alone, another user's and an unanalysed item are not found", func(t *testing.T) {
		e := newResultsEnv(t)
		private, deleted := saying(e, "Parlotte", "Une appli.", "Parlotte"), saying(e, "Parlotte", "Une appli.", "Parlotte")
		if _, err := e.st.SetPrivate(t.Context(), e.users[0], private, true); err != nil {
			t.Fatal(err)
		}
		if _, err := e.st.DeleteItem(t.Context(), e.users[0], deleted); err != nil {
			t.Fatal(err)
		}
		e.about(t, e.users[1], "Parlotte", "Parlotte")
		waits := e.extractedLink(t, e.users[0])
		e.set(t, e.users[0], waits, "title", "'Parlotte'")
		alone := extracted(t, e.st, e.users[0], link("https://le-cap.example.com/d"), store.Extraction{Mode: "fallback", LinkOnly: true}).ID
		e.set(t, e.users[0], alone, "title", "'Parlotte'")
		e.wantFiches(t, e.noted(t), "Parlotte")
	})

	t.Run("neither the note nor the annotations of a fiche find it, nor the item itself", func(t *testing.T) {
		e := newResultsEnv(t)
		id, other := e.noted(t), saying(e, "Une page", "Une appli.")
		storetest.SetCaptureNote(t, e.path, e.users[0], other, "comme Parlotte")
		e.set(t, e.users[0], other, "annotations", "'Parlotte'")
		e.set(t, e.users[0], id, "title", "'Fictor et Parlotte'")
		e.wantFiches(t, id, "Parlotte")
	})

	t.Run("signs that the search takes for its own are words like others", func(t *testing.T) {
		e := newResultsEnv(t)
		id, quoted := e.noted(t), saying(e, `Le guide "NEAR" de C++`, "Une appli.")
		for _, asked := range []string{`"NEAR"`, `C++ "NEAR" *`, "title:guide OR"} {
			if _, _, err := e.st.RequestedFiches(t.Context(), e.users[0], id, asked); err != nil {
				t.Errorf("RequestedFiches(%q) = %v, want no error", asked, err)
			}
		}
		e.wantFiches(t, id, `"near"`, quoted)
		e.wantFiches(t, id, ` , "", *, — `)
	})

	t.Run("an item that may not leave has none", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.noted(t)
		saying(e, "Parlotte", "Une appli.")
		if _, err := e.st.SetPrivate(t.Context(), e.users[0], id, true); err != nil {
			t.Fatal(err)
		}
		if item, fiches, err := e.st.RequestedFiches(t.Context(), e.users[0], id, "Parlotte"); err != nil || item.ID != "" || fiches != nil {
			t.Errorf("RequestedFiches = %+v, %v, %v; want nothing", item, fiches, err)
		}
	})
}

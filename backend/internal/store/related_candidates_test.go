package store_test

import (
	"encoding/json"
	"reflect"
	"slices"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/changes/related-items/specs/related-items/spec.md at the level
// of the store: which pairs are to compare (RG-144, design D2). One subtest per scenario, named after
// it, grouped by requirement.

// described analyses a new link of userID with a valid tip that change changed; the clock moves on.
func (e *resultsEnv) described(t *testing.T, userID string, change func(a *store.Analysis)) string {
	t.Helper()
	id := e.extractedLink(t, userID)
	a := validTip(e.categoryID(t, userID, "Dev"), "page-fictive")
	a.Title = "Une page fictive"
	change(&a)
	if got := e.writeCall(t, userID, id, a); got.Settlement != store.SettledAnalyzed {
		t.Fatalf("WriteCallAnalysis = %+v, want the item analysed", got)
	}
	e.clock.Advance(time.Minute)
	return id
}

// ficheOf is a tip fiche that says text.
func ficheOf(text string) json.RawMessage {
	return json.RawMessage(`{"template":"tip","tip":"` + text + `","steps":[],"materials":[],"warnings":[]}`)
}

// aboutSubjects is an analysed item that nothing but its subjects brings near another one.
func (e *resultsEnv) aboutSubjects(t *testing.T, userID string, subjects ...string) string {
	t.Helper()
	return e.described(t, userID, func(a *store.Analysis) { a.Subjects = subjects })
}

// everyLinkHolds is a check that no sentence of a link fails.
func everyLinkHolds(string, string, json.RawMessage) bool { return true }

func (e *resultsEnv) candidates(t *testing.T, userID, id string) []store.Candidate {
	t.Helper()
	_, candidates, err := e.st.RelatedCandidates(t.Context(), userID, id, everyLinkHolds)
	if err != nil {
		t.Fatalf("RelatedCandidates: %v", err)
	}
	return candidates
}

// wantCandidates checks the candidates of the item id of the first user, in their order.
func (e *resultsEnv) wantCandidates(t *testing.T, id string, want ...string) {
	t.Helper()
	var got []string
	for _, c := range e.candidates(t, e.users[0], id) {
		got = append(got, c.ID)
	}
	if !slices.Equal(got, want) {
		t.Errorf("candidates of %s = %v, want %v", id, got, want)
	}
}

func TestRelatedCandidates(t *testing.T) {
	t.Run("An analysed item is compared with the fiches that share its subject", func(t *testing.T) {
		t.Run("Two items with the same subject are linked", func(t *testing.T) {
			e := newResultsEnv(t)
			older := e.described(t, e.users[0], func(a *store.Analysis) {
				a.Title, a.FicheJSON, a.Subjects = "Orane 9 arrive", ficheOf("Le texte de la première fiche."), []string{"Orane", "Tyl"}
			})
			newer := e.described(t, e.users[0], func(a *store.Analysis) {
				a.Title, a.FicheJSON, a.Subjects = "Une autre page", ficheOf("Le texte de la seconde fiche."), []string{"Pavane", "orane"}
			})
			item, got, err := e.st.RelatedCandidates(t.Context(), e.users[0], newer, everyLinkHolds)
			if err != nil || len(got) != 1 {
				t.Fatalf("RelatedCandidates = %+v, %v; want one candidate", got, err)
			}
			want := func(id, title, text string) store.ComparedFiche {
				return store.ComparedFiche{Compared: store.Compared{ID: id, AnalyzedAt: *e.item(t, e.users[0], id).AnalyzedAt}, Title: title, Fiche: ficheOf(text)}
			}
			if !reflect.DeepEqual(item, want(newer, "Une autre page", "Le texte de la seconde fiche.")) {
				t.Errorf("item = %+v", item)
			}
			if !reflect.DeepEqual(got[0].ComparedFiche, want(older, "Orane 9 arrive", "Le texte de la première fiche.")) || !slices.Equal(got[0].Subjects, []string{"orane"}) {
				t.Errorf("candidate = %+v, want the first item with the subject they share", got[0])
			}
			e.wantCandidates(t, older, newer) // the same pair, from its other side
		})

		t.Run("An item of before the subjects is found by its tags", func(t *testing.T) {
			e := newResultsEnv(t)
			old := e.described(t, e.users[0], func(a *store.Analysis) { a.Tags = []string{"orane-build"} })
			e.wantCandidates(t, e.aboutSubjects(t, e.users[0], "Orane Build"), old)
		})

		t.Run("An item of before the subjects is found by its title", func(t *testing.T) {
			e := newResultsEnv(t)
			old := e.described(t, e.users[0], func(a *store.Analysis) { a.Title = "Installer Orane Build sur un NAS" })
			e.described(t, e.users[0], func(a *store.Analysis) { a.Title = "Le build d'Orane" }) // not word for word
			e.wantCandidates(t, e.aboutSubjects(t, e.users[0], "Órane build"), old)
		})

		t.Run("A subject found only in the text of a fiche links nothing", func(t *testing.T) {
			e := newResultsEnv(t)
			id := e.described(t, e.users[0], func(a *store.Analysis) { a.SearchText = "On y cite Orane Build en passant." })
			note := "Orane Build"
			if _, err := e.st.EditItem(t.Context(), e.users[0], id, store.ItemEdit{
				Annotations: store.Change[string]{Set: true, Value: &note}, UserNote: store.Change[string]{Set: true, Value: &note},
			}); err != nil {
				t.Fatal(err)
			}
			e.wantCandidates(t, e.aboutSubjects(t, e.users[0], "Orane Build"))
		})

		t.Run("An item without a candidate costs nothing", func(t *testing.T) {
			e := newResultsEnv(t)
			e.aboutSubjects(t, e.users[0], "Tyl")
			e.wantCandidates(t, e.aboutSubjects(t, e.users[0], "Orane"))
		})

		t.Run("An item without subject is not compared", func(t *testing.T) {
			e := newResultsEnv(t)
			titled := func(a *store.Analysis) { a.Title = "Orane 9 arrive" }
			e.described(t, e.users[0], titled)
			e.wantCandidates(t, e.described(t, e.users[0], titled))
		})

		poor := func(a *store.Analysis) {
			a.Subjects, a.ContentOK, a.ContentIssue = []string{"Orane"}, false, ptr("Le contenu est coupé.")
		}
		t.Run("A newer item with a poor content is not compared", func(t *testing.T) {
			e := newResultsEnv(t)
			older := e.aboutSubjects(t, e.users[0], "Orane")
			newer := e.described(t, e.users[0], poor)
			e.wantCandidates(t, newer)
			e.wantCandidates(t, older)
		})

		t.Run("An older item with a poor content can be completed", func(t *testing.T) {
			e := newResultsEnv(t)
			older := e.described(t, e.users[0], poor)
			newer := e.aboutSubjects(t, e.users[0], "Orane")
			e.wantCandidates(t, newer, older)
			e.wantCandidates(t, older, newer)
		})
	})

	t.Run("A subject too broad does not link by itself", func(t *testing.T) {
		t.Run("The name of a category links nothing", func(t *testing.T) {
			for _, status := range []string{"active", "proposed"} {
				e := newResultsEnv(t)
				garden := storetest.AddCategory(t, e.path, e.users[0], storetest.NewCategory{Name: "Jardin fleuri", Status: status})
				storetest.AddCategory(t, e.path, e.users[1], storetest.NewCategory{Name: "Orane", Status: "active"})
				first := e.aboutSubjects(t, e.users[0], "jardin  Fleuri", "Orane")
				second := e.aboutSubjects(t, e.users[0], "jardin fleuri")
				e.wantCandidates(t, second)
				// The other subject still counts, whatever the categories of another user.
				third := e.aboutSubjects(t, e.users[0], "jardin fleuri", "Orane")
				if got := e.candidates(t, e.users[0], third); len(got) != 1 || got[0].ID != first || !slices.Equal(got[0].Subjects, []string{"Orane"}) {
					t.Errorf("candidates = %+v, want the first item by « Orane » alone", got)
				}
				// A category that is gone no longer names anything.
				storetest.DeleteCategory(t, e.path, e.users[0], garden)
				e.wantCandidates(t, second, third, first)
			}
		})

		t.Run("A subject carried by many items is not enough", func(t *testing.T) {
			e := newResultsEnv(t)
			var ids []string
			for range 10 {
				ids = append(ids, e.aboutSubjects(t, e.users[0], "Orane"))
			}
			tenth := e.aboutSubjects(t, e.users[0], "Orane")
			e.wantCandidates(t, tenth, ids[9], ids[8], ids[7]) // 10 others carry it
			e.wantCandidates(t, e.aboutSubjects(t, e.users[0], "Orane"))
		})

		t.Run("only the items that may be compared make a subject common", func(t *testing.T) {
			e := newResultsEnv(t)
			var ids []string
			for range 10 {
				ids = append(ids, e.aboutSubjects(t, e.users[0], "Orane"))
			}
			for range 3 {
				e.described(t, e.users[1], func(a *store.Analysis) {
					a.Title, a.Tags, a.Subjects = "Orane 9 arrive", []string{"orane"}, []string{"Orane"}
				})
			}
			private := e.aboutSubjects(t, e.users[0], "Orane")
			if _, err := e.st.SetPrivate(t.Context(), e.users[0], private, true); err != nil {
				t.Fatal(err)
			}
			if _, err := e.st.DeleteItem(t.Context(), e.users[0], e.aboutSubjects(t, e.users[0], "Orane")); err != nil {
				t.Fatal(err)
			}
			e.wantCandidates(t, e.aboutSubjects(t, e.users[0], "Orane"), ids[9], ids[8], ids[7])
		})

		t.Run("A second shared subject makes a common one count", func(t *testing.T) {
			e := newResultsEnv(t)
			both := e.aboutSubjects(t, e.users[0], "Orane", "Migration de Tyl")
			for range 10 {
				e.aboutSubjects(t, e.users[0], "Orane")
			}
			item := e.aboutSubjects(t, e.users[0], "Orane", "Migration de Tyl")
			e.wantCandidates(t, item, both)
			if got := e.candidates(t, e.users[0], item); len(got) == 1 && !slices.Equal(got[0].Subjects, []string{"Orane", "Migration de Tyl"}) {
				t.Errorf("subjects = %q, want both, in the order of the item", got[0].Subjects)
			}
		})

		t.Run("A short subject is not looked for in the titles", func(t *testing.T) {
			e := newResultsEnv(t)
			e.described(t, e.users[0], func(a *store.Analysis) { a.Title, a.Tags = "Go, on y va", []string{"go"} })
			e.wantCandidates(t, e.aboutSubjects(t, e.users[0], "Go"))
			// The signs of a name do not make it longer.
			for _, short := range []string{"Go !!", ".NET", "C / C++"} {
				e.described(t, e.users[0], func(a *store.Analysis) { a.Title = short + ", on y va" })
				e.wantCandidates(t, e.aboutSubjects(t, e.users[0], short))
			}
			// By its subject, it is.
			first := e.aboutSubjects(t, e.users[0], "Tyl")
			e.wantCandidates(t, e.aboutSubjects(t, e.users[0], "tyl"), first)
			// Four characters are enough, accents or not.
			titled := e.described(t, e.users[0], func(a *store.Analysis) { a.Title = "Le Pére Noé" })
			e.wantCandidates(t, e.aboutSubjects(t, e.users[0], "Père"), titled)
		})
	})

	t.Run("Three pairs at most are compared for an analysis, the closest first", func(t *testing.T) {
		t.Run("Four candidates give three comparisons", func(t *testing.T) {
			e := newResultsEnv(t)
			var ids []string
			for range 4 {
				ids = append(ids, e.aboutSubjects(t, e.users[0], "Orane"))
				e.clock.Advance(24 * time.Hour)
			}
			e.wantCandidates(t, e.aboutSubjects(t, e.users[0], "Orane"), ids[3], ids[2], ids[1])
		})

		t.Run("The closest item comes first", func(t *testing.T) {
			e := newResultsEnv(t)
			closest := e.aboutSubjects(t, e.users[0], "Tyl", "Orane")
			rare := e.aboutSubjects(t, e.users[0], "Tyl")
			var recent []string
			for range 3 {
				recent = append(recent, e.aboutSubjects(t, e.users[0], "Orane"))
			}
			// Two shared subjects, then the subject the fewest items carry, then the last captured.
			e.wantCandidates(t, e.aboutSubjects(t, e.users[0], "Orane", "Tyl"), closest, rare, recent[2])
		})

		t.Run("a pair linked, removed or judged since the analysis takes no place", func(t *testing.T) {
			e := newResultsEnv(t)
			var ids []string
			for range 7 {
				ids = append(ids, e.aboutSubjects(t, e.users[0], "Orane"))
			}
			item := e.aboutSubjects(t, e.users[0], "Orane")
			storetest.Relate(t, e.st, e.users[0], item, ids[6], addsBackup)
			storetest.Relate(t, e.st, e.users[0], item, ids[5], addsBackup)
			if err := e.st.RemoveRelation(t.Context(), e.users[0], item, ids[5]); err != nil {
				t.Fatal(err)
			}
			storetest.Relate(t, e.st, e.users[0], item, ids[4], "")
			e.wantCandidates(t, item, ids[3], ids[2], ids[1])
			// Analysed again, the item is compared again with the pair without link, not with the two others.
			e.clock.Advance(time.Minute)
			e.analyseAbout(t, e.users[0], item, "Une page fictive", "Orane")
			e.wantCandidates(t, item, ids[4], ids[3], ids[2])
		})

		t.Run("a pair judged at the date of the analysis is not judged again", func(t *testing.T) {
			e := newResultsEnv(t)
			first := e.aboutSubjects(t, e.users[0], "Orane")
			item := e.aboutSubjects(t, e.users[0], "Orane")
			e.clock.Advance(-time.Hour) // a clock set back: the pair takes the date of the analysis
			storetest.Relate(t, e.st, e.users[0], first, item, "")
			e.wantCandidates(t, item)
		})
	})

	t.Run("Links stay within one user", func(t *testing.T) {
		t.Run("Another user's item with the same subject is not a candidate", func(t *testing.T) {
			e := newResultsEnv(t)
			theirs := e.described(t, e.users[1], func(a *store.Analysis) {
				a.Title, a.Tags, a.Subjects = "Orane 9 arrive", []string{"orane"}, []string{"Orane"}
			})
			mine := e.aboutSubjects(t, e.users[0], "Orane")
			e.wantCandidates(t, mine)
			if got := e.candidates(t, e.users[1], theirs); len(got) != 0 {
				t.Errorf("candidates of the other user = %+v, want none", got)
			}
			// Another user's item is no item at all.
			if item, got, err := e.st.RelatedCandidates(t.Context(), e.users[0], theirs, everyLinkHolds); err != nil || len(got) != 0 || !reflect.DeepEqual(item, store.ComparedFiche{}) {
				t.Errorf("RelatedCandidates = %+v, %+v, %v; want nothing", item, got, err)
			}
		})
	})

	t.Run("A private item is never compared", func(t *testing.T) {
		for name, withdraw := range map[string]func(e *resultsEnv, id string) error{
			"private": func(e *resultsEnv, id string) error {
				_, err := e.st.SetPrivate(t.Context(), e.users[0], id, true)
				return err
			},
			"deleted": func(e *resultsEnv, id string) error {
				_, err := e.st.DeleteItem(t.Context(), e.users[0], id)
				return err
			},
		} {
			t.Run("neither side of a pair is "+name, func(t *testing.T) {
				e := newResultsEnv(t)
				gone := e.described(t, e.users[0], func(a *store.Analysis) {
					a.Title, a.Tags, a.Subjects = "Orane 9 arrive", []string{"orane"}, []string{"Orane"}
				})
				other := e.aboutSubjects(t, e.users[0], "Orane")
				if err := withdraw(e, gone); err != nil {
					t.Fatal(err)
				}
				e.wantCandidates(t, other)
				if item, got, err := e.st.RelatedCandidates(t.Context(), e.users[0], gone, everyLinkHolds); err != nil || len(got) != 0 || !reflect.DeepEqual(item, store.ComparedFiche{}) {
					t.Errorf("RelatedCandidates = %+v, %+v, %v; want nothing", item, got, err)
				}
			})
		}

		t.Run("An item kept as a link alone is not compared", func(t *testing.T) {
			e := newResultsEnv(t)
			title := "Orane 9 arrive"
			extracted(t, e.st, e.users[0], link("https://le-cap.example.com/c"), store.Extraction{Mode: "fallback", LinkOnly: true, Title: &title})
			e.wantCandidates(t, e.aboutSubjects(t, e.users[0], "Orane"))
		})

		t.Run("an item without a fiche yet is not compared", func(t *testing.T) {
			e := newResultsEnv(t)
			title := "Orane 9 arrive"
			extracted(t, e.st, e.users[0], link("https://example.com/orane"), store.Extraction{Mode: "full", Title: &title, ContentText: ptr("Body")})
			e.wantCandidates(t, e.aboutSubjects(t, e.users[0], "Orane"))
		})
	})

	t.Run("a subject is never read as a syntax", func(t *testing.T) {
		e := newResultsEnv(t)
		for _, subject := range []string{
			`Orane "Build"`, `"`, `""""`, `Orane OR Tyl`, `NEAR(Orane Tyl)`, `title:Orane`, `{title}: Orane`, `Orane*`, `^Orane`, `-Orane`,
			`....`, `★★★★`, `'; DROP TABLE items; --`, `Orane AND (`, `C++ / C#`, "\x00\x01\x02\x03", `%Orane_`,
		} {
			titled := e.described(t, e.users[0], func(a *store.Analysis) { a.Title = "Page sur " + subject })
			words := e.described(t, e.users[0], func(a *store.Analysis) { a.Title = "Orane et Tyl, toutes les nouvelles" })
			item := e.aboutSubjects(t, e.users[0], subject)
			for _, c := range e.candidates(t, e.users[0], item) {
				if c.ID == words && !slices.Contains([]string{`Orane*`, `^Orane`, `-Orane`, `%Orane_`}, subject) {
					t.Errorf("%q found a title that does not hold it", subject)
				}
			}
			for _, id := range []string{titled, words, item} {
				if _, err := e.st.DeleteItem(t.Context(), e.users[0], id); err != nil {
					t.Fatal(err)
				}
			}
		}
	})

	t.Run("a subject of signs alone is found by the subjects of other items only", func(t *testing.T) {
		e := newResultsEnv(t)
		e.described(t, e.users[0], func(a *store.Analysis) { a.Title = "Une page ★★★★" })
		first := e.aboutSubjects(t, e.users[0], "★★★★")
		e.wantCandidates(t, e.aboutSubjects(t, e.users[0], "★★★★"), first)
	})
}

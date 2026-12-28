package httpapi_test

import (
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The title that a user gives to an item (RG-163, ADR-0060): one subtest per scenario of
// openspec/changes/item-title/specs/item-editing, named after it. What leaves for the AI is in
// title_private_test.go. Every title and address is invented.

// retitled gives the item id of the owner title, by the API, and returns the answer.
func (f fixture) retitled(t *testing.T, id, title string) map[string]any {
	t.Helper()
	return f.patchOK(t, id, members{"title": title}.json(t))
}

// wantTitles checks the title shown of an answered item and the one Hippo gave, nil for an item that
// follows Hippo, and that user_edited says so.
func wantTitles(t *testing.T, item map[string]any, title string, given any) {
	t.Helper()
	assertMembers(t, item, map[string]any{"title": title, "given_title": given})
	if got := slices.Contains(userEdited(t, item), "title"); got != (given != nil) {
		t.Errorf("user_edited = %v with given_title %v", userEdited(t, item), given)
	}
}

// detail is the item id of the owner, as GET answers it.
func (f fixture) detail(t *testing.T, id string) map[string]any {
	t.Helper()
	_, item := capturedItem(t, f.get(t, "/api/items/"+id, testToken), http.StatusOK)
	return item
}

// namedLink is an analysed link of the owner titled title by Hippo.
func (f fixture) namedLink(t *testing.T, name, title string) string {
	t.Helper()
	id := f.analysedLink(t, name)
	storetest.SetTitle(t, f.dbPath, f.userID, id, title)
	return id
}

const breadTitle = "Pain sans pétrissage"

func TestTitleCorrection(t *testing.T) {
	t.Parallel()

	t.Run("A title of one's own", func(t *testing.T) {
		f := newFixture(t)
		id := f.namedLink(t, "pain", breadTitle)
		raw, item := capturedItem(t, f.patchItem(t, testToken, id, members{"title": "  Le pain\ndu dimanche "}.json(t)), http.StatusOK)
		wantTitles(t, item, "Le pain du dimanche", breadTitle)
		wantItemSchema(t, raw)
		wantTitles(t, f.detail(t, id), "Le pain du dimanche", breadTitle)
	})

	t.Run("A second title keeps the one of Hippo", func(t *testing.T) {
		f := newFixture(t)
		id := f.namedLink(t, "pain", breadTitle)
		f.retitled(t, id, "Le pain du dimanche")
		item := f.retitled(t, id, "Le pain du lundi")
		wantTitles(t, item, "Le pain du lundi", breadTitle)
		if got := userEdited(t, item); !slices.Equal(got, []string{"title"}) {
			t.Errorf("user_edited = %v, want title once", got)
		}
	})

	t.Run("The title of Hippo is put back", func(t *testing.T) {
		f := newFixture(t)
		id := f.namedLink(t, "pain", breadTitle)
		f.patchOK(t, id, `{"tags": ["four"]}`)
		f.retitled(t, id, "Le pain du dimanche")
		item := f.patchOK(t, id, `{"title": null}`)
		wantTitles(t, item, breadTitle, nil)
		if got := userEdited(t, item); !slices.Equal(got, []string{"tags"}) {
			t.Errorf("user_edited = %v, want the other correction kept", got)
		}
	})

	t.Run("Writing the title of Hippo again puts it back", func(t *testing.T) {
		// Twice as many spaces in the second: what was cleaned is what is compared, on both sides.
		for _, given := range []string{breadTitle, "Pain  sans pétrissage"} {
			f := newFixture(t)
			id := f.namedLink(t, "pain", given)
			f.retitled(t, id, "Le pain du dimanche")
			wantTitles(t, f.retitled(t, id, " Pain sans  pétrissage"), given, nil)
		}
	})

	t.Run("The current title sent again changes nothing", func(t *testing.T) {
		f := newFixture(t)
		id := f.namedLink(t, "pain", breadTitle)
		before := f.storedItem(t, f.userID, id)
		f.clock.Advance(time.Minute)
		wantTitles(t, f.retitled(t, id, breadTitle), breadTitle, nil)
		wantTitles(t, f.patchOK(t, id, `{"title": null}`), breadTitle, nil)
		f.wantStored(t, id, before)

		f.retitled(t, id, "Le pain du dimanche")
		before = f.storedItem(t, f.userID, id)
		f.clock.Advance(time.Minute)
		wantTitles(t, f.retitled(t, id, "Le pain du dimanche "), "Le pain du dimanche", breadTitle)
		wantTitles(t, f.patchOK(t, id, `{"is_pinned": false}`), "Le pain du dimanche", breadTitle) // without title
		f.wantStored(t, id, before)
	})

	t.Run("An empty or too long title is refused", func(t *testing.T) {
		f := newFixture(t)
		id := f.namedLink(t, "pain", breadTitle)
		before := f.storedItem(t, f.userID, id)
		f.clock.Advance(time.Minute)
		for _, title := range []string{"", " \n ", strings.Repeat("é", 1001)} {
			assertProblemType(t, f.patchItem(t, testToken, id, members{"title": title, "is_pinned": true}.json(t)), http.StatusBadRequest, blankType)
		}
		f.wantStored(t, id, before)
		longest := strings.Repeat("é", 1000)
		wantTitles(t, f.retitled(t, id, "\n "+longest+" "), longest, breadTitle) // counted once cleaned
	})

	t.Run("A private item takes a title", func(t *testing.T) {
		f := newFixture(t)
		id := f.newLink(t, testToken, true)
		item := f.retitled(t, id, "Mon bilan")
		wantTitles(t, item, "Mon bilan", "example.com")
		assertMembers(t, item, map[string]any{"is_private": true, "status": "queued"})
	})

	t.Run("another user's item answers 404", func(t *testing.T) {
		f := newFixture(t)
		id := f.namedLink(t, "pain", breadTitle)
		assertProblemType(t, f.patchItem(t, otherToken, id, `{"title": "Le mien"}`), http.StatusNotFound, blankType)
		wantTitles(t, f.detail(t, id), breadTitle, nil)
	})

	t.Run("a title is not logged", func(t *testing.T) {
		f := newFixture(t)
		id := f.namedLink(t, "pain", breadTitle)
		f.retitled(t, id, "Le zanzibar")
		f.patchItem(t, testToken, id, `{"title": "`+strings.Repeat("zanzibar ", 200)+`"}`)
		if strings.Contains(f.logs.String(), "zanzibar") {
			t.Error("the logs hold the title")
		}
	})
}

func TestTitleOfTheUserStays(t *testing.T) {
	t.Parallel()

	t.Run("The extraction leaves the title of the user", func(t *testing.T) {
		for name, c := range map[string]struct {
			page  http.HandlerFunc
			given string
		}{
			"a page read": {func(rw http.ResponseWriter, _ *http.Request) {
				rw.Header().Set("Content-Type", "text/html; charset=utf-8")
				_, _ = rw.Write(pagestest.Article("Tuning SQLite", strings.Repeat("Le texte de la page. ", 30)))
			}, "Tuning SQLite"},
			// The provisional title is written again: it must not be the one of the user.
			"a page that cannot be read": {http.NotFound, "example.com"},
		} {
			t.Run(name, func(t *testing.T) {
				f := newFixture(t)
				id := f.newLink(t, testToken, false)
				f.retitled(t, id, "À lire ce soir")
				pages := http.NewServeMux()
				pages.HandleFunc("example.com/a", c.page)
				f.extractAll(t, pages, "example.com")
				item := f.detail(t, id)
				assertMembers(t, item, map[string]any{"status": "extracted"})
				wantTitles(t, item, "À lire ce soir", c.given)
			})
		}
	})

	t.Run("A changed note leaves the title of the user", func(t *testing.T) {
		f := newFixture(t)
		_, item := capturedItem(t, f.capture(t, testToken, `{"note": "Courses"}`), http.StatusCreated)
		id := key(item)
		f.retitled(t, id, "Samedi")
		wantTitles(t, f.patchOK(t, id, `{"user_note": "Idées cadeaux"}`), "Samedi", "Idées cadeaux")
		wantTitles(t, f.patchOK(t, id, `{"title": null}`), "Idées cadeaux", nil)
	})

	t.Run("a title and a note sent together are both applied", func(t *testing.T) {
		f := newFixture(t)
		_, item := capturedItem(t, f.capture(t, testToken, `{"note": "Courses"}`), http.StatusCreated)
		id := key(item)
		wantTitles(t, f.patchOK(t, id, `{"user_note": "Idées cadeaux", "title": "Samedi"}`), "Samedi", "Idées cadeaux")
		// The title of the new note is the one of Hippo: the item follows it again.
		wantTitles(t, f.patchOK(t, id, `{"user_note": "Menu", "title": "Menu"}`), "Menu", nil)
		f.retitled(t, id, "Samedi")
		wantTitles(t, f.patchOK(t, id, `{"user_note": "Liste", "title": null}`), "Liste", nil)
	})
}

func TestTitleOfTheUserIsFound(t *testing.T) {
	t.Parallel()

	t.Run("The export carries the title of the user", func(t *testing.T) {
		f := newExportFixture(t)
		id := f.namedLink(t, "pain", breadTitle)
		f.retitled(t, id, "Le pain du dimanche")
		_, body := f.export(t).fileOf(t, id)
		if !strings.HasPrefix(body, "---\ntitle: \"Le pain du dimanche\"\n") || strings.Contains(body, breadTitle) {
			t.Errorf("file:\n%s\nwant the title of the user, and that of Hippo nowhere", body)
		}
	})

	t.Run("the search, the lists, the sync and the links show it", func(t *testing.T) {
		f := newFixture(t)
		older, _ := f.linkedItems(t, "Donne le prix.")
		storetest.SetTitle(t, f.dbPath, f.userID, older, breadTitle)
		_, token := f.fullSync(t)
		f.retitled(t, older, "Dimanche zanzibar")

		wantIDs(t, "the word of the user", f.search(t, "zanzibar").IDs, older)
		wantIDs(t, "the word of Hippo", f.search(t, "pétrissage").IDs)
		for _, row := range f.search(t, "zanzibar").Entries {
			if row["title"] != "Dimanche zanzibar" {
				t.Errorf("listed as %v", row["title"])
			}
		}
		synced := 0
		for _, p := range f.syncPages(t, testToken, params("sync_token", token, "limit", "100")) {
			for _, item := range p.Items {
				if key(item) == older {
					synced++
					wantTitles(t, item, "Dimanche zanzibar", breadTitle)
				}
			}
		}
		if synced != 1 {
			t.Errorf("the item came %d times in the sync, want once", synced)
		}

		f.patchOK(t, older, `{"title": null}`)
		wantIDs(t, "the word of the user, once put back", f.search(t, "zanzibar").IDs)
		wantIDs(t, "the word of Hippo, once put back", f.search(t, "pétrissage").IDs, older)
	})
}

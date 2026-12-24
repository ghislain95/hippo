package store_test

import (
	"reflect"
	"slices"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// toSearch are the ids of the queue of userID, whose count is checked with them.
func (e *resultsEnv) toSearch(t *testing.T, userID string) []string {
	t.Helper()
	items, err := e.st.ItemsToSearch(t.Context(), userID, 100)
	if err != nil {
		t.Fatalf("ItemsToSearch: %v", err)
	}
	ids := make([]string, len(items))
	for i, item := range items {
		ids[i] = item.ID
	}
	if n, err := e.st.CountItemsToSearch(t.Context(), userID); err != nil || n != len(ids) {
		t.Errorf("CountItemsToSearch = %d, %v; want %d", n, err, len(ids))
	}
	return ids
}

// set writes column of the item id of userID by SQL: value is an expression.
func (e *resultsEnv) set(t *testing.T, userID, id, column, value string) {
	t.Helper()
	if _, err := rawDB(t, e.path).ExecContext(t.Context(), `UPDATE items SET `+column+` = `+value+` WHERE user_id = ? AND id = ?`, userID, id); err != nil {
		t.Fatalf("set %s: %v", column, err)
	}
}

// The queue of the web searches (web-supplement design D3).
func TestItemsToSearch(t *testing.T) {
	t.Parallel()
	const question = "Quelle est la licence d'Orane ?"

	t.Run("the item analysed last comes first, each user has their own", func(t *testing.T) {
		e := newResultsEnv(t)
		first, second := e.asked(t, e.users[0], question), e.asked(t, e.users[0], question)
		other := e.asked(t, e.users[1], question)
		e.analyseAsking(t, e.users[0], first, question)
		if got := e.toSearch(t, e.users[0]); !slices.Equal(got, []string{first, second}) {
			t.Errorf("queue = %v, want %v", got, []string{first, second})
		}
		if got := e.toSearch(t, e.users[1]); !slices.Equal(got, []string{other}) {
			t.Errorf("queue of the other user = %v, want %v", got, []string{other})
		}
		if items, err := e.st.ItemsToSearch(t.Context(), e.users[0], 1); err != nil || len(items) != 1 {
			t.Errorf("ItemsToSearch(1) = %d items, %v", len(items), err)
		}
	})

	t.Run("an item carries what its request needs", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.asked(t, e.users[0], question)
		e.set(t, e.users[0], id, "search_text", "'Une ligne.'||char(10)||'Une autre.'")
		e.set(t, e.users[0], id, "content_text", "'Orane, la page.'")
		read := func() store.WebItem {
			items, err := e.st.ItemsToSearch(t.Context(), e.users[0], 10)
			if err != nil || len(items) != 1 {
				t.Fatalf("ItemsToSearch = %d items, %v", len(items), err)
			}
			return items[0]
		}
		item := e.item(t, e.users[0], id)
		want := store.WebItem{
			ID: id, AnalyzedAt: *item.AnalyzedAt, Title: "Installer Orane", Question: question, Fiche: "Une ligne.\nUne autre.", URL: *item.URL,
		}
		if got := read(); !reflect.DeepEqual(got, want) {
			t.Errorf("item without note = %+v, want %+v", got, want)
		}
		e.set(t, e.users[0], id, "voice_outcome", "'read'")
		e.set(t, e.users[0], id, "screen_outcome", "'read'")
		e.set(t, e.users[0], id, "transcript", "'La voix.'")
		e.set(t, e.users[0], id, "screen_text", "'L''écran.'")
		e.set(t, e.users[0], id, "site_name", "'Le site'")
		e.set(t, e.users[0], id, "user_note", "'Pour Tyl'")
		want.Note, want.SiteName = ptr("Pour Tyl"), ptr("Le site")
		want.Sources = store.ItemSources{Content: ptr("Orane, la page."), Transcript: ptr("La voix."), ScreenText: ptr("L'écran.")}
		if got := read(); !reflect.DeepEqual(got, want) {
			t.Errorf("item with a note = %+v, want %+v", got, want)
		}
	})

	t.Run("the date of its supplement comes with an item analysed again", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.asked(t, e.users[0], question)
		storetest.Supplement(t, e.st, e.users[0], id, storetest.Cited(t, "Orane est libre.", orane))
		searched := e.item(t, e.users[0], id).WebSupplement.SearchedAt
		if got := e.toSearch(t, e.users[0]); len(got) != 0 {
			t.Fatalf("queue = %v, want an analysis searched once", got)
		}
		e.clock.Advance(time.Hour)
		e.analyseAsking(t, e.users[0], id, question)
		items, err := e.st.ItemsToSearch(t.Context(), e.users[0], 10)
		if err != nil || len(items) != 1 || items[0].SearchedAt == nil || !items[0].SearchedAt.Equal(searched) {
			t.Errorf("ItemsToSearch = %+v, %v; want the item with the date %s", items, err, searched)
		}
	})

	t.Run("a search that found nothing takes the item out", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.asked(t, e.users[0], question)
		if written, err := e.st.WriteWebSupplement(t.Context(), e.users[0], e.found(t, e.users[0], id)); err != nil || !written {
			t.Fatalf("WriteWebSupplement = %t, %v", written, err)
		}
		if got := e.toSearch(t, e.users[0]); len(got) != 0 {
			t.Errorf("queue = %v, want none", got)
		}
	})

	t.Run("two calls end an analysis, whatever became of them", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.asked(t, e.users[0], question)
		for n := range store.MaxWebSearchesPerAnalysis {
			if got := e.toSearch(t, e.users[0]); !slices.Equal(got, []string{id}) {
				t.Fatalf("queue after %d calls = %v, want the item", n, got)
			}
			call, err := e.st.ReserveWebSearch(t.Context(), e.users[0], e.webSearch(t, e.users[0], id, e.clock.Now(), 0.033), webAt(e.clock.Now()))
			if err != nil {
				t.Fatalf("ReserveWebSearch: %v", err)
			}
			if err := e.st.SettleWebSearch(t.Context(), e.users[0], call, store.WebUsage{}); err != nil {
				t.Fatalf("SettleWebSearch: %v", err)
			}
		}
		if got := e.toSearch(t, e.users[0]); len(got) != 0 {
			t.Errorf("queue after two calls = %v, want none", got)
		}
		e.analyseAsking(t, e.users[0], id, question)
		if got := e.toSearch(t, e.users[0]); !slices.Equal(got, []string{id}) {
			t.Errorf("queue after a new analysis = %v, want the item", got)
		}
	})

	for name, change := range map[string][2]string{
		"a private item":                     {"is_private", "1"},
		"a deleted item":                     {"deleted_at", "'2026-12-23T10:00:00.000Z'"},
		"a note":                             {"kind", "'note'"},
		"an image":                           {"kind", "'image'"},
		"a link without question":            {"web_question", "NULL"},
		"a supplement removed":               {"web_removed", "1"},
		"a link that waits for its analysis": {"status", "'extracted'"},
		"a link whose analysis failed":       {"status", "'failed'"},
		"a link without any text read":       {"content_text", "NULL"},
		"a link whose text is empty":         {"content_text", "''"},
	} {
		t.Run(name+" is not in the queue", func(t *testing.T) {
			e := newResultsEnv(t)
			id := e.asked(t, e.users[0], question)
			if got := e.toSearch(t, e.users[0]); !slices.Equal(got, []string{id}) {
				t.Fatalf("queue = %v, want the item: the test proves nothing", got)
			}
			e.set(t, e.users[0], id, change[0], change[1])
			if got := e.toSearch(t, e.users[0]); len(got) != 0 {
				t.Errorf("queue = %v, want none", got)
			}
		})
	}

	for column, outcome := range map[string]string{"transcript": "voice_outcome", "screen_text": "screen_outcome"} {
		t.Run("a reel with its "+column+" alone is in the queue", func(t *testing.T) {
			e := newResultsEnv(t)
			id := e.asked(t, e.users[0], question)
			e.set(t, e.users[0], id, "content_text", "NULL")
			e.set(t, e.users[0], id, outcome, "'read'")
			e.set(t, e.users[0], id, column, "'Orane.'")
			if got := e.toSearch(t, e.users[0]); !slices.Equal(got, []string{id}) {
				t.Errorf("queue = %v, want the item", got)
			}
		})
	}
}

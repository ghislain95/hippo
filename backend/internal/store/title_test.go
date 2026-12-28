package store_test

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The two titles of an item in the store (RG-163, item-title design D2, D3).

func ownTitle(title string) store.ItemEdit {
	return store.ItemEdit{Title: store.Change[string]{Set: true, Value: &title}}
}

// Requirement « Both titles go with their item » of openspec/changes/item-title/specs/item-deletion.
func TestTitlesOfADeletedItem(t *testing.T) {
	t.Parallel()

	t.Run("Neither title is left", func(t *testing.T) {
		e := newEditEnv(t)
		id := e.fullItem(t, "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E").ID // Hippo titled it « zanzibar title »
		if got := e.mustEdit(t, id, ownTitle("Mon pangolin")); got.GivenTitle == nil || *got.GivenTitle != "zanzibar title" {
			t.Fatalf("given title %v, want the one of Hippo", got.GivenTitle)
		}
		if _, err := e.remove(t, e.owner, id); err != nil {
			t.Fatal(err)
		}
		row := store.TombstoneColumnsForTest(t, e.st, e.owner, id)
		if row["title"] != "" || row["given_title"] != nil || row["user_edited"] != "[]" {
			t.Errorf("title %#v, given_title %#v, user_edited %#v; want \"\", NULL, []", row["title"], row["given_title"], row["user_edited"])
		}
		for _, line := range dumpRows(t, rawDB(t, e.path)) {
			if strings.Contains(line, "zanzibar title") || strings.Contains(line, "pangolin") {
				t.Errorf("the database still holds %s", line)
			}
		}
	})
}

// The sentence of a link was written from the title of Hippo: it is judged by it, whatever the user calls the
// newer item.
func TestLinkJudgedByTheTitleOfHippo(t *testing.T) {
	t.Parallel()
	e := newResultsEnv(t)
	owner := e.users[0]
	older := e.about(t, owner, "Installer Orane", "Orane")
	newer := e.about(t, owner, "Orane à 12 €", "Orane")
	storetest.Relate(t, e.st, owner, older, newer, addsPrice)
	if _, err := e.st.EditItem(t.Context(), owner, newer, ownTitle("Mon pangolin")); err != nil {
		t.Fatal(err)
	}
	var judged []string
	e.finish(t, owner, newer, func(_, title string, _ json.RawMessage) bool {
		judged = append(judged, title)
		return strings.Contains(title, "12 €")
	})
	if len(judged) != 1 || judged[0] != "Orane à 12 €" {
		t.Errorf("the link was judged by %q, want the title of Hippo", judged)
	}
	e.wantLinks(t, owner, older, store.RelatedItem{ItemID: newer, Relation: store.CompletedBy, Adds: addsPrice})
}

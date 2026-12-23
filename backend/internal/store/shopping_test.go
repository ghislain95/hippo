package store_test

import (
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// What each change does is proved through the API, on the cases shared with the app
// (internal/httpapi, TestShoppingCases); these tests hold what the API does not show.

const shoppingRecipeID = "01KCP000000000000000000R01"

// shoppingID is a ULID made of a name of 3 characters, each of them one of a ULID.
func shoppingID(name string) string { return "01KCP000000000000000000" + name }

func addedLine(id, line, name string) store.ShoppingChange {
	return store.ShoppingChange{ID: shoppingID(id), AddLine: &store.ShoppingAddedLine{ID: shoppingID(line), Name: name}}
}

func putRecipe(id string, factor float64, lines ...string) store.ShoppingChange {
	put := store.ShoppingRecipeLines{ShoppingRecipe: store.ShoppingRecipe{ItemID: shoppingRecipeID, Title: "Palak"}}
	for _, line := range lines {
		put.Lines = append(put.Lines, store.ShoppingIngredient{ID: shoppingID(line), Name: "épinards " + line, Factor: factor})
	}
	return store.ShoppingChange{ID: shoppingID(id), PutRecipe: &put}
}

// changeList applies changes to the list of userID and returns the names of its lines.
func changeList(t *testing.T, st *store.Store, userID string, changes ...store.ShoppingChange) []string {
	t.Helper()
	lines, err := st.ChangeShoppingList(t.Context(), userID, changes)
	if err != nil {
		t.Fatalf("ChangeShoppingList: %v", err)
	}
	return lineNames(lines)
}

func lineNames(lines []store.ShoppingLine) []string {
	names := make([]string, 0, len(lines))
	for _, line := range lines {
		names = append(names, line.Name)
	}
	return names
}

func wantNames(t *testing.T, got []string, want ...string) {
	t.Helper()
	if !slices.Equal(got, want) {
		t.Errorf("lines %q, want %q", got, want)
	}
}

func TestChangeShoppingList(t *testing.T) {
	t.Parallel()
	t.Run("a change sent again within 30 days is skipped, later it is applied", func(t *testing.T) {
		clock := newClock()
		st, _, owner, _ := openWithOwnerAndOther(t, clock)
		coffee, remove := addedLine("C01", "A21", "café"), store.ShoppingChange{ID: shoppingID("C02"), Remove: []string{shoppingID("A21")}}
		wantNames(t, changeList(t, st, owner, coffee, remove))
		clock.Advance(store.ShoppingChangeRetention)
		wantNames(t, changeList(t, st, owner, coffee))
		wantNames(t, changeList(t, st, owner, coffee))
		// Just over the limit, the next change forgets both ids; the one it brings is kept.
		clock.Advance(time.Millisecond)
		tea := addedLine("C03", "A22", "thé")
		wantNames(t, changeList(t, st, owner, tea), "thé")
		wantNames(t, changeList(t, st, owner, coffee, tea), "thé", "café")
	})

	t.Run("the changes of another user are neither forgotten nor counted", func(t *testing.T) {
		clock := newClock()
		st, _, owner, other := openWithOwnerAndOther(t, clock)
		coffee, remove := addedLine("C01", "A21", "café"), store.ShoppingChange{ID: shoppingID("C02"), Remove: []string{shoppingID("A21")}}
		wantNames(t, changeList(t, st, other, coffee, remove))
		wantNames(t, changeList(t, st, owner, coffee), "café")
		clock.Advance(store.ShoppingChangeRetention + time.Hour)
		wantNames(t, changeList(t, st, owner, addedLine("C03", "A22", "thé")), "café", "thé")
		wantNames(t, changeList(t, st, other, coffee))
	})

	t.Run("a change the base refuses applies nothing, nor remembers the changes before it", func(t *testing.T) {
		clock := newClock()
		st, _, owner, _ := openWithOwnerAndOther(t, clock)
		for name, refused := range map[string]store.ShoppingChange{
			"a factor of 0":              putRecipe("C02", 0, "A01"),
			"a change that does nothing": {ID: shoppingID("C02")},
		} {
			_, err := st.ChangeShoppingList(t.Context(), owner, []store.ShoppingChange{addedLine("C01", "A21", "café"), refused})
			if err == nil {
				t.Fatalf("%s is accepted", name)
			}
			// The error goes to the logs (ADR-0027).
			if strings.Contains(err.Error(), "épinards") || strings.Contains(err.Error(), "Palak") {
				t.Errorf("%s: the error quotes the list: %v", name, err)
			}
			lines, err := st.ShoppingList(t.Context(), owner)
			if err != nil || len(lines) != 0 {
				t.Errorf("%s: list %v, %v; want it empty", name, lineNames(lines), err)
			}
		}
		wantNames(t, changeList(t, st, owner, addedLine("C01", "A21", "café")), "café")
	})

	t.Run("a change advances no sequence, and the purge of a deleted recipe leaves its lines", func(t *testing.T) {
		clock := newClock()
		st, path, owner, _ := openWithOwnerAndOther(t, clock)
		item, _ := capture(t, st, owner, link("https://example.com/palak"), keepNote)
		put := putRecipe("C01", 1.5, "A01")
		put.PutRecipe.ItemID = item.ID
		before := sequenceOf(t, rawDB(t, path))
		wantNames(t, changeList(t, st, owner, put), "épinards A01")
		if after := sequenceOf(t, rawDB(t, path)); after != before {
			t.Errorf("sequence %d, want %d: the list is not synced", after, before)
		}
		if _, err := st.DeleteItem(t.Context(), owner, item.ID); err != nil {
			t.Fatalf("DeleteItem: %v", err)
		}
		clock.Advance(store.TombstoneRetention + time.Hour)
		if counts, err := st.PurgeTombstones(t.Context(), clock.Now().Add(-store.TombstoneRetention)); err != nil || counts.Items != 1 {
			t.Fatalf("PurgeTombstones: %+v, %v; want the item purged", counts, err)
		}
		lines, err := st.ShoppingList(t.Context(), owner)
		if err != nil || len(lines) != 1 || lines[0].Recipe == nil || lines[0].Recipe.ItemID != item.ID || lines[0].Recipe.Title != "Palak" {
			t.Errorf("list %+v, %v; want the line of the purged recipe, with its title", lines, err)
		}
	})
}

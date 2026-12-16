package httpapi_test

import (
	"fmt"
	"io"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow the requirements « An arrangement moves and orders categories in
// one write » and « An arrangement is refused as a whole » of
// openspec/changes/category-order/specs/category-management/spec.md, then « An arrangement comes
// with the categories it changes, from the top down » of its offline-sync delta: one subtest per
// scenario, named after it.

// parentOf is the parent_id of a body: null for 0, a root.
func parentOf(parent int64) any {
	if parent == 0 {
		return nil
	}
	return parent
}

// move is a CategoryMove of the category id under parent, 0 for the root.
func move(id, parent int64) members { return members{"category_id": id, "parent_id": parentOf(parent)} }

// order is a CategoryOrder of the categories under parent, 0 for the roots.
func order(parent int64, ids ...int64) members {
	return members{"parent_id": parentOf(parent), "category_ids": ids}
}

// arrangement is a CategoryArrangement; a member without any element is absent.
func arrangement(moves, orders []members) members {
	body := members{}
	if len(moves) != 0 {
		body["moves"] = moves
	}
	if len(orders) != 0 {
		body["orders"] = orders
	}
	return body
}

func (f fixture) patchCategories(t *testing.T, token, body string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPatch, "/api/categories", token, "application/json", body)
}

// arrange sends an arrangement of the owner, which must answer an empty 204.
func (f fixture) arrange(t *testing.T, moves, orders []members) {
	t.Helper()
	resp := f.patchCategories(t, testToken, arrangement(moves, orders).json(t))
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusNoContent || len(raw) != 0 {
		t.Fatalf("PATCH /api/categories: status %d, body %q; want an empty 204", resp.StatusCode, raw)
	}
}

func (f fixture) refusedArrangement(t *testing.T, moves, orders []members, status int, problemType string) {
	t.Helper()
	f.refused(t, func() *http.Response {
		return f.patchCategories(t, testToken, arrangement(moves, orders).json(t))
	}, status, problemType)
}

// wantParents checks the parent of each category of the owner in the list, 0 for a root.
func (f fixture) wantParents(t *testing.T, want map[int64]int64) {
	t.Helper()
	listed := f.categories(t)
	for id, parent := range want {
		var value any
		if parent != 0 {
			value = float64(parent)
		}
		assertMembers(t, row(t, listed, idKey(id)), map[string]any{"parent_id": value})
	}
}

// ids are the ids of the owner's categories of these names.
func (f fixture) ids(t *testing.T, names ...string) []int64 {
	t.Helper()
	ids := make([]int64, 0, len(names))
	for _, name := range names {
		ids = append(ids, f.categoryID(t, name))
	}
	return ids
}

// positioned are the categories of the owner that have a position.
func (f fixture) positioned(t *testing.T) []string {
	t.Helper()
	var ids []string
	for _, c := range f.categories(t) {
		if c["position"] != nil {
			ids = append(ids, key(c))
		}
	}
	return ids
}

func TestArrangeCategories(t *testing.T) {
	t.Parallel()
	t.Run("Siblings take the order given", func(t *testing.T) {
		f := newUserFixture(t)
		roots := f.ids(t, "Cuisine", "Tech", "Plantes", "Maison & quotidien", "Voyages & sorties", "Jeux vidéo")
		f.arrange(t, nil, []members{order(0, roots...)})
		want := map[int64]int{}
		for i, id := range roots {
			want[id] = i + 1
		}
		f.wantPositions(t, want)
		if got := f.positioned(t); len(got) != len(roots) {
			t.Errorf("the categories %v have a position, want the roots only", got)
		}
	})

	t.Run("A category is moved between two others", func(t *testing.T) {
		f := newUserFixture(t)
		plantes, tech := f.categoryID(t, "Plantes"), f.categoryID(t, "Tech")
		item := f.filedIn(t, plantes, 1)[0]
		before := f.storedItem(t, f.userID, item)
		f.clock.Advance(time.Hour)
		f.arrange(t, []members{move(plantes, tech)}, []members{order(tech, f.ids(t, "Dev", "Plantes", "IA", "Infra & DevOps", "Actus")...)})
		assertMembers(t, f.listed(t, plantes), map[string]any{"parent_id": float64(tech), "position": float64(2), "item_count": float64(1)})
		f.wantIn(t, plantes, item)
		f.unchanged(t, f.userID, item, before)
	})

	t.Run("A category moved without an order has no position", func(t *testing.T) {
		f := newUserFixture(t)
		plantes, tech := f.categoryID(t, "Plantes"), f.categoryID(t, "Tech")
		f.arrange(t, nil, []members{order(0, f.ids(t, "Cuisine", "Tech", "Plantes")...)})
		f.wantPositions(t, map[int64]int{plantes: 3})
		_, token := f.fullSync(t)
		f.arrange(t, []members{move(plantes, tech)}, nil)
		assertMembers(t, f.listed(t, plantes), map[string]any{"parent_id": float64(tech), "position": nil})
		f.nextCategories(t, token, plantes)
	})

	t.Run("Names swapped between two parents are accepted", func(t *testing.T) {
		f := newFixture(t)
		dev, maison := f.categoryID(t, "Dev"), f.categoryID(t, "Maison & quotidien")
		upper, lower := f.under(t, dev, "Outils"), f.under(t, maison, "outils")
		inUpper, inLower := f.filedIn(t, upper, 1), f.filedIn(t, lower, 1)
		f.arrange(t, []members{move(upper, maison), move(lower, dev)}, nil)
		check := func() {
			t.Helper()
			assertMembers(t, f.listed(t, upper), map[string]any{"name": "Outils", "parent_id": float64(maison), "item_count": float64(1)})
			assertMembers(t, f.listed(t, lower), map[string]any{"name": "outils", "parent_id": float64(dev), "item_count": float64(1)})
			f.wantIn(t, upper, inUpper...)
			f.wantIn(t, lower, inLower...)
		}
		check()
		rows := storetest.CategoryRows(t, f.dbPath)
		storetest.OpenAt(t, f.dbPath, f.clock.Now)
		if after := storetest.CategoryRows(t, f.dbPath); !slices.Equal(after, rows) {
			t.Errorf("a restart changed the categories:\nbefore %v\nafter  %v", rows, after)
		}
		check()
		// Both names are taken again, each under its new parent.
		f.refusedCreation(t, members{"name": "outils", "parent_id": dev}, http.StatusConflict, problemNameTaken)
		f.refusedCreation(t, members{"name": "outils", "parent_id": maison}, http.StatusConflict, problemNameTaken)
	})

	t.Run("A category and its parent swap their places", func(t *testing.T) {
		f := newUserFixture(t)
		tech, dev, java := f.categoryID(t, "Tech"), f.categoryID(t, "Dev"), f.categoryID(t, "Java & Spring")
		f.arrange(t, []members{move(dev, 0), move(tech, dev)}, nil)
		f.wantParents(t, map[int64]int64{dev: 0, java: dev, tech: dev})
	})

	t.Run("A category the arrangement does not know comes last and stays where it is", func(t *testing.T) {
		f := newUserFixture(t)
		tech := f.categoryID(t, "Tech")
		listed := f.ids(t, "IA", "Dev", "Actus", "Infra & DevOps")
		f.propose(t, "Kubernetes", &tech)
		kubernetes := f.categoryID(t, "Kubernetes")
		f.arrange(t, nil, []members{order(tech, listed...)})
		assertMembers(t, f.listed(t, kubernetes), map[string]any{"parent_id": float64(tech), "position": nil, "status": "proposed"})
		f.wantPositions(t, map[int64]int{listed[0]: 1, listed[1]: 2, listed[2]: 3, listed[3]: 4})
	})

	t.Run("A sibling moved elsewhere meanwhile stays there", func(t *testing.T) {
		f := newFixture(t)
		infra := f.categoryID(t, "Infra & DevOps")
		listed := f.ids(t, "CI/CD", "Cloud", "Auto-hébergement", "Conteneurs & orchestration")
		f.edited(t, listed[1], members{"parent_id": nil})
		f.untouched(t, func() { f.arrange(t, nil, []members{order(infra, listed...)}) }, listed[1])
		f.wantParents(t, map[int64]int64{listed[1]: 0, listed[0]: infra, listed[2]: infra, listed[3]: infra})
		f.wantPositions(t, map[int64]int{listed[0]: 1, listed[1]: 0, listed[2]: 2, listed[3]: 3})
	})

	t.Run("The last arrangement wins", func(t *testing.T) {
		f := newUserFixture(t)
		plantes, others := f.categoryID(t, "Plantes"), f.ids(t, "Tech", "Jeux vidéo", "Cuisine", "Voyages & sorties", "Maison & quotidien")
		f.arrange(t, nil, []members{order(0, append([]int64{plantes}, others...)...)})
		f.wantPositions(t, map[int64]int{plantes: 1, others[0]: 2})
		f.arrange(t, nil, []members{order(0, others...)})
		want := map[int64]int{plantes: 0}
		for i, id := range others {
			want[id] = i + 1
		}
		f.wantPositions(t, want)
	})

	t.Run("An arrangement does not accept a proposal", func(t *testing.T) {
		f := newFixture(t)
		infra := f.categoryID(t, "Infra & DevOps")
		kubernetes := f.proposedCategory(t, "Kubernetes", &infra)
		f.arrange(t, []members{move(kubernetes, 0)}, []members{order(0, f.categoryID(t, "Dev"), kubernetes)})
		assertMembers(t, f.listed(t, kubernetes), map[string]any{
			"parent_id": nil, "position": float64(2), "proposal_reason": "Raison fictive", "status": "proposed",
		})
	})

	t.Run("An arrangement sent again writes nothing", func(t *testing.T) {
		f := newFixture(t)
		plantes, dev := f.categoryID(t, "Plantes"), f.categoryID(t, "Dev")
		moves := []members{move(plantes, dev)}
		orders := []members{order(dev, f.categoryID(t, "Java & Spring"), plantes), order(0, f.categoryID(t, "IA"), dev)}
		f.arrange(t, moves, orders)
		var all []int64
		for _, c := range f.categories(t) {
			all = append(all, idOf(t, c))
		}
		f.untouched(t, func() { f.writesNothing(t, func() { f.arrange(t, moves, orders) }) }, all...)
		f.wantPositions(t, map[int64]int{plantes: 2, dev: 2})
	})

	t.Run("empty lists and a move to the current parent write nothing", func(t *testing.T) {
		f := newFixture(t)
		java := f.categoryID(t, "Java & Spring")
		f.arrange(t, nil, []members{order(f.categoryID(t, "Dev"), java)})
		f.writesNothing(t, func() {
			f.arrange(t, []members{move(java, f.categoryID(t, "Dev"))}, nil)
			if resp := f.patchCategories(t, testToken, `{"moves": [], "orders": []}`); resp.StatusCode != http.StatusNoContent {
				t.Errorf("empty lists answer %d, want 204", resp.StatusCode)
			}
		})
		f.wantPositions(t, map[int64]int{java: 1})
	})

	t.Run("a category of a stored loop moved to the root repairs it", func(t *testing.T) {
		f := newFixture(t)
		one, two := f.loopedCategories(t)
		underDeadline("an order inside the loop", func() {
			f.arrange(t, nil, []members{order(one, two)})
			f.wantPositions(t, map[int64]int{two: 1})
		})
		underDeadline("a move inside the loop", func() {
			f.refusedArrangement(t, []members{move(one, f.under(t, two, "Dans la boucle"))}, nil, http.StatusBadRequest, problemCategoryLoop)
		})
		underDeadline("the repair", func() {
			f.arrange(t, []members{move(one, 0)}, nil)
		})
		f.wantParents(t, map[int64]int64{one: 0, two: one})
	})
}

func TestRefusedArrangement(t *testing.T) {
	t.Parallel()
	t.Run("An arrangement outside the contract is refused", func(t *testing.T) {
		f := newFixture(t)
		cuisine, plantes := f.categoryID(t, "Cuisine"), f.categoryID(t, "Plantes")
		for what, body := range map[string]string{
			"no member":                   `{}`,
			"null":                        `null`,
			"an undeclared member":        fmt.Sprintf(`{"autre": 1, "orders": [{"parent_id": null, "category_ids": [%d]}]}`, cuisine),
			"an undeclared nested member": fmt.Sprintf(`{"moves": [{"category_id": %d, "parent_id": null, "autre": 1}]}`, cuisine),
			"a nested member in another case": fmt.Sprintf(
				`{"moves": [{"category_id": %d, "Parent_id": null, "parent_id": null}]}`, cuisine),
			"a nested member given twice": fmt.Sprintf(
				`{"moves": [{"category_id": %d, "parent_id": null, "parent_id": %d}]}`, cuisine, plantes),
			"a move without parent_id":    fmt.Sprintf(`{"moves": [{"category_id": %d}]}`, cuisine),
			"an order without parent_id":  fmt.Sprintf(`{"orders": [{"category_ids": [%d]}]}`, cuisine),
			"a null category_id":          `{"moves": [{"category_id": null, "parent_id": null}]}`,
			"a null move":                 `{"moves": [null]}`,
			"null moves":                  fmt.Sprintf(`{"moves": null, "orders": [{"parent_id": null, "category_ids": [%d]}]}`, cuisine),
			"null ids":                    `{"orders": [{"parent_id": null, "category_ids": null}]}`,
			"a null id in an order":       fmt.Sprintf(`{"orders": [{"parent_id": null, "category_ids": [%d, null]}]}`, cuisine),
			"a category_id of 0":          `{"moves": [{"category_id": 0, "parent_id": null}]}`,
			"a parent_id of 0":            fmt.Sprintf(`{"moves": [{"category_id": %d, "parent_id": 0}]}`, cuisine),
			"the parent 0 of an order":    fmt.Sprintf(`{"orders": [{"parent_id": 0, "category_ids": [%d]}]}`, cuisine),
			"an id of 0 in an order":      `{"orders": [{"parent_id": null, "category_ids": [0]}]}`,
			"an order without category":   `{"orders": [{"parent_id": null, "category_ids": []}]}`,
			"a category moved twice":      arrangement([]members{move(cuisine, plantes), move(cuisine, 0)}, nil).json(t),
			"siblings ordered twice":      arrangement(nil, []members{order(0, cuisine), order(0, plantes)}).json(t),
			"a category twice in order":   arrangement(nil, []members{order(0, cuisine, plantes, cuisine)}).json(t),
			"data after the value":        arrangement(nil, []members{order(0, cuisine)}).json(t) + `{}`,
			"a wrong type":                `{"moves": {"category_id": 1, "parent_id": null}}`,
			"a malformed and unknown one": `{"moves": [{"category_id": 999999, "parent_id": null}, {"category_id": 0, "parent_id": null}]}`,
		} {
			t.Run(what, func(t *testing.T) {
				f.refused(t, func() *http.Response { return f.patchCategories(t, testToken, body) }, http.StatusBadRequest, blankType)
			})
		}
	})

	t.Run("A category gone meanwhile refuses the arrangement", func(t *testing.T) {
		f := newFixture(t)
		cuisine, dev := f.categoryID(t, "Cuisine"), f.categoryID(t, "Dev")
		for what, gone := range f.unknownParents(t) {
			t.Run(what, func(t *testing.T) {
				// Each names the category gone beside a move that would be accepted alone.
				valid := move(cuisine, dev)
				for _, a := range []members{
					arrangement([]members{valid, move(gone, 0)}, nil),
					arrangement([]members{valid, move(f.categoryID(t, "Plantes"), gone)}, nil),
					arrangement([]members{valid}, []members{order(gone, dev)}),
					arrangement([]members{valid}, []members{order(0, dev, gone)}),
				} {
					f.refused(t, func() *http.Response { return f.patchCategories(t, testToken, a.json(t)) },
						http.StatusBadRequest, problemUnknownCategory)
				}
			})
		}
	})

	t.Run("A loop made of several moves is refused", func(t *testing.T) {
		f := newFixture(t)
		cuisine, plantes := f.categoryID(t, "Cuisine"), f.categoryID(t, "Plantes")
		f.refusedArrangement(t, []members{move(cuisine, plantes), move(plantes, cuisine)}, nil, http.StatusBadRequest, problemCategoryLoop)
		f.refusedArrangement(t, []members{move(cuisine, cuisine)}, nil, http.StatusBadRequest, problemCategoryLoop)
		f.wantParents(t, map[int64]int64{cuisine: 0, plantes: 0})
	})

	t.Run("A name taken at the end is refused", func(t *testing.T) {
		f := newFixture(t)
		dev, maison := f.categoryID(t, "Dev"), f.categoryID(t, "Maison & quotidien")
		upper, lower := f.under(t, dev, "Outils"), f.under(t, maison, "outils")
		f.refusedArrangement(t, []members{move(upper, maison)}, []members{order(0, maison, dev)}, http.StatusConflict, problemNameTaken)
		f.refusedArrangement(t, []members{move(upper, 0), move(lower, 0)}, nil, http.StatusConflict, problemNameTaken)
		f.wantParents(t, map[int64]int64{upper: dev, lower: maison})
		f.wantPositions(t, map[int64]int{maison: 0, dev: 0})
	})

	t.Run("the refusals come in the order of the contract", func(t *testing.T) {
		f := newFixture(t)
		cuisine, plantes, dev := f.categoryID(t, "Cuisine"), f.categoryID(t, "Plantes"), f.categoryID(t, "Dev")
		f.under(t, dev, "Jeux vidéo")
		loop, taken := []members{move(cuisine, plantes), move(plantes, cuisine)}, move(f.categoryID(t, "Jeux vidéo"), dev)
		f.refusedArrangement(t, append(slices.Clone(loop), taken), nil, http.StatusBadRequest, problemCategoryLoop)
		f.refusedArrangement(t, append(slices.Clone(loop), taken), []members{order(unknownCategoryID, dev)}, http.StatusBadRequest, problemUnknownCategory)
	})

	t.Run("An arrangement that fails writes nothing", func(t *testing.T) {
		f := newFixture(t)
		ids := f.ids(t, "Cuisine", "Plantes")
		storetest.RefuseCategoryWrites(t, f.dbPath, f.userID, ids[1])
		rows := storetest.CategoryRows(t, f.dbPath)
		f.refused(t, func() *http.Response {
			return f.patchCategories(t, testToken, arrangement(nil, []members{order(0, ids...)}).json(t))
		}, http.StatusInternalServerError, blankType)
		if after := storetest.CategoryRows(t, f.dbPath); strings.Join(after, "\n") != strings.Join(rows, "\n") {
			t.Error("a failed arrangement wrote a category")
		}
	})
}

func TestSyncArrangement(t *testing.T) {
	t.Parallel()
	t.Run("An arrangement brings only what it changes", func(t *testing.T) {
		f := newFixture(t)
		for _, c := range f.categories(t) { // three roots only, the last two never holding anything
			if c["parent_id"] != nil {
				f.deletedCategory(t, idOf(t, c))
			}
		}
		roots := f.ids(t, "Dev", "Plantes", "Jeux vidéo")
		f.arrange(t, nil, []members{order(0, roots...)})
		before := f.categories(t)
		_, token := f.fullSync(t)
		f.clock.Advance(time.Hour)
		f.arrange(t, nil, []members{order(0, roots[0], roots[2], roots[1])})
		p := f.syncOK(t, testToken, params("sync_token", token))
		wantSameIDs(t, "entries", p.entries(), "categories:"+idKey(roots[1]), "categories:"+idKey(roots[2]))
		for id, position := range map[int64]float64{roots[2]: 2, roots[1]: 3} {
			got := row(t, p.Categories, idKey(id))
			assertMembers(t, got, map[string]any{"position": position})
			if !laterThan(t, got["updated_at"], row(t, before, idKey(id))["updated_at"]) {
				t.Errorf("updated_at of %d = %v, want later than before", id, got["updated_at"])
			}
		}
	})

	t.Run("A category moved by an arrangement brings the levels below whose display changes", func(t *testing.T) {
		f := newFixture(t)
		ids := f.branch(t, "Un", "Deux")
		red := f.category(t, f.userID, "Rouge", &ids[0])
		storetest.SetCategoryColor(t, f.dbPath, f.userID, red, ptrTo("#AA0000"))
		target := f.category(t, f.userID, "Cible", nil)
		storetest.SetCategoryColor(t, f.dbPath, f.userID, target, ptrTo("#3A7D44"))
		_, token := f.fullSync(t)
		f.arrange(t, []members{move(ids[0], target)}, nil)
		p := f.nextCategories(t, token, ids...)
		for _, id := range ids {
			assertMembers(t, row(t, p.Categories, idKey(id)), map[string]any{"color": nil, "display_color": "#3A7D44"})
		}
	})

	t.Run("An arrangement cut between two pages holds no loop", func(t *testing.T) {
		f := newUserFixture(t)
		tech, dev, java := f.categoryID(t, "Tech"), f.categoryID(t, "Dev"), f.categoryID(t, "Java & Spring")
		copied := map[string]string{} // the parent of each category in a copy, "" for a root
		take := func(p syncPage) {
			for _, c := range p.Categories {
				copied[key(c)] = ""
				if parent, ok := c["parent_id"].(float64); ok {
					copied[key(c)] = idKey(int64(parent))
				}
			}
		}
		pages, token := f.fullSync(t)
		take(all(pages))
		f.arrange(t, []members{move(tech, java), move(java, 0)}, []members{order(dev, f.ids(t, "Front & mobile", "Bases de données")...)})
		var got []string
		for _, p := range f.syncPages(t, testToken, params("sync_token", token, "limit", "1")) {
			take(p)
			got = append(got, keys(p.Categories)...)
			for id := range copied {
				steps := 0
				for at := id; at != ""; at = copied[at] {
					if steps++; steps > len(copied) {
						t.Fatalf("a copy cut after %v holds a loop on %s", got, id)
					}
				}
			}
		}
		if first, second := slices.Index(got, idKey(java)), slices.Index(got, idKey(tech)); first < 0 || second < first {
			t.Errorf("the sync answers %v, want Java & Spring (%d) before Tech (%d)", got, java, tech)
		}
		f.wantParents(t, map[int64]int64{java: 0, tech: java, dev: tech})
	})
}

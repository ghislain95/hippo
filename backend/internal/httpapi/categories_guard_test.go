package httpapi_test

import (
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow the requirements « Only the owner manages a category » and
// « Managing categories sends nothing to the AI and logs no content » of
// openspec/changes/category-order/specs/category-management/spec.md, across the six operations.

// categoryRequest is one of the six category operations.
type categoryRequest struct{ what, method, path, body string }

// categoryRequests are the six operations, the last three on the category id, merged into target.
func categoryRequests(id, target int64) []categoryRequest {
	return []categoryRequest{
		{"list", http.MethodGet, "/api/categories", ""},
		{"create", http.MethodPost, "/api/categories", `{"name": "Intruse"}`},
		{"arrange", http.MethodPatch, "/api/categories", fmt.Sprintf(`{"moves": [{"category_id": %d, "parent_id": %d}]}`, id, target)},
		{"edit", http.MethodPatch, categoryPath(id), `{"name": "Intruse", "color": "#AA0000"}`},
		{"merge", http.MethodPost, categoryPath(id) + "/merge", fmt.Sprintf(`{"target_id": %d}`, target)},
		{"delete", http.MethodDelete, categoryPath(id), ""},
	}
}

func (f fixture) sendCategory(t *testing.T, token string, r categoryRequest) *http.Response {
	t.Helper()
	contentType := ""
	if r.body != "" {
		contentType = "application/json"
	}
	return f.do(t, r.method, r.path, token, contentType, r.body)
}

func TestCategoryGuards(t *testing.T) {
	t.Parallel()
	// Requirement « Only the owner manages a category ».
	t.Run("The category operations need the token", func(t *testing.T) {
		f := newFixture(t)
		rows := storetest.CategoryRows(t, f.dbPath)
		for _, token := range []string{"", "wrong-token-0123456789abcdef0123"} {
			requests := categoryRequests(f.categoryID(t, "Cuisine"), f.categoryID(t, "Plantes"))
			if len(requests) != 6 {
				t.Fatalf("%d operations, want six", len(requests))
			}
			for _, r := range requests {
				assertProblem(t, f.sendCategory(t, token, r), http.StatusUnauthorized)
			}
		}
		if after := storetest.CategoryRows(t, f.dbPath); strings.Join(after, "\n") != strings.Join(rows, "\n") {
			t.Error("a request without the token wrote a category")
		}
	})

	t.Run("Another user's category is not found", func(t *testing.T) {
		f := newFixture(t)
		theirs, target := f.categoryOf(t, f.otherID, "Cuisine"), f.categoryID(t, "Plantes")
		theirItem := f.syncLink(t, otherToken, false)
		storetest.SetItemCategory(t, f.dbPath, f.otherID, theirItem, ptrTo(f.categoryOf(t, f.otherID, "Dev")))
		rows, item := storetest.CategoryRows(t, f.dbPath), f.storedItem(t, f.otherID, theirItem)
		for _, r := range categoryRequests(theirs, target)[3:] {
			assertProblemType(t, f.sendCategory(t, testToken, r), http.StatusNotFound, blankType)
		}
		for what, a := range map[string]members{
			"a category to move":   arrangement([]members{move(theirs, target)}, nil),
			"a parent":             arrangement([]members{move(target, theirs)}, nil),
			"a sibling":            arrangement(nil, []members{order(0, target, theirs)}),
			"a parent of siblings": arrangement(nil, []members{order(theirs, target)}),
		} {
			resp := f.patchCategories(t, testToken, a.json(t))
			if resp.StatusCode != http.StatusBadRequest {
				t.Errorf("%s of the other user: status %d, want 400", what, resp.StatusCode)
			}
			assertProblemType(t, resp, http.StatusBadRequest, problemUnknownCategory)
		}
		if after := storetest.CategoryRows(t, f.dbPath); strings.Join(after, "\n") != strings.Join(rows, "\n") {
			t.Errorf("the categories changed:\nbefore %v\nafter  %v", rows, after)
		}
		f.unchanged(t, f.otherID, theirItem, item)
	})

	// Requirement « Managing categories sends nothing to the AI and logs no content ».
	t.Run("Managing categories sends nothing to the AI", func(t *testing.T) {
		f := newAnalysisFixture(t)
		cuisine, plantes := f.categoryID(t, "Cuisine"), f.categoryID(t, "Plantes")
		analysed, reanalysed := f.extracted(t, "a"), f.extracted(t, "b")
		f.answered(t, analysed, store.CategoryChoice{ID: cuisine})
		f.answered(t, reanalysed, store.CategoryChoice{ID: cuisine})
		f.retry(t, testToken, reanalysed)
		private, waiting := f.syncLink(t, testToken, true), f.extracted(t, "c")
		f.file(t, cuisine, private, waiting)
		// A branch of four levels, reunited on two of them with the one it is merged into; a private
		// item at the bottom of each.
		branch := func(root string) []int64 {
			levels := []int64{f.under(t, 0, root)}
			for _, name := range []string{"Outils", "Tests", root + " au fond"} {
				levels = append(levels, f.under(t, levels[len(levels)-1], name))
			}
			return levels
		}
		source, target := branch("Branche"), branch("Autre")
		deep, deepWaiting := f.syncLink(t, testToken, true), f.extracted(t, "d")
		f.file(t, source[3], deep)
		f.file(t, source[2], deepWaiting)
		ids := []string{analysed, reanalysed, private, waiting, deep, deepWaiting}
		statuses := map[string]string{}
		for _, id := range ids {
			statuses[id] = f.storedItem(t, f.userID, id).Status
		}
		photo := f.under(t, 0, "Photo")
		f.edited(t, cuisine, members{"name": "Recettes", "description": "Des recettes.", "color": "#AA0000"})
		f.merged(t, cuisine, plantes)
		f.edited(t, source[0], members{"parent_id": f.categoryID(t, "Java & Spring"), "color": "#3A7D44", "icon": "hammer"})
		f.created(t, members{"name": "Voiture", "icon": "car"})
		f.merged(t, source[0], target[0])
		f.arrange(t, []members{move(target[0], plantes), move(photo, 0)}, []members{order(0, f.categoryID(t, "Dev"), photo, plantes)})
		f.deletedCategory(t, photo)
		f.categories(t)
		if n := f.ai.Calls(); n != 0 {
			t.Errorf("the AI service received %d calls, want none", n)
		}
		for _, id := range ids {
			if got := f.storedItem(t, f.userID, id).Status; got != statuses[id] {
				t.Errorf("item %s is %s, was %s", id, got, statuses[id])
			}
		}
		f.wantIn(t, plantes, ids[:4]...)
		f.wantIn(t, source[3], deep)
		f.wantIn(t, target[2], deepWaiting)
		assertMembers(t, f.listed(t, source[3]), map[string]any{"parent_id": float64(target[2])})
	})

	t.Run("Managing categories logs no content", func(t *testing.T) {
		f := newFixture(t)
		f.logLevel.Set(slog.LevelDebug)
		const marker = "zanzibar"
		marked := func(s string) string { return marker + " " + s }
		var bodies strings.Builder
		refused := func(resp *http.Response, status int) {
			t.Helper()
			raw, err := io.ReadAll(resp.Body)
			if err != nil {
				t.Fatal(err)
			}
			if resp.StatusCode != status {
				t.Errorf("status = %d, want %d; %s", resp.StatusCode, status, raw)
			}
			bodies.Write(raw)
		}
		// The category, its item, and one that holds nothing to delete.
		id := idOf(t, f.created(t, members{"name": marker, "description": marker}))
		empty := idOf(t, f.created(t, members{"name": marked("vide"), "color": "#ABCDEF"}))
		target := idOf(t, f.created(t, members{"name": marked("cible")}))
		sub := idOf(t, f.created(t, members{"name": marked("sous"), "parent_id": target, "icon": "theatre_masks"}))
		item := f.syncLink(t, testToken, false)
		storetest.SetTitle(t, f.dbPath, f.userID, item, marked("titre"))
		f.file(t, id, item)
		f.edited(t, id, members{"name": marked("renommée"), "description": marked("décrite"), "color": "#ABCDEF", "icon": "washing_machine"})

		f.arrange(t, []members{move(id, 0)}, []members{order(0, id, target)})
		f.arrange(t, []members{move(id, 0)}, []members{order(0, id, target)})

		// Refused requests of each kind.
		refused(f.patchCategories(t, testToken, `{"moves": [{"category_id": "`+marker+`", "parent_id": null}]}`), http.StatusBadRequest)
		refused(f.patchCategories(t, testToken, `{"`+marker+`": []}`), http.StatusBadRequest)
		refused(f.patchCategories(t, testToken, arrangement([]members{move(unknownCategoryID, 0)}, nil).json(t)), http.StatusBadRequest)
		refused(f.patchCategories(t, testToken, arrangement([]members{move(target, sub)}, nil).json(t)), http.StatusBadRequest)
		namesake := f.under(t, target, marked("renommée"))
		refused(f.patchCategories(t, testToken, arrangement([]members{move(namesake, 0)}, nil).json(t)), http.StatusConflict)
		refused(f.postCategory(t, testToken, members{"name": marker, "autre": 1}.json(t)), http.StatusBadRequest)
		refused(f.postCategory(t, testToken, members{"name": marker + "\n" + marker}.json(t)), http.StatusBadRequest)
		refused(f.postCategory(t, testToken, members{"name": marked("x"), "color": marker}.json(t)), http.StatusBadRequest)
		refused(f.postCategory(t, testToken, members{"name": marked("x"), "icon": marker}.json(t)), http.StatusBadRequest)
		refused(f.patchCategory(t, testToken, id, members{"icon": marker}.json(t)), http.StatusBadRequest)
		refused(f.postCategory(t, testToken, members{"name": marked("x"), "parent_id": unknownCategoryID}.json(t)), http.StatusBadRequest)
		refused(f.patchCategory(t, testToken, target, members{"name": marked("x"), "parent_id": sub}.json(t)), http.StatusBadRequest)
		refused(f.postCategory(t, testToken, members{"name": marked("cible")}.json(t)), http.StatusConflict)
		refused(f.patchCategory(t, testToken, id, members{"name": marked("cible")}.json(t)), http.StatusConflict)
		refused(f.patchCategory(t, testToken, unknownCategoryID, members{"name": marked("x")}.json(t)), http.StatusNotFound)
		refused(f.patchCategory(t, testToken, id, members{"status": marker}.json(t)), http.StatusBadRequest)
		refused(f.deleteCategory(t, testToken, id), http.StatusConflict)
		refused(f.deleteCategory(t, testToken, unknownCategoryID), http.StatusNotFound)
		refused(f.postMerge(t, testToken, id, members{"target_id": marker}.json(t)), http.StatusBadRequest)
		refused(f.postMerge(t, testToken, id, members{"target_id": id}.json(t)), http.StatusBadRequest)
		refused(f.postMerge(t, testToken, id, members{"target_id": unknownCategoryID}.json(t)), http.StatusBadRequest)

		// Failures of the database: a write refused by the unique index, and by a trigger.
		f.deletedCategory(t, empty)
		f.deletedCategory(t, empty)
		other := idOf(t, f.created(t, members{"name": marked("autre")}))
		f.under(t, other, marker)
		storetest.RivalCategory(t, f.dbPath, f.userID, marker)
		refused(f.postMerge(t, testToken, other, members{"target_id": target}.json(t)), http.StatusInternalServerError)
		storetest.RefuseCategoryWrites(t, f.dbPath, f.userID, f.categoryID(t, "Lille"))
		refused(f.patchCategories(t, testToken, arrangement([]members{move(f.categoryID(t, "Lille"), target)}, nil).json(t)), http.StatusInternalServerError)
		f.merged(t, id, target)
		f.merged(t, id, target)
		storetest.RefuseItemWrites(t, f.dbPath, f.userID, item, "")
		refused(f.postMerge(t, testToken, sub, members{"target_id": other}.json(t)), http.StatusOK)
		refused(f.postMerge(t, testToken, target, members{"target_id": other}.json(t)), http.StatusInternalServerError)

		logs := f.logs.String()
		// The answers that succeed carry the category by contract; only problems are checked.
		for what, text := range map[string]string{"log": logs, "problem body": problemsOf(t, bodies.String())} {
			for _, value := range []string{marker, "ABCDEF", "titre", "theatre_masks", "washing_machine"} {
				if strings.Contains(text, value) {
					t.Errorf("a %s holds %q:\n%s", what, value, text)
				}
			}
		}
		for _, want := range []string{
			`"msg":"create category"`, `"msg":"edit category"`, `"msg":"delete category"`, `"msg":"delete category: already deleted"`,
			fmt.Sprintf(`"msg":"merge category","category_id":%d,"target_id":%d,"moved_items":1,"moved_subcategories":0,"merged_subcategories":0`, id, target),
			`"level":"INFO","msg":"arrange categories","moved":0,"ordered":2,"written":2`,
			`"level":"DEBUG","msg":"arrange categories: nothing written","moved":0,"ordered":2`,
			`"msg":"merge category: already merged"`, `"msg":"handler failed"`, `"level":"DEBUG"`,
		} {
			if !strings.Contains(logs, want) {
				t.Errorf("no log line %s: the test would prove less\n%s", want, logs)
			}
		}
		for msg, n := range map[string]int{`"msg":"delete category",`: 1, `"msg":"merge category",`: 2, `"msg":"arrange categories",`: 1} {
			if got := strings.Count(logs, msg); got != n {
				t.Errorf("%d lines %s, want %d: a request sent again logs none", got, msg, n)
			}
		}
	})
}

// problemsOf keeps the problem documents of bodies, concatenated JSON objects, one per answer.
func problemsOf(t *testing.T, bodies string) string {
	t.Helper()
	var b strings.Builder
	n := 0
	for _, object := range strings.SplitAfter(bodies, "}\n") {
		if strings.Contains(object, `"title"`) && strings.Contains(object, `"status"`) {
			b.WriteString(object)
			n++
		}
	}
	if n < 15 {
		t.Fatalf("%d problems read, want every refusal's: the test would prove nothing", n)
	}
	return b.String()
}

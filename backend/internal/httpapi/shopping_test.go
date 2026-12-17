package httpapi_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"maps"
	"net/http"
	"os"
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/santhosh-tekuri/jsonschema/v6"
)

// The tests of this file follow openspec/changes/shopping-list/specs/shopping-list/spec.md: one
// subtest per scenario, named after it, grouped by requirement.

const (
	shoppingPath    = "/api/shopping-list"
	shoppingChanges = shoppingPath + "/changes"
	// shoppingCases are the cases the app plays too, on its own applyChange (design D3).
	shoppingCases = "../store/testdata/shopping-changes.json"
)

// shoppingID is a ULID made of a name of 3 characters, each of them one of a ULID.
func shoppingID(name string) string { return "01KCP000000000000000000" + name }

// shoppingLine is a line of the list as the client reads it.
type shoppingLine struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	Quantity    *string  `json:"quantity"`
	Ticked      bool     `json:"ticked"`
	ItemID      *string  `json:"item_id"`
	RecipeTitle *string  `json:"recipe_title"`
	Portions    *int     `json:"portions"`
	Factor      *float64 `json:"factor"`
}

// text is the line in a few words: its name, then its quantity, its recipe and its tick.
func (l shoppingLine) text() string {
	out := l.Name
	if l.Quantity != nil {
		out += ", " + *l.Quantity
	}
	if l.RecipeTitle != nil && l.Factor != nil {
		out += fmt.Sprintf(", %s × %v", *l.RecipeTitle, *l.Factor)
	}
	if l.Portions != nil {
		out += fmt.Sprintf(" for %d", *l.Portions)
	}
	if l.Ticked {
		out += ", ticked"
	}
	return out
}

// wantLines checks the lines of a list, as text tells them.
func wantLines(t *testing.T, lines []shoppingLine, want ...string) {
	t.Helper()
	got := make([]string, 0, len(lines))
	for _, line := range lines {
		got = append(got, line.text())
	}
	if !slices.Equal(got, want) {
		t.Errorf("list\n%q, want\n%q", got, want)
	}
}

// The changes of the list: change gives its id to what it holds.
func change(id, member string, value members) members {
	return members{"id": shoppingID(id), member: value}
}

// putRecipe puts lines, each multiplied by factor.
func putRecipe(id, recipe, title string, portions any, factor float64, lines ...members) members {
	return change(id, "put_recipe", members{
		"item_id": shoppingID(recipe), "title": title, "portions": portions, "lines": multiplied(factor, lines...),
	})
}

// multiplied is a copy of lines, with factor in each.
func multiplied(factor float64, lines ...members) []members {
	out := make([]members, 0, len(lines))
	for _, line := range lines {
		line = maps.Clone(line)
		line["factor"] = factor
		out = append(out, line)
	}
	return out
}

func ingredient(id, name string, quantity any) members {
	return members{"id": shoppingID(id), "name": name, "quantity": quantity}
}

func addLine(id, line, name string) members {
	return change(id, "add_line", members{"id": shoppingID(line), "name": name})
}

func shoppingIDs(names []string) []string {
	ids := make([]string, 0, len(names))
	for _, name := range names {
		ids = append(ids, shoppingID(name))
	}
	return ids
}

func tickLines(id string, ticked bool, lines ...string) members {
	return change(id, "tick", members{"ids": shoppingIDs(lines), "ticked": ticked})
}

func removeLines(id string, lines ...string) members {
	return change(id, "remove", members{"ids": shoppingIDs(lines)})
}

func (f fixture) postChanges(t *testing.T, token, body string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPost, shoppingChanges, token, "application/json", body)
}

// changed sends changes as the owner of token, which the contract and the server accept, and returns
// the list answered, once checked against the one GET answers.
func (f fixture) changed(t *testing.T, token string, changes ...members) []shoppingLine {
	t.Helper()
	body := members{"changes": changes}.json(t)
	if err := contractAccepts(t, body); err != nil {
		t.Fatalf("the body breaks the contract: %v", err)
	}
	list, raw := wantBody[struct {
		Lines []shoppingLine `json:"lines"`
	}](t, f.postChanges(t, token, body), "ShoppingList")
	if _, read := f.shoppingList(t, token); !bytes.Equal(raw, read) {
		t.Errorf("the change answers\n%s, but the list is\n%s", raw, read)
	}
	return list.Lines
}

// shoppingList reads the list of the owner of token.
func (f fixture) shoppingList(t *testing.T, token string) (lines []shoppingLine, raw []byte) {
	t.Helper()
	list, raw := wantBody[struct {
		Lines []shoppingLine `json:"lines"`
	}](t, f.get(t, shoppingPath, token), "ShoppingList")
	return list.Lines, raw
}

// contractAccepts checks body against the ShoppingChanges schema of the contract.
func contractAccepts(t *testing.T, body string) error {
	t.Helper()
	instance, err := jsonschema.UnmarshalJSON(strings.NewReader(body))
	if err != nil {
		t.Fatalf("parse body: %v", err)
	}
	return componentSchema(t, "ShoppingChanges").Validate(instance)
}

func TestShoppingList(t *testing.T) {
	t.Parallel()
	t.Run("The user has one shopping list", func(t *testing.T) {
		t.Run("A list is answered whole and in order", func(t *testing.T) {
			f := newFixture(t)
			f.changed(t, testToken, putRecipe("C01", "R01", "Aloo gobi", 6, 1.5,
				ingredient("A01", "pommes de terre", "500 g"), ingredient("A02", "sel", nil)))
			f.changed(t, testToken, addLine("C02", "A21", "café"))
			resp := f.get(t, shoppingPath, testToken)
			if got := resp.Header.Get("Cache-Control"); got != "no-store" {
				t.Errorf("Cache-Control %q, want no-store", got)
			}
			_, raw := wantBody[any](t, resp, "ShoppingList")
			wantJSON(t, raw, `{"lines": [
				{"id": "`+shoppingID("A01")+`", "name": "pommes de terre", "quantity": "500 g", "ticked": false,
				 "item_id": "`+shoppingID("R01")+`", "recipe_title": "Aloo gobi", "portions": 6, "factor": 1.5},
				{"id": "`+shoppingID("A02")+`", "name": "sel", "quantity": null, "ticked": false,
				 "item_id": "`+shoppingID("R01")+`", "recipe_title": "Aloo gobi", "portions": 6, "factor": 1.5},
				{"id": "`+shoppingID("A21")+`", "name": "café", "quantity": null, "ticked": false,
				 "item_id": null, "recipe_title": null, "portions": null, "factor": null}
			]}`)
		})

		t.Run("A new user has an empty list", func(t *testing.T) {
			f := newFixture(t)
			if _, raw := f.shoppingList(t, testToken); strings.TrimSpace(string(raw)) != `{"lines":[]}` {
				t.Errorf("list %s, want no line", raw)
			}
		})

		t.Run("The list requires the token", func(t *testing.T) {
			f := newFixture(t)
			assertProblem(t, f.get(t, shoppingPath, ""), http.StatusUnauthorized)
			assertProblem(t, f.postChanges(t, "", members{"changes": []members{addLine("C01", "A21", "café")}}.json(t)), http.StatusUnauthorized)
			if lines, _ := f.shoppingList(t, testToken); len(lines) != 0 {
				t.Errorf("list %v, want nothing written without the token", lines)
			}
		})
	})

	t.Run("The list is changed by an ordered set of changes", func(t *testing.T) {
		t.Run("Several changes are applied in order", func(t *testing.T) {
			f := newFixture(t)
			resp := f.postChanges(t, testToken, members{"changes": []members{
				putRecipe("C01", "R01", "Aloo gobi", 6, 1.5, ingredient("A01", "épinards", "300 g"), ingredient("A02", "lait de coco", "1 boîte")),
				tickLines("C02", true, "A01"), addLine("C03", "A21", "café"), removeLines("C04", "A02"),
			}}.json(t))
			if got := resp.Header.Get("Cache-Control"); got != "no-store" {
				t.Errorf("Cache-Control %q, want no-store", got)
			}
			list, _ := wantBody[struct {
				Lines []shoppingLine `json:"lines"`
			}](t, resp, "ShoppingList")
			wantLines(t, list.Lines, "épinards, 300 g, Aloo gobi × 1.5 for 6, ticked", "café")
		})

		t.Run("A refused change applies nothing", func(t *testing.T) {
			f := newFixture(t)
			f.changed(t, testToken, addLine("C01", "A21", "café"))
			two := addLine("C03", "A22", "éponges")
			two["remove"] = members{"ids": []string{shoppingID("A21")}}
			removal := removeLines("C02", "A21")
			assertProblemType(t, f.postChanges(t, testToken, members{"changes": []members{removal, two}}.json(t)), http.StatusBadRequest, "about:blank")
			lines, _ := f.shoppingList(t, testToken)
			wantLines(t, lines, "café")
			// Nor is the removal remembered as applied: sent again alone, it is.
			wantLines(t, f.changed(t, testToken, removal))
		})

		t.Run("A change sent twice is applied once", func(t *testing.T) {
			f := newFixture(t)
			put := putRecipe("C01", "R01", "Aloo gobi", 6, 1.5, ingredient("A01", "épinards", "300 g"))
			f.changed(t, testToken, put)
			f.changed(t, testToken, tickLines("C02", true, "A01"), removeLines("C03", "A01"))
			wantLines(t, f.changed(t, testToken, put, addLine("C04", "A21", "café")), "café")
		})

		t.Run("A body outside the contract is refused", shoppingRefusals)
	})

	t.Run("Putting a recipe replaces its lines", func(t *testing.T) {
		t.Run("A recipe put again keeps its place and its ticks", func(t *testing.T) {
			f := newFixture(t)
			spinach, coconut := ingredient("A01", "épinards", "300 g"), ingredient("A02", "lait de coco", "1 boîte")
			f.changed(t, testToken, putRecipe("C01", "R01", "Palak", 6, 1.5, spinach, coconut), tickLines("C02", true, "A01"), addLine("C03", "A21", "café"))
			wantLines(t, f.changed(t, testToken, putRecipe("C04", "R01", "Palak", 8, 2, spinach, coconut, ingredient("A03", "oignon", "1"))),
				"épinards, 300 g, Palak × 2 for 8, ticked", "lait de coco, 1 boîte, Palak × 2 for 8", "café", "oignon, 1, Palak × 2 for 8")
		})

		t.Run("Ingredients left out leave the list", func(t *testing.T) {
			f := newFixture(t)
			f.changed(t, testToken,
				putRecipe("C01", "R01", "Palak", 6, 1.5, ingredient("A01", "épinards", nil), ingredient("A02", "lait de coco", nil), ingredient("A03", "oignon", nil)),
				putRecipe("C02", "R02", "Dahl", nil, 2, ingredient("A11", "lentilles", nil), ingredient("A12", "oignon", nil)))
			wantLines(t, f.changed(t, testToken, putRecipe("C03", "R01", "Palak", 6, 1.5, ingredient("A02", "lait de coco", nil))),
				"lait de coco, Palak × 1.5 for 6", "lentilles, Dahl × 2", "oignon, Dahl × 2")
		})
	})

	t.Run("Gestures on lines that are gone are ignored", func(t *testing.T) {
		t.Run("Ticking a line removed meanwhile changes nothing", func(t *testing.T) {
			f := newFixture(t)
			f.changed(t, testToken, addLine("C01", "A21", "café"), addLine("C02", "A22", "éponges"), removeLines("C03", "A22"))
			wantLines(t, f.changed(t, testToken, tickLines("C04", true, "A21", "A22")), "café, ticked")
		})
	})

	t.Run("The list belongs to its user and outlives its recipes", func(t *testing.T) {
		t.Run("Another user's lines are out of reach", func(t *testing.T) {
			f := newFixture(t)
			// The same recipe and the same line id for both: only the user tells them apart. The user
			// leaves out A02, which only the other user has.
			f.changed(t, otherToken, putRecipe("C01", "R01", "Dahl", nil, 2, ingredient("A01", "lentilles", "200 g"), ingredient("A02", "oignon", "1")),
				addLine("C02", "A21", "thé"))
			_, before := f.shoppingList(t, otherToken)
			// The first change has the id of one of the other user's: theirs does not count.
			wantLines(t, f.changed(t, testToken, addLine("C01", "A22", "café"), tickLines("C03", true, "A01"), removeLines("C04", "A01", "A21"),
				putRecipe("C05", "R01", "Palak", 6, 1.5, ingredient("A01", "épinards", "300 g"))),
				"café", "épinards, 300 g, Palak × 1.5 for 6")
			wantLines(t, f.changed(t, testToken, removeLines("C06", "A01", "A21", "A22")))
			if _, after := f.shoppingList(t, otherToken); !bytes.Equal(before, after) {
				t.Errorf("the other user's list is\n%s, want it unchanged\n%s", after, before)
			}
		})

		t.Run("Deleting a recipe leaves its lines", func(t *testing.T) {
			f := newFixture(t)
			recipe := f.newLink(t, testToken, false)
			put := putRecipe("C01", "R01", "Palak", 6, 1.5, ingredient("A01", "épinards", "300 g"))
			put["put_recipe"].(members)["item_id"] = recipe
			f.changed(t, testToken, put)
			f.deleted(t, recipe)
			lines, _ := f.shoppingList(t, testToken)
			wantLines(t, lines, "épinards, 300 g, Palak × 1.5 for 6")
			if len(lines) == 1 && (lines[0].ItemID == nil || *lines[0].ItemID != recipe) {
				t.Errorf("the line comes from %v, want %s", lines[0].ItemID, recipe)
			}
		})
	})

	t.Run("Nothing of the list goes to the AI nor to the logs", func(t *testing.T) {
		t.Run("A private recipe in the list is not sent", func(t *testing.T) {
			const title, name, quantity, typed = "Zibeline-titre", "zibeline-nom", "zibeline-poids", "zibeline-main"
			f := newAnalysisFixture(t)
			public := f.seed(t, f.userID, seed{title: "Un article public", extracted: "Un contenu public."}).id
			recipe := f.seed(t, f.userID, seed{title: title, extracted: name + " " + quantity, private: true}).id
			put := putRecipe("C01", "R01", title, 6, 1.5, ingredient("A01", name, quantity))
			put["put_recipe"].(members)["item_id"] = recipe
			if lines := f.changed(t, testToken, put, addLine("C02", "A21", typed)); len(lines) != 2 {
				t.Fatalf("list %v, want two lines: the test would prove nothing", lines)
			}
			if !f.nightCarries(t, public) {
				t.Fatal("the batch does not carry the public item: the test would prove nothing")
			}
			bodies := f.ai.Bodies()
			if len(bodies) != 1 || !slices.Equal(bodies[0].IDs(), []string{public}) {
				t.Fatalf("%d bodies sent, want one with the public item alone", len(bodies))
			}
			for _, value := range []string{title, name, quantity, typed, recipe, shoppingID("A01"), shoppingID("A21")} {
				if bytes.Contains(bodies[0].Raw, []byte(value)) {
					t.Errorf("the request holds %q", value)
				}
			}
			if f.ai.Messages() != 0 {
				t.Errorf("%d direct calls, want none", f.ai.Messages())
			}
		})

		t.Run("Changing the list logs no content", func(t *testing.T) {
			const word = "zibeline"
			f := newFixture(t)
			f.logLevel.Set(slog.LevelDebug)
			f.changed(t, testToken, putRecipe("C01", "R01", "Titre "+word, 6, 1.5, ingredient("A01", "nom "+word, "quantité "+word)),
				addLine("C02", "A21", "main "+word), tickLines("C03", true, "A01"), removeLines("C04", "A21"))
			refused := addLine("C05", "A22", "refusé "+word)
			refused["note"] = word
			tooLong := addLine("C06", "A22", strings.Repeat(word, 100))
			for _, body := range []members{refused, tooLong} {
				resp := f.postChanges(t, testToken, members{"changes": []members{body}}.json(t))
				raw, err := io.ReadAll(resp.Body)
				if err != nil || resp.StatusCode != http.StatusBadRequest || bytes.Contains(raw, []byte(word)) {
					t.Errorf("status %d, %s, %v; want a 400 that quotes nothing", resp.StatusCode, raw, err)
				}
			}
			logs := f.logs.String()
			if strings.Contains(logs, word) {
				t.Errorf("the logs hold the content of the list:\n%s", logs)
			}
			if got := strings.Count(logs, `"route":"POST `+shoppingChanges+`"`); got != 3 {
				t.Errorf("%d log lines of the changes, want 3: the test would prove less\n%s", got, logs)
			}
			lines := f.logLines(t, "change shopping list")
			if len(lines) != 1 || lines[0]["changes"] != 4.0 || lines[0]["lines"] != 1.0 {
				t.Errorf("log of the change %v, want 4 changes and 1 line", lines)
			}
		})
	})
}

// shoppingRefusals sends each body the contract refuses to a list with a ticked line.
func shoppingRefusals(t *testing.T) {
	f := newFixture(t)
	f.changed(t, testToken, addLine("C01", "A21", "café"), tickLines("C02", true, "A21"))
	_, before := f.shoppingList(t, testToken)

	// Each body is valid but for what its name tells.
	body := func(changes ...members) string { return members{"changes": changes}.json(t) }
	put := func(edit func(recipe members)) string {
		c := putRecipe("C10", "R01", "Palak", 6, 1.5, ingredient("A01", "épinards", "300 g"))
		edit(c["put_recipe"].(members))
		return body(c)
	}
	line := func(edit func(line members)) string {
		return put(func(recipe members) { edit(recipe["lines"].([]members)[0]) })
	}
	repeated := func(n int, id string) (ids []string) {
		for range n {
			ids = append(ids, shoppingID(id))
		}
		return ids
	}
	manyChanges := make([]members, 0, 101)
	for i := range 101 {
		manyChanges = append(manyChanges, addLine(fmt.Sprintf("B%02d", i%100), "A22", "thé"))
	}
	manyLines := make([]members, 0, 201)
	for i := range 201 {
		manyLines = append(manyLines, ingredient(fmt.Sprintf("%03d", i), "épinards", nil))
	}
	both := addLine("C10", "A22", "thé")
	both["remove"] = members{"ids": repeated(1, "A21")}
	every := putRecipe("C10", "R01", "Palak", 6, 1.5, ingredient("A01", "épinards", nil))
	every["add_line"], every["tick"] = addLine("C10", "A22", "thé")["add_line"], tickLines("C10", true, "A21")["tick"]
	without := func(member string) func(members) { return func(m members) { delete(m, member) } }
	with := func(member string, value any) func(members) { return func(m members) { m[member] = value } }
	id, ticked := `"`+shoppingID("C10")+`"`, `"ids": ["`+shoppingID("A21")+`"]`

	for _, c := range []struct {
		name, body string
		// codeOnly tells what a JSON schema cannot say, or no longer sees once the body is parsed.
		codeOnly bool
	}{
		{name: "no change", body: `{"changes": []}`},
		{name: "101 changes", body: body(manyChanges...)},
		{name: "a change without member", body: body(members{"id": shoppingID("C10")})},
		{name: "a change with two members", body: body(both)},
		{name: "a change with three members", body: body(every)},
		{name: "a tick without ticked", body: body(change("C10", "tick", members{"ids": repeated(1, "A21")}))},
		{name: "a tick with ticked null", body: body(change("C10", "tick", members{"ids": repeated(1, "A21"), "ticked": nil}))},
		{name: "a tick with ticked twice", body: `{"changes": [{"id": ` + id + `, "tick": {` + ticked + `, "ticked": true, "ticked": false}}]}`, codeOnly: true},
		{name: "a put_recipe without lines", body: put(without("lines"))},
		{name: "a put_recipe with no line", body: put(with("lines", []members{}))},
		{name: "a put_recipe with the same line id twice", body: put(with("lines", multiplied(1.5, ingredient("A01", "épinards", nil), ingredient("A01", "oignon", nil)))), codeOnly: true},
		{name: "a put_recipe with a null name", body: line(with("name", nil))},
		{name: "a line with a factor of 0", body: line(with("factor", 0))},
		{name: "a name of 501 characters", body: line(with("name", strings.Repeat("é", 501)))},
		{name: "an undeclared member inside a line", body: line(with("group", "Pâte"))},

		{name: "no body", body: ""},
		{name: "null", body: "null"},
		{name: "no member", body: "{}"},
		{name: "changes null", body: `{"changes": null}`},
		{name: "a null change", body: `{"changes": [null]}`},
		{name: "data after the value", body: body(addLine("C10", "A22", "thé")) + "{}"},
		{name: "changes twice", body: `{"changes": [], "changes": [{"id": ` + id + `, "remove": {` + ticked + `}}]}`, codeOnly: true},
		{name: "a change without id", body: body(members{"remove": members{"ids": repeated(1, "A21")}})},
		{name: "a change with a null id", body: body(members{"id": nil, "remove": members{"ids": repeated(1, "A21")}})},
		{name: "a change id that is no ULID", body: body(members{"id": "C10", "remove": members{"ids": repeated(1, "A21")}})},
		{name: "a lower-case change id", body: body(members{"id": strings.ToLower(shoppingID("C10")), "remove": members{"ids": repeated(1, "A21")}})},
		{name: "a null member beside another", body: `{"changes": [{"id": ` + id + `, "remove": {` + ticked + `}, "tick": null}]}`},
		{name: "a null member alone", body: `{"changes": [{"id": ` + id + `, "tick": null}]}`},
		{name: "an undeclared member of a change", body: body(change("C10", "untick", members{"ids": repeated(1, "A21")}))},
		{name: "a member of a change in another case", body: body(change("C10", "Remove", members{"ids": repeated(1, "A21")}))},
		{name: "a member of a tick in another case", body: body(change("C10", "tick", members{"ids": repeated(1, "A21"), "Ticked": false}))},
		{name: "a member that is a list", body: `{"changes": [{"id": ` + id + `, "remove": ["` + shoppingID("A21") + `"]}]}`},

		{name: "a tick without ids", body: body(change("C10", "tick", members{"ticked": false}))},
		{name: "a tick with no id", body: body(tickLines("C10", false))},
		{name: "a tick of 501 ids", body: body(change("C10", "tick", members{"ids": repeated(501, "A21"), "ticked": false}))},
		{name: "a tick of an id that is no ULID", body: body(change("C10", "tick", members{"ids": []string{shoppingID("A21"), "A21"}, "ticked": false}))},
		{name: "a tick of a null id", body: body(change("C10", "tick", members{"ids": []any{nil}, "ticked": false}))},
		{name: "a remove without ids", body: body(change("C10", "remove", members{}))},
		{name: "a remove with ids null", body: body(change("C10", "remove", members{"ids": nil}))},
		{name: "a remove with no id", body: body(removeLines("C10"))},
		{name: "a remove of 501 ids", body: body(change("C10", "remove", members{"ids": repeated(501, "A21")}))},

		{name: "an add_line without id", body: body(change("C10", "add_line", members{"name": "thé"}))},
		{name: "an add_line with an id that is no ULID", body: body(change("C10", "add_line", members{"id": "", "name": "thé"}))},
		{name: "an add_line without name", body: body(change("C10", "add_line", members{"id": shoppingID("A22")}))},
		{name: "an add_line with an empty name", body: body(addLine("C10", "A22", ""))},
		{name: "an add_line with a name of 501 characters", body: body(addLine("C10", "A22", strings.Repeat("é", 501)))},
		{name: "an add_line with a quantity", body: body(change("C10", "add_line", ingredient("A22", "thé", "1 boîte")))},

		{name: "a put_recipe without item_id", body: put(without("item_id"))},
		{name: "a put_recipe with a null item_id", body: put(with("item_id", nil))},
		{name: "a put_recipe with an item_id that is no ULID", body: put(with("item_id", "palak"))},
		{name: "a put_recipe without title", body: put(without("title"))},
		{name: "a put_recipe with an empty title", body: put(with("title", ""))},
		{name: "a title of 501 characters", body: put(with("title", strings.Repeat("é", 501)))},
		{name: "a put_recipe without portions", body: put(without("portions"))},
		{name: "a put_recipe for 0", body: put(with("portions", 0))},
		{name: "a put_recipe for 1.5", body: put(with("portions", 1.5))},
		{name: "a put_recipe with a factor of its own", body: put(with("factor", 1.5))},
		{name: "a put_recipe with lines null", body: put(with("lines", nil))},
		{name: "a put_recipe with a null line", body: put(with("lines", []any{nil}))},
		{name: "a put_recipe of 201 lines", body: put(with("lines", multiplied(1.5, manyLines...)))},
		{name: "a line without id", body: line(without("id"))},
		{name: "a line with an id that is no ULID", body: line(with("id", "A01"))},
		{name: "a line without name", body: line(without("name"))},
		{name: "a line with an empty name", body: line(with("name", ""))},
		{name: "a line without quantity", body: line(without("quantity"))},
		{name: "a line without factor", body: line(without("factor"))},
		{name: "a line with a null factor", body: line(with("factor", nil))},
		{name: "a line with a factor below 0", body: line(with("factor", -1))},
		{name: "a quantity of 201 characters", body: line(with("quantity", strings.Repeat("é", 201)))},
		{name: "a ticked line", body: line(with("ticked", true))},
	} {
		t.Run(c.name, func(t *testing.T) {
			if json.Valid([]byte(c.body)) && !c.codeOnly {
				if err := contractAccepts(t, c.body); err == nil {
					t.Error("the contract accepts the body, want it to declare the refusal")
				}
			}
			assertProblemType(t, f.postChanges(t, testToken, c.body), http.StatusBadRequest, "about:blank")
			if _, after := f.shoppingList(t, testToken); !bytes.Equal(before, after) {
				t.Errorf("the list is\n%s, want it unchanged\n%s", after, before)
			}
		})
	}
}

// TestShoppingLimits checks that the largest values of the contract are accepted, counted in
// characters, not in bytes.
func TestShoppingLimits(t *testing.T) {
	t.Parallel()
	t.Run("a title and a name of 500 characters, a quantity of 200", func(t *testing.T) {
		f := newFixture(t)
		long := strings.Repeat("é", 500)
		lines := f.changed(t, testToken, putRecipe("C01", "R01", long, 1, 0.5, ingredient("A01", long, long[:400])), addLine("C02", "A21", long))
		if len(lines) != 2 || lines[0].Name != long || *lines[0].RecipeTitle != long || *lines[0].Quantity != long[:400] || lines[1].Name != long {
			t.Errorf("list %v, want the texts whole", lines)
		}
	})

	t.Run("200 lines, 500 ids and 100 changes", func(t *testing.T) {
		f := newFixture(t)
		recipe, ids := make([]members, 0, 200), make([]string, 0, 500)
		for i := range 500 {
			name := fmt.Sprintf("%03d", i)
			if i < 200 {
				recipe = append(recipe, ingredient(name, "ingrédient "+name, nil))
			}
			ids = append(ids, name)
		}
		changes := []members{putRecipe("C01", "R01", "Palak", nil, 1, recipe...), tickLines("C02", true, ids...)}
		for i := len(changes); i < 100; i++ {
			changes = append(changes, addLine(fmt.Sprintf("D%02d", i), fmt.Sprintf("A%02d", i), "café"))
		}
		lines := f.changed(t, testToken, changes...)
		if len(lines) != 298 || !lines[199].Ticked || lines[199].Name != "ingrédient 199" || lines[200].Ticked {
			t.Errorf("%d lines, want the 200 of the recipe ticked, then 98", len(lines))
		}
		if lines := f.changed(t, testToken, removeLines("C03", ids...)); len(lines) != 98 {
			t.Errorf("%d lines once the recipe is removed, want 98", len(lines))
		}
	})
}

// TestShoppingCases plays the cases the server and the app share, through the API: the lists and
// the changes are in the format of the contract (design D3).
func TestShoppingCases(t *testing.T) {
	t.Parallel()
	raw, err := os.ReadFile(shoppingCases)
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Name                    string
		List, Changes, Expected json.RawMessage
	}
	if err := json.Unmarshal(raw, &cases); err != nil {
		t.Fatal(err)
	}
	if len(cases) == 0 {
		t.Fatal("no case")
	}
	for _, c := range cases {
		t.Run(c.Name, func(t *testing.T) {
			f := newFixture(t)
			f.startFrom(t, c.List)
			body := `{"changes": ` + string(c.Changes) + `}`
			if err := contractAccepts(t, body); err != nil {
				t.Fatalf("the changes break the contract: %v", err)
			}
			_, answer := wantBody[any](t, f.postChanges(t, testToken, body), "ShoppingList")
			wantJSON(t, answer, `{"lines": `+string(c.Expected)+`}`)
			_, kept := f.shoppingList(t, testToken)
			wantJSON(t, kept, string(answer))
		})
	}
}

// startFrom gives the owner the list raw, by changes whose ids no case uses: each line of a recipe
// is put with those of the same recipe before it, so that the lines arrive in their order.
func (f fixture) startFrom(t *testing.T, raw json.RawMessage) {
	t.Helper()
	var lines []shoppingLine
	if err := json.Unmarshal(raw, &lines); err != nil {
		t.Fatal(err)
	}
	recipes := map[string][]members{}
	for i, line := range lines {
		id := fmt.Sprintf("Z%02d", i)
		added := members{"id": line.ID, "name": line.Name}
		if line.ItemID == nil {
			f.changed(t, testToken, change(id, "add_line", added))
		} else {
			added["quantity"], added["factor"] = line.Quantity, line.Factor
			recipes[*line.ItemID] = append(recipes[*line.ItemID], added)
			f.changed(t, testToken, change(id, "put_recipe", members{
				"item_id": line.ItemID, "title": line.RecipeTitle, "portions": line.Portions, "lines": recipes[*line.ItemID],
			}))
		}
		if line.Ticked {
			f.changed(t, testToken, change(fmt.Sprintf("Y%02d", i), "tick", members{"ids": []string{line.ID}, "ticked": true}))
		}
	}
	_, start := f.shoppingList(t, testToken)
	wantJSON(t, start, `{"lines": `+string(raw)+`}`)
}

// wantJSON checks that got and want are the same JSON value.
func wantJSON(t *testing.T, got []byte, want string) {
	t.Helper()
	var gotValue, wantValue any
	if err := json.Unmarshal(got, &gotValue); err != nil {
		t.Fatalf("parse %s: %v", got, err)
	}
	if err := json.Unmarshal([]byte(want), &wantValue); err != nil {
		t.Fatalf("parse %s: %v", want, err)
	}
	if !reflect.DeepEqual(gotValue, wantValue) {
		t.Errorf("got\n%s, want\n%s", got, want)
	}
}

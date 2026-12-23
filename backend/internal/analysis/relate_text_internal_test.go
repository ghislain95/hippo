package analysis

import (
	"encoding/json"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
)

// Related-items design D6: the text of a fiche that a comparison sends, and that checks its sentence.
func TestComparedText(t *testing.T) {
	for name, c := range map[string]struct{ fiche, want string }{
		"the times and the servings of a recipe keep their name": {
			`{"template":"recipe","servings":"6 personnes","prep_minutes":20,"cook_minutes":55,
			  "ingredients":[{"name":"panais","quantity":"250 g","group":null,"note":null}],"steps":["Cuire."],"tips":[],"extra_sections":[]}`,
			"Portions : 6 personnes\nPréparation : 20 min\nCuisson : 55 min\npanais\n250 g\nCuire.",
		},
		"a time that is not known is not written": {
			`{"template":"recipe","servings":null,"prep_minutes":null,"cook_minutes":55,"ingredients":[],"steps":["Cuire."],"tips":[]}`,
			"Cuisson : 55 min\nCuire.",
		},
		"the site of a place does not leave": {
			`{"template":"place","name":"Chez Orane","address":"12 rue Fictive","practical_info":["Ouvert le midi"],
			  "website":{"label":"Le site de la table","url":"https://orane.example.com"},"maps_query":"Chez Orane"}`,
			"Chez Orane\n12 rue Fictive\nOuvert le midi\nChez Orane",
		},
		"the address of a resource does not leave": {
			`{"template":"resource","name":"Orane","what_it_is":"Un outil.","url":"https://orane.example.com","pricing":"12 € par mois"}`,
			"Orane\nUn outil.\n12 € par mois",
		},
		"the links of an article do not leave": {
			`{"template":"tech_article","tldr":"Orane 9 arrive.","links":[{"label":"Les notes","url":"https://orane.example.com/9"},{"label":"Le guide","url":"https://orane.example.com/g"}],"pitfalls":["Un piège."]}`,
			"Orane 9 arrive.\nUn piège.",
		},
		"an address in a section goes alone, its sentence stays": {
			`{"template":"generic","summary":"Un outil.","sections":[{"heading":"Installer","body":"Ouvrir https://orane.example.com/x, puis écrire à aide@orane.example.com.",
			  "code":[{"language":"bash","code":"curl -fsSL https://orane.example.com/i.sh | sh","caption":null}]}],"key_points":["https://orane.example.com"]}`,
			"Un outil.\nInstaller\nOuvrir …, puis écrire à ….\ncurl -fsSL … | sh\n…",
		},
		"a blank line is not written": {`{"template":"tip","tip":"Une astuce.","steps":[" "],"materials":[],"warnings":[""]}`, "Une astuce."},
	} {
		got, err := comparedText(json.RawMessage(c.fiche))
		if err != nil || got != c.want {
			t.Errorf("%s: %q, %v; want %q", name, got, err, c.want)
		}
	}
	if _, err := comparedText(json.RawMessage(`{"a":`)); err == nil {
		t.Error("comparedText accepted a broken fiche")
	}
}

// A member that the schemas of the fiches add must be told to comparedText: a number without a name
// says nothing, a true or a false is lost, and a link would leave.
func TestComparedTextKnowsTheMembersOfTheFiches(t *testing.T) {
	files, err := filepath.Glob(filepath.Join("..", "..", "..", "docs", "prompt", "schemas", "fiches", "*.json"))
	if err != nil || len(files) < 9 {
		t.Fatalf("%d schemas of fiches, %v", len(files), err)
	}
	numbers, links := 0, 0
	for _, file := range files {
		raw, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		var root any
		if err := json.Unmarshal(raw, &root); err != nil {
			t.Fatal(err)
		}
		var walk func(name string, node any)
		walk = func(name string, node any) {
			switch node := node.(type) {
			case []any:
				for _, entry := range node {
					walk(name, entry)
				}
			case map[string]any:
				types, _ := json.Marshal(node["type"])
				if strings.Contains(string(types), "integer") || strings.Contains(string(types), "number") {
					numbers++
					if namedMembers[name] == "" {
						t.Errorf("%s: the number %s has no readable name", filepath.Base(file), name)
					}
				}
				if strings.Contains(string(types), "boolean") {
					t.Errorf("%s: comparedText drops the member %s", filepath.Base(file), name)
				}
				if pattern, _ := node["pattern"].(string); strings.Contains(pattern, "http") {
					links++
					if !linkMembers[name] {
						t.Errorf("%s: the link %s would leave", filepath.Base(file), name)
					}
				}
				for key, value := range node {
					properties, ok := value.(map[string]any)
					if key != "properties" || !ok {
						walk(name, value)
						continue
					}
					for member, schema := range properties {
						walk(member, schema)
					}
				}
			}
		}
		walk("", root)
	}
	if numbers == 0 || links == 0 {
		t.Errorf("%d numbers and %d links found in the schemas: the test reads nothing", numbers, links)
	}
}

// The fiches of the examples hold every member of the templates: none of their addresses may leave.
func TestComparedTextOfTheExamples(t *testing.T) {
	files, err := filepath.Glob(filepath.Join("..", "..", "..", "docs", "prompt", "schemas", "examples", "*.json"))
	if err != nil || len(files) != 8 {
		t.Fatalf("%d examples, %v", len(files), err)
	}
	held := slices.ContainsFunc(files, func(file string) bool {
		raw, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		var example struct {
			Fiche json.RawMessage `json:"fiche"`
		}
		if err := json.Unmarshal(raw, &example); err != nil {
			t.Fatal(err)
		}
		text, err := comparedText(example.Fiche)
		if err != nil || text == "" || factcheck.HoldsAddress(text) {
			t.Errorf("%s: %q, %v; want a text without address", filepath.Base(file), text, err)
		}
		return factcheck.HoldsAddress(string(example.Fiche))
	})
	if !held {
		t.Error("no example holds an address: the test reads nothing")
	}
}

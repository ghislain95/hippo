package export

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// templates are the 8 templates of the fiche schemas (docs/prompt/schemas/fiches/).
var templates = []string{"tech_article", "tutorial", "tip", "recipe", "place", "resource", "note", "generic"}

// exampleFiche reads the fiche of the example of template in docs/prompt/schemas/examples/.
func exampleFiche(t *testing.T, template string) json.RawMessage {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join("..", "..", "..", "docs", "prompt", "schemas", "examples", template+".json"))
	if err != nil {
		t.Fatalf("read example: %v", err)
	}
	var example struct {
		Fiche json.RawMessage `json:"fiche"`
	}
	if err := json.Unmarshal(raw, &example); err != nil {
		t.Fatalf("decode example: %v", err)
	}
	return example.Fiche
}

func TestFicheTemplates(t *testing.T) {
	for _, template := range templates {
		t.Run("the "+template+" example is rendered", func(t *testing.T) {
			want, err := os.ReadFile(filepath.Join("testdata", "fiches", template+".md"))
			if err != nil {
				t.Fatalf("read golden file: %v", err)
			}
			parts, ok := renderFiche(exampleFiche(t, template))
			if !ok {
				t.Fatal("the example does not decode")
			}
			if got := joinParts(parts); got != string(want) {
				t.Errorf("fiche =\n%s\nwant\n%s", got, want)
			}
		})
	}
}

func TestFicheFields(t *testing.T) {
	t.Run("a tutorial without expected result nor troubleshooting", func(t *testing.T) {
		got := renderedFiche(t, `{"template":"tutorial","goal":"But.","prerequisites":[],"steps":[{"title":"Un","body":"Corps."}],
			"expected_result":null,"troubleshooting":[]}`)
		for _, label := range []string{"Résultat attendu", "Dépannage", "Prérequis"} {
			if strings.Contains(got, label) {
				t.Errorf("fiche holds %q:\n%s", label, got)
			}
		}
	})
	t.Run("a recipe groups its consecutive ingredients", func(t *testing.T) {
		got := renderedFiche(t, `{"template":"recipe","servings":null,"prep_minutes":null,"cook_minutes":0,
			"ingredients":[{"name":"farine","quantity":"200 g","group":"Pâte"},{"name":"beurre","quantity":"100 g","group":"Pâte"},
			{"name":"pommes","quantity":"4","group":"Garniture","note":"acides"},{"name":"sel","quantity":null,"group":null}],
			"steps":["Cuire."],"tips":[]}`)
		want := "- **Cuisson** : 0 min\n\n## Ingrédients\n\n### Pâte\n\n- [ ] 200 g farine\n- [ ] 100 g beurre\n\n" +
			"### Garniture\n\n- [ ] 4 pommes (acides)\n\n### Autres ingrédients\n\n- [ ] sel\n\n## Étapes\n\n1. Cuire.\n"
		if got != want {
			t.Errorf("fiche =\n%s\nwant\n%s", got, want)
		}
	})
	t.Run("ungrouped ingredients get their own heading once the recipe has groups", func(t *testing.T) {
		got := renderedFiche(t, `{"template":"recipe","servings":null,"prep_minutes":null,"cook_minutes":null,
			"ingredients":[{"name":"sel","quantity":null},{"name":"poivre","quantity":null,"group":" "},
			{"name":"farine","quantity":"200 g","group":"Pâte"},{"name":"eau","quantity":null,"group":null}],
			"steps":["Cuire."],"tips":[]}`)
		want := "## Ingrédients\n\n### Autres ingrédients\n\n- [ ] sel\n- [ ] poivre\n\n### Pâte\n\n- [ ] 200 g farine\n\n" +
			"### Autres ingrédients\n\n- [ ] eau\n\n## Étapes\n\n1. Cuire.\n"
		if got != want {
			t.Errorf("fiche =\n%s\nwant\n%s", got, want)
		}
	})
	t.Run("a recipe without groups keeps a single list", func(t *testing.T) {
		got := renderedFiche(t, `{"template":"recipe","servings":null,"prep_minutes":null,"cook_minutes":null,
			"ingredients":[{"name":"sel","quantity":null},{"name":"eau","quantity":null,"group":null}],"steps":[],"tips":[]}`)
		if want := "## Ingrédients\n\n- [ ] sel\n- [ ] eau\n"; got != want {
			t.Errorf("fiche =\n%s\nwant\n%s", got, want)
		}
	})
	t.Run("a place without fields at its top has no list", func(t *testing.T) {
		got := renderedFiche(t, `{"template":"place","name":"","place_kind":"","city":null,"address":null,"what_to_do":"Voir.",
			"practical_info":[],"best_time":null,"website":{"label":"Site","url":"https://example.com"},"maps_query":""}`)
		want := "## À faire\n\nVoir.\n\n## Site\n\n[Site](https://example.com)\n"
		if got != want {
			t.Errorf("fiche =\n%s\nwant\n%s", got, want)
		}
	})
	t.Run("an alternative without note has no colon", func(t *testing.T) {
		got := renderedFiche(t, `{"template":"resource","name":"x","what_it_is":"Un outil.","use_cases":[],"when_to_use":null,
			"url":"ftp://example.com","pricing":"gratuit","alternatives":[{"name":"y","note":null}]}`)
		if !strings.Contains(got, "- **Lien** : ftp://example.com\n- **Prix ou licence** : gratuit\n") ||
			!strings.Contains(got, "## Alternatives\n\n- **y**\n") {
			t.Errorf("fiche =\n%s", got)
		}
	})
	t.Run("AI text in a fiche is escaped", func(t *testing.T) {
		got := renderedFiche(t, `{"template":"generic","summary":"# Titre\n---\n<script>x</script>","sections":[],"key_points":[]}`)
		if want := "## En bref\n\n\\# Titre\n\\---\n&lt;script>x&lt;/script>\n"; got != want {
			t.Errorf("fiche =\n%s\nwant\n%s", got, want)
		}
	})
}

func TestUnreadableFiche(t *testing.T) {
	for _, raw := range []string{
		`{"template":"event","when":"demain"}`,
		`{"template":"tip","tip":42}`,
		`{"template":"note","idea":"x","key_points":[],"leads":[],"extra":"kept"}`,
		`[1, 2]`,
	} {
		t.Run("a fiche of unknown template or that fails to decode is written as JSON: "+raw, func(t *testing.T) {
			parts, ok := renderFiche(json.RawMessage(raw))
			if ok {
				t.Fatal("the fiche was rendered by a template")
			}
			got := joinParts(parts)
			if !strings.HasPrefix(got, "```json\n") || !strings.HasSuffix(got, "\n```\n") {
				t.Errorf("fiche =\n%s\nwant a json block", got)
			}
			var back any
			body := strings.TrimSuffix(strings.TrimPrefix(got, "```json\n"), "\n```\n")
			if err := json.Unmarshal([]byte(body), &back); err != nil {
				t.Errorf("the block is not the fiche's JSON: %v", err)
			}
		})
	}
	t.Run("a fiche holding backticks gets a longer fence", func(t *testing.T) {
		parts, _ := renderFiche(json.RawMessage("{\"template\":\"x\",\"code\":\"````\"}"))
		if got := joinParts(parts); !strings.HasPrefix(got, "`````json\n") {
			t.Errorf("fiche =\n%s", got)
		}
	})
}

func renderedFiche(t *testing.T, raw string) string {
	t.Helper()
	parts, ok := renderFiche(json.RawMessage(raw))
	if !ok {
		t.Fatalf("fiche does not decode: %s", raw)
	}
	return joinParts(parts)
}

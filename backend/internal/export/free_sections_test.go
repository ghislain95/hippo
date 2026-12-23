package export_test

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// exported is the file of a link analysed with fiche, of the type key, and annotated, after its front
// matter and its title.
func exported(t *testing.T, key, fiche string) string {
	t.Helper()
	e := newEnv(t)
	id := e.link(t, "https://example.com/a", "Un lien")
	analyzed := time.Date(2026, 12, 2, 2, 10, 0, 0, time.UTC)
	storetest.SetAnalysisState(t, e.path, e.user, id, "analyzed", &analyzed, 0)
	storetest.SetItemType(t, e.path, e.user, id, key)
	storetest.SetFicheJSON(t, e.path, e.user, id, fiche)
	storetest.SetAnnotations(t, e.path, e.user, id, ptr("À relire."))
	file := e.export(t, e.service(t)).read(t, root+"À trier/Un lien.md")
	_, body, ok := strings.Cut(file, "\n# Un lien\n")
	if !ok {
		t.Fatalf("no title in the file:\n%s", file)
	}
	return body
}

// example is the fiche of the example of template, without free sections.
func example(t *testing.T, template string) map[string]any {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join("..", "..", "..", "docs", "prompt", "schemas", "examples", template+".json"))
	if err != nil {
		t.Fatal(err)
	}
	var answer struct {
		Fiche map[string]any `json:"fiche"`
	}
	if err := json.Unmarshal(raw, &answer); err != nil {
		t.Fatal(err)
	}
	delete(answer.Fiche, "extra_sections")
	return answer.Fiche
}

func encoded(t *testing.T, fiche map[string]any) string {
	t.Helper()
	raw, err := json.Marshal(fiche)
	if err != nil {
		t.Fatal(err)
	}
	return string(raw)
}

// « Free sections are exported after the template » (RG-91, RG-103).
func TestFreeSections(t *testing.T) {
	t.Parallel()

	const annotations = "\n## Annotations\n\nÀ relire.\n"

	t.Run("Free sections close the fiche of each template", func(t *testing.T) {
		for _, template := range []string{"tutorial", "tip", "recipe", "place", "resource", "note"} {
			t.Run(template, func(t *testing.T) {
				fiche := example(t, template)
				without := exported(t, template, encoded(t, fiche))
				fiche["extra_sections"] = []any{
					map[string]any{
						"heading": "Compatibilité", "body": "Java 21 minimum.",
						"code": []any{map[string]any{"language": "text", "code": "outil.max-keys=10000", "caption": nil}},
					},
					map[string]any{"heading": "Limites", "body": "Un seul serveur."},
				}
				parts, ok := strings.CutSuffix(without, annotations)
				if !ok {
					t.Fatalf("the file does not end with the annotations:\n%s", without)
				}
				want := parts + "\n## Compatibilité\n\nJava 21 minimum.\n\n```text\noutil.max-keys=10000\n```\n\n" +
					"## Limites\n\nUn seul serveur.\n" + annotations
				if got := exported(t, template, encoded(t, fiche)); got != want {
					t.Errorf("file =\n%s\nwant\n%s", got, want)
				}
			})
		}
	})

	// The number of sections has no bound (RG-103, analysis-prompt-13).
	t.Run("nine free sections are all exported, in their order", func(t *testing.T) {
		fiche := example(t, "resource")
		var sections []any
		want := ""
		for i := 1; i <= 9; i++ {
			heading, body := fmt.Sprintf("Sujet %d", i), fmt.Sprintf("Le texte du sujet %d.", i)
			sections = append(sections, map[string]any{"heading": heading, "body": body})
			want += "\n## " + heading + "\n\n" + body + "\n"
		}
		fiche["extra_sections"] = sections
		if got := exported(t, "resource", encoded(t, fiche)); !strings.HasSuffix(got, want+annotations) {
			t.Errorf("file =\n%s\nwant it to end with\n%s", got, want+annotations)
		}
	})

	t.Run("A fiche without free sections is exported as before", func(t *testing.T) {
		got := exported(t, "tip", `{"template":"tip","tip":"Une astuce.","steps":["Faire ceci."],"materials":[],"warnings":["Aérer."]}`)
		want := "\n## Astuce\n\nUne astuce.\n\n## Étapes\n\n1. Faire ceci.\n\n## Précautions\n\n- Aérer.\n" + annotations
		if got != want {
			t.Errorf("file =\n%s\nwant\n%s", got, want)
		}
	})

	t.Run("A free section cannot break the Markdown", func(t *testing.T) {
		fiche := example(t, "resource")
		fiche["extra_sections"] = []any{map[string]any{"heading": "[[Page]]", "body": "Avant.\n# Titre"}}
		got := exported(t, "resource", encoded(t, fiche))
		if want := fmt.Sprintf("\n## %s\n\nAvant.\n%s\n", `\[\[Page\]\]`, `\# Titre`); !strings.Contains(got, want) {
			t.Errorf("file =\n%s\nwant it to hold\n%s", got, want)
		}
	})
}

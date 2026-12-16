package schema_test

import (
	"bytes"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/schema"
)

// examples are the answers of docs/prompt/schemas/examples, one per fiche template.
const examples = "../../../../docs/prompt/schemas/examples"

// decode reads raw as the validator reads an answer: numbers kept as json.Number.
func decode(t *testing.T, raw []byte) any {
	t.Helper()
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	var v any
	if err := dec.Decode(&v); err != nil {
		t.Fatalf("decode: %v", err)
	}
	return v
}

func TestValidator(t *testing.T) {
	v, err := schema.Compile()
	if err != nil {
		t.Fatalf("Compile: %v", err)
	}
	files, err := filepath.Glob(filepath.Join(examples, "*.json"))
	if err != nil || len(files) < 8 {
		t.Fatalf("examples = %v, %v; want one per template", files, err)
	}

	t.Run("every example validates", func(t *testing.T) {
		for _, file := range files {
			raw, err := os.ReadFile(file)
			if err != nil {
				t.Fatal(err)
			}
			if err := v.Validate(decode(t, raw)); err != nil {
				t.Errorf("%s: %v", filepath.Base(file), err)
			}
			template := strings.TrimSuffix(filepath.Base(file), ".json")
			if version, ok := v.FicheVersion(template); !ok || version < 1 {
				t.Errorf("FicheVersion(%s) = %d, %v", template, version, ok)
			}
		}
	})

	t.Run("a broken example does not validate, and the error quotes nothing of it", func(t *testing.T) {
		raw, err := os.ReadFile(filepath.Join(examples, "tip.json"))
		if err != nil {
			t.Fatal(err)
		}
		answer := decode(t, raw).(map[string]any)
		delete(answer, "title")
		answer["language"] = "DISTINCTIVE-LANGUAGE"
		err = v.Validate(answer)
		if !errors.Is(err, schema.ErrInvalid) {
			t.Fatalf("Validate = %v, want ErrInvalid", err)
		}
		if strings.Contains(err.Error(), "DISTINCTIVE") || strings.Contains(err.Error(), "title") {
			t.Errorf("error %q quotes the answer", err)
		}
	})

	t.Run("a tag outside the allowed form does not validate", func(t *testing.T) {
		raw, err := os.ReadFile(filepath.Join(examples, "tip.json"))
		if err != nil {
			t.Fatal(err)
		}
		answer := decode(t, raw).(map[string]any)
		answer["tags"] = []any{"c++", "go"}
		if err := v.Validate(answer); !errors.Is(err, schema.ErrInvalid) {
			t.Errorf("Validate = %v, want ErrInvalid", err)
		}
	})

	t.Run("the fiches that may have free sections are at version 2, the others at 1", func(t *testing.T) {
		for template, want := range map[string]int{
			"tutorial": 2, "tip": 2, "recipe": 2, "place": 2, "resource": 2, "note": 2, "tech_article": 1, "generic": 1,
		} {
			if version, ok := v.FicheVersion(template); !ok || version != want {
				t.Errorf("FicheVersion(%s) = %d, %v; want %d", template, version, ok, want)
			}
		}
		if _, ok := v.FicheVersion("book"); ok {
			t.Error("FicheVersion(book) found a version")
		}
	})
}

// TestExtraSections checks the free sections of a fiche against the bundle (free-sections design D1 to
// D4): six templates may have them, none must.
func TestExtraSections(t *testing.T) {
	v, err := schema.Compile()
	if err != nil {
		t.Fatalf("Compile: %v", err)
	}
	// with is the example of template, its free sections replaced by raw, or without them when it is empty.
	with := func(t *testing.T, template, raw string) any {
		t.Helper()
		content, err := os.ReadFile(filepath.Join(examples, template+".json"))
		if err != nil {
			t.Fatal(err)
		}
		answer := decode(t, content).(map[string]any)
		fiche := answer["fiche"].(map[string]any)
		delete(fiche, "extra_sections")
		if raw != "" {
			fiche["extra_sections"] = decode(t, []byte(raw))
		}
		return answer
	}
	const (
		section = `{"heading":"Compatibilité","body":"Java 21 minimum."}`
		coded   = `{"heading":"Configuration","body":"Une clé.","code":[{"language":"text","code":"a.b=1","caption":null}]}`
	)
	for _, template := range []string{"tutorial", "tip", "recipe", "place", "resource", "note"} {
		t.Run("a "+template+" is valid with and without free sections", func(t *testing.T) {
			for _, raw := range []string{"", "[]", "[" + section + "]", "[" + section + "," + coded + "]"} {
				if err := v.Validate(with(t, template, raw)); err != nil {
					t.Errorf("extra_sections %s: %v", raw, err)
				}
			}
		})
		t.Run("a "+template+" with a broken free section is not valid", func(t *testing.T) {
			for _, raw := range []string{
				"null", `"Java 21"`, section, `["Java 21"]`, `[{"heading":"Compatibilité"}]`, `[{"heading":"","body":"Java 21."}]`,
				`[{"heading":"a","body":""}]`, `[{"heading":"a","body":"b","note":"c"}]`, `[{"heading":"a","body":"b","code":[{"code":"c"}]}]`,
			} {
				if err := v.Validate(with(t, template, raw)); !errors.Is(err, schema.ErrInvalid) {
					t.Errorf("extra_sections %s: %v, want ErrInvalid", raw, err)
				}
			}
		})
	}
	for _, template := range []string{"tech_article", "generic"} {
		t.Run("a "+template+" has no free sections", func(t *testing.T) {
			if err := v.Validate(with(t, template, "")); err != nil {
				t.Errorf("without: %v", err)
			}
			if err := v.Validate(with(t, template, "["+section+"]")); !errors.Is(err, schema.ErrInvalid) {
				t.Errorf("with: %v, want ErrInvalid", err)
			}
		})
	}
}

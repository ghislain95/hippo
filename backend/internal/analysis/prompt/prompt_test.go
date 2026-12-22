package prompt

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/schema"
)

func TestLoad(t *testing.T) {
	t.Run("gives the prompt version 13 and the envelope version 2", func(t *testing.T) {
		p, err := Load()
		if err != nil {
			t.Fatalf("Load: %v", err)
		}
		if p.Version != 13 || p.EnvelopeVersion != 2 {
			t.Errorf("versions = prompt %d, envelope %d; want 13 and 2", p.Version, p.EnvelopeVersion)
		}
	})

	t.Run("gives the fixed part of the prompt", func(t *testing.T) {
		p, err := Load()
		if err != nil {
			t.Fatalf("Load: %v", err)
		}
		if !strings.HasPrefix(p.Fixed, "Tu ranges les contenus du deuxième cerveau") || !strings.HasSuffix(p.Fixed, "seule la fiche est relue ici.") {
			t.Errorf("fixed part starts %.40q", p.Fixed)
		}
	})

	t.Run("gives the tool's description and the wire schema", func(t *testing.T) {
		p, err := Load()
		if err != nil {
			t.Fatalf("Load: %v", err)
		}
		if !strings.HasPrefix(p.ToolDescription, "Range un élément") {
			t.Errorf("tool description = %q", p.ToolDescription)
		}
		want, err := schema.Wire(schema.ClassifyItem)
		if err != nil {
			t.Fatal(err)
		}
		if string(p.InputSchema) != string(want) {
			t.Error("the input schema is not the wire schema of the embedded bundle")
		}
	})

	t.Run("fails without the envelope version", func(t *testing.T) {
		var doc map[string]any
		if err := json.Unmarshal(schema.ClassifyItem, &doc); err != nil {
			t.Fatal(err)
		}
		delete(doc, "x-schema-version")
		withoutVersion, err := json.Marshal(doc)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := load(generated, withoutVersion); err == nil || !strings.Contains(err.Error(), "x-schema-version") {
			t.Errorf("load() error = %v, want x-schema-version missing", err)
		}
	})

	t.Run("fails on a schema that the wire schema cannot say", func(t *testing.T) {
		bundled := `{"description":"d","x-schema-version":1,"type":"object","additionalProperties":true}`
		if _, err := load(generated, []byte(bundled)); err == nil || !strings.Contains(err.Error(), "wire schema") {
			t.Errorf("load() error = %v, want the wire schema refused", err)
		}
	})

	broken := []struct {
		name, copy string
	}{
		{"fails without the prompt version", `{"fixed":"Tu ranges"}`},
		{"fails without the fixed part", `{"prompt_version":3,"fixed":""}`},
		{"fails on a copy that is not JSON", `prompt`},
	}
	for _, tc := range broken {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := load([]byte(tc.copy), schema.ClassifyItem); err == nil {
				t.Error("load() accepted a broken copy of the prompt")
			}
		})
	}
}

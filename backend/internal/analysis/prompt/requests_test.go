package prompt

import (
	"strings"
	"testing"
)

func TestLoadAsked(t *testing.T) {
	asked, err := LoadAsked()
	if err != nil {
		t.Fatalf("LoadAsked: %v", err)
	}
	web, err := LoadWeb()
	if err != nil {
		t.Fatal(err)
	}
	if asked.Version < 1 || !strings.Contains(asked.Fixed, "elle a demandé une recherche sur internet") || !strings.Contains(asked.Fixed, "RIEN") ||
		asked.Final == "" || asked.Fixed == web.Fixed {
		t.Errorf("LoadAsked = %+v, want a prompt of its own", asked)
	}
}

func TestLoadCompare(t *testing.T) {
	c, err := LoadCompare()
	if err != nil {
		t.Fatalf("LoadCompare: %v", err)
	}
	if c.Version < 1 || !strings.Contains(c.Fixed, "l'outil "+CompareFiches) || !strings.HasPrefix(c.ToolDescription, "Dit si deux fiches se comparent") {
		t.Errorf("LoadCompare = %+v", c)
	}
	// The model says whether the two compare before it writes rows.
	input := string(c.InputSchema)
	if comparable, rows := strings.Index(input, `"comparable":{`), strings.Index(input, `"rows":{`); comparable < 0 || rows < comparable {
		t.Errorf("input schema %s, want comparable before rows", input)
	}
}

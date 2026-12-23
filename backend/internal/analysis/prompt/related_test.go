package prompt

import (
	"strings"
	"testing"
)

func TestLoadRelated(t *testing.T) {
	t.Run("reads the embedded prompt and tool of the comparisons", func(t *testing.T) {
		r, err := LoadRelated()
		if err != nil {
			t.Fatalf("LoadRelated: %v", err)
		}
		if r.Version != 1 || !strings.HasPrefix(r.Fixed, "Tu compares deux fiches") || !strings.Contains(r.Fixed, "l'outil "+RelateFiches) ||
			!strings.HasPrefix(r.ToolDescription, "Dit si deux fiches") {
			t.Errorf("LoadRelated = %+v", r)
		}
	})

	t.Run("gives the tool as the model reads it, the subject judged before the sentence is written", func(t *testing.T) {
		r, err := LoadRelated()
		if err != nil {
			t.Fatalf("LoadRelated: %v", err)
		}
		input := string(r.InputSchema)
		if strings.Contains(input, "$schema") || !strings.Contains(input, `"additionalProperties":false`) ||
			!strings.Contains(input, `"required":["same_subject","adds"]`) {
			t.Errorf("input schema = %s", input)
		}
		if same, adds := strings.Index(input, `"same_subject":{`), strings.Index(input, `"adds":{`); same < 0 || adds < same {
			t.Errorf("same_subject at %d and adds at %d, want both in this order", same, adds)
		}
	})

	const tool = `{"title":"relate_fiches","description":"d","type":"object","additionalProperties":false}`
	for name, raw := range map[string]string{
		"not JSON":                   "{",
		"without version":            `{"fixed":"f","tool":` + tool + `}`,
		"without fixed part":         `{"prompt_version":1,"fixed":"","tool":` + tool + `}`,
		"without tool":               `{"prompt_version":1,"fixed":"f"}`,
		"with a tool not described":  `{"prompt_version":1,"fixed":"f","tool":{"type":"object","additionalProperties":false}}`,
		"with a keyword not on wire": `{"prompt_version":1,"fixed":"f","tool":{"description":"d","type":"object","format":"x"}}`,
	} {
		t.Run("a copy "+name+" fails", func(t *testing.T) {
			if _, err := loadRelated([]byte(raw)); err == nil {
				t.Error("loadRelated: no error")
			}
		})
	}
}

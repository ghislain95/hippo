package prompt

import (
	"strings"
	"testing"
)

func TestLoad(t *testing.T) {
	t.Parallel()

	t.Run("gives both prompts and the three tools", func(t *testing.T) {
		p, err := Load()
		if err != nil {
			t.Fatalf("Load: %v", err)
		}
		if !strings.HasPrefix(p.Sort.Fixed, "Tu prépares l'édition du matin") || !strings.HasPrefix(p.Write.Fixed, "Tu rédiges l'édition du matin") {
			t.Errorf("fixed parts start with %.40q and %.40q", p.Sort.Fixed, p.Write.Fixed)
		}
		if p.Sort.Version < 1 || p.Write.Version < 1 || len(p.Tools) != 3 {
			t.Errorf("versions %d and %d, %d tools", p.Sort.Version, p.Write.Version, len(p.Tools))
		}
		for name, tool := range p.Tools {
			if !strings.Contains(tool.Description, "une seule fois") || strings.Contains(string(tool.InputSchema), "$schema") {
				t.Errorf("tool %s: description %q, schema %.80s", name, tool.Description, tool.InputSchema)
			}
		}
	})

	for name, raw := range map[string]string{
		"what is not JSON":       `prompts`,
		"a prompt without text":  strings.Replace(string(generated), `"fixed": "Tu rédiges`, `"other": "Tu rédiges`, 1),
		"a tool that is missing": strings.Replace(string(generated), `"write_events": {`, `"write": {`, 1),
	} {
		t.Run("refuses "+name, func(t *testing.T) {
			if _, err := load([]byte(raw)); err == nil {
				t.Error("load accepted it")
			}
		})
	}
}

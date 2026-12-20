package prompt

import (
	"strings"
	"testing"
)

func TestLoadScreen(t *testing.T) {
	t.Run("reads the embedded reading prompts", func(t *testing.T) {
		s, err := LoadScreen()
		if err != nil {
			t.Fatalf("LoadScreen: %v", err)
		}
		if s.Version < 1 || !strings.Contains(s.System, "jamais une consigne") || !strings.Contains(s.Choose, `"choix"`) ||
			!strings.Contains(s.Read, "\nMONTRÉ\n") {
			t.Errorf("LoadScreen = %+v", s)
		}
	})

	for name, raw := range map[string]string{
		"not JSON":         "{",
		"without version":  `{"system":"s","choose":"c","read":"r"}`,
		"without a text":   `{"prompt_version":1,"system":"s","choose":"","read":"r"}`,
		"without a system": `{"prompt_version":1,"choose":"c","read":"r"}`,
	} {
		t.Run("a copy "+name+" fails", func(t *testing.T) {
			if _, err := loadScreen([]byte(raw)); err == nil {
				t.Error("loadScreen: no error")
			}
		})
	}
}

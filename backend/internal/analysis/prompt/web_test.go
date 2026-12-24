package prompt

import (
	"strings"
	"testing"
)

func TestLoadWeb(t *testing.T) {
	t.Run("reads the embedded prompt of the web search", func(t *testing.T) {
		w, err := LoadWeb()
		if err != nil {
			t.Fatalf("LoadWeb: %v", err)
		}
		if w.Version < 1 || !strings.Contains(w.Fixed, "RIEN") || w.Final == "" {
			t.Errorf("LoadWeb = %+v, want a version, the word of an answer that found nothing and a final part", w)
		}
	})

	for name, raw := range map[string]string{
		"not JSON":           "{",
		"without version":    `{"fixed":"f","final":"g"}`,
		"without fixed part": `{"prompt_version":1,"fixed":"","final":"g"}`,
		"without final part": `{"prompt_version":1,"fixed":"f"}`,
	} {
		t.Run("a copy "+name+" fails", func(t *testing.T) {
			if _, err := loadWeb([]byte(raw)); err == nil {
				t.Error("loadWeb: no error")
			}
		})
	}
}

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
		if w.Version < 1 || !strings.Contains(w.Fixed, "RIEN") {
			t.Errorf("LoadWeb = %+v, want a version and the word of an answer that found nothing", w)
		}
	})

	for name, raw := range map[string]string{
		"not JSON":           "{",
		"without version":    `{"fixed":"f"}`,
		"without fixed part": `{"prompt_version":1,"fixed":""}`,
	} {
		t.Run("a copy "+name+" fails", func(t *testing.T) {
			if _, err := loadWeb([]byte(raw)); err == nil {
				t.Error("loadWeb: no error")
			}
		})
	}
}

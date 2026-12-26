package export

import "testing"

// TestClosed: the line of what was left out ends with one sign (capture-note design D8).
func TestClosed(t *testing.T) {
	for line, want := range map[string]string{
		"le bootcamp": "le bootcamp.", "le bootcamp, les tarifs…": "le bootcamp, les tarifs…", "quel prix ?": "quel prix ?", "le « wow ! »": "le « wow ! ».",
		"les promos !": "les promos !",
	} {
		if got := closed(line); got != want {
			t.Errorf("closed(%q) = %q, want %q", line, got, want)
		}
	}
}

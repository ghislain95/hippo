package promptev

import (
	"log/slog"
	"testing"
)

// TestRejectedLines: the analysis logs a rejected answer and a good one that the store could not
// write with the same outcome; only the error type tells them apart.
func TestRejectedLines(t *testing.T) {
	t.Parallel()
	classes := &logClasses{}
	logger := slog.New(classes)
	for _, step := range []struct {
		line  string
		attrs []any
		want  int
	}{
		{"immediate analysis", []any{"outcome", "invalid", "reason", "schema"}, 1},
		{"analysis retry", []any{"outcome", "invalid", "error_type", "store"}, 1},
		{"second pass", []any{"outcome", "invalid"}, 2},
		{"another line", []any{"outcome", "invalid"}, 2},
	} {
		logger.Info(step.line, step.attrs...)
		if got := classes.rejected(); got != step.want {
			t.Errorf("after %q %v: %d rejected answers, want %d", step.line, step.attrs, got, step.want)
		}
	}
}

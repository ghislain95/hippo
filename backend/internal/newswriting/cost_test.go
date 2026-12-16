package newswriting_test

import (
	"math"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/newswriting"
)

// TestTrialCosts pins what the trial counts with, at the prices of ADR-0043.
func TestTrialCosts(t *testing.T) {
	t.Parallel()
	near := func(a, b float64) bool { return math.Abs(a-b) < 1e-12 }
	if got := newswriting.HighestWritingCost(); !near(got, 0.015) {
		t.Errorf("the dearest writing costs %v, want 0.015", got)
	}
	for _, tt := range []struct {
		usage analysis.Usage
		want  float64
	}{
		{analysis.Usage{Input: 1000, Output: 100}, 0.00015},
		{analysis.Usage{CacheRead: 1000, Output: 100}, 0.00006},
		{analysis.Usage{Input: 100_001, Output: 100}, 0.0502505}, // a long prompt: every token is dearer
	} {
		if got, known := newswriting.AnswerCost(tt.usage); !known || !near(got, tt.want) {
			t.Errorf("AnswerCost(%+v) = %v, %t; want %v", tt.usage, got, known, tt.want)
		}
	}
	for _, usage := range []analysis.Usage{{}, {Input: 1000}, {Output: 100}} {
		if _, known := newswriting.AnswerCost(usage); known {
			t.Errorf("AnswerCost(%+v) is known, want it without", usage)
		}
	}
}

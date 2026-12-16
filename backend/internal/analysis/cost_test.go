package analysis_test

import (
	"math"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
)

// haiku are round prices, those of Claude Haiku 4.5: easy to check by hand.
var haiku = analysis.Prices{InputPerMTok: 1, OutputPerMTok: 5}

// sameCost tells whether two costs are equal to a millionth of a cent.
func sameCost(a, b float64) bool { return math.Abs(a-b) < 1e-8 }

func TestBatchCost(t *testing.T) {
	t.Parallel()
	t.Run("The cost follows the batch price", func(t *testing.T) {
		got := analysis.BatchCost(analysis.Usage{Input: 10000, Output: 2000, CacheWrite5m: 4000, CacheRead: 36000}, haiku)
		if !sameCost(got, 0.0143) {
			t.Errorf("BatchCost = %v, want 0.0143", got)
		}
	})

	t.Run("A one-hour cache write costs twice the input price", func(t *testing.T) {
		if got := analysis.BatchCost(analysis.Usage{CacheWrite1h: 1000}, haiku); !sameCost(got, 0.001) {
			t.Errorf("BatchCost = %v, want 0.001", got)
		}
	})

	t.Run("no token costs nothing", func(t *testing.T) {
		if got := analysis.BatchCost(analysis.Usage{}, haiku); got != 0 {
			t.Errorf("BatchCost = %v, want 0", got)
		}
	})
}

func TestCallCost(t *testing.T) {
	t.Parallel()
	t.Run("The cost follows the standard price", func(t *testing.T) {
		got := analysis.CallCost(analysis.Usage{Input: 10000, Output: 2000, CacheWrite5m: 4000, CacheRead: 36000}, haiku)
		if !sameCost(got, 0.0286) {
			t.Errorf("CallCost = %v, want 0.0286", got)
		}
	})

	t.Run("A one-hour cache write costs twice the standard input price", func(t *testing.T) {
		if got := analysis.CallCost(analysis.Usage{CacheWrite1h: 1000}, haiku); !sameCost(got, 0.002) {
			t.Errorf("CallCost = %v, want 0.002", got)
		}
	})

	t.Run("a call costs twice the same tokens in a batch", func(t *testing.T) {
		u := analysis.Usage{Input: 1000, Output: 200, CacheWrite5m: 300, CacheWrite1h: 50, CacheRead: 700}
		if got, batch := analysis.CallCost(u, haiku), analysis.BatchCost(u, haiku); !sameCost(got, 2*batch) {
			t.Errorf("CallCost = %v, want twice BatchCost %v", got, batch)
		}
	})
}

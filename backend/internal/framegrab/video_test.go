package framegrab

import (
	"testing"

	"github.com/ghislain95/hippo/backend/internal/framegrab/framegrabtest"
)

// The videos of the tests are the fictional ones of backend/testdata/screen, made by its
// make-videos.sh; their defects are derived in code by framegrabtest (task 3.1).

func fixture(t testing.TB, name string) []byte { return framegrabtest.Fixture(t, name) }

func defects(t testing.TB, b []byte) map[string][]byte { return framegrabtest.Defects(t, b) }

func withMarkers(t testing.TB, b []byte) ([]byte, []string) { return framegrabtest.WithMarkers(t, b) }

func uniformSizes(t testing.TB, b []byte, count uint32, padded bool) []byte {
	return framegrabtest.UniformSizes(t, b, count, padded)
}

func compactSizes(t testing.TB, b []byte, n uint32) []byte {
	return framegrabtest.CompactSizes(t, b, n)
}

// TestTablesBound checks that the defects are built on the bound of the package.
func TestTablesBound(t *testing.T) {
	if framegrabtest.MaxTables != maxTables {
		t.Errorf("framegrabtest.MaxTables = %d, want %d", framegrabtest.MaxTables, maxTables)
	}
}

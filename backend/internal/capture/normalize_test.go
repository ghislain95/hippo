package capture_test

import (
	"encoding/json"
	"os"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/capture"
)

// TestNormalize reads the cases of testdata/normalize.json, which the app's own normalisation
// passes too (news-keep design D6).
func TestNormalize(t *testing.T) {
	raw, err := os.ReadFile("testdata/normalize.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct{ Name, In, Want string }
	if err := json.Unmarshal(raw, &cases); err != nil {
		t.Fatal(err)
	}
	if len(cases) < 48 {
		t.Fatalf("%d cases read, want at least 48", len(cases))
	}
	for _, tc := range cases {
		t.Run(tc.Name, func(t *testing.T) {
			if got := capture.Normalize(tc.In); got != tc.Want {
				t.Errorf("Normalize(%q) = %q, want %q", tc.In, got, tc.Want)
			}
		})
	}
}

func TestNormalizeKeepsDifferences(t *testing.T) {
	first := capture.Normalize("https://example.com/a")
	for _, other := range []string{
		"http://example.com/a", "https://www.example.com/a", "https://example.com:443/a",
		"https://example.com/A", "https://example.com/a?id=4",
	} {
		if got := capture.Normalize(other); got == first {
			t.Errorf("Normalize(%q) = %q, the same as https://example.com/a", other, got)
		}
	}
}

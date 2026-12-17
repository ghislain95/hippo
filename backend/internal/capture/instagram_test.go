package capture_test

import (
	"encoding/json"
	"net/url"
	"os"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/capture"
)

// TestInstagramPostOf reads the cases of testdata/instagram.json, which the app's own recognition
// passes too (reel-voice design D16). An address that does not parse names no reel nor post.
func TestInstagramPostOf(t *testing.T) {
	raw, err := os.ReadFile("testdata/instagram.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Name, In string
		Want     *capture.InstagramPost // nil when the address names no reel nor post
	}
	if err := json.Unmarshal(raw, &cases); err != nil {
		t.Fatal(err)
	}
	if len(cases) < 51 {
		t.Fatalf("%d cases read, want at least 51", len(cases))
	}
	for _, tc := range cases {
		t.Run(tc.Name, func(t *testing.T) {
			var want capture.InstagramPost
			if tc.Want != nil {
				want = *tc.Want
			}
			var got capture.InstagramPost
			ok := false
			if u, err := url.Parse(tc.In); err == nil {
				got, ok = capture.InstagramPostOf(u.Hostname(), u.Path)
			}
			if ok != (tc.Want != nil) || got != want {
				t.Errorf("InstagramPostOf(%s) = %+v, %v; want %+v", tc.In, got, ok, want)
			}
		})
	}
}

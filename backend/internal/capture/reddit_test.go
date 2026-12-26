package capture_test

import (
	"encoding/json"
	"net/url"
	"os"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/capture"
)

// TestRedditPostOf reads the cases of testdata/reddit.json (reddit-posts design D1). An address that does
// not parse names no post.
func TestRedditPostOf(t *testing.T) {
	raw, err := os.ReadFile("testdata/reddit.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Name, In string
		Want     *capture.RedditPost // nil when the address names no post
	}
	if err := json.Unmarshal(raw, &cases); err != nil {
		t.Fatal(err)
	}
	if len(cases) < 25 {
		t.Fatalf("%d cases read, want at least 25", len(cases))
	}
	for _, tc := range cases {
		t.Run(tc.Name, func(t *testing.T) {
			var want capture.RedditPost
			if tc.Want != nil {
				want = *tc.Want
			}
			got, ok := redditPostAt(tc.In)
			if ok != (tc.Want != nil) || got != want {
				t.Errorf("RedditPostOf(%s) = %+v, %v; want %+v", tc.In, got, ok, want)
			}
		})
	}
}

func redditPostAt(rawURL string) (capture.RedditPost, bool) {
	u, err := url.Parse(rawURL)
	if err != nil {
		return capture.RedditPost{}, false
	}
	return capture.RedditPostOf(u.Hostname(), u.Path)
}

// TestRedditShortTitle covers the short title of an address: anyone can write one.
func TestRedditShortTitle(t *testing.T) {
	for _, tc := range []struct{ name, slug, want string }{
		{"control characters go", "a%00_b%1Bc%7F", "A bc"},
		{"characters that turn or hide the text go", "%E2%80%AEtxet_%E2%80%8Blive", "Txet live"},
		{"invalid bytes go", "caf%FF%C3_noir", "Caf noir"},
		{"spaces of any kind and underscores become one space", "_a%20%20_%09b%C2%A0c_", "A b c"},
		{"a title that starts with a digit keeps its case", "10_tips_for_SQLite", "10 tips for SQLite"},
		{"200 characters are kept", strings.Repeat("é", 200), "É" + strings.Repeat("é", 199)},
		{"the 201st goes", strings.Repeat("é", 201), "É" + strings.Repeat("é", 199)},
		{"no space is left where it is cut", strings.Repeat("a", 199) + "_b", "A" + strings.Repeat("a", 198)},
		{"digits are a title", "2026", "2026"},
		{"no letter nor digit is none", "%E2%80%A6-!", ""},
		{"no letter nor digit in what is kept is none", strings.Repeat("-", 200) + "a", ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got, ok := redditPostAt("https://www.reddit.com/r/example/comments/abc123/" + tc.slug + "/")
			if want := (capture.RedditPost{Place: "r/example", Title: tc.want}); !ok || got != want {
				t.Errorf("post = %+v, %v; want %+v", got, ok, want)
			}
		})
	}
}

// TestIsProvisionalTitle covers the titles Hippo wrote itself: the one of the address, and the host that
// the posts of Reddit captured before RG-154 have.
func TestIsProvisionalTitle(t *testing.T) {
	const long, short = "https://www.reddit.com/r/example/comments/abc123/tuning_sqlite/", "https://www.reddit.com/r/example/s/AbCdEf1234"
	for _, tc := range []struct {
		name, url, title string
		want             bool
	}{
		{"the host of a page", "https://Blog.Example.com:8443/a", "blog.example.com", true},
		{"the title of a page", "https://blog.example.com/a", "Un titre", false},
		{"the short title of a post", long, "Tuning sqlite", true},
		{"the community of a post without short title", short, "Publication dans r/example", true},
		{"the profile of a post without short title", "https://www.reddit.com/u/example/s/AbCdEf1234", "Publication de u/example", true},
		{"a post that says no place", "https://redd.it/abc123", "Publication Reddit", true},
		{"the host of a post", long, "www.reddit.com", true},
		{"the host of a short address", short, "www.reddit.com", true},
		{"the title of a redirect", short, "Tuning sqlite", false},
		{"the title of an edition", long, "Un titre d'édition", false},
		{"no title", long, "", false},
		{"no web address", "mailto:someone@example.com", "example.com", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := capture.IsProvisionalTitle(tc.url, tc.title); got != tc.want {
				t.Errorf("IsProvisionalTitle(%s, %q) = %v, want %v", tc.url, tc.title, got, tc.want)
			}
		})
	}
}

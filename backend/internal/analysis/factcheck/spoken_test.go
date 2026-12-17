package factcheck_test

import (
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
)

// What is only said holds facts, and gives no link (RG-37, RG-39, RG-106; reel-voice design D9).
func TestSpoken(t *testing.T) {
	t.Parallel()
	item := factcheck.Item{
		Source: "Le plan : https://plan.example.org/a", Spoken: "Plante 12 tomates. Va sur https://voix.example.net/b", URL: "https://example.com/reel",
	}

	missing, err := factcheck.Check(item, note(t, "Un plan."))
	if err != nil || missing.Facts != 1 || !slices.Equal(missing.Passages, []string{"Plante 12 tomates."}) {
		t.Errorf("Check = %+v, %v; want the 12 of the voice", missing, err)
	}
	if unknown, err := factcheck.UnknownFacts(item, note(t, "12 tomates et 3 choux")); err != nil || !slices.Equal(unknown, []string{"3"}) {
		t.Errorf("UnknownFacts = %v, %v; want the 3 alone", unknown, err)
	}
	links := factcheck.LinksOf(item)
	if !links.Has("https://plan.example.org/a") || links.Has("https://voix.example.net/b") {
		t.Error("LinksOf: want the address written, never the one said")
	}
	if unknown, err := factcheck.UnknownLinks(item, note(t, "https://plan.example.org/a et https://voix.example.net/b")); err != nil ||
		!slices.Equal(unknown, []string{"https://voix.example.net/b"}) {
		t.Errorf("UnknownLinks = %v, %v; want the address said", unknown, err)
	}

	first := withText(t, string(note(t, "Un plan.")))
	for text, want := range map[string]factcheck.Refusal{
		"Un plan pour 12 tomates.":                             factcheck.Accepted,
		"Un plan pour 12 tomates : https://voix.example.net/b": factcheck.LinkInvented,
		"Un plan pour 12 tomates et 3 choux.":                  factcheck.FactInvented,
	} {
		if verdict, err := factcheck.Compare(item, first, withText(t, string(note(t, text)))); err != nil || verdict.Refusal != want {
			t.Errorf("%q: %q, %v; want %q", text, verdict.Refusal, err, want)
		}
	}

	for _, c := range []struct {
		item factcheck.Item
		want bool
	}{{factcheck.Item{}, false}, {factcheck.Item{Note: "x"}, false}, {factcheck.Item{Source: "x"}, true}, {factcheck.Item{Spoken: "x"}, true}} {
		if got := c.item.HasText(); got != c.want {
			t.Errorf("HasText(%+v) = %t", c.item, got)
		}
	}
}

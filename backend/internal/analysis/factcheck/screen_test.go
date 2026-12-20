package factcheck_test

import (
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
)

// What is written on the screen of a reel holds facts, and gives no link (RG-37, RG-39, RG-107;
// reel-images design D9). What it shows is never an Item's: the caller leaves it out.
func TestScreen(t *testing.T) {
	t.Parallel()
	item := factcheck.Item{
		Source: "Le plan : https://plan.example.org/a", Spoken: "Plante 12 tomates.",
		Screen: "$ trier --keep-originals\nVa sur https://ecran.example.net/b", URL: "https://example.com/reel",
	}

	missing, err := factcheck.Check(item, note(t, "Un plan pour 12 tomates."))
	if err != nil || missing.Facts != 1 || !slices.Equal(missing.Passages, []string{"$ trier --keep-originals"}) {
		t.Errorf("Check = %+v, %v; want the option written on screen", missing, err)
	}
	if unknown, err := factcheck.UnknownFacts(item, note(t, "12 tomates, --keep-originals et 3 choux")); err != nil || !slices.Equal(unknown, []string{"3"}) {
		t.Errorf("UnknownFacts = %v, %v; want the 3 alone", unknown, err)
	}
	links := factcheck.LinksOf(item)
	if !links.Has("https://plan.example.org/a") || links.Has("https://ecran.example.net/b") {
		t.Error("LinksOf: want the address of the caption, never the one read on screen")
	}
	if unknown, err := factcheck.UnknownLinks(item, note(t, "https://plan.example.org/a et https://ecran.example.net/b")); err != nil ||
		!slices.Equal(unknown, []string{"https://ecran.example.net/b"}) {
		t.Errorf("UnknownLinks = %v, %v; want the address read on screen", unknown, err)
	}
	if !(factcheck.Item{Screen: "x"}).HasText() {
		t.Error("HasText: a screen text alone is a text to compare with")
	}
}

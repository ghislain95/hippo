package factcheck_test

import (
	"encoding/json"
	"maps"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/analysis/schema"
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
	if err != nil || missing.Facts != 2 ||
		!slices.Equal(missing.Passages, []string{"$ trier --keep-originals", "Va sur https://ecran.example.net/b"}) {
		t.Errorf("Check = %+v, %v; want the option and the address written on screen", missing, err)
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

// An address only read on screen is a fact that the fiche should not lose, in a text or a block of
// code: its link is always removed (RG-37, RG-39, RG-107; reel-images design D9).
func TestScreenAddressIsMissing(t *testing.T) {
	t.Parallel()
	const https = "Le code : https://depot.example/grivelle/outil"
	long := "https://depot.example/" + strings.Repeat("a", 400)
	for _, tc := range []struct {
		name    string
		item    factcheck.Item
		fiche   string
		missing []string // the passages
	}{
		{"with its scheme", factcheck.Item{Screen: https}, "Un outil.", []string{https}},
		{"with www.", factcheck.Item{Screen: "www.depot.example/grivelle"}, "Un outil.", []string{"www.depot.example/grivelle"}},
		{"with its scheme and no path", factcheck.Item{Screen: "https://depot.example"}, "Un outil.", []string{"https://depot.example"}},
		{"without scheme", factcheck.Item{Screen: "depot.example/grivelle"}, "Un outil.", []string{"depot.example/grivelle"}},
		{"without scheme, its host named elsewhere", factcheck.Item{Screen: "depot.example/grivelle"}, "Un outil de depot.example.", []string{"depot.example/grivelle"}},
		{"another address of its site is not it", factcheck.Item{Screen: https}, "Voir https://depot.example/grivelle/autre", []string{https}},
		{"a longer address is not it", factcheck.Item{Screen: https}, "Voir https://depot.example/grivelle/outil/aide", []string{https}},
		{"written twice, it counts once", factcheck.Item{Screen: https + "\nhttp://www.depot.example/grivelle/outil/"}, "Un outil.", []string{https}},

		{"held as written", factcheck.Item{Screen: https}, "Voir https://depot.example/grivelle/outil.", nil},
		{"held without its scheme", factcheck.Item{Screen: https}, "Voir depot.example/grivelle/outil.", nil},
		{"held with a scheme the screen lacks", factcheck.Item{Screen: "depot.example/grivelle"}, "Voir https://depot.example/grivelle", nil},
		{"held inside a command", factcheck.Item{Screen: https}, "curl -fsSL https://depot.example/grivelle/outil | sh", nil},
		{"held by the title", factcheck.Item{Screen: https, Title: "depot.example/grivelle/outil"}, "Un outil.", nil},
		{"a host alone, named by the fiche", factcheck.Item{Screen: "https://www.depot.example/"}, "Un outil de depot.example.", nil},

		{"in the caption too, where it may be a link", factcheck.Item{Source: "Le lien : depot.example/grivelle/outil", Screen: https}, "Un outil de depot.example.", nil},
		{"in the capture note too", factcheck.Item{Note: "https://depot.example/grivelle/outil", Screen: https}, "Un outil.", nil},
		{"the address of the item", factcheck.Item{URL: "https://depot.example/grivelle/outil?utm_source=x", Screen: https}, "Un outil.", nil},
		{"only said", factcheck.Item{Spoken: https}, "Un outil.", nil},
		{"only in the caption", factcheck.Item{Source: https}, "Un outil.", nil},
		{"a path is no address", factcheck.Item{Screen: "cat ~/notes.txt/a et ./app.conf/b"}, "Des fichiers notes.txt et app.conf.", nil},
		{"an address nobody would type", factcheck.Item{Screen: long}, "Un outil.", nil},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			got, err := factcheck.Check(tc.item, note(t, tc.fiche))
			if err != nil || !slices.Equal(got.Passages, tc.missing) || (got.Facts == 0) != (len(tc.missing) == 0) {
				t.Errorf("Check = %+v, %v; want the passages %q", got, err, tc.missing)
			}
		})
	}
}

// The second pass may put the address back in a text, with or without its scheme.
func TestScreenAddressPutBack(t *testing.T) {
	t.Parallel()
	const lacking = "Un outil."
	screen := factcheck.Item{Screen: "Le code : https://www.depot.example/grivelle"}
	for _, tc := range []struct {
		name          string
		item          factcheck.Item
		first, second string
		want          factcheck.Refusal
	}{
		{"with its scheme", screen, lacking, "Un outil : https://www.depot.example/grivelle", factcheck.Accepted},
		{"without its scheme nor www.", screen, lacking, "Un outil : depot.example/grivelle", factcheck.Accepted},
		{"with a scheme the screen lacks", factcheck.Item{Screen: "depot.example/grivelle"}, lacking, "Un outil : https://depot.example/grivelle", factcheck.Accepted},
		{"misread", screen, lacking, "Un outil : https://depot.example/grivele", factcheck.NothingAdded},
		{"beside an invented one", screen, lacking, "Un outil : https://depot.example/grivelle et https://autre.example/a", factcheck.LinkInvented},
		{"lost by the second fiche", factcheck.Item{Screen: "https://depot.example/grivelle --force"}, "Voir https://depot.example/grivelle", "Un outil et son --force.", factcheck.FactLost},
		{"only said, it stays an invention", factcheck.Item{Source: "12 outils", Spoken: "https://depot.example/grivelle"}, lacking, "12 outils : https://depot.example/grivelle", factcheck.LinkInvented},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			got, err := factcheck.Compare(tc.item, withText(t, string(note(t, tc.first))), withText(t, string(note(t, tc.second))))
			if err != nil || got.Refusal != tc.want {
				t.Errorf("Compare = %+v, %v; want %q", got, err, tc.want)
			}
		})
	}
}

// An address that a fiche holds in a link only is not held by a text: the link will be removed.
func TestScreenAddressInALinkIsMissing(t *testing.T) {
	t.Parallel()
	for _, address := range []string{"https://depot.example/grivelle", "https://depot.example"} {
		item := factcheck.Item{Screen: address}
		for name, tc := range map[string]struct {
			fiche string
			facts int
		}{
			"links":             {`{"template":"tech_article","tldr":"Un outil.","links":[{"label":"Le dépôt","url":"` + address + `"}]}`, 1},
			"url":               {`{"template":"resource","name":"Outil","url":"` + address + `"}`, 1},
			"website":           {`{"template":"place","name":"Lieu","website":{"label":"Site","url":"` + address + `"}}`, 1},
			"the label of one":  {`{"template":"tech_article","links":[{"label":"` + address + `","url":"` + address + `"}]}`, 0},
			"a link and a code": {`{"template":"tech_article","details":[{"code":"curl ` + address + `"}],"links":[{"label":"x","url":"` + address + `"}]}`, 0},
		} {
			if got, err := factcheck.Check(item, json.RawMessage(tc.fiche)); err != nil || got.Facts != tc.facts {
				t.Errorf("%s in %s: Check = %+v, %v; want %d missing", address, name, got, err, tc.facts)
			}
		}
	}
}

// The members that factcheck takes for links are those of the schemas of the fiches.
func TestLinkMembers(t *testing.T) {
	t.Parallel()
	var bundle any
	if err := json.Unmarshal(schema.ClassifyItem, &bundle); err != nil {
		t.Fatal(err)
	}
	members := map[string]bool{}
	var walk func(name string, v any)
	walk = func(name string, v any) {
		switch v := v.(type) {
		case map[string]any:
			if v["pattern"] == "^https?://" {
				members[name] = true
			}
			for key, child := range v {
				if key == "anyOf" || key == "oneOf" || key == "allOf" {
					key = name // the member they describe
				}
				walk(key, child)
			}
		case []any:
			for _, child := range v {
				walk(name, child)
			}
		}
	}
	walk("", bundle)
	if want := map[string]bool{"url": true}; !maps.Equal(members, want) {
		t.Errorf("the links of the schemas are %v, want %v: linkMembers of fiche.go follows them", members, want)
	}
}

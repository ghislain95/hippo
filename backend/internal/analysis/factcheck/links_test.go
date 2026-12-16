package factcheck_test

import (
	"encoding/json"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
)

func TestLinks(t *testing.T) {
	t.Parallel()
	links := factcheck.LinksOf(factcheck.Item{
		Source: "Lire https://openjdk.org/jeps/491.\nÀ voir : GitHub.com/Orme/outil, www.outil.example/doc/ et\n" +
			"https://fr.example.org/wiki/Java_(langage), ou [le guide](http://guide.example.org/a?b=1#c). Version v2.example.io.",
		Note: "pour https://notes.example.org/x",
		URL:  "https://Blog.example.com/posts/1?ref=a",
	})
	for address, want := range map[string]bool{
		"https://openjdk.org/jeps/491":                   true,
		"http://www.openjdk.org/jeps/491/":               true,
		"https://openjdk.org/jeps":                       false,
		"https://openjdk.org/jeps/4911":                  false,
		"https://openjdk.org/jeps/49":                    false,
		"https://openjdk.org":                            false,
		"https://github.com/Orme/outil":                  true,
		"https://github.com/orme/outil":                  false, // a path has its case
		"https://github.com/Orme":                        false,
		"https://outil.example/doc":                      true,
		"https://fr.example.org/wiki/Java_(langage)":     true,
		"https://guide.example.org/a?b=1#c":              true,
		"https://guide.example.org/a":                    false,
		"https://notes.example.org/x":                    true,
		"https://blog.example.com/posts/1?ref=a":         true,
		"https://blog.example.com/":                      true,
		"https://blog.example.com/posts":                 false,
		"https://example.com":                            false,
		"https://v2.example.io":                          true,
		"https://example.io":                             false,
		"https://":                                       false,
		"":                                               false,
		"https://docs.example.net/virtual-threads/guide": false,
	} {
		if got := links.Has(address); got != want {
			t.Errorf("Has(%q) = %v, want %v", address, got, want)
		}
	}
	for _, noHost := range []string{"https:///docs", "https://#", "https://?q=1", "https://:80/docs", "https://www./docs"} {
		for _, item := range []factcheck.Item{{}, {Source: "Voir " + noHost + " ici"}, {URL: noHost}} {
			if factcheck.LinksOf(item).Has(noHost) {
				t.Errorf("Has(%q) is true for %+v, want an address without host unknown", noHost, item)
			}
		}
	}
	if none := factcheck.LinksOf(factcheck.Item{Source: "Un texte."}); none.Has("https://example.com") || none.Has("https://") {
		t.Error("a note without address has one")
	}
}

// TestSameAddress compares two writings of one address, held by the source, the capture note or the
// item itself, and the addresses that only look alike.
func TestSameAddress(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		name, held, address string
		source, own         bool // address is known when held is in the source, or is the item's own
	}{
		{"percent-encoded in the fiche", "https://fr.example.org/wiki/Café", "https://fr.example.org/wiki/Caf%C3%A9", true, true},
		{"percent-encoded in the source", "https://fr.example.org/wiki/Caf%c3%a9", "https://fr.example.org/wiki/Café", true, true},
		{"encoded parentheses", "https://fr.example.org/Java_(langage)", "https://fr.example.org/Java_%28langage%29", true, true},
		{"parentheses encoded in the source", "https://fr.example.org/Java_%28langage%29", "https://fr.example.org/Java_(langage)", true, true},
		{"an encoded slash is no slash", "https://e.example.org/a%2Fb", "https://e.example.org/a/b", false, false},
		{"a word cut before its accent", "https://fr.example.org/wiki/Café", "https://fr.example.org/wiki/Caf", false, false},
		{"a trailing slash on a bare address", "github.com/o/r/", "https://github.com/o/r", true, true},
		{"a longer name after a dot", "https://github.com/o/r.git", "https://github.com/o/r", false, false},
		{"a longer name after a dot, bare", "github.com/o/r.git", "https://github.com/o/r", false, false},
		{"tracking parameters", "https://example.com/p?utm_source=ios&igsh=abc", "https://example.com/p", false, true},
		{"a fragment", "https://example.com/p/#partie", "https://example.com/p", false, true},
		{"only a part of the tracking", "https://example.com/p?utm_source=ios#partie", "http://www.example.com/p?utm_source=ios", false, true},
		{"the other parameters in another order", "https://example.com/p?b=2&a=1&ref=x", "https://example.com/p?a=1&b=2", false, true},
		{"another parameter left out", "https://example.com/p?id=4&ref=x", "https://example.com/p", false, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			for where, item := range map[string]factcheck.Item{
				"source": {Source: "Voir " + tc.held + " ici"}, "note": {Note: tc.held}, "item": {URL: tc.held},
			} {
				want := tc.source
				if where == "item" {
					want = tc.own
				}
				if got := factcheck.LinksOf(item).Has(tc.address); got != want {
					t.Errorf("%s: Has(%q) = %v, want %v", where, tc.address, got, want)
				}
				fiche, err := json.Marshal(map[string]string{"tldr": "Voir " + tc.address})
				if err != nil {
					t.Fatal(err)
				}
				if unknown, err := factcheck.UnknownLinks(item, fiche); err != nil || (len(unknown) == 0) != want {
					t.Errorf("%s: UnknownLinks = %q, %v; want it known: %v", where, unknown, err, want)
				}
			}
		})
	}
}

func TestUnknownLinks(t *testing.T) {
	t.Parallel()
	item := factcheck.Item{Source: "Voir https://a.example.org/x et `curl http://localhost:8080`.", URL: "https://example.com/p"}
	fiche := `{"template":"tech_article","tldr":"Voir **https://a.example.org/x**, https://b.example.org/y. et https://b.example.org/y/","details":[` +
		`{"heading":"h","body":"b","code":[{"language":"bash","code":"curl http://localhost:8080\ncurl http://localhost:9090/z"}]}],` +
		`"links":[{"label":"l","url":"https://c.example.org/"}]}`
	got, err := factcheck.UnknownLinks(item, json.RawMessage(fiche))
	slices.Sort(got)
	if want := []string{"http://localhost:9090/z", "https://b.example.org/y", "https://c.example.org/"}; err != nil || !slices.Equal(got, want) {
		t.Errorf("UnknownLinks = %q, %v; want %q", got, err, want)
	}
	got, err = factcheck.UnknownLinks(item, json.RawMessage(`{"tldr":"Voir https:///docs, https://# et https://?q=1. Le préfixe https:// reste."}`))
	if want := []string{"https:///docs", "https://#", "https://?q=1"}; err != nil || !slices.Equal(got, want) {
		t.Errorf("UnknownLinks = %q, %v; want the addresses without host %q", got, err, want)
	}
	if _, err := factcheck.UnknownLinks(item, json.RawMessage(`[]`)); err == nil {
		t.Error("UnknownLinks read a fiche that is no object")
	}
}

func TestUnknownFacts(t *testing.T) {
	t.Parallel()
	item := factcheck.Item{Source: "Lot de 20 : 7,900 jobs, avec max_wait=30 et Java 21.", Title: "Un titre avec 42", Note: "Vu le 3 mars", URL: "https://example.com/a"}
	for _, tc := range []struct {
		name, text string
		want       []string
	}{
		{"nothing but the source", "Le lot de 20 donne 7 900 jobs, `max_wait` à 30.", nil},
		{"a number and an option", "Le lot de 25 va jusqu'à 8 200 avec --fast.", []string{"25", "8 200", "--fast"}},
		{"each once, in order", "De 25 à 12, puis 25.", []string{"25", "12"}},
		{"the note of the item is known", "Vu un 3.", nil},
		{"the title of the fiche proves nothing", "Il y en a 42.", []string{"42"}},
		{"a value given to a known key, both known", "Mettre `max_wait=20`.", nil},
		{"a value that is not known", "Mettre `max_wait=99`.", []string{"max_wait=99"}},
		{"the digits of a link are no fact", "Voir https://example.net/2031.", nil},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			got, err := factcheck.UnknownFacts(item, note(t, tc.text))
			if err != nil || !slices.Equal(got, tc.want) {
				t.Errorf("UnknownFacts = %q, %v; want %q", got, err, tc.want)
			}
		})
	}
	t.Run("the key of the template is no fact", func(t *testing.T) {
		t.Parallel()
		got, err := factcheck.UnknownFacts(item, json.RawMessage(`{"template":"tech_article","tldr":"Java 21."}`))
		if err != nil || len(got) != 0 {
			t.Errorf("UnknownFacts = %q, %v; want none", got, err)
		}
	})
	if _, err := factcheck.UnknownFacts(item, json.RawMessage(`[]`)); err == nil {
		t.Error("a fiche that is not an object was read")
	}
}

func TestRepeats(t *testing.T) {
	t.Parallel()
	const rest = `{"template":"tip","tip":"Lot de 20 : 7 900 jobs avec max_wait=30.","minutes":45,` +
		`"steps":["Lire https://docs.example.org/outil/guide, puis git.example.net/outil."],` +
		`"extra_sections":[{"heading":"h","body":"b","code":[{"language":"sql","code":"SELECT id\nFROM jobs\nLIMIT 10"}]}]}`
	for _, tc := range []struct {
		member string // the object of the borrowed member alone
		want   bool
	}{
		{`{"language":"fr"}`, true},
		{`{"summary":"Sans aucun fait."}`, true},
		{`{"summary":null}`, true},
		{`{"cook_minutes":45}`, true},
		{`{"summary":"7,900 jobs"}`, true},
		{`{"key_points":["Lot de 20",{"a":"max_wait"}]}`, true},
		{`{"summary":"Java 21"}`, true}, // the title
		{`{"summary":"8 200 jobs"}`, false},
		{`{"cook_minutes":8200}`, false},
		{`{"key_points":["Lot de 20",{"a":"--fast"}]}`, false},
		{`{"summary":"max_wait=20"}`, false},
		{`{"summary":`, false},

		// Addresses, with or without their scheme.
		{`{"summary":"Voir https://docs.example.org/outil/guide."}`, true},
		{`{"links":[{"label":"Guide","url":"http://www.docs.example.org/outil/guide/"}]}`, true},
		{`{"summary":"Voir docs.example.org/outil/guide."}`, true},
		{`{"url":"https://git.example.net/outil"}`, true},
		{`{"url":"git.example.net/outil"}`, true},
		{`{"url":"https://docs.example.org/outil"}`, false}, // a part of a longer one
		{`{"links":[{"label":"Autre","url":"https://example.net/promo"}]}`, false},
		{`{"summary":"Voir docs.example.org/outil/prix"}`, false},
		{`{"summary":"Sur example.net/promo"}`, false},
		{`{"summary":"Sur example.net"}`, false},
		{`{"summary":"Sur www.example.net"}`, false},
		{`{"summary":"Au 1/2 du lot, et/ou ailleurs."}`, false}, // 1 and 2 are figures

		// Code blocks: the same whole lines in one of the fiche.
		{`{"code":[{"language":"sql","code":"SELECT id\nFROM jobs"}]}`, true},
		{`{"code":"FROM jobs\n"}`, true},
		{`{"code":["FROM jobs"]}`, true},
		{`{"code":[{"language":"sql","code":"SELECT id FROM jobs"}]}`, false},
		{`{"code":"SELECT"}`, false},
		{`{"code":["FROM jobs","ls -la"]}`, false},
		{`{"details":[{"heading":"h","body":"b","code":[{"language":"bash","code":"ls -la"}]}]}`, false},
	} {
		if got := factcheck.Repeats("Java 21", json.RawMessage(rest), json.RawMessage(tc.member)); got != tc.want {
			t.Errorf("Repeats(%s) = %t, want %t", tc.member, got, tc.want)
		}
	}
	if factcheck.Repeats("https://example.net/a", json.RawMessage(rest), json.RawMessage(`{"url":"https://example.net/a"}`)) {
		t.Error("an address that only the title holds counts as one of the fiche")
	}
	if factcheck.Repeats("", json.RawMessage(`[]`), json.RawMessage(`{"language":"fr"}`)) {
		t.Error("a fiche that is not an object was read")
	}
}

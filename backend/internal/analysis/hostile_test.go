package analysis_test

import (
	"encoding/json"
	"fmt"
	"math/rand/v2"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/analysis/schema"
)

// The tests of this file feed the check of a fiche and the removal of its links with any text, as a
// page, a user or the AI may write: at night nothing recovers from a panic, and the same line would
// be read again after the restart.

// fragments are what the code under test looks for, whole and broken.
var fragments = []string{
	"https://", "http://", "HTTPS://", "://", ":///", "https:///docs", "https://#", "https://?q=1", "https://:80/", "//", "/", "www.", "WWW.",
	"example.com", "Example.COM", "github.com/o/r", ".git", "?utm_source=ios&igsh=abc", "?", "&", "=", "#", "#a", "@", "user:password@", ":8080",
	"%C3%A9", "%c3%a9", "%", "%2", "%zz", "%2F", "%00", "é", "É", "é", "İ", "ſ", "K", "\xff", "\xc3", "\x00", " ", " ", "…",
	" ", "\n", "\r\n", "\t", ".", ",", ";", ":", "!", "*", "_", "-", "--", "(", ")", "[", "]", "{", "}", "<", ">", "\"", "'", "`", "\\", "|",
	"7900", "7 900", "7,900.00", "1e9", "17.2", "3.5.7", "10k", "0", "½", "٣", "--max-surge", "-Xmx512m", "-Dfoo=bar", "a.b.c", "snake_case", "KEY=value",
	"5 min read", "4,7/5", "le 3 novembre 2026", "quatre-vingt-dix-sept", "1 h 30", "Étape 3 :", "null", "a", "mot",
}

// hostile is a text of up to most fragments.
func hostile(r *rand.Rand, most int) string {
	var b strings.Builder
	for range r.IntN(most + 1) {
		b.WriteString(fragments[r.IntN(len(fragments))])
	}
	return b.String()
}

// hostileFiche is a fiche of template holding text and address wherever a fiche may hold them.
func hostileFiche(t testing.TB, template, text, address string) json.RawMessage {
	t.Helper()
	link := map[string]any{"label": text, "url": address}
	raw, err := json.Marshal(map[string]any{
		"template": template, "tldr": text, "key_changes": []any{text, nil, 3}, "versions": text, "url": address, "website": link,
		"details": []any{map[string]any{"heading": text, "body": text, "code": []any{map[string]any{"language": "go", "code": text}}}},
		"links":   []any{link, link, address, nil},
	})
	if err != nil {
		t.Fatal(err)
	}
	return raw
}

// exercise runs every exported function of factcheck, and the removal of the links, on these texts,
// in fiches of each of templates.
func exercise(t testing.TB, v *schema.Validator, templates []string, source, title, note, url, first, second, address string) {
	t.Helper()
	item := factcheck.Item{Source: source, Screen: second + "\n" + address + " " + source, Title: title, Note: note, URL: url}
	links := factcheck.LinksOf(item)
	for _, a := range []string{address, "https://" + address, url, source} {
		links.Has(a)
	}
	for _, template := range templates {
		a, b := hostileFiche(t, template, first, address), hostileFiche(t, template, second, address)
		for _, fiche := range []json.RawMessage{a, json.RawMessage(first)} {
			_, _ = factcheck.Check(item, fiche)
			_, _ = factcheck.UnknownLinks(item, fiche)
			_, _, _ = v.RemoveLinks(fiche, links.Has)
		}
		factcheck.SaidBy(first, note, second)
		factcheck.StillSays(first, second, note)
		factcheck.BringsBack(first, item, title, second)
		factcheck.RequestOf(factcheck.RequestWeb, factcheck.RequestIn(note, source, title))
		factcheck.Asking{Note: note, Request: first, Sources: []string{source}, Read: []string{title}}.Allows(second)
		if line := factcheck.ShortLine(first, 20); utf8.RuneCountInString(line) > 20 || strings.ContainsAny(line, "\n\r") {
			t.Fatalf("ShortLine(%q) = %q", first, line)
		}
		_, _ = factcheck.Compare(item, factcheck.Fiche{JSON: a, SearchText: first}, factcheck.Fiche{JSON: b, SearchText: second})
	}
	kept, _, err := v.RemoveLinks(hostileFiche(t, "tech_article", first, address), links.Has)
	if err != nil || !json.Valid(kept) {
		t.Errorf("RemoveLinks = %q, %v; want a fiche", kept, err)
	}
}

// text is s, valid as a member of a fiche.
func text(s string) string { return strings.ToValidUTF8(s, "?") }

// everyTemplate are the templates with links, and one that the schema does not know.
var everyTemplate = []string{"tech_article", "resource", "place", "inconnu"}

func newSchema(t testing.TB) *schema.Validator {
	t.Helper()
	v, err := schema.Compile()
	if err != nil {
		t.Fatal(err)
	}
	return v
}

func TestHostileTexts(t *testing.T) {
	t.Parallel()
	v := newSchema(t)
	// A fixed seed: a failure plays again.
	r := rand.New(rand.NewPCG(37, 41)) //nolint:gosec // G404: the texts of a test
	for i := range 400 {
		args := [7]string{}
		for j := range args {
			args[j] = hostile(r, 8)
		}
		func() {
			defer func() {
				if p := recover(); p != nil {
					t.Fatalf("round %d: panic %v on %q", i, p, args)
				}
			}()
			exercise(t, v, everyTemplate, args[0], args[1], args[2], args[3], args[4], args[5], args[6])
		}()
	}
}

// TestHostileTextsAreBounded plays texts half as long as a content may be (RG-24), made of one fragment
// repeated: the worst case of a search that starts again at each place. It measures a time: it is not
// parallel (docs/dev/testing.md).
func TestHostileTextsAreBounded(t *testing.T) {
	v := newSchema(t)
	const length, bound = 60_000, 30 * time.Second // about 2 s each under -race; far more if the time were quadratic
	timed := func(name, source, url, first, second, address string) {
		start := time.Now()
		exercise(t, v, []string{"tech_article"}, source, "", "", url, first, second, address)
		took := time.Since(start)
		t.Logf("%q: %v", name, took)
		if took > bound {
			t.Errorf("%s: %v, want under %v", name, took, bound)
		}
	}
	for _, fragment := range []string{"https://a/", "a/", "www.", "%C3%A9", "https:///", "7,900 "} {
		long := strings.Repeat(fragment, length/len(fragment))
		answer := long[:len(long)/4]
		timed(fragment, long, "https://example.com/"+text(answer[:min(len(answer), 2000)]), answer, answer+" 7900", "https://a/"+answer+"b")
	}
	// As many distinct addresses as an answer may hold, each looked for in a source full of their host.
	var distinct strings.Builder
	for i := range 3000 {
		fmt.Fprintf(&distinct, "https://a/a/%d ", i)
	}
	timed("distinct addresses", strings.Repeat("a/a/", length/4), "", distinct.String(), distinct.String(), "https://a/b")
}

func FuzzHostileTexts(f *testing.F) {
	v := newSchema(f)
	f.Add("Voir https://example.com/a", "Titre", "note", "https://example.com/b?utm_source=x", "Voir https:///docs", "Voir https://#", "https://?q=1")
	f.Add("Caf%C3%A9 https://e.org/Café", "", "", "", `{"template":"note"}`, "", "https://e.org/Caf%C3%A9")
	f.Fuzz(func(t *testing.T, source, title, note, url, first, second, address string) {
		exercise(t, v, everyTemplate, source, title, note, url, first, second, address)
	})
}

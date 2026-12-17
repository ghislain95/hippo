package extraction_test

import (
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/extraction"
)

// TestParseFeedChannel covers what a feed says of itself (news-sources design D7, task 6.1).
func TestParseFeedChannel(t *testing.T) {
	t.Parallel()
	const item = `<item><title>Un titre</title><link>https://le-marais.example.com/a</link></item>`
	for _, c := range []struct {
		name, feed string
		want       extraction.FeedChannel
	}{
		{
			"RSS 2.0",
			`<?xml version="1.0"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel>
			<itunes:title>Autre nom</itunes:title><atom:link href="https://flux.example.com/feed" rel="self"/><image><title>Logo</title><link>https://image.example.com/</link></image>
			<title> Le  Marais &amp; ses oiseaux </title><link>https://le-marais.example.com/</link><language>fr-FR</language>` + item + `</channel></rss>`,
			extraction.FeedChannel{Name: "Le Marais & ses oiseaux", Link: "https://le-marais.example.com/", Language: "fr"},
		},
		{
			"RSS 1.0, its image beside the channel",
			`<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/">
			<channel rdf:about="https://octet.example.com/"><title>Octet</title><link>https://octet.example.com/</link><dc:language>EN</dc:language></channel>
			<image><title>Logo</title><link>https://image.example.com/</link></image>` + item + `</rdf:RDF>`,
			extraction.FeedChannel{Name: "Octet", Link: "https://octet.example.com/", Language: "en"},
		},
		{
			"Atom, its language on the root",
			`<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="de-AT"><title type="html">Der &lt;b&gt;Turm&lt;/b&gt;</title><link rel="self" href="https://turm.example.com/feed"/>
			<link href="https://turm.example.com/"/><entry><title>Ein Titel</title><link href="https://turm.example.com/a"/></entry></feed>`,
			extraction.FeedChannel{Name: "Der Turm", Link: "https://turm.example.com/", Language: "de"},
		},
		{
			"facts given after the entries",
			`<rss><channel>` + item + `<title>Le Marais</title><language>fr</language></channel></rss>`,
			extraction.FeedChannel{Name: "Le Marais", Language: "fr"},
		},
		{"nothing said", `<rss><channel>` + item + `</channel></rss>`, extraction.FeedChannel{}},
		{"a language that is not one", `<rss><channel><language>langue française</language>` + item + `</channel></rss>`, extraction.FeedChannel{}},
		{"the language of an RSS feed on its root", `<rss xml:lang="it"><channel>` + item + `</channel></rss>`, extraction.FeedChannel{Language: "it"}},
	} {
		t.Run(c.name, func(t *testing.T) {
			got, entries, err := extraction.ParseChannel([]byte(c.feed))
			if err != nil || got != c.want || len(entries) != 1 {
				t.Errorf("channel %+v, %d entries, %v; want %+v and one entry", got, len(entries), err, c.want)
			}
		})
	}

	t.Run("a hostile channel is cut, shown as text, and hides no entry", func(t *testing.T) {
		got, entries, err := extraction.ParseChannel([]byte(`<rss><channel><title>&lt;script&gt;alert(1)&lt;/script&gt;&lt;b&gt;` +
			strings.Repeat("Marais ", 100_000) + `</title>` + item + `</channel></rss>`))
		if err != nil || len(entries) != 1 {
			t.Fatalf("%d entries, %v; want one", len(entries), err)
		}
		if n := utf8.RuneCountInString(got.Name); n == 0 || n > extraction.MaxFeedName || strings.ContainsAny(got.Name, "<>") || strings.Contains(got.Name, "alert") {
			t.Errorf("name of %d characters %.80q, want plain text of %d at most", n, got.Name, extraction.MaxFeedName)
		}
	})

	t.Run("a title never closed hides no entry", func(t *testing.T) {
		_, entries, err := extraction.ParseChannel([]byte(`<rss><channel><title>Le Marais` + item + item + `</channel></rss>`))
		if err != nil || len(entries) != 2 {
			t.Errorf("%d entries, %v; want the two", len(entries), err)
		}
	})
}

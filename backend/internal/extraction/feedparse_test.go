package extraction_test

import (
	"fmt"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/extraction"
)

// The scenarios of openspec/changes/news-collect/specs/news-collection/spec.md that the parsing of
// a feed answers, on bytes (design D8). The feeds are fictional.

// utc is a date of the feeds of the tests.
func utc(month time.Month, day, hour, minute int) time.Time {
	return time.Date(2026, month, day, hour, minute, 0, 0, time.UTC)
}

// parseWhole parses a feed read whole, without error.
func parseWhole(t *testing.T, feed string) []extraction.FeedEntry {
	t.Helper()
	entries, complete, err := extraction.ParseFeed([]byte(feed))
	if err != nil || !complete {
		t.Fatalf("ParseFeed: complete %v, %v; want a complete feed", complete, err)
	}
	return entries
}

// wantEntries checks the entries of a feed, dates compared as instants.
func wantEntries(t *testing.T, got []extraction.FeedEntry, want ...extraction.FeedEntry) {
	t.Helper()
	if len(got) != len(want) {
		t.Fatalf("%d entries %+v, want %d", len(got), got, len(want))
	}
	for i, w := range want {
		g := got[i]
		if g.URL != w.URL || g.Title != w.Title || g.Summary != w.Summary || !g.PublishedAt.Equal(w.PublishedAt) {
			t.Errorf("entry %d = %+v, want %+v", i, g, w)
		}
	}
}

// rssItem is an RSS 2.0 feed of one item, holding elements beside a title, a link and a date.
func rssItem(elements string) string {
	return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>Le Marais</title>
		<item><title>Un titre</title><link>https://le-marais.example.com/a</link><pubDate>Tue, 15 Dec 2026 08:00:00 +0100</pubDate>` + elements + `</item></channel></rss>`
}

func TestParseFeed(t *testing.T) {
	t.Parallel()

	t.Run("An RSS 2.0 feed is read", func(t *testing.T) {
		wantEntries(t, parseWhole(t, `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
<channel>
  <title>Le Marais</title><link>https://le-marais.example.com/</link><description>Journal fictif.</description>
  <atom:link href="https://le-marais.example.com/feed" rel="self" type="application/rss+xml"/>
  <item>
    <title>La crue &amp; le pont</title>
    <atom:link href="https://le-marais.example.com/feed/crue" rel="self"/>
    <link>https://le-marais.example.com/crue?id=1&amp;page=2</link>
    <pubDate>Tue, 15 Dec 2026 08:30:00 +0100</pubDate>
    <description><![CDATA[<p>L'eau monte.</p>]]></description>
    <media:content url="https://le-marais.example.com/crue.jpg"><media:title>Une photo</media:title><media:description>Le pont.</media:description></media:content>
    <guid isPermaLink="false">crue-1</guid>
  </item>
  <item>
    <media:title>Une autre photo</media:title>
    <title><![CDATA[Le marché de Noël]]></title>
    <link> https://le-marais.example.com/marche </link>
    <description>Il ouvre samedi.</description>
    <pubDate>15 Dec 26 05:00 GMT</pubDate>
  </item>
</channel>
</rss>
`),
			extraction.FeedEntry{URL: "https://le-marais.example.com/crue?id=1&page=2", Title: "La crue & le pont", Summary: "L'eau monte.", PublishedAt: utc(12, 15, 7, 30)},
			extraction.FeedEntry{URL: "https://le-marais.example.com/marche", Title: "Le marché de Noël", Summary: "Il ouvre samedi.", PublishedAt: utc(12, 15, 5, 0)})
	})

	t.Run("An RSS 1.0 feed is read", func(t *testing.T) {
		wantEntries(t, parseWhole(t, `<?xml version="1.0" encoding="utf-8"?>
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel rdf:about="https://octet.example.com/"><title>Octet</title><link>https://octet.example.com/</link>
    <items><rdf:Seq><rdf:li rdf:resource="https://octet.example.com/a"/></rdf:Seq></items></channel>
  <item rdf:about="https://octet.example.com/a"><title>Un compilateur</title><link>https://octet.example.com/a</link>
    <description>Il est rapide.</description><dc:date>2026-12-15T06:15:00Z</dc:date></item>
  <item rdf:about="https://octet.example.com/b"><title>Un noyau</title><link>https://octet.example.com/b</link>
    <description>Il est petit.</description><dc:date>2026-12-15T06:15+02:00</dc:date></item>
</rdf:RDF>`),
			extraction.FeedEntry{URL: "https://octet.example.com/a", Title: "Un compilateur", Summary: "Il est rapide.", PublishedAt: utc(12, 15, 6, 15)},
			extraction.FeedEntry{URL: "https://octet.example.com/b", Title: "Un noyau", Summary: "Il est petit.", PublishedAt: utc(12, 15, 4, 15)})
	})

	t.Run("An Atom feed is read", func(t *testing.T) {
		wantEntries(t, parseWhole(t, `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Octet</title><link href="https://octet.example.com/"/><updated>2026-12-15T09:00:00Z</updated>
  <entry>
    <title type="html">Trois &amp;amp; quatre</title>
    <link rel="edit" href="https://octet.example.com/edit/1"/><link rel="alternate" type="text/html" href="https://octet.example.com/1"/>
    <published>2026-12-14T10:00:00.250Z</published><updated>2026-12-15T08:00:00Z</updated>
    <source><title>Un autre flux</title><updated>2020-01-01T00:00:00Z</updated></source>
    <summary type="xhtml"><div xmlns="http://www.w3.org/1999/xhtml"><p>Un <b>grand</b> jour &amp; une nuit.</p><p>La suite.</p></div></summary>
  </entry>
  <entry>
    <title>Le type &lt;T&gt; expliqué</title><link href="https://octet.example.com/2"/>
    <updated>2026-12-15T08:00:00+01:00</updated><summary>a &lt; b</summary>
  </entry>
</feed>`),
			extraction.FeedEntry{URL: "https://octet.example.com/1", Title: "Trois & quatre", Summary: "Un grand jour & une nuit. La suite.", PublishedAt: utc(12, 14, 10, 0).Add(250 * time.Millisecond)},
			extraction.FeedEntry{URL: "https://octet.example.com/2", Title: "Le type <T> expliqué", Summary: "a < b", PublishedAt: utc(12, 15, 7, 0)})
	})

	t.Run("A feed in another character set is read", func(t *testing.T) {
		feed := strings.Replace(rssItem(""), "Un titre", "L'\xe9t\xe9 \xe0 No\xebl", 1)
		entries := parseWhole(t, strings.Replace(feed, "UTF-8", "ISO-8859-1", 1))
		if len(entries) != 1 || entries[0].Title != "L'été à Noël" {
			t.Errorf("entries %+v, want the title with its accents", entries)
		}
	})

	t.Run("A publication date with a time zone name is read at the right time", func(t *testing.T) {
		const item = `<item><title>%s</title><link>https://le-marais.example.com/%d</link><pubDate>%s</pubDate></item>`
		dates := []struct {
			raw  string
			want time.Time // zero when unreadable
		}{
			{"Wed, 15 Jul 2026 08:00:00 CEST", utc(7, 15, 6, 0)},
			{"Tue, 15 Dec 2026 08:00:00 EST", utc(12, 15, 13, 0)},
			{"Tue, 15 Dec 2026 08:00:00 CET", utc(12, 15, 7, 0)},
			{"Wed, 15 Jul 2026 08:00:00 BST", utc(7, 15, 7, 0)},
			{"Wed, 15 Jul 2026 08:00:00 PDT", utc(7, 15, 15, 0)},
			{"Tue, 15 Dec 2026 08:00:00 UT", utc(12, 15, 8, 0)},
			{"Tue, 15 Dec 2026 08:00:00 Z", utc(12, 15, 8, 0)},
			{"15 Dec 2026 08:00:00 +01:00", utc(12, 15, 7, 0)},
			{"Tue, 15 Dec 2026 08:00:00 XYZ", time.Time{}},
			{"Tue, 15 Dec 2026 08:00:00", time.Time{}},
			{"2026-12-15T08:00:00", time.Time{}},
			{"hier", time.Time{}},
		}
		var items strings.Builder
		for i, d := range dates {
			fmt.Fprintf(&items, item, d.raw, i, d.raw)
		}
		entries := parseWhole(t, `<rss version="2.0"><channel>`+items.String()+`</channel></rss>`)
		if len(entries) != len(dates) {
			t.Fatalf("%d entries, want %d", len(entries), len(dates))
		}
		for i, d := range dates {
			if got := entries[i].PublishedAt; !got.Equal(d.want) || got.IsZero() != d.want.IsZero() {
				t.Errorf("%q is read as %v, want %v", d.raw, got, d.want)
			}
		}
	})

	t.Run("An HTML summary is kept as plain text", func(t *testing.T) {
		entries := parseWhole(t, rssItem(`<description><![CDATA[
			<p>Le <a href="https://example.com/x">pont&nbsp;neuf</a> r<b>ouv</b>re&#8239;: &laquo;&#160;enfin&#160;&raquo;.</p><ul><li>Un</li><li>Deux</li></ul>
			<img src="https://example.com/i.jpg" alt="Une image"><script>alert("non")</script><style>p { color: red }</style>
			<noscript><img src="https://example.com/i.jpg"></noscript><iframe src="https://example.com/v"/><b>caché</b></iframe>Trois<br>quatre.]]></description>`))
		if want := "Le pont neuf rouvre : « enfin ». Un Deux Trois quatre."; len(entries) != 1 || entries[0].Summary != want {
			t.Errorf("entries %+v, want the summary %q", entries, want)
		}
	})

	t.Run("A long summary is cut on a whole word", func(t *testing.T) {
		long := strings.Repeat("événement ", 500) // 5,000 characters
		entries := parseWhole(t, rssItem("<description>"+long+"</description>"))
		if len(entries) != 1 {
			t.Fatalf("%d entries, want 1", len(entries))
		}
		got := entries[0].Summary
		if n := utf8.RuneCountInString(got); n > 1000 || n < 900 || !strings.HasSuffix(got, " événement") {
			t.Errorf("a summary of %d characters ending in %q, want 1,000 at most and a whole word", n, got[len(got)-12:])
		}
	})

	t.Run("An entry without summary gives the beginning of its content", func(t *testing.T) {
		content := "<p>Premier paragraphe.</p><p>" + strings.Repeat("mot ", 400) + "</p>"
		for format, feed := range map[string]string{
			"RSS":                                rssItem("<content:encoded><![CDATA[" + content + "]]></content:encoded>"),
			"RSS, with a summary without a word": rssItem(`<description><![CDATA[<img src="i.jpg">]]></description><content:encoded><![CDATA[` + content + "]]></content:encoded>"),
			"Atom": `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Un titre</title><link href="https://octet.example.com/a"/>
				<updated>2026-12-15T07:00:00Z</updated><content type="html"><![CDATA[` + content + `]]></content></entry></feed>`,
		} {
			entries := parseWhole(t, feed)
			if len(entries) != 1 || !strings.HasPrefix(entries[0].Summary, "Premier paragraphe. mot mot") || utf8.RuneCountInString(entries[0].Summary) > 1000 {
				t.Errorf("%s: entries %+v, want the beginning of the content", format, entries)
			}
		}
	})

	t.Run("a summary is preferred to the content, wherever it stands", func(t *testing.T) {
		entries := parseWhole(t, rssItem("<content:encoded>Le contenu.</content:encoded><description>Le résumé.</description>"))
		if len(entries) != 1 || entries[0].Summary != "Le résumé." {
			t.Errorf("entries %+v, want the summary", entries)
		}
	})

	t.Run("a long title is cut on a whole word", func(t *testing.T) {
		entries := parseWhole(t, strings.Replace(rssItem(""), "Un titre", strings.Repeat("titre ", 100), 1))
		if n := utf8.RuneCountInString(entries[0].Title); n > 300 || n < 290 || !strings.HasSuffix(entries[0].Title, " titre") {
			t.Errorf("a title of %d characters %q, want 300 at most and a whole word", n, entries[0].Title)
		}
	})

	t.Run("an entry is returned with what it lacks", func(t *testing.T) {
		wantEntries(t, parseWhole(t, `<rss version="2.0"><channel><item><description>Seul.</description></item><item/></channel></rss>`),
			extraction.FeedEntry{Summary: "Seul."}, extraction.FeedEntry{})
	})

	t.Run("a feed is forgiven an unknown entity and a bare ampersand", func(t *testing.T) {
		entries := parseWhole(t, strings.Replace(rssItem(""), "Un titre", "Caf&eacute; & th&eacute;", 1))
		if entries[0].Title != "Café & thé" {
			t.Errorf("title %q, want Café & thé", entries[0].Title)
		}
	})
}

// TestParseDamagedFeed checks the feeds broken, cut or hostile.
func TestParseDamagedFeed(t *testing.T) {
	t.Parallel()
	const item = `<item><title>Titre %[1]d</title><link>https://le-marais.example.com/%[1]d</link><pubDate>Tue, 15 Dec 2026 08:00:00 +0100</pubDate><description>Texte.</description></item>`
	feed := func(n int) string {
		var b strings.Builder
		b.WriteString(`<rss version="2.0"><channel>`)
		for i := range n {
			fmt.Fprintf(&b, item, i)
		}
		return b.String()
	}
	for _, c := range []struct {
		name, feed string
		entries    int
	}{
		{"cut in the middle of an entry", feed(2) + `<item><title>Titre 3</title><link>https://le-ma`, 2},
		{"cut just after an entry", feed(2), 2},
		{"cut before any entry", `<rss version="2.0"><channel><title>Le Ma`, 0},
		{"an illegal character", feed(2) + "<item><title>\x01</title></item></channel></rss>", 2},
		{"a closing tag too many in an entry", feed(2) + `<item><title>Titre</title><link>https://le-marais.example.com/x</link></b><description>Perdu.</description></item></channel></rss>`, 2},
		{"an entry left open before another", feed(1) + `<item><title>Ouvert</title><link>https://le-marais.example.com/o</link><pubDate>Tue, 15 Dec 2026 08:00:00 +0100</pubDate>` +
			fmt.Sprintf(item, 1) + `</channel></rss>`, 2},
		{"the last entry left open", feed(2) + `<item><title>Ouvert</title><link>https://le-marais.example.com/o</link><pubDate>Tue, 15 Dec 2026 08:00:00 +0100</pubDate></channel></rss>`, 2},
		{"an entry with a namespace of its own left open", `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Titre 0</title></entry><entry><title>Titre 1</title></entry>
			<entry xmlns="http://www.w3.org/2005/Atom"><title>Ouvert</title></feed>`, 2},
		{"a title left open, which hides the link", feed(2) + `<item><title>Titre<link>https://le-marais.example.com/x</link></item></channel></rss>`, 3},
		{"a second character set", feed(2) + `<?xml version="1.0" encoding="ISO-8859-1"?><?xml version="1.0" encoding="ISO-8859-1"?>` + fmt.Sprintf(item, 2) + `</channel></rss>`, 2},
		{"more than 5,000 entries", feed(5001) + `</channel></rss>`, 5000},
		{"a tag over 256 KiB", feed(2) + `<item><a b="` + strings.Repeat("x", 256<<10) + `"/></item></channel></rss>`, 2},
		{"a tag over 256 KiB after a declared character set", `<?xml version="1.0" encoding="ISO-8859-1"?>` + feed(2) + `<a ` + strings.Repeat("b ", 128<<10) + `/></channel></rss>`, 2},
		{"a tag over 256 KiB after a text", feed(2) + "\n  <a " + strings.Repeat("b ", 128<<10) + "/></channel></rss>", 2},
		{"a second root", feed(2) + `</channel></rss><rss><channel>`, 2},
	} {
		t.Run("keeps the entries closed before the damage: "+c.name, func(t *testing.T) {
			entries, complete, err := extraction.ParseFeed([]byte(c.feed))
			if err != nil || complete || len(entries) != c.entries {
				t.Errorf("%d entries, complete %v, %v; want %d of a feed in part", len(entries), complete, err, c.entries)
			}
		})
	}
	for name, body := range map[string]string{
		"nothing":                     "",
		"spaces":                      " \n ",
		"text":                        "Bonjour",
		"JSON":                        `{"items": []}`,
		"a web page":                  `<!DOCTYPE html><html><head><title>Accueil</title></head><body><p>Bonjour<br></body></html>`,
		"another XML document":        `<?xml version="1.0"?><opml version="2.0"><body/></opml>`,
		"an unknown character set":    `<?xml version="1.0" encoding="x-inconnu"?><rss version="2.0"><channel/></rss>`,
		"a first tag over 256 KiB":    `<rss a="` + strings.Repeat("x", 256<<10) + `"><channel>` + fmt.Sprintf(item, 0) + `</channel></rss>`,
		"elements nested 101 deep":    `<rss>` + strings.Repeat("<a>", 100) + strings.Repeat("</a>", 100) + `</rss>`,
		"entries then a deep nesting": feed(2) + strings.Repeat("<a>", 100),
	} {
		t.Run("is not a feed: "+name, func(t *testing.T) {
			entries, _, err := extraction.ParseFeed([]byte(body))
			if err == nil || len(entries) != 0 {
				t.Errorf("%d entries, %v; want not a feed", len(entries), err)
			}
		})
	}
	t.Run("a feed of 5,000 entries is read whole", func(t *testing.T) {
		if entries := parseWhole(t, feed(5000)+`</channel></rss>`); len(entries) != 5000 {
			t.Errorf("%d entries, want 5,000", len(entries))
		}
	})
	t.Run("a text, a CDATA section, a comment and a tag just under the limit are read whole", func(t *testing.T) {
		long := strings.Repeat("mot ", 50_000) // 200,000 bytes
		entries := parseWhole(t, rssItem("<!--"+long+"--><a b=\""+strings.Repeat("x", 262_000)+"\"/><description>"+long+"</description><content:encoded><![CDATA["+long+"]]></content:encoded>"))
		if len(entries) != 1 || !strings.HasPrefix(entries[0].Summary, "mot mot") {
			t.Errorf("%d entries, want 1 with its summary", len(entries))
		}
	})
	t.Run("an image of 100 KB embedded in a tag is read past", func(t *testing.T) {
		image := "data:image/png;base64," + strings.Repeat("QUJD", 35_000) // 140,000 bytes once encoded
		entries := parseWhole(t, `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Un titre</title><link href="https://octet.example.com/a"/>
			<link rel="enclosure" href="`+image+`"/><updated>2026-12-15T07:00:00Z</updated>
			<content type="xhtml"><div xmlns="http://www.w3.org/1999/xhtml"><img src="`+image+`"/><p>Après l'image.</p></div></content></entry></feed>`)
		if len(entries) != 1 || entries[0].URL != "https://octet.example.com/a" || entries[0].Summary != "Après l'image." {
			t.Errorf("%d entries, want one with its link and the words after the image", len(entries))
		}
	})
	t.Run("an item of another namespace, or deeper, is part of the entry", func(t *testing.T) {
		entries := parseWhole(t, strings.Replace(rssItem(`<x:item xmlns:x="https://example.com/x"><x:title>Autre</x:title></x:item><liste><item><title>Profond</title></item></liste>
			<description>Le résumé.</description>`), "Un titre", "Le titre", 1))
		if len(entries) != 1 || entries[0].Title != "Le titre" || entries[0].Summary != "Le résumé." {
			t.Errorf("entries %+v, want one, whole", entries)
		}
	})
	t.Run("HTML left open in a summary written as is damages nothing", func(t *testing.T) {
		entries := parseWhole(t, rssItem(`<description>Un<br>deux.</description>`))
		if len(entries) != 1 || entries[0].Summary != "Un deux." {
			t.Errorf("entries %+v, want one with its summary", entries)
		}
	})
	t.Run("elements nested 100 deep are read", func(t *testing.T) {
		if _, complete, err := extraction.ParseFeed([]byte(`<rss>` + strings.Repeat("<a>", 99) + strings.Repeat("</a>", 99) + `</rss>`)); err != nil || !complete {
			t.Errorf("complete %v, %v; want read whole", complete, err)
		}
	})
}

// TestParseFeedMemory measures the heap of the test process: it is not parallel.
func TestParseFeedMemory(t *testing.T) {
	fill := func(start, repeated string) []byte {
		return []byte(start + strings.Repeat(repeated, (extraction.MaxFeedSize-len(start))/len(repeated)))
	}
	const rss = `<rss version="2.0"><channel>`
	var namespaces strings.Builder // 9 nested tags of just under 256 KiB, each declaring thousands of them
	for i := range 9 {
		namespaces.WriteString("<a")
		for j := range 14_500 {
			fmt.Fprintf(&namespaces, ` xmlns:p%d=""`, i*14_500+j)
		}
		namespaces.WriteString(">")
	}
	for _, c := range []struct {
		name string
		body []byte
		feed bool // it gives the entries of its beginning
	}{
		{"elements opened one inside the other", fill(rss, "<a>"), false},
		{"one tag full of attributes", fill(rss+"<a ", "b "), true},
		{"a tag full of attributes, its text in another character set", fill(`<?xml version="1.0" encoding="ISO-8859-1"?>`+rss+"<a ", "b "), true},
		{"empty entries", fill(rss, "<item/>"), true},
		{"character sets declared again and again", fill(rss, `<?xml version="1.0" encoding="ISO-8859-1"?>`), true},
		{"tags just under the limit", fill(rss, "<a "+strings.Repeat("b ", 131_000)+"/>"), true},
		{"nested tags full of namespaces", []byte(rss + namespaces.String()), true},
		{"one summary of very short words", []byte(rss + "<item><description>" + strings.Repeat("a ", 1_000_000) + "</description></item></channel></rss>"), true},
		{"one Atom title to escape", []byte(`<feed><entry><title><![CDATA[` + strings.Repeat("&", 2_000_000) + `]]></title></entry></feed>`), true},
	} {
		t.Run("the memory of a hostile feed is bounded: "+c.name, func(t *testing.T) {
			var err error
			peak := heapPeak(func() { _, _, err = extraction.ParseFeed(c.body) })
			t.Logf("peak of %.1f MiB", float64(peak)/(1<<20))
			if (err == nil) != c.feed {
				t.Errorf("ParseFeed: %v, want a feed %v", err, c.feed)
			}
			if peak > maxParsePeak {
				t.Errorf("peak of %d bytes, want %d at most", peak, maxParsePeak)
			}
		})
	}
}

// maxParsePeak bounds the heap the parsing of any feed of 2 MiB adds to the service: 39 MiB at
// most on 2026-12-15, 46 under the race detector, with room for a collection that comes late.
const maxParsePeak = 60 << 20

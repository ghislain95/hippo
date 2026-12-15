package extraction

import (
	"bytes"
	"encoding/xml"
	"errors"
	"io"
	"strings"
	"time"

	"golang.org/x/net/html"
)

const (
	// maxFeedTitle and maxFeedSummary are the longest title and summary kept of an entry, in
	// code points, cut on a whole word (news-collect design D8).
	maxFeedTitle   = 300
	maxFeedSummary = 1_000
	// maxFeedDepth is the largest number of elements open at once: the decoder holds a record of
	// each, so that 2 MiB of nested elements would hold about 45 MB.
	maxFeedDepth = 100
	// maxFeedEntries is the largest number of entries read: 2 MiB of empty ones would take
	// 100 MB. The longest feed of the starting list had 1,470 on 2026-12-15.
	maxFeedEntries = 5_000
	// maxFeedField is what is read of one title, summary or content, in bytes: its beginning is
	// all that is kept.
	maxFeedField = 128 << 10
)

// FeedEntry is an entry of a feed, as its site announced it.
type FeedEntry struct {
	URL, Title, Summary string    // plain text, "" when absent
	PublishedAt         time.Time // zero when absent or unreadable
}

// errNotFeed: the document is not RSS 2.0, RSS 1.0 nor Atom, has no readable beginning, or
// nests its elements beyond maxFeedDepth.
var errNotFeed = errors.New("not a feed")

// parseFeed reads the entries of a feed in RSS 2.0, RSS 1.0 or Atom, in the character set it
// declares. complete tells that it was read whole: a feed damaged, cut, longer than
// maxFeedEntries or with a tag longer than maxFeedTag gives the entries closed before that
// point, and an entry left open is dropped, the next ones still read. It runs in the service:
// it builds no tree, and its memory is bounded by the size of body, maxFeedDepth, maxFeedTag,
// maxFeedEntries and maxFeedField.
func parseFeed(body []byte) (entries []FeedEntry, complete bool, err error) {
	guard := newFeedGuard(body)
	dec := xml.NewDecoder(guard)
	dec.Strict = false // feeds hold bare ampersands and HTML entities
	dec.Entity = xml.HTMLEntity
	dec.CharsetReader = guard.decode

	var (
		p        feedParser
		offset   int64 // where the last token ended
		afterEnd bool  // it was a closing tag
	)
	for {
		guard.next()
		token, err := dec.Token()
		at := dec.InputOffset()
		if err != nil {
			switch {
			case p.root == "":
				return nil, false, errNotFeed
			case errors.Is(err, io.EOF):
				return p.entries, !p.damaged, nil
			}
			// The decoder also closes elements in the place of a tag that closes none of them, then
			// fails there.
			var syntax *xml.SyntaxError
			if errors.As(err, &syntax) && strings.HasPrefix(syntax.Msg, "unexpected end element") {
				p.dropClosedAt(at)
			}
			return p.entries, false, nil
		}
		_, ending := token.(xml.EndElement)
		switch token := token.(type) {
		case xml.StartElement:
			if p.depth == maxFeedDepth {
				return nil, false, errNotFeed
			}
			if p.depth == 0 {
				if p.root != "" {
					return p.entries, false, nil // a second document
				}
				if name := token.Name.Local; name != "rss" && name != "RDF" && name != "feed" {
					return nil, false, errNotFeed
				}
				p.root = token.Name.Local
			}
			p.depth++
			p.start(token)
			if p.entry != nil && len(p.entries) == maxFeedEntries {
				return p.entries, false, nil
			}
		case xml.EndElement:
			// Two elements closed by one tag: the decoder closed the first, left open, in the place
			// of the second. Inside a title or a summary, it is HTML written as is: nothing is lost.
			if afterEnd && at == offset && p.field == nil {
				p.damaged = true
				p.dropClosedAt(at)
			}
			p.end(token, at)
			p.depth--
		case xml.CharData:
			p.text(token)
		}
		offset, afterEnd = at, ending
	}
}

// feedParser collects the entries of a feed from its tokens.
type feedParser struct {
	root    string // the root element, "" before it
	depth   int    // the number of open elements
	entries []FeedEntry
	lastEnd int64 // where the last entry was closed
	damaged bool  // an element was left open

	entry      *rawEntry // the entry under way, nil outside
	entryDepth int
	entrySpace string // the namespace of the entry: the one of its own elements

	field      *string // what the element under way gives, nil when it is not collected
	fieldDepth int
	literal    bool // its text is text, not HTML: Atom says which
	buf        strings.Builder
}

// rawEntry is an entry as written in the feed. Title, summary and content are HTML.
type rawEntry struct {
	title, link, summary, content         string
	pubDate, dcDate, published, updatedAt string
}

// The namespaces of the modules read, and the prefixes the decoder leaves when a feed uses them
// undeclared.
const (
	dublinCoreSpace    = "http://purl.org/dc/elements/1.1/"
	contentModuleSpace = "http://purl.org/rss/1.0/modules/content/"
)

// start opens the element e, depth counting it.
func (p *feedParser) start(e xml.StartElement) {
	if p.field != nil {
		p.add("<" + e.Name.Local + ">") // XHTML written as is: read as HTML once closed
		return
	}
	child := p.entry != nil && p.depth == p.entryDepth+1
	isEntry := e.Name.Local == "item" || e.Name.Local == "entry"
	if isEntry && (p.entry == nil || child && e.Name.Space == p.entrySpace) {
		// Right inside another, the closing tag of the first is missing: that one is dropped.
		p.damaged = p.damaged || p.entry != nil
		p.entry, p.entryDepth, p.entrySpace = &rawEntry{}, p.depth, e.Name.Space
		return
	}
	if !child {
		return
	}
	dest := p.entry.element(e.Name, p.entrySpace)
	if dest == nil || *dest != "" {
		return
	}
	if p.root == "feed" && dest == &p.entry.link {
		if rel := attribute(e, "rel"); rel == "" || rel == "alternate" {
			*dest = strings.TrimSpace(attribute(e, "href"))
		}
		return
	}
	p.field, p.fieldDepth = dest, p.depth
	kind := attribute(e, "type")
	p.literal = p.root == "feed" && kind != "html" && kind != "text/html"
	p.buf.Reset()
}

// text adds the characters of the element under way.
func (p *feedParser) text(data []byte) {
	if p.field == nil {
		return
	}
	if room := max(0, maxFeedField-p.buf.Len()); len(data) > room {
		data = bytes.ToValidUTF8(data[:room], nil) // a character cut in two goes
	}
	if p.literal {
		p.add(html.EscapeString(string(data)))
		return
	}
	p.buf.Write(data)
}

// add adds markup to the field under way, unless it is full.
func (p *feedParser) add(markup string) {
	if p.buf.Len() < maxFeedField {
		p.buf.WriteString(markup)
	}
}

// end closes the element e at the offset at of the feed, depth still counting it.
func (p *feedParser) end(e xml.EndElement, at int64) {
	switch {
	case p.field != nil && p.depth == p.fieldDepth:
		*p.field = strings.TrimSpace(p.buf.String())
		p.field = nil
	case p.field != nil:
		p.add("</" + e.Name.Local + ">")
	case p.entry != nil && p.depth == p.entryDepth:
		p.entries = append(p.entries, p.entry.read())
		p.entry, p.lastEnd = nil, at
	}
}

// dropClosedAt drops the last entry when it was closed at the offset at: by the decoder, not by a
// tag of its own.
func (p *feedParser) dropClosedAt(at int64) {
	if n := len(p.entries); n > 0 && p.lastEnd == at {
		p.entries = p.entries[:n-1]
		p.lastEnd = 0 // the entry before was closed by its own tag
	}
}

// element is where the child name of an entry of the namespace space goes, nil when it is not
// read. The link of Atom inside an RSS entry, or the title of a picture, has another namespace.
func (e *rawEntry) element(name xml.Name, space string) *string {
	switch name.Space {
	case space:
		switch name.Local {
		case "title":
			return &e.title
		case "link":
			return &e.link
		case "description", "summary":
			return &e.summary
		case "content":
			return &e.content
		case "pubDate":
			return &e.pubDate
		case "published":
			return &e.published
		case "updated":
			return &e.updatedAt
		}
	case dublinCoreSpace, "dc":
		if name.Local == "date" {
			return &e.dcDate
		}
	case contentModuleSpace, "content":
		if name.Local == "encoded" {
			return &e.content
		}
	}
	return nil
}

// read gives the entry its plain form: its content stands for a summary that is absent or holds
// no word.
func (e *rawEntry) read() FeedEntry {
	return FeedEntry{
		URL:         e.link,
		Title:       plainText(e.title, maxFeedTitle),
		Summary:     firstOf(plainText(e.summary, maxFeedSummary), plainText(e.content, maxFeedSummary)),
		PublishedAt: feedDate(firstOf(e.pubDate, e.dcDate, e.published, e.updatedAt)),
	}
}

// attribute is the value of the attribute name, without namespace, of e, "" when absent.
func attribute(e xml.StartElement, name string) string {
	for _, attr := range e.Attr {
		if attr.Name.Space == "" && attr.Name.Local == name {
			return attr.Value
		}
	}
	return ""
}

// inlineTags are the HTML elements that do not separate the words around them.
var inlineTags = map[string]bool{
	"a": true, "abbr": true, "b": true, "bdi": true, "bdo": true, "cite": true, "code": true, "data": true, "del": true,
	"dfn": true, "em": true, "font": true, "i": true, "ins": true, "kbd": true, "mark": true, "q": true, "s": true,
	"samp": true, "small": true, "span": true, "strong": true, "sub": true, "sup": true, "time": true, "u": true,
	"var": true, "wbr": true,
}

// hiddenTags are the HTML elements whose content the tokenizer gives as one raw text that no
// reader sees.
var hiddenTags = map[string]bool{"script": true, "style": true, "noscript": true, "iframe": true, "noembed": true, "noframes": true}

// plainText is the text a reader would see of an HTML fragment, its white space collapsed, cut
// beyond limit code points on a whole word.
func plainText(fragment string, limit int) string {
	var b strings.Builder
	hidden := ""
	for z := html.NewTokenizer(strings.NewReader(fragment)); ; {
		kind := z.Next()
		switch kind {
		case html.ErrorToken: // the end of the fragment
			text, _ := cutAtWord(clean(b.String()), limit)
			return text
		case html.TextToken:
			if hidden == "" {
				b.Write(z.Text())
			}
		case html.StartTagToken, html.SelfClosingTagToken, html.EndTagToken:
			raw, _ := z.TagName()
			name := string(raw)
			if !inlineTags[name] {
				b.WriteByte(' ')
			}
			switch {
			case kind != html.EndTagToken && hiddenTags[name]: // self-closing too, as browsers do
				hidden = name
			case kind == html.EndTagToken && name == hidden:
				hidden = ""
			}
		}
	}
}

// zoneOffsets are the offsets of the time zone names read in a date: those of RFC 822 and the
// European ones. time.Parse reads a name it does not know as an offset of zero.
var zoneOffsets = map[string]string{
	"Z": "+0000", "UT": "+0000", "UTC": "+0000", "GMT": "+0000",
	"EST": "-0500", "EDT": "-0400", "CST": "-0600", "CDT": "-0500",
	"MST": "-0700", "MDT": "-0600", "PST": "-0800", "PDT": "-0700",
	"CET": "+0100", "CEST": "+0200", "BST": "+0100",
}

// feedDate reads a date of a feed in UTC, zero when it cannot be read or has no time zone: RFC
// 3339, as in Atom and Dublin Core, with or without seconds, or RFC 822, as in RSS, with or
// without its day name and its seconds, the year on two or four digits.
func feedDate(raw string) time.Time {
	for _, layout := range []string{time.RFC3339, "2006-01-02T15:04Z07:00"} {
		if date, err := time.Parse(layout, raw); err == nil {
			return date.UTC()
		}
	}
	if _, after, found := strings.Cut(raw, ","); found {
		raw = after // the day name, in any language
	}
	fields := strings.Fields(raw)
	if len(fields) == 0 {
		return time.Time{}
	}
	zone := &fields[len(fields)-1]
	if offset, known := zoneOffsets[strings.ToUpper(*zone)]; known {
		*zone = offset
	} else if strings.HasPrefix(*zone, "+") || strings.HasPrefix(*zone, "-") {
		*zone = strings.Replace(*zone, ":", "", 1)
	}
	raw = strings.Join(fields, " ")
	for _, layout := range []string{"2 Jan 2006 15:04:05 -0700", "2 Jan 2006 15:04 -0700", "2 Jan 06 15:04:05 -0700", "2 Jan 06 15:04 -0700"} {
		if date, err := time.Parse(layout, raw); err == nil {
			return date.UTC()
		}
	}
	return time.Time{}
}

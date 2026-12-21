package factcheck

import (
	"encoding/json"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/capture"
)

// Links are the addresses a fiche may cite (RG-37; haiku-5-5 design D12): those that the source and
// the capture note of its item hold, never what is only said (Item.Spoken) nor what is read on screen (Item.Screen), with or without their scheme, the address of the item, its
// tracking parameters and its fragment aside (RG-05), and the root of its site.
type Links struct {
	texts []linkText
	known keys
	page  string // the address of the item, as samePage gives it
}

// linkText is a text where addresses are looked for: percent-decoded, and again in lower case.
type linkText struct{ decoded, lower string }

// LinksOf returns the addresses the fiche of item may cite.
func LinksOf(item Item) Links {
	links := Links{known: keys{}, page: samePage(item.URL)}
	for _, text := range []string{item.Source, item.Note, item.URL} {
		links.addAll(text)
		decoded := decode(text)
		links.addAll(decoded) // a decoded parenthesis ends a link there, as it does in a fiche
		links.texts = append(links.texts, linkText{decoded: decoded, lower: asciiLower(decoded)})
	}
	links.known.add(links.page[:hostEnd(links.page)])
	return links
}

// addAll adds the links written in text.
func (l Links) addAll(text string) {
	for _, at := range linkSpans(text) {
		l.known.add(sameLink(text[at[0]:at[1]]))
	}
}

// Has tells whether address is one of l. An address without a host is none.
func (l Links) Has(address string) bool {
	link := sameLink(address)
	if link == "" || strings.IndexByte("/?#:", link[0]) >= 0 {
		return false
	}
	return l.known.has(link) || samePage(address) == l.page ||
		slices.ContainsFunc(l.texts, func(text linkText) bool { return text.holds(link) })
}

// missingFrom returns the links of text that l does not have, each once, as written but for the
// punctuation after them.
func (l Links) missingFrom(text string) []string {
	var missing []string
	seen := keys{"": {}} // only a scheme: no address
	for _, at := range linkSpans(text) {
		written := trimLink(text[at[0]:at[1]])
		link := sameLink(written)
		if !seen.has(link) && !l.Has(written) {
			missing = append(missing, written)
		}
		seen.add(link)
	}
	return missing
}

// bareAddress is an address without its scheme, told by its path: docs.example.org/a. A host alone is
// a dotted name, so a fact.
var bareAddress = regexp.MustCompile("(?i)\\b(?:[a-z0-9-]+\\.)+[a-z]{2,}(?::\\d+)?/[^\\s<>\"'`()\\[\\]{}|\\\\]*")

// UnknownLinks returns the addresses that a text, a code block or a link of fiche holds, and that
// item does not. An address written there without scheme nor « www. » is not looked for: nothing
// tells it from a file name or a package.
func UnknownLinks(item Item, fiche json.RawMessage) ([]string, error) {
	read, err := readFiche(fiche)
	if err != nil {
		return nil, err
	}
	return LinksOf(item).missingFrom(read.text), nil
}

// trimLink is link without the punctuation after it.
func trimLink(link string) string { return strings.TrimRight(link, ".,;:!?*_…") }

// sameLink is link without what two writings of it may differ by: the punctuation after it, its
// scheme, « www. », its final slash, the case of its host, its percent-encoding.
func sameLink(link string) string {
	link = trimLink(link)
	if scheme, rest, ok := strings.Cut(link, "://"); ok && (strings.EqualFold(scheme, "http") || strings.EqualFold(scheme, "https")) {
		link = rest
	}
	link = decode(strings.TrimSuffix(link, "/"))
	host := hostEnd(link)
	return strings.TrimPrefix(strings.ToLower(link[:host]), "www.") + link[host:]
}

// samePage is sameLink of a link whose tracking parameters and fragment do not count either: the key
// of deduplication of the captured links (RG-05).
func samePage(link string) string {
	link = trimLink(link)
	if !strings.Contains(link, "://") {
		link = "https://" + link
	}
	return sameLink(capture.Normalize(link))
}

// hostEnd is the end of the host of link, which has no scheme.
func hostEnd(link string) int {
	if i := strings.IndexAny(link, "/?#"); i >= 0 {
		return i
	}
	return len(link)
}

// holds tells whether t has link, as sameLink gives it and with a host, written with or without its
// scheme: « docs.example.org/a ». A part of a longer address is not the link. It finds what linkSpans
// cuts, an address with a parenthesis.
func (t linkText) holds(link string) bool {
	host, path := link[:hostEnd(link)], link[hostEnd(link):]
	if host == "" {
		return false
	}
	// The whole address is looked for, not its host alone, which a page may hold at every line.
	lower := host + asciiLower(path)
	for from := 0; ; {
		i := strings.Index(t.lower[from:], lower)
		if i < 0 {
			return false
		}
		start, end := from+i, from+i+len(lower)
		from = start + len(host)
		if t.startsAt(start) && t.decoded[from:end] == path && endsAddress(t.decoded[end:]) {
			return true
		}
	}
}

// startsAt tells whether an address may start at the offset i of t, after its scheme and « www. ».
func (t linkText) startsAt(i int) bool {
	before := strings.TrimSuffix(t.lower[:i], "www.")
	last, _ := utf8.DecodeLastRuneInString(before)
	return before == "" || strings.HasSuffix(before, "://") || !inAddress(last) && last != '.'
}

// endsAddress tells whether an address that stops where rest starts is whole, its final slash aside.
func endsAddress(rest string) bool {
	rest = strings.TrimPrefix(rest, "/")
	next, _ := utf8.DecodeRuneInString(rest)
	if after, dotted := strings.CutPrefix(rest, "."); dotted {
		next, _ = utf8.DecodeRuneInString(after)
		return !unicode.IsLetter(next) && !unicode.IsDigit(next)
	}
	return rest == "" || !inAddress(next)
}

// inAddress tells whether r goes on with an address rather than ends it.
func inAddress(r rune) bool {
	return unicode.IsLetter(r) || unicode.IsDigit(r) || strings.ContainsRune("-_/%?#=&~@", r)
}

// decode is text with its percent-encoded letters, digits, parentheses, « -._~ » and bytes over
// ASCII decoded, and its other escapes in upper case: none of them changes what an address means
// (RFC 3986, 6.2.2). An encoded slash stays encoded.
func decode(text string) string {
	if !strings.Contains(text, "%") {
		return text
	}
	var b strings.Builder
	for i := 0; i < len(text); i++ {
		code, err := byte(0), error(nil)
		if text[i] == '%' && i+2 < len(text) {
			var v uint64
			v, err = strconv.ParseUint(text[i+1:i+3], 16, 8)
			code = byte(v) //nolint:gosec // G115: two hexadecimal digits
		}
		switch {
		case text[i] != '%' || i+2 >= len(text) || err != nil:
			b.WriteByte(text[i])
			continue
		case isAlnum(code) || code >= utf8.RuneSelf || strings.IndexByte("()-._~", code) >= 0:
			b.WriteByte(code)
		default:
			b.WriteString(strings.ToUpper(text[i : i+3]))
		}
		i += 2
	}
	return b.String()
}

// asciiLower is text with its ASCII letters in lower case, its offsets unchanged.
func asciiLower(text string) string {
	lower := []byte(text)
	for i, b := range lower {
		if 'A' <= b && b <= 'Z' {
			lower[i] = b + 'a' - 'A'
		}
	}
	return string(lower)
}

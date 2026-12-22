// Package naming holds the normalisations of names: the form of a tag (RG-58), the normalised
// name of a category, its key for the match of a proposal (RG-54), the key of a content type the
// user creates (RG-57, content-type-create design D2), and the NFC form and the
// collision key of a file name of the Markdown export (RG-91, markdown-export design D3). All
// are pure functions. It is a leaf package, and the only importer of golang.org/x/text (depguard
// rule text-normalisation-only-in-naming).
package naming

import (
	"regexp"
	"strings"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

// MaxTagLength is the length of a tag at most, in runes (RG-58, tags.name CHECK).
const MaxTagLength = 40

// tagPattern is the form of a normalised tag (RG-58): lower-case unaccented letters and digits,
// in words joined by single dashes. The schema of the AI's envelope keeps its own copy.
var tagPattern = regexp.MustCompile(`^[a-z0-9]+(-[a-z0-9]+)*$`)

// IsTag tells whether s, a name already normalised by Tag, is a valid tag (RG-58): not empty,
// and nothing but lower-case unaccented letters, digits and dashes between them. « c++ » and
// « cœur » are not.
func IsTag(s string) bool { return tagPattern.MatchString(s) }

// CategoryKey returns the normalised name of a category (RG-54): lower case, accents removed,
// each run of white space collapsed into one space, edges trimmed. « Ménage » and « menage »
// have the same key; « Java & Spring » and « Java et Spring » do not.
func CategoryKey(name string) string {
	var b strings.Builder
	space := false
	for _, r := range unaccented(name) {
		if unicode.IsSpace(r) {
			space = true
			continue
		}
		if space && b.Len() > 0 {
			b.WriteByte(' ')
		}
		space = false
		b.WriteRune(r)
	}
	return b.String()
}

// Tag returns the normalised form of a tag (RG-58): lower case, accents removed, each run of
// white space, `_` and `-` replaced by one `-`, no `-` at either end, cut to MaxTagLength
// runes. Any other character is kept, so that the schema's pattern refuses it (`c++` makes the
// response invalid rather than becoming `c`). The result may be empty; the caller drops it.
func Tag(s string) string {
	runes := make([]rune, 0, len(s))
	dash := false
	for _, r := range unaccented(s) {
		if unicode.IsSpace(r) || r == '_' || r == '-' {
			dash = true
			continue
		}
		if dash && len(runes) > 0 {
			runes = append(runes, '-')
		}
		dash = false
		runes = append(runes, r)
	}
	if len(runes) > MaxTagLength {
		runes = runes[:MaxTagLength]
	}
	return strings.TrimRight(string(runes), "-")
}

// MaxTypeKeyLength is the length of the key of a content type at most (ContentTypeKey in
// api/openapi.yaml).
const MaxTypeKeyLength = 31

// typeKeyPrefix comes before a key its name alone does not give.
const typeKeyPrefix = "type_"

// TypeKey returns the key of a content type made from its name (RG-57, content-type-create design
// D2): lower case, accents removed, each run of other characters than unaccented letters and digits
// as one `_`, none at an edge, type_ before a key that would start with a digit or be shorter than
// two characters, cut to MaxTypeKeyLength. « Idée de cadeau » gives idee_de_cadeau, « 3D » type_3d,
// « 本 » type. The result is always a ContentTypeKey; whether another type holds it is for the store
// to tell.
func TypeKey(name string) string {
	var b strings.Builder
	gap := false
	for _, r := range unaccented(name) {
		if (r < 'a' || r > 'z') && (r < '0' || r > '9') {
			gap = true
			continue
		}
		if gap && b.Len() > 0 {
			b.WriteByte('_')
		}
		gap = false
		b.WriteRune(r)
	}
	key := b.String()
	if len(key) < 2 || key[0] <= '9' {
		key = typeKeyPrefix + key
	}
	return CutTypeKey(key, MaxTypeKeyLength)
}

// CutTypeKey returns key, of ASCII characters, cut to length characters, without a `_` at its end.
func CutTypeKey(key string, length int) string {
	return strings.TrimRight(key[:min(len(key), length)], "_")
}

// unaccented returns s lower-cased, without its combining marks: the canonical decomposition
// (NFD) splits « é » into « e » and its accent, which is dropped. A letter without a canonical
// decomposition (« œ », « ł ») is kept as it is.
func unaccented(s string) string {
	var b strings.Builder
	for _, r := range norm.NFD.String(s) {
		if unicode.Is(unicode.Mn, r) {
			continue
		}
		b.WriteRune(r)
	}
	return strings.ToLower(b.String())
}

// NFC returns s in Unicode normalisation form C, the form every name of the export is written
// in (markdown-export design D3): « Café » typed on two keyboards gives one name.
func NFC(s string) string { return norm.NFC.String(s) }

// FileKey returns the key two file names of one folder collide on when extracted (markdown-export
// design D3): NFC, then each rune folded by lower-casing its upper case, so that « Go » and « GO »,
// or the NFC and NFD forms of « Café », share a key, while a look-alike letter of another script
// does not. It approximates how APFS compares names; APFS's exact folding is unverified.
func FileKey(s string) string {
	var b strings.Builder
	for _, r := range NFC(s) {
		b.WriteRune(unicode.ToLower(unicode.ToUpper(r)))
	}
	return b.String()
}

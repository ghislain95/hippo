package factcheck

import (
	"encoding/json"
	"maps"
	"slices"
	"strings"
	"unicode/utf8"
)

// Fiche is a fiche to compare, with its search text (ADR-0007), as both are stored.
type Fiche struct {
	JSON       json.RawMessage
	SearchText string
}

// Refusal is why a second fiche does not replace the first one: a class, fit for a log line.
type Refusal string

// The refusals, in the order in which they are looked for (design D7, acceptance 1 to 4).
const (
	Accepted      Refusal = ""
	OtherTemplate Refusal = "other_template"
	NothingAdded  Refusal = "nothing_added"
	FactLost      Refusal = "fact_lost"
	FactInvented  Refusal = "fact_invented"
	LinkInvented  Refusal = "link_invented"
	ListShortened Refusal = "list_shortened"
	MemberEmptied Refusal = "member_emptied"
	CodeAltered   Refusal = "code_altered"
	TextShortened Refusal = "text_shortened"
)

// Verdict is the outcome of a comparison.
type Verdict struct {
	Refusal Refusal
	// Missing is the number of distinct facts that the second fiche still lacks.
	Missing int
}

// Compare tells whether second, a fiche completed from source, may replace first, the stored one
// (RG-39). It may when it has the same template, adds a missing fact, loses none that first held,
// invents none nor any link (RG-37), and shortens nothing. The stored title, which the replacement
// does not change, counts for both. The caller has validated second against its schema.
func Compare(item Item, first, second Fiche) (Verdict, error) {
	old, err := readFiche(first.JSON)
	if err != nil {
		return Verdict{}, err
	}
	completed, err := readFiche(second.JSON)
	if err != nil {
		return Verdict{}, err
	}
	facts, known := scan(item.Source)
	_, before := scan(item.Title + "\n" + old.text)
	written, after := scan(completed.text)
	_, stored := scan(item.Title)
	maps.Copy(after, stored)

	_, lacked := missing(item.Source, facts, before)
	left, lacks := missing(item.Source, facts, after)
	verdict := Verdict{Missing: left.Facts}
	switch {
	case old.members["template"] != completed.members["template"]:
		verdict.Refusal = OtherTemplate
	case !addsOne(lacked, lacks):
		verdict.Refusal = NothingAdded
	case slices.ContainsFunc(facts, func(f fact) bool { return before.holds(f) && !after.holds(f) }):
		verdict.Refusal = FactLost
	case invents(written, known, before):
		verdict.Refusal = FactInvented
	case inventsLink(item, old.text, completed.text):
		verdict.Refusal = LinkInvented
	default:
		verdict.Refusal = shortened(old, completed)
	}
	if verdict.Refusal == Accepted && utf8.RuneCountInString(second.SearchText) < utf8.RuneCountInString(first.SearchText) {
		verdict.Refusal = TextShortened
	}
	return verdict, nil
}

// addsOne tells whether one of the facts lacked by the first fiche is no longer lacked.
func addsOne(lacked, lacks keys) bool {
	for name := range lacked {
		if !lacks.has(name) {
			return true
		}
	}
	return false
}

// invents tells whether one of written, the facts of a completed fiche, comes neither from the
// source nor from the first fiche and its title. A value given to a key is no invention when both
// are known: « set max_connections to 200 » may become max_connections=200.
func invents(written []fact, source, first keys) bool {
	known := maps.Clone(source)
	maps.Copy(known, first)
	return slices.ContainsFunc(written, func(f fact) bool { return !known.holds(f) && !known.hasAll(f.pieces) })
}

// inventsLink tells whether the text of a completed fiche has a link that is neither in the source,
// with or without its scheme, nor in the first fiche, nor the link of the item.
func inventsLink(item Item, first, completed string) bool {
	known := keys{sameLink(item.URL): {}}
	for _, text := range []string{item.Source, first} {
		for _, at := range linkSpans(text) {
			known.add(sameLink(text[at[0]:at[1]]))
		}
	}
	for _, at := range linkSpans(completed) {
		link := sameLink(completed[at[0]:at[1]])
		if !known.has(link) && !holdsBareLink(item.Source, link) {
			return true
		}
		known.add(link) // looked for in the source once
	}
	return false
}

// sameLink is link without what two writings of it may differ by: the punctuation after it, its
// scheme, its final slash, the case of its host.
func sameLink(link string) string {
	link = strings.TrimRight(link, ".,;:!?*_\u2026")
	if scheme, rest, ok := strings.Cut(link, "://"); ok && (strings.EqualFold(scheme, "http") || strings.EqualFold(scheme, "https")) {
		link = rest
	}
	link = strings.TrimSuffix(link, "/")
	host := len(link)
	if i := strings.IndexByte(link, '/'); i >= 0 {
		host = i
	}
	return strings.ToLower(link[:host]) + link[host:]
}

// holdsBareLink tells whether source has link, as sameLink gives it, written without its scheme:
// « docs.example.org/a ». A part of a longer address is not the link.
func holdsBareLink(source, link string) bool {
	if link == "" {
		return true // only a scheme: no address
	}
	inAddress := func(b byte) bool { return isAlnum(b) || strings.IndexByte("-_/%?#=&~@", b) >= 0 }
	for from := 0; ; {
		i := strings.Index(source[from:], link)
		if i < 0 {
			return false
		}
		start, end := from+i, from+i+len(link)
		after := strings.TrimPrefix(source[end:min(len(source), end+3)], "/")
		startsHere := start == 0 || !inAddress(source[start-1]) && source[start-1] != '.'
		dotted := len(after) > 1 && after[0] == '.' && isAlnum(after[1])
		if startsHere && !dotted && (after == "" || !inAddress(after[0])) {
			return true
		}
		from = start + 1
	}
}

// shortened looks for what completed lacks of old besides its facts.
func shortened(old, completed ficheText) Refusal {
	for name, value := range old.members {
		if list, ok := value.([]any); ok {
			if now, _ := completed.members[name].([]any); len(now) < len(list) {
				return ListShortened
			}
		}
	}
	for name, value := range old.members {
		if isFilled(value) && !isFilled(completed.members[name]) {
			return MemberEmptied
		}
	}
	var blocks strings.Builder
	for _, code := range completed.code {
		blocks.WriteString(codeLines(code))
		blocks.WriteByte(0) // no block spans two
	}
	all := blocks.String()
	for _, code := range old.code {
		if !strings.Contains(all, codeLines(code)) {
			return CodeAltered
		}
	}
	return Accepted
}

// isFilled tells whether a top-level member holds something.
func isFilled(value any) bool {
	switch v := value.(type) {
	case nil:
		return false
	case string:
		return strings.TrimSpace(v) != ""
	case []any:
		return len(v) > 0
	case map[string]any:
		return len(v) > 0
	}
	return true
}

// codeLines returns the lines of a code block, each between line breaks, so that a block is found
// in another one by whole lines. The blank lines around it and the spaces at the end of a line do
// not count.
func codeLines(code string) string {
	lines := strings.Split(strings.Trim(code, "\r\n"), "\n")
	for i, line := range lines {
		lines[i] = strings.TrimRight(line, " \t\r")
	}
	return "\n" + strings.Join(lines, "\n") + "\n"
}

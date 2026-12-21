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
// does not change, counts for both. The caller has validated second against its schema, and removed
// its links that Links does not have: an address read on screen is then in its texts only.
func Compare(item Item, first, second Fiche) (Verdict, error) {
	old, err := readFiche(first.JSON)
	if err != nil {
		return Verdict{}, err
	}
	completed, err := readFiche(second.JSON)
	if err != nil {
		return Verdict{}, err
	}
	source, facts, known := item.readFacts()
	_, before := scan(item.Title + "\n" + old.text)
	before.holdAddresses(item.Title+"\n"+old.prose, facts)
	written, after := scan(completed.text)
	_, stored := scan(item.Title)
	maps.Copy(after, stored)
	after.holdAddresses(item.Title+"\n"+completed.prose, facts)

	_, lacked := missing(source, facts, before)
	left, lacks := missing(source, facts, after)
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
// source nor from the first fiche and its title.
func invents(written []fact, source, first keys) bool {
	known := maps.Clone(source)
	maps.Copy(known, first)
	return slices.ContainsFunc(written, func(f fact) bool { return !isKnown(f, known) })
}

// isKnown tells whether a text whose keys are known may have given f. A value given to a key is no
// invention when both are known: « set max_connections to 200 » may become max_connections=200.
func isKnown(f fact, known keys) bool { return known.holds(f) || known.hasAll(f.pieces) }

// inventsLink tells whether the text of a completed fiche has a link that neither item nor the
// first fiche has. A text may hold an address read on screen, which a link may not.
func inventsLink(item Item, first, completed string) bool {
	item.Note += "\n" + item.Screen
	links := LinksOf(item)
	links.addAll(first)
	return len(links.missingFrom(completed)) > 0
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
	if !holdsCode(codeText(completed.code), old.code) {
		return CodeAltered
	}
	return Accepted
}

// codeText is blocks as one text, for holdsCode.
func codeText(blocks []string) string {
	var all strings.Builder
	for _, code := range blocks {
		all.WriteString(codeLines(code))
		all.WriteByte(0) // no block spans two
	}
	return all.String()
}

// holdsCode tells whether each of blocks is in one block of all, a codeText, by whole lines.
func holdsCode(all string, blocks []string) bool {
	return !slices.ContainsFunc(blocks, func(code string) bool { return !strings.Contains(all, codeLines(code)) })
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

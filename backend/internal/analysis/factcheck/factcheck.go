// Package factcheck looks, without AI, for the facts of a source that a fiche lost (RG-39, RG-41;
// haiku-5-5 design D6), and tells whether a completed fiche may replace the first one (design D7).
// It is pure: no I/O, no log; of internal/capture it only uses the normalisation of a URL (RG-05). Its results quote the source: the caller never logs a passage, only
// the counts and the class of a refusal (ADR-0027).
//
// A fact is a number (a version included) or a code-like word: an option (--option, -Xmx512m), a
// dotted name (a.b.c), a snake_case name or KEY=value. Two writings of one fact compare equal: French and
// English separators, a number in words, « 1 h 30 » and 90 minutes, KEY=value and « KEY = value ».
//
// Blind spots, accepted by the design: a lost idea without figure nor code-like word, a lost small
// number that the fiche holds elsewhere (« un » and « une » hold 1), a figure kept but tied to the
// wrong thing. Nor are facts: the digits inside a name (S3, sha256, p99), a link except its port,
// and a word of more than 80 bytes. A link is compared whole, by Compare only.
package factcheck

import (
	"encoding/json"
	"slices"
	"strings"
)

// Bounds of the missing passages (design D6).
const (
	MaxPassages      = 40
	MaxPassageLength = 300 // in characters
)

// Item is the item whose fiche is checked.
type Item struct {
	// Source is the content alone: the extracted content of a link or the text of a note, never the
	// capture note nor the site.
	Source string
	// Title is the stored title: it holds facts as the fiche does.
	Title string
	// URL is the link of the item as the AI got it, empty for a note, and Note the capture note of a
	// link. They hold no fact: they only tell which links a fiche may cite (Links).
	URL, Note string
}

// Missing is what a fiche lacks of its source.
type Missing struct {
	// Facts is the number of distinct missing facts, beyond the bounds of Passages too.
	Facts int
	// Passages are the extracts of the source that hold them, in its order: one per sentence or
	// line, cut around the fact when it is longer than MaxPassageLength.
	Passages []string
}

// Check returns the facts of the source that neither the title nor any string or number of the
// fiche holds. Whether an item is to be checked (its kind, content_ok) is the
// caller's decision.
func Check(item Item, fiche json.RawMessage) (Missing, error) {
	read, err := readFiche(fiche)
	if err != nil {
		return Missing{}, err
	}
	facts, _ := scan(item.Source)
	_, held := scan(item.Title + "\n" + read.text)
	found, _ := missing(item.Source, facts, held)
	return found, nil
}

// UnknownFacts returns the facts of the texts of fiche that item does not hold, its title aside, each
// once, as written and in their order. It is for a reader, not a check: a duration converted or a sum
// is none of the source, and may be right. The key of the template is no fact.
func UnknownFacts(item Item, fiche json.RawMessage) ([]string, error) {
	read, err := readFiche(fiche)
	if err != nil {
		return nil, err
	}
	written, _ := scan(read.text)
	template, _ := read.members["template"].(string)
	_, known := scan(strings.Join([]string{item.Source, item.Note, item.URL, template}, "\n"))
	var unknown []string
	seen := keys{}
	covered := 0 // end of the last one: the 99 of max_wait=99 is no other fact
	for _, f := range written {
		if f.end <= covered || seen.has(f.any[0]) || isKnown(f, known) {
			continue
		}
		seen.add(f.any[0])
		covered = f.end
		unknown = append(unknown, strings.ToValidUTF8(read.text[f.start:f.end], "�"))
	}
	return unknown, nil
}

// Repeats tells whether a fiche loses nothing without borrowed, the object of one member that stands
// beside those of rest (RG-35, free-sections design D11): its facts are all in rest or in title, its
// addresses and its code blocks all in rest. What cannot be read repeats nothing.
func Repeats(title string, rest, borrowed json.RawMessage) bool {
	fiche, err := readFiche(rest)
	if err != nil {
		return false
	}
	added, err := readFiche(borrowed)
	if err != nil {
		return false
	}
	facts, _ := scan(added.text)
	_, held := scan(title + "\n" + fiche.text)
	links := LinksOf(Item{Source: fiche.text})
	return !slices.ContainsFunc(facts, func(f fact) bool { return !held.holds(f) }) &&
		len(links.missingFrom(added.text)) == 0 &&
		!slices.ContainsFunc(bareAddress.FindAllString(added.text, -1), func(address string) bool { return !links.Has(address) }) &&
		fiche.hasCode(added.code)
}

// missing returns the facts of source that held does not have, the furniture of the page left out,
// and their names.
func missing(source string, facts []fact, held keys) (Missing, keys) {
	var found Missing
	names := keys{}
	in := sentences{text: source}
	covered := 0 // end of the last passage
	for _, f := range facts {
		if held.holds(f) || names.has(f.any[0]) {
			continue
		}
		in.seek(f.start)
		if in.noisy(f.start) {
			continue // the same fact may stand elsewhere, in a real sentence
		}
		names.add(f.any[0])
		found.Facts++
		if f.end <= covered || len(found.Passages) == MaxPassages {
			continue
		}
		start, end := in.passage(f, covered)
		found.Passages = append(found.Passages, strings.ToValidUTF8(source[start:end], "�"))
		covered = end
	}
	return found, names
}

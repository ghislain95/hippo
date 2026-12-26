package factcheck

import (
	"maps"
	"strings"
	"unicode"
	"unicode/utf8"
)

// This file tells whether the second fiche of an item brings back what its capture note left out (RG-155,
// capture-note design D4).

// partWords name a part of a text, never what it is about: « la partie Windows ».
var partWords = wordSet("partie section passage chapitre")

// BringsBack tells whether second, the text of a second fiche for item, tells of leftOut, what the capture
// note made the AI leave out: it holds one of its words or numbers, but those of first, the text of the first
// fiche, and of the title; or a number of the part of the content that names it, which neither they nor
// another part hold. « La formation coûte 1290 euros » brings the bootcamp back without its name. A subject
// that first names already is not left out.
func BringsBack(leftOut string, item Item, first, second string) bool {
	about := func(known ...string) Words {
		subject := onlyInNoteShort(leftOut, known...)
		maps.DeleteFunc(subject.words, func(word string, _ bool) bool { return partWords[word] })
		return subject
	}
	subject := about(first, item.Title)
	if subject.In(second) {
		return true
	}
	if len(subject.words) == 0 {
		subject = about(first) // the title names it, and the fiche still lacks it
	}
	var naming, others []string
	for _, text := range []string{item.Source, item.Spoken, item.Screen} {
		on, rest := partsOn(subject, leftOut, text)
		naming, others = append(naming, on...), append(others, rest...)
	}
	figures := OnlyInNote(strings.Join(naming, "\n"), append(others, first, item.Title)...)
	figures.words = nil
	return figures.In(second)
}

const (
	// maxHeading is the length of the longest heading, in characters.
	maxHeading = 80
	// maxParagraph is the length in bytes over which a paragraph is read by its sentences: what a voice says
	// is one, whatever it is about.
	maxParagraph = 1_000
)

// partsOn splits text between its parts that tell of subject, the words of leftOut that a fiche lacks, and
// the others. A part is a line, which the extraction makes of a paragraph, or what stands under a heading of
// the subject: down to the next heading when it stands alone, else to the end of its block of lines. Nothing
// tells the level of a heading, so one of a lower level ends the part too.
func partsOn(subject Words, leftOut, text string) (naming, others []string) {
	if len(subject.words) == 0 {
		return nil, []string{text}
	}
	named := tellingForms(leftOut)
	under := false
	for block := range blocksOf(text) {
		heading := isHeading(block[0])
		about := heading && subject.In(block[0]) && mostly(named, block[0])
		if heading && len(block) == 1 {
			under = about
		}
		for _, line := range block {
			switch {
			case under || about:
				naming = append(naming, line)
			case len(line) <= maxParagraph:
				naming, others = sorted(subject, line, naming, others)
			default:
				for sentence := range sentencesOf(line) {
					naming, others = sorted(subject, sentence, naming, others)
				}
			}
		}
	}
	return naming, others
}

// sorted adds part to naming when it holds a word of subject, else to others.
func sorted(subject Words, part string, naming, others []string) (inNaming, inOthers []string) {
	if subject.In(part) {
		return append(naming, part), others
	}
	return naming, append(others, part)
}

// blocksOf yields the lines of text that no empty line separates.
func blocksOf(text string) func(yield func([]string) bool) {
	return func(yield func([]string) bool) {
		var block []string
		for line := range strings.Lines(text + "\n\n") {
			if line = strings.TrimSpace(line); line != "" {
				block = append(block, line)
				continue
			}
			if len(block) > 0 && !yield(block) {
				return
			}
			block = nil
		}
	}
}

// isHeading tells whether line is written as one: short, its first word with a capital, « macOS », or after a
// number, and without the sign that ends a sentence. A command alone on its line has none: « brew install ».
func isHeading(line string) bool {
	word, _, _ := strings.Cut(line, " ")
	last, _ := utf8.DecodeLastRuneInString(line)
	return utf8.RuneCountInString(line) <= maxHeading && !strings.ContainsRune(".,;:!…", last) &&
		(strings.ContainsFunc(word, unicode.IsUpper) || unicode.IsDigit(rune(word[0])))
}

// mostly tells whether named holds at least half of the telling words of heading: the title of a page that
// names the subject among others is no heading of it.
func mostly(named map[string]bool, heading string) bool {
	words, held := tellingForms(heading), 0
	for word := range words {
		if named[word] {
			held++
		}
	}
	return 2*held >= len(words)
}

// tellingForms are the telling words of text, in the singular.
func tellingForms(text string) map[string]bool {
	found := map[string]bool{}
	for word := range tellingWords(visible(text)) {
		found[singular(word)] = true
	}
	return found
}

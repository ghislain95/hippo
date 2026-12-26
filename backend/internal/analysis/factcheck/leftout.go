package factcheck

import (
	"maps"
	"regexp"
	"slices"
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
		on, rest := partsOn(subject, leftOut, item.Title, text)
		naming, others = append(naming, on...), append(others, rest...)
	}
	figures := OnlyInNote(strings.Join(naming, "\n"), append(others, first, item.Title)...)
	figures.words = nil
	return figures.In(second)
}

const (
	// maxHeading is the length of the longest heading, in characters.
	maxHeading = 80
	// listSigns start a line of a list.
	listSigns = "-–—•*+·👉➡▶✅"
	// maxParagraph is the length in bytes over which a paragraph is read by its sentences: what a voice says
	// is one, whatever it is about.
	maxParagraph = 1_000
)

// partsOn splits text between its parts that tell of subject, the words of leftOut that a fiche lacks, and
// the others. A part is a line, which the extraction makes of a paragraph, or what stands under a heading of
// the subject: down to the next heading when it stands alone, else to the end of its block of lines. Nothing
// tells the level of a heading, so one of a lower level ends the part too. The title of the item, which the
// extraction leaves at the top of the content, is no heading of a subject that it names.
func partsOn(subject Words, leftOut, title, text string) (naming, others []string) {
	if len(subject.words) == 0 {
		return nil, []string{text}
	}
	named := tellingForms(leftOut)
	under, top := noHeading, true // the heading of the subject that a block stands under
	for block := range blocksOf(text) {
		form := headingOf(block[0])
		if top && isTitle(block[0], title) {
			form = noHeading
		}
		top = false
		about := form != noHeading && subject.In(block[0]) && mostly(named, block[0])
		switch {
		case len(block) > 1:
		case about:
			under = form
		case form == plainHeading || form == under:
			under = noHeading
		}
		for _, line := range block {
			switch {
			case under != noHeading || about:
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

// isTitle tells whether line is title, or a part of it beside the name of its site.
func isTitle(line, title string) bool {
	line = wordRun(line)
	return line == wordRun(title) || slices.ContainsFunc(titleParts.Split(title, -1), func(part string) bool { return line == wordRun(part) })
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

// headingForm is how a heading is written. A plain one ends the part before it. Another ends only a part
// that a heading of its own form opens: « Lancez : » and « 🔥 Mixez les piments » go on with a part more often than
// they start one.
type headingForm int

const (
	noHeading     headingForm = iota
	plainHeading              // « La sauce pimentée »
	colonHeading              // « La sauce pimentée : »
	numberHeading             // « 2. La sauce pimentée »
	signHeading               // « ☕ L'espresso », after a picture or a quotation mark
)

// numbered starts a heading with its number: « 25 g de sucre » and « 1.5 kg » tell a quantity.
var numbered = regexp.MustCompile(`^\d+[ \x{a0}]?[.)°][ \x{a0}]*\p{L}`)

// headingOf tells how line is written as a heading, noHeading when it is none: it is short, its first word
// has a capital, « macOS », or its number comes first (numbered), and no sign ends a sentence. A command
// alone on its line has no capital: « brew install ». The sign of a list makes none: « - Trois piments ».
func headingOf(line string) headingForm {
	first, _ := utf8.DecodeRuneInString(line)
	last, _ := utf8.DecodeLastRuneInString(line)
	if utf8.RuneCountInString(line) > maxHeading || strings.ContainsRune(".,;!…", last) || strings.ContainsRune(listSigns, first) {
		return noHeading
	}
	word, _, _ := strings.Cut(strings.TrimLeftFunc(line, func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) }), " ")
	switch {
	case numbered.MatchString(line):
		return numberHeading
	case unicode.IsDigit(first), !strings.ContainsFunc(word, unicode.IsUpper):
		return noHeading
	case !unicode.IsLetter(first):
		return signHeading
	case last == ':':
		return colonHeading
	}
	return plainHeading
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

package factcheck

import (
	"strings"
	"unicode/utf8"
)

// minRepeatedWords is the number of words from which a sentence of a note that the page holds is copied from
// it, those of one sign aside. A shorter one may be there by chance: the voice of a reel says « je l'ai testé »
// too. It is more than what a request takes (minCopiedWords), for the user loses their own words here.
const minRepeatedWords = 6

// OwnWords returns note, a capture note, without its sentences copied from the item: what a page says is
// nothing that the user adds to it. title is the one of the page, "" when unknown, which the share sheet may
// have written in the note by itself (RG-01), however short, with the name of its site or without; texts are
// what else came with the item. An address tells nothing of a sentence, on either side.
func OwnWords(note, title string, texts ...string) string {
	note = visible(note)
	hidden, named := withoutAddressWords(note), pageOf([]string{title})
	sources := []string{title}
	for _, text := range texts {
		sources = append(sources, withoutAddressWords(visible(text)))
	}
	page := pageOf(sources)
	var own strings.Builder
	for start, end := 0, 0; start < len(note); start = end {
		end = noteSentenceEnd(hidden, start)
		if sentence := wordRun(hidden[start:end]); longWords(sentence) >= minRepeatedWords && page.holds(sentence) {
			continue
		}
		for from, to := start, end; from < end; from, to = to, end {
			if at := titleParts.FindStringIndex(hidden[from:end]); at != nil {
				to = from + at[1]
			}
			if part := wordRun(hidden[from:to]); strings.TrimSpace(part) == "" || !named.sentences[part] {
				own.WriteString(note[from:to])
			}
		}
	}
	return own.String()
}

// longWords counts the words of run, a wordRun, of two signs or more.
func longWords(run string) int {
	count := 0
	for word := range strings.FieldsSeq(run) {
		if utf8.RuneCountInString(word) > 1 {
			count++
		}
	}
	return count
}

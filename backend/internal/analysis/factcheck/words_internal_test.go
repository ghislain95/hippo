package factcheck

import (
	"maps"
	"testing"
)

// TestNumberWords compares the whole table with the words written by hand here: misspell once rewrote
// « quarante » and « quarantaine » as an English word, and the 40 of a source was lost in its fiche.
// Both are in the ignore-rules of misspell (.golangci.yml): a word added here that it knows goes there too.
func TestNumberWords(t *testing.T) {
	t.Parallel()
	want := map[string]int{
		"zéro": 0, "un": 1, "une": 1, "deux": 2, "trois": 3, "quatre": 4, "cinq": 5, "six": 6, "sept": 7, "huit": 8, "neuf": 9,
		"dix": 10, "onze": 11, "douze": 12, "treize": 13, "quatorze": 14, "quinze": 15, "seize": 16,
		"vingt": 20, "vingts": 20, "trente": 30, "quarante": 40, "cinquante": 50, "soixante": 60,
		"cent": 100, "cents": 100, "mille": 1000,
		"dizaine": 10, "douzaine": 12, "quinzaine": 15, "vingtaine": 20, "trentaine": 30, "quarantaine": 40,
		"cinquantaine": 50, "soixantaine": 60, "centaine": 100, "millier": 1000,

		"zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
		"eleven": 11, "twelve": 12, "dozen": 12, "thirteen": 13, "fourteen": 14, "fifteen": 15, "sixteen": 16, "seventeen": 17,
		"eighteen": 18, "nineteen": 19, "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60, "seventy": 70,
		"eighty": 80, "ninety": 90, "hundred": 100, "thousand": 1000,
	}
	for word, value := range want {
		if got, ok := numberWords[word]; !ok || got != value {
			t.Errorf("%s = %d, %t; want %d", word, got, ok, value)
		}
	}
	for word := range maps.Keys(numberWords) {
		if _, ok := want[word]; !ok {
			t.Errorf("%q is no number word", word)
		}
	}
}

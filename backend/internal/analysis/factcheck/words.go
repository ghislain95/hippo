package factcheck

import (
	"strconv"
	"strings"
	"unicode"
)

// numberWords are the numbers a text may write in letters, in French and in English.
var numberWords = func() map[string]int {
	words := map[string]int{}
	for i, names := range strings.Split("zéro zero|un une one|deux two|trois three|quatre four|cinq five|six|sept seven|"+
		"huit eight|neuf nine|dix ten dizaine|onze eleven|douze twelve douzaine dozen|treize thirteen|quatorze fourteen|"+
		"quinze fifteen quinzaine|seize sixteen|seventeen|eighteen|nineteen", "|") {
		for _, name := range strings.Fields(names) {
			words[name] = i
		}
	}
	for i, names := range strings.Split("vingt vingts twenty vingtaine|trente thirty trentaine|quarante forty quarantaine|"+
		"cinquante fifty cinquantaine|soixante sixty soixantaine|seventy|eighty|ninety|cent cents hundred centaine", "|") {
		for _, name := range strings.Fields(names) {
			words[name] = 10 * (i + 2)
		}
	}
	for _, name := range []string{"mille", "thousand", "millier"} {
		words[name] = 1000
	}
	return words
}()

// maxNumberWord is the length in bytes over which a word is no number: quatre-vingt-dix-sept.
const maxNumberWord = 24

// holdNumberWords adds to held the numbers that text writes in letters: a fiche may write « 5
// minutes » for « five minutes », and the other way round.
func holdNumberWords(text string, held keys) {
	last, lastEnd := 0, -1 // the value and the end of the last number in letters
	hold := func(v int) { held.add(strconv.Itoa(v)) }
	word := func(start, end int) {
		if end-start > maxNumberWord {
			return
		}
		// The whole number that starts here: « cent quatre-vingts » is 180 too. An ordinal is none.
		if v, stop, ordinal := readCardinal(text, start); stop > start && !ordinal {
			hold(v)
		}
		name := strings.ToLower(text[start:end])
		v, ok := numberOf(name)
		if !ok {
			for part := range strings.SplitSeq(name, "-") { // « cinq-six jours »
				if v, ok := numberWords[part]; ok {
					hold(v)
				}
			}
			return
		}
		hold(v)
		if (v == 100 || v == 1000) && lastEnd == start-1 && last > 0 && last < v { // « trois cents »
			v *= last
			hold(v)
		}
		last, lastEnd = v, end
	}
	start := -1
	for i, r := range text {
		if unicode.IsLetter(r) || r == '-' {
			if start < 0 {
				start = i
			}
			continue
		}
		if start >= 0 {
			word(start, i)
			start = -1
		}
	}
	if start >= 0 {
		word(start, len(text))
	}
}

// numberOf returns the number that name writes in letters, its words joined by hyphens.
func numberOf(name string) (int, bool) {
	total := 0
	for i, part := range strings.Split(name, "-") {
		v, ok := numberWords[part]
		switch {
		case i > 0 && part == "et":
		case !ok:
			return 0, false
		case i == 0:
			total = v
		case total == 4 && v == 20: // quatre-vingt
			total = 80
		case total == 10 && v >= 7 && v <= 9, // dix-sept
			total >= 20 && total < 100 && total%10 == 0 && v >= 1 && v < 10,
			(total == 60 || total == 80) && v >= 10 && v < 20: // soixante-douze
			total += v
		default:
			return 0, false
		}
	}
	return total, true
}

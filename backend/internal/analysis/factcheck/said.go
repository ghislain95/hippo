package factcheck

import (
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"
)

// This file checks what the AI drew from a capture note before it is kept (capture-note design D2).

// The words of an addition that count apart. None changes what grammatical holds, which also decides what
// leaves for the web (OnlyInNote).
const (
	// wish is the verb that the prompt makes the AI write for what a note asks, « Tu veux de l'huile à la
	// place du beurre »: it is never a word of the note, so it counts neither for nor against an addition.
	wish = "veux"
	// already is compared when an addition says nothing else: « Tu l'as déjà. »
	already = "deja"
)

var (
	// done tell what the user did, which may be all that an addition says: « Tu l'as déjà vu. »
	done = wordSet("fait vu lu")
	// turning words make a sentence say the contrary. « Sans » is none here: a note says with it what it
	// leaves out, beside what it adds.
	turning = strings.Fields("pas non jamais plus rien aucun aucune")
	// lessening words do too at the end of a sentence, « 14 minutes, trop peu » (holdsNote).
	lessening = strings.Fields("ne guere trop peu")
	// fillers are the words that an AI writes for a text it does not have.
	fillers = wordSet("aucun aucune rien null neant none vide")
)

// siteName is the name of a site alone, avis-fictor.com, told by its end: Node.js has none of these.
var siteName = regexp.MustCompile(`(?i)\b(?:[a-z0-9-]+\.)+(?:com|fr|org|net|eu|io|app|dev|be|ch|uk|info|shop|store|tech|online|site|blog|tv)\b`)

// SaidBy tells whether note, a capture note, says added, what the AI wrote that it adds: every number of
// added is in note, added holds no address that note does not hold, and at least half of its telling
// words are in note, whatever their gender and their number. The words of leftOut, what the note made the
// AI leave out, count neither for nor against: « sans le bootcamp » does not say « Tu as suivi le
// bootcamp ». An addition with nothing to compare, neither a telling word, a number nor an address, proves
// nothing: false.
func SaidBy(added, note, leftOut string) bool {
	note, added = visible(note), visible(added)
	addresses, held := addressesSaidBy(added, note)
	if !held {
		return false
	}
	added = siteName.ReplaceAllString(WithoutAddresses(added), removed) // compared already: their parts are no words
	if len(OnlyInNote(added, note).numbers) > 0 {
		return false
	}
	words, said := toldOrDone(added), toldOrDone(note)
	delete(words, form(wish))
	for word := range toldWords(leftOut) {
		delete(words, word)
	}
	if len(words) == 0 && countWord(added, already) > 0 {
		words[already], said[already] = true, countWord(note, already) > 0
	}
	missing := 0
	for word := range words {
		if !said[word] {
			missing++
		}
	}
	return 2*missing <= len(words) && (len(words) > 0 || len(OnlyInNote(added).numbers) > 0 || addresses)
}

// clauseEnd is where a sentence may end before what it compares with: a sign, or the words that compare.
var clauseEnd = regexp.MustCompile(`(?i)[,;:]\s|\s\(|\s[–—-]\s|\s(?:au lieu d[e'’]|contre|plutôt qu[e'’]|et non|alors que|tandis que|là où)\s?`)

// maxEnds is how many ends of a text SaidPart tries, from the last: a sentence has fewer, and a text without
// end would be read again for each.
const maxEnds = 8

// SaidPart returns what of added its note says (SaidBy): the whole of it, or, when a number is not of the
// note, the sentence that ends before it, « Chez toi, 14 minutes suffisent » for « …, contre 18 dans la
// recette ». That sentence still tells a number of the note: without one, it would be the start of a
// comparison that says nothing. What is cut holds nothing of the note (holdsNote): « 14 minutes suffisent »
// is not what « …, sauf au four, où il en faut 18 » says. It returns "" when the note says neither.
func SaidPart(added, note, leftOut string) string {
	if SaidBy(added, note, leftOut) {
		return added
	}
	told := siteName.ReplaceAllString(WithoutAddresses(visible(added)), removed)
	if _, held := addressesSaidBy(visible(added), visible(note)); !held || len(OnlyInNote(told, note).numbers) == 0 {
		return ""
	}
	ends := clauseEnd.FindAllStringIndex(added, -1)
	for _, end := range slices.Backward(ends[max(0, len(ends)-maxEnds):]) {
		part := strings.TrimSpace(added[:end[0]]) + "."
		open := strings.Count(part, "(") > strings.Count(part, ")")
		if open || len(OnlyInNote(part).numbers) == 0 || !SaidBy(part, note, leftOut) {
			continue
		}
		if holdsNote(added[end[0]:], part, note, leftOut) {
			return "" // a longer end holds it too
		}
		return part
	}
	return ""
}

// holdsNote tells whether end, cut from an addition, holds something of note that part, what stays, does not:
// a number, a telling word but for those of leftOut, or a negation, whichever the note uses.
func holdsNote(end, part, note, leftOut string) bool {
	if len(OnlyInNote(end, part).numbers) > len(OnlyInNote(end, part, note).numbers) {
		return true
	}
	kept, said, left := toldOrDone(part), toldOrDone(note), toldWords(leftOut)
	for word := range toldOrDone(end) {
		if said[word] && !kept[word] && !left[word] {
			return true
		}
	}
	turns := func(text string) bool {
		return slices.ContainsFunc(slices.Concat(turning, lessening), func(word string) bool { return countWord(text, word) > 0 })
	}
	return turns(end) && turns(note) && !turns(part)
}

// StillSays tells whether note, which replaces the note former, still says added, what former said: SaidBy
// does, and the change took none of its telling words away, nor added or took away a negation. Half of the
// words is not enough here: the name of a tool alone would keep what was erased about it. A negation counts
// wherever it is in the note: at worst an addition leaves, and the note says it still.
func StillSays(added, former, note string) bool {
	if !SaidBy(added, note, "") {
		return false
	}
	before, now := toldOrDone(former), toldOrDone(note)
	for word := range toldOrDone(added) {
		if before[word] && !now[word] {
			return false
		}
	}
	return !slices.ContainsFunc(turning, func(word string) bool { return countWord(former, word) != countWord(note, word) })
}

// countWord is how many times text holds word, given without its case nor its accents.
func countWord(text, word string) int {
	count := 0
	for held := range strings.FieldsSeq(wordRun(visible(text))) {
		if held == word {
			count++
		}
	}
	return count
}

// SaysNothing tells whether text, which an AI wrote for what a note gives, names nothing: it has neither a
// letter nor a digit, or is one filler, « aucun ».
func SaysNothing(text string) bool {
	words := strings.Fields(wordRun(visible(text)))
	return len(words) == 0 || len(words) == 1 && fillers[words[0]]
}

// form is what word, in lower case and without its accents, shares with its other number and its other
// gender: « teste » for testé, testés and testée is « test ». It is a form to compare, not a word.
func form(word string) string { return strings.TrimRight(singular(word), "e") }

// toldWords are the forms of the telling words of text that have three letters or more, but for the numbers
// in letters, which are compared as numbers.
func toldWords(text string) map[string]bool {
	found := map[string]bool{}
	for word := range tellingWords(text) {
		if _, number := numberOf(word); !number && utf8.RuneCountInString(word) >= minNoteWord {
			found[form(word)] = true
		}
	}
	return found
}

// toldOrDone are toldWords of text, and those of done that it holds, in some gender or number.
func toldOrDone(text string) map[string]bool {
	found := toldWords(text)
	for word := range strings.FieldsSeq(wordRun(text)) {
		if one := strings.TrimRight(word, "es"); done[one] {
			found[one] = true
		}
	}
	return found
}

// addressesSaidBy tells whether added holds an address, and whether note holds every one of them, with or
// without its scheme. The name of a site alone is one: any address of note on this site holds it.
func addressesSaidBy(added, note string) (found, held bool) {
	links := LinksOf(Item{Note: note})
	mails := email.FindAllString(note, -1)
	for _, address := range slices.Concat(linkPattern.FindAllString(added, -1), bareAddress.FindAllString(added, -1)) {
		if !links.Has(trimLink(address)) {
			return true, false
		}
		found = true
	}
	for _, address := range email.FindAllString(added, -1) {
		if !slices.ContainsFunc(mails, func(written string) bool { return strings.EqualFold(written, address) }) {
			return true, false
		}
		found = true
	}
	sites := map[string]bool{}
	for _, site := range siteName.FindAllString(note, -1) {
		sites[siteKey(site)] = true
	}
	for _, site := range siteName.FindAllString(WithoutAddresses(added), -1) {
		if !sites[siteKey(site)] {
			return true, false
		}
		found = true
	}
	return found, true
}

// siteKey is what two writings of the name of a site share.
func siteKey(site string) string { return strings.TrimPrefix(strings.ToLower(site), "www.") }

// beforeCut are the signs that would stand oddly before the « … » of a cut line.
const beforeCut = " \u00a0\u202f.,;:!?…([{«\"'/-–—"

// ShortLine is text on one line of longest characters at most: its line breaks and its control characters
// become spaces, and a longer one is cut after a whole word, « … » after it. A first word that is longer
// is cut all the same.
func ShortLine(text string, longest int) string {
	line := strings.TrimSpace(strings.Join(strings.FieldsFunc(text, func(r rune) bool {
		return r == ' ' || unicode.IsControl(r) || r == '\u2028' || r == '\u2029'
	}), " "))
	runes := []rune(line)
	if len(runes) <= longest {
		return line
	}
	kept := runes[:longest-1] // room for the sign
	if !unicode.IsSpace(runes[longest-1]) {
		for end := len(kept) - 1; end > 0; end-- {
			if unicode.IsSpace(kept[end]) {
				kept = kept[:end]
				break
			}
		}
	}
	return strings.TrimRight(string(kept), beforeCut) + "…"
}

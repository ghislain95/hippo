package factcheck

import (
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/naming"
)

// This file tells whether a text for the internet repeats what only the capture note of its item says:
// the note may be personal, and only the AI of the analysis reads it (analysis-prompt-13 design D6).

// minNoteWord is the number of letters under which a word tells nothing of a note. A first name often
// has three.
const minNoteWord = 3

// grammatical are the words that tell nothing of a note: French and English articles, pronouns,
// prepositions, conjunctions and grammatical adverbs, and the usual forms of the auxiliary verbs, without
// their accents. Those that are often a name, a place or a theme are left out: « été », « car », « but »,
// « ours », « aura », « sommes », « will », « may », « can », « any », « per ». « Son », « ton » and
// « est » stay, which are rarely one.
var grammatical = wordSet("les des une aux ces cet cette cela ceci celui celle ceux celles mon mes ton tes son ses notre nos votre vos " +
	"leur leurs nous vous ils elle elles lui eux moi toi soi quel quels quelle quelles lequel laquelle lesquels lesquelles duquel auquel " +
	"dont que qui quoi chaque chacun chacune aucun aucune autre autres certain certains certaine certaines plusieurs quelque quelques " +
	"quelqu tout toute tous toutes tel telle tels telles meme memes rien " +
	"par pour sur sous dans sans avec chez entre vers depuis pendant avant apres contre selon malgre sauf hors via jusque jusqu lors " +
	"lorsque lorsqu puisque puisqu quand quoique comme comment pourquoi combien parce mais donc puis alors ainsi sinon tandis afin " +
	"pas plus moins tres trop peu assez bien mieux aussi autant tant beaucoup encore deja toujours jamais presque environ surtout " +
	"plutot ensuite enfin ici non oui voici voila " +
	"etre est sont suis etes etait etais etaient sera serai seras serez seront serait seraient soit soient etant " +
	"avoir ont avons avez avait avais avaient aurai auront aurait auraient ayant " +
	"faire fait fais font faites faisait faisant ferait existe existent " +
	"peut peux peuvent pourrait pourraient doit dois doivent devrait devraient faut faudrait " +
	"the and for with without from into onto over under about after before between because while when where which what who whom whose " +
	"why how this that these those there here then than such some each every both either neither not nor only more most less least " +
	"much many few other another same too yet again ever never also out off " +
	"you your yours she her hers him his they them their theirs its our " +
	"are was were been being has had have having does did doing could would should might must shall cannot " +
	"isn aren wasn weren hasn hadn doesn didn couldn wouldn shouldn")

// accented are the words of grammatical that have accents, as they are written: with others, or with some
// where these have none, the letters make another word, « mémé », « maïs » or « dés ».
var accented = wordSet("même mêmes malgré après très dès déjà plutôt voilà être êtes étais était étaient étant")

// invariable are the words in s whose letters without it make another word: « mon fils » is not told
// by a source that says « fil de fer ».
var invariable = wordSet("cours fils mois ours paris")

// Words are the words, in the singular, and the numbers that a note holds and that no other text of its
// item does.
type Words struct{ words, numbers map[string]bool }

// OnlyInNote returns the numbers of note, and its words of three letters or more that are not
// grammatical, that none of sources holds. Neither the case, the accents nor a usual French plural count,
// and a number in letters is that number. A title that the AI may have written is no source, since it read
// the note: it is told like the note, in note too.
func OnlyInNote(note string, sources ...string) Words {
	note = visible(note)
	source := visible(strings.Join(sources, "\n"))
	held, words := map[string]bool{}, map[string]bool{}
	for word := range tellingWords(source) {
		held[singular(word)] = true
	}
	for word := range tellingWords(note) {
		if one := singular(word); !held[one] && utf8.RuneCountInString(word) >= minNoteWord {
			words[one] = true
		}
	}
	_, known := scan(source)
	numbers := map[string]bool{}
	for _, n := range plainNumbers(note) {
		if known.holds(n) {
			continue
		}
		for _, key := range slices.Concat(n.any, n.all) {
			if !known.has(key) {
				numbers[key] = true
			}
		}
	}
	return Words{words: words, numbers: numbers}
}

// ordinary are the words of two letters that tell nothing of a note, besides those of common and of
// negations, without their accents: usual forms of verbs and units, whose number is judged apart. Those that
// are a first name too are left out: « lu », « mo ».
var ordinary = wordSet("ca va vu eu es ok vs up cm mm km kg mg ml cl go")

// onlyInNoteShort is OnlyInNote with the words of two letters that tell something too, « Jo », « l'IA ».
func onlyInNoteShort(note string, sources ...string) Words {
	only, held := OnlyInNote(note, sources...), tellingWords(visible(strings.Join(sources, "\n")))
	for word := range tellingWords(visible(note)) {
		if utf8.RuneCountInString(word) == minNoteWord-1 && !common[word] && !negations[word] && !ordinary[word] && !held[word] {
			only.words[word] = true
		}
	}
	return only
}

// In tells whether text holds one of w.
func (w Words) In(text string) bool {
	if len(w.words) == 0 && len(w.numbers) == 0 {
		return false
	}
	text = visible(text)
	for word := range tellingWords(text) {
		if w.words[singular(word)] {
			return true
		}
	}
	return slices.ContainsFunc(plainNumbers(text), func(n fact) bool {
		return slices.ContainsFunc(slices.Concat(n.any, n.all), func(key string) bool { return w.numbers[key] })
	})
}

// visible is text without its characters that have no width, such as a soft hyphen: they would part a
// word or a number that reads whole.
func visible(text string) string {
	return strings.Map(func(r rune) rune {
		if unicode.Is(unicode.Cf, r) {
			return -1
		}
		return r
	}, text)
}

// tellingWords are the words of text that are not grammatical, without their case nor their accents,
// those that a hyphen joins apart. The grammatical ones count nowhere: « dans » in a source would hold
// « Dan ».
func tellingWords(text string) map[string]bool {
	written := map[string]bool{}
	for word := range strings.FieldsFuncSeq(strings.ToLower(naming.NFC(text)), func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.Is(unicode.Mn, r)
	}) {
		written[word] = true
	}
	words := map[string]bool{}
	for word := range written {
		for _, folded := range foldedWords(word) {
			if !grammatical[folded] || (word != folded && !accented[word]) {
				words[folded] = true
			}
		}
	}
	return words
}

// singular returns the form that word, one of tellingWords, shares with its other number: without the s or
// the x of a usual French plural, and with -au for -al, as chevaux without its x. It is a form to
// compare, not always a word: that of repas is repa, in every text. A word of three letters keeps its
// last one.
func singular(word string) string {
	if utf8.RuneCountInString(word) > 3 && !invariable[word] && (strings.HasSuffix(word, "s") || strings.HasSuffix(word, "x")) {
		word = word[:len(word)-1]
	}
	if stem, ok := strings.CutSuffix(word, "al"); ok && stem != "" { // « Al » is a first name
		return stem + "au"
	}
	return word
}

// plainNumbers are the numbers of text, in digits, whatever they number, and in letters, but for
// « un » and « one », which are articles too.
func plainNumbers(text string) []fact {
	var found []fact
	for _, n := range numbers(text, linkSpans(text)) {
		found = append(found, n.fact)
	}
	letters := keys{}
	holdNumberWords(text, letters)
	for key := range letters {
		if key != "1" {
			found = append(found, fact{any: []string{key}})
		}
	}
	return found
}

// HoldsAddress tells whether text holds an address: a link, with or without its scheme, or an e-mail
// address. A host alone is a name, such as Node.js.
func HoldsAddress(text string) bool {
	return linkPattern.MatchString(text) || bareAddress.MatchString(text) || email.MatchString(text)
}

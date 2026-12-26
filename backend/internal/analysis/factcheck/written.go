package factcheck

import (
	"maps"
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/naming"
)

// This file tells whether a sentence found on the web, in French, writes a name, a version or an amount of
// money that none of its sources writes (web-supplement design D8, points 6 and 7). Invented does not see
// them: it reads no name, the 3 of « Trois » holds the version 3.0, and « 9 modules » hold « 9 € ».

// writtenWord is a word with its figures and the signs that end a name: Orane, S3, C++.
var writtenWord = regexp.MustCompile(`[\p{L}\d][\p{L}\p{M}\d]*[+#]*`)

var (
	// scaleUnit is what a capital letter or two mean after a number: « 8 Go », which a page writes 8 GB,
	// « 2 M€ ». Invented checks the number.
	scaleUnit = regexp.MustCompile(`^(?:[KMGT]i?[oB]|M|Mds?|Mrds?)$`)
	// shortVersion is a figure with a leading v, which Invented checks.
	shortVersion = regexp.MustCompile(`^[vV]\d+$`)
	// versionMark is the v of a version, alone or at the end of a name: v3, GPLv3.
	versionMark = regexp.MustCompile(`v(\d)`)
	// licenceVersion is a licence of the GNU family with its version, as pages write it: GPL-3.0, « GPL v3 »,
	// « (GPL), version 3 ». All are read as GPLv3.
	licenceVersion = regexp.MustCompile(`(?i)\b([AL]?GPL)\)?(?:[\p{Zs}\-]*|[\p{Zs},(\-]*(?:version|v\.?)\p{Zs}*)(\d)`)
	licence        = regexp.MustCompile(`^[AL]?GPL`)
	article        = regexp.MustCompile(`^(?i:the|an?|l|la|le|les|une?)$`)
)

// commonCapitals are the words that French writes with a capital and that need no proof: a price with its
// taxes, as shops show it, and public holidays.
var commonCapitals = wordSet("ttc noel paques toussaint ascension pentecote assomption armistice")

// InventsName tells whether text writes a name that none of sources does: a word with a capital, but for
// the first one of a sentence. Neither the case, the accents, an elision, the v of a version nor a space
// inside the name count, as in GPLv3 and « GPL 3 »; the figures of a name do. An acronym is also held by its
// words: GPL by « General Public License », GPLv3 when « Version 3 » follows them, unless they end those of
// another one, as after « Affero ».
func InventsName(text string, sources ...string) bool {
	known, acronyms := map[string]bool{}, map[string]bool{}
	for _, source := range sources {
		words := nameWords(source)
		for i, word := range words {
			known[word.key] = true
			known[strings.Trim(word.key, "0123456789")] = true // the W of 75W, the GPL of GPLv3
			if i > 0 && word.follows() {
				last := words[i-1]
				known[last.key+word.key] = true
				if first, _ := utf8.DecodeRuneInString(last.text); unicode.IsUpper(first) && !article.MatchString(last.text) && !acronym.MatchString(last.text) {
					continue
				}
			}
			addAcronyms(acronyms, words[i:])
		}
	}
	words := nameWords(text)
	for i, word := range words {
		if i == 0 || endsSentence(words[i-1].text, word.before) || !strings.ContainsFunc(word.text, unicode.IsUpper) ||
			isDigit(word.text[0]) || shortVersion.MatchString(word.text) || known[word.key] || commonCapitals[word.key] ||
			word.text == "GNU" && i+1 < len(words) && licence.MatchString(words[i+1].text) ||
			acronym.MatchString(word.text) && acronyms[word.key] {
			continue
		}
		last := words[i-1]
		isUnit := isDigit(last.text[len(last.text)-1]) && word.follows() && scaleUnit.MatchString(word.text)
		joined := word.follows() && known[last.key+word.key] ||
			i+1 < len(words) && words[i+1].follows() && known[word.key+words[i+1].key]
		if !isUnit && !joined {
			return true
		}
	}
	return false
}

// nameWord is a word of a text as it is written, its nameKey, and what stands between it and the one before.
type nameWord struct{ text, key, before string }

func nameWords(text string) []nameWord {
	text = licenceVersion.ReplaceAllString(visible(text), "${1}v$2")
	var words []nameWord
	end := 0
	for _, at := range writtenWord.FindAllStringIndex(text, -1) {
		word := text[at[0]:at[1]]
		words = append(words, nameWord{text: word, key: nameKey(word), before: text[end:at[0]]})
		end = at[1]
	}
	return words
}

// follows tells whether nothing but spaces and hyphens parts w from the word before it.
func (w nameWord) follows() bool { return strings.Trim(w.before, "- \u00a0\u202f") == "" }

// maxAcronym is the number of letters of the longest acronym.
const maxAcronym = 6

// acronym is one, with its version: GPL, GPLv3.
var acronym = regexp.MustCompile(`^\p{Lu}{2,6}(?:v?\d+)?$`)

// addAcronyms adds to acronyms those made by the first words, which follow each other and have a capital,
// alone and with the version after them.
func addAcronyms(acronyms map[string]bool, words []nameWord) {
	letters := ""
	for i, word := range words[:min(len(words), maxAcronym)] {
		first, _ := utf8.DecodeRuneInString(word.text)
		if !unicode.IsUpper(first) || i > 0 && !word.follows() {
			return
		}
		initial, _ := utf8.DecodeRuneInString(word.key)
		if letters += string(initial); i > 0 {
			acronyms[letters], acronyms[letters+versionAfter(words[i+1:])] = true, true
		}
	}
}

// versionAfter returns the figure that starts words, or that « , version » brings there, "" without one.
func versionAfter(words []nameWord) string {
	if len(words) > 1 && words[0].key == "version" && strings.Trim(words[0].before, ",(- \u00a0\u202f") == "" {
		words = words[1:]
	}
	if len(words) == 0 || !words[0].follows() || !isDigit(words[0].key[0]) {
		return ""
	}
	return words[0].key
}

// nameKey is text as two writings of a name are compared, without case, accents nor the v of a version.
func nameKey(text string) string {
	return versionMark.ReplaceAllString(strings.ReplaceAll(naming.CategoryKey(text), "œ", "oe"), "$1")
}

// endsSentence tells whether between, what stands after the word last, ends its sentence. The point of an
// initial does not.
func endsSentence(last, between string) bool {
	i := strings.IndexAny(between, ".!?…")
	r, size := utf8.DecodeRuneInString(last)
	return i >= 0 && strings.ContainsFunc(between[i:], unicode.IsSpace) && (size < len(last) || !unicode.IsLetter(r))
}

// InventsVersion tells whether text writes a version, figures joined by points, that neither pages nor asked
// write as it is, 3.2 for 3.2.1, or writes none that pages do: that of asked is not the last one. A leading v
// does not count, and a price is none.
func InventsVersion(text string, pages []string, asked ...string) bool {
	cited, known := held(pages), held(asked)
	text = visible(text)
	versions, found := 0, 0
	for _, n := range numbers(text, linkSpans(text)) {
		raw := text[n.start:n.end]
		if !strings.Contains(raw, ".") || strings.Contains(raw, ",") || isPrice(text, n.start, n.end) {
			continue
		}
		versions++
		if cited.has(raw) {
			found++
		} else if !known.has(raw) {
			return true
		}
	}
	return versions > 0 && found == 0
}

// held returns the numbers and the words of sources, as scan reads them.
func held(sources []string) keys {
	all := keys{}
	for _, source := range sources {
		_, one := scan(visible(source))
		maps.Copy(all, one)
	}
	return all
}

// Echoes tells whether other holds a number of text, or one of its names, the first word of text left out.
func Echoes(text, other string) bool {
	if slices.ContainsFunc(plainNumbers(visible(text)), held([]string{other}).holds) {
		return true
	}
	words := nameWords(text)
	return holdsName(words[min(1, len(words)):], other)
}

// holdsName tells whether other holds one of words that has a capital.
func holdsName(words []nameWord, other string) bool {
	names := map[string]bool{}
	for _, word := range nameWords(other) {
		names[word.key] = true
	}
	return slices.ContainsFunc(words, func(word nameWord) bool {
		return hasCapital(word.text) && !grammatical[word.key] && names[word.key]
	})
}

// SameSubject tells whether two sentences start by the same name, of three letters or more, that page writes
// with a capital, and whether that name is the subject of other: its verb comes right after it.
func SameSubject(sentence, other, page string) bool {
	first, second := nameWords(sentence), nameWords(other)
	return len(first) > 0 && len(second) > 0 && first[0].key == second[0].key && second[0].before == "" &&
		utf8.RuneCountInString(first[0].key) > 2 && !grammatical[second[0].key] && startsByName(second) &&
		slices.ContainsFunc(nameWords(page), func(word nameWord) bool {
			return word.key == second[0].key && hasCapital(word.text)
		})
}

// verbs are words that follow a subject, as they are written: French gives an article to a noun that is one,
// so what stands bare before them is a name, but for unnamed. None is a noun after an adjective, as « offre »
// may be, nor the verb of several things, « deux ont ». A verb left out loses a sentence, and proves nothing.
var verbs = wordSet("est a n ne s se peut reste coûte fonctionne tourne propose permet stocke inclut comprend contient " +
	"existe prend utilise exige nécessite sert gère garde conserve enregistre fournit accepte dispose appartient " +
	"remplace ouvre devient pèse vient vend")

// unnamed are words that start a sentence without an article and name no product: « Plan Pro coûte 12 € » does
// not tell whose plan, « Personne ne paie », « Installer ne prend que dix minutes ».
var unnamed = wordSet("version edition plan offre essai formule forfait abonnement licence option mode compte module extension " +
	"application appli logiciel outil service site prix tarif " +
	"personne nul nulle seul seule gratuit gratuite payant payante libre " +
	"installer migrer heberger utiliser passer payer creer ajouter changer partager exporter importer synchroniser")

// levels are the names of offers: alone before the verb, they do not tell of which product. Standard Notes
// is one.
var levels = wordSet("pro premium standard plus entreprise enterprise business team famille family basic")

// startsByName tells whether words start by a name, with its other capitals and its version, then a verb.
func startsByName(words []nameWord) bool {
	if unnamed[words[0].key] || levels[words[0].key] && len(words) > 1 && verbs[words[1].text] {
		return false
	}
	for i := 1; i < len(words); i++ {
		word := words[i]
		switch {
		case word.before == ".": // one name or one version in two words: Node.js, 3.2
		case !word.follows():
			return false
		case verbs[word.text]:
			return true
		case !isDigit(word.key[0]) && !hasCapital(word.text):
			return false
		}
	}
	return false
}

func hasCapital(word string) bool { return strings.ContainsFunc(word, unicode.IsUpper) }

// sharedLetters is how many first letters two words share when they tell that two texts speak of the same
// thing: destructifs and destructive.
const sharedLetters = 5

// Shares tells whether other holds a number of text, one of its names, or the first five letters of one of
// its words. A name may start text, but for one of two letters, which may be a pronoun.
func Shares(text, other string) bool {
	if Echoes(text, other) {
		return true
	}
	starts := wordStarts(other)
	for start := range wordStarts(text) {
		if starts[start] {
			return true
		}
	}
	words := nameWords(text)
	return len(words) > 0 && len(words[0].key) > 2 && holdsName(words[:1], other)
}

// wordStarts are the first letters, sharedLetters of them, of the words of text that are not grammatical,
// without case nor accents.
func wordStarts(text string) map[string]bool {
	starts := map[string]bool{}
	for word := range tellingWords(visible(text)) {
		if letters := []rune(word); len(letters) >= sharedLetters {
			starts[string(letters[:sharedLetters])] = true
		}
	}
	return starts
}

// InventsPrice tells whether text writes an amount of money that none of sources does, in the same
// currency. Both numbers of « 9 à 12 € » are one.
func InventsPrice(text string, sources ...string) bool {
	known := keys{}
	for _, source := range sources {
		for _, p := range prices(source, false) {
			for _, key := range p {
				known.add(key)
			}
		}
	}
	return slices.ContainsFunc(prices(text, true), func(p []string) bool { return !slices.ContainsFunc(p, known.has) })
}

// spaceRun is a run of spaces in a line: « 6  € » is a price.
var spaceRun = regexp.MustCompile(`[\t\p{Zs}]+`)

// prices returns the amounts of money of text, each as its readings beside each currency it may have.
func prices(text string, draft bool) [][]string {
	text, found, _ := quantities(spaceRun.ReplaceAllString(visible(text), " "), draft)
	var all [][]string
	var next []string // the currencies of the number that follows
	for i, q := range slices.Backward(found) {
		signs := currenciesOf(text, q.start, q.end)
		if len(signs) == 0 && i+1 < len(found) && q.end <= found[i+1].start && sharing.MatchString(text[q.end:found[i+1].start]) {
			signs = next
		}
		next = signs
		var price []string
		for _, sign := range signs {
			for _, reading := range q.any {
				price = append(price, sign+reading)
			}
		}
		if price != nil {
			all = append(all, price)
		}
	}
	return all
}

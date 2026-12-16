package factcheck

import (
	"encoding/json"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/naming"
)

// This file tells whether a member that the model wrote beside those of a fiche only repeats it
// (RG-35, free-sections design D11). In doubt, it does not: the answer is asked again, where a member
// removed by mistake is lost without a word.

// newWordsShare bounds the new words of a sentence that repeats the fiche: one in newWordsShare. It was
// chosen on the members that the model borrowed in the gate runs (testdata/borrowed.json): the sentences
// that repeat their fiche have one new word in seven at most, the others more than half.
const newWordsShare = 7

// placeholders are the values by which the model fills a member it made up, such as category_dummy: the
// whole value is one of them. The list is closed, since nothing else tells « ignore » from « noix ».
var placeholders = map[string]bool{
	"dummy": true, "ignore": true, "ignored": true, "n/a": true, "none": true, "null": true, "placeholder": true, "unused": true,
}

// negations turn a sentence over: one that the fiche does not have is always new.
var negations = wordSet("pas jamais sans aucun aucune rien ni non no not never nor without cannot don doesn didn isn aren wasn shouldn")

// common are the words that say nothing alone, in French and in English, without their accents. The ones
// that a piece of advice may turn on (« avant », « sauf », « plus ») are not among them.
var common = wordSet("a ai au aux avec c ce cela ces cet cette ceci ci comme d dans de des donc dont du elle elles en est et etait ete etre eux " +
	"fait faire il ils j je l la le les leur leurs lui ma mais me mes meme memes mon n ne nos notre nous on ont ou par peut peuvent pour puis " +
	"qu quand que quel quelle quels quelles qui quoi s sa se selon sera ses si son sont sur t ta te tes ton tout toute toutes tous tres tu " +
	"un une vers via vos votre vous y " +
	"also am an and any are as at be been being by can did do does each for from had has have he her his how i if in into is it its may more " +
	"my of on one or our re she so such than that the their them then there these they this those to us ve very was we were what when where " +
	"which while who will with you your " +
	"http https www")

func wordSet(words string) map[string]bool {
	set := map[string]bool{}
	for _, word := range strings.Fields(words) {
		set[word] = true
	}
	return set
}

// email is an e-mail address.
var email = regexp.MustCompile(`(?i)[a-z0-9._%+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}`)

// repeated is a fiche, read once to judge every member that stands beside its own.
type repeated struct {
	fiche  ficheText
	held   keys // the facts of the fiche and of the title
	words  map[string]bool
	links  Links
	emails []string
	code   string
}

// Repeats reads rest, the members of a fiche that its schema names, and returns what tells whether the
// fiche loses nothing without borrowed, the object of one member that stands beside them. It does when
// each fact of borrowed is in rest or in title, each address and each code block in rest, and nearly
// all the words of each of its sentences in rest or in title (newWordsShare). True and false tell
// something that no text of rest can, and what cannot be read repeats nothing.
func Repeats(title string, rest json.RawMessage) func(borrowed json.RawMessage) bool {
	fiche, err := readFiche(rest)
	if err != nil {
		return func(json.RawMessage) bool { return false }
	}
	text := title + "\n" + fiche.text
	r := repeated{
		fiche: fiche, words: map[string]bool{}, links: LinksOf(Item{Source: fiche.text}),
		emails: email.FindAllString(strings.ToLower(fiche.text), -1), code: codeText(fiche.code),
	}
	_, r.held = scan(text)
	for _, word := range foldedWords(text) {
		for _, part := range append(strings.Split(word, "-"), word) {
			r.words[part], r.words[stem(part)] = true, true
		}
	}
	return r.repeats
}

func (r repeated) repeats(borrowed json.RawMessage) bool {
	added, err := readFiche(borrowed)
	if err != nil || added.flags {
		return false
	}
	for _, value := range added.members {
		if s, ok := value.(string); ok && len(added.members) == 1 && placeholders[strings.ToLower(strings.TrimSpace(s))] {
			return true
		}
	}
	facts, _ := scan(added.text)
	if slices.ContainsFunc(facts, func(f fact) bool { return !r.held.holds(f) }) || len(r.links.missingFrom(added.text)) > 0 ||
		slices.ContainsFunc(bareAddress.FindAllString(added.text, -1), func(address string) bool { return !r.links.Has(address) }) ||
		slices.ContainsFunc(email.FindAllString(strings.ToLower(added.text), -1), func(s string) bool { return !slices.Contains(r.emails, s) }) ||
		!holdsCode(r.code, added.code) {
		return false
	}
	for start := 0; start < len(added.text); {
		end := sentenceEnd(added.text, start)
		if !r.hasWords(added.text[start:end]) {
			return false
		}
		start = end
	}
	return true
}

// hasWords tells whether nearly all the words of sentence are in the fiche.
func (r repeated) hasWords(sentence string) bool {
	words, missing := 0, 0
	for _, word := range foldedWords(sentence) {
		if value, ok := numberOf(word); ok {
			if value != 1 && !r.held.has(strconv.Itoa(value)) { // « un » and « one » are articles too
				return false
			}
			continue
		}
		for part := range strings.SplitSeq(word, "-") {
			switch {
			case part == "" || common[part]:
			case negations[part]:
				if !r.words[part] {
					return false
				}
			default:
				words++
				if !r.words[stem(part)] {
					missing++
				}
			}
		}
	}
	return missing*newWordsShare <= words
}

// foldedWords returns the words of text in lower case, without their accents. Hyphens stay inside a word:
// quatre-vingt-dix is one number.
func foldedWords(text string) []string {
	folded := strings.ReplaceAll(naming.CategoryKey(text), "œ", "oe")
	words := strings.FieldsFunc(folded, func(r rune) bool { return r != '-' && !unicode.IsLetter(r) })
	for i, word := range words {
		words[i] = strings.Trim(word, "-")
	}
	return words
}

// stem is what word shares with its other forms: limite and limites, mélanger and mélangé.
func stem(word string) string {
	if len(word) > 3 {
		word = strings.TrimRight(word, "sx")
	}
	if len(word) > 3 {
		word = strings.TrimSuffix(word, "e")
	}
	for i := range word {
		if utf8.RuneCountInString(word[:i]) == 6 {
			return word[:i]
		}
	}
	return word
}

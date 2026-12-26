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

// placeholders are the values by which the model filled a member it made up, under a name that says so:
// category_dummy, category_fix_placeholder. The list is closed: those seen in the gate runs. Elsewhere
// they may mean something: « allergens: none ». A summary, which the model borrows from another type, is
// never one of these words alone.
var (
	placeholders     = wordSet("ignore ignored none placeholder x")
	placeholderNames = wordSet("dummy placeholder")
)

// negations turn a sentence over, in French and in English, without their accents; those that end in
// « n't » are told apart (isNegative). « ne » alone is enough: « ne … que » is as much to lose.
var negations = wordSet("ne n pas jamais sans aucun aucune rien ni non guere nul nulle " +
	"no not never nor none nothing nobody neither without cannot " +
	"cant wont doesnt didnt isnt arent wasnt werent hasnt havent hadnt shouldnt wouldnt couldnt mustnt neednt")

// common are the words that say nothing alone, in French and in English, without their accents. The ones
// that a piece of advice may turn on (« avant », « sauf », « plus ») are not among them.
var common = wordSet("a ai au aux avec c ce cela ces cet cette ceci ci comme d dans de des donc dont du elle elles en est et etait ete etre eux " +
	"fait faire il ils j je l la le les leur leurs lui ma mais me mes meme memes mon nos notre nous on ont ou par peut peuvent pour puis " +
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
	held      keys // the facts of the fiche and of the title
	stems     map[string]bool
	sentences map[string]bool // each one whole, for the negative ones
	raw       string          // the words as they are written, each line between line breaks
	links     Links
	emails    []string
	code      string
}

// Repeats reads rest, the members of a fiche that its schema names, and returns what tells whether the
// fiche loses nothing without borrowed, the object of one member that stands beside them. It does when
// each fact of borrowed is in rest or in title, each address and each code block in rest, and each of
// its sentences in rest or in title (holdsSentence). True and false tell something that no text of rest
// can, and what cannot be read repeats nothing.
func Repeats(title string, rest json.RawMessage) func(borrowed json.RawMessage) bool {
	fiche, err := readFiche(rest)
	if err != nil {
		return func(json.RawMessage) bool { return false }
	}
	text := title + "\n" + fiche.text
	r := repeated{
		stems: map[string]bool{}, sentences: map[string]bool{}, links: LinksOf(Item{Source: fiche.text}),
		emails: email.FindAllString(strings.ToLower(fiche.text), -1), code: codeText(fiche.code),
	}
	_, r.held = scan(text)
	for _, word := range foldedWords(text) {
		for part := range strings.SplitSeq(word, "-") {
			r.stems[stem(part)] = true
		}
	}
	for sentence := range sentencesOf(text) {
		r.sentences[foldedSentence(sentence)] = true
	}
	var raw strings.Builder
	for line := range strings.Lines(text) {
		raw.WriteString(" " + strings.Join(rawWords(line), " ") + " \n")
	}
	r.raw = raw.String()
	return r.repeats
}

func (r repeated) repeats(borrowed json.RawMessage) bool {
	added, err := readFiche(borrowed)
	if err != nil || added.flags {
		return false
	}
	if isPlaceholder(added.members) {
		return true
	}
	facts, _ := scan(added.text)
	if slices.ContainsFunc(facts, func(f fact) bool { return !r.held.holds(f) }) || len(r.links.missingFrom(added.text)) > 0 ||
		slices.ContainsFunc(bareAddress.FindAllString(added.text, -1), func(address string) bool { return !r.links.Has(address) }) ||
		slices.ContainsFunc(email.FindAllString(strings.ToLower(added.text), -1), func(s string) bool { return !slices.Contains(r.emails, s) }) ||
		!holdsCode(r.code, added.code) {
		return false
	}
	for sentence := range sentencesOf(added.text) {
		if !r.holdsSentence(sentence) {
			return false
		}
	}
	return true
}

// isPlaceholder tells whether members, a member alone, is a placeholder by its name and by its value.
func isPlaceholder(members map[string]any) bool {
	for name, value := range members {
		text, ok := value.(string)
		named := name == "summary" ||
			slices.ContainsFunc(strings.Split(strings.ToLower(name), "_"), func(part string) bool { return placeholderNames[part] })
		if !ok || !named || !placeholders[strings.ToLower(strings.TrimSpace(text))] {
			return false
		}
	}
	return len(members) == 1
}

// holdsSentence tells whether the fiche or its title says sentence already. A negative one must be there
// whole: the words do not tell what a negation bears on. Otherwise nearly all its words must be there
// (newWordsShare), and those that no word list knows, such as S3 or C++, as they are written; so must the
// whole of a sentence that holds no other word.
func (r repeated) holdsSentence(sentence string) bool {
	if isNegative(sentence) {
		return r.sentences[foldedSentence(sentence)]
	}
	raw := rawWords(sentence)
	words, missing := 0, 0
	for _, written := range raw {
		if isSpecial(written) {
			if !r.holdsRaw(written) {
				return false
			}
			continue
		}
		for _, word := range foldedWords(written) {
			if value, ok := numberOf(word); ok {
				if value != 1 && !r.held.has(strconv.Itoa(value)) { // « un » and « one » are articles too
					return false
				}
				continue
			}
			for part := range strings.SplitSeq(word, "-") {
				if part == "" || common[part] {
					continue
				}
				words++
				if !r.stems[stem(part)] {
					missing++
				}
			}
		}
	}
	if words == 0 {
		return len(raw) == 0 || r.holdsRaw(raw...)
	}
	return missing*newWordsShare <= words
}

// holdsRaw tells whether one line of the fiche or its title has words in a row, as they are written.
func (r repeated) holdsRaw(words ...string) bool {
	return strings.Contains(r.raw, " "+strings.Join(words, " ")+" ")
}

// sentencesOf yields the sentences and the lines of text.
func sentencesOf(text string) func(yield func(string) bool) {
	return func(yield func(string) bool) {
		for start := 0; start < len(text); {
			end := sentenceEnd(text, start)
			if !yield(text[start:end]) {
				return
			}
			start = end
		}
	}
}

// apostrophes writes every apostrophe alike, and Markdown marks away.
var apostrophes = strings.NewReplacer("\u2019", "'", "\u2018", "'", "\u02bc", "'", "*", "", "`", "")

// foldedSentence is sentence without what two writings of it may differ by: its case, its accents, its
// spaces, its apostrophes, its marks and the punctuation around it.
func foldedSentence(sentence string) string {
	return strings.Trim(naming.CategoryKey(apostrophes.Replace(sentence)), " .,;:!?…")
}

// isNegative tells whether sentence holds a negation.
func isNegative(sentence string) bool {
	words := strings.FieldsFunc(foldedSentence(sentence), func(r rune) bool { return r != '\'' && !unicode.IsLetter(r) })
	return slices.ContainsFunc(words, func(word string) bool {
		return strings.HasSuffix(word, "n't") || slices.ContainsFunc(strings.Split(word, "'"), func(part string) bool { return negations[part] })
	})
}

// rawWords returns the words of text as they are written, without the punctuation around them.
func rawWords(text string) []string {
	words := strings.FieldsFunc(apostrophes.Replace(text), func(r rune) bool {
		return unicode.IsSpace(r) || strings.ContainsRune("'\"«»“”()[]{}", r)
	})
	for i, word := range words {
		words[i] = strings.Trim(word, ".,;:!?…")
	}
	return slices.DeleteFunc(words, func(word string) bool { return word == "" })
}

// isSpecial tells whether word, as it is written, means something that its letters do not tell: S3, C++,
// C#, ½, €, a word of one or two letters that is no common one, or US, which is « us » without its
// capitals. The names, the options and the addresses are
// facts or links, looked for apart.
func isSpecial(word string) bool {
	if strings.ContainsAny(word, "=_/@") {
		return false
	}
	letters, digits := false, false
	for _, r := range word {
		switch {
		case unicode.IsSymbol(r), r == '#', unicode.IsNumber(r) && !unicode.IsDigit(r):
			return true
		case unicode.IsLetter(r):
			letters = true
		case unicode.IsDigit(r):
			digits = true
		}
	}
	if known, size := common[strings.ToLower(word)], utf8.RuneCountInString(word); known {
		return size > 1 && word == strings.ToUpper(word)
	} else if size <= 2 {
		return letters
	}
	return letters && digits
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

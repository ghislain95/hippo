package factcheck

import (
	"iter"
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/naming"
)

// This file finds what a capture note asks Hippo to search or to compare, and judges the question that may
// leave for it (RG-158). The AI must agree too: a word found here is not enough to search.

// MaxQuestionLength is the longest question that may leave, in characters.
const MaxQuestionLength = 200

// requestWords ask for something that the content may lack, without their accents.
var requestWords = wordSet("cherche cherches cherchez chercher recherche recherches recherchez rechercher " +
	"trouve trouves trouvez trouver verifie verifies verifiez verifier regarde regardes regardez regarder " +
	"renseigne renseignez renseigner ajoute ajoutes ajoutez ajouter complete completes completez completer " +
	comparing + " mieux combien")

// comparing are the words of a request that ask for a comparison; « par rapport » is one too, in a question.
const comparing = "compare compares comparez comparer comparaison comparaisons difference differences"

var (
	comparingWords = wordSet(comparing)
	relative       = regexp.MustCompile(`(?i)\bpar\s+rapport\b`)
	// online says that a comparison is to be made with what the web tells.
	online = regexp.MustCompile(`(?i)\b(?:internet|web|en\s+ligne)\b`)
	// lookingWords ask to look at something, perhaps at what is compared: they ask for no search beside a
	// comparison, « regarde la différence avec Parlotte ».
	lookingWords = wordSet("regarde regardes regardez regarder")
)

// A word asks at the head of its clause: first of its sentence, or after one of these.
var (
	// clauseMarks end a clause inside a sentence.
	clauseMarks = ",;:(«“\"/|"
	linking     = wordSet("et puis")
	// leads ask politely for the verb after them, or carry a noun: « fais une recherche ».
	leads = []string{
		" peux tu ", " tu peux ", " pourrais tu ", " tu pourrais ", " pouvez vous ", " vous pouvez ", " pourriez vous ", " merci de ",
		" il faudrait ", " faudrait ", " il faut ", " que tu ", " dis moi ", " stp ", " svp ", " fais une ", " fais la ", " faire une ", " quoi la ",
	}
	// toDo are the infinitives that ask after « à »: « à regarder » is a plan of the user.
	toDo = wordSet("comparer chercher rechercher")
	// whichOne comes before « différence » alone.
	whichOne = wordSet("quelle quelles")
	// better comes before « mieux », which tells more often how something or someone is: « Maud va mieux ».
	better = []string{" y a ", " y a t il "}
	// toHimself are the pronouns that a finite verb takes after a lead: « Fictor se trouve à Brest » asks
	// nothing.
	toHimself = wordSet("me m nous")
)

// The kinds of a request (RG-158).
const (
	RequestWeb     = "web"
	RequestCompare = "compare"
)

// accentedRequests are those of requestWords that have accents, as they are written: with others, or with
// some where these have none, the letters tell the past, « trouvé », « vérifié ».
var accentedRequests = wordSet("vérifie vérifies vérifiez vérifier complète complètes complétez compléter différence différences")

var (
	// refusing words turn the request after them over, with a pronoun between or not: « ne me cherche ».
	refusing = wordSet("ne n sans pas jamais")
	// refused words turn the request before them over: « cherche pas ».
	refused  = wordSet("pas rien jamais")
	pronouns = wordSet("me m te t se s le la l les lui leur nous vous y en")
)

var (
	noteWord = regexp.MustCompile(`[\p{L}\p{M}]+`)
	// noteMarks end a sentence of a note, with the quotation marks that close after them. A dash between two
	// spaces is one: it follows the date of a part of the note (RG-04) too.
	noteMarks = regexp.MustCompile(`[.!?…;]+(?:[ \x{a0}\x{202f}]?[»”")])*|[\n\x{2028}\x{2029}]|\s[-–—]\s`)
	// titleParts stand between a title and the name of its site.
	titleParts = regexp.MustCompile(`\s[|·–—-]\s`)
)

var (
	// cutWords are written with a dot that ends no sentence before a number or a small letter: « nov. 2026 ».
	cutWords = wordSet("janv fevr avr juil sept oct nov dec env")
	// titles are written with a dot that ends no sentence before a name: « M. Fictor ».
	titles = wordSet("m mm mme dr pr")
)

// hiddenAddress stands for each byte of an address: neither its words nor its dots are those of a sentence.
const hiddenAddress = "\x00"

// RequestIn returns the passages of note, a capture note, that ask for something, one a line, "" when there
// is none. A passage goes from the first word of a request, at the head of its clause, to the end of its
// sentence, or to a semicolon, a parenthesis or a dash before; a question without such a word is one whole.
// A sentence that sources, the content and the title of the item, hold word for word is none: the share
// extension may have written it (RG-01).
func RequestIn(note string, sources ...string) string {
	note = visible(note)
	hidden := withoutAddressWords(note)
	page := pageOf(sources)
	var passages []string
	for start, end := 0, 0; start < len(note); start = end {
		end = noteSentenceEnd(hidden, start)
		from, to := start, end
		if at, asks := requestStart(hidden[start:end]); asks {
			from += at
			if stop := strings.IndexAny(hidden[from:end], "()"); stop >= 0 {
				to = from + stop
			}
		} else if !isQuestion(hidden[start:end]) {
			continue
		}
		if !page.holds(hidden[start:end]) && !page.holds(hidden[from:to]) {
			passages = append(passages, strings.Trim(note[from:to], " \t\r\n\u00a0\u202f\u2028\u2029;-–—"))
		}
	}
	return strings.Join(passages, "\n")
}

// RequestOf returns the passages of request, as RequestIn gives them, that ask for a comparison, all of them
// when none does; or those for the web, "" when there is none: a passage that only compares is not one, so
// that the name of a fiche to compare, perhaps a private one, is no word of a search. A passage that asks for
// both, or that names the web, is of both kinds.
func RequestOf(kind, request string) string {
	var ofKind []string
	for passage := range strings.SplitSeq(request, "\n") {
		hidden := withoutAddressWords(passage)
		if comparison := compares(hidden); comparison == (kind == RequestCompare) || comparison && searches(hidden) {
			ofKind = append(ofKind, passage)
		}
	}
	if len(ofKind) == 0 && kind == RequestCompare {
		return request
	}
	return strings.Join(ofKind, "\n")
}

// compares tells whether passage, whose addresses are hidden, names a comparison, wherever it does.
func compares(passage string) bool {
	for asked := range asking(passage) {
		if comparingWords[asked.word] {
			return true
		}
	}
	return relative.MatchString(passage)
}

// searches tells whether passage, whose addresses are hidden, asks for a search too, or names the web.
func searches(passage string) bool {
	for asked := range asking(passage) {
		if asked.leads && !comparingWords[asked.word] && !lookingWords[asked.word] {
			return true
		}
	}
	return online.MatchString(passage)
}

// Asking is a request of a capture note, to judge the question that the AI wrote for it.
type Asking struct {
	Note    string   // the capture note
	Request string   // its passages of one kind, as RequestOf gives them
	Sources []string // the content of the item, never a title that the AI may have written: it read the note
	// Read are the texts that the AI wrote of an image, which has no other. The AI read the note too: they
	// tell the numbers of the image, never that a word of the note may leave.
	Read []string
}

// Private returns the words and the numbers that only the rest of the note says, beside its request: they
// never leave. A word of two letters is one too, « Jo », which the question of the content may repeat
// (OnlyInNote). The words that ask tell nothing of the user.
func (a Asking) Private() Words {
	private := onlyInNoteShort(visible(a.Note), a.known()...)
	for word := range requestWords {
		delete(private.words, singular(word))
	}
	return private
}

// Allows tells whether question may leave for the request: on one line, of MaxQuestionLength characters at
// most, without an address nor the name of a site, without a number that neither the request nor the item
// holds, and without a word that only the rest of the note says. Another one is dropped, never cut nor
// corrected.
func (a Asking) Allows(question string) bool {
	question = strings.TrimSpace(question)
	return a.Request != "" && question != "" && utf8.RuneCountInString(question) <= MaxQuestionLength &&
		!strings.ContainsFunc(question, breaksLine) &&
		!HoldsAddress(visible(question)) && !siteName.MatchString(visible(question)) &&
		Invented(visible(question), slices.Concat(a.known(), a.Read)...) == 0 &&
		!a.Private().In(question)
}

// known are the texts that a question may repeat.
func (a Asking) known() []string { return append([]string{a.Request}, a.Sources...) }

func breaksLine(r rune) bool { return unicode.IsControl(r) || r == '\u2028' || r == '\u2029' }

// withoutAddressWords is text with every address hidden, at the same offsets. The punctuation after an
// address stays.
func withoutAddressWords(text string) string {
	for _, pattern := range []*regexp.Regexp{linkPattern, bareAddress, email} {
		text = pattern.ReplaceAllStringFunc(text, func(address string) string {
			length := len(trimLink(address))
			return strings.Repeat(hiddenAddress, length) + address[length:]
		})
	}
	return text
}

// noteSentenceEnd returns the end of the sentence that starts at text[start:]. A note is written fast: a
// sentence may start with a small letter, which sentenceEnd refuses, and what is wrongly left in a request
// could leave for the internet, so a doubt ends it.
func noteSentenceEnd(text string, start int) int {
	for _, at := range noteMarks.FindAllStringIndex(text[start:], -1) {
		from, end := start+at[0], start+at[1]
		marks, rest := text[from:end], text[end:]
		switch {
		case strings.ContainsAny(marks, "!?;\n\u2028\u2029"):
			return end
		case marks != "." && saysNothingYet(text[start:from]):
			continue // « Cherche… le prix »
		case marks == "." && (startsWord(rest) || endsShortened(text[start:from], rest)):
			continue // « 3.5 », « nov. 2026 »
		}
		return end
	}
	return len(text)
}

// saysNothingYet tells whether sentence, cut by an ellipsis, asks for something without saying what.
func saysNothingYet(sentence string) bool {
	at, asks := requestStart(sentence)
	if !asks {
		return false
	}
	for word := range tellingWords(sentence[at:]) {
		if !requestWords[word] {
			return false
		}
	}
	return true
}

// startsWord tells whether rest, after a dot, goes on without a space.
func startsWord(rest string) bool {
	r, size := utf8.DecodeRuneInString(rest)
	return size > 0 && !unicode.IsSpace(r)
}

// endsShortened tells whether the dot between before and rest is that of a shortened word.
func endsShortened(before, rest string) bool {
	word := before[strings.LastIndexFunc(before, unicode.IsSpace)+1:]
	word = naming.CategoryKey(strings.Trim(word, "«»\"'()"))
	next, _ := utf8.DecodeRuneInString(strings.TrimLeftFunc(rest, unicode.IsSpace))
	return cutWords[word] && (unicode.IsDigit(next) || unicode.IsLower(next)) || titles[word] && unicode.IsUpper(next)
}

// requestStart returns the offset of the first word of sentence that asks for something at the head of its
// clause.
func requestStart(sentence string) (int, bool) {
	for asked := range asking(sentence) {
		if asked.leads {
			return asked.start, true
		}
	}
	return 0, false
}

// askingWord is a word of a sentence that may ask: where it starts, without its case nor its accents, and
// whether it leads its clause.
type askingWord struct {
	start int
	word  string
	leads bool
}

// asking yields the words of sentence that may ask for something and that no negation turns over.
func asking(sentence string) iter.Seq[askingWord] {
	words := noteWord.FindAllStringIndex(sentence, -1)
	word := func(i int) string { return strings.ToLower(naming.NFC(sentence[words[i][0]:words[i][1]])) }
	joined := func(i int) bool { // words i and i+1, without punctuation between them
		return i >= 0 && i+1 < len(words) && strings.Trim(sentence[words[i][1]:words[i+1][0]], " \t\u00a0\u202f-'’") == ""
	}
	return func(yield func(askingWord) bool) {
		for i := range words {
			written := word(i)
			folded := naming.CategoryKey(written)
			if !requestWords[folded] || written != folded && !accentedRequests[written] {
				continue
			}
			before, own := i-1, i-1 // the words before its pronouns, and before those of a request
			for joined(before) && pronouns[word(before)] {
				before--
			}
			if joined(before) && refusing[word(before)] || joined(i) && refused[word(i+1)] {
				continue
			}
			infinitive := strings.HasSuffix(folded, "er")
			for joined(own) && (toHimself[word(own)] || infinitive && pronouns[word(own)]) {
				own--
			}
			leads := own < 0 || !joined(own) && strings.ContainsAny(sentence[words[own][1]:words[own+1][0]], clauseMarks)
			if !leads && joined(own) {
				leads = leadsTo(folded, wordRun(sentence[:words[own][1]]))
			}
			if folded == "mieux" {
				leads = endsWith(wordRun(sentence[:words[i][0]]), better)
			}
			if !yield(askingWord{start: words[i][0], word: folded, leads: leads}) {
				return
			}
		}
	}
}

// leadsTo tells whether before, the words that come before word without a mark between them, put it at the
// head of its clause.
func leadsTo(word, before string) bool {
	fields := strings.Fields(before)
	last := fields[len(fields)-1]
	return linking[last] || last == "a" && toDo[word] || whichOne[last] && comparingWords[word] || endsWith(before, leads)
}

// endsWith tells whether run, as wordRun gives it, ends with one of ends.
func endsWith(run string, ends []string) bool {
	return slices.ContainsFunc(ends, func(end string) bool { return strings.HasSuffix(run, end) })
}

// isQuestion tells whether sentence, whose addresses are hidden, is a question: the « ? » inside an address
// makes none.
func isQuestion(sentence string) bool {
	before, _, found := strings.Cut(sentence, "?")
	return found && noteWord.MatchString(before)
}

// minCopiedWords is the number of words from which a part of a sentence of the page is copied from it: a
// shorter one is there by chance, « cherche le prix ».
const minCopiedWords = 4

// page holds the texts that came with an item: their words, and those of each of their sentences.
type page struct {
	words     string
	sentences map[string]bool
}

func pageOf(sources []string) page {
	p := page{sentences: map[string]bool{}}
	for _, source := range sources {
		source = visible(source)
		p.words += wordRun(source)
		for sentence := range sentencesOf(titleParts.ReplaceAllString(source, "\n")) {
			p.sentences[wordRun(sentence)] = true
		}
	}
	return p
}

// holds tells whether passage is a sentence of p, or a part of one of minCopiedWords or more. The share
// extension may cut its last word.
func (p page) holds(passage string) bool {
	run := wordRun(passage)
	return p.sentences[run] || strings.Count(run, " ") > minCopiedWords && strings.Contains(p.words, strings.TrimSuffix(run, " "))
}

// wordRun is the words and the numbers of text, without their case nor their accents, a space around each.
func wordRun(text string) string {
	words := strings.FieldsFunc(naming.CategoryKey(text), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) })
	return " " + strings.Join(words, " ") + " "
}

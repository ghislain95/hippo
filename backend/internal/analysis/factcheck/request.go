package factcheck

import (
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/naming"
)

// This file finds what a capture note asks Hippo to search or to compare, and judges the question that may
// leave for it (RG-158). The rule is positive (capture-note design D13): a known form asks, everything else
// asks nothing, since what is wrongly heard could leave for the internet. The AI must agree too.

// MaxQuestionLength is the longest question that may leave, in characters.
const MaxQuestionLength = 200

// The kinds of a request (RG-158).
const (
	RequestWeb     = "web"
	RequestCompare = "compare"
)

// The words that ask, without their accents.
const (
	seekingWords   = "cherche cherches cherchez chercher"
	comparingWords = "compare compares comparez comparer comparaison comparaisons difference differences"
	finding        = "trouve trouves trouvez trouver verifie verifies verifiez verifier regarde regardes regardez regarder " +
		"ajoute ajoutes ajoutez ajouter complete completes completez completer recherche recherches recherchez rechercher " +
		"renseigne renseignez renseigner"
	fewWords = "deux trois quatre cinq six sept huit neuf dix"
)

var (
	seeking   = wordSet(seekingWords)   // they ask whatever follows, « Cherche prix », but for companions
	comparing = wordSet(comparingWords) // they ask for a comparison, as « par rapport »
	// requestWords add the verbs that ask before a complement alone (opens), and « combien », « y a mieux ».
	requestWords = wordSet(seekingWords + " " + comparingWords + " " + finding + " mieux combien")
	// accentedRequests are those that have accents, as they are written: with others, or with some where these
	// have none, the letters tell the past, « trouvé », « vérifié ».
	accentedRequests = wordSet("vérifie vérifies vérifiez vérifier complète complètes complétez compléter différence différences")
)

// What stands before a word that asks: it stands at the head of its clause, or after one of these.
var (
	linking = wordSet("et puis")
	// clauseMark parts two clauses; a comma or a colon inside a number does not.
	clauseMark = regexp.MustCompile(`[;()«“"/|…]|\.{2,}|[,:](?:[^0-9]|$)`)
	// leads carry a word that asks, an infinitive too, or « faire une » and a noun. « Il faut » is none: it plans.
	leads = []string{
		" dis moi ", " stp ", " svp ", " fais ", " fais moi ", " quoi ", " aimerais que tu ", " voudrais que tu ", " veux que tu ",
		" peux tu ", " tu peux ", " pourrais tu ", " tu pourrais ", " pouvez vous ", " vous pouvez ", " pourriez vous ", " merci de ",
	}
	// better come before « mieux », which tells more often how someone is: « Maud va mieux ».
	better = []string{" y a ", " y a t il "}
	// inside may stand between a lead and its word: « tu peux me trouver », « fais une recherche ».
	inside = wordSet("me m te t se s le la l les lui leur nous vous y en une des quelle quelles")
	// refusing and refused turn a request over, before and after it: « sans comparer », « cherche pas ».
	refusing = wordSet("ne n sans pas jamais aucune")
	refused  = wordSet("pas rien jamais")
)

// What follows a verb that asks.
var (
	// companions bring someone rather than a thing to find, and his tell of the user right after them.
	companions = wordSet("avec pour chez")
	his        = wordSet("mon ma mes moi nous notre nos")
	// hollow words say nothing of what to find: « regarde ça ce soir avec Jeanne ».
	hollow = wordSet("ca cela le la les l un une du " + fewWords + " tout tous ce cet cette aussi ensemble vite encore plus tard d abord apres temps moment creneau " +
		"minute minutes soir midi matin aprem week end weekend semaine prochain prochaine demain aujourd hui lundi mardi mercredi jeudi vendredi samedi dimanche")
	// passing words may stand before the complement: « renseigne-toi sur », « trouve tous les avis ».
	passing = wordSet("toi moi vous nous aussi plutot donc juste vite tout tous toute toutes")
	// openers start a complement. The last ones are what pages lack, without its article.
	openers = wordSet("le la les l un une des du " + fewWords + " son sa ses leur leurs ce cet cette ces quel quelle quels quelles lequel laquelle mieux moins plus sur internet " +
		"prix tarif tarifs avis date dates version versions alternative alternatives adresse horaires taille poids dimensions duree auteur marque " +
		"modele modeles notice documentation doc infos")
	// indirect start a question, which asks nothing about someone: « regarde si Maud vient ».
	indirect = wordSet("si s qui combien comment pourquoi quand")
	// governing come before a « c'est » that belongs to the request: « vérifie si c'est fait en Suisse ».
	governing = wordSet("si que qui ou combien comment pourquoi quand quoi")
	// figures count what to find: « trouve 3 alternatives ».
	figures = regexp.MustCompile(`^\s*[0-9]+\s+$`)
)

// The forms of a question about a thing: « Idée cadeau pour Maman ? » has none.
var (
	interrogative = wordSet("quel quelle quels quelles lequel laquelle lesquels lesquelles quoi combien comment pourquoi existe existent")
	// itself and then ofThing: « ça tient au gel ? », « que vaut ce modèle ? ».
	itself  = wordSet("ca cela que")
	ofThing = wordSet("sert marche tient vaut coute fonctionne change contient pese mesure dure")
	third   = wordSet("il elle ils elles on ce") // after a hyphen: « veux-tu » asks someone
	// noName have a capital when they open a question, « Vendu où ? », or always, and are no name.
	noName = wordSet("vendu vendue fabrique fabriquee dispo disponible acheter sorti sortie ouvert compatible livraison web google")
)

// The marks of a note, and the words that end no sentence.
var (
	// aside starts what the user adds to his request: « Cherche le prix, c'est pour Maud ».
	aside = regexp.MustCompile(`(?i),\s*(?:j['’]|(?:c['’ ]?est|pour|avec|chez|je|on|nous|mon|ma|mes)(?:\P{L}|$))|[\s,](?:car|parce)(?:\P{L}|$)`)
	// dangling words end a passage that another one follows.
	dangling = regexp.MustCompile(`(?i)(?:[\s,]+(?:et|puis))+[\s,]*$`)
	// onWeb says that a comparison is to be made with what the web tells.
	onWeb    = regexp.MustCompile(`(?i)\s*(?:\bsur\s+(?:le\s+)?)?\b(?:internet|web|en\s+ligne)\b`)
	noteWord = regexp.MustCompile(`[\p{L}\p{M}]+`)
	// noteMarks end a sentence of a note, with the quotation marks that close after them. A dash between two
	// spaces is one: it follows the date of a part of the note (RG-04) too.
	noteMarks = regexp.MustCompile(`[.!?…;]+(?:[ \x{a0}\x{202f}]?[»”")])*|[\n\x{2028}\x{2029}]|\s[-–—]\s`)
	// titleParts stand between a title and the name of its site.
	titleParts = regexp.MustCompile(`\s[|·–—-]\s`)
	// cutWords are written with a dot that ends no sentence before a number or a small letter: « nov. 2026 ».
	cutWords = wordSet("janv fevr avr juil sept oct nov dec env")
	// titles are written with a dot that ends no sentence before a name: « M. Fictor ».
	titles = wordSet("m mm mme dr pr")
)

// hiddenAddress stands for each byte of an address: neither its words nor its dots are those of a sentence.
const hiddenAddress = "\x00"

// RequestIn returns the passages of note, a capture note, that ask for something, one a line, "" when there
// is none. A passage goes from the word that asks to the next one that does, to the end of its sentence, or
// to what cut leaves out. The questions of the note count when nothing asks to search. sources, the content
// and the title of the item, tell the sentences copied from the page, which ask nothing (the share extension
// may have written them, RG-01), and the names that are no secret of the user: never a title that the AI may
// have written, since it read the note.
func RequestIn(note string, sources ...string) string {
	note = visible(note)
	page := pageOf(sources)
	request := page.requestsIn(note, false)
	if RequestOf(RequestWeb, request) == "" {
		request = page.requestsIn(note, true)
	}
	return request
}

// requestsIn is RequestIn, with the questions of note or without them.
func (p page) requestsIn(note string, questions bool) string {
	hidden := withoutAddressWords(note)
	var passages []string
	for start, end := 0, 0; start < len(note); start = end {
		end = noteSentenceEnd(hidden, start)
		sentence := wordsOf(hidden[start:end])
		if p.holds(sentence.text) {
			continue
		}
		found := sentence.requests(p)
		if len(found) == 0 && questions {
			found = sentence.question(p)
		}
		for _, at := range found {
			if p.holds(sentence.text[at[0]:]) {
				break // « À lire : trouve le meilleur NAS », the title of the page
			}
			passage, kept := note[start+at[0]:start+at[1]], wordsOf(sentence.text[at[0]:at[1]])
			if p.holds(kept.text) {
				continue
			}
			if kept.compares() && onWeb.MatchString(kept.text) && p.namesIn(kept, 0, len(kept.at)) {
				passage = onWeb.ReplaceAllString(passage, "") // the name is for the fiches alone
			}
			passages = append(passages, strings.Trim(passage, " \t\r\n\u00a0\u202f\u2028\u2029,:;-–—"))
		}
	}
	return strings.Join(passages, "\n")
}

// RequestOf returns the passages of request, as RequestIn gives them, that ask for a comparison, all of them
// when none does; or those for the web, "" when there is none: a passage that compares is not one, unless it
// names the web, so that the name of a fiche to compare, perhaps a private one, is no word of a search.
func RequestOf(kind, request string) string {
	var ofKind []string
	for passage := range strings.SplitSeq(request, "\n") {
		words := wordsOf(withoutAddressWords(passage))
		if compared := words.compares(); compared == (kind == RequestCompare) || compared && onWeb.MatchString(words.text) {
			ofKind = append(ofKind, passage)
		}
	}
	if len(ofKind) == 0 && kind == RequestCompare {
		return request
	}
	return strings.Join(ofKind, "\n")
}

// Asking is a request of a capture note, to judge the question that the AI wrote for it.
type Asking struct {
	Note    string   // the capture note
	Request string   // its passages of one kind, as RequestOf gives them
	Sources []string // the content of the item, never a title that the AI may have written: it read the note
	// Read are the texts that the AI wrote of an image, or of the shared preview of a post, which has no
	// other. The AI read the note too: they tell the numbers of the image, never that a word of the note may
	// leave.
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
		case marks == "." && (rest != "" && strings.TrimLeftFunc(rest, unicode.IsSpace) == rest || endsShortened(text[start:from], rest)):
			continue // « 3.5 », « nov. 2026 »
		}
		return end
	}
	return len(text)
}

// saysNothingYet tells whether sentence, cut by an ellipsis, asks for something without saying what.
func saysNothingYet(sentence string) bool {
	words := wordsOf(sentence)
	last := len(words.at) - 1
	for last >= 0 && common[words.folded(last)] {
		last--
	}
	return last >= 0 && requestWords[words.asking(last)] && words.folded(last) != "mieux"
}

// endsShortened tells whether the dot between before and rest is that of a shortened word.
func endsShortened(before, rest string) bool {
	word := before[strings.LastIndexFunc(before, unicode.IsSpace)+1:]
	word = naming.CategoryKey(strings.Trim(word, "«»\"'()"))
	next, _ := utf8.DecodeRuneInString(strings.TrimLeftFunc(rest, unicode.IsSpace))
	return cutWords[word] && (unicode.IsDigit(next) || unicode.IsLower(next)) || titles[word] && unicode.IsUpper(next)
}

// sentenceWords are the words of a sentence, or of a part of one, whose addresses are hidden.
type sentenceWords struct {
	text string
	at   [][]int
}

func wordsOf(text string) sentenceWords {
	return sentenceWords{text, noteWord.FindAllStringIndex(text, -1)}
}

// written is the word i in lower case, "" after the last one; folded is without its accents too.
func (w sentenceWords) written(i int) string {
	if i >= len(w.at) {
		return ""
	}
	return strings.ToLower(naming.NFC(w.text[w.at[i][0]:w.at[i][1]]))
}

func (w sentenceWords) folded(i int) string { return naming.CategoryKey(w.written(i)) }

// asking is the word i, folded, when it is one of requestWords, "" otherwise.
func (w sentenceWords) asking(i int) string {
	written, folded := w.written(i), w.folded(i)
	if !requestWords[folded] || written != folded && !accentedRequests[written] {
		return ""
	}
	return folded
}

// gap is what stands between the words i and i+1; joined tells whether it is an ellipsis or a hyphen at most.
func (w sentenceWords) gap(i int) string { return w.text[w.at[i][1]:w.at[i+1][0]] }

func (w sentenceWords) joined(i int) bool {
	return i >= 0 && i+1 < len(w.at) && strings.Trim(w.gap(i), " \t\u00a0\u202f-'’….") == ""
}

// next is the word after i, folded, "" when something parts them.
func (w sentenceWords) next(i int) string {
	if !w.joined(i) {
		return ""
	}
	return w.folded(i + 1)
}

// landing is the first word from i on that says something, "" without any.
func (w sentenceWords) landing(i int) string {
	for hollow[w.folded(i)] {
		i++
	}
	return w.folded(i)
}

// hyphened tells whether a hyphen joins the words i and i+1.
func (w sentenceWords) hyphened(i int) bool {
	return i+1 < len(w.at) && strings.ContainsAny(w.gap(i), "-‐‑")
}

// clauses are the first word of each clause and the one after its last.
func (w sentenceWords) clauses() [][2]int {
	var clauses [][2]int
	first := 0
	for i := 1; i <= len(w.at); i++ {
		if i == len(w.at) || linking[w.folded(i-1)] || clauseMark.MatchString(w.gap(i-1)) {
			clauses = append(clauses, [2]int{first, i})
			first = i
		}
	}
	return clauses
}

// requests returns where the requests of w, a sentence, stand: one a clause at most.
func (w sentenceWords) requests(p page) [][2]int {
	var found [][2]int
	for _, clause := range w.clauses() {
		for i := clause[0]; i < clause[1]; i++ {
			first, asks := w.asks(clause, i, p)
			if !asks {
				continue
			}
			if n := len(found); n > 0 {
				found[n-1][1] = w.at[clause[0]][0]
			}
			found = append(found, [2]int{w.at[first][0], len(w.text)})
			break
		}
	}
	for i, at := range found {
		found[i][1] = at[0] + p.cut(w.text[at[0]:at[1]])
	}
	return found
}

// asks tells whether the word i of clause asks for something, and from which word on.
func (w sentenceWords) asks(clause [2]int, i int, p page) (first int, asks bool) {
	word := w.asking(i)
	switch {
	case w.relates(i):
		return clause[0], true
	case word == "" || w.negated(i):
		return i, false
	case comparing[word] && strings.Contains(w.text, "?"):
		return clause[0], true
	case word == "mieux":
		return i, endsWith(w.run(clause[0], i), better)
	case !w.leads(clause[0], i):
		return i, false
	case isNoun(word):
		return clause[0], true
	case seeking[word]:
		return i, !companions[w.landing(i+1)]
	case word == "combien":
		return i, !p.namesIn(w, i, clause[1]) // « Combien je dois à Marc ? »
	}
	return i, comparing[word] || w.opens(i, clause[1], p)
}

// isNoun tells whether word, one of comparing, is a noun, which an article may precede.
func isNoun(word string) bool { return comparing[word] && !strings.HasPrefix(word, "compare") }

// leads tells whether the word i stands at the head of its clause, or after a lead. An infinitive but
// « chercher » and « comparer » only plans there: « trouver un moment avec Jeanne ».
func (w sentenceWords) leads(clause, i int) bool {
	own, word := i, w.folded(i)
	for own > clause && inside[w.folded(own-1)] {
		own--
	}
	switch toDo := seeking[word] || comparing[word]; {
	case i == clause && (toDo || !strings.HasSuffix(word, "er")), own == clause && isNoun(word), toDo && i == clause+1 && w.folded(clause) == "a":
		return true
	}
	return endsWith(strings.TrimSuffix(w.run(clause, own), "faire "), leads)
}

// run is the wordRun of the words from first to the one before end.
func (w sentenceWords) run(first, end int) string {
	return wordRun(w.text[w.at[first][0]:w.at[end][0]])
}

// endsWith tells whether run, as wordRun gives it, ends with one of ends.
func endsWith(run string, ends []string) bool {
	return slices.ContainsFunc(ends, func(end string) bool { return strings.HasSuffix(run, end) })
}

// opens tells whether a complement follows the verb i, « le prix », « s'il existe », and not only a moment.
// The clause of the verb ends before the word end.
func (w sentenceWords) opens(i, end int, p page) bool {
	finds := strings.HasPrefix(w.folded(i), "trouve")
	for passing[w.next(i)] {
		i++
	}
	word, after, landing := w.next(i), w.next(i+1), w.landing(i+1)
	switch {
	case landing == "" || companions[landing]:
		return false
	case itself[word] || inside[word] && w.hyphened(i): // « trouve-le moins cher »
		return after == "moins" || after == "plus" || after == "ailleurs" || after == "en" && (finds || w.next(i+2) == "ligne") ||
			word == "en" && (after == "un" || after == "une")
	case word == "en", word == "d":
		return after == "ligne" || after == "autre" || after == "autres"
	case word == "ou":
		return w.written(i+1) == "où"
	case word == "combien":
		return !p.namesIn(w, i+2, end)
	case indirect[word]:
		return !p.unknown(w, i+2)
	}
	return openers[word] || word == "quelque" && after == "chose" || figures.MatchString(w.gap(i))
}

// negated tells whether the word i is turned over: « sans le comparer ».
func (w sentenceWords) negated(i int) bool {
	before := i - 1
	for w.joined(before) && inside[w.folded(before)] {
		before--
	}
	return w.joined(before) && refusing[w.folded(before)] || refused[w.next(i)]
}

func (w sentenceWords) relates(i int) bool { return w.folded(i) == "par" && w.next(i) == "rapport" }

// compares tells whether w names a comparison, wherever it does.
func (w sentenceWords) compares() bool {
	for i := range w.at {
		if w.relates(i) || comparing[w.asking(i)] && !w.negated(i) {
			return true
		}
	}
	return false
}

// question returns where the question of w, a sentence, stands: from the start of its last clause that has
// the form of one, so that its verb may leave, to its mark. One that names someone asks nothing.
func (w sentenceWords) question(p page) [][2]int {
	mark := strings.IndexByte(w.text, '?')
	for _, clause := range slices.Backward(w.clauses()) {
		for i := clause[0]; mark >= 0 && i < clause[1]; i++ {
			first := clause[0]
			if !w.questions(first, i) {
				continue
			}
			if i == 1 && !w.hyphened(1) && p.unknown(w, 0) {
				first = 1 // « Maud quelle taille ? »: the capital of a first word tells nothing, it stays out
			}
			from := w.at[first][0]
			passage, _, _ := strings.Cut(w.text[from:mark+1], "(")
			asked := wordsOf(w.text[:from+len(passage)])
			// The verb of an inversion may open the sentence: « Coupe-t-il bien ? ».
			if w.folded(first) == "pourquoi" && w.next(first) == "pas" || p.namesIn(asked, max(first, 1-i), len(asked.at)) {
				return nil
			}
			return [][2]int{{from, from + p.cut(passage)}}
		}
	}
	return nil
}

// questions tells whether the word i makes a question of the clause that starts at the word clause.
func (w sentenceWords) questions(clause, i int) bool {
	word, next := w.folded(i), w.next(i)
	switch {
	case interrogative[word], w.written(i) == "où", itself[word] && ofThing[next], word == "y" && next == "a",
		word == "est" && next == "ce" && strings.HasPrefix(w.next(i+1), "qu"):
		return true
	case word == "c" && next == "est" && i == clause: // « C'est pour Maud ? » tells for whom
		landing := w.landing(i + 2)
		return landing != "" && !companions[landing]
	}
	return w.hyphened(i) && (third[w.folded(i+1)] || w.folded(i+1) == "t" && w.hyphened(i+1) && third[w.folded(i+2)])
}

// cut returns the length of what a passage keeps: neither what a parenthesis adds, nor what tells of the user
// (aside), nor, but in a comparison, a clause after the first that names someone, « et envoie-le à Marc »,
// nor for whom or with whom it is, « cherche un vélo pour Nino ».
func (p page) cut(passage string) int {
	if at := strings.IndexAny(passage, "()"); at >= 0 {
		passage = passage[:at]
	}
	if at := aside.FindStringIndex(passage); at != nil {
		passage = passage[:at[0]]
	}
	words := wordsOf(passage)
	if !words.compares() {
		passage = passage[:p.nameless(words)]
	}
	return len(dangling.ReplaceAllString(passage, ""))
}

// nameless returns the length of what comes in w before what names someone.
func (p page) nameless(w sentenceWords) int {
	for n, clause := range w.clauses() {
		if n > 0 && p.namesIn(w, clause[0], clause[1]) {
			return w.at[clause[0]][0]
		}
		adds := -1 // the word that starts what the clause adds
		for i := clause[0]; i < clause[1]; i++ {
			switch word := w.folded(i); {
			case word == "c" && w.next(i) == "est" && i > clause[0] && !governing[w.folded(i-1)]:
				adds = i // « Cherche le prix c'est l'anniv de Léa »
			case companions[word] && (adds < 0 || companions[w.folded(adds)]):
				adds = i
			case adds >= 0 && (p.unknown(w, i) || companions[w.folded(i-1)] && his[word]):
				return w.at[adds][0]
			}
		}
	}
	return len(w.text)
}

// unknown tells whether the word i of w may name someone: it has a capital, and neither p nor the language
// tells it.
func (p page) unknown(w sentenceWords, i int) bool {
	if i >= len(w.at) {
		return false
	}
	first, _ := utf8.DecodeRuneInString(w.text[w.at[i][0]:])
	word := w.folded(i)
	return unicode.IsUpper(first) && !strings.Contains(p.words, " "+word+" ") &&
		!slices.ContainsFunc([]map[string]bool{common, negations, requestWords, hollow, passing, openers, indirect, interrogative, ofThing, noName},
			func(known map[string]bool) bool { return known[word] })
}

// namesIn tells whether w holds an unknown name from its word first to the one before end.
func (p page) namesIn(w sentenceWords, first, end int) bool {
	for i := first; i < end; i++ {
		if p.unknown(w, i) {
			return true
		}
	}
	return false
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

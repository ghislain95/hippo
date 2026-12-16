package newswriting

import (
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/naming"
)

// The checks of a text (RG-119, RG-120, design D8, D9). What the code cannot see is left to the
// prompt: a fact without any figure, a figure tied to the wrong thing, an advice in other words.

// minForecastMedia is the number of media that must quote a price forecast (RG-120).
const minForecastMedia = 2

// The usual wordings of a price target and of an investment advice, in a text as key writes it. A
// forecast told with its author may hold a target; nothing may hold an advice.
var (
	targets = regexp.MustCompile(`objectifs? de cours|potentiel de hausse|price target`)
	// advice is about shares: « vendre la filiale » and « racheter ses actions » are facts of a
	// company, and « vendre des actions » is nearly always one of its owners.
	advice = regexp.MustCompile(`\b(?:(?:acheter|vendre|conserver) (?:l'action|les actions|le titre|les titres)|acheter des (?:actions|titres)|` +
		`recommandation (?:d'achat|de vente)|recommande(?:nt|r)? l'achat|surponderer)\b`)
	// ratedBuy is the rating of a share, « Octelis passe à l'achat », « maintient Octelis à l'achat »,
	// once purchase is taken out of the text: what is bought in a shop, « une aide à l'achat d'un
	// vélo ». « Plus cher à l'achat » is no rating.
	ratedBuy = regexp.MustCompile(`\b(?:passe(?:nt|r)?|est|sont|reste(?:nt)?|(?:maintient|maintiennent|releve(?:nt)?|place(?:nt)?|note(?:nt)?)(?: \S+){0,4}) a l'achat\b|\ba l'achat sur\b`)
	purchase = regexp.MustCompile(`\b(?:aides?|primes?|bonus|frais|prix|taxes?) a l'achat\b|\ba l'achat (?:d'|de |du |des )`)
	// namedAdvice is an advice on a company by its name, in a text as written: « recommande de vendre
	// Octelis », not « recommande de vendre la filiale ».
	namedAdvice = regexp.MustCompile(`(?i:(?:recommande|conseille)(?:nt|r)? (?:d['’]acheter|de (?:vendre|conserver|garder))) \p{Lu}`)
)

// isAdvice tells whether text, as written, holds an investment advice.
func isAdvice(text string) bool {
	plain := key(text)
	return advice.MatchString(plain) || ratedBuy.MatchString(purchase.ReplaceAllString(plain, "")) || namedAdvice.MatchString(text)
}

// nobody are the words, as key writes them, that do not name the author of a forecast: « selon les
// analystes » tells who speaks no more than « selon le marché ».
var nobody = wordSet(`le la les l un une des de du d et ou aux au ce ces cet cette ses son sa leur leurs
	certains certaines plusieurs quelques nombreux nombreuses divers
	analyste analystes banque banques banquier banquiers bourse bourses broker brokers courtier courtiers
	economiste economistes expert experts experte expertes gerant gerants investisseur investisseurs
	marche marches media medias observateur observateurs operateur operateurs presse professionnel professionnels
	source sources specialiste specialistes stratege strateges trader traders
	the a an some several analyst analysts bank banks economist economists investor investors market markets`)

func wordSet(list string) map[string]bool {
	set := map[string]bool{}
	for word := range strings.FieldsSeq(list) {
		set[word] = true
	}
	return set
}

// institutions are the authors that common words alone name.
var institutions = regexp.MustCompile(`\bbanque (?:centrale|mondiale)\b|\b(?:central|world) bank\b`)

// isNamed tells whether author, as written, names somebody: a word with a capital, other than those
// anybody could be called by, unless they are one of the institutions.
func isNamed(author string) bool {
	if strings.ContainsFunc(author, unicode.IsUpper) && institutions.MatchString(key(author)) {
		return true
	}
	for word := range strings.FieldsFuncSeq(author, func(r rune) bool { return !isWordRune(r) }) {
		if strings.ContainsFunc(word, unicode.IsUpper) && !nobody[key(word)] {
			return true
		}
	}
	return false
}

// check keeps of written what the events sent support, and returns what it removed. The first text
// of an event counts.
func (w *Writer) check(written []writtenEvent, sent []writeEvent) (texts []edition.Text, removed []Removal) {
	told := map[int]bool{}
	for _, e := range written {
		i := slices.IndexFunc(sent, func(s writeEvent) bool { return s.Event == *e.Event })
		if i < 0 || told[*e.Event] {
			continue
		}
		told[*e.Event] = true
		text := edition.Text{Event: *e.Event}
		for _, s := range e.Sentences {
			sentence, reason := w.checkSentence(s, sent[i].Articles)
			if reason != "" {
				removed = append(removed, Removal{Event: *e.Event, Text: *s.Text, Reason: reason})
				continue
			}
			text.Sentences = append(text.Sentences, sentence)
		}
		if reason := w.checkTitle(*e.Title, sent[i].Articles); reason != "" {
			removed = append(removed, Removal{Event: *e.Event, Title: true, Text: *e.Title, Reason: reason})
		} else {
			text.Title = *e.Title
		}
		texts = append(texts, text)
	}
	return texts, removed
}

// checkSentence returns s with the articles of its event it names, or the reason why it is removed.
func (w *Writer) checkSentence(s writtenSentence, articles []writeArticle) (sentence edition.Sentence, reason string) {
	var named []writeArticle
	for _, a := range articles {
		if slices.Contains(s.Sources, a.ID) {
			named = append(named, a)
			sentence.Sources = append(sentence.Sources, a.ID)
		}
	}
	sentence.Text = *s.Text
	switch {
	case !edition.IsSentence(sentence.Text):
		reason = ReasonForm
	case hasLink(sentence.Text):
		reason = ReasonLink
	case len(named) == 0:
		reason = ReasonSource
	case !mayTell(sentence.Text, s.ForecastBy, named):
		reason = ReasonForecast
	case w.opts.Invented(sentence.Text, facts(named)...) > 0:
		reason = ReasonFigure
	default:
		return sentence, ""
	}
	return edition.Sentence{}, reason
}

// checkTitle returns the reason why title may not be the one of an event told by articles, "" when
// it may: it says nothing of the price of a share to come, and its figures are in one of them at
// least.
func (w *Writer) checkTitle(title string, articles []writeArticle) (reason string) {
	switch {
	case !edition.IsTitle(title):
		return ReasonForm
	case hasLink(title):
		return ReasonLink
	case targets.MatchString(key(title)) || isAdvice(title):
		return ReasonForecast
	case w.opts.Invented(title, facts(articles)...) > 0:
		return ReasonFigure
	}
	return ""
}

// contents are the texts sent of articles.
func contents(articles []writeArticle) (texts []string) {
	for _, a := range articles {
		texts = append(texts, a.Title, a.Summary, a.Text)
	}
	return texts
}

// facts are the texts the facts of a sentence are looked for in: the contents of articles, and the
// names of their media, which may hold a figure.
func facts(articles []writeArticle) []string {
	texts := contents(articles)
	for _, a := range articles {
		texts = append(texts, a.Media)
	}
	return texts
}

// hasLink tells whether text holds a link. An address written without any of these cannot be told
// from a name.
func hasLink(text string) bool {
	lower := strings.ToLower(text)
	return strings.Contains(lower, "//") || strings.Contains(lower, "www.") || strings.Contains(lower, "mailto:")
}

// mayTell tells whether a sentence respects RG-120: no advice; a price forecast, marked by its
// author, only « selon » that author, who has a name and whom articles of two media hold; no price
// target otherwise.
func mayTell(sentence, author string, named []writeArticle) bool {
	if isAdvice(sentence) {
		return false
	}
	text, by := key(sentence), key(author)
	if by == "" {
		return !targets.MatchString(text)
	}
	media := map[string]bool{}
	for _, a := range named {
		if slices.ContainsFunc(contents([]writeArticle{a}), func(s string) bool { return holds(key(s), by) }) {
			media[a.Media] = true
		}
	}
	return isNamed(author) && holds(text, "selon") && holds(text, by) && len(media) >= minForecastMedia
}

// key is text without case nor accents, its apostrophes written alike.
func key(text string) string { return strings.ReplaceAll(naming.CategoryKey(text), "’", "'") }

// holds tells whether text holds words, whole: « ING » is not in « trading ».
func holds(text, words string) bool {
	for at := 0; ; {
		i := strings.Index(text[at:], words)
		if i < 0 {
			return false
		}
		start, end := at+i, at+i+len(words)
		before, _ := utf8.DecodeLastRuneInString(text[:start])
		after, _ := utf8.DecodeRuneInString(text[end:])
		if !isWordRune(before) && !isWordRune(after) {
			return true
		}
		at = end
	}
}

func isWordRune(r rune) bool {
	return r != utf8.RuneError && (unicode.IsLetter(r) || unicode.IsDigit(r))
}

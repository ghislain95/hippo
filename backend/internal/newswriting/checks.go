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

// minForecastMedia is the number of media that must quote a price forecast (RG-120), and
// minDisagreementMedia those a disagreement names (RG-129).
const (
	minForecastMedia     = 2
	minDisagreementMedia = 2
)

// targets are the usual wordings of a price target, in a text as key writes it. A forecast told with
// its author may hold one; nothing may hold an advice.
var targets = regexp.MustCompile(`objectifs? de cours|potentiel de hausse|price target`)

// The usual wordings of an investment advice, in a text as folded writes it. What is bought or kept
// may also be a game, a car, a bulb or a version of Windows: a wording that needs to tell them from a
// share looks for the name of a company, by its capital. In doubt a text is an advice: one that passes
// is worse than a sentence lost.
const (
	// ratingVerbs give a rating to a share, or keep it.
	ratingVerbs = `(?:(?:(?:re)?pass|bascul|(?:re|de)?class|relev|remont|abaiss|degrad|initi|reiter|confirm|recommand|conseill|gard|plac|not)` +
		`(?:er?(?:a|ont|ait|aient)?|es|ees?|ent|ait|aient|ant)|maintien(?:nent|t|dra|dront|drait|draient)|mainten(?:ir|ait|aient|ue?s?)|remise?s?)`
	// ratingNouns are followed by a rating, « son avis passe à l'achat », « démarre le suivi d'Octelis à
	// l'achat ». « Conseil » is not one of them: a town council may say no to a sale.
	ratingNouns = `(?:avis|opinion|recommandation|notation|note|suivi|couverture)s?`
	// ratings are the ratings, without the article two of them may have.
	ratings   = `(?:achat|acheter|vente|vendre|conserver|alleger|renforcer|accumuler)`
	anyRating = `(?:l'achat|la vente|neutre|` + ratings + `)`
	// aids are what is given or taken when something is bought in a shop.
	aids = `(?:aide|prime|bonus|subvention|remise|reduction|rabai|ristourne|incitation|soutien|frai|prix|taxe|tva|malu|cout)s?`
)

var (
	// advice is an advice whatever it is about. « Vendre la filiale » and « racheter ses actions » are
	// facts of a company, and « vendre des actions » is nearly always one of its owners.
	advice = regexp.MustCompile(`(?i)\b(?:(?:acheter|vendre|conserver|achetez|vendez|conservez) (?:l'action|les actions|le titre|les titres)|acheter des (?:actions|titres)|` +
		`recommandation (?:d'achat|de vente)|recommande(?:nt|r)? l'achat|(?:sur|sous-?)ponder(?:er|e|ent)|` +
		`(?:action|valeur|titre)s? (?:\S+ )?a (?:acheter|vendre)|opportunites? d'achat|sign(?:al|aux) (?:d'achat|de vente)|` +
		`(?:garde[rz]|conserve[rz]|mettre)(?: \S+){1,4} en portefeuille|` +
		// A rating by itself. « La filiale est à vendre » is a fact.
		`(?:d' ?|de )(?:neutre|` + ratings + `) a ` + anyRating + `|a l'achat (?:de|contre) (?:neutre|` + ratings + `)|(?:est|reste) a acheter|` +
		`(?:` + ratingNouns + `|conseils?) ` + ratings + `)\b`)
	// purchase is what is bought or sold, taken out of a text before rated and stance: an aid, a thing on
	// sale, the choice between buying and renting, the sale of something.
	purchase = regexp.MustCompile(`(?i)\b` + aids + `(?: (?:ecologique|directe?|publique?|nationale?|regionale?|locale?|actuel(?:le)?|fiscale?)s?)* a l'achat\b|` +
		`\b(?:disponible|accessible|propose|offert|ouvert)e?s?(?: [^\s,;:.]+){0,3} a l'achat\b|\blocation (?:et |ou |comme )?a l'achat\b|` +
		`\b(?:de)?favorables? a la vente\b|` +
		`\ba (?:l'achat|la vente) (?:d'|de |du |des |unique\b|en ligne\b|aux encheres\b|(?:et|ou|comme) (?:a la|en) location\b)`)
	// rated is a rating by a state or a noun, « Octelis est désormais à l'achat », « un avis à l'achat ».
	rated = regexp.MustCompile(`(?i)\b(?:(?:est|sont|etait|reste(?:nt)?|demeure(?:nt)?)(?: (?:desormais|maintenant|toujours|encore))? a l'achat|a l'achat sur|` +
		`conseils? a l'achat|` + ratingNouns + `(?: \S+){0,3} a (?:l'achat|la vente))\b`)
	// stance is a rating by its verb, with what stands between them: see isRating.
	stance = regexp.MustCompile(`(?i)\b` + ratingVerbs + `((?: [^\s.;:!?]+){0,5}?) a (` + anyRating + `)\b`)
	// priced is what has a price or an aid, or is rented, not a rating.
	priced = regexp.MustCompile(`(?i)[€$%]|\b(?:euros?|dollars?|location|abonnements?|louee?s?|` + aids + `)\b`)
	// firm and share name who is rated: « la Société Générale », « l'action », « Octelis ». A name that
	// follows an article is a thing on sale, « l'iPhone 16 », « la Model S »: thing takes it out before
	// share.
	firm  = regexp.MustCompile(`(?i)\b(?:groupe|societe|compagnie|banque|credit)\b`)
	share = regexp.MustCompile(`\b(?i:actions?|titres?|valeurs?|conseils?|` + ratingNouns + `)\b|\p{Lu}`)
	thing = regexp.MustCompile(`(?:^|[ '])(?:l'|(?:le|la|les|un|une|des|son|sa|ses|leurs?) )[^\s,]*\p{Lu}[^\s,]*(?: [^\s,]*[\p{Lu}\d][^\s,]*)*`)
	// namedAdvice is an advice on a company by its name: « recommande de vendre Octelis », not
	// « recommande de vendre la filiale ».
	namedAdvice = regexp.MustCompile(`\b(?i:(?:recommande|conseille|preconise|suggere)(?:nt|r)?(?: (?:a|aux)(?: \S+){1,3})? (?:d'acheter|de (?:vendre|conserver|garder|renforcer))|` +
		`(?:il faut|mieux vaut|temps d'|temps de|moment d'|moment de) ?(?:acheter|vendre|conserver|garder)|` +
		`(?:achetez|vendez|conservez|gardez)|` +
		`(?:(?:recommande|conseille|preconise|suggere)(?:nt|r)?|privilegi(?:ent|er?)) (?:l'action|les actions|le titre|la valeur)) \p{Lu}|` +
		`\b(?i:(?:conseille|preconise|suggere)(?:nt|r)? l'achat) (?:d'|de |du |des )(?:(?i:actions?|titres?)\b|\p{Lu})`)
	// upToDate is the state a program or a device is kept in: « garder Windows à jour » is no advice on
	// a share.
	upToDate = regexp.MustCompile(`(?i:garde[rz]|conserve[rz]) \p{Lu}[^\s.,;:!?]*(?: [^\s.,;:!?]+){0,3} (?:a (?:jour|distance|l'ecart)|hors ligne|(?:des)?activee?s?|(?:in)?acti(?:f|ve)s?|ouverte?s?|fermee?s?|allumee?s?|eteinte?s?)\b`)
)

// folded is text as the patterns of an advice read it: as key writes it, but with its capitals, and
// without its quotation marks.
func folded(text string) string {
	var b strings.Builder
	for _, r := range naming.NFC(text) {
		switch plain := key(string(r)); {
		case strings.ContainsRune("«»“”\"", r) || unicode.IsSpace(r):
			b.WriteByte(' ')
		case unicode.IsUpper(r):
			b.WriteString(strings.ToUpper(plain))
		default:
			b.WriteString(plain)
		}
	}
	return strings.Join(strings.Fields(b.String()), " ")
}

// isAdvice tells whether text, as written, holds an investment advice.
func isAdvice(text string) bool {
	text = folded(text)
	if advice.MatchString(text) || namedAdvice.MatchString(upToDate.ReplaceAllString(text, "")) {
		return true
	}
	text = purchase.ReplaceAllString(text, ";")
	return rated.MatchString(text) || slices.ContainsFunc(stance.FindAllStringSubmatch(text, -1), func(match []string) bool {
		return isRating(match[1], strings.ToLower(match[2]))
	})
}

// isRating tells whether between, the words between a verb of ratingVerbs and rating, are those of an
// advice. « À l'achat » is a rating, unless a price or an aid is told: « la voiture passe à 42 euros à
// l'achat ». The others are also what is done with a thing, « garde l'iPhone 16 à la vente »: they need
// a share.
func isRating(between, rating string) bool {
	switch {
	case priced.MatchString(between):
		return false
	case rating == "l'achat":
		return true
	case between == "":
		return rating != "la vente"
	}
	return firm.MatchString(between) || share.MatchString(thing.ReplaceAllString(between, ""))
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
			sentence, reason := w.checkSentence(s, sent[i])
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

// checkSentence returns s with the articles of its event it names, or the reason why it is removed. A
// disagreement stays one in a next step only, and only from minDisagreementMedia; on any other event
// the mark is dropped, and the sentence checked as a fact (news-follow design D8).
func (w *Writer) checkSentence(s writtenSentence, event writeEvent) (sentence edition.Sentence, reason string) {
	var named []writeArticle
	for _, a := range event.Articles {
		if slices.Contains(s.Sources, a.ID) {
			named = append(named, a)
			sentence.Sources = append(sentence.Sources, a.ID)
		}
	}
	sentence.Text = *s.Text
	sentence.Disagreement = s.disagrees() && event.Previous != nil
	switch {
	case !edition.IsSentence(sentence.Text):
		reason = ReasonForm
	case hasLink(sentence.Text):
		reason = ReasonLink
	case len(named) == 0:
		reason = ReasonSource
	case sentence.Disagreement && mediaOf(named) < minDisagreementMedia:
		reason = ReasonDisagreement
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

// mediaOf is the number of media of articles.
func mediaOf(articles []writeArticle) int {
	media := map[string]bool{}
	for _, a := range articles {
		media[a.Media] = true
	}
	return len(media)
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

package factcheck

import (
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"
)

// sentences walks the sentences and the lines of a text, from start to end.
type sentences struct {
	text       string
	start, end int
	// noise are the ranges of the sentence that only furnish the page, read once per sentence.
	noise     [][2]int
	noiseRead bool
}

// seek moves to the sentence that holds the offset i. i never goes back.
func (s *sentences) seek(i int) {
	for s.end <= i && s.end < len(s.text) {
		s.start, s.end = s.end, sentenceEnd(s.text, s.end)
		s.noise, s.noiseRead = nil, false
	}
}

// abbreviations end with a dot that ends no sentence.
var abbreviations = map[string]bool{
	"janv": true, "févr": true, "avr": true, "juil": true, "sept": true, "oct": true, "nov": true, "déc": true,
	"jan": true, "feb": true, "mar": true, "apr": true, "aug": true, "sep": true, "dec": true,
	"env": true, "max": true, "min": true, "approx": true, "fig": true, "no": true, "vs": true,
}

// sentenceEnd returns the end of the sentence that starts at text[start:]: after a line break, or
// after a mark followed by a space and anything but a small letter.
func sentenceEnd(text string, start int) int {
	for i := start; i < len(text); i++ {
		switch text[i] {
		case '\n':
			return i + 1
		case '.', '!', '?':
			rest := strings.TrimLeft(text[i+1:min(len(text), i+9)], " \t\u00a0\u202f")
			if rest == "" || len(rest) == min(len(text), i+9)-i-1 {
				continue // no space after the mark, or nothing but spaces
			}
			if r, _ := utf8.DecodeRuneInString(rest); unicode.IsLower(r) {
				continue
			}
			word := text[max(start, i-8):i]
			word = strings.ToLower(word[strings.LastIndexAny(word, " \t\u00a0")+1:])
			if text[i] == '.' && (abbreviations[word] || strings.Trim(text[max(start, i-8):i], "0123456789 \t") == "") {
				continue // « 3 nov. 2026 », « 1. Préchauffer »
			}
			return i + 1
		}
	}
	return len(text)
}

// passage returns the range of the passage of f, which the sentence holds: the sentence, or
// MaxPassageLength characters of it around f, from the offset from on.
func (s *sentences) passage(f fact, from int) (int, int) {
	start, end := trimRange(s.text, max(s.start, min(from, f.start)), max(s.end, f.end))
	if utf8.RuneCountInString(s.text[start:end]) <= MaxPassageLength {
		return start, end
	}
	// A third of the passage before the fact, from the start of a word.
	before := f.start
	for n := 0; before > start && n < MaxPassageLength/3; n++ {
		_, size := utf8.DecodeLastRuneInString(s.text[:before])
		before -= size
	}
	if before > start {
		if i := strings.IndexByte(s.text[before:f.start], ' '); i >= 0 {
			before += i + 1
		}
	}
	after := before
	for n := 0; after < end && n < MaxPassageLength; n++ {
		_, size := utf8.DecodeRuneInString(s.text[after:])
		after += size
	}
	if after < end {
		if i := strings.LastIndexByte(s.text[f.end:after], ' '); i >= 0 {
			after = f.end + i
		}
	}
	return trimRange(s.text, before, after)
}

// trimRange returns the range start, end of text without the spaces at its ends.
func trimRange(text string, start, end int) (int, int) {
	trimmed := strings.TrimLeftFunc(text[start:end], unicode.IsSpace)
	start = end - len(trimmed)
	return start, start + len(strings.TrimRightFunc(trimmed, unicode.IsSpace))
}

// The furniture of a page (design D6, D15): the links to other pages, or a date, a reading time, a
// rating, a count of comments, likes, commits or related articles, alone in its part of a sentence.
// So are the counters of a code repository and the shares of its languages (free-sections design D8).
// The list is short, since it errs in two ways: what it misses costs one useless second pass, but a
// fact that it takes for furniture is lost without a word.
const (
	count   = `\d[\d\s.,]*[km]?`
	minutes = `(?:(?:environ|about|~)\s*)?\d+[\s-]*(?:minutes?|mins?|mn)\.?`
	month   = `(?:janv(?:ier)?|f[ée]vr(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|ao[ûu]t|sept(?:embre)?|oct(?:obre)?|` +
		`nov(?:embre)?|d[ée]c(?:embre)?|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|` +
		`sep(?:tember)?|october|november|dec(?:ember)?)\.?`
	day  = `\d{1,2}(?:er|st|nd|rd|th)?`
	hour = `(?:,?\s*(?:à|at)?\s*\d{1,2}\s?[h:]\s?(?:\d{2})?(?:\s?[ap]m)?)?`
	date = `(?:(?:le|on)\s+)?(?:(?:lun|mar|mer|jeu|ven|sam|dim|mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+)?` +
		`(?:` + day + `\s+` + month + `(?:,?\s+\d{4})?|` + month + `\s+` + day + `(?:,?\s+\d{4})?|` + month + `\s+\d{4}|` +
		`\d{4}-\d{2}-\d{2}|\d{1,2}/\d{1,2}/\d{4})` + hour
	score   = `\d{1,2}(?:[.,]\d+)?\s*(?:/|sur|out\s+of)\s*(?:5|10|20)(?:\s*(?:étoiles?|stars?|★))?`
	votes   = `\s*\(?\s*(?:(?:pour|sur|from|based\s+on)\s+)?` + count + `\s*(?:avis|votes?|reviews?|ratings?)\)?`
	related = `(?:articles?|posts?)\s+(?:similaires?|li[ée]s?|connexes?)|related\s+(?:articles?|posts?)`
	counted = `(?:commentaires?|comments?|(?:mentions?\s+)?j['\x{2019}]aime|likes?|commits?|partages?|shares?|vues?|views?|avis|` +
		`votes?|reviews?|` + related + `)`
	// total is a whole number, or one of thousands: « 1 204 », 1.2k. A version, 0.9.2 or 3.5, is none:
	// « Releases: 0.9.2 » is a fact.
	total = `(?:\d{1,3}(?:[\s.,]\d{3})+|\d+(?:[.,]\d+)?\s?k|\d+)`
	// The plural alone before its count: « Release 12 » may name a version.
	counters   = `(?:branches|tags|releases|stars|forks|watchers|contribut(?:or|eur)s)`
	countersOf = `(?:` + counters + `|branch|tag|release|star|fork|watcher|watching|contribut(?:or|eur))`
	// language is the name of one, its words with a capital: C++, Jupyter Notebook, Visual Basic .NET.
	language = `(?-i:[A-Z])[\w+#.-]*(?:\s(?-i:[A-Z.])[\w+#.-]*){0,2}`
	share    = language + `\s\d{1,3}(?:[.,]\d+)?\s?%`
)

var (
	furniture = regexp.MustCompile(`(?i)^(?:` + strings.Join([]string{
		`(?:(?:article|billet|page|post|derni[èe]re|last)\s+)*(?:publi[ée]e?|post[ée]e?|écrit|rédigé|mise?\s+[àa]\s+jour|modifi[ée]e?|` +
			`published|posted|updated|modified|written)(?:\s+(?:en|in))?\s*:?\s*` + date + `(?:,?\s+(?:par|by)\s+\D{1,60})?`,
		`(?:copyright\s*)?(?:©|\(c\))\s*\d{4}\D{0,60}`,
		`(?:(?:temps|durée)\s+de\s+lecture|lecture|reading\s+time)\s*:?\s*` + minutes,
		minutes + `\s*(?:de\s+lecture|read(?:ing)?(?:\s+time)?|to\s+read)`,
		`(?:(?:notre|our)\s+)?(?:note|rating|rated)\s*:?\s*` + score + `(?:` + votes + `)?`,
		score + votes,
		count + `\s*` + counted,
		counted + `\s*:?\s*\(?` + count + `\)?`,
		total + `\s*` + countersOf,
		counters + `\s*:?\s*\(?` + total + `\)?`,
		`(?:languages?|langages?)\s*:?\s*` + share + `(?:[\s,;]+` + share + `)*`,
	}, "|") + `)$`)
	// bare is a date or a rating without any word about it: furniture only when it is alone, or
	// next to furniture. « Fin du support · 14 September 2026 » is a fact.
	bare = regexp.MustCompile(`(?i)^(?:` + date + `|` + score + `)$`)
)

// readAlso is the label that starts a sentence about other pages (design D15). « Voir aussi », « Sur
// le même thème » and “Related” also start real sentences, so they need a colon. The whole sentence is
// furniture, unless it holds a code-like word: « Lire aussi la variable MAX_CONN=200 ». A bare figure
// of such a sentence is lost, whatever it says: the titles it lists hold too many of them.
var readAlso = regexp.MustCompile(`(?i)^\PL*(?:` +
	`(?:(?:à|a\x{0300}?)\s+)?lire\s+aussi(?:\PL|$)|vous\s+aimerez\s+aussi(?:\PL|$)|read\s+also(?:\PL|$)|you\s+may\s+also\s+like(?:\PL|$)|` +
	`(?:voir\s+aussi|sur\s+le\s+m[êe]me\s+th[èe]me|related(?:\s+(?:articles?|posts?))?)(?:\s+(?:sur|dans|on|in)\s+[^:\d]{1,40})?[\s*_»”"]*:)`)

// hasCode tells whether sentence holds a code-like word, its links aside.
func hasCode(sentence string) bool {
	links := linkSpans(sentence)
	return len(codeWords(sentence, links, keys{})) > 0 || len(shortOptions(sentence, links, keys{})) > 0
}

// maxNoise is the length in bytes over which a sentence is no furniture.
const maxNoise = 300

// noisy tells whether the offset i, in the sentence, stands in the furniture of the page.
func (s *sentences) noisy(i int) bool {
	if !s.noiseRead {
		s.noiseRead = true
		s.noise = noiseOf(s.text, s.start, s.end)
	}
	for _, r := range s.noise {
		if r[0] <= i && i < r[1] {
			return true
		}
	}
	return false
}

// noiseOf returns the furniture of the sentence text[start:end], part by part: the parts of a line
// of metadata are separated by « · », « • », « | » or a dash.
func noiseOf(text string, start, end int) [][2]int {
	if end-start > maxNoise {
		return nil
	}
	if s := text[start:end]; readAlso.MatchString(s) && !hasCode(s) {
		return [][2]int{{start, end}}
	}
	var noise, dates [][2]int
	parts := 0
	for start < end {
		next, after := end, end
		if i := strings.IndexAny(text[start:end], "·•|–—"); i >= 0 {
			_, size := utf8.DecodeRuneInString(text[start+i:])
			next, after = start+i, start+i+size
		}
		part := strings.Map(func(r rune) rune {
			if unicode.IsSpace(r) {
				return ' '
			}
			return r
		}, text[start:next])
		part = strings.Trim(part, " .,:;!*_#>-")
		if part != "" {
			parts++
		}
		switch at := [2]int{start, next}; {
		case furniture.MatchString(part):
			noise = append(noise, at)
		case bare.MatchString(part):
			dates = append(dates, at)
		}
		start = after
	}
	if parts == 1 || len(noise) > 0 {
		noise = append(noise, dates...)
	}
	return noise
}

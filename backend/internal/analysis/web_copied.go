package analysis

import (
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/naming"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file finds the passage of a page that the AI copies after its sentence, in a block that carries the
// citation, where the documentation of the service shows the sentence itself in that block (web-supplement
// design D8).

const (
	// minExtractEnd is how many characters of the end of a cut extract start the passage that it shows.
	minExtractEnd = 40
	// maxExtract bounds the extract searched for that end, in bytes: the service cuts it at 150 characters.
	maxExtract = 1_000
	// minLineWords are the words of a line without final point that is a sentence, minRepeatedWords when the
	// passage repeats one of its numbers or names, and minPassageWords those of a passage that repeats none.
	minLineWords     = 5
	minRepeatedWords = 3
	minPassageWords  = 3
	// maxLine is the length in bytes over which a line, which will not be kept, is not compared.
	maxLine = 4 * store.MaxWebSentence
)

// finalPoints end a sentence, before the signs of finalSigns.
const (
	finalPoints = ".!?…"
	finalSigns  = "»”\"')]*_ \u00a0\u202f"
)

var (
	// lineEnd is what may stand between a sentence and the passage after it, spaces aside: a dash, the sign
	// that opens a quotation or a bracket.
	lineEnd = regexp.MustCompile(`(?:[\s\p{Zs}]+[—–\-«“„"(\[]+)*[\s\p{Zs}]*$`)
	// unfinished is a line whose last word calls for what follows: « publié sous », « d' ». Not SI, the units.
	unfinished = regexp.MustCompile(`(?i)(?:^|[^\p{L}])(?:a|à|au|aux|avec|chez|comme|dans|de|des|dont|du|en|entre|est|et|la|le|les|lorsque|mais|ne|ou|malgré|par|pour|puisque|que|qui|sans|sauf|se|selon|(?-i:si)|sont|sous|sur|un|une|vers|d['’]après|(?:[dlns]|qu|jusqu|lorsqu|puisqu|quoiqu)['’])$`)
	// conditional is one whose last word may end a sentence, « sans dire quand », or call for a condition, before
	// a dash too.
	conditional = regexp.MustCompile(`(?i)(?:^|[^\p{L}])(?:où|pendant|quand)[^\p{L}\d]*$`)
	// abbreviation ends a text whose next point does not end a sentence: « M. », « Inc. », an initial.
	abbreviation = regexp.MustCompile(`(?:^|[^\p{L}\d])(?:\p{Lu}|Mr|Mrs|Dr|St|Ste|Inc|Ltd|Corp|Co|No|env|av|ex|vs|p|art|vol)$`)
)

// carrying is l as the sentence that carries the citations of block, whose text is a passage of its pages
// that the AI copied after l, or after another passage copied after l. ok is false when it is not. ownLine
// tells that a line break stands between the two.
func (l webLine) carrying(block TextBlock, ownLine bool) (sentence webPart, ok bool) {
	if !l.carried() && l.cited() {
		return webPart{}, false
	}
	passage := strings.TrimSpace(block.Text)
	page, ok := shownBy(block.Citations, passage)
	// A French sentence on its own line, written as its page does, is one of the answer.
	if !ok || (ownLine || startsLine(block.Text)) && isWhole(passage) && isFrench(passage) {
		return webPart{}, false
	}
	if l.carried() {
		sentence = l[0]
	} else if sentence.Text, ok = finished(l.joined(), passage); !ok || conditional.MatchString(l.String()) && isFrench(passage) {
		return webPart{}, false // after « quand », what is French is the condition of l
	}
	sentence.unproved = sentence.unproved || len(sentence.Text) > maxLine || isSeveral(sentence.Text) ||
		!factcheck.Shares(sentence.Text, passage+"\n"+page.PageTitle)
	// Appended in place: l gives way to sentence.
	sentence.Citations = append(sentence.Citations, block.Citations...)
	sentence.copied = append(sentence.copied, CopiedPassage{Text: passage, URL: page.URL})
	return sentence, true
}

// startsLine tells whether text breaks the line before it says something.
func startsLine(text string) bool {
	return strings.Contains(text[:len(text)-len(strings.TrimLeftFunc(text, unicode.IsSpace))], "\n")
}

// finished is line, a text without citation, with its final point, when it is a sentence that passage does
// not go on.
func finished(line, passage string) (sentence string, ok bool) {
	line = line[:lineEnd.FindStringIndex(line)[0]]
	bare := strings.TrimRight(line, finalSigns)
	last, _ := utf8.DecodeLastRuneInString(line)
	switch {
	case !strings.ContainsFunc(line, unicode.IsLetter): // the mark of a list
		return "", false
	case endsWithPoint(bare):
		return line, true
	case last == '»' || last == ')':
		ok = startsWhole(passage)
	default:
		words := wordsIn(line)
		ok = !strings.ContainsRune(",:;", last) && !unfinished.MatchString(line) &&
			(words >= minLineWords && (isWhole(passage) || isForeign(passage) && wordsIn(passage) >= minPassageWords) ||
				words >= minRepeatedWords && factcheck.Echoes(line, passage))
	}
	return line + ".", ok
}

// isSeveral tells whether line holds two sentences or more, its mark of a list left out. A passage proves the
// one that it follows only.
func isSeveral(line string) bool {
	line = line[len(listMark.FindString(line)):]
	return slices.ContainsFunc(sentenceEnd.FindAllStringIndex(line, -1), func(at []int) bool {
		next, _ := utf8.DecodeRuneInString(line[at[1]:])
		abbreviated := line[at[0]] == '.' && abbreviation.MatchString(line[:at[0]])
		return saysSomething(line[at[1]:]) && !unicode.IsLower(next) && !abbreviated
	})
}

func endsWithPoint(text string) bool {
	last, _ := utf8.DecodeLastRuneInString(text)
	return strings.ContainsRune(finalPoints, last)
}

// wordsIn counts the words of text, its lone signs left out.
func wordsIn(text string) (n int) {
	for word := range strings.FieldsSeq(text) {
		if saysSomething(word) {
			n++
		}
	}
	return n
}

// isWhole tells whether passage reads as whole sentences: from a capital or a figure to a final point, the
// marks of a title left out.
func isWhole(passage string) bool {
	return startsWhole(passage) && endsWithPoint(strings.TrimRight(passage, finalSigns)) && wordsIn(passage) >= minPassageWords
}

func startsWhole(passage string) bool {
	first, _ := utf8.DecodeRuneInString(strings.TrimLeftFunc(passage, func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) }))
	return !unicode.IsLower(first)
}

// shownBy returns the page among citations whose extract holds passage whole, or ends, cut,
// where passage starts. Only words, figures and currencies are compared.
func shownBy(citations []Citation, passage string) (page Citation, ok bool) {
	passage = spelled(passage)
	if passage == "" {
		return Citation{}, false
	}
	for _, c := range citations {
		text := strings.TrimSpace(c.CitedText)
		extract := spelled(text)
		if strings.Contains(extract+" ", passage+" ") {
			return c, true
		}
		if !strings.HasSuffix(text, "...") && !strings.HasSuffix(text, "…") {
			continue
		}
		extract = extract[max(0, len(extract)-maxExtract):]
		for from := strings.IndexByte(extract, ' '); from >= 0 && utf8.RuneCountInString(extract[from+1:]) >= minExtractEnd; {
			if strings.HasPrefix(passage, extract[from:]) {
				return c, true
			}
			next := strings.IndexByte(extract[from+1:], ' ')
			if next < 0 {
				break
			}
			from += 1 + next
		}
	}
	return Citation{}, false
}

// spelled is text as its words, its numbers and its signs of currency, each after a space, without case,
// accents nor any other sign: a page and its copy differ by a quotation mark, a space or the mark of a title.
func spelled(text string) string {
	var b strings.Builder
	last := ' '
	for _, r := range naming.CategoryKey(text) {
		kind := ' '
		switch {
		case unicode.IsLetter(r):
			kind = 'a'
		case unicode.IsDigit(r):
			kind = '0'
		case unicode.Is(unicode.Sc, r):
			kind = r
		}
		if kind != ' ' {
			if kind != last {
				b.WriteByte(' ')
			}
			b.WriteRune(r)
		}
		last = kind
	}
	return b.String()
}

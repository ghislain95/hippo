package analysis

import (
	"net/url"
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file reads the answer to a web search (RG-37, RG-143, web-supplement design D8). The page of a
// sentence comes from its citation, never from what the AI wrote, and nothing is corrected but a missing
// final point: fewer sentences are better than a false price.

// Classes of a line left out of a supplement, in the order they are looked for, counted by the log line of
// the follow-up.
const (
	WebForm     = "form"     // out of its form: too long, an address, a sign that does not show, formatting, another language
	WebUncited  = "uncited"  // without citation
	WebPage     = "page"     // without a page that may be shown
	WebOutside  = "outside"  // says beside its citations what neither they nor the request hold
	WebInvented = "invented" // writes a figure, a name or a version that neither its pages nor the request hold, or a price that its pages do not
)

// webNothing is the whole answer of a search that found nothing (docs/prompt/web/prompt.md).
const webNothing = "RIEN"

// WebReading is what an answer gives.
type WebReading struct {
	// Sentences are those kept, store.MaxWebSentences at most, in the order of the answer.
	Sentences []store.WebSentence
	// Copied are, for each of Sentences, the passages of its pages that the AI copied after it, taken away.
	// For the trial, like Dropped: never logged.
	Copied [][]CopiedPassage
	// Cut tells an answer that did not end by itself (max_tokens, refusal, pause_turn): nothing of it is
	// read, since its last line may be half a fact.
	Cut bool
	// Dropped are the lines left out until then, for the trial and the counts: their text is never logged.
	Dropped []DroppedLine
}

// CopiedPassage is a passage of the page at URL, as the AI copied it.
type CopiedPassage struct{ Text, URL string }

// DroppedLine is a line of an answer left out of the supplement, for the reason Class.
type DroppedLine struct{ Text, Class string }

// webPart is a part of a line of an answer, with the citations of its whole block, or those of the passages
// that the AI copied after it.
type webPart struct {
	Text      string
	Citations []Citation
	copied    []CopiedPassage
	// unproved tells that one of copied does not prove Text.
	unproved bool
}

type webLine []webPart

// joined is the text of l as it stands, String without the spaces around it.
func (l webLine) joined() string {
	var b strings.Builder
	for _, part := range l {
		b.WriteString(part.Text)
	}
	return b.String()
}

func (l webLine) String() string { return strings.TrimSpace(l.joined()) }

// cited tells whether a part of l cites a page.
func (l webLine) cited() bool {
	return slices.ContainsFunc(l, func(part webPart) bool { return len(part.Citations) > 0 })
}

// carried tells whether l is a sentence whose passage was taken away, which webLines makes its first part.
func (l webLine) carried() bool { return len(l) > 0 && l[0].copied != nil }

// Read keeps the sentences of answer that cite a page and say no more than it does. An answer that did not
// end by itself, cut by its cap, refused or paused, gives nothing.
func (r WebRequest) Read(answer Result) WebReading {
	var reading WebReading
	if answer.StopReason != "end_turn" {
		return WebReading{Cut: true}
	}
	for _, line := range webLines(answer.Blocks) {
		if len(reading.Sentences) == store.MaxWebSentences {
			break
		}
		line = line.withoutMark()
		text := line.String()
		if text == "" || strings.TrimRight(text, ".") == webNothing {
			continue
		}
		sentence, copied, class := r.sentence(line)
		if class == WebOutside || class == WebForm { // out of its form with the sentence before it
			if before, own, ok := line.restated(); ok {
				if alone, _, refused := r.sentence(own); refused == "" {
					reading.Dropped = append(reading.Dropped, DroppedLine{Text: before.String(), Class: WebUncited})
					sentence, copied, class = alone, nil, ""
				}
			}
		}
		if class != "" {
			reading.Dropped = append(reading.Dropped, DroppedLine{Text: text, Class: class})
			continue
		}
		reading.Sentences, reading.Copied = append(reading.Sentences, sentence), append(reading.Copied, copied)
	}
	return reading
}

// webLines cuts the text of blocks at its line breaks, without the passages that the AI copied after its
// sentences, whose citations go to them. A block that stands apart starts a line, and so does what follows a
// passage taken away. Each block is read once, whatever stands before it.
func webLines(blocks []TextBlock) []webLine {
	lines := []webLine{nil}
	said := -1 // the last line that says something since the last search, -1 without one
	for _, block := range blocks {
		if block.Apart {
			lines, said = append(lines, nil), -1
		}
		if said >= 0 && len(block.Citations) > 0 {
			if sentence, ok := lines[said].carrying(block, said < len(lines)-1); ok {
				lines[said] = webLine{sentence}
				continue
			}
		}
		says := saysSomething(block.Text)
		for i, text := range strings.Split(block.Text, "\n") {
			after := lines[len(lines)-1].carried() && len(block.Citations) == 0
			if i == 0 && after && !saysSomething(text) {
				continue // the sign that closes the quotation of a passage
			}
			if i > 0 || after {
				lines = append(lines, nil)
			}
			last, part := len(lines)-1, webPart{Text: text, Citations: block.Citations}
			if says && strings.TrimSpace(text) == "" {
				part.Citations = nil // the line break of a sentence does not cite its page for the next one
			}
			lines[last] = append(lines[last], part)
			if saysSomething(text) {
				said = last
			}
		}
	}
	return lines
}

// restated cuts l between a sentence that cites nothing and the whole French sentence that says it again
// after it, on the same line, with its citation: the AI wrote its sentence, then the passage in French. That
// one is a sentence of the answer as any other. Both start by the same name, which the page writes and which is
// the subject of the second, understood alone. The first ends by a word or a final point: a dash, a bracket or
// a colon may hold a condition of the second. ok is false when l is no such line.
func (l webLine) restated() (before, own webLine, ok bool) {
	at := slices.IndexFunc(l, func(part webPart) bool { return len(part.Citations) > 0 })
	if at < 1 {
		return nil, nil, false
	}
	before, own = l[:at], l[at:]
	first, second := before.String(), own.String()
	last, _ := utf8.DecodeLastRuneInString(first)
	if !unicode.IsLetter(last) && !unicode.IsDigit(last) && !endsWithPoint(first) || !isWhole(second) || !isFrench(second) {
		return nil, nil, false
	}
	var page []string
	for _, part := range own {
		for _, c := range part.Citations {
			page = append(page, c.PageTitle, c.CitedText)
		}
	}
	_, ok = finished(first, second)
	return before, own, ok && !conditional.MatchString(first) && factcheck.SameSubject(first, second, strings.Join(page, "\n"))
}

func saysSomething(text string) bool {
	return strings.ContainsFunc(text, func(r rune) bool { return unicode.IsLetter(r) || unicode.IsDigit(r) })
}

// listMark is the mark of a list at the start of a line.
var listMark = regexp.MustCompile(`^\s*(?:[-*•–]|\d{1,2}[.)])\s+`)

// withoutMark is l without the mark of a list that starts it, which may be a block of its own.
func (l webLine) withoutMark() webLine {
	var text strings.Builder
	for _, part := range l {
		text.WriteString(part.Text)
	}
	mark := len(listMark.FindString(text.String()))
	l = slices.Clone(l)
	for i := range l {
		n := min(mark, len(l[i].Text))
		if l[i].Text = l[i].Text[n:]; l[i].Text == "" {
			l[i].Citations = nil // it says nothing
		}
		mark -= n
	}
	return l
}

// sentence is what is kept of line, with the passages taken away after it, or the class of what leaves it
// out.
func (r WebRequest) sentence(line webLine) (kept store.WebSentence, copied []CopiedPassage, class string) {
	kept.Text = line.String()
	if !isSentence(kept.Text, store.MaxWebSentence) || isForeign(kept.Text) {
		return kept, nil, WebForm
	}
	var (
		outside, passages, titles, sites, names []string
		cited                                   bool
		shown                                   = map[string]bool{}
	)
	for _, part := range line {
		if len(part.Citations) == 0 {
			outside = append(outside, part.Text)
		}
		for _, c := range part.Citations {
			cited = true
			source, ok := webSource(c.URL)
			if !ok {
				continue
			}
			key := pageKey(source)
			if key == r.page || !shown[key] && len(kept.Sources) == store.MaxWebSources {
				continue
			}
			if !shown[key] {
				shown[key], kept.Sources, sites = true, append(kept.Sources, source), append(sites, source.Site)
				if isMadeForFrance(source) {
					names = append(names, "France")
				}
			}
			// A page that is not shown proves nothing to the one who reads the sentence.
			passages, titles = append(passages, c.CitedText), append(titles, c.PageTitle)
		}
		for _, passage := range part.copied {
			if source, ok := webSource(passage.URL); ok && shown[pageKey(source)] {
				copied, names = append(copied, CopiedPassage{Text: passage.Text, URL: source.URL}), append(names, passage.Text)
			}
		}
	}
	asked := []string{r.asked.Title, r.asked.Question, r.asked.Fiche}
	added := strings.Join(outside, "\n")
	pages := slices.Concat(passages, titles)
	known := slices.Concat(asked, pages)
	switch {
	case !cited:
		return kept, nil, WebUncited
	case len(kept.Sources) == 0:
		return kept, nil, WebPage
	case line[0].unproved, line.carried() && slices.ContainsFunc(line[1:], func(part webPart) bool { return saysSomething(part.Text) }),
		factcheck.OnlyInNote(added, slices.Concat(asked, passages)...).In(added):
		return kept, nil, WebOutside
	case factcheck.Invented(kept.Text, known...) > 0,
		factcheck.InventsPrice(kept.Text, pages...),
		factcheck.InventsVersion(kept.Text, pages, slices.Concat(asked, sites)...),
		factcheck.InventsName(kept.Text, slices.Concat(known, sites, names)...):
		return kept, nil, WebInvented
	}
	return kept, copied, ""
}

// webSource is the page at address as it is shown: its address with its host in lower case and in ASCII,
// and the name of its site, which is that host. ok is false for an address that not everyone may open.
func webSource(address string) (source store.WebSource, ok bool) {
	u, err := url.Parse(address)
	if err != nil || u.Port() != "" { // the port would be lost below; store.PublicHost checks the rest
		return store.WebSource{}, false
	}
	if u.Host, ok = extraction.ASCIIHost(u.Hostname()); !ok {
		return store.WebSource{}, false
	}
	host, ok := store.PublicHost(u.String())
	return store.WebSource{Site: strings.TrimPrefix(host, "www."), URL: u.String()}, ok
}

// isMadeForFrance tells whether the address of source says it: a host in .fr, or fr or fr-fr as a whole part
// of its path.
func isMadeForFrance(source store.WebSource) bool {
	if strings.HasSuffix(source.Site, ".fr") {
		return true
	}
	u, err := url.Parse(source.URL)
	return err == nil && slices.ContainsFunc(strings.Split(strings.ToLower(u.Path), "/"), func(part string) bool { return part == "fr" || part == "fr-fr" })
}

// pageKey names the page of source: two addresses that a capture takes for one page have the same key
// (RG-05).
func pageKey(source store.WebSource) string { return capture.Normalize(source.URL) }

package analysis

import (
	"net/url"
	"regexp"
	"slices"
	"strings"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file reads the answer to a web search (RG-37, RG-143, web-supplement design D8). The page of a
// sentence comes from its citation, never from what the AI wrote, and nothing is corrected: fewer
// sentences are better than a false price.

// Classes of a line left out of a supplement, in the order they are looked for, counted by the log line of
// the follow-up.
const (
	WebForm     = "form"     // out of its form: too long, an address, a sign that does not show, formatting
	WebUncited  = "uncited"  // without citation
	WebPage     = "page"     // without a page that may be shown
	WebOutside  = "outside"  // says beside its citations what neither they nor the request hold
	WebInvented = "invented" // writes a figure that neither its pages nor the request hold
)

// webNothing is the whole answer of a search that found nothing (docs/prompt/web/prompt.md).
const webNothing = "RIEN"

// WebReading is what an answer gives.
type WebReading struct {
	// Sentences are those kept, store.MaxWebSentences at most, in the order of the answer.
	Sentences []store.WebSentence
	// Cut tells an answer that did not end by itself (max_tokens, refusal, pause_turn): nothing of it is
	// read, since its last line may be half a fact.
	Cut bool
	// Dropped are the lines left out until then, for the trial and the counts: their text is never logged.
	Dropped []DroppedLine
}

// DroppedLine is a line of an answer left out of the supplement, for the reason Class.
type DroppedLine struct{ Text, Class string }

// webLine is a line of an answer: the parts of its blocks, each with the citations of its whole block.
type webLine []TextBlock

func (l webLine) String() string {
	var b strings.Builder
	for _, part := range l {
		b.WriteString(part.Text)
	}
	return strings.TrimSpace(b.String())
}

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
		sentence, class := r.sentence(line)
		if class != "" {
			reading.Dropped = append(reading.Dropped, DroppedLine{Text: text, Class: class})
			continue
		}
		reading.Sentences = append(reading.Sentences, sentence)
	}
	return reading
}

// webLines cuts the text of blocks at its line breaks. A block that stands apart starts a line.
func webLines(blocks []TextBlock) []webLine {
	lines := []webLine{nil}
	for _, block := range blocks {
		for i, part := range strings.Split(block.Text, "\n") {
			if i > 0 || block.Apart {
				lines = append(lines, nil)
			}
			lines[len(lines)-1] = append(lines[len(lines)-1], TextBlock{Text: part, Citations: block.Citations})
		}
	}
	return lines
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

// sentence is what is kept of line, or the class of what leaves it out.
func (r WebRequest) sentence(line webLine) (store.WebSentence, string) {
	kept := store.WebSentence{Text: line.String()}
	if !isSentence(kept.Text, store.MaxWebSentence) {
		return store.WebSentence{}, WebForm
	}
	var (
		outside, passages, titles []string
		cited                     bool
		shown                     = map[string]bool{}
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
				shown[key], kept.Sources = true, append(kept.Sources, source)
			}
			// A page that is not shown proves nothing to the one who reads the sentence.
			passages, titles = append(passages, c.CitedText), append(titles, c.PageTitle)
		}
	}
	asked := []string{r.asked.Title, r.asked.Question, r.asked.Fiche}
	added := strings.Join(outside, "\n")
	switch {
	case !cited:
		return store.WebSentence{}, WebUncited
	case len(kept.Sources) == 0:
		return store.WebSentence{}, WebPage
	case factcheck.OnlyInNote(added, slices.Concat(asked, passages)...).In(added):
		return store.WebSentence{}, WebOutside
	case factcheck.Invented(kept.Text, slices.Concat(asked, passages, titles)...) > 0:
		return store.WebSentence{}, WebInvented
	}
	return kept, ""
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

// pageKey names the page of source: two addresses that a capture takes for one page have the same key
// (RG-05).
func pageKey(source store.WebSource) string { return capture.Normalize(source.URL) }

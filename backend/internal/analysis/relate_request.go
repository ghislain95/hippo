package analysis

import (
	"encoding/json"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file writes the request of a comparison of two fiches and reads its answer (RG-37, RG-92, RG-144,
// related-items design D6, D8). A request holds the titles and the texts of the two fiches and the
// subjects they share, and nothing else of the items: neither note, annotations, address, category,
// tags, identifier, date, nor the sentence of a link.

const (
	// relateMaxTokens caps the answer: four facts, each with what the older fiche says of it, and a short
	// sentence. Such an answer holds about 400 tokens, and one cut by its cap makes no link.
	relateMaxTokens = 1_000
	// maxNewerText is the most characters of the title and of the text of the newer fiche that leave:
	// what is cut there costs a link at worst.
	maxNewerText = 8_000
	// maxOlderFiche is the most characters of an older fiche that is compared, title and text. It is
	// never cut: what it says further would pass for something the newer one brings.
	maxOlderFiche = 16_000
)

// Classes of an answer that makes no link (design D8), counted by the log line of the follow-up.
const (
	relateDifferent   = "different"    // not the same subject
	relateNothingMore = "nothing_more" // the newer fiche brings nothing more, by its facts or its sentence
	relateForm        = "form"         // a sentence out of its form
	relateInvented    = "invented"     // a sentence that cites what the newer fiche does not hold
	relateUnreadable  = "unreadable"   // no answer in the form asked
	relateNotCompared = "not_compared" // the older fiche is too long to leave whole: nothing left
)

// comparedFiche is a side of a comparison as it leaves.
type comparedFiche struct {
	Title string `json:"titre"`
	Text  string `json:"texte"`
}

// comparedFiches is the user message of a comparison: one JSON object, so that no title nor text can
// close its frame.
type comparedFiches struct {
	Subjects []string      `json:"sujets_communs"`
	Older    comparedFiche `json:"ancienne"`
	Newer    comparedFiche `json:"nouvelle"`
}

// ficheToCompare is f as a comparison reads it.
func ficheToCompare(f store.ComparedFiche) (comparedFiche, error) {
	text, err := comparedText(f.Fiche)
	if err != nil {
		return comparedFiche{}, err
	}
	return comparedFiche{Title: factcheck.WithoutAddresses(f.Title), Text: text}, nil
}

// fichesToCompare is the message that compares older, captured first, with newer, about subjects; ok is
// false for an older fiche too long to leave whole.
func fichesToCompare(older, newer comparedFiche, subjects []string) (fiches comparedFiches, ok bool) {
	if utf8.RuneCountInString(older.Title)+utf8.RuneCountInString(older.Text) > maxOlderFiche {
		return comparedFiches{}, false
	}
	names := make([]string, len(subjects))
	for i, name := range subjects {
		names[i] = factcheck.WithoutAddresses(name)
	}
	newer = comparedFiche{Title: cutAtLine(newer.Title), Text: cutAtLine(newer.Text)}
	return comparedFiches{Subjects: names, Older: older, Newer: newer}, true
}

// cutAtLine is text up to maxNewerText characters, cut after a whole line: a figure cut in two would be
// another one. A line longer than that is cut after a word.
func cutAtLine(text string) string {
	if utf8.RuneCountInString(text) <= maxNewerText {
		return text
	}
	end := 0
	for range maxNewerText {
		_, size := utf8.DecodeRuneInString(text[end:])
		end += size
	}
	kept := text[:end]
	if text[end] == '\n' { // the last line fits whole
		return kept
	}
	if i := strings.LastIndexByte(kept, '\n'); i > 0 {
		return kept[:i]
	}
	if i := strings.LastIndexFunc(kept, unicode.IsSpace); i > 0 {
		return kept[:i]
	}
	return kept
}

// relateBody is the Messages API body of the comparison of fiches (docs/prompt/related/README.md).
func relateBody(model string, p prompt.Related, fiches comparedFiches) ([]byte, error) {
	return oneToolBody(model, p, prompt.RelateFiches, fiches)
}

// oneToolBody is the Messages API body that says said, a JSON object, under the prompt p of the tool named
// name: the tool forced, hence no thinking, which the API refuses beside it.
func oneToolBody(model string, p prompt.Related, name string, said any) ([]byte, error) {
	type textBlock struct {
		Type string `json:"type"`
		Text string `json:"text"`
	}
	type tool struct {
		Name        string          `json:"name"`
		Description string          `json:"description"`
		InputSchema json.RawMessage `json:"input_schema"`
	}
	type toolChoice struct {
		Type string `json:"type"`
		Name string `json:"name"`
	}
	type message struct {
		Role    string      `json:"role"`
		Content []textBlock `json:"content"`
	}
	content, err := marshal(said)
	if err != nil {
		return nil, fmt.Errorf("comparison body: %w", err)
	}
	body, err := marshal(struct {
		Model      string      `json:"model"`
		MaxTokens  int         `json:"max_tokens"`
		System     []textBlock `json:"system"`
		Tools      []tool      `json:"tools"`
		ToolChoice toolChoice  `json:"tool_choice"`
		Messages   []message   `json:"messages"`
	}{
		Model: model, MaxTokens: relateMaxTokens,
		System:     []textBlock{{Type: "text", Text: p.Fixed}},
		Tools:      []tool{{Name: name, Description: p.ToolDescription, InputSchema: p.InputSchema}},
		ToolChoice: toolChoice{Type: "tool", Name: name},
		Messages:   []message{{Role: "user", Content: []textBlock{{Type: "text", Text: string(content)}}}},
	})
	if err != nil {
		return nil, fmt.Errorf("comparison body: %w", err)
	}
	return body, nil
}

// highestRelateCost is what the comparison of body, asked by a note or not, may cost at most: a token for
// 1.5 bytes, when the first trial measured 2.0 at the lowest, and the whole cap of its answer (design D6).
func highestRelateCost(body []byte, prices Prices) float64 {
	return CallCost(Usage{Input: int64(2*len(body)+2) / 3, Output: relateMaxTokens}, prices)
}

// What the older fiche says of a fact of the newer one, by an answer.
const (
	factSame      = "same"
	factDifferent = "different"
	factAbsent    = "absent"
)

// comparedFact is a fact of the newer fiche beside what the older one says of it. The model writes them
// before its sentence, so that it compares first; nothing of them is kept nor logged.
type comparedFact struct {
	Fact   *string `json:"fact"`
	Older  *string `json:"older"`
	Status string  `json:"status"`
}

func (f comparedFact) readable() bool {
	return f.Fact != nil && strings.TrimSpace(*f.Fact) != "" && f.Older != nil &&
		(f.Status == factSame || f.Status == factDifferent || f.Status == factAbsent)
}

// known tells whether the older fiche says f too: by its status, or because f, said different, has all its
// figures in what the answer itself copied from that fiche, beside others: « Android 10 », and « Il faut
// Android 12. La version 3.1 se contentait d'Android 10 ». The same figures alone keep the status: « concert
// du 12 mai annulé » is not « concert le 12 mai ». So does a fact without figure.
func (f comparedFact) known() bool {
	return f.Status == factSame || f.Status == factDifferent && strings.ContainsFunc(*f.Fact, unicode.IsDigit) &&
		factcheck.Invented(*f.Fact) > 0 && factcheck.Invented(*f.Fact, *f.Older) == 0 && factcheck.Invented(*f.Older, *f.Fact) > 0
}

// readRelation returns the sentence of the link that answer makes between two fiches, newer being the
// last captured as it was sent, or "" and the class of what makes none. A sentence is never corrected:
// a missing link costs nothing.
func readRelation(answer Result, newer comparedFiche) (adds, class string) {
	if answer.StopReason == "max_tokens" || len(answer.ToolCalls) != 1 || answer.ToolCalls[0].Name != prompt.RelateFiches {
		return "", relateUnreadable
	}
	var said struct {
		SameSubject *bool          `json:"same_subject"`
		Compared    []comparedFact `json:"compared"`
		Adds        *string        `json:"adds"`
	}
	if err := json.Unmarshal(answer.ToolCalls[0].Input, &said); err != nil || said.SameSubject == nil || said.Adds == nil {
		return "", relateUnreadable
	}
	if !*said.SameSubject {
		return "", relateDifferent // whole without its facts: there is nothing to compare
	}
	if said.Compared == nil || slices.ContainsFunc(said.Compared, func(f comparedFact) bool { return !f.readable() }) {
		return "", relateUnreadable
	}
	adds = strings.TrimSpace(*said.Adds)
	switch {
	case adds == "", !slices.ContainsFunc(said.Compared, func(f comparedFact) bool { return !f.known() }):
		return "", relateNothingMore // whatever the sentence says, no fact is new
	case !isSentence(adds, store.MaxAdds):
		return "", relateForm
	case !sentenceHolds(adds, newer.Title, newer.Text):
		return "", relateInvented
	}
	return adds, ""
}

// formatted finds the formatting that the prompt forbids and that the app would show as it is: bold, a
// backquote, a Markdown link, a tag of HTML or any closing one. A name to fill in, as <nom>, is a part of
// a command.
var formatted = regexp.MustCompile("(?i)\\*\\*|`|\\[[^\\]]*\\]\\([^)]*\\)|</[a-z]|<(?:a|b|br|code|div|em|h[1-6]|hr|i|img|kbd|li|mark|ol|p|pre|s|small|span|strong|sub|sup|u|ul)(?:\\s[^<>]*)?/?>")

// isSentence tells whether text has the form of a sentence that the app shows as it is, that of a link or
// one found on the web: one line of longest characters at most, without formatting, web address, tabulation, separator of lines nor any other sign
// that does not show. A decoded text that was not UTF-8 holds utf8.RuneError. A host alone is a name, such as
// Node.js.
func isSentence(text string, longest int) bool {
	return utf8.RuneCountInString(text) <= longest && !factcheck.HoldsAddress(text) && !formatted.MatchString(text) &&
		!strings.ContainsFunc(text, func(r rune) bool {
			return r == utf8.RuneError || !unicode.IsPrint(r) && !unicode.Is(unicode.Zs, r)
		})
}

// sentenceHolds tells whether each figure, version and option of a command that adds cites is in the title
// or the text of the newer fiche (RG-37, RG-144). It does not see a command in plain words, another month
// beside the same day, nor another currency beside the same amount: the trial reads for them (design D8).
func sentenceHolds(adds, title, text string) bool { return factcheck.Invented(adds, title, text) == 0 }

// linkHolds is the store.Holds of the links: the check of a new sentence, on the whole fiche.
func linkHolds(adds, title string, fiche json.RawMessage) bool {
	newer, err := ficheToCompare(store.ComparedFiche{Title: title, Fiche: fiche})
	return err == nil && sentenceHolds(adds, newer.Title, newer.Text)
}

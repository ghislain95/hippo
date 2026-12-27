package analysis

import (
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file writes the request of a web search about an item (RG-12, RG-92, RG-143, web-supplement design
// D4, D5). It holds the date, the title, the question and the text of the fiche, and nothing else of the
// item: neither note, annotations, address, category, tags, extracted text, identifier nor supplement. What
// only the capture note says is not in it, so that the AI service cannot search it, but for the words by
// which the note itself asks for a search (RG-158, capture-note design D14).

const (
	// webMaxTokens caps the answer, its thinking and the words of its searches included. An answer cut by it
	// gives nothing.
	webMaxTokens = 6_000
	// webMaxUses is how many times one call may search: the second one takes the name the first one found.
	webMaxUses = 2
	// webMaxInput is the most input tokens the highest cost counts, for the prompt, the message and the
	// results of the searches together; the service bounds none, and what passes it is settled at its real
	// cost. One more token would count them all at the price of a long prompt.
	webMaxInput = longPromptTokens
)

// webBlocked are the sites the search leaves out: a page that cannot be read without an account proves
// nothing.
var webBlocked = []string{
	"instagram.com", "facebook.com", "tiktok.com", "threads.net", "threads.com", "x.com", "twitter.com",
	"pinterest.com", "linkedin.com", "quora.com",
}

// ErrQuestionRepeatsNote: the question of the item holds a word or a number that only its capture note
// says. It is not searched.
var ErrQuestionRepeatsNote = errors.New("the question repeats the capture note")

// ErrRequestNotSent: the question that an answer drew from the request of a capture note may not leave
// (RG-158). It is not searched, nor corrected.
var ErrRequestNotSent = errors.New("the question of the request may not leave")

// webAsked is what the user message of a web search says of an item: one JSON object on one line, so that no
// title nor text can close its frame. The final part of the prompt, the same for every item, follows it.
type webAsked struct {
	Date     string `json:"date"`
	Title    string `json:"titre"`
	Question string `json:"question"`
	Fiche    string `json:"fiche"`
}

// WebRequest is the request of a web search, with what its answer is read against (web_answer.go).
type WebRequest struct {
	// Body is the body of the Messages API request.
	Body []byte
	// KeptHome is how many of the title and the lines of the fiche are not in Body, for they hold a word of
	// the capture note alone, or of the part of it that asks nothing.
	KeptHome int

	asked webAsked
	page  string // the page of the item, as pageKey names it; it does not leave
}

// NewWebRequest is the request that searches the web about item on day, with the prompt p. It is
// ErrQuestionRepeatsNote for a question that may not leave. Whether the item itself may leave, and whether
// its note is still this one, is for ReserveWebSearch to tell, just before.
func NewWebRequest(model string, p prompt.Web, item store.WebItem, day time.Time) (WebRequest, error) {
	var note factcheck.Words
	if item.Note != nil {
		note = onlyPersonal(*item.Note, item.SiteName, item.Sources)
	}
	if note.In(item.Question) {
		return WebRequest{}, ErrQuestionRepeatsNote
	}
	return newWebRequest(model, p, item, note, day)
}

// NewAskedWebRequest is the request of the search that the capture note of item asks for in passages, those
// of its kind (factcheck.RequestOf), with item.Question for question. Only the words of passages may leave
// of the note: it is ErrRequestNotSent for a question that holds another one, or that is out of its form, and
// the title and the lines of the fiche that hold one stay home (RG-158, capture-note design D14).
func NewAskedWebRequest(model string, p prompt.Web, item store.WebItem, passages string, day time.Time) (WebRequest, error) {
	if item.Note == nil {
		return WebRequest{}, ErrRequestNotSent
	}
	asking := factcheck.Asking{Note: *item.Note, Request: passages, Sources: textsOf(item.SiteName, item.Sources)}
	if !hasText(item.Sources) { // an image or a shared preview, whose only text is what the AI read of it
		asking.Read = []string{item.Title, item.Fiche}
	}
	if !asking.Allows(item.Question) {
		return WebRequest{}, ErrRequestNotSent
	}
	item.Question = strings.TrimSpace(item.Question)
	return newWebRequest(model, p, item, asking.Private(), day)
}

// newWebRequest is the request that searches item.Question about item, without its title nor the lines of
// its fiche that hold one of the words private.
func newWebRequest(model string, p prompt.Web, item store.WebItem, private factcheck.Words, day time.Time) (WebRequest, error) {
	r := WebRequest{asked: webAsked{Date: capture.FrenchDay(day), Question: item.Question}}
	if private.In(item.Title) {
		r.KeptHome++
	} else {
		r.asked.Title = factcheck.WithoutAddresses(item.Title)
	}
	var lines []string
	for line := range strings.SplitSeq(item.Fiche, "\n") {
		if private.In(line) {
			r.KeptHome++
			continue
		}
		lines = append(lines, factcheck.WithoutAddresses(line))
	}
	r.asked.Fiche = cutAtLine(strings.Join(lines, "\n"))
	if source, ok := webSource(item.URL); ok {
		r.page = pageKey(source)
	}
	var err error
	if r.Body, err = webBody(model, p, r.asked); err != nil {
		return WebRequest{}, err
	}
	return r, nil
}

// webBody is the Messages API body that searches asked (docs/prompt/web/README.md). The tool is not forced:
// the model may answer without a search. It searches directly, not from a code it writes, so that its
// answer cites its pages.
func webBody(model string, p prompt.Web, asked webAsked) ([]byte, error) {
	type textBlock struct {
		Type string `json:"type"`
		Text string `json:"text"`
	}
	type tool struct {
		Type           string   `json:"type"`
		Name           string   `json:"name"`
		MaxUses        int      `json:"max_uses"`
		AllowedCallers []string `json:"allowed_callers"`
		BlockedDomains []string `json:"blocked_domains"`
	}
	type thinking struct {
		Type    string `json:"type"`
		Display string `json:"display"`
	}
	type outputConfig struct {
		Effort string `json:"effort"`
	}
	type message struct {
		Role    string      `json:"role"`
		Content []textBlock `json:"content"`
	}
	content, err := marshal(asked)
	if err != nil {
		return nil, fmt.Errorf("web search body: %w", err)
	}
	request := struct {
		Model        string        `json:"model"`
		MaxTokens    int           `json:"max_tokens"`
		Thinking     *thinking     `json:"thinking,omitempty"`
		OutputConfig *outputConfig `json:"output_config,omitempty"`
		System       []textBlock   `json:"system"`
		Tools        []tool        `json:"tools"`
		Messages     []message     `json:"messages"`
	}{
		Model: model, MaxTokens: webMaxTokens,
		System: []textBlock{{Type: "text", Text: p.Fixed}},
		Tools: []tool{{
			Type: "web_search_20260318", Name: "web_search", MaxUses: webMaxUses, AllowedCallers: []string{"direct"}, BlockedDomains: webBlocked,
		}},
		Messages: []message{{Role: "user", Content: []textBlock{{Type: "text", Text: string(content) + "\n\n" + p.Final}}}},
	}
	if thinkingModel(model) {
		request.Thinking = &thinking{Type: "adaptive", Display: "omitted"}
		request.OutputConfig = &outputConfig{Effort: "medium"}
	}
	body, err := marshal(request)
	if err != nil {
		return nil, fmt.Errorf("web search body: %w", err)
	}
	return body, nil
}

// HighestWebSearchCost is what one web search is reserved at: its searches, webMaxInput tokens and the
// whole cap of its answer (design D7).
func HighestWebSearchCost(p Prices) float64 {
	return WebSearchCost(Usage{Input: webMaxInput, Output: webMaxTokens, WebSearches: webMaxUses}, p)
}

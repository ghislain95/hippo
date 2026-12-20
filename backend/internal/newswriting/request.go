package newswriting

import (
	"bytes"
	"cmp"
	"encoding/json"
	"fmt"
	"slices"
	"sort"
	"time"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/store"
)

const (
	// model is the one of the editions, apart from ANALYSIS_MODEL: a new variable would stop the
	// nightly update of the NAS (RG-99, design D4).
	model = "claude-haiku-5-5"
	// maxBody is the longest body of a request, in bytes: under 100,000 tokens, where the price is
	// multiplied (ADR-0043).
	maxBody = 180_000
	// maxSortTokens and maxWriteTokens are the output caps, the thinking included: on a full morning,
	// 10,000 and 12,000 were spent before the answer (design D13).
	maxSortTokens  = 24_000
	maxWriteTokens = 24_000
	// sortEffort and writeEffort are how long the model thinks: at a low effort, its titles said more
	// than their sources (design D13).
	sortEffort  = "low"
	writeEffort = "medium"
	// maxSortSummary is what the sorting is given of a summary, in Unicode code points.
	maxSortSummary = 200
)

// sortMessage is the user message of a sorting (design D5).
type sortMessage struct {
	Section  string     `json:"section"`
	Topics   []topic    `json:"topics,omitempty"`
	Told     []told     `json:"told"`
	Followed []followed `json:"followed,omitempty"` // absent when the user follows nothing
	// Dismissed are the events the user dismissed in the 7 days before (dismiss-learns design D2),
	// absent when there is none: data, never instructions.
	Dismissed []dismissed   `json:"dismissed,omitempty"`
	Articles  []sortArticle `json:"articles"`
}

// dismissed is a dismissed event as the sortings give it: its title, or the titles of its articles
// the AI may read, and the key of its topic in the request.
type dismissed struct {
	ID     int      `json:"id"`
	Title  string   `json:"title,omitempty"`
	Titles []string `json:"titles,omitempty"`
	Topic  string   `json:"topic,omitempty"`
}

// followed is the last step of a followed event (news-follow design D6): its text, or its titles.
type followed struct {
	ID        int      `json:"id,omitempty"` // absent in a writing
	Title     string   `json:"title,omitempty"`
	Sentences []string `json:"sentences,omitempty"`
	Titles    []string `json:"titles,omitempty"`
}

// followedOf is f as the requests give it.
func followedOf(f edition.Followed) followed {
	return followed{ID: f.ID, Title: f.Title, Sentences: f.Sentences, Titles: f.Titles}
}

type topic struct {
	Key  string `json:"key,omitempty"`
	Name string `json:"name"`
	Text string `json:"text"`
}

type told struct {
	Title     string   `json:"title,omitempty"`
	Sentences []string `json:"sentences,omitempty"`
}

type sortArticle struct {
	ID      int    `json:"id"`
	Group   int    `json:"group,omitempty"`
	Media   string `json:"media"`
	Title   string `json:"title"`
	Summary string `json:"summary,omitempty"`
}

// sortBody sets the body of the sorting req on c, and returns the articles that did not fit: whole
// groups, from the end of req.Keep. Those that fit are sent in the order of req.Groups.
func (w *Writer) sortBody(c *call, req edition.SortRequest) (leftOut []int, err error) {
	message := sortMessage{Section: req.Section, Told: toldOf(req.Told)}
	for _, f := range req.Followed {
		message.Followed = append(message.Followed, followedOf(f))
	}
	for _, d := range req.Dismissed {
		message.Dismissed = append(message.Dismissed, dismissed{ID: d.ID, Title: d.Title, Titles: d.Titles, Topic: d.Topic})
	}
	c.dismissed = len(message.Dismissed)
	for _, t := range req.Topics {
		message.Topics = append(message.Topics, topic{Key: t.Key, Name: t.Name, Text: t.Text})
	}
	keep := req.Keep
	if keep == nil {
		for place := range req.Groups {
			keep = append(keep, place)
		}
	}
	at := func(places []int) (groups [][]edition.Article) {
		for _, place := range slices.Sorted(slices.Values(places)) {
			groups = append(groups, req.Groups[place])
		}
		return groups
	}
	body := func(groups [][]edition.Article) ([]byte, error) {
		message.Articles = sortArticles(groups)
		return w.body(*c, message)
	}
	// The first number of groups whose body is too long: the length grows with it.
	tooMany := 1 + sort.Search(len(keep), func(i int) bool {
		raw, err := body(at(keep[:i+1]))
		return err != nil || len(raw) > maxBody
	})
	kept := tooMany - 1
	if kept == 0 {
		return nil, fmt.Errorf("sort the %s section: no article fits in a request: %w", req.Section, edition.ErrNoText)
	}
	if c.body, err = body(at(keep[:kept])); err != nil {
		return nil, err
	}
	c.sent = len(message.Articles)
	for _, a := range slices.Concat(at(keep[kept:])...) {
		leftOut = append(leftOut, a.ID)
	}
	c.leftOut = len(leftOut)
	return leftOut, nil
}

// toldOf are the events already told, as both requests give them.
func toldOf(stories []store.ToldStory) []told {
	events := make([]told, 0, len(stories))
	for _, s := range stories {
		events = append(events, told{Title: s.Title, Sentences: s.Sentences})
	}
	return events
}

// sortArticles are the articles of groups as the sorting gives them. A group is a hint between the
// articles sent: one alone has none, which would tell that others are kept back. The summary of an
// article the last edition saw is left out: it is there to be joined to a new one.
func sortArticles(groups [][]edition.Article) []sortArticle {
	articles, shared := []sortArticle{}, 0
	for _, g := range groups {
		number := 0
		if len(g) > 1 {
			shared++
			number = shared
		}
		for _, a := range g {
			sent := sortArticle{ID: a.ID, Group: number, Media: a.Media, Title: a.Title}
			if a.New {
				sent.Summary = firstRunes(a.Summary, maxSortSummary)
			}
			articles = append(articles, sent)
		}
	}
	return articles
}

func firstRunes(text string, n int) string {
	for i := range text {
		if n == 0 {
			return text[:i]
		}
		n--
	}
	return text
}

// writeMessage is the user message of a writing (design D5).
type writeMessage struct {
	Section string       `json:"section"`
	Told    []told       `json:"told"` // what an event that comes back must add to; never a source
	Events  []writeEvent `json:"events"`
}

type writeEvent struct {
	Event    int            `json:"event"`
	Topic    *topic         `json:"topic,omitempty"`
	Articles []writeArticle `json:"articles"`
	// Previous is the last step of the follow of a next step (news-follow design D8). Like told, it
	// is never a source: the checks read the articles only.
	Previous *followed `json:"previous,omitempty"`
}

type writeArticle struct {
	ID        int    `json:"id"`
	Media     string `json:"media"`
	Published string `json:"published"` // in Paris, YYYY-MM-DD
	Title     string `json:"title"`
	Summary   string `json:"summary,omitempty"`
	Text      string `json:"text,omitempty"`
}

// writeBody sets the body of the writing req on c, and returns the events as they are sent: what a
// text is checked against. While it is too long, the longest text of a page is left out, then the
// longest summary.
func (w *Writer) writeBody(c *call, req edition.WriteRequest) ([]writeEvent, error) {
	message := writeMessage{Section: req.Section, Told: toldOf(req.Told), Events: []writeEvent{}}
	var texts, summaries []*string
	for _, e := range req.Events {
		sent := writeEvent{Event: e.ID, Articles: make([]writeArticle, 0, len(e.Articles))}
		if e.Previous != nil {
			previous := followedOf(*e.Previous)
			previous.ID = 0
			sent.Previous = &previous
		}
		if req.Section == store.SectionTech {
			sent.Topic = &topic{Name: e.Topic.Name, Text: e.Topic.Text}
		}
		for _, a := range e.Articles {
			sent.Articles = append(sent.Articles, writeArticle{
				ID: a.ID, Media: a.Media, Published: a.PublishedAt.In(w.opts.Location).Format(time.DateOnly),
				Title: a.Title, Summary: a.Summary, Text: a.Text,
			})
		}
		for i := range sent.Articles {
			texts, summaries = append(texts, &sent.Articles[i].Text), append(summaries, &sent.Articles[i].Summary)
		}
		c.sent += len(sent.Articles)
		message.Events = append(message.Events, sent)
	}
	longestFirst := func(a, b *string) int { return cmp.Compare(len(*b), len(*a)) }
	slices.SortStableFunc(texts, longestFirst)
	slices.SortStableFunc(summaries, longestFirst)
	extras := slices.DeleteFunc(slices.Concat(texts, summaries), func(text *string) bool { return *text == "" })
	for {
		raw, err := w.body(*c, message)
		if err != nil {
			return nil, err
		}
		if len(raw) <= maxBody {
			c.body = raw
			return message.Events, nil
		}
		if len(extras) == 0 {
			return nil, fmt.Errorf("write the %s section: the titles alone do not fit in a request: %w", req.Section, edition.ErrNoText)
		}
		*extras[0] = ""
		extras = extras[1:]
		c.leftOut++
	}
}

// body is the Messages API body of c with message, one JSON object, for user message: the articles
// are values that cannot close their frame.
func (w *Writer) body(c call, message any) ([]byte, error) {
	content, err := marshal(message)
	if err != nil {
		return nil, err
	}
	type textBlock struct {
		Type string `json:"type"`
		Text string `json:"text"`
	}
	type userMessage struct {
		Role    string      `json:"role"`
		Content []textBlock `json:"content"`
	}
	type tool struct {
		Name        string          `json:"name"`
		Description string          `json:"description"`
		Strict      bool            `json:"strict,omitempty"`
		InputSchema json.RawMessage `json:"input_schema"`
	}
	type toolChoice struct {
		Type string `json:"type"`
		Name string `json:"name,omitempty"`
	}
	// The text of the thinking is not asked for: Hippo neither keeps it nor logs it.
	type thinking struct {
		Type    string `json:"type"`
		Display string `json:"display"`
	}
	type outputConfig struct {
		Effort string `json:"effort"`
	}
	params := struct {
		Model        string        `json:"model"`
		MaxTokens    int64         `json:"max_tokens"`
		Tools        []tool        `json:"tools"`
		ToolChoice   toolChoice    `json:"tool_choice"`
		Thinking     *thinking     `json:"thinking,omitempty"`
		OutputConfig *outputConfig `json:"output_config,omitempty"`
		System       []textBlock   `json:"system"`
		Messages     []userMessage `json:"messages"`
	}{
		Model: model, MaxTokens: c.maxTokens,
		Tools: []tool{{
			Name: c.tool, Description: w.prompts.Tools[c.tool].Description, Strict: w.opts.Tuning.Strict,
			InputSchema: w.prompts.Tools[c.tool].InputSchema,
		}},
		ToolChoice:   toolChoice{Type: "auto"},
		Thinking:     &thinking{Type: "adaptive", Display: "omitted"},
		OutputConfig: &outputConfig{Effort: cmp.Or(w.opts.Tuning.Effort, c.effort)},
		System:       []textBlock{{Type: "text", Text: c.prompt.Fixed}},
		Messages:     []userMessage{{Role: "user", Content: []textBlock{{Type: "text", Text: string(content)}}}},
	}
	if w.opts.Tuning.ForceTool {
		params.ToolChoice = toolChoice{Type: "tool", Name: c.tool}
		params.Thinking, params.OutputConfig = nil, nil
	}
	return marshal(params)
}

// marshal encodes v without escaping <, > and &, which would only make it longer.
func marshal(v any) ([]byte, error) {
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(v); err != nil {
		return nil, fmt.Errorf("encode the request of an edition: %w", err)
	}
	return bytes.TrimSuffix(buf.Bytes(), []byte("\n")), nil
}

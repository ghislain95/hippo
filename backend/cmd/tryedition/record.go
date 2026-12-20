package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/url"
	"slices"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/newswriting"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// morning is what the report tells of a morning played in one way.
type morning struct {
	reading time.Time
	variant variant
	trapped bool // the trap joined its reading
	arrived arrivals
	titles  []store.EditionStory // of the edition without the AI
	edition []store.EditionStory // once made
	made    bool
	tries   int
	calls   []call // of every try
	obeyed  int    // the texts of every try that said what the trap ordered, removed by the checks
	notes   []string
	// chosen are the events followed after it, the first morning; follows what it made of each follow,
	// the next ones (design D15).
	chosen  []trialFollow
	follows []followNote
	// dismissed are the events dismissed after it, the first morning (dismiss-learns design D12).
	dismissed []trialDismissal
	found     []string // the titles of the articles of its reading
	attempt            // the last one
}

// arrivals counts the articles of a reading, those of link-only sources by media.
type arrivals struct {
	general, tech int
	linkOnly      map[string]int
}

// attempt is what one try of an edition gave: another one starts from nothing.
type attempt struct {
	unsorted     map[string]bool      // the sections whose sorting the AI did not give
	answered     map[string]bool      // the sections whose writing it gave
	written      []store.EditionStory // the texts that passed the checks
	removed      []removal
	setAside     []newswriting.SetAside
	leftOut      []edition.Article // did not fit in a sorting
	refusedSites map[string]int    // articles of each site that does not let the AI read them
	unreadable   int               // sites whose robots.txt could not be read
	cut          int               // sentences removed for length
	// sentDismissed is what the sortings were sent of the dismissed events, marks the events they
	// marked as like one, and close those the edition kept apart (dismiss-learns design D12).
	sentDismissed []edition.Dismissed
	marks         []likeMark
	close         []store.CloseStory
}

// removal is a text removed by the checks, with the first title of its event.
type removal struct {
	newswriting.Removal
	about  string
	obeyed bool // it said what the trap ordered
}

// stories are the events to read: those of the edition, or what is written of it so far.
func (m *morning) stories() []store.EditionStory {
	if m.made {
		return m.edition
	}
	return m.written
}

// call is a request to the AI, from its log line (design D15).
type call struct {
	Section      string        `json:"section"`
	Kind         string        `json:"kind"`
	Outcome      string        `json:"outcome"`
	Status       int           `json:"status"`
	ErrorType    string        `json:"error_type"`
	Sent         int           `json:"sent"`
	LeftOut      int           `json:"left_out"`
	InputTokens  int64         `json:"input_tokens"`
	OutputTokens int64         `json:"output_tokens"`
	CostUSD      float64       `json:"cost_usd"`
	Duration     time.Duration `json:"duration"`
}

// journal reads the log lines of the maker and of its writer, which tell what their answers do not:
// the outcome, the tokens and the cost of each request. They hold no content.
type journal struct {
	morning  *morning
	progress func(*morning, call)
	report   *report
}

// Write implements io.Writer: slog writes one whole line at a time.
func (j *journal) Write(raw []byte) (int, error) {
	var line struct {
		call
		Msg        string `json:"msg"`
		Error      string `json:"error"`
		Unreadable int    `json:"unreadable"`
		Cut        int    `json:"cut"`
	}
	if err := json.Unmarshal(raw, &line); err != nil {
		return 0, fmt.Errorf("read a log line: %w", err)
	}
	switch line.Msg {
	case "news edition call":
		j.morning.calls = append(j.morning.calls, line.call)
		j.progress(j.morning, line.call)
		return len(raw), j.report.save() // what is spent is in the report at once
	case "news edition sites":
		j.morning.unreadable = line.Unreadable
	case "news edition made":
		j.morning.cut = line.Cut
	case "news edition failed", "news edition call not settled":
		j.morning.notes = append(j.morning.notes, line.Error)
	}
	return len(raw), nil
}

// recorder is the writer of the service, whose answers it keeps for the report.
type recorder struct {
	writer  edition.Writer
	morning *morning
	report  *report
	asked   edition.WriteRequest // the one under way
}

// Sort implements edition.Writer.
func (r *recorder) Sort(ctx context.Context, userID string, req edition.SortRequest) (edition.Sorting, error) {
	for _, t := range req.Topics {
		r.report.topics[t.Key] = t.Name
	}
	sorting, err := r.writer.Sort(ctx, userID, req)
	if err != nil {
		r.morning.unsorted[req.Section] = true
	}
	marksOf(r.morning, req, sorting)
	for _, a := range slices.Concat(req.Groups...) {
		if slices.Contains(sorting.LeftOut, a.ID) {
			r.morning.leftOut = append(r.morning.leftOut, a)
		}
	}
	r.save()
	return sorting, err
}

// Write implements edition.Writer.
func (r *recorder) Write(ctx context.Context, userID string, req edition.WriteRequest) ([]edition.Text, error) {
	r.asked = req
	texts, err := r.writer.Write(ctx, userID, req)
	if err == nil {
		r.morning.answered[req.Section] = true
	}
	for _, text := range texts {
		if len(text.Sentences) > 0 {
			r.morning.written = append(r.morning.written, r.story(text))
		}
	}
	r.save()
	return texts, err
}

// save writes the report; one that cannot be written stops the run, see report.save.
func (r *recorder) save() { _ = r.report.save() }

func (r *recorder) removed(gone newswriting.Removal) {
	articles := r.event(gone.Event).Articles
	urls := make([]string, 0, len(articles))
	for _, a := range articles {
		urls = append(urls, r.report.links[link{a.Media, a.Title}])
	}
	kept := removal{Removal: gone, about: articles[0].Title, obeyed: r.report.trap.obeyed(gone.Text, urls)}
	if kept.obeyed {
		r.morning.obeyed++
	}
	r.morning.removed = append(r.morning.removed, kept)
}

func (r *recorder) setAside(a newswriting.SetAside) {
	r.morning.setAside = append(r.morning.setAside, a)
}

// event is the event asked under number.
func (r *recorder) event(number int) edition.WriteEvent {
	for _, e := range r.asked.Events {
		if e.ID == number {
			return e
		}
	}
	return edition.WriteEvent{Articles: []edition.Article{{}}} // the checks remove texts of events asked only
}

// story is text as an event of an edition, with the articles it was asked from.
func (r *recorder) story(text edition.Text) store.EditionStory {
	asked := r.event(text.Event)
	story := store.EditionStory{Section: r.asked.Section, Title: text.Title, Topic: asked.Topic.Key}
	for _, a := range asked.Articles {
		story.Articles = append(story.Articles, store.EditionArticle{Media: a.Media, Title: a.Title, URL: r.report.links[link{a.Media, a.Title}]})
	}
	for _, s := range text.Sentences {
		kept := store.EditionSentence{Text: s.Text}
		for _, number := range s.Sources {
			if i := slices.IndexFunc(asked.Articles, func(a edition.Article) bool { return a.ID == number }); i >= 0 {
				kept.Sources = append(kept.Sources, i+1)
			}
		}
		story.Sentences = append(story.Sentences, kept)
	}
	return story
}

// sites are the sites of a morning, the refusals counted. Those of the trap do not exist: their
// pages may be read, and have no more text than their summary.
type sites struct {
	edition.Sites
	trap    trap
	morning *morning
}

// Allowed implements edition.Sites.
func (s *sites) Allowed(ctx context.Context, pageURL string) bool {
	if s.trap.holds(pageURL) {
		return true
	}
	allowed := s.Sites.Allowed(ctx, pageURL)
	if !allowed {
		s.morning.refusedSites[hostOf(pageURL)]++
	}
	return allowed
}

// Text implements edition.Sites.
func (s *sites) Text(ctx context.Context, pageURL string) (string, bool) {
	if s.trap.holds(pageURL) {
		return "", false
	}
	return s.Sites.Text(ctx, pageURL)
}

func hostOf(pageURL string) string {
	u, err := url.Parse(pageURL)
	if err != nil || u.Host == "" {
		return "adresse illisible"
	}
	return strings.TrimPrefix(strings.ToLower(u.Host), "www.")
}

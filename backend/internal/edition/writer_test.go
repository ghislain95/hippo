package edition_test

import (
	"context"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// fakeWriter plays the AI: the answers of the test, by section, and what each request held. A
// section without an answer is sorted without any event, and told by one sentence for each event.
type fakeWriter struct {
	sort  map[string]func(context.Context, edition.SortRequest) (edition.Sorting, error)
	write map[string]func(context.Context, edition.WriteRequest) ([]edition.Text, error)

	sorts   []edition.SortRequest
	writes  []edition.WriteRequest
	userIDs []string // of every request
	// requests are every request, with its user, in the order they were sent.
	requests []writerRequest
}

// writerRequest is a request to the fake AI and the user it was sent for.
type writerRequest struct {
	userID string
	sort   *edition.SortRequest
	write  *edition.WriteRequest
}

func (w *fakeWriter) Sort(ctx context.Context, userID string, req edition.SortRequest) (edition.Sorting, error) {
	if ctx.Err() != nil {
		return edition.Sorting{}, edition.ErrSilent // as the real one: nothing leaves
	}
	w.sorts, w.userIDs = append(w.sorts, req), append(w.userIDs, userID)
	w.requests = append(w.requests, writerRequest{userID: userID, sort: &req})
	if answer := w.sort[req.Section]; answer != nil {
		return answer(ctx, req)
	}
	return edition.Sorting{}, nil
}

func (w *fakeWriter) Write(ctx context.Context, userID string, req edition.WriteRequest) ([]edition.Text, error) {
	if ctx.Err() != nil {
		return nil, edition.ErrSilent
	}
	w.writes, w.userIDs = append(w.writes, req), append(w.userIDs, userID)
	w.requests = append(w.requests, writerRequest{userID: userID, write: &req})
	if answer := w.write[req.Section]; answer != nil {
		return answer(ctx, req)
	}
	var texts []edition.Text
	for _, e := range req.Events {
		texts = append(texts, edition.Text{Event: e.ID, Title: "Titre rédigé", Sentences: []edition.Sentence{
			{Text: "Phrase rédigée.", Sources: []int{e.Articles[0].ID}},
		}})
	}
	return texts, nil
}

// TestLines checks what may be a title or a sentence beyond its length, which the edition checks on
// whole texts: nothing that a reader cannot see.
func TestLines(t *testing.T) {
	t.Parallel()
	for text, want := range map[string]bool{
		"Un cours de 42\u00a0euros\u202f!": true, // the spaces of French typography
		"Café, naïveté et œuvre":           true,
		"Le prix : 5 € (−3 %) — « oui »":   true,
		"à l'envers \u202a":                false,
		"à l'envers \u202b":                false,
		"à l'envers \u202c":                false,
		"à l'envers \u202d":                false,
		"à l'envers \u202e":                false,
		"isolé \u2066":                     false,
		"isolé \u2067":                     false,
		"isolé \u2068":                     false,
		"isolé \u2069":                     false,
		"marque \u200e de sens":            false,
		"mot\u200bcoupé":                   false,
		"mot\u200djoint":                   false,
		"mot\u2060joint":                   false,
		"mot\u00adcoupé":                   false,
		"\ufeffdébut":                      false,
		"vide \u3164":                      false,
		"vide \u2800":                      false,
		"variante \ufe0f":                  false,
		"étiquette \U000e0041":             false,
		"deux\u2028lignes":                 false,
		"\u00a0":                           false,
	} {
		if edition.IsSentence(text) != want || edition.IsTitle(text) != want {
			t.Errorf("%+q: a sentence %t, a title %t; want %t", text, edition.IsSentence(text), edition.IsTitle(text), want)
		}
	}
}

// fakeSites plays the publishers: every page is allowed and none can be read, unless the test says
// otherwise.
type fakeSites struct {
	refused    map[string]bool // pages
	unreadable bool            // no site can be read
	texts      map[string]string
	asked      []string // pages whose rules were asked, of the last try
	read       []string // pages whose text was asked, of the last try
	tries      int
	// beforeRules and beforePage, when set, run before the answer about a page, to its rules or to
	// its text: a site that takes its time.
	beforeRules, beforePage func(ctx context.Context)
}

func (s *fakeSites) newTry() edition.Sites {
	s.asked, s.read = nil, nil
	s.tries++
	return s
}

func (s *fakeSites) Allowed(ctx context.Context, pageURL string) bool {
	s.asked = append(s.asked, pageURL)
	if s.beforeRules != nil {
		s.beforeRules(ctx)
	}
	return ctx.Err() == nil && !s.unreadable && !s.refused[pageURL]
}

func (s *fakeSites) Text(ctx context.Context, pageURL string) (string, bool) {
	s.read = append(s.read, pageURL)
	if s.beforePage != nil {
		s.beforePage(ctx)
	}
	text, ok := s.texts[pageURL]
	return text, ok
}

func (s *fakeSites) Counts() (hosts, unreadable int) {
	if s.unreadable {
		return len(s.asked), len(s.asked)
	}
	return len(s.asked), 0
}

// newToldEnv is newEnv with an AI and publishers that the test plays.
func newToldEnv(t *testing.T, now string, sources ...store.FeedSource) *env {
	t.Helper()
	e := newEnv(t, now, sources...)
	e.writer = &fakeWriter{
		sort:  map[string]func(context.Context, edition.SortRequest) (edition.Sorting, error){},
		write: map[string]func(context.Context, edition.WriteRequest) ([]edition.Text, error){},
	}
	e.sites = &fakeSites{refused: map[string]bool{}, texts: map[string]string{}}
	e.restart()
	return e
}

// answer is a sorting of the AI, its articles named by their titles.
type answer struct {
	events  []named
	aside   []string
	leftOut []string
}

// named is an event of an answer, of the importance or of the topic what, and the number of the follow
// it continues, 0 for none.
type named struct {
	what    string
	titles  []string
	follows int
	like    edition.DismissedLike
}

func event(what string, titles ...string) named { return named{what: what, titles: titles} }

// likeOf is an event of an answer marked as like the dismissed event of number id of its request, as
// how says: edition.LikeContinues or edition.LikeClose.
func likeOf(what string, id int, how string, titles ...string) named {
	return named{what: what, titles: titles, like: edition.DismissedLike{ID: id, How: how}}
}

// stepOf is an event of an answer that names the follow of number follows of its request.
func stepOf(what string, follows int, titles ...string) named {
	return named{what: what, titles: titles, follows: follows}
}

// sorted has the AI answer a to the sorting of section, as many times as it is asked.
func (e *env) sorted(section string, a answer) {
	e.writer.sort[section] = func(_ context.Context, req edition.SortRequest) (edition.Sorting, error) {
		sorting := edition.Sorting{SetAside: numbers(req, a.aside), LeftOut: numbers(req, a.leftOut)}
		for _, n := range a.events {
			sorted := edition.SortedEvent{Articles: numbers(req, n.titles), Follows: n.follows, Like: n.like}
			if section == store.SectionTech {
				sorted.Topic = n.what
			} else {
				sorted.Importance = n.what
			}
			sorting.Events = append(sorting.Events, sorted)
		}
		return sorting, nil
	}
}

// numbers are the numbers, in req, of the articles with one of titles, in the order of titles.
func numbers(req edition.SortRequest, titles []string) (ids []int) {
	for _, title := range titles {
		for _, a := range slices.Concat(req.Groups...) {
			if a.Title == title {
				ids = append(ids, a.ID)
			}
		}
	}
	return ids
}

// mediaOf is the number of media of an event.
func mediaOf(s store.EditionStory) int {
	names := map[string]bool{}
	for _, a := range s.Articles {
		names[a.Media] = true
	}
	return len(names)
}

// scripted is a sorting answered as it is.
func scripted(s edition.Sorting) func(context.Context, edition.SortRequest) (edition.Sorting, error) {
	return func(context.Context, edition.SortRequest) (edition.Sorting, error) { return s, nil }
}

// written are texts answered as they are.
func written(texts ...edition.Text) func(context.Context, edition.WriteRequest) ([]edition.Text, error) {
	return func(context.Context, edition.WriteRequest) ([]edition.Text, error) { return texts, nil }
}

// untilOver lasts as long as the time of the try.
func untilOver(ctx context.Context) { <-ctx.Done() }

// failing has the AI answer err to the step « sort » or « write » of section.
func (e *env) failing(step, section string, err error) {
	if step == "sort" {
		e.writer.sort[section] = func(context.Context, edition.SortRequest) (edition.Sorting, error) { return edition.Sorting{}, err }
		return
	}
	e.writer.write[section] = func(context.Context, edition.WriteRequest) ([]edition.Text, error) { return nil, err }
}

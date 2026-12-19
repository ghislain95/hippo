package newswriting_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"log/slog"
	"maps"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"os"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"
	_ "time/tzdata" // the Paris zone without the machine's time zone database

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
	"github.com/ghislain95/hippo/backend/internal/news"
	"github.com/ghislain95/hippo/backend/internal/newswriting"
	"github.com/ghislain95/hippo/backend/internal/schedule/scheduletest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this package make whole editions: the real maker, writer, client of the AI, reader
// of the sites and database. The AI and the sites are local servers, the clock is the one of the
// test, every title is fictional (ADR-0027).

const (
	fiveAM = "2026-12-16 05:00"
	four   = "2026-12-16 04:00" // before it
	sixAM  = "2026-12-16 06:00"
)

func source(name, section string) store.FeedSource {
	key := strings.ToLower(strings.ReplaceAll(name, " ", "-"))
	return store.FeedSource{Key: key, Name: name, Media: name, Section: section, URL: "http://" + key + ".example.com/feed"}
}

func linkOnly(s store.FeedSource) store.FeedSource {
	s.LinkOnly = true
	return s
}

// The sources of the tests, fictional.
var (
	marais = source("Le Marais", store.SectionGeneral)
	dune   = source("La Dune", store.SectionGeneral)
	crique = source("La Crique", store.SectionGeneral)
	phare  = linkOnly(source("Le Phare", store.SectionGeneral))
	octet  = source("Octet", store.SectionTech)
	pixel  = source("Pixel", store.SectionTech)
)

// syncBuffer collects the logs.
type syncBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *syncBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *syncBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.String()
}

// web is every site: each host of example.com resolves to one local server. A site answers 404 to
// what it was not given, its robots.txt included.
type web struct {
	addr  netip.AddrPort
	mu    sync.Mutex
	pages map[string]http.HandlerFunc // by host and path
	asked []string                    // host and path of every request, in order
	// home are the hosts with an address of the home network, which policy refuses.
	home map[string]netip.AddrPort
	down bool // no host can be resolved, as on a NAS without network
}

func newWeb(t *testing.T) *web {
	t.Helper()
	w := &web{pages: map[string]http.HandlerFunc{}, home: map[string]netip.AddrPort{}}
	server := httptest.NewServer(w)
	t.Cleanup(server.Close)
	w.addr = netip.MustParseAddrPort(server.Listener.Addr().String())
	return w
}

func (w *web) ServeHTTP(rw http.ResponseWriter, r *http.Request) {
	w.mu.Lock()
	w.asked = append(w.asked, r.Host+r.URL.Path)
	page := w.pages[r.Host+r.URL.Path]
	w.mu.Unlock()
	if page == nil {
		http.NotFound(rw, r)
		return
	}
	page(rw, r)
}

// Resolve is the extraction.Resolver of the sites.
func (w *web) Resolve(_ context.Context, host string, _ uint16) ([]netip.AddrPort, error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.down {
		return nil, &net.DNSError{Err: "dial udp: connect: network is unreachable", Name: host, IsTemporary: true}
	}
	if addr, atHome := w.home[host]; atHome {
		return []netip.AddrPort{addr}, nil
	}
	if !strings.HasSuffix(host, ".example.com") {
		return nil, &net.DNSError{Err: "no such host", Name: host, IsNotFound: true}
	}
	return []netip.AddrPort{w.addr}, nil
}

// policy accepts the sites only: any other address is a local one (RG-27).
func (w *web) policy(addr netip.AddrPort) bool { return addr == w.addr }

// unreachable cuts the network of the NAS.
func (w *web) unreachable() {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.down = true
}

// handle has address, « host/path », answer with page.
func (w *web) handle(address string, page http.HandlerFunc) {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.pages[address] = page
}

// serve has address answer with a body of contentType.
func (w *web) serve(address, contentType, body string) {
	w.handle(address, func(rw http.ResponseWriter, _ *http.Request) {
		rw.Header().Set("Content-Type", contentType)
		_, _ = io.WriteString(rw, body)
	})
}

// refuseClaude has the site host refuse the AI that reads for its user, and nobody else.
func (w *web) refuseClaude(host string) {
	w.serve(host+"/robots.txt", "text/plain", "User-agent: *\nAllow: /\n\nUser-agent: Claude-User\nDisallow: /\n")
}

// article has address answer with the page of an article.
func (w *web) article(address, text string) {
	w.serve(address, "text/html; charset=utf-8", string(pagestest.Article("Une page", text)))
}

func (w *web) requests() []string {
	w.mu.Lock()
	defer w.mu.Unlock()
	return slices.Clone(w.asked)
}

// refuse has address answer with the error code.
func (w *web) refuse(address string, code int) {
	w.handle(address, func(rw http.ResponseWriter, _ *http.Request) { rw.WriteHeader(code) })
}

// redirect has address send its visitors to another page.
func (w *web) redirect(address, to string) {
	w.handle(address, func(rw http.ResponseWriter, r *http.Request) { http.Redirect(rw, r, "http://"+to, http.StatusFound) })
}

// announce has the feed of s hold entries, and nothing else.
func (w *web) announce(s store.FeedSource, entries ...store.FeedEntry) {
	var b strings.Builder
	b.WriteString(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Un flux fictif</title>`)
	for _, e := range entries {
		fmt.Fprintf(&b, "<item><title>%s</title><link>%s</link><description>%s</description><pubDate>%s</pubDate></item>",
			html.EscapeString(e.Title), html.EscapeString(e.URL), html.EscapeString(e.Summary), e.PublishedAt.Format(time.RFC1123Z))
	}
	b.WriteString(`</channel></rss>`)
	w.serve(strings.TrimPrefix(s.URL, "http://"), "application/rss+xml", b.String())
}

// request is a request the AI received.
type request struct {
	raw       []byte // the whole body
	Model     string
	MaxTokens int64 `json:"max_tokens"`
	Tools     []struct {
		Name, Description string
		Strict            *bool
		InputSchema       json.RawMessage `json:"input_schema"`
	}
	ToolChoice   struct{ Type, Name string } `json:"tool_choice"`
	Thinking     *struct{ Type, Display string }
	OutputConfig *struct{ Effort string } `json:"output_config"`
	System       []struct{ Type, Text string }
	Messages     []struct {
		Role    string
		Content []struct{ Type, Text string }
	}

	user string // the user message
	message
}

// message is what the user message holds, for a sorting or a writing.
type message struct {
	Section string
	Topics  []struct{ Key, Name, Text string }
	Told    []struct {
		Title     string
		Sentences []string
	}
	Articles  []sent
	Followed  []followedStep
	Dismissed []struct {
		ID           int
		Title, Topic string
		Titles       []string
	}
	Events []struct {
		Event    int
		Topic    *struct{ Name, Text string }
		Articles []sent
		Previous *followedStep
	}
}

// followedStep is the last step of a follow, in a sorting or a writing.
type followedStep struct {
	ID                int
	Title             string
	Sentences, Titles []string
}

// sent is an article of a request.
type sent struct {
	ID, Group                              int
	Media, Published, Title, Summary, Text string
}

func (r request) step() string {
	if r.Tools[0].Name == "write_events" {
		return "write " + r.Section
	}
	return "sort " + r.Section
}

// ids are the numbers of the articles of r with one of titles, in the order of titles.
func (r request) ids(titles ...string) []int {
	articles := r.Articles
	for _, e := range r.Events {
		articles = append(articles, e.Articles...)
	}
	ids := []int{}
	for _, title := range titles {
		for _, a := range articles {
			if a.Title == title {
				ids = append(ids, a.ID)
			}
		}
	}
	return ids
}

// object is a JSON object of the test.
type object = map[string]any

// reply is what the AI answers to a request.
type reply func(rw http.ResponseWriter, r *http.Request, req request)

// ai is the AI service: it answers by step, « sort general » to « write tech ». A step without a
// reply sorts every group as an event, notable or about Java, and tells each event by one sentence.
type ai struct {
	mu       sync.Mutex
	replies  map[string]reply
	received []request
	t        *testing.T
}

func (a *ai) ServeHTTP(rw http.ResponseWriter, r *http.Request) {
	raw, err := io.ReadAll(r.Body)
	if err != nil {
		return // cut by the client
	}
	req := request{raw: raw}
	if err := json.Unmarshal(raw, &req); err != nil || r.URL.Path != "/v1/messages" || len(req.Tools) != 1 || len(req.Messages) != 1 {
		a.t.Errorf("request to %s: %v, want one message and one tool: %.300s", r.URL.Path, err, raw)
		return
	}
	req.user = req.Messages[0].Content[0].Text
	if err := json.Unmarshal([]byte(req.user), &req.message); err != nil {
		a.t.Errorf("user message: %v: %.300s", err, req.user)
		return
	}
	a.mu.Lock()
	a.received = append(a.received, req)
	answer := a.replies[req.step()]
	a.mu.Unlock()
	if answer == nil {
		answer = usualReply
	}
	answer(rw, r, req)
}

// usualReply is the answer to a step the test says nothing of.
func usualReply(rw http.ResponseWriter, r *http.Request, req request) {
	input(usual(req))(rw, r, req)
}

// usualWith is usualReply with other tokens.
func usualWith(inputTokens, outputTokens int) reply {
	return func(rw http.ResponseWriter, r *http.Request, req request) {
		body(answerJSON(req.Tools[0].Name, usual(req), "tool_use", inputTokens, outputTokens))(rw, r, req)
	}
}

func usual(req request) object {
	events := []object{}
	if strings.HasPrefix(req.step(), "write") {
		for _, e := range req.Events {
			events = append(events, told(e.Event, "Titre rédigé", sentence("Phrase rédigée.", e.Articles[0].ID)))
		}
		return object{"events": events}
	}
	groups := map[int]int{} // the place in events of each group
	for _, article := range req.Articles {
		if at, known := groups[article.Group]; known && article.Group > 0 {
			events[at]["articles"] = append(events[at]["articles"].([]int), article.ID)
			continue
		}
		groups[article.Group] = len(events)
		e := object{"articles": []int{article.ID}, "importance": "notable"}
		if req.Section == store.SectionTech {
			e = object{"articles": []int{article.ID}, "topic": "java"}
		}
		events = append(events, e)
	}
	return object{"events": events, "set_aside": []object{}}
}

// The tokens of an answer, unless the test says otherwise.
const inputTokens, outputTokens = 12_000, 900

// answerJSON is a message of the AI that thinks, then calls tool with in.
func answerJSON(tool string, in any, stop string, inputTokens, outputTokens int) string {
	raw, err := json.Marshal(object{
		"id": "msg_01", "type": "message", "role": "assistant", "model": "claude-haiku-5-5", "stop_reason": stop,
		"content": []object{
			{"type": "thinking", "thinking": "Une zibeline réfléchit.", "signature": "c2lnbmF0dXJl"},
			{"type": "tool_use", "id": "toolu_01", "name": tool, "input": in},
		},
		"usage": object{"input_tokens": inputTokens, "output_tokens": outputTokens, "output_tokens_details": object{"thinking_tokens": 300}},
	})
	if err != nil {
		panic(err) // a value of the test
	}
	return string(raw)
}

// input is a reply that calls the expected tool with in.
func input(in any) reply {
	return func(rw http.ResponseWriter, _ *http.Request, req request) {
		_, _ = io.WriteString(rw, answerJSON(req.Tools[0].Name, in, "tool_use", inputTokens, outputTokens))
	}
}

// body is a reply of raw.
func body(raw string) reply {
	return func(rw http.ResponseWriter, _ *http.Request, _ request) { _, _ = io.WriteString(rw, raw) }
}

// status is a reply of an error of the service.
func status(code int, errorType string) reply {
	return func(rw http.ResponseWriter, _ *http.Request, _ request) {
		rw.WriteHeader(code)
		_, _ = fmt.Fprintf(rw, `{"type":"error","error":{"type":%q,"message":"Une zibeline."}}`, errorType)
	}
}

// cutReply closes the connection once the request is received.
func cutReply(rw http.ResponseWriter, _ *http.Request, _ request) {
	if conn, _, err := rw.(http.Hijacker).Hijack(); err == nil {
		_ = conn.Close()
	}
}

// inTurn answers the first request of a step with the first of replies, and so on; the last one
// stays.
func inTurn(replies ...reply) reply {
	var mu sync.Mutex
	return func(rw http.ResponseWriter, r *http.Request, req request) {
		mu.Lock()
		answer := replies[0]
		if len(replies) > 1 {
			replies = replies[1:]
		}
		mu.Unlock()
		answer(rw, r, req)
	}
}

// sorting is a reply to a sorting, made from its request.
func sorting(events func(req request) []object, aside ...string) reply {
	return func(rw http.ResponseWriter, r *http.Request, req request) {
		set := []object{}
		for _, id := range req.ids(aside...) {
			set = append(set, object{"article": id, "reason": "already_told"})
		}
		input(object{"events": events(req), "set_aside": set})(rw, r, req)
	}
}

// writing is a reply to a writing, made from its request.
func writing(events func(req request) []object) reply {
	return func(rw http.ResponseWriter, r *http.Request, req request) {
		input(object{"events": events(req)})(rw, r, req)
	}
}

// judged is an event of the general news in a sorting.
func judged(importance string, ids []int) object {
	return object{"articles": ids, "importance": importance}
}

// told is an event in a writing.
func told(event int, title string, sentences ...object) object {
	return object{"event": event, "title": title, "sentences": sentences}
}

func sentence(text string, sources ...int) object {
	return object{"text": text, "sources": append([]int{}, sources...)}
}

// forecast is a sentence marked as the price forecast of author.
func forecast(author, text string, sources ...int) object {
	s := sentence(text, sources...)
	s["forecast_by"] = author
	return s
}

// on has the AI answer the step with answer.
func (a *ai) on(step string, answer reply) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.replies[step] = answer
}

// requests are those received for step, every one for "".
func (a *ai) requests(step string) (received []request) {
	a.mu.Lock()
	defer a.mu.Unlock()
	for _, r := range a.received {
		if step == "" || r.step() == step {
			received = append(received, r)
		}
	}
	return received
}

// env is a database with one user and their sources, the AI, the sites, and a maker that tells its
// editions.
type env struct {
	t         *testing.T
	st        *store.Store
	path      string
	userID    string
	clock     *scheduletest.Clock
	ai        *ai
	aiURL     string
	web       *web
	logs      *syncBuffer
	sources   []store.FeedSource
	links     int // given by entry
	budgetUSD float64
	tuning    newswriting.Tuning
	robots    time.Duration // for one robots.txt, 0 for the real one
	timeout   time.Duration // of a call, 0 for the real one
	observe   func(*newswriting.Options)
	maker     *edition.Maker
	next      time.Time // when the loop of the collector wakes next
	stop      func()    // the loop
}

// newEnv is an env at now in Paris, whose users have sources.
func newEnv(t *testing.T, now string, sources ...store.FeedSource) *env {
	t.Helper()
	st, path := storetest.OpenWithPath(t)
	e := &env{
		t: t, st: st, path: path, web: newWeb(t), logs: &syncBuffer{}, sources: sources, budgetUSD: 5,
		ai: &ai{t: t, replies: map[string]reply{}}, stop: func() {},
	}
	t.Cleanup(func() { e.stop() })
	server := httptest.NewServer(e.ai)
	t.Cleanup(server.Close)
	e.aiURL = server.URL
	e.clock = scheduletest.NewClock(e.paris(now))
	e.userID = e.user("owner")
	e.restart()
	return e
}

func (e *env) zone() *time.Location {
	e.t.Helper()
	loc, err := capture.LoadParis()
	if err != nil {
		e.t.Fatal(err)
	}
	return loc
}

// paris reads a date and time of Paris.
func (e *env) paris(value string) time.Time {
	e.t.Helper()
	at, err := time.ParseInLocation("2006-01-02 15:04", value, e.zone())
	if err != nil {
		e.t.Fatal(err)
	}
	return at.UTC()
}

// restart replaces the maker, as a restart of the service does.
func (e *env) restart() {
	e.t.Helper()
	logger := slog.New(slog.NewJSONHandler(e.logs, nil))
	e.maker = edition.NewMaker(edition.Options{
		Store: e.st, Writer: e.writerWith(e.st), Location: e.zone(), Clock: e.clock, Logger: logger,
		NewSites: func() edition.Sites {
			return extraction.NewSiteReader(extraction.SiteReaderOptions{
				Policy: e.web.policy, Resolver: e.web, Version: "test", RobotsTimeout: e.robots,
				ReaderCommand: []string{os.Args[0], extraction.ChildCommand},
			})
		},
	})
}

// launch starts the loop of the collector at the time of the clock, as a start of the service does,
// without waiting for its first round.
func (e *env) launch() {
	e.t.Helper()
	// Its own clock: a loop stopped before may have left a wait on the former one.
	e.clock = scheduletest.NewClock(e.clock.Now())
	e.restart()
	collector := news.NewCollector(news.Options{
		Store: e.st, Reader: extraction.NewFeedReader(extraction.FeedReaderOptions{Policy: e.web.policy, Resolver: e.web, Version: "test"}),
		Catalogue: e.catalogue(), Location: e.zone(), Clock: e.clock, Logger: slog.New(slog.NewJSONHandler(e.logs, nil)), AfterRound: e.maker.Make,
	})
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() {
		defer close(done)
		collector.Run(ctx)
	}()
	e.stop = func() {
		cancel()
		<-done
		e.stop = func() {}
	}
}

// start is launch, and returns once the first round is over, its edition included.
func (e *env) start() {
	e.t.Helper()
	e.launch()
	e.next = e.clock.Wait(e.t)
}

// advance moves the clock to to in Paris, the loop doing every round until then.
func (e *env) advance(to string) {
	e.t.Helper()
	until := e.paris(to)
	for !e.next.After(until) {
		e.clock.Set(e.next)
		e.next = e.clock.Wait(e.t)
	}
	e.clock.Set(until)
}

// wantMade checks when the editions of the owner were made, in Paris, and returns them.
func (e *env) wantMade(want ...string) []store.Edition {
	e.t.Helper()
	editions := storetest.Editions(e.t, e.path, e.userID)
	var made []string
	for _, ed := range editions {
		made = append(made, ed.MadeAt.In(e.zone()).Format("2006-01-02 15:04"))
	}
	if !slices.Equal(made, want) {
		e.t.Fatalf("editions made at %v, want %v; logs:\n%s", made, want, e.logs)
	}
	return editions
}

// catalogue gives the sources, and the five topics, which use those that are not general.
func (e *env) catalogue() store.FeedCatalogue {
	return storetest.CatalogueOf(storetest.FiveTopics, e.sources...)
}

// user is a new user with the sources and the five topics.
func (e *env) user(name string) string {
	e.t.Helper()
	id, err := e.st.CreateUser(e.t.Context(), name, "hash-"+name)
	if err != nil {
		e.t.Fatal(err)
	}
	if _, err := e.st.ApplyCatalogue(e.t.Context(), id, e.catalogue()); err != nil {
		e.t.Fatal(err)
	}
	return id
}

// entry is an article published at at in Paris, on a site of its own unless the test changes its
// link.
func (e *env) entry(title, summary, at string) store.FeedEntry {
	e.t.Helper()
	e.links++
	url := fmt.Sprintf("http://site%d.example.com/article", e.links)
	return store.FeedEntry{URL: url, NormalizedURL: url, Title: title, Summary: summary, PublishedAt: e.paris(at)}
}

// entryOn is entry with its link at address, « host/path ».
func (e *env) entryOn(address, title, summary, at string) store.FeedEntry {
	e.t.Helper()
	entry := e.entry(title, summary, at)
	entry.URL, entry.NormalizedURL = "http://"+address, "http://"+address
	return entry
}

// announce has the owner's source s announce entries now.
func (e *env) announce(s store.FeedSource, entries ...store.FeedEntry) {
	e.t.Helper()
	e.announceTo(e.userID, s, entries...)
}

func (e *env) announceTo(userID string, s store.FeedSource, entries ...store.FeedEntry) {
	e.t.Helper()
	id := storetest.Feeds(e.t, e.path, userID)[s.Key].ID
	if _, err := e.st.SaveReading(e.t.Context(), userID, id, store.FeedReading{At: e.clock.Now(), Entries: entries}); err != nil {
		e.t.Fatal(err)
	}
}

// make calls the maker at the time of the clock and returns the editions of the owner.
func (e *env) make() []store.Edition {
	e.t.Helper()
	e.maker.Make(e.t.Context())
	return storetest.Editions(e.t, e.path, e.userID)
}

// today makes the edition of the day and returns it.
func (e *env) today() store.Edition {
	e.t.Helper()
	editions := e.make()
	if len(editions) == 0 {
		e.t.Fatalf("no edition; logs:\n%s", e.logs)
	}
	return editions[len(editions)-1]
}

// wantMarks checks, in the edition of the day as the user reads it, which articles are marked as
// refusing the AI, by media.
func (e *env) wantMarks(want map[string]bool) {
	e.t.Helper()
	reading, err := edition.NewReader(e.st, e.clock.Now, e.zone()).Read(e.t.Context(), e.userID, e.clock.Now().Format(time.DateOnly))
	if err != nil {
		e.t.Fatalf("read the edition: %v; logs:\n%s", err, e.logs)
	}
	got := map[string]bool{}
	for _, s := range slices.Concat(reading.General, reading.Tech) {
		for _, a := range s.Articles {
			got[a.Media] = a.LinkOnly
		}
	}
	if !maps.Equal(got, want) {
		e.t.Errorf("articles marked %v, want %v", got, want)
	}
}

// calls are the recorded calls of the owner.
func (e *env) calls() []storetest.EditionCall {
	e.t.Helper()
	return storetest.EditionCalls(e.t, e.path, e.userID)
}

// lines are the log lines whose message is msg.
func (e *env) lines(msg string) (lines []map[string]any) {
	e.t.Helper()
	for raw := range strings.Lines(e.logs.String()) {
		var line map[string]any
		if err := json.Unmarshal([]byte(raw), &line); err != nil {
			e.t.Fatalf("log line %q: %v", raw, err)
		}
		if line["msg"] == msg {
			lines = append(lines, line)
		}
	}
	return lines
}

// outcomes are the steps and outcomes of the calls logged, in order.
func (e *env) outcomes() (outcomes []string) {
	e.t.Helper()
	for _, l := range e.lines("news edition call") {
		outcomes = append(outcomes, fmt.Sprintf("%s %s %s", l["kind"], l["section"], l["outcome"]))
	}
	return outcomes
}

func wantStrings(t *testing.T, what string, got []string, want ...string) {
	t.Helper()
	if !slices.Equal(got, want) {
		t.Errorf("%s:\n%q, want\n%q", what, got, want)
	}
}

// titles are those of the articles of each event of made in section, joined by « | ».
func titles(made store.Edition, section string) (events []string) {
	for _, s := range made.Stories {
		if s.Section != section {
			continue
		}
		var titles []string
		for _, a := range s.Articles {
			titles = append(titles, a.Title)
		}
		events = append(events, strings.Join(titles, " | "))
	}
	return events
}

// texts are the sentences of s.
func texts(s store.EditionStory) (texts []string) {
	for _, sentence := range s.Sentences {
		texts = append(texts, sentence.Text)
	}
	return texts
}

// wantPlain checks that an event has no text.
func wantPlain(t *testing.T, s store.EditionStory) {
	t.Helper()
	if s.Title != "" || len(s.Sentences) != 0 {
		t.Errorf("event %+v, want no text", s)
	}
}

// The titles of the tests: no two share three words.
const (
	barrage     = "Le barrage de Valdorme inquiète un ingénieur"
	barrageToo  = "Valdorme : un ingénieur ausculte le barrage"
	ferry       = "Un ferry relie les Aravelles au phare"
	compilateur = "Un compilateur sans pause"
	noyau       = "Le noyau démarre sans horloge"
)

// aDay is an env at now with an event of two media in general news and an article in the tech
// watch.
func aDay(t *testing.T, now string) *env {
	t.Helper()
	e := newEnv(t, now, marais, dune, octet)
	e.announce(marais, e.entry(barrage, "La paroi se fissure.", four))
	e.announce(dune, e.entry(barrageToo, "Une visite du mur.", four))
	e.announce(octet, e.entry(compilateur, "Il ne s'arrête plus.", four))
	return e
}

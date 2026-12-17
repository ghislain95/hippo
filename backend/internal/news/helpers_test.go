package news_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"html"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"
	_ "time/tzdata" // the Paris zone without the machine's time zone database

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/news"
	"github.com/ghislain95/hippo/backend/internal/schedule/scheduletest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

func paris(t *testing.T) *time.Location {
	t.Helper()
	loc, err := capture.LoadParis()
	if err != nil {
		t.Fatal(err)
	}
	return loc
}

// inParis reads a date and time of Paris, seconds optional.
func inParis(t *testing.T, value string) time.Time {
	t.Helper()
	if len(value) == len("2006-01-02 15:04") {
		value += ":00"
	}
	at, err := time.ParseInLocation(time.DateTime, value, paris(t))
	if err != nil {
		t.Fatal(err)
	}
	return at.UTC()
}

// The sources of the tests, fictional.
var (
	marais = store.FeedSource{Key: "le-marais", Name: "Le Marais", Media: "Le Marais", Section: "general", URL: "http://le-marais.example.com/feed"}
	octet  = store.FeedSource{Key: "octet", Name: "Octet", Media: "Octet", Section: "tech", URL: "http://octet.example.com/feed"}
	phare  = store.FeedSource{Key: "le-phare", Name: "Le Phare", Media: "Le Phare", Section: "general", URL: "http://le-phare.example.com/feed", LinkOnly: true}
)

// sites are the sites of the sources: every host of example.com resolves to one httptest
// server, which answers by host, unless its connections are refused or the network is down.
type sites struct {
	server  *httptest.Server
	addr    netip.AddrPort // of the server
	closed  netip.AddrPort // a port nothing listens on
	mu      sync.Mutex
	answers map[string]http.HandlerFunc // by host
	headers map[string][]http.Header    // of each request, by host
	refused map[string]bool
	down    bool
	// onResolve, when set, runs at each request: a site that takes its time.
	onResolve func()
}

func newSites(t *testing.T) *sites {
	t.Helper()
	s := &sites{answers: map[string]http.HandlerFunc{}, headers: map[string][]http.Header{}, refused: map[string]bool{}}
	s.server = httptest.NewServer(http.HandlerFunc(s.serve))
	t.Cleanup(s.server.Close)
	s.addr = netip.MustParseAddrPort(s.server.Listener.Addr().String())
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	s.closed = netip.MustParseAddrPort(listener.Addr().String())
	if err := listener.Close(); err != nil {
		t.Fatal(err)
	}
	return s
}

func (s *sites) serve(rw http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	s.headers[r.Host] = append(s.headers[r.Host], r.Header.Clone())
	answer := s.answers[r.Host]
	s.mu.Unlock()
	if answer == nil {
		http.NotFound(rw, r)
		return
	}
	answer(rw, r)
}

// Resolve is the extraction.Resolver of the sites.
func (s *sites) Resolve(_ context.Context, host string, _ uint16) ([]netip.AddrPort, error) {
	if s.onResolve != nil {
		s.onResolve()
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	switch {
	case s.down:
		return nil, &net.DNSError{Err: "network is unreachable", Name: host, IsTemporary: true}
	case s.refused[host]:
		return []netip.AddrPort{s.closed}, nil
	case strings.HasSuffix(host, ".example.com"):
		return []netip.AddrPort{s.addr}, nil
	}
	return nil, &net.DNSError{Err: "no such host", Name: host, IsNotFound: true}
}

// policy accepts the addresses of the sites only: any other is a local one (RG-27).
func (s *sites) policy(addr netip.AddrPort) bool { return addr == s.addr || addr == s.closed }

func host(source store.FeedSource) string {
	name, _, _ := strings.Cut(strings.TrimPrefix(source.URL, "http://"), "/")
	return name
}

// handle has the site of source answer with handler.
func (s *sites) handle(source store.FeedSource, handler http.HandlerFunc) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.answers[host(source)] = handler
}

// serveFeed has the site of source answer with body, and with the validators given as header
// name and value pairs.
func (s *sites) serveFeed(source store.FeedSource, body string, validators ...string) {
	s.handle(source, func(rw http.ResponseWriter, _ *http.Request) {
		rw.Header().Set("Content-Type", "application/rss+xml")
		for i := 0; i+1 < len(validators); i += 2 {
			rw.Header().Set(validators[i], validators[i+1])
		}
		_, _ = rw.Write([]byte(body))
	})
}

// serveStatus has the site of source answer with status, without body.
func (s *sites) serveStatus(source store.FeedSource, status int) {
	s.handle(source, func(rw http.ResponseWriter, _ *http.Request) { rw.WriteHeader(status) })
}

// refuse has the site of source refuse the connections, or accept them again.
func (s *sites) refuse(source store.FeedSource, refused bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.refused[host(source)] = refused
}

// setDown cuts the network of the NAS, or brings it back.
func (s *sites) setDown(down bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.down = down
}

// requests returns the headers of the requests the site of source received, in order.
func (s *sites) requests(source store.FeedSource) []http.Header {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]http.Header(nil), s.headers[host(source)]...)
}

// syncBuffer collects the logs of a collector.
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

// harness is a service that reads the sources of one user, on a fake clock and the sites of the
// test.
type harness struct {
	t       *testing.T
	st      *store.Store
	path    string
	userID  string
	sites   *sites
	clock   *scheduletest.Clock
	logs    *syncBuffer
	sources []store.FeedSource    // of the catalogue, all given at the first start
	topics  []store.StartingTopic // of the catalogue, JavaTopic alone for nil
	feeds   *store.FeedCatalogue  // the catalogue itself, instead of these two
	timeout time.Duration         // of a download, 0 for the real one
	next    time.Time             // when the collector wakes next
	stop    func()
}

// newHarness is a service not started yet, at now in Paris, with sources for those each user starts with.
func newHarness(t *testing.T, now string, sources ...store.FeedSource) *harness {
	t.Helper()
	st, path := storetest.OpenWithPath(t)
	h := &harness{
		t: t, st: st, path: path, sites: newSites(t), clock: scheduletest.NewClock(inParis(t, now)),
		logs: &syncBuffer{}, sources: sources, stop: func() {},
	}
	h.userID = h.user("owner")
	t.Cleanup(func() { h.stop() })
	return h
}

func (h *harness) user(name string) string {
	h.t.Helper()
	id, err := h.st.CreateUser(context.Background(), name, "hash-"+name)
	if err != nil {
		h.t.Fatal(err)
	}
	return id
}

// catalogue is the one of the service, whose topics use every source that is not general.
func (h *harness) catalogue() store.FeedCatalogue {
	if h.feeds != nil {
		return *h.feeds
	}
	return storetest.CatalogueOf(h.topics, h.sources...)
}

// wantTopics checks the names of the topics the user follows, in order.
func (h *harness) wantTopics(want ...string) {
	h.t.Helper()
	topics, err := h.st.Topics(h.t.Context(), h.userID)
	if err != nil {
		h.t.Fatal(err)
	}
	var got []string
	for _, topic := range topics {
		got = append(got, topic.Name)
	}
	if !slices.Equal(got, want) {
		h.t.Errorf("topics %q, want %q", got, want)
	}
}

// collector is a collector of the service, which makes the editions too.
func (h *harness) collector() *news.Collector {
	logger := slog.New(slog.NewJSONHandler(h.logs, nil))
	maker := edition.NewMaker(edition.Options{Store: h.st, Location: paris(h.t), Clock: h.clock, Logger: logger})
	return news.NewCollector(news.Options{
		Store: h.st,
		Reader: extraction.NewFeedReader(extraction.FeedReaderOptions{
			Policy: h.sites.policy, Resolver: h.sites, Version: "test", Timeout: h.timeout,
		}),
		Catalogue: h.catalogue(), Location: paris(h.t), Clock: h.clock, Logger: logger,
		AfterRound: maker.Make,
	})
}

// launch starts the collector, without waiting for its first round.
func (h *harness) launch() {
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	collector := h.collector()
	go func() {
		defer close(done)
		collector.Run(ctx)
	}()
	h.stop = func() {
		cancel()
		<-done
		h.stop = func() {}
	}
}

// start starts the collector, or starts it again after a stop, and returns once its first round
// is over.
func (h *harness) start() {
	h.t.Helper()
	h.launch()
	h.next = h.clock.Wait(h.t)
}

// startAt moves the clock of a stopped service to now in Paris, then starts it.
func (h *harness) startAt(now string) {
	h.t.Helper()
	h.clock.Set(inParis(h.t, now))
	h.start()
}

// advance moves the clock to to in Paris, the collector doing every round until then.
func (h *harness) advance(to string) {
	h.t.Helper()
	h.advanceTo(inParis(h.t, to))
}

func (h *harness) advanceTo(to time.Time) {
	h.t.Helper()
	for !h.next.After(to) {
		h.clock.Set(h.next)
		h.next = h.clock.Wait(h.t)
	}
	h.clock.Set(to)
}

// serveConditional has the site of source answer with body and the validator "v1", and with 304
// to a request that carries it.
func (h *harness) serveConditional(source store.FeedSource, body string) {
	h.sites.handle(source, func(rw http.ResponseWriter, r *http.Request) {
		rw.Header().Set("ETag", `"v1"`)
		if r.Header.Get("If-None-Match") == `"v1"` {
			rw.WriteHeader(http.StatusNotModified)
			return
		}
		_, _ = rw.Write([]byte(body))
	})
}

func (h *harness) feed(source store.FeedSource) storetest.FeedRow {
	h.t.Helper()
	f, found := storetest.Feeds(h.t, h.path, h.userID)[source.Key]
	if !found {
		h.t.Fatalf("no source %s", source.Key)
	}
	return f
}

func (h *harness) articles() []storetest.FeedEntryRow {
	h.t.Helper()
	return storetest.FeedEntries(h.t, h.path, h.userID)
}

// wantRequests checks how many requests the site of source has received.
func (h *harness) wantRequests(source store.FeedSource, want int) {
	h.t.Helper()
	if got := len(h.sites.requests(source)); got != want {
		h.t.Errorf("%s at %s: %d requests, want %d", source.Key, h.clock.Now().In(paris(h.t)).Format("02/01 15:04"), got, want)
	}
}

// wantFailing checks that source fails since since in Paris, for reason.
func (h *harness) wantFailing(source store.FeedSource, since, reason string) {
	h.t.Helper()
	f := h.feed(source)
	if f.FailingSince == nil || !f.FailingSince.Equal(inParis(h.t, since)) || f.FailureReason != reason {
		h.t.Errorf("%s fails since %v for %q, want since %s for %q", source.Key, f.FailingSince, f.FailureReason, since, reason)
	}
}

// wantRead checks that source does not fail, and was last read at at in Paris.
func (h *harness) wantRead(source store.FeedSource, at string) {
	h.t.Helper()
	f := h.feed(source)
	if f.FailingSince != nil || f.LastSuccess == nil || !f.LastSuccess.Equal(inParis(h.t, at)) || !f.LastAttempt.Equal(*f.LastSuccess) {
		h.t.Errorf("source %+v, want last read at %s and not failing", f, at)
	}
}

// wantTitles checks the titles of the articles, in the order they were kept.
func (h *harness) wantTitles(want ...string) {
	h.t.Helper()
	got := []string{}
	for _, a := range h.articles() {
		got = append(got, a.Title)
	}
	if fmt.Sprint(got) != fmt.Sprint(want) {
		h.t.Errorf("articles %q, want %q", got, want)
	}
}

// logLines returns the log lines whose message is msg, in order.
func (h *harness) logLines(msg string) []map[string]any {
	h.t.Helper()
	var lines []map[string]any
	for _, raw := range strings.Split(strings.TrimSpace(h.logs.String()), "\n") {
		if raw == "" {
			continue
		}
		var line map[string]any
		if err := json.Unmarshal([]byte(raw), &line); err != nil {
			h.t.Fatalf("log line %q: %v", raw, err)
		}
		if line["msg"] == msg {
			lines = append(lines, line)
		}
	}
	return lines
}

// item is an entry of an RSS feed; an empty part is left out.
type item struct{ title, link, date, summary string }

// published is the date of an entry, at at in Paris.
func published(t *testing.T, at string) string {
	t.Helper()
	return inParis(t, at).Format(time.RFC1123Z)
}

// entry is a complete item named name, published at 04:00 on 15 December 2026 in Paris.
func entry(name string) item {
	return item{
		title: "Titre " + name, link: "https://example.com/" + name, date: "Tue, 15 Dec 2026 04:00:00 +0100",
		summary: "Résumé " + name + ".",
	}
}

func (i item) xml() string {
	var b strings.Builder
	b.WriteString("<item>")
	for _, part := range [][2]string{{"title", i.title}, {"link", i.link}, {"pubDate", i.date}, {"description", i.summary}} {
		if part[1] != "" {
			fmt.Fprintf(&b, "<%s>%s</%s>", part[0], html.EscapeString(part[1]), part[0])
		}
	}
	b.WriteString("</item>")
	return b.String()
}

// rss is an RSS 2.0 feed of items.
func rss(items ...item) string {
	var b strings.Builder
	b.WriteString(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Un flux fictif</title>`)
	for _, i := range items {
		b.WriteString(i.xml())
	}
	b.WriteString(`</channel></rss>`)
	return b.String()
}

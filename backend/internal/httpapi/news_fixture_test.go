package httpapi_test

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
	"github.com/ghislain95/hippo/backend/internal/news"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The fixture of the scenarios of openspec/specs/news-choices/spec.md: the API,
// the rounds of readings and the editions on one database, one clock and fictional sites.

// newsSites are the sites of a test: every host under « .example », a domain each, is one server on
// this machine.
type newsSites struct {
	server  *httptest.Server
	addr    netip.AddrPort
	roots   *x509.CertPool
	mu      sync.Mutex
	answers map[string]http.HandlerFunc // by host + path
	asked   []*http.Request             // in order
	local   map[string]netip.AddrPort   // hosts that resolve to an address of the home network
	conns   atomic.Int64
}

func newNewsSites(t *testing.T) *newsSites {
	t.Helper()
	s := &newsSites{answers: map[string]http.HandlerFunc{}, local: map[string]netip.AddrPort{}}
	cert, roots := pagestest.Certificate(t, "*.example", "*.le-marais.example", "*.gazette.example")
	s.roots = roots
	s.server = httptest.NewUnstartedServer(http.HandlerFunc(s.serve))
	s.server.TLS = &tls.Config{Certificates: []tls.Certificate{cert}, MinVersion: tls.VersionTLS12}
	s.server.Config.ErrorLog = slog.NewLogLogger(slog.DiscardHandler, slog.LevelError)
	s.server.Config.ConnState = func(_ net.Conn, state http.ConnState) {
		if state == http.StateNew {
			s.conns.Add(1)
		}
	}
	s.server.StartTLS()
	t.Cleanup(s.server.Close)
	s.addr = netip.MustParseAddrPort(s.server.Listener.Addr().String())
	return s
}

func (s *newsSites) serve(rw http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	s.asked = append(s.asked, r)
	answer := s.answers[hostPath(r)]
	s.mu.Unlock()
	if answer == nil {
		http.NotFound(rw, r)
		return
	}
	answer(rw, r)
}

// hostPath is what r asks, « octet.example/feed ».
func hostPath(r *http.Request) string { return strings.ToLower(r.Host) + r.URL.Path }

// Resolve is the extraction.Resolver of the sites.
func (s *newsSites) Resolve(_ context.Context, host string, _ uint16) ([]netip.AddrPort, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if addr, isLocal := s.local[host]; isLocal {
		return []netip.AddrPort{addr}, nil
	}
	if strings.HasSuffix(host, ".example") {
		return []netip.AddrPort{s.addr}, nil
	}
	return nil, &net.DNSError{Err: "no such host", Name: host, IsNotFound: true}
}

// policy is the one of production, the server of the sites standing for the public internet.
func (s *newsSites) policy(addr netip.AddrPort) bool {
	return addr == s.addr || extraction.PublicAddress(addr)
}

// handle has address, « octet.example/feed », answered by handler.
func (s *newsSites) handle(address string, handler http.HandlerFunc) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.answers[address] = handler
}

func (s *newsSites) page(address, body string) {
	s.handle(address, func(rw http.ResponseWriter, _ *http.Request) {
		rw.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = rw.Write([]byte(body))
	})
}

// feed has address answer an RSS feed named name, its site being the host of address.
func (s *newsSites) feed(address, name string, items ...string) {
	s.handle(address, func(rw http.ResponseWriter, r *http.Request) {
		rw.Header().Set("Content-Type", "application/rss+xml")
		_, _ = rw.Write([]byte(feedOf("https://"+r.Host+"/", name, items...)))
	})
}

func (s *newsSites) status(address string, status int) {
	s.handle(address, func(rw http.ResponseWriter, _ *http.Request) { rw.WriteHeader(status) })
}

// refuseClaude has host refuse the AI that reads for its user.
func (s *newsSites) refuseClaude(host string) {
	s.page(host+"/robots.txt", "User-agent: Claude-User\nDisallow: /\n")
}

// requests are those received, « octet.example/feed », in order.
func (s *newsSites) requests() (asked []string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, r := range s.asked {
		asked = append(asked, hostPath(r))
	}
	return asked
}

// count is the number of requests to address.
func (s *newsSites) count(address string) (n int) {
	for _, r := range s.requests() {
		if r == address {
			n++
		}
	}
	return n
}

// last is the last request to address.
func (s *newsSites) last(t *testing.T, address string) *http.Request {
	t.Helper()
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, r := range slices.Backward(s.asked) {
		if hostPath(r) == address {
			return r
		}
	}
	t.Fatalf("%s was never asked", address)
	return nil
}

// feedOf is an RSS feed in French named name, of the site link.
func feedOf(link, name string, items ...string) string {
	return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>` + name + `</title><link>` + link + `</link><language>fr-FR</language>` +
		strings.Join(items, "") + `</channel></rss>`
}

// feedItem is an article named name, published at at, with a summary.
func feedItem(name string, at time.Time) string {
	return fmt.Sprintf(`<item><title>Titre %[1]s</title><link>https://articles.example/%[2]s</link><pubDate>%[3]s</pubDate><description>Résumé %[1]s.</description></item>`,
		name, url.PathEscape(name), at.Format(time.RFC1123Z))
}

// The sources of the fictional catalogue, each at https://<key>.example/feed.
func catalogueSource(key, section string, starting bool, topics ...string) news.CatalogueSource {
	return news.CatalogueSource{
		FeedSource: store.FeedSource{
			Key: key, Name: "Nom " + key, Media: "Média " + key, Section: section, URL: "https://" + key + ".example/feed", Site: key + ".example", Language: "fr",
		},
		Topics: topics, Starting: starting,
	}
}

// testCatalogue starts with two general sources, « le-marais » and « le-phare », link-only, and the
// topics java and ai: « octet » serves both, « turing », link-only, ai alone. It also proposes a garden
// of five sources, octet among them, and linux, with « manchot », link-only.
func testCatalogue() news.Catalogue {
	topic := func(key, name string, starting bool) news.CatalogueTopic {
		return news.CatalogueTopic{Key: key, Name: name, Text: "Les mots de Hippo pour " + name + ".", Starting: starting}
	}
	linkOnly := func(s news.CatalogueSource) news.CatalogueSource { s.LinkOnly = true; return s }
	tulipe := catalogueSource("tulipe", store.SectionTech, false, "garden")
	tulipe.Unticked, tulipe.Note, tulipe.PerWeek = true, "Vend aussi des bulbes", 12
	return news.Catalogue{
		Topics: []news.CatalogueTopic{
			topic("java", "Java et JVM", true), topic("ai", "IA pour le dev", true), topic("garden", "Plantes et jardin", false), topic("linux", "Linux et auto-hébergement", false),
		},
		Sources: []news.CatalogueSource{
			catalogueSource("le-marais", store.SectionGeneral, true), linkOnly(catalogueSource("le-phare", store.SectionGeneral, true)),
			catalogueSource("octet", store.SectionTech, true, "java", "ai", "garden"), linkOnly(catalogueSource("turing", store.SectionTech, true, "ai")),
			catalogueSource("rose", store.SectionTech, false, "garden"), tulipe, catalogueSource("lilas", store.SectionTech, false, "garden"),
			catalogueSource("iris", store.SectionTech, false, "garden"),
			linkOnly(catalogueSource("manchot", store.SectionTech, false, "linux")),
		},
	}
}

// newsFixture is a fixture whose watch knows testCatalogue and asks the fictional sites.
type newsFixture struct {
	fixture
	sites     *newsSites
	catalogue news.Catalogue
}

// newNewsFixture is a service never started yet, the choices of its user still empty, whose options
// change adapts.
func newNewsFixture(t *testing.T, change ...func(*news.ChoicesOptions, *extraction.FeedFinderOptions)) newsFixture {
	t.Helper()
	return newNewsFixtureWith(t, nil, change...)
}

// newNewsFixtureWith is newNewsFixture with the analysis pass when configure is not nil.
func newNewsFixtureWith(t *testing.T, configure func(*analysis.PassConfig), change ...func(*news.ChoicesOptions, *extraction.FeedFinderOptions)) newsFixture {
	t.Helper()
	f := newsFixture{sites: newNewsSites(t)}
	f.fixture = newFixtureSetup(t, "", configure, serverSetup{watch: func(opts *news.ChoicesOptions) {
		finder := extraction.FeedFinderOptions{Policy: f.sites.policy, Resolver: f.sites, RootCAs: f.sites.roots, Version: "test"}
		opts.Catalogue = testCatalogue()
		for _, c := range change {
			c(opts, &finder)
		}
		opts.Finder = extraction.NewFeedFinder(finder)
		f.catalogue = opts.Catalogue
	}})
	return f
}

// startedNews is newNewsFixture with the starting choices given to the owner.
func startedNews(t *testing.T) newsFixture {
	t.Helper()
	f := newNewsFixture(t)
	f.start(t, f.userID)
	return f
}

// start gives userID what the catalogue starts with, as the service does.
func (f newsFixture) start(t *testing.T, userID string) {
	t.Helper()
	if applied, err := f.store.ApplyCatalogue(t.Context(), userID, f.catalogue.Feeds()); err != nil || !applied.Started {
		t.Fatalf("ApplyCatalogue = %+v, %v; want the starting choices given", applied, err)
	}
}

// inParis is a date and time of Paris.
func inParis(t *testing.T, value string) time.Time {
	t.Helper()
	paris, err := capture.LoadParis()
	if err != nil {
		t.Fatal(err)
	}
	at, err := time.ParseInLocation("2006-01-02 15:04", value, paris)
	if err != nil {
		t.Fatal(err)
	}
	return at.UTC()
}

// roundClock is the clock of a collector whose rounds the test runs.
type roundClock struct{ *testClock }

func (roundClock) After(time.Duration) <-chan time.Time { panic("the test runs each round itself") }

// round moves the clock to at in Paris, and does the round of readings of that time.
func (f newsFixture) round(t *testing.T, at string) {
	t.Helper()
	f.clock.Set(inParis(t, at))
	paris, err := capture.LoadParis()
	if err != nil {
		t.Fatal(err)
	}
	collector := news.NewCollector(news.Options{
		Store: f.store, Catalogue: f.catalogue.Feeds(), Location: paris, Clock: roundClock{f.clock},
		Logger: slog.New(slog.NewJSONHandler(f.logs, nil)),
		Reader: extraction.NewFeedReader(extraction.FeedReaderOptions{Policy: f.sites.policy, Resolver: f.sites, RootCAs: f.sites.roots, Version: "test"}),
	})
	if err := collector.Collect(t.Context()); err != nil {
		t.Fatalf("Collect: %v", err)
	}
}

// makeEdition moves the clock to at in Paris and makes the edition of that day, without the AI, on st.
func (f newsFixture) makeEdition(t *testing.T, st edition.Store, at string) {
	t.Helper()
	f.clock.Set(inParis(t, at))
	paris, err := capture.LoadParis()
	if err != nil {
		t.Fatal(err)
	}
	edition.NewMaker(edition.Options{
		Store: st, Location: paris, Clock: roundClock{f.clock}, Logger: slog.New(slog.NewJSONHandler(f.logs, nil)),
	}).Make(t.Context())
}

// The answers of the routes of the watch as a client reads them.
type (
	topicBody struct {
		ID      int64   `json:"id"`
		Key     *string `json:"key"`
		Name    string  `json:"name"`
		Text    string  `json:"text"`
		Weight  string  `json:"weight"`
		FeedIDs []int64 `json:"feed_ids"`
	}
	feedBody struct {
		ID              int64      `json:"id"`
		Name            string     `json:"name"`
		Media           string     `json:"media"`
		Site            string     `json:"site"`
		URL             string     `json:"url"`
		Section         string     `json:"section"`
		Language        *string    `json:"language"`
		LinkOnly        bool       `json:"link_only"`
		Status          string     `json:"status"`
		ArticlesPerWeek int        `json:"articles_per_week"`
		Retained        int        `json:"retained"`
		LastArticleAt   *time.Time `json:"last_article_at"`
		LastSuccessAt   *time.Time `json:"last_success_at"`
		LastAttemptAt   *time.Time `json:"last_attempt_at"`
		FailingSince    *time.Time `json:"failing_since"`
		Failure         *string    `json:"failure"`
	}
	proposedFeed struct {
		Key             string  `json:"key"`
		Name            string  `json:"name"`
		ArticlesPerWeek *int    `json:"articles_per_week"`
		Note            *string `json:"note"`
		Ticked          bool    `json:"ticked"`
		FeedID          *int64  `json:"feed_id"`
	}
	proposedTopic struct {
		Key   string         `json:"key"`
		Name  string         `json:"name"`
		Text  string         `json:"text"`
		Feeds []proposedFeed `json:"feeds"`
	}
	choicesBody struct {
		Topics    []topicBody `json:"topics"`
		Feeds     []feedBody  `json:"feeds"`
		Catalogue struct {
			Topics  []proposedTopic `json:"topics"`
			General []proposedFeed  `json:"general"`
		} `json:"catalogue"`
		Cost float64 `json:"editions_cost_usd"`
		Cap  float64 `json:"editions_cap_usd"`
	}
	foundBody struct {
		URL             string   `json:"url"`
		Name            string   `json:"name"`
		Site            string   `json:"site"`
		Language        *string  `json:"language"`
		ArticlesPerWeek int      `json:"articles_per_week"`
		Titles          []string `json:"titles"`
		LinkOnly        bool     `json:"link_only"`
		FeedID          *int64   `json:"feed_id"`
	}
)

// choices reads the choices of the owner.
func (f newsFixture) choices(t *testing.T) choicesBody {
	t.Helper()
	return f.choicesOf(t, testToken)
}

func (f newsFixture) choicesOf(t *testing.T, token string) choicesBody {
	t.Helper()
	body, _ := wantBody[choicesBody](t, f.get(t, "/api/news", token), "NewsChoices")
	return body
}

// source is the source of the catalogue key, or the one named key.
func (b choicesBody) source(t *testing.T, key string) feedBody {
	t.Helper()
	for _, feed := range b.Feeds {
		if feed.Name == "Nom "+key || feed.Name == key {
			return feed
		}
	}
	t.Fatalf("no source %s among %+v", key, b.Feeds)
	return feedBody{}
}

// topic is the topic named name.
func (b choicesBody) topic(t *testing.T, name string) topicBody {
	t.Helper()
	for _, topic := range b.Topics {
		if topic.Name == name {
			return topic
		}
	}
	t.Fatalf("no topic %s among %+v", name, b.Topics)
	return topicBody{}
}

// proposed is the topic key of the catalogue.
func (b choicesBody) proposed(t *testing.T, key string) proposedTopic {
	t.Helper()
	i := slices.IndexFunc(b.Catalogue.Topics, func(topic proposedTopic) bool { return topic.Key == key })
	if i < 0 {
		t.Fatalf("the catalogue proposes no topic %s", key)
	}
	return b.Catalogue.Topics[i]
}

// serves lists the names of the topics that use the source id.
func (b choicesBody) serves(id int64) (names []string) {
	for _, topic := range b.Topics {
		if slices.Contains(topic.FeedIDs, id) {
			names = append(names, topic.Name)
		}
	}
	return names
}

// wantServes checks the state of a source and the topics that use it.
func (f newsFixture) wantServes(t *testing.T, key, status string, topics ...string) {
	t.Helper()
	b := f.choices(t)
	feed := b.source(t, key)
	if feed.Status != status || !slices.Equal(b.serves(feed.ID), topics) {
		t.Errorf("%s is %s and serves %q, want %s and %q", key, feed.Status, b.serves(feed.ID), status, topics)
	}
}

func numbered(path string, ids ...int64) string {
	for _, id := range ids {
		path = strings.Replace(path, "{}", strconv.FormatInt(id, 10), 1)
	}
	return path
}

// write sends a change of the owner; a nil body sends none.
func (f newsFixture) write(t *testing.T, method, path string, body members) *http.Response {
	t.Helper()
	if body == nil {
		return f.do(t, method, path, testToken, "", "")
	}
	return f.do(t, method, path, testToken, "application/json", body.json(t))
}

func (f newsFixture) follow(t *testing.T, body members) *http.Response {
	t.Helper()
	for _, list := range []string{"feed_ids", "catalogue_feeds"} {
		if _, given := body[list]; !given {
			body[list] = []any{}
		}
	}
	return f.write(t, http.MethodPost, "/api/news/topics", body)
}

// followed is follow for a topic accepted.
func (f newsFixture) followed(t *testing.T, body members) topicBody {
	t.Helper()
	topic, _ := wantAnswer[topicBody](t, f.follow(t, body), http.StatusCreated, "NewsTopic")
	return topic
}

func (f newsFixture) link(t *testing.T, method string, topicID, feedID int64) *http.Response {
	t.Helper()
	return f.write(t, method, numbered("/api/news/topics/{}/feeds/{}", topicID, feedID), nil)
}

func (f newsFixture) lookup(t *testing.T, address string) *http.Response {
	t.Helper()
	return f.write(t, http.MethodPost, "/api/news/feeds/lookup", members{"address": address})
}

// found is lookup for an address that gives a feed.
func (f newsFixture) found(t *testing.T, address string) foundBody {
	t.Helper()
	body, _ := wantBody[foundBody](t, f.lookup(t, address), "FoundFeed")
	return body
}

// add adds the feed at address to the topics, or to the general news without any.
func (f newsFixture) add(t *testing.T, address string, topicIDs ...int64) *http.Response {
	t.Helper()
	body := members{"url": address, "section": "general", "topic_ids": []int64{}}
	if len(topicIDs) > 0 {
		body["section"], body["topic_ids"] = "tech", topicIDs
	}
	return f.write(t, http.MethodPost, "/api/news/feeds", body)
}

// added is add for a source accepted.
func (f newsFixture) added(t *testing.T, address string, topicIDs ...int64) feedBody {
	t.Helper()
	feed, _ := wantAnswer[feedBody](t, f.add(t, address, topicIDs...), http.StatusCreated, "NewsFeed")
	return feed
}

func (f newsFixture) patchFeed(t *testing.T, id int64, body members) *http.Response {
	t.Helper()
	return f.write(t, http.MethodPatch, numbered("/api/news/feeds/{}", id), body)
}

// patched is patchFeed for a change accepted.
func (f newsFixture) patched(t *testing.T, id int64, body members) feedBody {
	t.Helper()
	feed, _ := wantBody[feedBody](t, f.patchFeed(t, id, body), "NewsFeed")
	return feed
}

func (f newsFixture) retryFeed(t *testing.T, id int64) *http.Response {
	t.Helper()
	return f.write(t, http.MethodPost, numbered("/api/news/feeds/{}/retry", id), nil)
}

// wantStatus checks the status of an answer without body.
func wantStatus(t *testing.T, resp *http.Response, want int) {
	t.Helper()
	if resp.StatusCode != want {
		t.Errorf("status %d, want %d", resp.StatusCode, want)
	}
}

// unchanged checks that do changes nothing of the choices of the owner.
func (f newsFixture) unchangedBy(t *testing.T, do func()) {
	t.Helper()
	read := func() string {
		_, raw := wantBody[choicesBody](t, f.get(t, "/api/news", testToken), "NewsChoices")
		return string(raw)
	}
	before := read()
	do()
	if after := read(); after != before {
		t.Errorf("the choices changed:\n%s\n%s", before, after)
	}
}

// The types of the problems of the watch.
const (
	problemInvalidURL      = "urn:hippo:problem:invalid-url"
	problemNotPublic       = "urn:hippo:problem:address-not-public"
	problemUnknownFeed     = "urn:hippo:problem:unknown-feed"
	problemUnknownTopic    = "urn:hippo:problem:unknown-topic"
	problemAlreadyFollowed = "urn:hippo:problem:already-followed"
	problemNoFeed          = "urn:hippo:problem:no-feed"
	problemSiteUnreachable = "urn:hippo:problem:site-unreachable"
	problemAIRefused       = "urn:hippo:problem:ai-refused"
	problemNewsLimit       = "urn:hippo:problem:news-limit"
)

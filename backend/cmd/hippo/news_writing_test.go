package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"math"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis/anthropic"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/schedule/scheduletest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/specs/news-writing/spec.md that the wiring of the
// service answers. Two sites announce one event, and the AI sorts it and tells it: all are local
// servers.

// press is the sites of two media that announce the same event, and the AI service.
type press struct {
	t         *testing.T
	sites, ai *httptest.Server
	day       time.Time // midnight in Paris
	clock     *scheduletest.Clock
	next      time.Time // when the collector wakes next

	mu     sync.Mutex
	asked  []string // the paths asked of the sites
	models []string // of the requests of the editions
	silent int      // how many of them are still answered 529
	// analysed receives each immediate analysis, held until release is closed.
	analysed, release chan struct{}
}

func newPress(t *testing.T, day time.Time) *press {
	t.Helper()
	p := &press{t: t, day: day, analysed: make(chan struct{}, 1), release: make(chan struct{})}
	p.clock = scheduletest.NewClock(p.at(4, 50))
	p.sites, p.ai = httptest.NewServer(http.HandlerFunc(p.serveSite)), httptest.NewServer(http.HandlerFunc(p.serveAI))
	t.Cleanup(p.sites.Close)
	t.Cleanup(p.ai.Close)
	return p
}

func (p *press) at(hour, minute int) time.Time {
	year, month, day := p.day.Date()
	return time.Date(year, month, day, hour, minute, 0, 0, p.day.Location())
}

func (p *press) serveSite(rw http.ResponseWriter, r *http.Request) {
	p.mu.Lock()
	p.asked = append(p.asked, r.URL.Path)
	p.mu.Unlock()
	if r.URL.Path != "/feed" {
		http.NotFound(rw, r)
		return
	}
	rw.Header().Set("Content-Type", "application/rss+xml")
	_, _ = fmt.Fprintf(rw, `<?xml version="1.0"?><rss version="2.0"><channel><title>Un flux</title><item>`+
		`<title>Le barrage de Valdorme inquiète un ingénieur</title><link>http://%s/barrage</link><pubDate>%s</pubDate></item></channel></rss>`,
		r.Host, p.at(4, 0).Format(time.RFC1123Z))
}

func (p *press) serveAI(rw http.ResponseWriter, r *http.Request) {
	var req struct {
		Model string
		Tools []struct{ Name string }
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || len(req.Tools) != 1 {
		p.t.Errorf("request to %s: %v, want one tool", r.URL.Path, err)
		return
	}
	input := map[string]string{
		"sort_general": `{"events":[{"articles":[1,2],"importance":"notable"}],"set_aside":[]}`,
		"write_events": `{"events":[{"event":1,"title":"Un barrage inquiète","sentences":[{"text":"Un ingénieur est inquiet.","sources":[1]}]}]}`,
	}[req.Tools[0].Name]
	if input == "" { // an immediate analysis
		p.analysed <- struct{}{}
		<-p.release
		rw.WriteHeader(http.StatusServiceUnavailable)
		return
	}
	p.mu.Lock()
	p.models = append(p.models, req.Model)
	silent := p.silent > 0
	p.silent--
	p.mu.Unlock()
	if silent {
		rw.WriteHeader(529)
		return
	}
	_, _ = fmt.Fprintf(rw, `{"type":"message","stop_reason":"tool_use","content":[{"type":"tool_use","name":%q,"input":%s}],`+
		`"usage":{"input_tokens":20000,"output_tokens":1000}}`, req.Tools[0].Name, input)
}

// Resolve is the extraction.Resolver of the sites: every host is the local server.
func (p *press) Resolve(context.Context, string, uint16) ([]netip.AddrPort, error) {
	return []netip.AddrPort{netip.MustParseAddrPort(p.sites.Listener.Addr().String())}, nil
}

func (p *press) client() *anthropic.Client {
	p.t.Helper()
	client, err := anthropic.New("test-key", anthropic.WithBaseURL(p.ai.URL))
	if err != nil {
		p.t.Fatal(err)
	}
	return client
}

// wire has opts read the sites of the press, at its time, instead of the real ones. The facts of a
// text are all taken as held.
func (p *press) wire(opts newsOptions) newsOptions {
	local := func(addr netip.AddrPort) bool { return addr.String() == p.sites.Listener.Addr().String() }
	var sources []store.FeedSource
	for _, key := range []string{"le-marais", "la-dune"} {
		sources = append(sources, store.FeedSource{Key: key, Name: key, Media: key, Section: store.SectionGeneral, URL: "http://" + key + ".example.com/feed"})
	}
	opts.Catalogue = storetest.CatalogueOf(nil, sources...)
	opts.Feeds = extraction.FeedReaderOptions{Policy: local, Resolver: p, Version: "test"}
	opts.Sites.Policy, opts.Sites.Resolver = local, p
	opts.Clock = p.clock
	opts.Invented = func(string, ...string) int { return 0 }
	return opts
}

// advance moves the clock to to, the collector doing every round until then.
func (p *press) advance(to time.Time) {
	p.t.Helper()
	if p.next.IsZero() {
		p.next = p.clock.Wait(p.t)
	}
	for !p.next.After(to) {
		p.clock.Set(p.next)
		p.next = p.clock.Wait(p.t)
	}
	p.clock.Set(to)
}

// robots is how many times a robots.txt was asked.
func (p *press) robots() (n int) {
	p.mu.Lock()
	defer p.mu.Unlock()
	for _, path := range p.asked {
		if path == "/robots.txt" {
			n++
		}
	}
	return n
}

// requests are the models named by the requests of the editions.
func (p *press) requests() []string {
	p.mu.Lock()
	defer p.mu.Unlock()
	return slices.Clone(p.models)
}

// wantEdition checks the only edition of userID: when it was made, its event and whether it is told.
func (p *press) wantEdition(path, userID string, at time.Time, told bool) {
	p.t.Helper()
	editions := storetest.Editions(p.t, path, userID)
	if len(editions) != 1 || !editions[0].MadeAt.Equal(at) || len(editions[0].Stories) != 1 || len(editions[0].Stories[0].Articles) != 2 {
		p.t.Fatalf("editions %+v, want one made at %v with the event of two media", editions, at)
	}
	if s := editions[0].Stories[0]; (len(s.Sentences) == 1 && s.Title != "" && s.Importance == "notable") != told || !told && (len(s.Sentences) != 0 || s.Importance != "") {
		p.t.Errorf("event %+v, want it told by the AI: %t", s, told)
	}
}

// aDayInParis is midnight in Paris of the day of now.
func aDayInParis(t *testing.T, now time.Time) time.Time {
	t.Helper()
	paris, err := capture.LoadParis()
	if err != nil {
		t.Fatal(err)
	}
	year, month, day := now.In(paris).Date()
	return time.Date(year, month, day, 0, 0, 0, 0, paris)
}

func TestNewsWriting(t *testing.T) {
	// service starts the whole service with env on the press of today, since the start-up deletes the
	// old articles by the real clock. change has the last word on the options.
	service := func(t *testing.T, env map[string]string, change func(p *press, opts *newsOptions)) (p *press, path, userID string) {
		t.Helper()
		p = newPress(t, aDayInParis(t, time.Now()))
		env["NEWS_ENABLED"] = "true"
		startServiceWith(t, env, func(ctx context.Context, opts newsOptions) (func(), error) {
			wired := p.wire(opts)
			change(p, &wired)
			return startNews(ctx, wired)
		})
		path = filepath.Join(env["DATA_DIR"], "hippo.db")
		return p, path, onlyUser(t, path)
	}

	t.Run("Without an API key, the edition is made without the AI", func(t *testing.T) {
		p, path, userID := service(t, serviceEnv(t), func(_ *press, opts *newsOptions) {
			if opts.Analyzer != nil {
				t.Errorf("client of the AI %T, want none", opts.Analyzer)
			}
		})
		p.advance(p.at(5, 0))
		p.wantEdition(path, userID, p.at(5, 0), false)
		if n := p.robots(); n != 0 {
			t.Errorf("%d robots.txt asked, want none", n)
		}
	})

	t.Run("The editions ignore the model of the captures", func(t *testing.T) {
		env := serviceEnv(t)
		env["ANTHROPIC_API_KEY"], env["MONTHLY_BUDGET_USD"] = "sk-ant-test-never-used", "7"
		env["ANALYSIS_MODEL"] = "claude-sonnet-fictif"
		env["ANALYSIS_INPUT_PRICE_USD_PER_MTOK"], env["ANALYSIS_OUTPUT_PRICE_USD_PER_MTOK"] = "30", "150"
		p, path, userID := service(t, env, func(p *press, opts *newsOptions) {
			if _, real := opts.Analyzer.(*anthropic.Client); !real || opts.BudgetUSD != 7 {
				t.Errorf("client of the AI %T and budget %v, want the one of the key and 7", opts.Analyzer, opts.BudgetUSD)
			}
			opts.Analyzer = p.client()
		})
		p.advance(p.at(5, 0))
		p.wantEdition(path, userID, p.at(5, 0), true)
		if got := p.requests(); !slices.Equal(got, []string{"claude-haiku-5-5", "claude-haiku-5-5"}) {
			t.Errorf("models asked %v, want Claude Haiku 5.5 for both requests", got)
		}
		for _, c := range storetest.EditionCalls(t, path, userID) {
			if math.Abs(c.CostUSD-(20_000*0.10+1000*0.50)/1e6) > 1e-9 {
				t.Errorf("call %+v, want the prices of Claude Haiku 5.5", c)
			}
		}
	})

	t.Run("a silent AI is asked again with the sites, 15 minutes later", func(t *testing.T) {
		env := serviceEnv(t)
		env["ANTHROPIC_API_KEY"] = "sk-ant-test-never-used"
		p, path, userID := service(t, env, func(p *press, opts *newsOptions) {
			opts.Analyzer = p.client()
			p.silent = 1
		})
		p.advance(p.at(5, 0))
		if editions := storetest.Editions(t, path, userID); len(editions) != 0 || p.robots() != 2 {
			t.Errorf("editions %+v and %d robots.txt asked, want none and 2", editions, p.robots())
		}
		p.advance(p.at(5, 15))
		p.wantEdition(path, userID, p.at(5, 15), true)
		if n := p.robots(); n != 4 {
			t.Errorf("%d robots.txt asked, want both sites asked again", n)
		}
	})

	t.Run("without the checks of the facts, nothing is written", func(t *testing.T) {
		env := serviceEnv(t)
		env["ANTHROPIC_API_KEY"] = "sk-ant-test-never-used"
		p, path, userID := service(t, env, func(p *press, opts *newsOptions) {
			opts.Analyzer, opts.Invented = p.client(), nil
		})
		p.advance(p.at(5, 0))
		p.wantEdition(path, userID, p.at(5, 0), false)
		if got := p.requests(); len(got) != 0 || p.robots() != 0 {
			t.Errorf("%d requests and %d robots.txt asked, want none", len(got), p.robots())
		}
	})

	t.Run("An analysis under way does not hold the edition back", func(t *testing.T) {
		e := newAnalysisEnv(t)
		p := newPress(t, aDayInParis(t, e.clock.Now()))
		release := sync.OnceFunc(func() { close(p.release) })
		t.Cleanup(release)
		e.opts.Analyzer = p.client()
		id := e.waiting(t)
		pass, _ := e.startPass(t)
		e.follow.Wait(t) // the start-up follow-up has run: it would answer « analysis busy »
		ended := make(chan error, 1)
		go func() {
			_, err := pass.Analyze(context.Background(), e.userID, id)
			ended <- err
		}()
		select {
		case <-p.analysed:
		case err := <-ended:
			t.Fatalf("the analysis ended before its request: %v", err)
		case <-time.After(10 * time.Second):
			t.Fatal("the immediate analysis never happened")
		}

		stop, err := startNews(context.Background(), p.wire(newsOptions{
			Store: e.st, Analyzer: p.client(), BudgetUSD: 5, Location: p.day.Location(), Logger: slog.New(slog.NewJSONHandler(io.Discard, nil)),
		}))
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(stop)
		p.advance(p.at(5, 0))
		p.wantEdition(e.path, e.userID, p.at(5, 0), true)
		select {
		case err := <-ended:
			t.Errorf("the analysis ended before the edition: %v", err)
		default:
		}
		release()
		select {
		case err := <-ended:
			if err == nil || strings.Contains(err.Error(), "busy") {
				t.Errorf("the analysis ended with %v, want the error of the service", err)
			}
		case <-time.After(10 * time.Second):
			t.Error("the analysis never ended")
		}
	})
}

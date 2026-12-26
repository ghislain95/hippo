package extraction_test

import (
	"context"
	"net/http"
	"net/netip"
	"strconv"
	"strings"
	"testing"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
	"github.com/ghislain95/hippo/backend/internal/schedule/scheduletest"
)

const (
	siteRobots = "https://le-marais.example.com/robots.txt"
	sitePage   = "https://le-marais.example.com/actus/a"
	// refusesClaude refuses the AI that reads for its user, and nobody else.
	refusesClaude = "User-agent: *\nAllow: /\n\nUser-agent: Claude-User\nDisallow: /\n"
)

// siteReader is a reader of the sites of w, whose options change adapts.
func siteReader(w *web, change ...func(*extraction.SiteReaderOptions)) *extraction.SiteReader {
	opts := extraction.SiteReaderOptions{
		Policy: testPolicy, Resolver: w, RootCAs: w.roots, Version: "test", ReaderCommand: childArgv(extraction.ChildCommand),
	}
	for _, c := range change {
		c(&opts)
	}
	return extraction.NewSiteReader(opts)
}

// robots serves body as the robots.txt of a site.
func (w *web) robots(site, body string) {
	w.page(site+"/robots.txt", "text/plain; charset=utf-8", []byte(body))
}

// TestSiteReaderAllowed covers whose rules a page follows (news-writing design D3).
func TestSiteReaderAllowed(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	answer := func(status int, contentType, body string) http.HandlerFunc {
		return func(rw http.ResponseWriter, _ *http.Request) {
			rw.Header().Set("Content-Type", contentType)
			rw.WriteHeader(status)
			_, _ = rw.Write([]byte(body))
		}
	}

	for _, c := range []struct {
		name    string
		handler http.HandlerFunc
		want    bool
	}{
		{"a file that refuses the page", answer(200, "text/plain", "User-agent: *\nDisallow: /actus/\n"), false},
		{"a file that refuses another folder", answer(200, "text/plain", "User-agent: *\nDisallow: /prive/\n"), true},
		{"a file that refuses Claude-User alone", answer(200, "text/plain", refusesClaude), false},
		{"a file that allows Claude-User alone", answer(200, "text/plain", "User-agent: *\nDisallow: /\nUser-agent: Claude-User\nAllow: /\n"), true},
		{"an empty file", answer(200, "text/plain", ""), true},
		{"a file said to be a page", answer(200, "text/html; charset=utf-8", "User-agent: *\nDisallow: /actus/\n"), false},
		{"404", answer(404, "text/html", "<html></html>"), true},
		{"410", answer(410, "text/plain", ""), true},
		// Any other 4xx is a refusal, against RFC 9309 (2.3.1.3).
		{"400", answer(400, "text/plain", ""), false},
		{"401", answer(401, "text/plain", ""), false},
		{"403", answer(403, "text/html", "<html></html>"), false},
		{"429", answer(429, "text/plain", "User-agent: *\nAllow: /\n"), false},
		{"451", answer(451, "text/plain", ""), false},
		{"500", answer(500, "text/plain", "User-agent: *\nAllow: /\n"), false},
		{"503", answer(503, "text/plain", ""), false},
		{"304, which was not asked for", answer(304, "text/plain", ""), false},
		{"a page instead of the file", answer(200, "text/html", "\n <!DOCTYPE html><html><body>Accueil</body></html>"), false},
		{"a page said to be a text", answer(200, "text/plain", "\xef\xbb\xbf<html></html>"), false},
		{"a file in another encoding", answer(200, "text/plain", "U\x00s\x00e\x00r\x00"), false},
		{"redirects without end", func(rw http.ResponseWriter, r *http.Request) { http.Redirect(rw, r, siteRobots, http.StatusFound) }, false},
		{"a file cut in the middle", func(rw http.ResponseWriter, _ *http.Request) {
			rw.Header().Set("Content-Length", "5000")
			_, _ = rw.Write([]byte("User-agent: *\nAllow: /\n"))
		}, false},
		{"a file longer than what is read", answer(200, "text/plain", "User-agent: *\nDisallow: /actus/\n"+strings.Repeat("#\n", extraction.MaxFeedSize/2)), false},
	} {
		t.Run(c.name, func(t *testing.T) {
			w := newWeb(t)
			w.handle(siteRobots, c.handler)
			if got := siteReader(w).Allowed(ctx, sitePage); got != c.want {
				t.Errorf("Allowed = %t, want %t", got, c.want)
			}
		})
	}

	t.Run("a site out of reach refuses", func(t *testing.T) {
		w := newWeb(t)
		w.failHost("sans-dns.example.com")
		for _, page := range []string{"https://sans-dns.example.com/a", "https://le-marais.example.org/a"} {
			if siteReader(w).Allowed(ctx, page) {
				t.Errorf("%s is allowed without an answer of its site", page)
			}
		}
	})

	t.Run("each site is asked once, whatever it answers, and its pages follow its own rules", func(t *testing.T) {
		w := newWeb(t)
		w.robots("https://le-marais.example.com", "User-agent: *\nDisallow: /prive/\nDisallow: /*?imprimer=\n")
		w.handle("https://le-phare.example.com/robots.txt", answer(503, "text/plain", ""))
		w.robots("https://octet.example.com", refusesClaude)
		r := siteReader(w)
		for range 2 {
			for page, want := range map[string]bool{
				"https://le-marais.example.com/actus/a":            true,
				"https://LE-MARAIS.example.com/actus/b#haut":       true,
				"https://le-marais.example.com":                    true,
				"https://le-marais.example.com/prive/a":            false,
				"https://le-marais.example.com/actus/a?imprimer=1": false,
				"https://le-phare.example.com/a":                   false,
				"https://octet.example.com/a":                      false,
				"https://autre.example.com/a":                      true, // 404
			} {
				if got := r.Allowed(ctx, page); got != want {
					t.Errorf("%s allowed = %t, want %t", page, got, want)
				}
			}
		}
		for _, site := range []string{"le-marais", "le-phare", "octet", "autre"} {
			if n := w.requestsTo("https://" + site + ".example.com/robots.txt"); n != 1 {
				t.Errorf("%s was asked %d times, want once", site, n)
			}
		}
		if n := len(w.requested()); n != 4 {
			t.Errorf("%d requests, want the 4 files alone: %v", n, w.requested())
		}
		if hosts, unreadable := r.Counts(); hosts != 4 || unreadable != 1 {
			t.Errorf("Counts = %d, %d; want 4 sites, le-phare alone unreadable", hosts, unreadable)
		}
	})

	t.Run("a file reached by a redirect holds for the site that was asked", func(t *testing.T) {
		w := newWeb(t)
		w.handle(siteRobots, func(rw http.ResponseWriter, r *http.Request) {
			http.Redirect(rw, r, "https://www.example.com/robots.txt", http.StatusMovedPermanently)
		})
		w.robots("https://www.example.com", "User-agent: *\nDisallow: /actus/\n")
		r := siteReader(w)
		if r.Allowed(ctx, sitePage) || !r.Allowed(ctx, "https://le-marais.example.com/b") {
			t.Error("want the rules of the file it redirects to")
		}
	})

	t.Run("a local address is never contacted", func(t *testing.T) {
		w, home := newWeb(t), newWeb(t)
		w.handle(siteRobots, func(rw http.ResponseWriter, r *http.Request) {
			http.Redirect(rw, r, "https://"+home.addr.String()+"/robots.txt", http.StatusFound)
		})
		recorder := &policyRecorder{policy: func(addr netip.AddrPort) bool { return addr != home.addr && testPolicy(addr) }}
		r := siteReader(w, func(o *extraction.SiteReaderOptions) { o.Policy = recorder.allow })
		for _, page := range []string{"https://" + home.addr.String() + "/a", sitePage} {
			if r.Allowed(ctx, page) {
				t.Errorf("%s is allowed", page)
			}
			if text, ok := r.Text(ctx, page); ok || text != "" {
				t.Errorf("%s was read", page)
			}
		}
		if n := home.conns.Load(); n != 0 {
			t.Errorf("the local address received %d connections, want none", n)
		}
		if len(recorder.addresses()) == 0 {
			t.Error("the address policy was never asked")
		}
	})

	t.Run("what is no address of a page is refused without any request", func(t *testing.T) {
		w := newWeb(t)
		r := siteReader(w)
		for _, page := range []string{
			"", "/actus/a", "le-marais.example.com/a", "https:///a", "https:le-marais.example.com", "ftp://le-marais.example.com/a",
			"file:///etc/hosts", "mailto:nom@example.com", "https://le-marais.example.com/%zz", "https://le-marais.example.com:port/a",
			"https://le-marais.example.com/" + strings.Repeat("a", extraction.MaxPageAddress),
		} {
			if r.Allowed(ctx, page) {
				t.Errorf("%.60q is allowed", page)
			}
		}
		if n := len(w.requested()); n != 0 {
			t.Errorf("%d requests, want none", n)
		}
	})

	t.Run("a path that climbs or stays is refused without any request, encoded or not", func(t *testing.T) {
		w := newWeb(t)
		w.robots("https://le-marais.example.com", "User-agent: *\nDisallow: /prive/\n")
		r := siteReader(w)
		const site = "https://le-marais.example.com"
		for _, path := range []string{
			"/actus/../prive/a", "/./prive/a", "/actus/%2e%2e/prive/a", "/actus/.%2E/prive/a", "/%2e/prive/a", "/actus/..%2Fprive/a", "/actus/..", "/actus/.",
		} {
			if r.Allowed(ctx, site+path) {
				t.Errorf("%s is allowed", path)
			}
		}
		if n := len(w.requested()); n != 0 {
			t.Errorf("%d requests, want none", n)
		}
		for _, path := range []string{"/actus/...", "/actus/a..b", "/.well-known/a", "/actus/a?suite=/../prive/"} {
			if !r.Allowed(ctx, site+path) {
				t.Errorf("%s is refused: it holds no such segment", path)
			}
		}
	})

	t.Run("a request carries nothing about the user", func(t *testing.T) {
		w := newWeb(t)
		w.handle(siteRobots, func(rw http.ResponseWriter, _ *http.Request) {
			http.SetCookie(rw, &http.Cookie{Name: "lecteur", Value: "42", Path: "/"})
			_, _ = rw.Write([]byte("User-agent: *\n"))
		})
		w.page(sitePage, "text/html", pagestest.Article("Un titre", strings.Repeat("Un texte fictif. ", 50)))
		if _, ok := siteReader(w).Text(ctx, "https://nom:secret@le-marais.example.com/actus/a"); !ok {
			t.Fatal("the page was not read")
		}
		for _, address := range []string{siteRobots, sitePage} {
			headers := w.headersOf(address)
			for _, name := range []string{"Cookie", "Authorization", "Referer", "From"} {
				if got := headers.Get(name); got != "" {
					t.Errorf("%s: %s = %q, want none", address, name, got)
				}
			}
			if got := headers.Get("User-Agent"); got != "Hippo/test (personal read-later)" {
				t.Errorf("%s: User-Agent = %q", address, got)
			}
		}
	})

	t.Run("a stop says nothing of the site", func(t *testing.T) {
		w := newWeb(t)
		stopped, stop := context.WithCancel(ctx)
		w.handle(siteRobots, func(_ http.ResponseWriter, r *http.Request) {
			stop()
			<-r.Context().Done()
		})
		r := siteReader(w)
		if r.Allowed(stopped, sitePage) {
			t.Error("a page is allowed by a file that was not read")
		}
		w.robots("https://le-marais.example.com", "User-agent: *\n")
		if r.Allowed(stopped, sitePage) {
			t.Error("a page is allowed after the stop")
		}
		if !r.Allowed(ctx, sitePage) {
			t.Error("the stop was kept as an answer of the site")
		}
	})

	t.Run("the files take two minutes in all, then every other site is refused", func(t *testing.T) {
		w := newWeb(t)
		clock := scheduletest.NewClock(time.Date(2026, 12, 16, 4, 5, 0, 0, time.UTC))
		slow := func(name string, d time.Duration) string {
			w.handle("https://"+name+".example.com/robots.txt", func(rw http.ResponseWriter, _ *http.Request) {
				clock.Set(clock.Now().Add(d))
				_, _ = rw.Write([]byte("User-agent: *\nDisallow: /prive/\n"))
			})
			return "https://" + name + ".example.com/a"
		}
		r := siteReader(w, func(o *extraction.SiteReaderOptions) { o.Now = clock.Now })
		first, second, third, fourth := slow("un", time.Minute), slow("deux", 55*time.Second), slow("trois", 5*time.Second), slow("quatre", 0)
		clock.Set(clock.Now().Add(time.Hour)) // the time between two files does not count
		for _, page := range []string{first, second, third} {
			if !r.Allowed(ctx, page) {
				t.Errorf("%s is refused before the two minutes", page)
			}
			clock.Set(clock.Now().Add(time.Hour))
		}
		if r.Allowed(ctx, fourth) || w.requestsTo("https://quatre.example.com/robots.txt") != 0 {
			t.Error("a site was asked after the two minutes")
		}
		if !r.Allowed(ctx, first) || r.Allowed(ctx, "https://un.example.com/prive/a") {
			t.Error("want the rules already read to hold after the two minutes")
		}
	})
}

// TestSiteReaderTimeouts depends on short time limits: it is not parallel (docs/dev/testing.md).
func TestSiteReaderTimeouts(t *testing.T) {
	ctx := context.Background()
	never := func(_ http.ResponseWriter, r *http.Request) { <-r.Context().Done() }

	t.Run("a file that does not come in time refuses", func(t *testing.T) {
		for _, c := range []struct {
			name   string
			change func(*extraction.SiteReaderOptions)
		}{
			{"its own limit", func(o *extraction.SiteReaderOptions) { o.RobotsTimeout = 300 * time.Millisecond }},
			{"what is left of the whole time", func(o *extraction.SiteReaderOptions) {
				o.RobotsTimeout, o.RobotsTotalTimeout = time.Minute, 300*time.Millisecond
			}},
		} {
			w := newWeb(t)
			w.handle(siteRobots, func(rw http.ResponseWriter, r *http.Request) {
				_, _ = rw.Write([]byte("User-agent: *\nAllow: /\n"))
				rw.(http.Flusher).Flush()
				never(rw, r)
			})
			begin := time.Now()
			if siteReader(w, c.change).Allowed(ctx, sitePage) {
				t.Errorf("%s: a page is allowed by a file cut by the time", c.name)
			}
			if elapsed := time.Since(begin); elapsed > 5*time.Second {
				t.Errorf("%s: answer after %v", c.name, elapsed)
			}
		}
	})

	t.Run("a page that does not come in time is not read", func(t *testing.T) {
		w := newWeb(t)
		w.handle(sitePage, never)
		if _, ok := siteReader(w, func(o *extraction.SiteReaderOptions) { o.PageTimeout = 500 * time.Millisecond }).Text(ctx, sitePage); ok {
			t.Error("a page without answer was read")
		}
	})

	t.Run("a reading that does not end is killed", func(t *testing.T) {
		w := newWeb(t)
		w.page(sitePage, "text/html", pagestest.Article("Un titre", strings.Repeat("Un texte fictif. ", 50)))
		fifo, _ := startedFIFO(t)
		if _, ok := siteReader(w, func(o *extraction.SiteReaderOptions) {
			o.ReaderCommand, o.ReadTimeout = childArgv(hangChild, fifo), 300*time.Millisecond
		}).Text(ctx, sitePage); ok {
			t.Error("a page was read by a child that never answers")
		}
	})
}

// TestSiteReaderText covers the text of a page (news-writing design D3).
func TestSiteReaderText(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	article := pagestest.Article("Un titre", strings.Repeat("Un texte fictif. ", 50))

	t.Run("the main text of a page is read, without its menus", func(t *testing.T) {
		w := newWeb(t)
		w.page(sitePage, "text/html; charset=utf-8", pagestest.FormattedArticle(20))
		text, ok := siteReader(w).Text(ctx, sitePage)
		if !ok || !strings.Contains(text, "settings and italic text of paragraph 3") || strings.Contains(text, "<") || strings.Contains(text, "Archives") {
			t.Errorf("Text = %.200q, %t; want the paragraphs alone", text, ok)
		}
		if got := w.headersOf(sitePage).Get("Accept"); strings.Contains(got, "pdf") {
			t.Errorf("Accept = %q, want no PDF", got)
		}
	})

	t.Run("a long text is cut at 10,000 characters, after a word", func(t *testing.T) {
		w := newWeb(t)
		body, _ := pagestest.LongArticle(30_000)
		w.page(sitePage, "text/html; charset=utf-8", body)
		text, ok := siteReader(w).Text(ctx, sitePage)
		length := utf8.RuneCountInString(text)
		if !ok || length > 10_000 || length < 9_900 {
			t.Fatalf("Text holds %d characters, %t; want a little under 10,000", length, ok)
		}
		whole := *extraction.ReadResponse(extraction.Response{Status: 200, ContentType: "text/html; charset=utf-8", Body: body, URL: mustURL(t, sitePage)}, "t").Extraction.ContentText
		rest, found := strings.CutPrefix(whole, text)
		if next, _ := utf8.DecodeRuneInString(rest); !found || !unicode.IsSpace(next) {
			t.Errorf("the text ends by %q, followed by %.20q; want the start of the page, cut after a word", text[len(text)-20:], rest)
		}
	})

	t.Run("a page that its site refuses is not asked", func(t *testing.T) {
		w := newWeb(t)
		w.robots("https://le-marais.example.com", refusesClaude)
		w.page(sitePage, "text/html", article)
		if text, ok := siteReader(w).Text(ctx, sitePage); ok || text != "" {
			t.Errorf("Text = %q, %t; want nothing", text, ok)
		}
		if w.requestsTo(sitePage) != 0 {
			t.Error("the page was asked")
		}
	})

	t.Run("the site that a page redirects to is checked as well", func(t *testing.T) {
		for _, c := range []struct {
			name, robots, final string
			want                bool
		}{
			{"another site that refuses", refusesClaude, "https://le-phare.example.com/a", false},
			{"another site that allows", "User-agent: *\nDisallow: /prive/\n", "https://le-phare.example.com/a", true},
			{"a refused folder of the same site", "", "https://le-marais.example.com/prive/a", false},
		} {
			t.Run(c.name, func(t *testing.T) {
				w := newWeb(t)
				w.robots("https://le-marais.example.com", "User-agent: *\nDisallow: /prive/\n")
				w.robots("https://le-phare.example.com", c.robots)
				w.handle(sitePage, func(rw http.ResponseWriter, r *http.Request) { http.Redirect(rw, r, c.final, http.StatusFound) })
				w.page(c.final, "text/html", article)
				text, ok := siteReader(w).Text(ctx, sitePage)
				if ok != c.want || (text != "") != c.want {
					t.Errorf("Text = %.40q, %t; want %t", text, ok, c.want)
				}
			})
		}
	})

	t.Run("a page whose whole text cannot be read gives nothing", func(t *testing.T) {
		verification := fixture(t, "verification-anubis.html")
		for name, handler := range map[string]http.HandlerFunc{
			"403": func(rw http.ResponseWriter, _ *http.Request) {
				rw.Header().Set("Content-Type", "text/html")
				rw.WriteHeader(http.StatusForbidden)
				_, _ = rw.Write(article)
			},
			"a shell without article": func(rw http.ResponseWriter, _ *http.Request) {
				_, _ = rw.Write(pagestest.MetaOnly("Un titre", strings.Repeat("Une description. ", 50)))
			},
			"a verification page": func(rw http.ResponseWriter, _ *http.Request) {
				rw.Header().Set("Content-Type", "text/html; charset=utf-8")
				_, _ = rw.Write(verification)
			},
			"a PDF": func(rw http.ResponseWriter, _ *http.Request) {
				rw.Header().Set("Content-Type", "application/pdf")
				_, _ = rw.Write(articlePDF())
			},
			"JSON": func(rw http.ResponseWriter, _ *http.Request) {
				rw.Header().Set("Content-Type", "application/json")
				_, _ = rw.Write([]byte(`{"texte":"un texte"}`))
			},
			"a page over 2 MB": func(rw http.ResponseWriter, _ *http.Request) {
				rw.Header().Set("Content-Type", "text/html")
				_, _ = rw.Write(append(article, strings.Repeat(" ", extraction.MaxBodySize)...))
			},
			"a page cut in the middle": func(rw http.ResponseWriter, _ *http.Request) {
				rw.Header().Set("Content-Type", "text/html")
				rw.Header().Set("Content-Length", strconv.Itoa(len(article)+1))
				_, _ = rw.Write(article)
			},
		} {
			w := newWeb(t)
			w.handle(sitePage, handler)
			if text, ok := siteReader(w).Text(ctx, sitePage); ok || text != "" {
				t.Errorf("%s: Text = %.60q, %t; want nothing", name, text, ok)
			}
			if w.requestsTo(sitePage) != 1 {
				t.Errorf("%s: the page was asked %d times, want once", name, w.requestsTo(sitePage))
			}
		}
	})

	t.Run("a child that fails gives nothing", func(t *testing.T) {
		w := newWeb(t)
		w.page(sitePage, "text/html", article)
		for _, argv := range [][]string{
			childArgv(crashChild), childArgv(garbageChild), childArgv(unknownChild), childArgv(memoryChild), childArgv(floodChild),
			childArgv(fullChild), // a whole page without text
			{"/nonexistent/hippo"},
		} {
			if text, ok := siteReader(w, func(o *extraction.SiteReaderOptions) { o.ReaderCommand = argv }).Text(ctx, sitePage); ok || text != "" {
				t.Errorf("%v: Text = %q, %t; want nothing", argv[len(argv)-1], text, ok)
			}
		}
	})

	t.Run("a stop during the download or the reading gives nothing", func(t *testing.T) {
		w := newWeb(t)
		stopped, stop := context.WithCancel(ctx)
		w.handle(sitePage, func(_ http.ResponseWriter, r *http.Request) {
			stop()
			<-r.Context().Done()
		})
		if _, ok := siteReader(w).Text(stopped, sitePage); ok {
			t.Error("a page whose download was stopped is read")
		}
		w.page(sitePage, "text/html", article)
		fifo, started := startedFIFO(t)
		stopped, stop = context.WithCancel(ctx)
		defer stop()
		go func() {
			<-started
			stop()
		}()
		if _, ok := siteReader(w, func(o *extraction.SiteReaderOptions) { o.ReaderCommand = childArgv(hangChild, fifo) }).Text(stopped, sitePage); ok {
			t.Error("a page whose reading was stopped is read")
		}
	})
}

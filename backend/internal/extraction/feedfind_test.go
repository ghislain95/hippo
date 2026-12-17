package extraction_test

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/netip"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/extraction"
)

// The search of a feed (news-sources design D7). The scenarios of the delta news-choices run through
// the API (internal/httpapi/news_find_test.go); here are the cases and the bounds they do not reach.

const (
	findSite  = "https://le-marais.example.com"
	marshFeed = `<rss version="2.0"><channel><title>Le Marais</title><link>https://www.le-marais.example.com/</link><language>fr</language>
	<item><title>Un titre</title><link>https://le-marais.example.com/actus/a</link><pubDate>Tue, 15 Dec 2026 08:00:00 +0100</pubDate></item></channel></rss>`
)

// finder is a finder on the sites of w, under the address policy policy.
func finder(w *web, policy func(netip.AddrPort) bool, change ...func(*extraction.FeedFinderOptions)) *extraction.FeedFinder {
	opts := extraction.FeedFinderOptions{Policy: policy, Resolver: w, RootCAs: w.roots, Version: "test"}
	for _, c := range change {
		c(&opts)
	}
	return extraction.NewFeedFinder(opts)
}

// declaring is a page whose head holds links.
func declaring(links ...string) []byte {
	return []byte("<!DOCTYPE html><html><head><title>Accueil</title>" + strings.Join(links, "") + "</head><body>Bonjour</body></html>")
}

func feedLink(href string) string {
	return `<link rel="alternate" type="application/rss+xml" href="` + href + `">`
}

// wantReason checks that err is a search without a feed, for reason, and names no site.
func wantReason(t *testing.T, err error, reason string) {
	t.Helper()
	var failure *extraction.FindError
	if !errors.As(err, &failure) || failure.Reason != reason {
		t.Errorf("error %v, want the reason %s", err, reason)
		return
	}
	for _, leak := range []string{"example", "http", "127.0.0.1", "192.168"} {
		if strings.Contains(err.Error(), leak) {
			t.Errorf("the message %q holds %q", err, leak)
		}
	}
}

// askedPaths are the requests w received, without the ones for a robots.txt.
func (w *web) askedPaths() []string {
	return slices.DeleteFunc(w.requested(), func(r string) bool { return strings.Contains(r, "/robots.txt") })
}

func TestFindFeed(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("a feed is found where the page declares it, whatever the way it is written", func(t *testing.T) {
		for name, c := range map[string]struct{ head, want string }{
			"absolute":           {feedLink("https://flux.example.com/marais"), "https://flux.example.com/marais"},
			"relative":           {feedLink("flux.xml"), findSite + "/rubrique/flux.xml"},
			"relative to a base": {`<base href="/autre/">` + feedLink("flux.xml"), findSite + "/autre/flux.xml"},
			"relative to the first base that has an address": {
				`<base target="_blank"><base href="/autre/"><base href="/encore/">` + feedLink("flux.xml"), findSite + "/autre/flux.xml",
			},
			"after one that is too long": {feedLink("/"+strings.Repeat("a", 2_001)) + feedLink("/"+strings.Repeat("é", 900)) + feedLink("/flux"), findSite + "/flux"},
			"without scheme":             {feedLink("//flux.example.com/marais#haut"), "https://flux.example.com/marais"},
			"in capitals, with spaces":   {`<LINK HREF=" /Flux?a=1&amp;b=2 " TYPE="Application/Atom+XML; charset=utf-8" REL="Feed Alternate">`, findSite + "/Flux?a=1&b=2"},
			"after what is no feed": {
				`<link rel="stylesheet" type="text/css" href="/a.css"><link rel="alternate" hreflang="en" href="/en"><link rel="alternate stylesheet" type="application/rss+xml" href="/b.css">` +
					`<link rel="alternate" type="application/json" href="/feed.json"><!-- ` + feedLink("/commentaire") + ` --><script>'` + feedLink("/script") + `'</script>` +
					feedLink("mailto:a@example.com") + feedLink("javascript:alert(1)") + feedLink("") + feedLink("https://%zz/") + feedLink("/flux"), findSite + "/flux",
			},
			"with a name in it": {feedLink("https://nom:secret@le-marais.example.com/flux"), findSite + "/flux"},
		} {
			t.Run(name, func(t *testing.T) {
				w := newWeb(t)
				w.page(findSite+"/rubrique/", "text/html; charset=utf-8", declaring(c.head))
				w.page(c.want, "application/rss+xml", []byte(marshFeed))
				found, err := finder(w, testPolicy).Find(ctx, findSite+"/rubrique/")
				if err != nil || found.URL != c.want || found.Name != "Le Marais" || found.Site != "le-marais.example.com" || found.Language != "fr" || len(found.Entries) != 1 {
					t.Errorf("%+v, %v; want the feed at %s", found, err, c.want)
				}
				if asked := w.askedPaths(); len(asked) != 2 {
					t.Errorf("requests %q, want the page then the feed", asked)
				}
			})
		}
	})

	t.Run("the first that is a feed wins, after a redirect too", func(t *testing.T) {
		w := newWeb(t)
		w.handle(findSite+"/", func(rw http.ResponseWriter, r *http.Request) {
			http.Redirect(rw, r, "https://accueil.example.com/accueil", http.StatusMovedPermanently)
		})
		w.page("https://accueil.example.com/accueil", "text/html", declaring(feedLink("/absent"), feedLink("/page"), feedLink("/premier"), feedLink("/second")))
		w.page("https://accueil.example.com/page", "text/html", declaring())
		w.handle("https://accueil.example.com/premier", func(rw http.ResponseWriter, r *http.Request) {
			http.Redirect(rw, r, "https://flux.example.com/marais", http.StatusFound)
		})
		w.page("https://flux.example.com/marais", "application/rss+xml", []byte(marshFeed))
		found, err := finder(w, testPolicy).Find(ctx, " le-marais.example.com/\n")
		if err != nil || found.URL != "https://accueil.example.com/premier" || found.FinalURL != "https://flux.example.com/marais" {
			t.Errorf("%+v, %v; want the third feed declared, and where it leads", found, err)
		}
		if w.requestsTo("https://accueil.example.com/second") != 0 {
			t.Error("a feed was asked after the one found")
		}
	})

	t.Run("a page that declares feeds is not asked at the usual addresses", func(t *testing.T) {
		w := newWeb(t)
		w.page(findSite+"/", "text/html", declaring(feedLink("/absent")))
		w.page(findSite+"/feed", "application/rss+xml", []byte(marshFeed))
		_, err := finder(w, testPolicy).Find(ctx, findSite+"/")
		wantReason(t, err, extraction.FindNoFeed)
		if w.requestsTo(findSite+"/feed") != 0 {
			t.Error("a usual address was asked")
		}
	})

	t.Run("an address that is not one is refused without any request", func(t *testing.T) {
		w := newWeb(t)
		for _, address := range []string{
			"", " \n", "mailto:a@b.fr", "ftp://site.example.com", "file:///etc/passwd", "javascript:alert(1)", "localhost", "http://nas/", "//site.example.com",
			"https://nom:secret@site.example.com/", "nom@site.example.com", "https://", "https://:443/a", "https://%zz/", "https://site.example.com:0/", "https://site.example.com:65536/",
			"https://site.example.com:/a b\x00", "site.example.com/" + strings.Repeat("é", 2_000-16), "https://.", "https://site..example.com/", "un deux.trois",
		} {
			_, err := finder(w, testPolicy).Find(ctx, address)
			t.Logf("%.60q", address)
			wantReason(t, err, extraction.FindInvalid)
		}
		if n := w.lookups.Load(); n != 0 || w.conns.Load() != 0 {
			t.Errorf("%d names resolved, %d connections; want none", n, w.conns.Load())
		}
		longest := findSite + "/" + strings.Repeat("a", 2_000-len(findSite+"/"))
		w.page(longest, "text/xml", []byte(marshFeed))
		if _, err := finder(w, testPolicy).Find(ctx, "  "+longest+" "); err != nil {
			t.Errorf("an address of 2,000 characters: %v", err)
		}
	})

	t.Run("each way a site gives nothing has its reason", func(t *testing.T) {
		w := newWeb(t)
		w.failHost("sans-dns.example.com")
		status := func(path string, code int) string {
			w.handle(findSite+path, func(rw http.ResponseWriter, _ *http.Request) { rw.WriteHeader(code) })
			return findSite + path
		}
		status("/panne", http.StatusServiceUnavailable)
		w.page(findSite+"/vide", "text/html", nil)
		w.page(findSite+"/pannes", "text/html", declaring(feedLink("/panne"), feedLink("https://sans-dns.example.com/feed")))
		for address, reason := range map[string]string{
			status("/404", http.StatusNotFound):            extraction.FindNoFeed,
			status("/410", http.StatusGone):                extraction.FindNoFeed,
			status("/403", http.StatusForbidden):           extraction.FindUnreachable,
			status("/500", http.StatusInternalServerError): extraction.FindUnreachable,
			findSite + "/vide":                             extraction.FindNoFeed,
			findSite + "/pannes":                           extraction.FindUnreachable,
			"https://inconnu.example.org":                  extraction.FindUnreachable,
			"https://sans-dns.example.com":                 extraction.FindUnreachable,
		} {
			_, err := finder(w, testPolicy).Find(ctx, address)
			t.Log(address)
			wantReason(t, err, reason)
		}
	})

	t.Run("an address is as long as what is asked, not as what is typed", func(t *testing.T) {
		w := newWeb(t)
		_, err := finder(w, testPolicy).Find(ctx, "le-marais.example.com/"+strings.Repeat("é", 900)) // 5,400 characters once encoded
		wantReason(t, err, extraction.FindInvalid)
		if n := w.conns.Load(); n != 0 {
			t.Errorf("%d connections, want none", n)
		}
	})

	t.Run("a host has one form, and is shown as it is read", func(t *testing.T) {
		const address = "https://xn--caf-dma.example.com/feed"
		for _, typed := range []string{"café.example.com/feed", "https://CAFÉ.example.com:443/feed", "https://xn--caf-dma.example.com./feed", "XN--CAF-DMA.example.com:0443/feed"} {
			w := newWeb(t)
			w.page(address, "text/xml", []byte(`<rss><channel><title>Le Café</title></channel></rss>`))
			w.page(address+"/page", "text/html", declaring(feedLink("//Café.example.com:443/feed")))
			for _, from := range []string{typed, typed + "/page"} {
				found, err := finder(w, testPolicy).Find(ctx, from)
				if err != nil || found.URL != address || found.FinalURL != address || found.Site != "café.example.com" {
					t.Errorf("%s: %+v, %v; want %s of café.example.com", from, found, err, address)
				}
			}
		}
	})

	t.Run("a site that redirects to its usual port is asked, and kept, without it", func(t *testing.T) {
		w := newWeb(t)
		const home = "https://accueil.example.com:443/"
		w.handle(findSite+"/", func(rw http.ResponseWriter, r *http.Request) { http.Redirect(rw, r, home, http.StatusFound) })
		serve := func(contentType string, body []byte) http.HandlerFunc {
			return func(rw http.ResponseWriter, _ *http.Request) {
				rw.Header().Set("Content-Type", contentType)
				_, _ = rw.Write(body)
			}
		}
		for _, host := range []string{"https://accueil.example.com", "https://accueil.example.com:443"} {
			w.handle(host+"/", serve("text/html", declaring()))
			w.handle(host+"/feed", serve("text/xml", []byte(marshFeed)))
		}
		if found, err := finder(w, testPolicy).Find(ctx, findSite+"/"); err != nil || found.URL != "https://accueil.example.com/feed" {
			t.Errorf("%+v, %v; want https://accueil.example.com/feed", found, err)
		}

		// A page that declares itself is not asked twice for it.
		for _, host := range []string{"https://accueil.example.com", "https://accueil.example.com:443"} {
			w.handle(host+"/", serve("text/html", declaring(feedLink("/"), feedLink("/feed"))))
		}
		before := len(w.askedPaths())
		if _, err := finder(w, testPolicy).Find(ctx, findSite+"/"); err != nil {
			t.Fatal(err)
		}
		if asked := w.askedPaths()[before:]; len(asked) != 3 {
			t.Errorf("requests %q, want the address, the page it leads to, then the feed", asked)
		}
	})

	t.Run("what a feed does not say comes from its site", func(t *testing.T) {
		const item = `<item><title>Un titre</title><link>https://le-marais.example.com/a</link></item>`
		for link, want := range map[string]string{
			"":                                 "flux.example.com",
			"<link>/</link>":                   "flux.example.com",
			"<link>http://192.168.1.2/</link>": "flux.example.com",
			"<link>http://nas/</link>":         "flux.example.com",
			"<link>https://WWW.Octet.example.com:8443/blog</link>":      "octet.example.com",
			"<link>https://" + strings.Repeat("a", 300) + ".fr/</link>": "flux.example.com",
			"<link>https://x&lt;b&gt;.example.com/</link>":              "flux.example.com",
		} {
			w := newWeb(t)
			w.page("https://flux.example.com/a", "text/xml", []byte(`<rss><channel>`+link+item+`</channel></rss>`))
			found, err := finder(w, testPolicy).Find(ctx, "https://flux.example.com/a")
			if err != nil || found.Site != want || found.Name != want || found.Language != "" {
				t.Errorf("%s: %+v, %v; want the site and the name %s", link, found, err, want)
			}
		}
		// A feed declared elsewhere belongs to the page that declares it.
		w := newWeb(t)
		w.page(findSite+"/", "text/html", declaring(feedLink("https://flux.example.com/a")))
		w.page("https://flux.example.com/a", "text/xml", []byte(`<rss><channel>`+item+`</channel></rss>`))
		if found, err := finder(w, testPolicy).Find(ctx, findSite+"/"); err != nil || found.Site != "le-marais.example.com" {
			t.Errorf("%+v, %v; want the site of the page", found, err)
		}
	})

	t.Run("a stop of the caller ends the search, and is no failure of the site", func(t *testing.T) {
		w := newWeb(t)
		stopped, stop := context.WithCancel(ctx)
		w.handle(findSite+"/", func(_ http.ResponseWriter, r *http.Request) {
			stop()
			<-r.Context().Done()
		})
		f := finder(w, testPolicy)
		_, err := f.Find(stopped, findSite+"/")
		var failure *extraction.FindError
		if !errors.Is(err, context.Canceled) || errors.As(err, &failure) || strings.Contains(err.Error(), "example") {
			t.Errorf("error %v, want the cancellation alone", err)
		}
		w.page(findSite+"/feed", "text/xml", []byte(marshFeed))
		if _, err := f.Find(ctx, findSite+"/feed"); err != nil {
			t.Errorf("the next search: %v, want the place free again", err)
		}
	})

	t.Run("one search runs at a time, and another one waits", func(t *testing.T) {
		w := newWeb(t)
		var mu sync.Mutex
		running, most := 0, 0
		w.handle(findSite+"/feed", func(rw http.ResponseWriter, _ *http.Request) {
			mu.Lock()
			running++
			most = max(most, running)
			mu.Unlock()
			time.Sleep(20 * time.Millisecond) // room for another one to come in, were it let in
			mu.Lock()
			running--
			mu.Unlock()
			_, _ = rw.Write([]byte(marshFeed))
		})
		f := finder(w, testPolicy)
		var wg sync.WaitGroup
		for range 5 {
			wg.Go(func() {
				if _, err := f.Read(ctx, findSite+"/feed"); err != nil {
					t.Error(err)
				}
			})
		}
		wg.Wait()
		if most != 1 {
			t.Errorf("%d searches at once, want 1", most)
		}
	})

	t.Run("Read and Ask take the feed at the address or nothing", func(t *testing.T) {
		w := newWeb(t)
		w.page(findSite+"/", "text/html", declaring(feedLink("/feed")))
		w.page(findSite+"/feed", "text/xml", []byte(marshFeed))
		f := finder(w, testPolicy)
		_, err := f.Read(ctx, findSite+"/")
		wantReason(t, err, extraction.FindNoFeed)
		wantReason(t, f.Ask(ctx, findSite+"/"), extraction.FindNoFeed)
		if asked := w.requested(); len(asked) != 2 {
			t.Errorf("requests %q, want the page twice", asked)
		}
		if err := f.Ask(ctx, findSite+"/feed"); err != nil {
			t.Errorf("Ask: %v, want a feed", err)
		}
		if w.requestsTo(findSite+"/robots.txt") != 0 {
			t.Error("Ask read the rules of the site")
		}
		if found, err := f.Read(ctx, findSite+"/feed"); err != nil || found.Name != "Le Marais" || w.requestsTo(findSite+"/robots.txt") != 1 {
			t.Errorf("Read = %+v, %v; want the feed, once the rules of its site are read", found, err)
		}
	})

	t.Run("a search carries nothing about the user", func(t *testing.T) {
		w := newWeb(t)
		w.handle(findSite+"/", func(rw http.ResponseWriter, _ *http.Request) {
			http.SetCookie(rw, &http.Cookie{Name: "lecteur", Value: "42", Path: "/"})
			_, _ = rw.Write(declaring(feedLink("/feed")))
		})
		w.page(findSite+"/feed", "text/xml", []byte(marshFeed))
		if _, err := finder(w, testPolicy).Find(ctx, findSite+"/"); err != nil {
			t.Fatal(err)
		}
		for _, path := range []string{"/", "/feed", "/robots.txt"} {
			headers := w.headersOf(findSite + path)
			if headers.Get("User-Agent") != "Hippo/test (personal read-later)" {
				t.Errorf("%s: User-Agent %q", path, headers.Get("User-Agent"))
			}
			for _, name := range []string{"Authorization", "Referer", "From", "Cookie"} {
				if got := headers.Get(name); got != "" {
					t.Errorf("%s: %s = %q, want none", path, name, got)
				}
			}
		}
	})
}

// TestFindFeedPolicy runs with the address policy of production (RG-27).
func TestFindFeedPolicy(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("no local address is contacted, in any form", func(t *testing.T) {
		home := newWeb(t)
		home.page("https://"+home.addr.String()+"/", "text/xml", []byte(marshFeed))
		port := fmt.Sprint(home.addr.Port())
		for _, address := range []string{
			"https://127.0.0.1:" + port, "http://127.0.0.1:" + port, "127.0.0.1:" + port, "https://[::1]:" + port, "https://[::ffff:127.0.0.1]:" + port,
			"https://[::]:" + port, "https://0.0.0.0:" + port, "https://10.0.0.1", "https://172.16.0.1", "https://192.168.1.10:5001", "https://169.254.169.254/latest/meta-data",
			"https://100.100.1.1", "https://[fd7a:115c:a1e0::1]", "https://[fe80::1]", "https://[fe80::1%25en0]", "https://[64:ff9b::c0a8:101]", "https://[2002:c0a8:101::]",
			"https://224.0.0.1", "https://255.255.255.255",
			"https://maison.example.com:" + port, // resolves to 127.0.0.1
		} {
			for what, ask := range map[string]func(*extraction.FeedFinder) error{
				"Find": func(f *extraction.FeedFinder) error { _, err := f.Find(ctx, address); return err },
				"Read": func(f *extraction.FeedFinder) error { _, err := f.Read(ctx, address); return err },
				"Ask":  func(f *extraction.FeedFinder) error { return f.Ask(ctx, address) },
			} {
				t.Log(what, address)
				wantReason(t, ask(finder(home, extraction.PublicAddress)), extraction.FindNotPublic)
			}
		}
		if n := home.conns.Load(); n != 0 {
			t.Errorf("the local server received %d connections, want none", n)
		}
	})

	// From here one server plays the public internet; everything else follows the policy of production.
	public := func(w *web) func(netip.AddrPort) bool {
		return func(addr netip.AddrPort) bool { return addr == w.addr || extraction.PublicAddress(addr) }
	}

	t.Run("a local address is passed over for a feed found after it", func(t *testing.T) {
		w, home := newWeb(t), newWeb(t)
		w.page(findSite+"/", "text/html", declaring(feedLink("https://"+home.addr.String()+"/feed"), feedLink("/feed")))
		w.page(findSite+"/feed", "text/xml", []byte(marshFeed))
		if found, err := finder(w, public(w)).Find(ctx, findSite+"/"); err != nil || found.URL != findSite+"/feed" {
			t.Errorf("%+v, %v; want the public feed", found, err)
		}
		if n := home.conns.Load(); n != 0 {
			t.Errorf("the local server received %d connections, want none", n)
		}
	})

	t.Run("a local address is the reason told when nothing else is found, wherever it is declared", func(t *testing.T) {
		w, home := newWeb(t), newWeb(t)
		local := feedLink("https://" + home.addr.String() + "/feed")
		for _, links := range [][]string{{local, feedLink("/absent")}, {feedLink("/absent"), local}} {
			w.page(findSite+"/", "text/html", declaring(links...))
			_, err := finder(w, public(w)).Find(ctx, findSite+"/")
			wantReason(t, err, extraction.FindNotPublic)
		}
	})

	t.Run("a name that changes its address between two requests leads to no local one", func(t *testing.T) {
		w, home := newWeb(t), newWeb(t)
		w.page(findSite+"/", "text/html", declaring(feedLink("/feed")))
		rebinding := &rebinder{first: w.addr, then: home.addr}
		_, err := finder(w, public(w), func(o *extraction.FeedFinderOptions) { o.Resolver = rebinding }).Find(ctx, findSite+"/")
		wantReason(t, err, extraction.FindNotPublic)
		if n := home.conns.Load(); n != 0 || rebinding.asked < 2 {
			t.Errorf("%d connections to the local server, %d resolutions; want none, after two", n, rebinding.asked)
		}
	})

	t.Run("the articles of a feed lead to no local address", func(t *testing.T) {
		w, home := newWeb(t), newWeb(t)
		w.page(findSite+"/feed", "text/xml", []byte(strings.Replace(marshFeed, "https://le-marais.example.com/actus/a", "https://"+home.addr.String()+"/a", 1)))
		if found, err := finder(w, public(w)).Find(ctx, findSite+"/feed"); err != nil || found.LinkOnly {
			t.Errorf("%+v, %v; want the feed, not refused by a file nobody read", found, err)
		}
		if n := home.conns.Load(); n != 0 {
			t.Errorf("the local server received %d connections, want none", n)
		}
	})
}

// rebinder resolves every name to first once, then to then.
type rebinder struct {
	first, then netip.AddrPort
	asked       int
}

func (r *rebinder) Resolve(context.Context, string, uint16) ([]netip.AddrPort, error) {
	r.asked++
	if r.asked == 1 {
		return []netip.AddrPort{r.first}, nil
	}
	return []netip.AddrPort{r.then}, nil
}

// TestFindFeedRobots covers « The user is told whether the AI may read a source » (RG-112).
func TestFindFeedRobots(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	feed := func(links ...string) []byte {
		var b strings.Builder
		b.WriteString(`<rss><channel><title>Le Marais</title><link>` + findSite + `</link>`)
		for i, link := range links {
			fmt.Fprintf(&b, `<item><title>Titre %d</title><link>%s</link><pubDate>%02d Dec 2026 08:00:00 +0100</pubDate></item>`, i, link, 1+i)
		}
		return []byte(b.String() + `</channel></rss>`)
	}
	const other = "https://octet.example.com"
	for _, c := range []struct {
		name     string
		links    []string // the oldest first
		rules    string   // of findSite, 404 for ""
		status   int      // of its file, 200 for 0
		linkOnly bool
		unread   bool
	}{
		{"every page refused", []string{findSite + "/a", findSite + "/b"}, refusesClaude, 0, true, false},
		{"no file", []string{findSite + "/a"}, "", 0, false, false},
		{"a file that cannot be read", []string{findSite + "/a"}, refusesClaude, 503, false, true},
		{"a refusal answered to the file itself", []string{findSite + "/a"}, refusesClaude, 403, false, true},
		{"another folder refused", []string{findSite + "/a"}, "User-agent: *\nDisallow: /prive/\n", 0, false, false},
		{"one of the three latest allowed", []string{findSite + "/prive/a", findSite + "/b", findSite + "/prive/c"}, "User-agent: *\nDisallow: /prive/\n", 0, false, false},
		{"the three latest refused, an older one allowed", []string{findSite + "/a", findSite + "/prive/b", findSite + "/prive/c", findSite + "/prive/d"}, "User-agent: *\nDisallow: /prive/\n", 0, true, false},
		{"pages of another site, which allows them", []string{other + "/a"}, refusesClaude, 0, false, false},
		{"no article, the site refused", nil, refusesClaude, 0, true, false},
		{"no article, the site allowed", nil, "User-agent: *\nDisallow: /prive/\n", 0, false, false},
		{"no article but one without a page, the site refused", []string{"mailto:a@example.com"}, refusesClaude, 0, true, false},
		{"the latest without a page, the others refused", []string{findSite + "/a", findSite + "/b", "", "mailto:a@example.com"}, refusesClaude, 0, true, false},
		{"a page allowed beside a file that cannot be read", []string{findSite + "/a", other + "/b"}, refusesClaude, 503, false, false},
	} {
		t.Run(c.name, func(t *testing.T) {
			w := newWeb(t)
			w.page(findSite+"/feed", "text/xml", feed(c.links...))
			if c.rules != "" {
				w.handle(findSite+"/robots.txt", func(rw http.ResponseWriter, _ *http.Request) {
					rw.WriteHeader(max(200, c.status))
					_, _ = io.WriteString(rw, c.rules)
				})
			}
			found, err := finder(w, testPolicy).Find(ctx, findSite+"/feed")
			if err != nil || found.LinkOnly != c.linkOnly || found.RulesUnread != c.unread {
				t.Errorf("link-only %t, rules unread %t, %v; want %t and %t", found.LinkOnly, found.RulesUnread, err, c.linkOnly, c.unread)
			}
			if n := w.requestsTo(findSite + "/robots.txt"); n > 1 {
				t.Errorf("robots.txt asked %d times, want once at most", n)
			}
		})
	}
}

// TestFindFeedBounds depends on short time limits and measures the heap: it is not parallel.
func TestFindFeedBounds(t *testing.T) {
	ctx := context.Background()
	short := func(o *extraction.FeedFinderOptions) {
		o.Timeout, o.RequestTimeout = 1200*time.Millisecond, time.Second
	}
	drip := func(rw http.ResponseWriter, r *http.Request) {
		for r.Context().Err() == nil {
			_, _ = rw.Write([]byte("<"))
			rw.(http.Flusher).Flush()
			time.Sleep(10 * time.Millisecond)
		}
	}

	t.Run("a site that never ends its answers takes the time of the search at most", func(t *testing.T) {
		w := newWeb(t)
		w.page(findSite+"/", "text/html", declaring(feedLink("/1"), feedLink("/2"), feedLink("/3"), feedLink("/4"), feedLink("/5")))
		for _, path := range []string{"/1", "/2", "/3", "/4", "/5"} {
			w.handle(findSite+path, drip)
		}
		_, err := finder(w, testPolicy, short).Find(ctx, findSite+"/")
		wantReason(t, err, extraction.FindUnreachable)
		// Each feed may take nearly the whole time of the search: there is no room for a third.
		if asked := w.askedPaths(); len(asked) > 3 {
			t.Errorf("requests %q, want the page and two feeds at most", asked)
		}
	})

	t.Run("the rules of a site that never end say nothing of a feed found", func(t *testing.T) {
		w := newWeb(t)
		w.page(findSite+"/feed", "text/xml", []byte(marshFeed))
		w.handle(findSite+"/robots.txt", drip)
		if found, err := finder(w, testPolicy, func(o *extraction.FeedFinderOptions) { o.Timeout = 1500 * time.Millisecond }).Find(ctx, findSite+"/feed"); err != nil || found.LinkOnly {
			t.Errorf("%+v, %v; want the feed", found, err)
		}
	})

	t.Run("a feed that never ends leaves its time to the next one", func(t *testing.T) {
		w := newWeb(t)
		w.page(findSite+"/", "text/html", declaring(feedLink("/lent"), feedLink("/feed")))
		w.handle(findSite+"/lent", drip)
		w.page(findSite+"/feed", "text/xml", []byte(marshFeed))
		// Without its own limit, the first request would last until the test gives up.
		ctx, cancel := context.WithTimeout(ctx, waitLimit)
		defer cancel()
		f := finder(w, testPolicy, func(o *extraction.FeedFinderOptions) { o.Timeout, o.RequestTimeout = time.Hour, 2*time.Second })
		if found, err := f.Find(ctx, findSite+"/"); err != nil || found.URL != findSite+"/feed" {
			t.Errorf("%+v, %v; want the second feed", found, err)
		}
	})

	t.Run("a stop of the service ends the search under way and the ones that wait", func(t *testing.T) {
		w := newWeb(t)
		started := make(chan struct{}, 1)
		w.handle(findSite+"/feed", func(_ http.ResponseWriter, r *http.Request) {
			started <- struct{}{}
			<-r.Context().Done()
		})
		ctx, cancel := context.WithTimeout(ctx, waitLimit)
		defer cancel()
		f := finder(w, testPolicy, func(o *extraction.FeedFinderOptions) { o.Timeout, o.RequestTimeout = time.Hour, time.Hour })
		errs := make(chan error, 2)
		go func() { _, err := f.Read(ctx, findSite+"/feed"); errs <- err }()
		<-started
		go func() { errs <- f.Ask(ctx, findSite+"/feed") }()
		f.Abort()
		for range 2 {
			if err := <-errs; !errors.Is(err, context.Canceled) {
				t.Errorf("error %v, want the cancellation", err)
			}
		}
		if err := f.Ask(ctx, findSite+"/feed"); !errors.Is(err, context.Canceled) {
			t.Errorf("a search after the stop: %v, want the cancellation", err)
		}
	})

	t.Run("a caller who leaves is not kept behind the search before", func(t *testing.T) {
		w := newWeb(t)
		started, release := make(chan struct{}), make(chan struct{})
		w.handle(findSite+"/feed", func(rw http.ResponseWriter, _ *http.Request) {
			close(started)
			<-release
			_, _ = rw.Write([]byte(marshFeed))
		})
		f := finder(w, testPolicy)
		done := make(chan struct{})
		go func() {
			defer close(done)
			_, _ = f.Read(ctx, findSite+"/feed")
		}()
		select {
		case <-started:
		case <-done:
			t.Fatal("the first search asked nothing")
		}
		stopped, stop := context.WithCancel(ctx)
		stop()
		if _, err := f.Read(stopped, findSite+"/feed"); !errors.Is(err, context.Canceled) {
			t.Errorf("a stop while waiting: %v, want the cancellation", err)
		}
		close(release)
		<-done
	})

	t.Run("a feed of 200 MB once decompressed is read up to 2 MB", func(t *testing.T) {
		w := newWeb(t)
		w.handle(findSite+"/feed", func(rw http.ResponseWriter, _ *http.Request) {
			rw.Header().Set("Content-Encoding", "gzip")
			gz := fastGzip(rw)
			_, _ = io.WriteString(gz, strings.TrimSuffix(marshFeed, "</channel></rss>"))
			filler := []byte(strings.Repeat("<!-- mot -->", 1<<16))
			for range 200 << 20 / len(filler) {
				if _, err := gz.Write(filler); err != nil {
					return
				}
			}
			_ = gz.Close()
		})
		var found extraction.FoundFeed
		var err error
		peak := heapPeak(func() { found, err = finder(w, testPolicy).Find(ctx, findSite+"/feed") })
		if err != nil || found.Name != "Le Marais" || len(found.Entries) != 1 {
			t.Errorf("%+v, %v; want the beginning of the feed", found, err)
		}
		if peak > maxParsePeak {
			t.Errorf("peak of %d bytes, want %d at most", peak, maxParsePeak)
		}
	})

	for name, body := range map[string]string{
		"one tag full of attributes":      "<link " + strings.Repeat("a ", 1<<20),
		"a million links":                 strings.Repeat(`<link rel=alternate type=text/xml>`, 60_000),
		"a thousand names to one address": strings.Repeat(feedLink("/absent"), 25_000),
		"one text without end":            "<title>" + strings.Repeat("mot ", 1<<19),
	} {
		t.Run("the memory of a hostile page is bounded: "+name, func(t *testing.T) {
			w := newWeb(t)
			w.page(findSite+"/", "text/html; charset=iso-8859-1", []byte(body))
			var err error
			peak := heapPeak(func() { _, err = finder(w, testPolicy).Find(ctx, findSite+"/") })
			wantReason(t, err, extraction.FindNoFeed)
			if peak > maxParsePeak {
				t.Errorf("peak of %d bytes, want %d at most", peak, maxParsePeak)
			}
			if n := len(w.askedPaths()); n > 6 {
				t.Errorf("%d requests, want 6 at most", n)
			}
		})
	}
}

// TestDeclaredFeedsTime measures the growth of a time: it is not parallel.
func TestDeclaredFeedsTime(t *testing.T) {
	for name, repeated := range map[string]string{
		"bases one after the other": `<base href=x/>`,
		"links without an address":  `<link rel=alternate type=text/xml href="https://%zz/">`,
		"one link again and again":  `<link rel=alternate type=text/xml href="/a">`,
	} {
		t.Run("a hostile page is read in a time that follows its length: "+name, func(t *testing.T) {
			followsLength(t, 256<<10, func(n int) {
				extraction.DeclaredFeeds(context.Background(), findSite+"/", []byte(strings.Repeat(repeated, n/len(repeated))))
			})
		})
	}

	t.Run("a search that is over reads no more of a page", func(t *testing.T) {
		over, cancel := context.WithCancel(context.Background())
		cancel()
		if feeds := extraction.DeclaredFeeds(over, findSite+"/", declaring(feedLink("/feed"))); len(feeds) != 0 {
			t.Errorf("feeds %q, want none", feeds)
		}
	})
}

// followsLength checks that the time of run follows the length n it is given, here up to size: a size
// whole takes about as long as in 4 parts, where a time that followed its square would take 4 times
// longer. It measures no speed, which changes with the machine.
func followsLength(t *testing.T, size int, run func(n int)) {
	t.Helper()
	const harmless = 50 * time.Millisecond // below it, the clock measures its own noise
	var quarters, whole time.Duration
	for range 3 {
		start := time.Now()
		for range 4 {
			run(size / 4)
		}
		quarters = time.Since(start)
		start = time.Now()
		run(size)
		if whole = time.Since(start); whole < harmless || whole < 2*quarters {
			return
		}
	}
	t.Errorf("%d bytes take %s, the same in 4 parts %s", size, whole, quarters)
}

func TestSiteDomain(t *testing.T) {
	t.Parallel()
	for host, want := range map[string]string{
		"le-marais.fr": "le-marais.fr", "flux.actu.le-marais.fr": "le-marais.fr", "WWW.Octet.co.uk": "octet.co.uk",
		"a.blogspot.com": "a.blogspot.com", "b.blogspot.com": "b.blogspot.com", "co.uk": "co.uk", "": "",
	} {
		if got := extraction.SiteDomain(host); got != want {
			t.Errorf("SiteDomain(%q) = %q, want %q", host, got, want)
		}
	}
}

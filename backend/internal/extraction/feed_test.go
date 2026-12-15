package extraction_test

import (
	"compress/gzip"
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/netip"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/extraction"
)

// smallFeed is a fictional feed of one entry.
const smallFeed = `<?xml version="1.0"?><rss version="2.0"><channel><item><title>Un titre</title>
	<link>https://le-marais.example.com/a</link><pubDate>Tue, 15 Dec 2026 08:00:00 +0100</pubDate></item></channel></rss>`

// TestFeedReader covers the download of a feed (news-collect design D1, D7).
func TestFeedReader(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	const link = "https://le-marais.example.com/feed"
	reader := func(w *web, policy func(netip.AddrPort) bool) *extraction.FeedReader {
		return extraction.NewFeedReader(extraction.FeedReaderOptions{Policy: policy, Resolver: w, RootCAs: w.roots, Version: "test", Timeout: 5 * time.Second})
	}
	// wantFailure checks the class of a failed reading, and that its message names no site.
	wantFailure := func(t *testing.T, err error, reason string, status int) {
		t.Helper()
		var failure *extraction.FeedError
		if !errors.As(err, &failure) {
			t.Fatalf("error %v, want a FeedError", err)
		}
		if failure.Reason != reason || failure.Status != status || failure.Answered != (status != 0) {
			t.Errorf("failure %+v, want %s with the status %d", failure, reason, status)
		}
		for _, leak := range []string{"example", "http", "127.0.0.1", "/feed"} {
			if strings.Contains(err.Error(), leak) {
				t.Errorf("the message %q holds %q", err, leak)
			}
		}
	}

	t.Run("a feed is read whatever its declared type, with the validators of its site", func(t *testing.T) {
		for _, contentType := range []string{"application/rss+xml", "text/xml; charset=utf-8", "text/html", "application/octet-stream"} {
			w := newWeb(t)
			w.handle(link, func(rw http.ResponseWriter, _ *http.Request) {
				rw.Header().Set("Content-Type", contentType)
				rw.Header().Set("ETag", `W/"v1"`)
				rw.Header().Set("Last-Modified", "Tue, 15 Dec 2026 07:00:00 GMT")
				_, _ = rw.Write([]byte(smallFeed))
			})
			feed, err := reader(w, testPolicy).Read(ctx, extraction.FeedRequest{URL: link})
			if err != nil || len(feed.Entries) != 1 || feed.Partial || feed.NotModified {
				t.Fatalf("%s: %+v, %v; want one entry of a whole feed", contentType, feed, err)
			}
			if feed.ETag != `W/"v1"` || feed.LastModified != "Tue, 15 Dec 2026 07:00:00 GMT" {
				t.Errorf("validators %q, %q", feed.ETag, feed.LastModified)
			}
			headers := w.headersOf(link)
			if headers.Get("If-None-Match") != "" || headers.Get("If-Modified-Since") != "" {
				t.Errorf("headers %v, want no validator", headers)
			}
			if got := headers.Get("User-Agent"); got != "Hippo/test (personal read-later)" {
				t.Errorf("User-Agent %q", got)
			}
			if got := headers.Get("Accept"); !strings.Contains(got, "application/rss+xml") || !strings.Contains(got, "application/atom+xml") {
				t.Errorf("Accept %q, want the types of the feeds", got)
			}
		}
	})

	t.Run("the validators are sent back, and 304 is an unchanged feed", func(t *testing.T) {
		w := newWeb(t)
		w.handle(link, func(rw http.ResponseWriter, _ *http.Request) { rw.WriteHeader(http.StatusNotModified) })
		feed, err := reader(w, testPolicy).Read(ctx, extraction.FeedRequest{URL: link, ETag: `"v1"`, LastModified: "Tue, 15 Dec 2026 07:00:00 GMT"})
		if err != nil || !feed.NotModified || len(feed.Entries) != 0 {
			t.Errorf("%+v, %v; want an unchanged feed", feed, err)
		}
		headers := w.headersOf(link)
		if headers.Get("If-None-Match") != `"v1"` || headers.Get("If-Modified-Since") != "Tue, 15 Dec 2026 07:00:00 GMT" {
			t.Errorf("headers %v, want both validators", headers)
		}
	})

	t.Run("304 to a request without validator is a failure", func(t *testing.T) {
		w := newWeb(t)
		w.handle(link, func(rw http.ResponseWriter, _ *http.Request) { rw.WriteHeader(http.StatusNotModified) })
		_, err := reader(w, testPolicy).Read(ctx, extraction.FeedRequest{URL: link})
		wantFailure(t, err, "status", http.StatusNotModified)
	})

	t.Run("a feed over 2 MB decompressed is read up to there", func(t *testing.T) {
		w := newWeb(t)
		const item = `<item><title>Titre %d</title><link>https://le-marais.example.com/%d</link><pubDate>Tue, 15 Dec 2026 08:00:00 +0100</pubDate><description>%s</description></item>`
		filler := strings.Repeat("mot ", 2500) // 10,000 bytes an entry
		var b strings.Builder
		b.WriteString(`<rss version="2.0"><channel>`)
		within := 0
		for i := range 300 {
			fmt.Fprintf(&b, item, i, i, filler)
			if b.Len() <= extraction.MaxFeedSize {
				within++
			}
		}
		b.WriteString(`</channel></rss>`)
		w.handle(link, func(rw http.ResponseWriter, _ *http.Request) {
			rw.Header().Set("Content-Encoding", "gzip")
			gz := gzip.NewWriter(rw)
			_, _ = gz.Write([]byte(b.String()))
			_ = gz.Close()
		})
		feed, err := reader(w, testPolicy).Read(ctx, extraction.FeedRequest{URL: link})
		if err != nil || !feed.Partial || len(feed.Entries) != within || within >= 300 {
			t.Errorf("%d entries, partial %v, %v; want the %d that end before the limit", len(feed.Entries), feed.Partial, err, within)
		}
	})

	t.Run("a feed closed before 2 MB in a longer answer is read in part", func(t *testing.T) {
		w := newWeb(t)
		w.page(link, "application/rss+xml", []byte(smallFeed+strings.Repeat(" ", extraction.MaxFeedSize)))
		if feed, err := reader(w, testPolicy).Read(ctx, extraction.FeedRequest{URL: link}); err != nil || !feed.Partial || len(feed.Entries) != 1 {
			t.Errorf("%+v, %v; want one entry of a feed in part", feed, err)
		}
	})

	t.Run("each failure has its class, and tells whether the site answered", func(t *testing.T) {
		w := newWeb(t)
		serve := func(path string, handler http.HandlerFunc) string {
			w.handle("https://le-marais.example.com"+path, handler)
			return "https://le-marais.example.com" + path
		}
		w.failHost("sans-dns.example.com")
		for _, c := range []struct {
			name, link, reason string
			status             int
		}{
			{"an error status", serve("/503", func(rw http.ResponseWriter, _ *http.Request) { rw.WriteHeader(http.StatusServiceUnavailable) }), "status", 503},
			{"a web page", serve("/page", func(rw http.ResponseWriter, _ *http.Request) { _, _ = rw.Write([]byte("<!DOCTYPE html><html></html>")) }), "not_feed", 200},
			{"an empty answer", serve("/vide", func(rw http.ResponseWriter, _ *http.Request) { rw.WriteHeader(http.StatusNoContent) }), "not_feed", 204},
			{"a connection cut in the body", serve("/coupe", func(rw http.ResponseWriter, _ *http.Request) {
				rw.Header().Set("Content-Length", "5000")
				_, _ = rw.Write([]byte(smallFeed))
			}), "unreachable", 200},
			{"a host that does not exist", "https://le-marais.example.org/feed", "unreachable", 0},
			{"a resolver out of reach", "https://sans-dns.example.com/feed", "network", 0},
			{"an address that does not parse", "https://le-marais.example.com/%zz", "unreachable", 0},
		} {
			t.Run(c.name, func(t *testing.T) {
				_, err := reader(w, testPolicy).Read(ctx, extraction.FeedRequest{URL: c.link})
				wantFailure(t, err, c.reason, c.status)
			})
		}
	})

	t.Run("A source that leads to a local address is never read", func(t *testing.T) {
		w, home := newWeb(t), newWeb(t)
		recorder := &policyRecorder{policy: func(addr netip.AddrPort) bool { return addr != home.addr && testPolicy(addr) }}
		for name, address := range map[string]string{"at once": "https://" + home.addr.String() + "/feed", "by a redirect": link} {
			w.handle(link, func(rw http.ResponseWriter, r *http.Request) {
				http.Redirect(rw, r, "https://"+home.addr.String()+"/feed", http.StatusFound)
			})
			_, err := reader(w, recorder.allow).Read(ctx, extraction.FeedRequest{URL: address})
			t.Log(name)
			wantFailure(t, err, "blocked", 0)
		}
		if n := home.conns.Load(); n != 0 {
			t.Errorf("the local address received %d connections, want none", n)
		}
		if len(recorder.addresses()) == 0 {
			t.Error("the address policy was never asked")
		}
	})

	t.Run("A request carries nothing about the user", func(t *testing.T) {
		w := newWeb(t)
		const moved = "https://le-marais.example.com/nouveau"
		var cookies []string // of each request to link, in order
		w.handle(link, func(rw http.ResponseWriter, r *http.Request) {
			cookies = append(cookies, r.Header.Get("Cookie"))
			http.SetCookie(rw, &http.Cookie{Name: "lecteur", Value: "42", Path: "/"})
			http.Redirect(rw, r, moved, http.StatusFound)
		})
		w.page(moved, "application/rss+xml", []byte(smallFeed))
		r := reader(w, testPolicy)
		for range 2 {
			if feed, err := r.Read(ctx, extraction.FeedRequest{URL: "https://nom:secret@le-marais.example.com/feed"}); err != nil || len(feed.Entries) != 1 {
				t.Fatalf("%+v, %v; want the feed", feed, err)
			}
			for _, address := range []string{link, moved} {
				for _, name := range []string{"Authorization", "Referer", "From"} {
					if got := w.headersOf(address).Get(name); got != "" {
						t.Errorf("%s: %s = %q, want none", address, name, got)
					}
				}
			}
		}
		if len(cookies) != 2 || cookies[0] != "" || cookies[1] != "" {
			t.Errorf("cookies %q, want none kept from a reading to the next", cookies)
		}
	})

	t.Run("a stop is no failure of the site", func(t *testing.T) {
		w := newWeb(t)
		stopped, stop := context.WithCancel(ctx)
		w.handle(link, func(_ http.ResponseWriter, r *http.Request) {
			stop()
			<-r.Context().Done()
		})
		_, err := reader(w, testPolicy).Read(stopped, extraction.FeedRequest{URL: link})
		var failure *extraction.FeedError
		if !errors.Is(err, context.Canceled) || errors.As(err, &failure) || strings.Contains(err.Error(), "example") {
			t.Errorf("error %v, want the cancellation alone", err)
		}
	})
}

// TestFeedReaderTimeout depends on a short time limit: it is not parallel, so that the other
// tests of the package do not slow the headers past it (docs/dev/testing.md).
func TestFeedReaderTimeout(t *testing.T) {
	t.Run("a body that never ends is a timeout of a site that answered", func(t *testing.T) {
		w := newWeb(t)
		const link = "https://le-marais.example.com/feed"
		w.handle(link, func(rw http.ResponseWriter, r *http.Request) {
			_, _ = rw.Write([]byte(smallFeed[:len(smallFeed)-20]))
			rw.(http.Flusher).Flush()
			<-r.Context().Done()
		})
		reader := extraction.NewFeedReader(extraction.FeedReaderOptions{Policy: testPolicy, Resolver: w, RootCAs: w.roots, Version: "test", Timeout: time.Second})
		feed, err := reader.Read(context.Background(), extraction.FeedRequest{URL: link})
		var failure *extraction.FeedError
		if !errors.As(err, &failure) || failure.Reason != "timeout" || !failure.Answered || len(feed.Entries) != 0 {
			t.Errorf("%+v, %v; want a timeout after an answer, without entry", feed, err)
		}
	})
}

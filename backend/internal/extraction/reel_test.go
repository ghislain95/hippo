package extraction_test

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/netip"
	"path/filepath"
	"reflect"
	"runtime/debug"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
)

// The tests of this file ask for the video of a reel (reel-voice design D3). The scenarios of the
// specification run through the analysis, in internal/httpapi (reel_listening_test.go).

const reelVideoA = "https://scontent.example.com/v/a.mp4"

var postA = capture.InstagramPost{Kind: "reel", ID: reelA}

// reelReader is a reader of the reels of w, and its temporary folder.
func reelReader(t *testing.T, w *web, change ...func(*extraction.ReelReaderOptions)) (*extraction.ReelReader, *extraction.TempDir) {
	t.Helper()
	dir, _ := tempDir(t)
	opts := extraction.ReelReaderOptions{
		Policy: testPolicy, Resolver: w, RootCAs: w.roots, Version: "test", ReaderCommand: childArgv(extraction.ChildCommand),
		TempDir: dir, PageTimeout: waitLimit, VideoTimeout: waitLimit,
	}
	for _, c := range change {
		c(&opts)
	}
	return extraction.NewReelReader(opts), dir
}

// video asks for the page of reelA, then for its video, and returns its bytes.
func video(ctx context.Context, r *extraction.ReelReader) ([]byte, float64, error) {
	found, err := r.Page(ctx, postA)
	if err != nil {
		return nil, 0, err
	}
	file, err := r.Video(ctx, found)
	if err != nil {
		return nil, found.Seconds, err
	}
	defer func() { _ = file.Close() }()
	content, err := io.ReadAll(file)
	return content, found.Seconds, err
}

func wantNoVideo(t *testing.T, err error, want extraction.ReelError) {
	t.Helper()
	var got *extraction.ReelError
	if !errors.As(err, &got) || *got != want {
		t.Errorf("error %v (%+v), want %+v", err, got, want)
	}
	if err != nil && strings.Contains(err.Error(), "example.com") {
		t.Errorf("the error names an address: %v", err)
	}
}

func TestReelReader(t *testing.T) {
	t.Parallel()
	content := bytes.Repeat([]byte("fictional video "), 5000)

	t.Run("the page is asked by the id, then the video, without cookie nor referrer", func(t *testing.T) {
		w := newWeb(t)
		w.handle(embedA, func(rw http.ResponseWriter, _ *http.Request) {
			http.SetCookie(rw, &http.Cookie{Name: "session", Value: "x", Domain: "example.com", Path: "/"})
			rw.Header().Set("Content-Type", "text/html; charset=utf-8")
			_, _ = rw.Write(pagestest.ReelPage(pagestest.Reel{ID: reelA, Caption: "c", Seconds: 64.2, VideoURL: reelVideoA + "?oe=1"}))
		})
		w.redirect(reelVideoA, "https://cdn.example.com/b.mp4")
		w.page("https://cdn.example.com/b.mp4", "video/mp4", content)
		r, _ := reelReader(t, w)
		got, seconds, err := video(t.Context(), r)
		if err != nil || !bytes.Equal(got, content) || seconds != 64.2 {
			t.Fatalf("video of %d bytes, %v s, %v", len(got), seconds, err)
		}
		if want := []string{embedAsked, "scontent.example.com/v/a.mp4?oe=1", "cdn.example.com/b.mp4?"}; !reflect.DeepEqual(w.requested(), want) {
			t.Errorf("asked %v, want %v", w.requested(), want)
		}
		for _, address := range []string{embedA, reelVideoA, "https://cdn.example.com/b.mp4"} {
			if h := w.headersOf(address); h.Get("Cookie") != "" || h.Get("Referer") != "" || h.Get("User-Agent") != "Hippo/test (personal read-later)" {
				t.Errorf("%s: headers %v", address, h)
			}
		}
	})

	page := func(change func(media map[string]any)) []byte {
		media := pagestest.ReelMedia(pagestest.Reel{ID: reelA, Caption: "c", Seconds: 64.2, VideoURL: reelVideoA})
		change(media)
		return mediaPage(media)
	}
	without := func(fields ...string) []byte {
		return page(func(media map[string]any) {
			for _, field := range fields {
				delete(media, field)
			}
		})
	}
	for _, c := range []struct {
		name    string
		page    []byte
		outcome string
		reason  string
	}{
		{"a photo", pagestest.ReelPage(pagestest.Reel{ID: reelA, Caption: "c"}), "no_video", "page_not_video"},
		{"a video blocked by copyright", pagestest.ReelPage(pagestest.Reel{ID: reelA, Seconds: 12, Blocked: true}), "no_video", "page_copyright"},
		{
			"a video blocked by copyright, its data not given",
			pagestest.EmbedPage(pagestest.EmbedScript([]byte(`{"context":{"shortcode":"` + reelA + `","copyright_blocked":true},"gql_data":null}`))),
			"no_video", "page_copyright",
		},
		{"no address, and no reason", without("video_url"), "unavailable", "page_no_video_address"},
		{"no address, and no word on the video", without("video_url", "is_video"), "unavailable", "page_no_video_address"},
		{"an address that is not a text", page(func(m map[string]any) { m["video_url"] = 12 }), "unavailable", "page_no_video_address"},
		{"an address in http", page(func(m map[string]any) { m["video_url"] = "http://scontent.example.com/v/a.mp4" }), "unavailable", "page_no_video_address"},
		{"an address of a file", page(func(m map[string]any) { m["video_url"] = "file:///etc/hosts" }), "unavailable", "page_no_video_address"},
		{"another reel", pagestest.ReelPage(pagestest.Reel{ID: reelD, Seconds: 12}), "unavailable", "page_no_reel"},
		{"a page without data", pagestest.EmbedPage("x"), "unavailable", "page_no_reel"},
	} {
		t.Run("no video is asked for "+c.name, func(t *testing.T) {
			w := newWeb(t)
			w.page(embedA, "text/html; charset=utf-8", c.page)
			r, _ := reelReader(t, w)
			_, _, err := video(t.Context(), r)
			wantNoVideo(t, err, extraction.ReelError{Outcome: c.outcome, Reason: c.reason, Status: 200})
			if got := w.requested(); len(got) != 1 {
				t.Errorf("asked %v, want the page alone", got)
			}
		})
	}

	t.Run("a duration that is not one is unknown", func(t *testing.T) {
		for _, value := range []any{"64", nil, -3, map[string]any{}} {
			w := newWeb(t)
			w.page(embedA, "text/html; charset=utf-8", page(func(m map[string]any) { m["video_duration"] = value }))
			r, _ := reelReader(t, w)
			if found, err := r.Page(t.Context(), postA); err != nil || found.Seconds != 0 {
				t.Errorf("%v: %v s, %v; want 0", value, found.Seconds, err)
			}
		}
	})

	status := func(code int) http.HandlerFunc {
		return func(rw http.ResponseWriter, _ *http.Request) { rw.WriteHeader(code) }
	}
	redirect := func(to string) http.HandlerFunc {
		return func(rw http.ResponseWriter, r *http.Request) { http.Redirect(rw, r, to, http.StatusFound) }
	}
	hangUp := func(http.ResponseWriter, *http.Request) { panic(http.ErrAbortHandler) }
	const login = "https://www.instagram.com/accounts/login/"
	for _, c := range []struct {
		name        string
		page, video http.HandlerFunc // nil: as they should be
		want        extraction.ReelError
	}{
		{"a page refused", status(403), nil, extraction.ReelError{Outcome: "unavailable", Reason: "page_status", Status: 403}},
		{"a page cut", hangUp, nil, extraction.ReelError{Outcome: "unavailable", Reason: "page_unreachable"}},
		{"a page of another site", redirect("https://consent.example.com/"), nil, extraction.ReelError{Outcome: "unavailable", Reason: "page_status", Status: 404}},
		{"a page asked too often", status(429), nil, extraction.ReelError{Outcome: "unavailable", Reason: "instagram_wait", Status: 429, LeftAlone: true}},
		{"a page behind the login", redirect(login + "?next=x"), nil, extraction.ReelError{Outcome: "unavailable", Reason: "instagram_login", Status: 200, LeftAlone: true}},
		{"a video refused", nil, status(403), extraction.ReelError{Outcome: "unavailable", Reason: "video_status", Status: 403}},
		{"a video cut", nil, hangUp, extraction.ReelError{Outcome: "unavailable", Reason: "video_unreachable"}},
		{"a video asked too often", nil, status(429), extraction.ReelError{Outcome: "unavailable", Reason: "instagram_wait", Status: 429, LeftAlone: true}},
		{"a video in http", nil, redirect("http://cdn.example.com/b.mp4"), extraction.ReelError{Outcome: "unavailable", Reason: "video_unreachable"}},
		{"a video cut in the middle", nil, func(rw http.ResponseWriter, _ *http.Request) {
			rw.Header().Set("Content-Length", "1000")
			_, _ = rw.Write([]byte("half"))
		}, extraction.ReelError{Outcome: "unavailable", Reason: "video_unreachable", Status: 200}},
		{"a video announced over 80 MiB", nil, func(rw http.ResponseWriter, _ *http.Request) {
			rw.Header().Set("Content-Length", fmt.Sprint(81<<20))
			rw.WriteHeader(http.StatusOK)
		}, extraction.ReelError{Outcome: "too_large", Reason: "video_too_large", Status: 200}},
	} {
		t.Run("told by its class: "+c.name, func(t *testing.T) {
			w := newWeb(t)
			w.embed(pagestest.Reel{ID: reelA, Seconds: 12, VideoURL: reelVideoA})
			w.page(reelVideoA, "video/mp4", content)
			w.page(login, "text/html", []byte("<!doctype html><html></html>"))
			if c.page != nil {
				w.handle(embedA, c.page)
			}
			if c.video != nil {
				w.handle(reelVideoA, c.video)
			}
			r, _ := reelReader(t, w)
			_, _, err := video(t.Context(), r)
			wantNoVideo(t, err, c.want)
		})
	}

	t.Run("a video without room on the disk is not downloaded", func(t *testing.T) {
		w := newWeb(t)
		w.embed(pagestest.Reel{ID: reelA, Seconds: 12, VideoURL: reelVideoA})
		w.page(reelVideoA, "video/mp4", content)
		r, dir := reelReader(t, w)
		extraction.SetFreeSpace(dir, func() (uint64, bool, error) { return extraction.FreeSpaceMargin + 10, true, nil })
		_, _, err := video(t.Context(), r)
		wantNoVideo(t, err, extraction.ReelError{Outcome: "unavailable", Reason: "video_storage_unavailable", Status: 200})
	})

	t.Run("a local address is refused by the policy", func(t *testing.T) {
		w, home := newWeb(t), newWeb(t)
		policy := func(addr netip.AddrPort) bool { return addr != home.addr && testPolicy(addr) }
		w.embed(pagestest.Reel{ID: reelA, Seconds: 12, VideoURL: "https://" + home.addr.String() + "/a.mp4"})
		r, _ := reelReader(t, w, func(o *extraction.ReelReaderOptions) { o.Policy = policy })
		_, _, err := video(t.Context(), r)
		wantNoVideo(t, err, extraction.ReelError{Outcome: "unavailable", Reason: "video_blocked"})
		if n := home.conns.Load(); n != 0 {
			t.Errorf("%d connections to the local address", n)
		}
	})

	t.Run("a reader that cannot start", func(t *testing.T) {
		w := newWeb(t)
		w.embed(pagestest.Reel{ID: reelA, Seconds: 12, VideoURL: reelVideoA})
		r, _ := reelReader(t, w, func(o *extraction.ReelReaderOptions) {
			o.ReaderCommand = []string{filepath.Join(t.TempDir(), "missing"), extraction.ChildCommand}
		})
		_, err := r.Page(t.Context(), postA)
		wantNoVideo(t, err, extraction.ReelError{Outcome: "unavailable", Reason: "page_reader_unavailable", Status: 200})
	})

	t.Run("the zero video is none", func(t *testing.T) {
		r, _ := reelReader(t, newWeb(t))
		_, err := r.Video(t.Context(), extraction.ReelVideo{})
		wantNoVideo(t, err, extraction.ReelError{Outcome: "unavailable", Reason: "page_no_video_address"})
	})
}

// stoppedLate is a context that says it is done once stopped, and never interrupts a call under way.
type stoppedLate struct {
	context.Context
	stopped atomic.Bool
}

func (c *stoppedLate) Err() error {
	if c.stopped.Load() {
		return context.Canceled
	}
	return nil
}

// TestReelReaderLimits is not parallel: its bounds of a few hundred milliseconds would be missed by
// a loaded process, it writes 80 MiB, and it counts the descriptors of the process.
func TestReelReaderLimits(t *testing.T) {
	endless := func(step []byte, pause time.Duration) http.HandlerFunc {
		return func(rw http.ResponseWriter, r *http.Request) {
			for r.Context().Err() == nil {
				if _, err := rw.Write(step); err != nil {
					return
				}
				if pause > 0 {
					rw.(http.Flusher).Flush()
					time.Sleep(pause)
				}
			}
		}
	}

	t.Run("a video that passes 80 MiB without announcing it is given up", func(t *testing.T) {
		w := newWeb(t)
		w.embed(pagestest.Reel{ID: reelA, Seconds: 12, VideoURL: reelVideoA})
		w.handle(reelVideoA, endless(make([]byte, 1<<20), 0))
		r, _ := reelReader(t, w, func(o *extraction.ReelReaderOptions) { o.VideoTimeout = 5 * time.Minute })
		_, _, err := video(t.Context(), r)
		wantNoVideo(t, err, extraction.ReelError{Outcome: "too_large", Reason: "video_too_large", Status: 200})
	})

	t.Run("the memory of the service does not follow the weight of a video", func(t *testing.T) {
		w := newWeb(t)
		w.embed(pagestest.Reel{ID: reelA, Seconds: 12, VideoURL: reelVideoA})
		w.handle(reelVideoA, func(rw http.ResponseWriter, _ *http.Request) {
			step := make([]byte, 1<<20)
			for range 80 {
				_, _ = rw.Write(step)
			}
		})
		r, _ := reelReader(t, w, func(o *extraction.ReelReaderOptions) { o.VideoTimeout = 5 * time.Minute })
		grown := heapPeak(func() {
			found, err := r.Page(t.Context(), postA)
			if err != nil {
				t.Error(err)
				return
			}
			file, err := r.Video(t.Context(), found)
			if err != nil {
				t.Error(err)
				return
			}
			defer func() { _ = file.Close() }()
			if info, err := file.Stat(); err != nil || info.Size() != extraction.MaxVideoSize {
				t.Errorf("a file of %v, %v", info, err)
			}
		})
		if grown > 16<<20 {
			t.Errorf("the heap grew by %d MiB for a video of 80", grown>>20)
		}
	})

	t.Run("a video refused once downloaded leaves no file", func(t *testing.T) {
		defer debug.SetGCPercent(debug.SetGCPercent(-1)) // the collector would close a file left open
		w := newWeb(t)
		w.embed(pagestest.Reel{ID: reelA, Seconds: 12, VideoURL: reelVideoA})
		w.page("https://www.instagram.com/accounts/login/", "text/html", []byte("<!doctype html><html></html>"))
		r, _ := reelReader(t, w)

		w.redirect(reelVideoA, "https://www.instagram.com/accounts/login/")
		_, _, err := video(t.Context(), r)
		wantNoVideo(t, err, extraction.ReelError{Outcome: "unavailable", Reason: "instagram_login", Status: 200, LeftAlone: true})

		// The backend stops while the last byte arrives: the download itself ends well.
		ctx := &stoppedLate{Context: context.Background()}
		w.handle(reelVideoA, func(rw http.ResponseWriter, _ *http.Request) {
			ctx.stopped.Store(true)
			_, _ = rw.Write([]byte("fictional video"))
		})
		if _, _, err := video(ctx, r); !errors.Is(err, context.Canceled) {
			t.Errorf("error %v, want the one of the context", err)
		}

		if n := unlinkedFiles(t); n != 0 {
			t.Errorf("%d descriptors open on a file without name", n)
		}
	})

	t.Run("a video that never ends is given up in time, a stop is not a class", func(t *testing.T) {
		w := newWeb(t)
		w.embed(pagestest.Reel{ID: reelA, Seconds: 12, VideoURL: reelVideoA})
		w.handle(reelVideoA, endless([]byte("slow"), 20*time.Millisecond))
		r, _ := reelReader(t, w, func(o *extraction.ReelReaderOptions) { o.VideoTimeout = 300 * time.Millisecond })
		_, _, err := video(t.Context(), r)
		wantNoVideo(t, err, extraction.ReelError{Outcome: "unavailable", Reason: "video_timeout", Status: 200})

		ctx, stop := context.WithCancel(t.Context())
		time.AfterFunc(200*time.Millisecond, stop)
		r, _ = reelReader(t, w)
		var failure *extraction.ReelError
		if _, _, err := video(ctx, r); !errors.Is(err, context.Canceled) || errors.As(err, &failure) {
			t.Errorf("error %v, want the one of the context", err)
		}
	})

	t.Run("a page that never answers is given up in time", func(t *testing.T) {
		w := newWeb(t)
		w.handle(embedA, endless(nil, 20*time.Millisecond))
		r, _ := reelReader(t, w, func(o *extraction.ReelReaderOptions) { o.PageTimeout = 300 * time.Millisecond })
		_, err := r.Page(t.Context(), postA)
		wantNoVideo(t, err, extraction.ReelError{Outcome: "unavailable", Reason: "page_timeout", Status: 200})
	})
}

package extraction_test

import (
	"bytes"
	"io"
	"net/http"
	"net/netip"
	"reflect"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
)

// The cover of a reel without video, read in place of its frames (RG-107, reel-images design D3).
// The scenarios of the specification run through the analysis, in internal/httpapi.

const coverA = "https://scontent.example.com/v/a.jpg"

// cover asks for the page of reelA, then for its cover, and returns its bytes.
func cover(t *testing.T, r *extraction.ReelReader) ([]byte, error) {
	t.Helper()
	found, err := r.Page(t.Context(), postA)
	if err == nil {
		t.Fatal("the page gives a video")
	}
	if !found.HasCover() {
		return nil, err
	}
	file, err := r.Cover(t.Context(), found)
	if err != nil {
		return nil, err
	}
	defer func() { _ = file.Close() }()
	return io.ReadAll(file)
}

func TestReelCover(t *testing.T) {
	t.Parallel()
	picture := bytes.Repeat([]byte("fictional cover "), 500)

	for _, c := range []struct {
		name string
		reel pagestest.Reel
		want extraction.ReelError
	}{
		{"a reel blocked by copyright", pagestest.Reel{ID: reelA, Seconds: 12, Blocked: true, CoverURL: coverA + "?stp=1"}, extraction.ReelError{Outcome: "no_video", Reason: "page_copyright", Status: 200}},
		{"a post of a photo", pagestest.Reel{ID: reelA, Caption: "c", CoverURL: coverA + "?stp=1"}, extraction.ReelError{Outcome: "no_video", Reason: "page_not_video", Status: 200}},
	} {
		t.Run("the cover of "+c.name+" is downloaded, under the policy of the video", func(t *testing.T) {
			w := newWeb(t)
			w.embed(c.reel)
			w.page(coverA, "image/jpeg", picture)
			r, _ := reelReader(t, w)
			found, err := r.Page(t.Context(), postA)
			wantNoVideo(t, err, c.want)
			if !found.HasCover() {
				t.Fatal("no cover")
			}
			file, err := r.Cover(t.Context(), found)
			if err != nil {
				t.Fatalf("Cover: %v", err)
			}
			defer func() { _ = file.Close() }()
			if got, err := io.ReadAll(file); err != nil || !bytes.Equal(got, picture) {
				t.Fatalf("cover of %d bytes, %v", len(got), err)
			}
			if want := []string{embedAsked, "scontent.example.com/v/a.jpg?stp=1"}; !reflect.DeepEqual(w.requested(), want) {
				t.Errorf("asked %v, want %v", w.requested(), want)
			}
			if h := w.headersOf(coverA); h.Get("Cookie") != "" || h.Get("Referer") != "" || h.Get("User-Agent") != "Hippo/test (personal read-later)" {
				t.Errorf("headers %v", h)
			}
		})
	}

	for _, c := range []struct {
		name string
		reel pagestest.Reel
	}{
		{"without display_url", pagestest.Reel{ID: reelA, Seconds: 12, Blocked: true, NoCover: true}},
		{"in http", pagestest.Reel{ID: reelA, Seconds: 12, Blocked: true, CoverURL: "http://scontent.example.com/v/a.jpg"}},
		{"of a file", pagestest.Reel{ID: reelA, Seconds: 12, Blocked: true, CoverURL: "file:///etc/hosts"}},
		{"of a reel with a video", pagestest.Reel{ID: reelA, Seconds: 12, VideoURL: reelVideoA}},
	} {
		t.Run("no cover is given "+c.name, func(t *testing.T) {
			w := newWeb(t)
			w.embed(c.reel)
			r, _ := reelReader(t, w)
			if found, _ := r.Page(t.Context(), postA); found.HasCover() {
				t.Error("a cover")
			}
		})
	}

	t.Run("a page without video and no reason gives no cover: the video may come back", func(t *testing.T) {
		w := newWeb(t)
		media := pagestest.ReelMedia(pagestest.Reel{ID: reelA, Seconds: 12, VideoURL: reelVideoA, CoverURL: coverA})
		delete(media, "video_url")
		w.page(embedA, "text/html; charset=utf-8", mediaPage(media))
		r, _ := reelReader(t, w)
		if found, _ := r.Page(t.Context(), postA); found.HasCover() {
			t.Error("a cover")
		}
	})

	t.Run("A local address is never asked for a cover", func(t *testing.T) {
		w, home := newWeb(t), newWeb(t)
		policy := func(addr netip.AddrPort) bool { return addr != home.addr && testPolicy(addr) }
		w.embed(pagestest.Reel{ID: reelA, Seconds: 12, Blocked: true, CoverURL: "https://" + home.addr.String() + "/a.jpg"})
		r, _ := reelReader(t, w, func(o *extraction.ReelReaderOptions) { o.Policy = policy })
		_, err := cover(t, r)
		wantNoVideo(t, err, extraction.ReelError{Outcome: "unavailable", Reason: "cover_blocked"})
		if n := home.conns.Load(); n != 0 {
			t.Errorf("%d connections to the local address", n)
		}
	})

	redirect := func(to string) http.HandlerFunc {
		return func(rw http.ResponseWriter, r *http.Request) { http.Redirect(rw, r, to, http.StatusFound) }
	}
	for _, c := range []struct {
		name    string
		handler http.HandlerFunc
		want    extraction.ReelError
	}{
		{"redirected to http", redirect("http://cdn.example.com/a.jpg"), extraction.ReelError{Outcome: "unavailable", Reason: "cover_unreachable"}},
		{"refused", func(rw http.ResponseWriter, _ *http.Request) { rw.WriteHeader(http.StatusForbidden) }, extraction.ReelError{Outcome: "unavailable", Reason: "cover_status", Status: 403}},
		{"over 8 MiB", func(rw http.ResponseWriter, _ *http.Request) {
			rw.Header().Set("Content-Length", "9000000")
			rw.WriteHeader(http.StatusOK)
		}, extraction.ReelError{Outcome: "too_large", Reason: "cover_too_large", Status: 200}},
	} {
		t.Run("a cover "+c.name+" is not read", func(t *testing.T) {
			w := newWeb(t)
			w.embed(pagestest.Reel{ID: reelA, Seconds: 12, Blocked: true, CoverURL: coverA})
			w.handle(coverA, c.handler)
			w.page("http://cdn.example.com/a.jpg", "image/jpeg", picture)
			r, _ := reelReader(t, w)
			_, err := cover(t, r)
			wantNoVideo(t, err, c.want)
			if n := w.requestsTo("http://cdn.example.com/a.jpg"); n != 0 {
				t.Errorf("%d requests in http", n)
			}
		})
	}

	t.Run("the zero cover is none", func(t *testing.T) {
		r, _ := reelReader(t, newWeb(t))
		_, err := r.Cover(t.Context(), extraction.ReelVideo{})
		wantNoVideo(t, err, extraction.ReelError{Outcome: "unavailable", Reason: "page_no_cover_address"})
	})
}

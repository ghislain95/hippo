package httpapi_test

import (
	"bytes"
	"context"
	"net/http"
	"net/netip"
	"net/url"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/framegrab/framegrabtest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// What leaves the NAS for the screen of a reel, and the mandatory test of RG-12 for it (reel-images
// design D5): no byte of a private reel reaches Instagram, the transcription service nor Anthropic,
// by any path.

// wantCleanJPEG checks that data is a JPEG without metadata segment: no EXIF nor XMP (APP1 to APP15),
// no comment (COM).
func wantCleanJPEG(t *testing.T, data []byte) {
	t.Helper()
	if len(data) < 4 || data[0] != 0xFF || data[1] != 0xD8 {
		t.Fatal("not a JPEG")
	}
	for i := 2; i+4 <= len(data) && data[i] == 0xFF; {
		marker := data[i+1]
		if marker == 0xDA { // the scan: the segments are over
			return
		}
		if marker == 0xFE || (marker >= 0xE1 && marker <= 0xEF) {
			t.Errorf("a metadata segment 0xFF%X", marker)
		}
		i += 2 + int(data[i+2])<<8 + int(data[i+3])
	}
}

// withExif is the JPEG b with an EXIF segment that holds marker, right after its start.
func withExif(b []byte, marker string) []byte {
	payload := append([]byte("Exif\x00\x00"), marker...)
	segment := []byte{0xFF, 0xE1, byte((len(payload) + 2) >> 8), byte(len(payload) + 2)}
	out := append([]byte{}, b[:2]...)
	out = append(out, segment...)
	out = append(out, payload...)
	return append(out, b[2:]...)
}

func TestOnlyPicturesMadeByHippoLeave(t *testing.T) {
	t.Parallel()

	t.Run("Nothing goes with the pictures", func(t *testing.T) {
		const (
			caption = "Légende du héron tigré"
			note    = "Ma note sur le héron"
		)
		f := newReelFixture(t)
		f.serve(1, screenReel(t, 1, "short-12s.mp4"))
		address := addressOf(1) + "?igsh=TRACKING123&utm_source=ig"
		in := linkTo(address)
		in.UserNote = ptrTo(note)
		captured, _, err := f.store.CaptureItem(t.Context(), f.userID, in, nil)
		if err != nil {
			t.Fatal(err)
		}
		text := caption
		if written, err := f.store.WriteExtraction(t.Context(), f.userID, captured.ID, store.Extraction{Mode: "full", ContentText: &text}); err != nil || !written {
			t.Fatalf("WriteExtraction = %t, %v", written, err)
		}
		f.lookedAt(t, captured.ID)
		calls := f.screen.received()
		if len(calls) == 0 {
			t.Fatal("no screen call")
		}
		sent := f.screen.bytes()
		for _, secret := range []string{caption, spoken, note, "TRACKING123", "utm_source", reelName(1), "instagram", captured.ID, f.userID, "example.user", "héron"} {
			if bytes.Contains(sent, []byte(secret)) {
				t.Errorf("a screen call holds %q", secret)
			}
		}
		for _, call := range calls {
			if call.thinking != "disabled" {
				t.Errorf("a %s call with the thinking %q", call.step, call.thinking)
			}
		}
	})

	t.Run("The pictures sent carry no metadata", func(t *testing.T) {
		f := newReelFixture(t)
		video, markers := framegrabtest.WithMarkers(t, framegrabtest.Fixture(t, "short-12s.mp4"))
		const coverMarker = "HIPPO-COVER-EXIF-MARKER"
		f.lookedAt(t, f.stored(t, 1, reel{caption: captionOf(1), file: video}))
		cover := f.stored(t, 2, reel{caption: captionOf(2), page: coverPage(2, "https://"+coverAddress(2), true)})
		f.serveCover(2, withExif(framegrabtest.Fixture(t, "cover.jpg"), coverMarker))
		f.lookedAt(t, cover)
		f.wantScreen(t, store.ScreenCover, cover)
		calls := f.screen.received()
		if len(calls) != 2 {
			t.Fatalf("calls %v, want two readings", f.screen.steps())
		}
		for _, call := range calls {
			for _, image := range call.images {
				wantCleanJPEG(t, image)
			}
		}
		for _, marker := range append(markers, coverMarker) {
			if bytes.Contains(f.screen.bytes(), []byte(marker)) {
				t.Errorf("the screen calls hold the marker %q", marker)
			}
		}
	})

	t.Run("The video is never sent", func(t *testing.T) {
		f := newReelFixture(t)
		video, markers := framegrabtest.WithMarkers(t, framegrabtest.Fixture(t, "short-12s.mp4"))
		f.lookedAt(t, f.stored(t, 1, reel{caption: captionOf(1), file: video}))
		if sent := append(f.screen.bytes(), f.toTheAI()...); bytes.Contains(sent, []byte(markers[1])) {
			t.Error("a request holds the image packets of the video")
		}
		for _, call := range f.screen.received() {
			for _, image := range call.images {
				if bytes.Contains(image, []byte(markers[1])) || bytes.Contains(image, []byte(markers[0])) {
					t.Error("a picture holds a marker of the video")
				}
			}
		}
	})

	t.Run("A local address is never asked for a cover", func(t *testing.T) {
		home, requests := plainServer(t)
		local := &url.URL{Scheme: "https", Host: home.Host, Path: "/c.jpg"}
		f := newReelFixture(t, func(b *voiceBounds) { b.local = netip.MustParseAddrPort(home.Host) })
		ids := []string{
			f.stored(t, 1, reel{caption: captionOf(1), page: coverPage(1, local.String(), true)}),
			f.stored(t, 2, reel{caption: captionOf(2), page: coverPage(2, "https://"+coverAddress(2), true)}),
		}
		f.web.handle(coverAddress(2), func(rw http.ResponseWriter, r *http.Request) {
			http.Redirect(rw, r, "http://"+home.Host+"/c.jpg", http.StatusFound)
		})
		for _, id := range ids {
			f.lookedAt(t, id)
		}
		if n := requests(); n != 0 {
			t.Errorf("%d requests to the local address", n)
		}
		f.wantScreen(t, store.ScreenUnavailable, ids...)
		f.screen.wantSteps(t)
	})
}

func TestPrivateReelIsNeverLookedAt(t *testing.T) {
	t.Parallel()

	t.Run("A private reel sends no byte to anyone", func(t *testing.T) {
		f := newReelFixture(t)
		var ids []string
		for n := 1; n <= 3; n++ {
			f.serve(n, reel{caption: "Héron lanterne numéro " + reelName(n), file: framegrabtest.Fixture(t, "short-12s.mp4")})
			_, captured := capturedItem(t, f.capture(t, testToken, `{"url": "`+addressOf(n)+`", "is_private": true}`), http.StatusCreated)
			ids = append(ids, captured["id"].(string))
		}
		f.web.handle("blog.example.com/post", htmlAnswer([]byte("<!doctype html><html><head><title>Un article public</title></head><body><p>Bref.</p></body></html>")))
		_, page := capturedItem(t, f.capture(t, testToken, `{"url": "https://blog.example.com/post"}`), http.StatusCreated)
		public, _ := page["id"].(string)
		f.extractAll(t, f.web, "www.instagram.com", "blog.example.com")
		// The second one was analysed before it was made private, the third one failed.
		if _, err := f.store.SetPrivate(t.Context(), f.userID, ids[1], false); err != nil {
			t.Fatal(err)
		}
		f.analyse(t, ids[1], "tip", tipFiche, "testing", "go")
		f.makePrivate(t, ids[1])()
		storetest.SetAnalysisState(t, f.dbPath, f.userID, ids[2], "failed", nil, 3)
		for i, status := range []string{"extracted", "analyzed", "failed"} {
			if item := f.storedItem(t, f.userID, ids[i]); item.Status != status || !item.IsPrivate {
				t.Fatalf("reel %d: %s, private %t; want it private and %s", i+1, item.Status, item.IsPrivate, status)
			}
		}
		asked := len(f.web.requests("")) // the extraction, for every link (RG-92)

		f.night(t)
		for _, id := range ids {
			assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemPrivateItem)
			assertProblemType(t, f.retry(t, testToken, id), http.StatusConflict, problemPrivateItem)
		}
		f.night(t)

		if got := f.web.requests(""); len(got) != asked {
			t.Errorf("asked after the extraction: %v", got[asked:])
		}
		f.wantSounds(t, 0)
		f.screen.wantSteps(t)
		f.wantBatch(t, public)
		received := append(f.toTheAI(), f.screen.bytes()...)
		for n, id := range ids {
			for _, secret := range []string{id, reelName(n + 1), addressOf(n + 1), "Héron lanterne", "instagram"} {
				if bytes.Contains(received, []byte(secret)) {
					t.Errorf("the AI received %q", secret)
				}
			}
		}
		f.wantScreen(t, "", ids...)
		if calls := storetest.ScreenCalls(t, f.dbPath, f.userID); len(calls) != 0 {
			t.Errorf("screen calls recorded: %+v", calls)
		}
	})

	t.Run("A reel made private before its video is not decoded", func(t *testing.T) {
		f := newReelFixture(t, func(b *voiceBounds) { b.noVoice = true })
		var private func()
		r := screenReel(t, 1, "short-12s.mp4")
		r.onPage = func() { private() }
		id := f.stored(t, 1, r)
		private = f.makePrivate(t, id)
		f.night(t)
		f.web.wantAsked(1, "embed")
		f.web.wantAsked(0, "scontent")
		f.screen.wantSteps(t)
		f.wantScreen(t, "", id)
	})

	t.Run("A reel made private during its transcription is not decoded", func(t *testing.T) {
		// The third reading of D5: nothing is decoded for a private reel.
		f := newReelFixture(t)
		id := f.stored(t, 1, screenReel(t, 1, "large-1080.mp4")) // pictures and a sound
		private := f.makePrivate(t, id)
		f.service.answers(func(rw http.ResponseWriter, r *http.Request) {
			private()
			hears(spoken, 60)(rw, r)
		})
		f.night(t)
		f.wantVoice(t, "read", id)
		if n := f.grabs.Load(); n != 0 {
			t.Errorf("the frames of a private reel were asked %d times", n)
		}
		f.screen.wantSteps(t)
		f.wantScreenCalls(t)
		f.wantScreen(t, "", id)
	})

	t.Run("A reel made private before its choice is not sent", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), file: hundredSeconds(t)})
		private := f.makePrivate(t, id)
		f.duringGrab = func(context.Context) (framegrab.Result, bool, error) {
			private()
			return framegrab.Result{}, false, nil
		}
		f.night(t)
		f.screen.wantSteps(t)
		f.wantScreenCalls(t)
		f.wantScreen(t, "", id)
	})

	t.Run("A reel made private between the choice and the reading is not read", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), file: hundredSeconds(t)})
		private := f.makePrivate(t, id)
		f.screen.during = func(_ context.Context, call sentScreen) {
			if call.step == store.ScreenChoose {
				private()
			}
		}
		f.night(t)
		f.screen.wantSteps(t, store.ScreenChoose)
		f.wantScreenCalls(t, choosingCost)
		f.wantScreen(t, "", id)
		if f.ai.Calls() != 0 {
			t.Errorf("%d calls to the AI", f.ai.Calls())
		}
	})

	t.Run("A reel made private before its cover is not asked", func(t *testing.T) {
		f := newReelFixture(t)
		var private func()
		id := f.stored(t, 1, reel{caption: captionOf(1), page: coverPage(1, "https://"+coverAddress(1), true), onPage: func() { private() }})
		f.serveCover(1, framegrabtest.Fixture(t, "cover.jpg"))
		private = f.makePrivate(t, id)
		f.night(t)
		f.web.wantAsked(0, ".jpg")
		f.screen.wantSteps(t)
		f.wantScreen(t, "", id)
	})

	t.Run("A reel made private during the reading keeps it and is not analysed", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, screenReel(t, 1, "short-12s.mp4"))
		private := f.makePrivate(t, id)
		f.screen.during = func(context.Context, sentScreen) { private() }
		assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemPrivateItem)
		f.wantScreen(t, store.ScreenRead, id)
		if item := f.storedItem(t, f.userID, id); !item.IsPrivate {
			t.Error("the reel is not private")
		}
		f.wantScreenCalls(t, readingCost)
		if f.ai.Calls() != 0 {
			t.Errorf("%d calls to the AI", f.ai.Calls())
		}
	})

	t.Run("A reel deleted during the reading keeps nothing", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), file: hundredSeconds(t)})
		f.screen.during = func(ctx context.Context, call sentScreen) {
			if call.step == store.ScreenRead {
				if _, err := f.store.DeleteItem(ctx, f.userID, id); err != nil {
					t.Errorf("DeleteItem: %v", err)
				}
			}
		}
		f.night(t)
		if held := storetest.Holding(t, f.dbPath, "brindle"); len(held) != 0 {
			t.Errorf("the screen text is in %v", held)
		}
		// « A screen call its item refuses still counts in the month ».
		f.wantSpent(t, choosingCost+readingCost)
		if f.ai.Calls() != 0 {
			t.Errorf("%d calls to the AI", f.ai.Calls())
		}
	})

	t.Run("A reel in link alone is never looked at", func(t *testing.T) {
		f := newReelFixture(t)
		f.serve(1, screenReel(t, 1, "short-12s.mp4"))
		in := linkTo(addressOf(1))
		in.Source = "rss"
		captured, _, err := f.store.CaptureItem(t.Context(), f.userID, in, nil)
		if err != nil {
			t.Fatal(err)
		}
		if written, err := f.store.WriteExtraction(t.Context(), f.userID, captured.ID, store.Extraction{Mode: "fallback", LinkOnly: true}); err != nil || !written {
			t.Fatalf("WriteExtraction = %t, %v", written, err)
		}
		f.night(t)
		if resp := f.analyzeNow(t, testToken, captured.ID); resp.StatusCode != http.StatusConflict {
			t.Errorf("analysed now: %d, want 409", resp.StatusCode)
		}
		f.web.wantAsked(0, "")
		f.screen.wantSteps(t)
		f.wantScreen(t, "", captured.ID)
	})
}

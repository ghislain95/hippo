package httpapi_test

import (
	"bytes"
	"net/http"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestPrivateReelIsNeverListenedTo is the mandatory test of RG-12 for the voice (docs/dev/testing.md):
// every scenario of « A private item is never listened to », from the capture to the three services.
func TestPrivateReelIsNeverListenedTo(t *testing.T) {
	t.Parallel()
	t.Run("A private reel sends no byte to anyone", func(t *testing.T) {
		f := newReelFixture(t)
		var ids []string
		for n := 1; n <= 3; n++ {
			f.serve(n, reel{caption: "Héron lanterne numéro " + reelName(n)})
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

		if got := f.web.requests(""); len(got) != asked {
			t.Errorf("asked after the extraction: %v", got[asked:])
		}
		f.wantSounds(t, 0)
		f.wantBatch(t, public)
		received := f.toTheAI()
		for n, id := range ids {
			for _, secret := range []string{id, reelName(n + 1), addressOf(n + 1), "Héron lanterne", "instagram"} {
				if bytes.Contains(received, []byte(secret)) {
					t.Errorf("the AI received %q", secret)
				}
			}
		}
		f.wantVoice(t, "", ids...)
	})

	t.Run("A reel made private before its page is not asked", func(t *testing.T) {
		f := newReelFixture(t)
		first := f.stored(t, 1, reel{caption: captionOf(1)})
		second := f.stored(t, 2, reel{caption: captionOf(2)})
		private := f.makePrivate(t, second)
		f.service.answers(func(rw http.ResponseWriter, r *http.Request) { // both are selected; the first one is heard
			private()
			hears(spoken, 60)(rw, r)
		})
		f.night(t)
		f.web.wantAsked(0, reelName(2))
		f.wantSounds(t, 1)
		f.wantBatch(t, first)
		f.wantVoice(t, "", second)
	})

	t.Run("A reel made private before its video is not downloaded", func(t *testing.T) {
		f := newReelFixture(t)
		var private func()
		id := f.stored(t, 1, reel{caption: captionOf(1), onPage: func() { private() }})
		private = f.makePrivate(t, id)
		f.night(t)
		f.web.wantAsked(1, "embed")
		f.web.wantAsked(0, "scontent")
		f.wantSounds(t, 0)
		f.wantVoice(t, "", id)
		if f.ai.Calls() != 0 {
			t.Errorf("%d calls to the AI", f.ai.Calls())
		}
	})

	t.Run("A reel made private before its sound leaves is not sent", func(t *testing.T) {
		f := newReelFixture(t)
		var private func()
		id := f.stored(t, 1, reel{caption: captionOf(1), onVideo: func() { private() }})
		private = f.makePrivate(t, id)
		f.night(t)
		f.web.wantAsked(1, "scontent")
		f.wantSounds(t, 0)
		f.wantCalls(t)
		f.wantVoice(t, "", id)
		if f.ai.Calls() != 0 {
			t.Errorf("%d calls to the AI", f.ai.Calls())
		}
	})

	t.Run("A reel made private during the transcription keeps it and is not analysed", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		private := f.makePrivate(t, id)
		f.service.answers(func(rw http.ResponseWriter, r *http.Request) {
			private()
			hears(spoken, 60)(rw, r)
		})
		assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemPrivateItem)
		f.wantVoice(t, "read", id)
		f.wantCalls(t, 0.00385)
		if f.ai.Calls() != 0 {
			t.Errorf("%d calls to the AI", f.ai.Calls())
		}
	})

	t.Run("a reel made private while the service asks to wait is not sent again", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		private := f.makePrivate(t, id)
		f.service.answers(func(rw http.ResponseWriter, _ *http.Request) {
			private()
			rw.WriteHeader(http.StatusTooManyRequests)
		})
		f.night(t)
		f.wantSounds(t, 1)
		f.wantCalls(t, 0)
		f.wantVoice(t, "", id)
	})

	t.Run("A reel deleted during the transcription keeps nothing", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		f.service.answers(func(rw http.ResponseWriter, r *http.Request) {
			if _, err := f.store.DeleteItem(r.Context(), f.userID, id); err != nil {
				t.Errorf("DeleteItem: %v", err)
			}
			hears(spoken, 60)(rw, r)
		})
		f.night(t)
		if held := storetest.Holding(t, f.dbPath, "sarrasin"); len(held) != 0 {
			t.Errorf("the transcript is in %v", held)
		}
		f.wantSpent(t, 0.00385)
		if f.ai.Calls() != 0 {
			t.Errorf("%d calls to the AI", f.ai.Calls())
		}
	})

	t.Run("A reel in link alone is never listened to", func(t *testing.T) {
		f := newReelFixture(t)
		f.serve(1, reel{caption: captionOf(1)})
		in := linkTo(addressOf(1))
		in.Source = "rss"
		captured, _, err := f.store.CaptureItem(t.Context(), f.userID, in, nil)
		if err != nil {
			t.Fatal(err)
		}
		// What the extraction writes of a kept article whose site refuses the AI (RG-125).
		if written, err := f.store.WriteExtraction(t.Context(), f.userID, captured.ID, store.Extraction{Mode: "fallback", LinkOnly: true}); err != nil || !written {
			t.Fatalf("WriteExtraction = %t, %v", written, err)
		}
		f.night(t)
		if resp := f.analyzeNow(t, testToken, captured.ID); resp.StatusCode != http.StatusConflict {
			t.Errorf("analysed now: %d, want 409", resp.StatusCode)
		}
		f.web.wantAsked(0, "")
		f.wantSounds(t, 0)
		if f.ai.Calls() != 0 || strings.Contains(f.logs.String(), "reel voice") {
			t.Errorf("%d calls to the AI, or a listening", f.ai.Calls())
		}
		f.wantVoice(t, "", captured.ID)
	})
}

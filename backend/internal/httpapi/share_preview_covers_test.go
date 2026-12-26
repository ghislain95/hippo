package httpapi_test

import (
	"bytes"
	"encoding/base64"
	"image"
	"image/jpeg"
	"net/http"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// What becomes of a shared preview behind the API: its cover (openspec/changes/link-preview/specs/item-covers)
// and the mandatory test of RG-12 for it (specs/item-analysis), from the capture to an AI service that keeps
// every byte, the worker, the copier, the pass and SQLite being real. One subtest per scenario, named after it.

// wantSquareCover checks that the item id has the cover that a copy of a square picture gives.
func (f *reelFixture) wantSquareCover(t *testing.T, id string) {
	t.Helper()
	cover, content := f.coverOf(t, id)
	config, err := jpeg.DecodeConfig(bytes.NewReader(content))
	if err != nil || config.Width != 800 || config.Height != 800 || len(content) > 300<<10 {
		t.Errorf("cover of %d × %d, %d bytes, %v; want a JPEG of 800 × 800 under 300 KiB", config.Width, config.Height, len(content), err)
	}
	if cover.Width != 800 || cover.Height != 800 {
		t.Errorf("cover answered as %d × %d, want 800 × 800", cover.Width, cover.Height)
	}
}

func TestCoverOfSharePreview(t *testing.T) {
	t.Parallel()

	t.Run("A post gets its cover from its preview", func(t *testing.T) {
		f := newReelFixture(t)
		w := f.startWorker(t, f.covers(), f.web, redditHost)
		settled := f.post(t, longRedditAddress(1))
		w.pass(t)
		if row := storetest.Cover(t, f.dbPath, f.userID, settled); row == nil || row.Outcome != store.CoverNone {
			t.Fatalf("cover %+v, want it settled without one: the test proves nothing", row)
		}
		queued := f.post(t, longRedditAddress(2)) // a short address would ask Reddit where it leads (RG-154)
		pictures := map[string][]byte{settled: imagetest.PNG(1024, 1024), queued: imagetest.JPEG(1024, 1024)}
		for id, picture := range pictures {
			f.previewed(t, id, picture)
		}
		w.pass(t)
		for id, picture := range pictures {
			f.wantSquareCover(t, id)
			if got := f.download(t, f.storedItem(t, f.userID, id).Assets[0].ID); !bytes.Equal(got, picture) {
				t.Errorf("%d bytes of the preview served, want its %d", len(got), len(picture))
			}
		}
		w.night(t)
		f.web.wantAsked(0, "")
	})

	t.Run("A stop leaves the cover of a preview to the night", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.extractedPost(t, longRedditAddress(1))
		f.previewed(t, id, imagetest.PNG(1024, 1024))
		covers := f.covers()
		copier := &heldCopier{CoverCopier: covers.Captured, begun: make(chan struct{}), release: make(chan struct{})}
		covers.Captured = copier
		stopped := f.startWorker(t, covers, f.web, redditHost)
		stopped.Wake()
		<-copier.begun
		stopped.stop()
		if row := storetest.Cover(t, f.dbPath, f.userID, id); row != nil {
			t.Fatalf("cover %+v written by a stop, want none", row)
		}
		f.startWorker(t, f.covers(), f.web, redditHost).night(t)
		f.wantSquareCover(t, id)
		f.web.wantAsked(0, "")
	})

	t.Run("The cover of a preview never goes to the AI", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.post(t, longRedditAddress(1))
		f.previewed(t, id, imagetest.PNG(1024, 1024))
		f.extractAll(t, f.web, redditHost)
		cover, content := f.coverOf(t, id)

		f.night(t)
		f.wantBatch(t, id)
		if sizes := sizesIn(t, f.batchRequest(t, id)); !slices.Equal(sizes, []image.Point{{X: 1024, Y: 1024}}) {
			t.Errorf("images of %v sent, want the preview alone, of 1024 × 1024", sizes)
		}
		received := f.toTheAI()
		for what, secret := range map[string][]byte{
			"id": []byte(cover.ID), "file": content, "file in base64": []byte(base64.StdEncoding.EncodeToString(content)),
		} {
			if bytes.Contains(received, secret) {
				t.Errorf("the AI received the %s of the cover", what)
			}
		}
	})
}

func TestPrivateSharePreview(t *testing.T) {
	t.Parallel()

	t.Run("A preview made private is never sent", func(t *testing.T) {
		f := newReelFixture(t)
		private, public := f.post(t, longRedditAddress(1)), f.post(t, longRedditAddress(2))
		// The two pictures have sizes of their own: the copy made for the AI has not the bytes of its file.
		f.previewed(t, private, imagetest.PNG(1000, 700))
		f.previewed(t, public, imagetest.PNG(1024, 1024))
		f.extractAll(t, f.web, redditHost)
		f.patchOK(t, private, `{"is_private": true}`)

		f.night(t)
		f.wantBatch(t, public)
		if sizes := sizesIn(t, f.batchRequest(t, public)); !slices.Equal(sizes, []image.Point{{X: 1024, Y: 1024}}) {
			t.Errorf("images of %v sent, want the public picture alone", sizes)
		}
		f.script(f.validAnswer(t, newTipFiche)) // an immediate analysis would be answered
		assertProblemType(t, f.analyzeNow(t, testToken, private), http.StatusConflict, problemPrivateItem)
		if n := f.ai.Messages(); n != 0 {
			t.Errorf("%d immediate calls, want none", n)
		}
		received, item := f.toTheAI(), f.storedItem(t, f.userID, private)
		if len(item.Assets) != 1 {
			t.Fatalf("assets %+v, want the preview: the test proves nothing", item.Assets)
		}
		for what, secret := range map[string]string{"item": private, "picture": item.Assets[0].ID, "address": longRedditAddress(1)} {
			if bytes.Contains(received, []byte(secret)) {
				t.Errorf("the AI received the %s of the private post", what)
			}
		}
	})
}

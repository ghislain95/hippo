package extraction_test

import (
	"bytes"
	"context"
	"os"
	"path/filepath"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// sharePreview adds picture to the owner's item id as its shared preview; a running worker is woken.
func (h *harness) sharePreview(id string, picture []byte) {
	h.t.Helper()
	image := fileImage{bytes.NewReader(picture), h.covers.Path, picture}
	if err := h.capture.AddSharePreview(context.Background(), h.owner, id, image); err != nil {
		h.t.Fatalf("AddSharePreview: %v", err)
	}
}

// TestCoverOfASharedPreview checks how the worker makes the covers of the previews (link-preview design D5);
// the scenarios of item-covers run through the API (internal/httpapi, TestCoverOfSharePreview).
func TestCoverOfASharedPreview(t *testing.T) {
	t.Parallel()

	t.Run("a preview wakes the worker, which makes its cover at once", func(t *testing.T) {
		h := newHarness(t)
		h.start()
		id := h.captureLink(redditLong, false).ID
		h.waitPass()
		h.wantNoCover(id, store.CoverNone) // final without a preview
		picture := imagetest.PNG(1024, 1024)
		h.sharePreview(id, picture)
		h.waitPass()
		h.wantCover(id, 800, 800)
		h.wantAsCaptured(id, picture)
		h.wantNothingAsked()
		h.wantEmptyTemp()
	})

	t.Run("an outage of the network does not hold it back", func(t *testing.T) {
		h := newHarness(t)
		h.web.failDNS.Store(true)
		id := h.already(redditLong)
		h.sharePreview(id, imagetest.PNG(300, 200))
		waiting := h.pending(h.owner, "https://blog.example.com/a", false)
		h.start()
		if status := h.item(h.owner, waiting).Status; status != "queued" {
			t.Fatalf("the link is %s, want queued by the outage: the test proves nothing", status)
		}
		h.wantCover(id, 300, 200)
	})

	t.Run("a copy that the NAS prevented is left to the night", func(t *testing.T) {
		h := newHarness(t)
		id, picture := h.already(redditLong), imagetest.PNG(300, 200)
		h.sharePreview(id, picture)
		path := h.item(h.owner, id).Assets[0].Path
		if err := os.Remove(filepath.Join(h.covers.Path, filepath.FromSlash(path))); err != nil {
			t.Fatal(err)
		}
		h.start()
		h.wantNoCover(id, store.CoverLater)
		if err := (fileImage{folder: h.covers.Path, content: picture}).Commit(path); err != nil {
			t.Fatal(err)
		}
		h.captureLink("https://www.reddit.com/r/example/comments/zz9/another_lantern/", false) // asks nothing
		h.waitPass()
		h.wantNoCover(id, store.CoverLater) // a pass tries once: a broken disk is not tried at every capture
		h.night()
		h.wantCover(id, 300, 200)
		h.wantNothingAsked()
	})

	t.Run("a pass tries each preview once when the store takes nothing", func(t *testing.T) {
		h := newHarness(t)
		first, second := h.already(redditLong), h.already("https://www.reddit.com/r/example/comments/zz9/another_lantern/")
		for _, id := range []string{first, second} {
			h.sharePreview(id, imagetest.PNG(300, 200))
		}
		allow := storetest.RefuseCovers(t, h.dbPath, "", "")
		h.start() // without end if the pass came back to the same preview
		if n := len(h.photos.copies()); n != 2 {
			t.Errorf("%d copies, want one per preview", n)
		}
		allow()
		h.captureLink("https://www.reddit.com/r/example/comments/zz8/a_third_lantern/", false) // asks nothing
		h.waitPass()
		for _, id := range []string{first, second} {
			h.wantCover(id, 300, 200)
		}
	})
}

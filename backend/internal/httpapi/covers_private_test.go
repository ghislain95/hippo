package httpapi_test

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"image"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
	"github.com/ghislain95/hippo/backend/internal/framegrab/framegrabtest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The mandatory test of RG-12 and RG-147 for the covers (item-covers, « No cover ever reaches an AI »),
// from the capture to the AI services: the real API, extraction worker with its covers, nightly pass and
// immediate analysis. One subtest per scenario, named after it.

// illustratedPage serves on the web of f a page at address that declares the image at picture.
func (f *reelFixture) illustratedPage(address, text, picture string, image []byte) {
	f.web.handle(address, htmlAnswer([]byte(`<!doctype html><html><head><title>`+text+`</title><meta property="og:image" content="https://`+picture+
		`"></head><body><p>`+text+`</p></body></html>`)))
	f.web.handle(picture, func(rw http.ResponseWriter, _ *http.Request) {
		rw.Header().Set("Content-Type", "image/jpeg")
		_, _ = rw.Write(image)
	})
}

// coverOf is the cover of the item id and the bytes of its file.
func (f *reelFixture) coverOf(t *testing.T, id string) (*store.Cover, []byte) {
	t.Helper()
	item := f.storedItem(t, f.userID, id)
	if item.Cover == nil {
		t.Fatalf("the item %s has no cover: the test proves nothing", id)
	}
	// The images of an item are what an analysis may send: a cover is never one of them, and a link has none.
	for _, asset := range item.Assets {
		if item.Kind != "image" || asset.ID == item.Cover.ID {
			t.Errorf("the cover of %s is among its images", id)
		}
	}
	row := storetest.Cover(t, f.dbPath, f.userID, id)
	content, err := os.ReadFile(filepath.Join(f.assetsDir, filepath.FromSlash(row.Path)))
	if err != nil {
		t.Fatal(err)
	}
	return item.Cover, content
}

// sizesIn are the sizes of the images of the messages of params, a request to the AI.
func sizesIn(t *testing.T, params []byte) (sizes []image.Point) {
	t.Helper()
	var request struct {
		Messages []struct {
			Content []struct {
				Type   string `json:"type"`
				Source struct {
					Data []byte `json:"data"`
				} `json:"source"`
			} `json:"content"`
		} `json:"messages"`
	}
	if err := json.Unmarshal(params, &request); err != nil || len(request.Messages) == 0 {
		t.Fatalf("request without message: %v", err)
	}
	for _, message := range request.Messages {
		for _, block := range message.Content {
			if block.Type != "image" {
				continue
			}
			config, _, err := image.DecodeConfig(bytes.NewReader(block.Source.Data))
			if err != nil {
				t.Fatalf("the image sent is not one: %v", err)
			}
			sizes = append(sizes, image.Pt(config.Width, config.Height))
		}
	}
	return sizes
}

func TestNoCoverEverReachesAnAI(t *testing.T) {
	t.Parallel()

	const (
		pagePicture    = "img.example.com/couverture-publique.jpg"
		privatePicture = "img.example.com/couverture-secrete.jpg"
	)

	t.Run("No cover in what the AI receives", func(t *testing.T) {
		f := newReelFixture(t)
		f.illustratedPage("blog.example.com/post", "Un article public", pagePicture, imagetest.JPEG(900, 600))
		f.illustratedPage("blog.example.com/secret", "Un article secret", privatePicture, imagetest.JPEG(640, 480))
		reelPage := pagestest.ReelPage(pagestest.Reel{
			ID: reelName(1), Caption: captionOf(1), Seconds: 12,
			VideoURL: "https://" + videoAddress(1), CoverURL: "https://" + coverAddress(1),
		})
		f.serve(1, reel{file: framegrabtest.Fixture(t, "short-12s.mp4"), page: htmlAnswer(reelPage)})
		f.serveCover(1, imagetest.JPEG(720, 960))
		captured := func(body string) string {
			_, item := capturedItem(t, f.capture(t, testToken, body), http.StatusCreated)
			return item["id"].(string)
		}
		page, public := captured(`{"url": "https://blog.example.com/post"}`), captured(`{"url": "`+addressOf(1)+`"}`)
		private := captured(`{"url": "https://blog.example.com/secret", "is_private": true}`)
		f.extractAll(t, f.web, "www.instagram.com", "*.example.com")

		f.night(t)
		f.wantBatch(t, page, public)
		f.wantScreen(t, store.ScreenRead, public)
		storetest.SetAnalysisState(t, f.dbPath, f.userID, page, "failed", nil, 3) // whatever became of its batch
		f.analysed(t, page)
		if f.ai.Messages() != 1 {
			t.Fatalf("%d immediate analyses, want one", f.ai.Messages())
		}

		analysed, looked := f.toTheAI(), f.screen.bytes()
		if !bytes.Contains(analysed, []byte("Un article public")) || len(looked) == 0 {
			t.Fatal("the AI received neither the page nor the reel: the test proves nothing")
		}
		// None of the three items has an image of its own: an image here could only be a cover, whose copy
		// for the AI would not have the bytes of its file.
		if bytes.Contains(analysed, []byte(`"type":"image"`)) {
			t.Error("an analysis holds an image")
		}
		// A cover that joined the frames of the video would be one image more.
		images := 0
		for _, call := range f.screen.received() {
			images += len(call.images)
		}
		if images != 12 {
			t.Errorf("the screen service received %d images, want the 12 frames of the video alone", images)
		}
		received := append(append(analysed, looked...), bytes.Join(f.service.sounds(), nil)...)
		for name, id := range map[string]string{"page": page, "reel": public, "private link": private} {
			cover, content := f.coverOf(t, id)
			for what, secret := range map[string][]byte{
				"id": []byte(cover.ID), "file": content, "file in base64": []byte(base64.StdEncoding.EncodeToString(content)),
			} {
				if bytes.Contains(received, secret) {
					t.Errorf("an AI service received the %s of the cover of the %s", what, name)
				}
			}
		}
		for _, secret := range []string{pagePicture, "couverture", coverAddress(1), private, "blog.example.com/secret", "Un article secret"} {
			if bytes.Contains(received, []byte(secret)) {
				t.Errorf("an AI service received %q", secret)
			}
		}
	})

	t.Run("The analysis of a captured image does not hold its cover", func(t *testing.T) {
		f := newReelFixture(t)
		public, _ := f.pictured(t, imagetest.JPEG(2000, 1500))
		private, _ := f.pictured(t, imagetest.JPEG(1200, 1600), field("is_private", "true"))
		f.extractAll(t, f.web, "www.instagram.com", "*.example.com")

		f.night(t)
		f.wantBatch(t, public)
		storetest.SetAnalysisState(t, f.dbPath, f.userID, public, "failed", nil, 3) // whatever became of its batch
		f.analysed(t, public)

		var batch struct {
			Requests []struct {
				Params json.RawMessage `json:"params"`
			} `json:"requests"`
		}
		if err := json.Unmarshal(f.ai.Bodies()[0].Raw, &batch); err != nil || len(batch.Requests) != 1 {
			t.Fatalf("%d requests in the batch, %v; want one", len(batch.Requests), err)
		}
		if f.ai.Messages() != 1 {
			t.Fatalf("%d immediate analyses, want one", f.ai.Messages())
		}
		received := f.toTheAI()
		for name, params := range map[string][]byte{"batch": batch.Requests[0].Params, "immediate analysis": f.ai.MessageBodies()[0]} {
			// The copy made for the AI, which a cover of 800 pixels cannot give.
			if sizes := sizesIn(t, params); !slices.Equal(sizes, []image.Point{{X: 1568, Y: 1176}}) {
				t.Errorf("%s: images of %v sent, want one of 1568 × 1176", name, sizes)
			}
		}
		for name, id := range map[string]string{"public image": public, "private image": private} {
			cover, content := f.coverOf(t, id)
			for what, secret := range map[string][]byte{
				"id": []byte(cover.ID), "file": content, "file in base64": []byte(base64.StdEncoding.EncodeToString(content)),
			} {
				if bytes.Contains(received, secret) {
					t.Errorf("the AI received the %s of the cover of the %s", what, name)
				}
			}
		}
		if bytes.Contains(received, []byte(private)) {
			t.Error("the AI received the private image")
		}
	})

	t.Run("A private image has its cover", func(t *testing.T) {
		f := newReelFixture(t)
		id, _ := f.pictured(t, imagetest.JPEG(640, 480), field("is_private", "true"))
		f.extractAll(t, f.web, "www.instagram.com", "*.example.com")
		f.night(t)

		cover, content := f.coverOf(t, id)
		if got := f.download(t, cover.ID); !bytes.Equal(got, content) {
			t.Errorf("the owner gets %d bytes, want the %d of the cover", len(got), len(content))
		}
		assertNoImage(t, f.get(t, "/api/assets/"+cover.ID, otherToken))
		if n := f.ai.Calls(); n != 0 {
			t.Errorf("%d calls to the AI, want none", n)
		}
		f.screen.wantSteps(t)
		f.wantSounds(t, 0)
	})

	t.Run("A private link has its cover", func(t *testing.T) {
		f := newReelFixture(t)
		f.illustratedPage("blog.example.com/secret", "Un article secret", privatePicture, imagetest.JPEG(640, 480))
		_, item := capturedItem(t, f.capture(t, testToken, `{"url": "https://blog.example.com/secret", "is_private": true}`), http.StatusCreated)
		id, _ := item["id"].(string)
		f.extractAll(t, f.web, "www.instagram.com", "*.example.com")
		f.night(t)

		cover, content := f.coverOf(t, id)
		resp := f.get(t, "/api/assets/"+cover.ID, testToken)
		defer func() { _ = resp.Body.Close() }()
		if got, err := io.ReadAll(resp.Body); err != nil || resp.StatusCode != http.StatusOK || !bytes.Equal(got, content) {
			t.Errorf("the owner gets %d and %d bytes, %v; want the %d of the cover", resp.StatusCode, len(got), err, len(content))
		}
		f.web.wantAsked(1, privatePicture)
		if n := f.ai.Calls(); n != 0 {
			t.Errorf("%d calls to the AI, want none", n)
		}
		f.screen.wantSteps(t)
		f.wantSounds(t, 0)
	})
}

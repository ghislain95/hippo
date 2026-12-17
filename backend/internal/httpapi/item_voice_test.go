package httpapi_test

import (
	"net/http"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
)

// The tests of this file read the sources of a reel through the API (RG-106, change reel-voice):
// one subtest per scenario of the deltas, named after it.

func TestReelSourcesDetail(t *testing.T) {
	t.Parallel()
	t.Run("An item never listened to has no sources", func(t *testing.T) {
		f := newFixture(t)
		_, image := capturedItem(t, f.captureImage(t, testToken, imagePart(imagetest.PNG(4, 4))), http.StatusCreated)
		_, reel := capturedItem(t, f.capture(t, testToken,
			`{"url": "https://www.instagram.com/reel/EEEEEEEEEE5/", "is_private": true}`), http.StatusCreated)
		for name, id := range map[string]string{
			"web page":     f.newLink(t, testToken, false),
			"note":         f.noteItem(t, "Arroser les plantes", false),
			"image":        image["id"].(string),
			"private reel": reel["id"].(string),
		} {
			raw, item := capturedItem(t, f.get(t, "/api/items/"+id, testToken), http.StatusOK)
			if sources, present := item["reel_sources"]; !present || sources != nil {
				t.Errorf("%s: reel_sources = %v, present %t; want null", name, sources, present)
			}
			wantItemSchema(t, raw)
		}
	})
}

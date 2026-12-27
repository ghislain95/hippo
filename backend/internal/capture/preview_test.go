package capture_test

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// TestTakesSharePreview reads the cases of testdata/reddit.json, which the share extension passes too: both
// must agree on what gets a preview (link-preview design D8).
func TestTakesSharePreview(t *testing.T) {
	raw, err := os.ReadFile("testdata/reddit.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Name string          `json:"name"`
		In   string          `json:"in"`
		Want json.RawMessage `json:"want"`
	}
	if err := json.Unmarshal(raw, &cases); err != nil || len(cases) == 0 {
		t.Fatalf("%d cases, %v", len(cases), err)
	}
	for _, tc := range cases {
		if got, want := capture.TakesSharePreview(tc.In), string(tc.Want) != "null"; got != want {
			t.Errorf("%s: TakesSharePreview(%s) = %t, want %t", tc.Name, tc.In, got, want)
		}
	}
	for _, address := range []string{"", "not an address", "ftp://www.reddit.com/r/example/comments/abc1/", "https:www.reddit.com/r/example/comments/abc1/"} {
		if capture.TakesSharePreview(address) {
			t.Errorf("TakesSharePreview(%q) = true, want false", address)
		}
	}
}

// TestAddSharePreview checks the file and the wake-up of a preview; the scenarios of its spec run through the
// API (internal/httpapi, TestSharePreview).
func TestAddSharePreview(t *testing.T) {
	const address = "https://www.reddit.com/r/example/comments/abc1/a_post/"
	post := func(t *testing.T, s imageService) string {
		t.Helper()
		result, err := s.service.Capture(t.Context(), s.userID, capture.Request{URL: ptr(address)})
		if err != nil {
			t.Fatal(err)
		}
		s.waker.calls.Store(0)
		return result.Item.ID
	}

	t.Run("a preview kept is on disk under the server's names, and wakes the worker once", func(t *testing.T) {
		s := newImageService(t)
		id := post(t, s)
		if err := s.service.AddSharePreview(t.Context(), s.userID, id, s.upload(t, imagetest.JPEG(8, 8))); err != nil {
			t.Fatal(err)
		}
		item, err := s.store.Item(t.Context(), s.userID, id)
		if err != nil || len(item.Assets) != 1 {
			t.Fatalf("assets %+v, %v; want one", item.Assets, err)
		}
		if asset := item.Assets[0]; asset.Path != s.userID+"/"+asset.ID+".jpg" || asset.MimeType != "image/jpeg" {
			t.Errorf("asset %+v, want a JPEG named after its identifiers", asset)
		}
		if got := s.files(t); len(got) != 1 || got[0] != item.Assets[0].Path {
			t.Errorf("files %v, want %s", got, item.Assets[0].Path)
		}
		if err := s.service.AddSharePreview(t.Context(), s.userID, id, s.upload(t, imagetest.PNG(8, 8))); err != nil {
			t.Errorf("a second preview: %v, want no error", err)
		}
		if got := s.files(t); len(got) != 1 {
			t.Errorf("files %v, want the first one", got)
		}
		if n := s.waker.calls.Load(); n != 1 {
			t.Errorf("%d wake-ups, want one: the second preview changed nothing", n)
		}
	})

	t.Run("a preview received whole is kept though the iPhone is gone", func(t *testing.T) {
		s := newImageService(t)
		id := post(t, s)
		gone, cancel := context.WithCancel(t.Context())
		cancel()
		if err := s.service.AddSharePreview(gone, s.userID, id, s.upload(t, imagetest.PNG(8, 8))); err != nil {
			t.Fatal(err)
		}
		if item, err := s.store.Item(t.Context(), s.userID, id); err != nil || len(item.Assets) != 1 {
			t.Errorf("assets %+v, %v; want one", item.Assets, err)
		}
		if n := s.waker.calls.Load(); n != 1 {
			t.Errorf("%d wake-ups, want one", n)
		}
	})

	t.Run("a preview refused leaves no file and wakes nothing", func(t *testing.T) {
		s := newImageService(t)
		id := post(t, s)
		for name, tc := range map[string]struct {
			id      string
			content []byte
			want    error
		}{
			"unsupported": {id, []byte("a text"), capture.ErrUnsupportedImage},
			"too large":   {id, imagetest.PNGOfSize(8, 8, capture.MaxImageSize+1), capture.ErrImageTooLarge},
			"unknown":     {"01JB8Z6Q4M1X2Y3Z4A5B6C7D99", imagetest.PNG(8, 8), store.ErrNotFound},
		} {
			if err := s.service.AddSharePreview(t.Context(), s.userID, tc.id, s.upload(t, tc.content)); !errors.Is(err, tc.want) {
				t.Errorf("%s: %v, want %v", name, err, tc.want)
			}
		}
		if got := s.files(t); len(got) != 0 {
			t.Errorf("files %v, want none", got)
		}
		if n := s.waker.calls.Load(); n != 0 {
			t.Errorf("%d wake-ups, want none", n)
		}
	})

	t.Run("a file that cannot be removed changes no answer, and the log names no path", func(t *testing.T) {
		s := newImageService(t)
		id := post(t, s)
		if err := s.service.AddSharePreview(t.Context(), s.userID, id, s.upload(t, imagetest.PNG(8, 8))); err != nil {
			t.Fatal(err)
		}
		image := &stuckImage{Image: s.upload(t, imagetest.PNG(8, 8))}
		if err := s.service.AddSharePreview(t.Context(), s.userID, id, image); err != nil {
			t.Errorf("a second preview whose file stays: %v, want no error", err)
		}
		logs := s.logs.String()
		if !strings.Contains(logs, "remove the file of a share preview not kept") {
			t.Errorf("logs %q, want the failure", logs)
		}
		if strings.Contains(logs, filepath.Base(image.rel)) || strings.Contains(logs, s.userID) {
			t.Errorf("a log line names the file:\n%s", logs)
		}
	})
}

// stuckImage is an image whose file cannot be removed; the error of a file system names it.
type stuckImage struct {
	capture.Image
	rel string
}

func (i *stuckImage) Commit(rel string) error {
	i.rel = rel
	return i.Image.Commit(rel)
}

func (i *stuckImage) Remove() error { return errors.New("remove " + i.rel) }

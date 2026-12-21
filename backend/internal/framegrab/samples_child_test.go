package framegrab

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/extraction"
)

// The bombs of samples go through the real child, under its guard (design D1): refused before the
// demuxer allocates, too_large, never memory nor a crash.
func TestChildRefusesSampleBombs(t *testing.T) {
	dir := t.TempDir()
	files, _, err := extraction.OpenTempDir(filepath.Join(dir, "tmp"))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = files.Close() }()
	limits := DefaultLimits()
	limits.Timeout = 0 // the constant: these tests are not about time
	grabber := NewGrabber([]string{os.Args[0], ChildCommand}, files, limits)
	all := defects(t, fixture(t, "short-12s.mp4"))
	for _, name := range []string{"a uniform stsz of 2^23 samples", "a 4-bit stz2"} {
		t.Run("a refused video gives its reason and no frame: "+name+", in the child", func(t *testing.T) {
			path := filepath.Join(dir, "bomb.mp4")
			if err := os.WriteFile(path, all[name], 0o600); err != nil {
				t.Fatal(err)
			}
			video, err := os.Open(path)
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = video.Close() }()
			res, err := grabber.Grab(context.Background(), video)
			if err != nil || res.Reason != ReasonTooLarge || len(res.Frames) != 0 {
				t.Errorf("Grab: %s with %d frames, %v; want too_large", res.Reason, len(res.Frames), err)
			}
			_ = res.Close()
		})
	}
}

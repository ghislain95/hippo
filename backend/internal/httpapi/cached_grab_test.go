package httpapi_test

import (
	"io"
	"os"
	"path/filepath"
	"reflect"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/framegrab/framegrabtest"
)

// The frames that the tests share are those of the real child, the first time as the next ones: a
// cache that gave something else would prove nothing (framegrabtest.RunCachedChild).
func TestCachedGrabIsTheRealOne(t *testing.T) {
	t.Parallel()
	files, _, err := extraction.OpenTempDir(filepath.Join(t.TempDir(), "tmp"))
	if err != nil {
		t.Fatal(err)
	}
	name := filepath.Join(t.TempDir(), "video.mp4")
	if err := os.WriteFile(name, framegrabtest.Fixture(t, "short-12s.mp4"), 0o600); err != nil {
		t.Fatal(err)
	}
	limits := framegrab.DefaultLimits()
	limits.Timeout, limits.SoftStop = 5*time.Minute, framegrab.MaxSoftStop
	type grab struct {
		frames          []framegrab.Frame
		seconds         float64
		width, height   int
		partial         bool
		frame, sheetsOf []string // the bytes of each picture
	}
	content := func(command []string) (all grab) {
		video, err := os.Open(name) //nolint:gosec // the file above
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = video.Close() }() // read only
		res, err := framegrab.NewGrabber(command, files, limits).Grab(t.Context(), video)
		if err != nil || res.Reason != framegrab.ReasonOK || len(res.Frames) == 0 || res.Sheets == 0 {
			t.Fatalf("%v: %q, %d frames, %d sheets, %v", command[1:], res.Reason, len(res.Frames), res.Sheets, err)
		}
		defer func() { _ = res.Close() }() // read only
		all = grab{frames: res.Frames, seconds: res.Seconds, width: res.Width, height: res.Height, partial: res.Partial}
		read := func(p framegrab.Picture, err error) string {
			if err != nil {
				t.Fatal(err)
			}
			b, err := io.ReadAll(p.Reader())
			if err != nil {
				t.Fatal(err)
			}
			return string(b)
		}
		for i := range res.Frames {
			all.frame = append(all.frame, read(res.Frame(i)))
		}
		for i := range res.Sheets {
			all.sheetsOf = append(all.sheetsOf, read(res.Sheet(i)))
		}
		return all
	}
	want := content(grabCommand(true))
	folder := t.TempDir() // of its own: another test may already have the frames of this video in grabbed
	kept := func() int {
		answers, err := filepath.Glob(filepath.Join(folder, "*.json"))
		if err != nil {
			t.Fatal(err)
		}
		return len(answers)
	}
	for n, try := range []string{"decoded", "copied"} {
		if kept() != n {
			t.Fatalf("%d answers kept before the grab %s, want %d", kept(), try, n)
		}
		got := content([]string{os.Args[0], framegrabtest.CachedChildCommand, folder})
		if !reflect.DeepEqual(got, want) {
			t.Errorf("the grab %s is not the one of the real child", try)
		}
	}
	if kept() != 1 {
		t.Errorf("%d answers kept, want the one of this video", kept())
	}
}

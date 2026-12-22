package framegrab_test

import (
	"bufio"
	"bytes"
	"context"
	"errors"
	"image"
	"image/jpeg"
	"io"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/framegrab"
)

// Modes of the test binary when a test runs it as a child, besides framegrab.ChildCommand.
const (
	hangChild     = "hang-child"     // says it started on the FIFO given, then never answers
	garbageChild  = "garbage-child"  // answers something that is not an answer
	liarChild     = "liar-child"     // answers ok with a frame and writes nothing
	overlapChild  = "overlap-child"  // writes two frames and answers that they share bytes
	outsideChild  = "outside-child"  // writes a frame and answers a place past it
	metadataChild = "metadata-child" // writes a JPEG with an EXIF segment as its frame
	greedyChild   = "greedy-child"   // writes two frames numbered by the same second
	crashChild    = "crash-child"    // exits with an unexpected code
	stillChild    = "still-child"    // a video of one picture that lasts no time: one frame at 0 s
	backwardChild = "backward-child" // a video that would last a negative time
)

// TestMain makes the test binary the child of the tests.
func TestMain(m *testing.M) {
	if len(os.Args) > 1 {
		runChildMode(os.Args[1], os.Args[2:])
	}
	os.Exit(m.Run())
}

// aJPEG is a picture as the child writes it, of w × h.
func aJPEG(w, h int) []byte {
	var b bytes.Buffer
	_ = jpeg.Encode(&b, image.NewRGBA(image.Rect(0, 0, w, h)), &jpeg.Options{Quality: 85})
	return b.Bytes()
}

// runChildMode runs the test binary as the child of mode; it returns only for an unknown mode.
// syscall.Exit, not os.Exit: under -race, a test binary that exits with 0 through os.Exit waits
// a second for the race detector.
func runChildMode(mode string, args []string) {
	answer := func(line string) {
		_, _ = os.Stdout.WriteString(line + "\n")
		syscall.Exit(0)
	}
	write := func(descriptor uintptr, b ...[]byte) {
		f := os.NewFile(descriptor, "out")
		for _, part := range b {
			_, _ = f.Write(part)
		}
		_ = f.Close()
	}
	frame, sheet := aJPEG(72, 128), aJPEG(framegrab.SheetWidth, framegrab.SheetHeight)
	size := func(b []byte) string { return itoa(len(b)) }
	switch mode {
	case framegrab.ChildCommand:
		syscall.Exit(framegrab.RunChild(os.Stdin, os.Stdout))
	case hangChild:
		if fifo, err := os.OpenFile(args[0], os.O_WRONLY, 0); err == nil {
			_, _ = fifo.WriteString("started\n")
			_ = fifo.Close()
		}
		never := make(chan os.Signal, 1)
		signal.Notify(never, syscall.SIGUSR2)
		<-never
		syscall.Exit(0)
	case garbageChild:
		answer(`{"reason":"maybe"}`)
	case liarChild:
		answer(`{"reason":"ok","seconds":2,"width":72,"height":128,"frames":[{"second":0,"offset":0,"size":100}],"sheets":[{"offset":0,"size":100}]}`)
	case overlapChild:
		write(4, frame, frame)
		write(5, sheet)
		answer(`{"reason":"ok","seconds":2,"width":72,"height":128,"frames":[{"second":0,"offset":0,"size":` + size(frame) +
			`},{"second":1,"offset":10,"size":` + size(frame) + `}],"sheets":[{"offset":0,"size":` + size(sheet) + `}]}`)
	case outsideChild:
		write(4, frame)
		write(5, sheet)
		answer(`{"reason":"ok","seconds":1,"width":72,"height":128,"frames":[{"second":0,"offset":1,"size":` + size(frame) +
			`}],"sheets":[{"offset":0,"size":` + size(sheet) + `}]}`)
	case metadataChild:
		exif := append([]byte{0xFF, 0xD8, 0xFF, 0xE1, 0, 8, 'E', 'x', 'i', 'f', 0, 0}, frame[2:]...)
		write(4, exif)
		write(5, sheet)
		answer(`{"reason":"ok","seconds":1,"width":72,"height":128,"frames":[{"second":0,"offset":0,"size":` + size(exif) +
			`}],"sheets":[{"offset":0,"size":` + size(sheet) + `}]}`)
	case greedyChild:
		write(4, frame, frame)
		write(5, sheet)
		answer(`{"reason":"ok","seconds":2,"width":72,"height":128,"frames":[{"second":0,"offset":0,"size":` + size(frame) +
			`},{"second":0,"offset":` + size(frame) + `,"size":` + size(frame) + `}],"sheets":[{"offset":0,"size":` + size(sheet) + `}]}`)
	case crashChild:
		syscall.Exit(7)
	case stillChild, backwardChild:
		write(4, frame)
		write(5, sheet)
		seconds := map[string]string{stillChild: "0", backwardChild: "-1"}[mode]
		answer(`{"reason":"ok","seconds":` + seconds + `,"width":72,"height":128,"frames":[{"second":0,"offset":0,"size":` + size(frame) +
			`}],"sheets":[{"offset":0,"size":` + size(sheet) + `}]}`)
	}
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	var b []byte
	for ; n > 0; n /= 10 {
		b = append([]byte{byte('0' + n%10)}, b...)
	}
	return string(b)
}

func argv(mode string, args ...string) []string {
	return append([]string{os.Args[0], mode}, args...)
}

// folder is the temporary folder of production, and the way to list what is left in it.
func folder(t testing.TB) (*extraction.TempDir, func() []os.DirEntry) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "tmp")
	dir, _, err := extraction.OpenTempDir(path)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = dir.Close() })
	return dir, func() []os.DirEntry {
		entries, err := os.ReadDir(path)
		if err != nil {
			t.Fatal(err)
		}
		return entries
	}
}

// video opens a fixture of backend/testdata/screen read-only.
func video(t testing.TB, name string) *os.File {
	t.Helper()
	f, err := os.Open(filepath.Join("..", "..", "testdata", "screen", name))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = f.Close() })
	return f
}

// patientLimits are the default limits with more time: the tests that are not about time must
// not fail on a loaded machine, nor under the race detector.
func patientLimits() framegrab.Limits {
	limits := framegrab.DefaultLimits()
	limits.Timeout, limits.SoftStop = 10*time.Minute, framegrab.MaxSoftStop
	return limits
}

// read reads a picture whole.
func read(t testing.TB, p framegrab.Picture) []byte {
	t.Helper()
	b, err := io.ReadAll(p.Reader())
	if err != nil || int64(len(b)) != p.Size() {
		t.Fatalf("a picture of %d bytes, %v; want %d", len(b), err, p.Size())
	}
	return b
}

func TestGrabber(t *testing.T) {
	ctx := context.Background()
	files, left := folder(t)
	grabber := framegrab.NewGrabber(argv(framegrab.ChildCommand), files, patientLimits())
	refused := func(t *testing.T, res framegrab.Result, err error, reason string) {
		t.Helper()
		if err != nil || res.Reason != reason || len(res.Frames) != 0 || res.Sheets != 0 {
			t.Errorf("Grab: %+v, %v; want %s and no frame", res, err, reason)
		}
		if _, err := res.Frame(0); err == nil {
			t.Error("a frame of a refused video")
		}
		if err := res.Close(); err != nil {
			t.Error(err)
		}
	}

	t.Run("the child gives the frames and the sheets of the video", func(t *testing.T) {
		res, err := grabber.Grab(ctx, video(t, "short-12s.mp4"))
		if err != nil || res.Reason != framegrab.ReasonOK || len(res.Frames) != 12 || res.Sheets != 1 ||
			res.Partial || res.Width != 720 || res.Height != 1280 || res.Seconds < 12 || res.PeakBytes == 0 {
			t.Fatalf("Grab: %+v, %v; want 12 frames of 720 × 1280 on one sheet, and a peak", res, err)
		}
		defer func() { _ = res.Close() }()
		for i, f := range res.Frames {
			if f.Second != i {
				t.Errorf("frame %d at %d s", i, f.Second)
			}
			p, err := res.Frame(i)
			if err != nil || p.Width() != 720 || p.Height() != 1280 || p.Second() != i {
				t.Fatalf("Frame(%d): %d × %d at %d s, %v", i, p.Width(), p.Height(), p.Second(), err)
			}
			for range 2 { // each reader starts from the first byte
				if img, err := jpeg.Decode(bytes.NewReader(read(t, p))); err != nil || img.Bounds().Dx() != 720 {
					t.Fatalf("frame %d does not decode: %v", i, err)
				}
			}
		}
		s, err := res.Sheet(0)
		if err != nil || s.Width() != framegrab.SheetWidth || s.Height() != framegrab.SheetHeight {
			t.Fatalf("Sheet(0): %d × %d, %v", s.Width(), s.Height(), err)
		}
		read(t, s)
		for _, out := range []func() (framegrab.Picture, error){
			func() (framegrab.Picture, error) { return res.Frame(-1) },
			func() (framegrab.Picture, error) { return res.Frame(12) },
			func() (framegrab.Picture, error) { return res.Sheet(1) },
		} {
			if _, err := out(); err == nil {
				t.Error("a picture out of the result")
			}
		}
	})

	t.Run("a refused video gives the reason of the child", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "text.mp4")
		if err := os.WriteFile(path, []byte("a text, not a video of a reel"), 0o600); err != nil {
			t.Fatal(err)
		}
		f, err := os.Open(path)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = f.Close() }()
		res, err := grabber.Grab(ctx, f)
		refused(t, res, err, framegrab.ReasonDamaged)
	})

	t.Run("the soft stop answers the frames taken, partial", func(t *testing.T) {
		limits := patientLimits()
		limits.SoftStop = 2 * time.Second // long-100s takes longer, even without the race detector
		res, err := framegrab.NewGrabber(argv(framegrab.ChildCommand), files, limits).Grab(ctx, video(t, "long-100s.mp4"))
		if err != nil || res.Reason != framegrab.ReasonOK || !res.Partial || len(res.Frames) == 0 || len(res.Frames) >= 100 || res.Sheets == 0 {
			t.Fatalf("Grab: %s, partial %v, %d frames, %v; want ok, partial, fewer than 100 frames", res.Reason, res.Partial, len(res.Frames), err)
		}
		_ = res.Close()
	})

	t.Run("a child over its memory limit gives memory", func(t *testing.T) {
		limits := patientLimits()
		limits.Memory = 4 << 20
		res, err := framegrab.NewGrabber(argv(framegrab.ChildCommand), files, limits).Grab(ctx, video(t, "large-1080.mp4"))
		refused(t, res, err, framegrab.ReasonMemory)
	})

	t.Run("a child that runs too long gives timeout", func(t *testing.T) {
		limits := framegrab.DefaultLimits()
		limits.Timeout = 300 * time.Millisecond
		res, err := framegrab.NewGrabber(argv(hangChild, filepath.Join(t.TempDir(), "nobody")), files, limits).Grab(ctx, video(t, "short-12s.mp4"))
		refused(t, res, err, framegrab.ReasonTimeout)
	})

	t.Run("a file over its bound gives too_large", func(t *testing.T) {
		limits := patientLimits()
		limits.FramesBytes = 50_000
		res, err := framegrab.NewGrabber(argv(framegrab.ChildCommand), files, limits).Grab(ctx, video(t, "short-12s.mp4"))
		refused(t, res, err, framegrab.ReasonTooLarge)
	})

	t.Run("a video of one picture that lasts no time gives its frame", func(t *testing.T) {
		res, err := framegrab.NewGrabber(argv(stillChild), files, patientLimits()).Grab(ctx, video(t, "short-12s.mp4"))
		if err != nil || res.Reason != framegrab.ReasonOK || len(res.Frames) != 1 || res.Sheets != 1 || res.Seconds != 0 {
			t.Errorf("Grab: %+v, %v; want ok, one frame at 0 s", res, err)
		}
		_ = res.Close()
	})

	for _, mode := range []string{garbageChild, liarChild, overlapChild, outsideChild, metadataChild, greedyChild, crashChild, backwardChild} {
		t.Run("a "+mode+" gives failed", func(t *testing.T) {
			res, err := framegrab.NewGrabber(argv(mode), files, patientLimits()).Grab(ctx, video(t, "short-12s.mp4"))
			refused(t, res, err, framegrab.ReasonFailed)
		})
	}

	for name, change := range map[string]func(*framegrab.Limits){
		"memory": func(l *framegrab.Limits) { l.Memory = framegrab.ChildMemoryLimit + 1 },
		"frames": func(l *framegrab.Limits) { l.FramesBytes = framegrab.MaxFramesBytes + 1 },
		"sheets": func(l *framegrab.Limits) { l.SheetsBytes = framegrab.MaxSheetsBytes + 1 },
		"stop":   func(l *framegrab.Limits) { l.SoftStop = framegrab.MaxSoftStop + time.Millisecond },
	} {
		t.Run("a limit above the one of the child is refused: "+name, func(t *testing.T) {
			limits := patientLimits()
			change(&limits)
			res, err := framegrab.NewGrabber(argv(framegrab.ChildCommand), files, limits).Grab(ctx, video(t, "short-12s.mp4"))
			refused(t, res, err, framegrab.ReasonFailed)
		})
	}

	t.Run("a child that cannot start is unavailable", func(t *testing.T) {
		missing := filepath.Join(t.TempDir(), "no-such-binary")
		for _, g := range []*framegrab.Grabber{
			framegrab.NewGrabber([]string{missing, framegrab.ChildCommand}, files, patientLimits()),
			framegrab.NewGrabber(nil, files, patientLimits()),
			{},
			nil,
		} {
			if _, err := g.Grab(ctx, video(t, "short-12s.mp4")); !errors.Is(err, framegrab.ErrUnavailable) {
				t.Errorf("Grab: %v, want ErrUnavailable", err)
			}
		}
	})

	t.Run("a stop during the grab ends it", func(t *testing.T) {
		fifo := filepath.Join(t.TempDir(), "started")
		if err := syscall.Mkfifo(fifo, 0o600); err != nil {
			t.Fatal(err)
		}
		stopped, stop := context.WithCancel(ctx)
		defer stop()
		go func() {
			if started, err := os.Open(fifo); err == nil {
				_, _ = bufio.NewReader(started).ReadString('\n')
				_ = started.Close()
			}
			stop()
		}()
		_, err := framegrab.NewGrabber(argv(hangChild, fifo), files, patientLimits()).Grab(stopped, video(t, "short-12s.mp4"))
		if !errors.Is(err, framegrab.ErrStopped) {
			t.Errorf("Grab: %v, want ErrStopped", err)
		}
	})

	t.Run("a folder that gives no file is an error", func(t *testing.T) {
		closed, _ := folder(t)
		_ = closed.Close()
		if _, err := framegrab.NewGrabber(argv(framegrab.ChildCommand), closed, patientLimits()).Grab(ctx, video(t, "short-12s.mp4")); err == nil {
			t.Error("Grab: no error")
		}
	})

	t.Run("a picture that nobody made is empty", func(t *testing.T) {
		var p framegrab.Picture
		if rest, err := io.ReadAll(p.Reader()); err != nil || len(rest) != 0 || p.Size() != 0 || p.Width() != 0 {
			t.Errorf("%d bytes, %v", len(rest), err)
		}
		var res framegrab.Result
		if err := res.Close(); err != nil {
			t.Error(err)
		}
	})

	if entries := left(); len(entries) != 0 {
		t.Errorf("left in the temporary folder: %v", entries)
	}
}

// BenchmarkGrabInChild measures the child on the fictional videos (design D2, D8): child-held-MB
// is the highest memory its runtime held, child-rss-MB its resident set at its peak, grab-ms the
// time of one grab, the spawn of the child included, frames-MB and sheets-MB the files it wrote:
//
//	go test -tags noasm -run '^$' -bench GrabInChild -benchtime 3x ./internal/framegrab/
func BenchmarkGrabInChild(b *testing.B) {
	files, _ := folder(b)
	grabber := framegrab.NewGrabber(argv(framegrab.ChildCommand), files, framegrab.DefaultLimits())
	for _, name := range []string{"short-12s.mp4", "dev-install.mp4", "long-100s.mp4", "large-1080.mp4"} {
		b.Run(name, func(b *testing.B) {
			v := video(b, name)
			var worst framegrab.Result
			var framesBytes, sheetsBytes int64
			begin := time.Now()
			for b.Loop() {
				res, err := grabber.Grab(context.Background(), v)
				if err != nil || res.Reason != framegrab.ReasonOK || res.Partial {
					b.Fatalf("Grab: %+v, %v", res, err)
				}
				framesBytes, sheetsBytes = 0, 0
				for i := range res.Frames {
					p, _ := res.Frame(i)
					framesBytes += p.Size()
				}
				for i := range res.Sheets {
					p, _ := res.Sheet(i)
					sheetsBytes += p.Size()
				}
				_ = res.Close()
				worst.PeakBytes, worst.MaxRSS = max(worst.PeakBytes, res.PeakBytes), max(worst.MaxRSS, res.MaxRSS)
			}
			b.ReportMetric(float64(time.Since(begin).Milliseconds())/float64(b.N), "grab-ms")
			b.ReportMetric(float64(worst.PeakBytes)/(1<<20), "child-held-MB")
			b.ReportMetric(float64(worst.MaxRSS)/(1<<20), "child-rss-MB")
			b.ReportMetric(float64(framesBytes)/(1<<20), "frames-MB")
			b.ReportMetric(float64(sheetsBytes)/(1<<20), "sheets-MB")
		})
	}
}

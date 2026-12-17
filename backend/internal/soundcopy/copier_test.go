package soundcopy_test

import (
	"bufio"
	"bytes"
	"context"
	"errors"
	"io"
	"os"
	"os/signal"
	"path/filepath"
	"slices"
	"syscall"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/soundcopy"
	"github.com/ghislain95/hippo/backend/internal/soundcopy/soundtest"
)

// Modes of the test binary when a test runs it as a child, besides soundcopy.ChildCommand.
const (
	hangChild    = "hang-child"    // says it started on the FIFO given, then never answers
	garbageChild = "garbage-child" // answers something that is not an answer
	liarChild    = "liar-child"    // answers ok and writes no sound
	videoChild   = "video-child"   // writes the video itself and answers ok
	longChild    = "long-child"    // writes the sound and answers that it lasts 301 s
	crashChild   = "crash-child"   // exits with an unexpected code
)

// TestMain makes the test binary the child of the tests.
func TestMain(m *testing.M) {
	if len(os.Args) > 1 {
		runChildMode(os.Args[1], os.Args[2:])
	}
	os.Exit(m.Run())
}

// runChildMode runs the test binary as the child of mode; it returns only for an unknown mode.
// syscall.Exit, not os.Exit: under -race, a test binary that exits with 0 through os.Exit waits
// a second for the race detector.
func runChildMode(mode string, args []string) {
	answer := func(line string) {
		_, _ = os.Stdout.WriteString(line + "\n")
		syscall.Exit(0)
	}
	switch mode {
	case soundcopy.ChildCommand:
		syscall.Exit(soundcopy.RunChild(os.Stdin, os.Stdout))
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
		answer(`{"reason":"ok","seconds":2,"size":100,"sound_tracks":1}`)
	case videoChild:
		_, _ = os.NewFile(4, "sound").WriteString("\x00\x00\x00\x10ftypisom\x00\x00\x00\x00")
		answer(`{"reason":"ok","seconds":2,"size":16,"sound_tracks":1}`)
	case longChild:
		_, _ = os.NewFile(4, "sound").WriteString("\x00\x00\x00\x10ftypM4A \x00\x00\x00\x00")
		answer(`{"reason":"ok","seconds":301,"size":16,"sound_tracks":1}`)
	case crashChild:
		syscall.Exit(7)
	}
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

// opened writes content to a file of the test and opens it read-only.
func opened(t testing.TB, content []byte) *os.File {
	t.Helper()
	path := filepath.Join(t.TempDir(), "video")
	if err := os.WriteFile(path, content, 0o600); err != nil {
		t.Fatal(err)
	}
	video, err := os.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = video.Close() })
	return video
}

// patientLimits are the default limits with more time: the tests that are not about the time
// limit must not fail on a loaded machine.
func patientLimits() soundcopy.Limits {
	limits := soundcopy.DefaultLimits()
	limits.Timeout = 5 * time.Minute
	return limits
}

func TestCopier(t *testing.T) {
	ctx := context.Background()
	files, left := folder(t)
	copier := soundcopy.NewCopier(argv(soundcopy.ChildCommand), files, patientLimits())
	refused := func(t *testing.T, res soundcopy.Result, err error, reason string) {
		t.Helper()
		rest, readErr := io.ReadAll(res.Sound.Reader())
		if err != nil || readErr != nil || res.Reason != reason || res.Sound.Size() != 0 || len(rest) != 0 {
			t.Errorf("Copy: %+v, %v, a sound of %d bytes; want %s and none", res, err, len(rest), reason)
		}
	}

	t.Run("the child gives the sound of the video", func(t *testing.T) {
		video := soundtest.Video{SoundTracks: 2}
		res, err := copier.Copy(ctx, opened(t, video.Bytes()))
		if err != nil || res.Reason != soundcopy.ReasonOK || res.SoundTracks != 2 || res.PeakBytes == 0 {
			t.Fatalf("Copy: %+v, %v; want ok, two sound tracks and a peak", res, err)
		}
		defer func() { _ = res.Sound.Close() }()
		for range 2 { // each reader starts from the first byte
			m4a, err := io.ReadAll(res.Sound.Reader())
			if err != nil || int64(len(m4a)) != res.Sound.Size() {
				t.Fatalf("a sound of %d bytes, %v; want %d", len(m4a), err, res.Sound.Size())
			}
			tracks, err := soundtest.Read(m4a)
			if err != nil || len(tracks) != 1 || !slices.EqualFunc(tracks[0].Packets(m4a), video.Sound(1), bytes.Equal) {
				t.Errorf("the sound is not the first track of the video: %v", err)
			}
		}
		if seconds := res.Sound.Seconds(); seconds < 2 || seconds > 2.1 {
			t.Errorf("%v seconds, want 2", seconds)
		}
	})

	for name, tc := range map[string]struct {
		video  soundtest.Video
		reason string
	}{
		"no sound":   {soundtest.Video{SoundTracks: soundtest.NoSound}, soundcopy.ReasonNoSound},
		"fragmented": {soundtest.Video{Defect: soundtest.Fragmented}, soundcopy.ReasonFragmented},
		"shared":     {soundtest.Video{Defect: soundtest.SoundOnImage}, soundcopy.ReasonShared},
	} {
		t.Run("a refused video gives its reason and no sound: "+name, func(t *testing.T) {
			res, err := copier.Copy(ctx, opened(t, tc.video.Bytes()))
			refused(t, res, err, tc.reason)
		})
	}

	t.Run("a child over its memory limit gives memory", func(t *testing.T) {
		limits := patientLimits()
		limits.Memory = 1 << 20
		res, err := soundcopy.NewCopier(argv(soundcopy.ChildCommand), files, limits).Copy(ctx, opened(t, soundtest.Video{}.Bytes()))
		refused(t, res, err, soundcopy.ReasonMemory)
	})

	t.Run("a child that runs too long gives timeout", func(t *testing.T) {
		limits := soundcopy.DefaultLimits()
		limits.Timeout = 300 * time.Millisecond
		res, err := soundcopy.NewCopier(argv(hangChild, filepath.Join(t.TempDir(), "nobody")), files, limits).Copy(ctx, opened(t, nil))
		refused(t, res, err, soundcopy.ReasonTimeout)
	})

	for _, mode := range []string{garbageChild, liarChild, videoChild, longChild, crashChild} {
		t.Run("a "+mode+" gives copy_failed", func(t *testing.T) {
			res, err := soundcopy.NewCopier(argv(mode), files, patientLimits()).Copy(ctx, opened(t, nil))
			refused(t, res, err, soundcopy.ReasonCopyFailed)
		})
	}

	t.Run("a memory limit above the one of the child is refused", func(t *testing.T) {
		limits := patientLimits()
		limits.Memory = soundcopy.ChildMemoryLimit + 1
		res, err := soundcopy.NewCopier(argv(soundcopy.ChildCommand), files, limits).Copy(ctx, opened(t, soundtest.Video{}.Bytes()))
		refused(t, res, err, soundcopy.ReasonCopyFailed)
	})

	t.Run("a child that cannot start is unavailable", func(t *testing.T) {
		missing := filepath.Join(t.TempDir(), "no-such-binary")
		for _, c := range []*soundcopy.Copier{
			soundcopy.NewCopier([]string{missing, soundcopy.ChildCommand}, files, patientLimits()),
			soundcopy.NewCopier(nil, files, patientLimits()),
			{},
			nil,
		} {
			if _, err := c.Copy(ctx, opened(t, nil)); !errors.Is(err, soundcopy.ErrUnavailable) {
				t.Errorf("Copy: %v, want ErrUnavailable", err)
			}
		}
	})

	t.Run("a stop during the copy ends it", func(t *testing.T) {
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
		_, err := soundcopy.NewCopier(argv(hangChild, fifo), files, patientLimits()).Copy(stopped, opened(t, nil))
		if !errors.Is(err, soundcopy.ErrStopped) {
			t.Errorf("Copy: %v, want ErrStopped", err)
		}
	})

	t.Run("a folder that gives no file is an error", func(t *testing.T) {
		closed, _ := folder(t)
		_ = closed.Close()
		if _, err := soundcopy.NewCopier(argv(soundcopy.ChildCommand), closed, patientLimits()).Copy(ctx, opened(t, nil)); err == nil {
			t.Error("Copy: no error")
		}
	})

	t.Run("a sound that nobody made is empty", func(t *testing.T) {
		var sound soundcopy.Sound
		if rest, err := io.ReadAll(sound.Reader()); err != nil || len(rest) != 0 || sound.Size() != 0 || sound.Seconds() != 0 || sound.Close() != nil {
			t.Errorf("%d bytes, %v", len(rest), err)
		}
	})

	if entries := left(); len(entries) != 0 {
		t.Errorf("left in the temporary folder: %v", entries)
	}
}

// BenchmarkCopyInChild measures the child on the heaviest videos accepted (design D1, D8):
// child-held-MB is the highest memory its runtime held, child-rss-MB its resident set at its
// peak, copy-ms the time of one copy, the spawn of the child included:
//
//	go test -run '^$' -bench CopyInChild -benchtime 20x ./internal/soundcopy/
func BenchmarkCopyInChild(b *testing.B) {
	files, _ := folder(b)
	copier := soundcopy.NewCopier(argv(soundcopy.ChildCommand), files, soundcopy.DefaultLimits())
	for _, bench := range []struct {
		name  string
		video soundtest.Video
	}{
		{"60s-20MiB", soundtest.Video{Packets: soundtest.Seconds(60, 44100), PacketSize: 370, Weight: 20 << 20}},
		{"300s-80MiB", soundtest.Video{Packets: 300 * 48000 / 1024, Rate: 48000, PacketSize: 1100, Weight: 80 << 20, TablesLast: true}},
	} {
		b.Run(bench.name, func(b *testing.B) {
			video := opened(b, bench.video.Bytes())
			var worst soundcopy.Result
			begin := time.Now()
			for b.Loop() {
				res, err := copier.Copy(context.Background(), video)
				if err != nil || res.Reason != soundcopy.ReasonOK {
					b.Fatalf("Copy: %+v, %v", res, err)
				}
				_ = res.Sound.Close()
				worst.PeakBytes, worst.MaxRSS = max(worst.PeakBytes, res.PeakBytes), max(worst.MaxRSS, res.MaxRSS)
			}
			b.ReportMetric(float64(time.Since(begin).Milliseconds())/float64(b.N), "copy-ms")
			b.ReportMetric(float64(worst.PeakBytes)/(1<<20), "child-held-MB")
			b.ReportMetric(float64(worst.MaxRSS)/(1<<20), "child-rss-MB")
		})
	}
}

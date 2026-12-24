package main

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/soundcopy"
	"github.com/ghislain95/hippo/backend/internal/soundcopy/soundtest"
)

// TestMain makes the test binary the binary of production when a test runs it with
// imagecopy.ChildCommand, soundcopy.ChildCommand, framegrab.ChildCommand or backupCommandName: main
// dispatches it. main returns on a successful backup, as the real binary ends with exit code 0:
// never run the tests then. heldChild is the child of the tests of the turn (turn_test.go).
func TestMain(m *testing.M) {
	if len(os.Args) == 4 && os.Args[1] == heldChild {
		os.Exit(runHeldChild(os.Args[2], os.Args[3]))
	}
	if len(os.Args) > 1 && (os.Args[1] == imagecopy.ChildCommand || os.Args[1] == soundcopy.ChildCommand ||
		os.Args[1] == framegrab.ChildCommand || os.Args[1] == backupCommandName) {
		main()
		os.Exit(0)
	}
	os.Exit(m.Run())
}

func TestCopyImageCommand(t *testing.T) {
	t.Run("the subcommand runs without any environment variable", func(t *testing.T) {
		// The child gets GOMAXPROCS=2 alone (childproc.Env): no API_TOKEN, no DATA_DIR. Had
		// main loaded the configuration first, the child would exit 1 and the copy fail.
		dir := t.TempDir()
		path := filepath.Join(dir, "asset.png")
		if err := os.WriteFile(path, imagetest.PNG(64, 32), 0o600); err != nil {
			t.Fatal(err)
		}
		asset, err := os.Open(path)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = asset.Close() }()
		out, err := os.Create(filepath.Join(dir, "copy.jpg"))
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = out.Close() }()

		copier := imagecopy.NewCopier([]string{os.Args[0], imagecopy.ChildCommand}, imagecopy.DefaultLimits())
		res, err := copier.Copy(context.Background(), asset, out)
		if err != nil || res.Reason != imagecopy.ReasonOK || res.Width != 64 || res.Height != 32 {
			t.Errorf("Copy: %+v, %v; want ok 64×32", res, err)
		}
	})
}

func TestCopySoundCommand(t *testing.T) {
	t.Run("the subcommand runs without any environment variable", func(t *testing.T) {
		// As above: had main read the configuration first, the copy would fail.
		dir := t.TempDir()
		path := filepath.Join(dir, "video.mp4")
		if err := os.WriteFile(path, soundtest.Video{}.Bytes(), 0o600); err != nil {
			t.Fatal(err)
		}
		video, err := os.Open(path)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = video.Close() }()
		files, _, err := extraction.OpenTempDir(filepath.Join(dir, "tmp"))
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = files.Close() }()

		copier := soundcopy.NewCopier([]string{os.Args[0], soundcopy.ChildCommand}, files, soundcopy.DefaultLimits())
		res, err := copier.Copy(context.Background(), video)
		if err != nil || res.Reason != soundcopy.ReasonOK || res.Sound.Seconds() < 2 {
			t.Errorf("Copy: %+v, %v; want ok and two seconds", res, err)
		}
		_ = res.Sound.Close()
	})
}

func TestGrabFramesCommand(t *testing.T) {
	t.Run("the subcommand runs without any environment variable", func(t *testing.T) {
		// As above: had main read the configuration first, the grab would fail.
		dir := t.TempDir()
		video, err := os.Open(filepath.Join("..", "..", "testdata", "screen", "small-480.mp4"))
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = video.Close() }()
		files, _, err := extraction.OpenTempDir(filepath.Join(dir, "tmp"))
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = files.Close() }()

		limits := framegrab.DefaultLimits()
		limits.Timeout, limits.SoftStop = 5*time.Minute, framegrab.MaxSoftStop
		grabber := framegrab.NewGrabber([]string{os.Args[0], framegrab.ChildCommand}, files, limits)
		res, err := grabber.Grab(context.Background(), video)
		if err != nil || res.Reason != framegrab.ReasonOK || len(res.Frames) != 4 || res.Sheets != 1 {
			t.Errorf("Grab: %+v, %v; want ok, four frames on one sheet", res, err)
		}
		_ = res.Close()
	})
}

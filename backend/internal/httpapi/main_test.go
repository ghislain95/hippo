package httpapi_test

import (
	"os"
	"syscall"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/framegrab/framegrabtest"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/soundcopy"
)

// TestMain makes the test binary the child that reads a page when the real extraction runs it, as
// `hippo extract-page` is in production, the one that takes the sound out of a video, the one that
// takes its frames, or gives again those already taken, and the one that copies the cover of a reel.
func TestMain(m *testing.M) {
	if len(os.Args) > 1 && os.Args[1] == extraction.ChildCommand {
		// syscall.Exit, not os.Exit: under -race, os.Exit(0) waits a second for the race detector.
		syscall.Exit(extraction.RunChild(os.Stdin, os.Stdout))
	}
	if len(os.Args) > 1 && os.Args[1] == soundcopy.ChildCommand {
		syscall.Exit(soundcopy.RunChild(os.Stdin, os.Stdout))
	}
	if len(os.Args) > 1 && os.Args[1] == framegrab.ChildCommand {
		syscall.Exit(framegrab.RunChild(os.Stdin, os.Stdout))
	}
	if len(os.Args) > 2 && os.Args[1] == framegrabtest.CachedChildCommand {
		syscall.Exit(framegrabtest.RunCachedChild(os.Args[2], framegrab.ChildCommand, os.Stdin, os.Stdout))
	}
	if len(os.Args) > 1 && os.Args[1] == imagecopy.ChildCommand {
		syscall.Exit(imagecopy.RunChild(os.Stdin, os.Stdout))
	}
	var err error
	if grabbed, err = os.MkdirTemp("", "hippo-grabbed-"); err != nil {
		panic(err)
	}
	code := m.Run()
	_ = os.RemoveAll(grabbed)
	os.Exit(code)
}

// grabbed is the folder of the frames already taken in this run (framegrabtest.RunCachedChild).
var grabbed string

// grabCommand is the child that takes the frames: the real one when the test sets a limit of the grab or
// gives it less than a minute, else the one that decodes each video once for all the tests.
func grabCommand(real bool) []string {
	if real {
		return []string{os.Args[0], framegrab.ChildCommand}
	}
	return []string{os.Args[0], framegrabtest.CachedChildCommand, grabbed}
}

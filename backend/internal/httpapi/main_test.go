package httpapi_test

import (
	"os"
	"syscall"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/soundcopy"
)

// TestMain makes the test binary the child that reads a page when the real extraction runs it, as
// `hippo extract-page` is in production, the one that takes the sound out of a video, the one that
// takes its frames and the one that copies the cover of a reel.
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
	if len(os.Args) > 1 && os.Args[1] == imagecopy.ChildCommand {
		syscall.Exit(imagecopy.RunChild(os.Stdin, os.Stdout))
	}
	os.Exit(m.Run())
}

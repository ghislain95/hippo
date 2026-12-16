package newswriting_test

import (
	"os"
	"syscall"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/extraction"
)

// TestMain runs the child process that reads a page when the test binary is called as one.
func TestMain(m *testing.M) {
	if len(os.Args) > 1 && os.Args[1] == extraction.ChildCommand {
		// syscall.Exit, as the child of the tests of internal/extraction: os.Exit waits a second
		// under -race.
		syscall.Exit(extraction.RunChild(os.Stdin, os.Stdout))
	}
	os.Exit(m.Run())
}

package framegrabtest

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
)

// CachedChildCommand is the command of RunCachedChild: {test binary, CachedChildCommand, folder}.
const CachedChildCommand = "grab-frames-cached"

// The descriptors that internal/framegrab gives its child.
const (
	videoDescriptor  = 3
	framesDescriptor = 4
	sheetsDescriptor = 5
)

// exitCache is the exit code of a cache that failed: the grab is then failed, and its test with it.
const exitCache = 90

// RunCachedChild stands for the child `hippo grab-frames` in tests that need its frames but do not
// test its decoding: under the race detector a decoding takes seconds of processor, and the same
// fictional videos are decoded by dozens of tests. The first grab of a video under given limits runs
// the real child, {test binary, command}, whose answer and files are kept in folder; the next ones
// copy them. Only a whole grab is kept: a refusal, a partial one or a killed child is played again.
// A test of a duration, of a kill or of a limit runs the real child itself.
func RunCachedChild(folder, command string, stdin io.Reader, stdout io.Writer) int {
	code, err := runCached(folder, command, stdin, stdout)
	if err != nil {
		return exitCache
	}
	return code
}

func runCached(folder, command string, stdin io.Reader, stdout io.Writer) (int, error) {
	request, err := io.ReadAll(stdin)
	if err != nil {
		return 0, err
	}
	video := os.NewFile(videoDescriptor, "video")
	frames, sheets := os.NewFile(framesDescriptor, "frames"), os.NewFile(sheetsDescriptor, "sheets")
	info, err := video.Stat()
	if err != nil {
		return 0, err
	}
	sum := sha256.New()
	_, _ = sum.Write(request)
	if _, err := io.Copy(sum, io.NewSectionReader(video, 0, info.Size())); err != nil {
		return 0, err
	}
	kept := filepath.Join(folder, hex.EncodeToString(sum.Sum(nil)))

	// One child decodes a video, the others wait for it. The lock goes with the process.
	lock, err := os.OpenFile(kept+".lock", os.O_CREATE|os.O_RDWR, 0o600) //nolint:gosec // a folder of the test
	if err != nil {
		return 0, err
	}
	if err := syscall.Flock(int(lock.Fd()), syscall.LOCK_EX); err != nil { //nolint:gosec // a descriptor
		return 0, err
	}
	from := kept
	answer, err := os.ReadFile(kept + ".json") //nolint:gosec // a folder of the test
	if errors.Is(err, os.ErrNotExist) {
		var code int
		if answer, from, code, err = decode(folder, kept, command, request, video); err != nil || code != 0 {
			return code, err
		}
	} else if err != nil {
		return 0, err
	}
	for name, to := range map[string]*os.File{from + ".frames": frames, from + ".sheets": sheets} {
		if err := copyTo(to, name); err != nil {
			return 0, err
		}
	}
	_, err = stdout.Write(answer)
	return 0, err
}

// decode runs the real child on video and returns its answer and where its files are: at kept when the
// grab is whole, so kept for the next ones, else at a name of its own. It writes under that name first and
// renames the answer last: a child killed on the way leaves nothing that the next one would read.
func decode(folder, kept, command string, request []byte, video *os.File) (answer []byte, from string, code int, err error) {
	own, err := os.MkdirTemp(folder, "decoding-")
	if err != nil {
		return nil, "", 0, err
	}
	from = filepath.Join(own, "grab")
	frames, err := os.Create(from + ".frames") //nolint:gosec // a folder of the test
	if err != nil {
		return nil, "", 0, err
	}
	sheets, err := os.Create(from + ".sheets") //nolint:gosec // a folder of the test
	if err != nil {
		return nil, "", 0, err
	}
	child := exec.CommandContext(context.Background(), os.Args[0], command) //nolint:gosec // the test binary itself
	child.Stdin, child.ExtraFiles = bytes.NewReader(request), []*os.File{video, frames, sheets}
	answer, err = child.Output()
	if err := errors.Join(frames.Close(), sheets.Close()); err != nil {
		return nil, "", 0, err
	}
	var exit *exec.ExitError
	if errors.As(err, &exit) && exit.Exited() {
		return nil, "", exit.ExitCode(), nil
	}
	if err != nil {
		return nil, "", 0, err
	}
	var whole struct {
		Reason  string `json:"reason"`
		Partial bool   `json:"partial"`
	}
	if err := json.Unmarshal(answer, &whole); err != nil {
		return nil, "", 0, err
	}
	if whole.Reason != "ok" || whole.Partial {
		return answer, from, 0, nil
	}
	if err := os.WriteFile(from+".json", answer, 0o600); err != nil { //nolint:gosec // a folder of the test
		return nil, "", 0, err
	}
	for _, part := range []string{".frames", ".sheets", ".json"} {
		if err := os.Rename(from+part, kept+part); err != nil {
			return nil, "", 0, err
		}
	}
	return answer, kept, 0, nil
}

func copyTo(to *os.File, name string) error {
	from, err := os.Open(name) //nolint:gosec // a folder of the test
	if err != nil {
		return err
	}
	defer func() { _ = from.Close() }() // read only
	if _, err := io.Copy(to, from); err != nil {
		return err
	}
	return to.Close()
}

package soundcopy

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"time"

	"github.com/ghislain95/hippo/backend/internal/childproc"
)

var (
	// ErrStopped: the context of the copy was done.
	ErrStopped = errors.New("sound copy stopped")
	// ErrUnavailable: the child could not start (binary missing, fork refused): the NAS is at
	// fault, not the video.
	ErrUnavailable = errors.New("sound copier unavailable")
)

// Files gives files without name, one descriptor to write and one to read (extraction.TempDir).
type Files interface {
	NewFile() (w, r *os.File, err error)
}

// Limits are the bounds of a copy. DefaultLimits are those of production; tests lower them.
type Limits struct {
	// Memory is the memory limit of the child, in bytes; the child refuses one above
	// ChildMemoryLimit.
	Memory uint64
	// Timeout bounds one copy; zero or less means the constant Timeout.
	Timeout time.Duration
}

// DefaultLimits are ChildMemoryLimit and Timeout.
func DefaultLimits() Limits { return Limits{Memory: ChildMemoryLimit, Timeout: Timeout} }

// Copier runs the child that copies one sound.
type Copier struct {
	argv   []string // the binary and its arguments, [executable, ChildCommand] in production
	files  Files
	limits Limits
}

// NewCopier returns a copier that runs the child argv (the binary and its arguments) under
// limits, and writes each sound to a file of files.
func NewCopier(argv []string, files Files, limits Limits) *Copier {
	if limits.Timeout <= 0 {
		limits.Timeout = Timeout
	}
	return &Copier{argv: argv, files: files, limits: limits}
}

// Sound is the sound of a reel, out of its video: an M4A written by the child. Only Copier.Copy
// makes one that holds anything, so that whoever takes a Sound cannot be given a video (RG-106).
type Sound struct {
	file    *os.File
	size    int64
	seconds float64
}

// Reader reads the M4A from its start; each call gives a new one.
func (s Sound) Reader() io.Reader {
	if s.file == nil {
		return io.MultiReader() // empty
	}
	return io.NewSectionReader(s.file, 0, s.size)
}

// Size is the length of the M4A in bytes.
func (s Sound) Size() int64 { return s.size }

// Seconds is how long the sound lasts.
func (s Sound) Seconds() float64 { return s.seconds }

// Close frees the sound, which has no name on the disk: nothing is left of it.
func (s Sound) Close() error {
	if s.file == nil {
		return nil
	}
	if err := s.file.Close(); err != nil {
		return errors.New("close the sound") // the error of the file would name it
	}
	return nil
}

// Result is the outcome of a copy.
type Result struct {
	// Reason is ReasonOK when there is a sound, else why there is none.
	Reason string
	// Sound is to be closed by the caller; empty unless the reason is ReasonOK.
	Sound Sound
	// SoundTracks is the number of sound tracks of the video: the first is copied.
	SoundTracks int
	// PeakBytes is the highest memory the child's runtime held, MaxRSS its resident set at its
	// peak, for the measures; 0 when unknown.
	PeakBytes uint64
	MaxRSS    int64
}

// Copy copies the sound of video, a file opened read-only. The error is ErrStopped when ctx is
// done, ErrUnavailable when the child could not start, or the one of the file of the sound; any
// outcome of the video itself is the reason of the result.
func (c *Copier) Copy(ctx context.Context, video *os.File) (Result, error) {
	if c == nil || len(c.argv) == 0 || c.argv[0] == "" {
		return Result{}, fmt.Errorf("%w: no child to run", ErrUnavailable)
	}
	w, r, err := c.files.NewFile()
	if err != nil {
		return Result{}, fmt.Errorf("file of the sound: %w", err)
	}
	result, err := c.run(ctx, video, w, r)
	_ = w.Close() // the child has written and closed its own descriptor
	if err != nil || result.Reason != ReasonOK {
		_ = r.Close() // read only
	}
	return result, err
}

func (c *Copier) run(ctx context.Context, video, w, r *os.File) (Result, error) {
	line, err := json.Marshal(request{MemoryLimit: c.limits.Memory})
	if err != nil {
		return Result{}, fmt.Errorf("encode the request of the sound copy: %w", err)
	}
	res, runErr := childproc.Run(ctx, childproc.Spec{
		Argv:    c.argv,
		Timeout: c.limits.Timeout,
		Stdin:   bytes.NewReader(append(line, 0x0a)),
		// Descriptors 3 and 4 of the child, the only ones it inherits: Go opens every other one
		// close-on-exec.
		ExtraFiles: []*os.File{video, w},
		MaxOutput:  maxAnswer,
		WaitDelay:  childWaitDelay,
	})
	result := Result{MaxRSS: res.MaxRSS}
	switch {
	case errors.Is(runErr, childproc.ErrStopped):
		return result, fmt.Errorf("%w: %w", ErrStopped, runErr)
	case errors.Is(runErr, childproc.ErrUnavailable):
		return result, fmt.Errorf("%w: %w", ErrUnavailable, runErr)
	case errors.Is(runErr, childproc.ErrTimeout):
		result.Reason = ReasonTimeout
	case errors.Is(runErr, childproc.ErrMemory):
		result.Reason = ReasonMemory
	case runErr != nil || res.Overflow:
		result.Reason = ReasonCopyFailed
	default:
		result = read(res.Output, r, result)
	}
	return result, nil
}

// read turns the answer of a child that exited normally into a result, checked against the file
// it wrote.
func read(output []byte, r *os.File, result Result) Result {
	var ans answer
	if json.Unmarshal(output, &ans) != nil || !childReasons[ans.Reason] {
		result.Reason = ReasonCopyFailed
		return result
	}
	result.Reason, result.SoundTracks, result.PeakBytes = ans.Reason, ans.SoundTracks, ans.PeakBytes
	if ans.Reason != ReasonOK {
		return result
	}
	info, err := r.Stat()
	if err != nil || info.Size() != ans.Size || ans.Size > maxOutput || !isM4A(r) ||
		ans.Seconds <= 0 || ans.Seconds > MaxSeconds || ans.SoundTracks < 1 {
		result.Reason = ReasonCopyFailed
		return result
	}
	result.Sound = Sound{file: r, size: ans.Size, seconds: ans.Seconds}
	return result
}

// isM4A tells whether r starts as sound.header does: defence in depth, the parent reads nothing
// else of what it will send.
func isM4A(r io.ReaderAt) bool {
	var start [12]byte
	_, err := r.ReadAt(start[:], 0)
	return err == nil && string(start[4:]) == "ftypM4A "
}

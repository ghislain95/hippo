package framegrab

import (
	"bytes"
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"slices"
	"time"

	"github.com/ghislain95/hippo/backend/internal/childproc"
)

var (
	// ErrStopped: the context of the grab was done.
	ErrStopped = errors.New("frame grab stopped")
	// ErrUnavailable: the child could not start (binary missing, fork refused): the NAS is at
	// fault, not the video.
	ErrUnavailable = errors.New("frame grabber unavailable")
	// errOutside: a picture asked for is not in the result.
	errOutside = errors.New("no such picture")
)

// Files gives files without name, one descriptor to write and one to read (extraction.TempDir).
type Files interface {
	NewFile() (w, r *os.File, err error)
}

// Limits are the bounds of a grab. DefaultLimits are those of production; tests lower them.
type Limits struct {
	// Memory is the memory limit of the child, in bytes; the child refuses one above
	// ChildMemoryLimit.
	Memory uint64
	// Timeout bounds one grab, the spawn of the child included.
	Timeout time.Duration
	// SoftStop is how long the child decodes before it keeps the frames it has.
	SoftStop time.Duration
	// FramesBytes and SheetsBytes bound the files the child writes.
	FramesBytes, SheetsBytes int64
}

// DefaultLimits are those of the constants of the package.
func DefaultLimits() Limits {
	return Limits{
		Memory: ChildMemoryLimit, Timeout: Timeout, SoftStop: SoftStop,
		FramesBytes: MaxFramesBytes, SheetsBytes: MaxSheetsBytes,
	}
}

// Grabber runs the child that takes the frames of one video.
type Grabber struct {
	argv   []string // the binary and its arguments, [executable, ChildCommand] in production
	files  Files
	limits Limits
}

// NewGrabber returns a grabber that runs the child argv (the binary and its arguments) under
// limits, and writes the frames and the sheets of each video to files of files. A zero timeout or
// soft stop is the one of the package.
func NewGrabber(argv []string, files Files, limits Limits) *Grabber {
	if limits.Timeout <= 0 {
		limits.Timeout = Timeout
	}
	if limits.SoftStop <= 0 {
		limits.SoftStop = SoftStop
	}
	return &Grabber{argv: argv, files: files, limits: limits}
}

// Frame is a frame of a result: the second of the video it was taken at.
type Frame struct {
	Second int
	at     place
}

// Result is the outcome of a grab. Its pictures live in two files without name, read only when
// asked for, and gone with Close.
type Result struct {
	// Reason is ReasonOK when there are frames, else why there is none.
	Reason string
	// Seconds is how long the video lasts; Width and Height the size of its pictures.
	Seconds       float64
	Width, Height int
	// Partial tells the child stopped at its soft stop: the end of the video is not seen.
	Partial bool
	// Frames are in the order of the video, one per second at most; Sheets is the number of
	// sheets, one per FramesPerSheet frames.
	Frames []Frame
	Sheets int
	// PeakBytes is the highest memory the child's runtime held, MaxRSS its resident set at its
	// peak, for the measures; 0 when unknown.
	PeakBytes uint64
	MaxRSS    int64

	frames, sheets *os.File
	sheetPlaces    []place
}

// Picture is a JPEG made by this package from a frame of a video, or a sheet of their thumbnails:
// re-encoded, without metadata, checked by the parent. Only a Result gives one that holds
// anything, so that whoever takes a Picture cannot be given the video (RG-12, RG-107).
type Picture struct {
	file          *os.File
	at            place
	width, height int
	second        int
}

// Reader reads the JPEG from its start; each call gives a new one.
func (p Picture) Reader() io.Reader {
	if p.file == nil {
		return io.MultiReader() // empty
	}
	return io.NewSectionReader(p.file, p.at.Offset, p.at.Size)
}

// Size is the length of the JPEG in bytes.
func (p Picture) Size() int64 { return p.at.Size }

// Width is the width of the picture in pixels.
func (p Picture) Width() int { return p.width }

// Height is the height of the picture in pixels.
func (p Picture) Height() int { return p.height }

// Second is the second of the video a frame was taken at; 0 for a sheet.
func (p Picture) Second() int { return p.second }

// Frame is the i-th frame, checked to be a JPEG without metadata within the bounds of a frame.
func (r *Result) Frame(i int) (Picture, error) {
	if r == nil || i < 0 || i >= len(r.Frames) || r.frames == nil {
		return Picture{}, errOutside
	}
	p, err := picture(r.frames, r.Frames[i].at)
	if err != nil {
		return Picture{}, err
	}
	if bw, bh := frameBounds(r.Width, r.Height); p.width > bw || p.height > bh {
		return Picture{}, fmt.Errorf("frame %d: %w", i, errNotOurs)
	}
	p.second = r.Frames[i].Second
	return p, nil
}

// Sheet is the i-th sheet, checked as a frame is, of SheetWidth × SheetHeight.
func (r *Result) Sheet(i int) (Picture, error) {
	if r == nil || i < 0 || i >= len(r.sheetPlaces) || r.sheets == nil {
		return Picture{}, errOutside
	}
	p, err := picture(r.sheets, r.sheetPlaces[i])
	if err != nil {
		return Picture{}, err
	}
	if p.width != SheetWidth || p.height != SheetHeight {
		return Picture{}, fmt.Errorf("sheet %d: %w", i, errNotOurs)
	}
	return p, nil
}

// picture is the JPEG at its place in file, its header checked.
func picture(file *os.File, at place) (Picture, error) {
	w, h, err := jpegSize(io.NewSectionReader(file, at.Offset, at.Size), at.Size)
	if err != nil {
		return Picture{}, err
	}
	return Picture{file: file, at: at, width: w, height: h}, nil
}

// Close frees the pictures, which have no name on the disk: nothing is left of them.
func (r *Result) Close() error {
	if r == nil {
		return nil
	}
	var failed bool
	for _, f := range []*os.File{r.frames, r.sheets} {
		if f != nil && f.Close() != nil {
			failed = true
		}
	}
	r.frames, r.sheets = nil, nil
	if failed {
		return errors.New("close the frames") // the error of a file would name it
	}
	return nil
}

// Grab takes the frames of video, a file opened read-only. The error is ErrStopped when ctx is
// done, ErrUnavailable when the child could not start, or the one of a file of the pictures; any
// outcome of the video itself is the reason of the result. The caller closes the result.
func (g *Grabber) Grab(ctx context.Context, video *os.File) (Result, error) {
	if g == nil || len(g.argv) == 0 || g.argv[0] == "" {
		return Result{}, fmt.Errorf("%w: no child to run", ErrUnavailable)
	}
	framesW, framesR, err := g.files.NewFile()
	if err != nil {
		return Result{}, fmt.Errorf("file of the frames: %w", err)
	}
	sheetsW, sheetsR, err := g.files.NewFile()
	if err != nil {
		_, _ = framesW.Close(), framesR.Close()
		return Result{}, fmt.Errorf("file of the sheets: %w", err)
	}
	result, err := g.run(ctx, video, framesW, sheetsW, framesR, sheetsR)
	_, _ = framesW.Close(), sheetsW.Close() // the child has written and closed its own descriptors
	if err != nil || result.Reason != ReasonOK {
		_, _ = framesR.Close(), sheetsR.Close() // read only
		result.frames, result.sheets, result.Frames, result.Sheets, result.sheetPlaces = nil, nil, nil, 0, nil
	}
	return result, err
}

func (g *Grabber) run(ctx context.Context, video, framesW, sheetsW, framesR, sheetsR *os.File) (Result, error) {
	line, err := json.Marshal(request{
		MemoryLimit: g.limits.Memory,
		SoftStopMS:  g.limits.SoftStop.Milliseconds(),
		FramesLimit: g.limits.FramesBytes,
		SheetsLimit: g.limits.SheetsBytes,
	})
	if err != nil {
		return Result{}, fmt.Errorf("encode the request of the frame grab: %w", err)
	}
	res, runErr := childproc.Run(ctx, childproc.Spec{
		Argv:    g.argv,
		Timeout: g.limits.Timeout,
		Stdin:   bytes.NewReader(append(line, 0x0a)),
		// Descriptors 3, 4 and 5 of the child, the only ones it inherits: Go opens every other
		// one close-on-exec.
		ExtraFiles: []*os.File{video, framesW, sheetsW},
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
		result.Reason = ReasonFailed
	default:
		result = g.read(res.Output, framesR, sheetsR, result)
	}
	return result, nil
}

// read turns the answer of a child that exited normally into a result, each place checked against
// the file it lies in: within it, without overlap, in the bounds of the request. Any doubt makes
// the grab failed.
func (g *Grabber) read(output []byte, framesR, sheetsR *os.File, result Result) Result {
	var ans answer
	if json.Unmarshal(output, &ans) != nil || !childReasons[ans.Reason] {
		result.Reason = ReasonFailed
		return result
	}
	result.Reason, result.Seconds, result.Width, result.Height = ans.Reason, ans.Seconds, ans.Width, ans.Height
	result.Partial, result.PeakBytes = ans.Partial, ans.PeakBytes
	if ans.Reason != ReasonOK {
		return result
	}
	framesSize, okFrames := sizeOf(framesR, g.limits.FramesBytes)
	sheetsSize, okSheets := sizeOf(sheetsR, g.limits.SheetsBytes)
	frames := make([]place, 0, len(ans.Frames))
	for i, f := range ans.Frames {
		if f.Second < 0 || f.Second > MaxSeconds || i > 0 && f.Second <= ans.Frames[i-1].Second {
			okFrames = false
		}
		frames = append(frames, f.place)
	}
	n := len(ans.Frames)
	if !okFrames || !okSheets || n == 0 || n > MaxFrames || len(ans.Sheets) != (n+FramesPerSheet-1)/FramesPerSheet ||
		ans.Width <= 0 || ans.Height <= 0 || int64(ans.Width)*int64(ans.Height) > SizeLimit ||
		!(ans.Seconds >= 0) || // a video of one picture may last no time; NaN never passes
		!apart(frames, framesSize) || !apart(ans.Sheets, sheetsSize) {
		return Result{Reason: ReasonFailed, MaxRSS: result.MaxRSS, PeakBytes: ans.PeakBytes}
	}
	for _, f := range ans.Frames {
		result.Frames = append(result.Frames, Frame{Second: f.Second, at: f.place})
	}
	result.Sheets, result.sheetPlaces = len(ans.Sheets), ans.Sheets
	result.frames, result.sheets = framesR, sheetsR
	// Each picture is checked as a JPEG without metadata within its bounds now, so that a result
	// holds no picture it would refuse later.
	for i := range result.Frames {
		if _, err := result.Frame(i); err != nil {
			return Result{Reason: ReasonFailed, MaxRSS: result.MaxRSS, PeakBytes: ans.PeakBytes}
		}
	}
	for i := range result.Sheets {
		if _, err := result.Sheet(i); err != nil {
			return Result{Reason: ReasonFailed, MaxRSS: result.MaxRSS, PeakBytes: ans.PeakBytes}
		}
	}
	return result
}

// sizeOf is the size of file, and whether it is within limit.
func sizeOf(file *os.File, limit int64) (int64, bool) {
	info, err := file.Stat()
	if err != nil {
		return 0, false
	}
	return info.Size(), info.Size() <= limit
}

// apart tells whether places all lie in a file of size bytes, none sharing a byte with another.
func apart(places []place, size int64) bool {
	sorted := slices.Clone(places)
	slices.SortFunc(sorted, func(a, b place) int { return cmp.Compare(a.Offset, b.Offset) })
	end := int64(0)
	for _, p := range sorted {
		if p.Offset < end || p.Size <= 0 || p.Size > size-p.Offset {
			return false
		}
		end = p.Offset + p.Size
	}
	return true
}

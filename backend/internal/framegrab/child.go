package framegrab

import (
	"bufio"
	"encoding/json"
	"io"
	"os"
	"time"

	"github.com/ghislain95/hippo/backend/internal/childproc"
)

// RunChild is the child process: it reads one request from stdin, takes the frames of the video
// of descriptor 3 into the file of descriptor 4 and their sheets into the one of descriptor 5,
// writes its answer as JSON to stdout and returns the exit code. It loads no configuration, opens
// no database and logs nothing. Above the memory limit of the request it exits at once with
// childproc.ExitMemory; past the soft stop of the request it stops decoding and answers with the
// frames it has.
func RunChild(stdin io.Reader, stdout io.Writer) int {
	started := time.Now()
	line, err := bufio.NewReader(io.LimitReader(stdin, maxRequest)).ReadBytes('\n')
	if err != nil {
		return childproc.ExitInput
	}
	var req request
	if json.Unmarshal(line, &req) != nil || !req.valid() {
		return childproc.ExitInput
	}
	watch := childproc.GuardEvery(req.MemoryLimit, req.MemoryLimit/softLimitDen*softLimitNum, watchInterval)
	defer watch.Stop()

	video := os.NewFile(videoDescriptor, "video")
	frames := os.NewFile(framesDescriptor, "frames")
	sheets := os.NewFile(sheetsDescriptor, "sheets")
	if video == nil || frames == nil || sheets == nil {
		return childproc.ExitInput
	}
	defer func() { _ = video.Close() }() // read only
	info, err := video.Stat()
	if err != nil || !info.Mode().IsRegular() {
		return childproc.ExitInput
	}

	softStop := started.Add(time.Duration(req.SoftStopMS) * time.Millisecond)
	framesOut, sheetsOut := bufio.NewWriterSize(frames, 256<<10), bufio.NewWriterSize(sheets, 256<<10)
	ans, err := grab(video, info.Size(), framesOut, sheetsOut, req, func() bool { return time.Now().After(softStop) })
	if err != nil {
		return exitOutput
	}
	for _, f := range []struct {
		buffered *bufio.Writer
		file     *os.File
	}{{framesOut, frames}, {sheetsOut, sheets}} {
		if f.buffered.Flush() != nil || f.file.Close() != nil {
			return exitOutput
		}
	}
	ans.PeakBytes = watch.Peak()
	if err := json.NewEncoder(stdout).Encode(ans); err != nil {
		return exitOutput
	}
	return 0
}

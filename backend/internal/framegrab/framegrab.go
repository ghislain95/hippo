// Package framegrab takes the frames of the video of a reel (RG-107): one picture per whole second
// of its first image track, up to MaxSeconds, each re-encoded as a JPEG without metadata, and the
// sheets of their numbered thumbnails that the analysis model chooses from (change reel-images,
// design D1, D2). Nothing else of the video leaves: a Picture is made by this package only, from
// bytes it encoded.
//
// A video is a hostile file. It is decoded in a child process of the same binary,
// `hippo grab-frames` (RunChild), bounded in memory and in time by internal/childproc, by the pure
// Go decoder github.com/gen2brain/h264, built without assembly (noasm_required.go). The parent,
// Grabber, hands the child the video as descriptor 3, the file of the frames as descriptor 4 and
// the one of the sheets as descriptor 5; no path crosses the process boundary. It is the only
// package that imports gen2brain/h264 and gen2brain/demux (depguard rule
// video-decoding-only-in-framegrab), and it sends nothing (rule framegrab-sends-nothing).
package framegrab

import "time"

const (
	// ChildCommand is the subcommand of the binary that takes the frames of one video (RunChild).
	ChildCommand = "grab-frames"
	// MaxSeconds is the last second a frame is taken at: a picture shown at or past
	// MaxSeconds+1 seconds makes the video too long (RG-107, five minutes).
	MaxSeconds = 300
	// MaxFrames is the most frames of a video, one per second from 0 to MaxSeconds.
	MaxFrames = MaxSeconds + 1
	// FrameWidth bounds the width of a frame of an upright video, the height of a landscape one.
	// A frame is never scaled up.
	FrameWidth = 720
	// FrameHeight bounds the height of a frame of an upright video, the width of a landscape one.
	FrameHeight = 1280
	// ThumbWidth is the width of the cell of a thumbnail on a sheet.
	ThumbWidth = 144
	// ThumbHeight is the height of the cell of a thumbnail on a sheet.
	ThumbHeight = 256
	// SheetColumns is the number of thumbnails across a sheet.
	SheetColumns = 8
	// SheetRows is the number of thumbnails down a sheet.
	SheetRows = 6
	// SheetGap is the black gap between two cells, in pixels.
	SheetGap = 2
	// SheetWidth and SheetHeight are the size of every sheet: 1166 × 1546, the size of the trial.
	SheetWidth  = SheetColumns*ThumbWidth + (SheetColumns-1)*SheetGap
	SheetHeight = SheetRows*ThumbHeight + (SheetRows-1)*SheetGap
	// FramesPerSheet is the number of cells of a sheet, MaxSheets the most sheets of a video.
	FramesPerSheet = SheetColumns * SheetRows
	MaxSheets      = (MaxFrames + FramesPerSheet - 1) / FramesPerSheet
	// FrameQuality is the JPEG quality of a frame.
	FrameQuality = 85
	// SheetQuality is the JPEG quality of a sheet.
	SheetQuality = 80
	// SizeLimit bounds the luma samples of a picture the decoder allocates: 1080 × 1920 rounded up
	// to whole macroblocks (68 × 120 of 16 × 16), so that a 1080p reel is decoded and nothing
	// larger.
	SizeLimit = 68 * 120 * 256
	// ChildMemoryLimit is the memory the runtime of the child may hold; above it, the child exits.
	ChildMemoryLimit = 160 << 20
	// Timeout bounds one grab, the spawn of the child included.
	Timeout = 60 * time.Second
	// SoftStop is how long the child decodes before it stops by itself and keeps the frames it has.
	SoftStop = 45 * time.Second
	// MaxSoftStop is the longest soft stop the child accepts: SoftStop, but for tests under the race
	// detector, whose decoding is many times slower and must not end as a partial one.
	MaxSoftStop = SoftStop * slowdown
	// MaxFramesBytes and MaxSheetsBytes bound the two files the child writes.
	MaxFramesBytes = 128 << 20
	MaxSheetsBytes = 16 << 20
)

// Reasons of a grab: ReasonOK, or why the video gives no frame.
const (
	ReasonOK       = "ok"
	ReasonNoVideo  = "no_video"  // no image track
	ReasonTooLong  = "too_long"  // a picture at or past MaxSeconds+1 seconds
	ReasonCodec    = "codec"     // an image track that is not AVC, or a video in fragments
	ReasonTooLarge = "too_large" // pictures over SizeLimit, tables over 4 MiB, files over their bounds
	ReasonDamaged  = "damaged"   // not an MP4, or a stream that cannot be decoded
	ReasonTimeout  = "timeout"   // the child ran beyond its time limit, or stopped with no frame
	ReasonMemory   = "memory"    // the child went over its memory limit
	ReasonFailed   = "failed"    // the child crashed or gave no valid answer
)

const (
	// softLimitNum of softLimitDen is the share of the memory limit at which the garbage collector
	// of the child works harder: 128 MiB of 160.
	softLimitNum, softLimitDen = 128, 160
	// watchInterval is how often the child samples its memory: each sample stops the world, and a
	// decoded picture grows by steps the limit already bounds (imagecopy, design D2).
	watchInterval = 10 * time.Millisecond
	maxTables     = 4 << 20 // bytes of the moov box, read before the demuxer does
	// maxSamples bounds the samples of all the tracks together, counted in the moov box before
	// the demuxer holds 32 bytes for each (4 MiB at most): 301 s at 60 pictures a second are
	// 18 060, and their sound 14 110 packets at 48 kHz, 28 220 at 96 kHz.
	maxSamples       = 1 << 17
	maxRequest       = 4 << 10
	maxAnswer        = 64 << 10
	childWaitDelay   = time.Second // for the pipes of a child killed at its time limit
	videoDescriptor  = 3           // exec.Cmd.ExtraFiles in this order
	framesDescriptor = 4
	sheetsDescriptor = 5
	exitOutput       = 3 // the child could not write a file nor its answer
)

// request is the line the child reads on its standard input: the limits of the parent, so that
// tests can lower them. The child refuses a limit above its constant.
type request struct {
	MemoryLimit uint64 `json:"memory_limit"`
	SoftStopMS  int64  `json:"soft_stop_ms"`
	FramesLimit int64  `json:"frames_limit"`
	SheetsLimit int64  `json:"sheets_limit"`
}

func (r request) valid() bool {
	return r.MemoryLimit > 0 && r.MemoryLimit <= ChildMemoryLimit &&
		r.SoftStopMS > 0 && r.SoftStopMS <= MaxSoftStop.Milliseconds() &&
		r.FramesLimit > 0 && r.FramesLimit <= MaxFramesBytes &&
		r.SheetsLimit > 0 && r.SheetsLimit <= MaxSheetsBytes
}

// place is where a picture lies in the file the child wrote.
type place struct {
	Offset int64 `json:"offset"`
	Size   int64 `json:"size"`
}

// framePlace is a frame and the second it was taken at.
type framePlace struct {
	Second int `json:"second"`
	place
}

// answer is what the child writes on its standard output.
type answer struct {
	Reason string `json:"reason"`
	// Seconds is how long the video lasts; Width and Height the size of its pictures.
	Seconds float64 `json:"seconds"`
	Width   int     `json:"width"`
	Height  int     `json:"height"`
	// Partial tells the child stopped at its soft stop, before the end of the video.
	Partial   bool         `json:"partial"`
	Frames    []framePlace `json:"frames"`
	Sheets    []place      `json:"sheets"`
	PeakBytes uint64       `json:"peak_bytes"`
}

// childReasons are the reasons the child gives: an answer with another one is not the child's.
var childReasons = map[string]bool{
	ReasonOK: true, ReasonNoVideo: true, ReasonTooLong: true, ReasonCodec: true,
	ReasonTooLarge: true, ReasonDamaged: true, ReasonTimeout: true,
}

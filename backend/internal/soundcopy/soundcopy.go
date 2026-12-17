// Package soundcopy takes the sound of a reel out of its video (RG-106): the packets of the first
// sound track of an MP4, copied as they are to an M4A whose tables are written anew. Nothing is
// decoded, and no byte of the image track is copied: a video whose sound shares a byte with
// another track is refused (change reel-voice, design D1).
//
// A video is a hostile file. Its tables are read in a child process of the same binary,
// `hippo copy-sound` (RunChild), bounded in memory and in time by internal/childproc. The parent,
// Copier, hands it the video as descriptor 3 and the sound as descriptor 4; no path crosses the
// process boundary.
package soundcopy

import "time"

const (
	// ChildCommand is the subcommand of the binary that copies one sound (RunChild).
	ChildCommand = "copy-sound"
	// MaxSeconds is the longest sound copied (RG-106).
	MaxSeconds = 300
	// ChildMemoryLimit is the memory the runtime of the child may hold; above it, the child exits.
	ChildMemoryLimit = 48 << 20
	// Timeout bounds one copy, the spawn of the child included.
	Timeout = 5 * time.Second
)

const (
	maxTables  = 4 << 20  // bytes of the moov box, held in memory
	maxTracks  = 16       // tracks of a video
	maxPackets = 20_000   // sound packets; 300 s at 48 kHz are 14 063
	maxSound   = 16 << 20 // bytes of the sound packets together
	// maxOutput bounds the M4A: its packets, and the header written for maxPackets.
	maxOutput = maxSound + 4*maxPackets + 4<<10
)

// Reasons of a copy: ReasonOK, or why the video gives no sound.
const (
	ReasonOK         = "ok"
	ReasonNoSound    = "no_sound"    // no sound track at all
	ReasonTooLong    = "too_long"    // over MaxSeconds
	ReasonTooLarge   = "too_large"   // more tables, tracks, packets or bytes than accepted
	ReasonFragmented = "fragmented"  // an MP4 in fragments, whose tables are not in one place
	ReasonCodec      = "codec"       // not one AAC description that is read
	ReasonDamaged    = "damaged"     // not an MP4, or tables that cannot be followed
	ReasonOutside    = "outside"     // a packet out of the file
	ReasonShared     = "shared"      // a sound packet that shares a byte with another packet
	ReasonTimeout    = "timeout"     // the child ran beyond its time limit
	ReasonMemory     = "memory"      // the child went over its memory limit
	ReasonCopyFailed = "copy_failed" // the child crashed or gave no valid answer
)

const (
	// softLimitNum of softLimitDen is the share of the memory limit at which the garbage collector
	// of the child works harder: 36 MiB of 48.
	softLimitNum, softLimitDen = 36, 48
	maxRequest                 = 4 << 10
	maxAnswer                  = 4 << 10
	childWaitDelay             = time.Second // for the pipes of a child killed at its time limit
	videoDescriptor            = 3           // exec.Cmd.ExtraFiles in this order
	soundDescriptor            = 4
	exitOutput                 = 3 // the child could not write the sound nor its answer
)

// request is the line the child reads on its standard input. The child refuses a limit above its
// constant.
type request struct {
	MemoryLimit uint64 `json:"memory_limit"`
}

func (r request) valid() bool { return r.MemoryLimit > 0 && r.MemoryLimit <= ChildMemoryLimit }

// answer is what the child writes on its standard output.
type answer struct {
	Reason string `json:"reason"`
	// Seconds is how long the sound lasts, Size the length of the M4A; both 0 without sound.
	Seconds float64 `json:"seconds"`
	Size    int64   `json:"size"`
	// SoundTracks is the number of sound tracks of the video: the first is copied.
	SoundTracks int    `json:"sound_tracks"`
	PeakBytes   uint64 `json:"peak_bytes"`
}

// childReasons are the reasons the child gives: an answer with another one is not the child's.
var childReasons = map[string]bool{
	ReasonOK: true, ReasonNoSound: true, ReasonTooLong: true, ReasonTooLarge: true, ReasonFragmented: true,
	ReasonCodec: true, ReasonDamaged: true, ReasonOutside: true, ReasonShared: true,
}

package framegrab

import (
	"encoding/binary"
	"errors"
	"io"
)

// refusal is why a video gives no frame: one of the reasons.
type refusal string

func (r refusal) Error() string { return "frames refused: " + string(r) }

const (
	boxHeader     = 8
	wideBoxHeader = 16
)

// checkTables reads the headers of the top-level boxes of a video of size bytes, as soundcopy
// does, before the demuxer reads anything: one moov box of maxTables bytes at most, whose tables
// the demuxer then holds in memory, announcing maxSamples samples at most, for which it then
// allocates; and no fragment, whose tables would lie outside it.
func checkTables(video io.ReaderAt, size uint64) error {
	var header [wideBoxHeader]byte
	var moov []byte
	for offset := uint64(0); offset < size; {
		left := size - offset
		if left < boxHeader {
			return refusal(ReasonDamaged)
		}
		if err := readAt(video, header[:min(left, wideBoxHeader)], offset); err != nil {
			return err
		}
		length, start := uint64(binary.BigEndian.Uint32(header[:])), uint64(boxHeader)
		switch {
		case length == 0: // up to the end of the file
			length = left
		case length == 1 && left >= wideBoxHeader:
			length, start = binary.BigEndian.Uint64(header[boxHeader:]), wideBoxHeader
		}
		if length < start || length > left {
			return refusal(ReasonDamaged)
		}
		switch string(header[4:8]) {
		case "moof":
			return refusal(ReasonCodec)
		case "moov":
			if moov != nil {
				return refusal(ReasonDamaged)
			}
			if length > maxTables {
				return refusal(ReasonTooLarge)
			}
			moov = make([]byte, length-start)
			if err := readAt(video, moov, offset+start); err != nil {
				return err
			}
		}
		offset += length
	}
	if moov == nil {
		return refusal(ReasonDamaged)
	}
	samples, err := countSamples(moov, 0)
	if err != nil {
		return err
	}
	if samples > maxSamples {
		return refusal(ReasonTooLarge)
	}
	return nil
}

// sampleContainers are the boxes on the way from moov to the sample sizes of a track.
var sampleContainers = map[string]bool{"trak": true, "mdia": true, "minf": true, "stbl": true}

// countSamples adds the sample counts of every sample size box (stsz, stz2) under b, the body of a
// moov box or of one of its sampleContainers at depth, whatever their number: the demuxer
// allocates by these counts, not by the bytes that follow them. A box that does not fit in its
// parent is damaged.
func countSamples(b []byte, depth int) (uint64, error) {
	var total uint64
	for len(b) > 0 {
		if len(b) < boxHeader {
			return 0, refusal(ReasonDamaged)
		}
		length, start := uint64(binary.BigEndian.Uint32(b)), uint64(boxHeader)
		if length == 1 && len(b) >= wideBoxHeader {
			length, start = binary.BigEndian.Uint64(b[boxHeader:]), wideBoxHeader
		}
		if length == 0 {
			length = uint64(len(b))
		}
		if length < start || length > uint64(len(b)) {
			return 0, refusal(ReasonDamaged)
		}
		body := b[start:length]
		switch kind := string(b[4:8]); {
		case kind == "stsz" || kind == "stz2":
			// version and flags, then the uniform size or the field size, then the count
			if len(body) < 12 {
				return 0, refusal(ReasonDamaged)
			}
			total += uint64(binary.BigEndian.Uint32(body[8:]))
		case sampleContainers[kind] && depth < len(sampleContainers):
			n, err := countSamples(body, depth+1)
			if err != nil {
				return 0, err
			}
			total += n
		}
		b = b[length:]
	}
	return total, nil
}

// readAt fills b from offset, which the caller has checked against the size of the video.
func readAt(video io.ReaderAt, b []byte, offset uint64) error {
	n, err := video.ReadAt(b, int64(offset)) //nolint:gosec // below the size of a file
	if n == len(b) {
		return nil
	}
	if errors.Is(err, io.EOF) {
		return refusal(ReasonDamaged)
	}
	return err
}

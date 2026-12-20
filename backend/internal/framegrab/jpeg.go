package framegrab

import (
	"encoding/binary"
	"errors"
	"io"
)

// errNotOurs: a picture is not a JPEG as image/jpeg writes it: a baseline frame, its tables, no
// application nor comment segment.
var errNotOurs = errors.New("not a frame of this package")

// maxJPEGHeader bounds the segments read before the scan: image/jpeg writes two quantisation
// tables, one frame header and four Huffman tables, under 700 bytes.
const maxJPEGHeader = 4 << 10

// jpegSize checks that the size bytes at r are a JPEG as image/jpeg encodes it, without any
// metadata (no APPn, no COM: no EXIF, XMP nor comment), and returns its width and height. It reads
// the segments before the scan and the last two bytes, nothing else: the parent never decodes a
// picture.
func jpegSize(r io.ReaderAt, size int64) (w, h int, err error) {
	if size < 4 {
		return 0, 0, errNotOurs
	}
	head := make([]byte, min(size, maxJPEGHeader))
	if n, err := r.ReadAt(head, 0); n != len(head) {
		return 0, 0, errors.Join(errNotOurs, err)
	}
	var end [2]byte
	if n, err := r.ReadAt(end[:], size-2); n != 2 {
		return 0, 0, errors.Join(errNotOurs, err)
	}
	if head[0] != 0xFF || head[1] != 0xD8 || end[0] != 0xFF || end[1] != 0xD9 {
		return 0, 0, errNotOurs
	}
	for b := head[2:]; ; {
		if len(b) < 4 || b[0] != 0xFF {
			return 0, 0, errNotOurs
		}
		marker, length := b[1], int(binary.BigEndian.Uint16(b[2:]))
		if length < 2 || len(b) < 2+length {
			return 0, 0, errNotOurs
		}
		body := b[4 : 2+length]
		switch marker {
		case 0xDB, 0xC4: // quantisation and Huffman tables
		case 0xC0: // baseline frame: precision, height, width
			if len(body) < 5 || w != 0 {
				return 0, 0, errNotOurs
			}
			h, w = int(binary.BigEndian.Uint16(body[1:])), int(binary.BigEndian.Uint16(body[3:]))
		case 0xDA: // the scan: what follows is entropy-coded data
			if w == 0 || h == 0 {
				return 0, 0, errNotOurs
			}
			return w, h, nil
		default: // APPn, COM, any other segment
			return 0, 0, errNotOurs
		}
		b = b[2+length:]
	}
}

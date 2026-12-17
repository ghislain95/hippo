package soundcopy

import (
	"encoding/binary"
	"errors"
	"io"
)

// refusal is why a video gives no sound: one of the reasons.
type refusal string

func (r refusal) Error() string { return "sound refused: " + string(r) }

const (
	boxHeader     = 8
	wideBoxHeader = 16
)

// readTables returns the body of the moov box of a video of size bytes. It reads the headers of
// the top-level boxes up to the last one: a fragment may follow the tables.
func readTables(video io.ReaderAt, size uint64) ([]byte, error) {
	var moov []byte
	var header [wideBoxHeader]byte
	for offset := uint64(0); offset < size; {
		left := size - offset
		if left < boxHeader {
			return nil, refusal(ReasonDamaged)
		}
		if err := readAt(video, header[:min(left, wideBoxHeader)], offset); err != nil {
			return nil, err
		}
		length, start := uint64(binary.BigEndian.Uint32(header[:])), uint64(boxHeader)
		switch {
		case length == 0: // up to the end of the file
			length = left
		case length == 1 && left >= wideBoxHeader:
			length, start = binary.BigEndian.Uint64(header[boxHeader:]), wideBoxHeader
		}
		if length < start || length > left {
			return nil, refusal(ReasonDamaged)
		}
		switch string(header[4:8]) {
		case "moof":
			return nil, refusal(ReasonFragmented)
		case "moov":
			if moov != nil {
				return nil, refusal(ReasonDamaged)
			}
			if length > maxTables {
				return nil, refusal(ReasonTooLarge)
			}
			moov = make([]byte, length-start)
			if err := readAt(video, moov, offset+start); err != nil {
				return nil, err
			}
		}
		offset += length
	}
	if moov == nil {
		return nil, refusal(ReasonDamaged)
	}
	return moov, nil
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

// eachBox gives the boxes that b is made of, and refuses one that is longer than b.
func eachBox(b []byte, visit func(kind string, body []byte) error) error {
	for len(b) > 0 {
		if len(b) < boxHeader {
			return refusal(ReasonDamaged)
		}
		length, start := uint64(binary.BigEndian.Uint32(b)), uint64(boxHeader)
		if length == 1 && len(b) >= wideBoxHeader {
			length, start = binary.BigEndian.Uint64(b[boxHeader:]), wideBoxHeader
		}
		if length < start || length > uint64(len(b)) {
			return refusal(ReasonDamaged)
		}
		if err := visit(string(b[4:8]), b[start:length]); err != nil {
			return err
		}
		b = b[length:]
	}
	return nil
}

// boxesOf returns the boxes of b whose kind is one of kinds. Two of the same kind are refused:
// another reader might follow the other one.
func boxesOf(b []byte, kinds ...string) (map[string][]byte, error) {
	found := make(map[string][]byte, len(kinds))
	err := eachBox(b, func(kind string, body []byte) error {
		for _, wanted := range kinds {
			if kind != wanted {
				continue
			}
			if _, twice := found[kind]; twice {
				return refusal(ReasonDamaged)
			}
			found[kind] = body
		}
		return nil
	})
	return found, err
}

// entriesOf returns the entries, of width bytes each, of a table that announces their number
// after skip bytes.
func entriesOf(body []byte, skip, width int) ([]byte, error) {
	if len(body) < skip+4 {
		return nil, refusal(ReasonDamaged)
	}
	count, entries := int(binary.BigEndian.Uint32(body[skip:])), body[skip+4:]
	if count > len(entries)/width {
		return nil, refusal(ReasonDamaged)
	}
	return entries[:count*width], nil
}

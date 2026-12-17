package soundtest

import (
	"encoding/binary"
	"errors"
	"fmt"
)

// Track is one track of a file, as Read gives it.
type Track struct {
	Handler string
	// Places are the first byte of each packet in the file and the one after its last.
	Places [][2]uint64
	// Timescale and Duration are those of its header.
	Timescale, Duration uint32
}

// Packets returns the packets of the track in file.
func (t Track) Packets(file []byte) [][]byte {
	packets := make([][]byte, len(t.Places))
	for i, place := range t.Places {
		packets[i] = file[place[0]:place[1]]
	}
	return packets
}

const maxPlaces = 1 << 20

// ErrTooManyPackets: Read gives up, on tables that announce more packets than it can list.
var ErrTooManyPackets = errors.New("too many packets to list")

// Read reads the tracks of an MP4 in the plainest way, one packet after the other. It shares no
// code with soundcopy, so that a test does not check the copy with the copy; it trusts the file,
// and gives an error for one it cannot follow.
func Read(file []byte) (tracks []Track, err error) {
	defer func() {
		if failure := recover(); failure != nil {
			tracks, err = nil, fmt.Errorf("read the file: %v", failure)
			if cause, ok := failure.(error); ok {
				err = fmt.Errorf("read the file: %w", cause)
			}
		}
	}()
	for _, trak := range find(file, "moov", "trak") {
		track := Track{Handler: string(find(trak, "mdia", "hdlr")[0][8:12])}
		header := find(trak, "mdia", "mdhd")[0]
		track.Timescale, track.Duration = binary.BigEndian.Uint32(header[12:]), binary.BigEndian.Uint32(header[16:])
		table := func(kind string) []byte { return find(trak, "mdia", "minf", "stbl", kind)[0] }
		at := func(b []byte, i uint32) uint32 { return binary.BigEndian.Uint32(b[4*uint64(i):]) }

		sizes, runs := table("stsz"), table("stsc")
		var offsets []uint64
		if wide := find(trak, "mdia", "minf", "stbl", "co64"); len(wide) > 0 {
			for i := range at(wide[0], 1) {
				offsets = append(offsets, binary.BigEndian.Uint64(wide[0][8+8*uint64(i):]))
			}
		} else {
			narrow := table("stco")
			for i := range at(narrow, 1) {
				offsets = append(offsets, uint64(at(narrow, 2+i)))
			}
		}
		packet, run := uint32(0), uint32(0)
		for i, offset := range offsets {
			for run+1 < at(runs, 1) && uint64(at(runs, 2+3*(run+1))) <= uint64(i)+1 {
				run++
			}
			for range at(runs, 2+3*run+1) {
				size := at(sizes, 1)
				if size == 0 {
					size = at(sizes, 3+packet)
				}
				if len(track.Places) == maxPlaces {
					panic(ErrTooManyPackets)
				}
				track.Places = append(track.Places, [2]uint64{offset, offset + uint64(size)})
				offset += uint64(size)
				packet++
			}
		}
		if packet != at(sizes, 2) {
			panic("the tables count different packets")
		}
		tracks = append(tracks, track)
	}
	return tracks, nil
}

// find returns the bodies of the boxes at path.
func find(b []byte, path ...string) [][]byte {
	var found [][]byte
	for len(b) > 0 {
		size, header := uint64(binary.BigEndian.Uint32(b)), uint64(8)
		switch size {
		case 0:
			size = uint64(len(b))
		case 1:
			size, header = binary.BigEndian.Uint64(b[8:]), 16
		}
		if string(b[4:8]) == path[0] {
			if body := b[header:size]; len(path) == 1 {
				found = append(found, body)
			} else {
				found = append(found, find(body, path[1:]...)...)
			}
		}
		b = b[size:]
	}
	return found
}

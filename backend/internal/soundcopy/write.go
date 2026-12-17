package soundcopy

import "encoding/binary"

// header writes all of the M4A that comes before the packets. Of the video it holds numbers only:
// those of the configuration, and the size of each packet.
func (s sound) header() []byte {
	ftyp := boxOf("ftyp", []byte("M4A "), be32(0), []byte("M4A mp42isom"))
	// The tables have the same length whatever the offset: a first writing gives it.
	offset := len(ftyp) + len(s.moov(0)) + boxHeader
	mdat := append(be32(boxHeader+s.bytes), "mdat"...)
	return joined(ftyp, s.moov(uint64(offset)), mdat)
}

// The boxes of one track whose packets follow each other from offset, each of 1 024 samples at
// the rate of the configuration.
func (s sound) moov(offset uint64) []byte {
	const (
		unity   = 0x00010000 // 1 in 16.16, for the speed and the matrix
		enabled = 7          // the track is enabled, in the movie and in its preview
		und     = 0x55C4     // undetermined language
		inFile  = 1          // the packets are in this file
	)
	rate, count := uint64(s.aac.hertz()), uint64(len(s.packets))
	duration := count * packetSamples
	matrix := joined(be32(unity), zeros(12), be32(unity), zeros(12), be32(0x40000000))

	sizes := make([]byte, 0, 4*len(s.packets))
	for _, packet := range s.packets {
		sizes = append(sizes, be32(packet.length)...)
	}
	stbl := boxOf("stbl",
		boxOf("stsd", be32(0), be32(1), s.entry()),
		boxOf("stts", be32(0), be32(1), be32(count), be32(packetSamples)),
		boxOf("stsc", be32(0), be32(1), be32(1), be32(count), be32(1)),
		boxOf("stsz", be32(0), be32(0), be32(count), sizes),
		boxOf("stco", be32(0), be32(1), be32(offset)),
	)
	return boxOf("moov",
		boxOf("mvhd", zeros(12), be32(rate), be32(duration), be32(unity), be16(0x0100), zeros(10), matrix, zeros(24), be32(2)),
		boxOf("trak",
			boxOf("tkhd", be32(enabled), zeros(8), be32(1), zeros(4), be32(duration), zeros(12), be16(0x0100), zeros(2), matrix, zeros(8)),
			boxOf("mdia",
				boxOf("mdhd", zeros(12), be32(rate), be32(duration), be16(und), zeros(2)),
				boxOf("hdlr", zeros(8), []byte("soun"), zeros(13)),
				boxOf("minf",
					boxOf("smhd", zeros(8)),
					boxOf("dinf", boxOf("dref", be32(0), be32(1), boxOf("url ", be32(inFile)))),
					stbl,
				),
			),
		),
	)
}

// entry is the description of the sound, written from its configuration alone.
func (s sound) entry() []byte {
	channels := s.aac.channels
	if channels == 7 {
		channels = 8 // 7.1
	}
	rate := s.aac.hertz()
	if rate > 0xFFFF {
		rate = 0 // out of the field; the configuration has it
	}
	const audioStreamType = 0x15
	config := tagged(5, s.aac.config())
	decoder := tagged(4, []byte{audioStream, audioStreamType}, zeros(11), config)
	stream := tagged(3, zeros(3), decoder, tagged(6, []byte{2}))
	return boxOf("mp4a", zeros(6), be16(1), zeros(8), be16(channels), be16(16), zeros(4), be32(uint64(rate)<<16),
		boxOf("esds", be32(0), stream))
}

func boxOf(kind string, parts ...[]byte) []byte {
	body := joined(parts...)
	return joined(be32(uint64(boxHeader+len(body))), []byte(kind), body)
}

// tagged is a descriptor of less than 128 bytes.
func tagged(tag byte, parts ...[]byte) []byte {
	body := joined(parts...)
	return joined([]byte{tag, byte(len(body))}, body) //nolint:gosec // see above
}

func joined(parts ...[]byte) []byte {
	var all []byte
	for _, part := range parts {
		all = append(all, part...)
	}
	return all
}

func zeros(n int) []byte { return make([]byte, n) }

// be32 writes n, which the checks of readSound keep below 2^32.
func be32(n uint64) []byte { return binary.BigEndian.AppendUint32(nil, uint32(n)) } //nolint:gosec // see above

func be16(n uint32) []byte { return binary.BigEndian.AppendUint16(nil, uint16(n)) } //nolint:gosec // constants and channels

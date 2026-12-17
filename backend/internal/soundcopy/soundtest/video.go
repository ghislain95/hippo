// Package soundtest builds fictional MP4 videos for the tests, and reads the files that
// soundcopy writes. Nothing in them can be played: the image packets hold ImageMarker, the sound
// packets the marker of their track, so that a test sees where each byte went. Nothing real
// enters the repository, which is public.
package soundtest

import (
	"bytes"
	"encoding/binary"
	"fmt"
	"math"
)

const (
	// ImageMarker fills every image packet.
	ImageMarker = "IMAGE-PACKET."
	// DescriptionMarker stands in the description of the sound when Video.MarkDescription is set.
	DescriptionMarker = "DESCRIPTION-OF-THE-SOUND"

	packetSamples  = 1024 // samples of an AAC packet
	soundPerChunk  = 21   // packets, about half a second
	imagesPerChunk = 15   // pictures, half a second
	imagesPerSec   = 30
	imageScale     = 15360
	imageSize      = 400 // bytes of an image packet, at least
)

// SoundMarker fills every packet of the sound track n, from 1.
func SoundMarker(n int) string { return fmt.Sprintf("SOUND-%d.", n) }

// Defect is one thing wrong in a Video.
type Defect string

// The defects of a video, each alone.
const (
	None                Defect = ""
	Fragmented          Defect = "a fragment after the tables"
	FragmentsAnnounced  Defect = "fragments announced by the tables"
	TwoDescriptions     Defect = "two descriptions of the sound"
	OtherCodec          Defect = "a sound that is not AAC"
	OtherStream         Defect = "an MP3 under the name of AAC"
	ConfigOtherObject   Defect = "an AAC object type that is not accepted"
	ConfigFreeRate      Defect = "an AAC rate out of the table"
	ConfigNoChannels    Defect = "an AAC configuration without channels"
	ConfigShortFrames   Defect = "an AAC configuration of 960 samples"
	ConfigCut           Defect = "an AAC configuration cut"
	ConfigMissing       Defect = "no AAC configuration"
	TimescaleZero       Defect = "a timescale of zero"
	BoxOverParent       Defect = "a box longer than the one that holds it"
	BoxUnderHeader      Defect = "a box shorter than its own header"
	EntriesOverBox      Defect = "more entries announced than its box holds"
	NoSizes             Defect = "no table of sizes"
	TwoSizes            Defect = "two tables of sizes"
	BothOffsets         Defect = "two tables of offsets"
	ChunksFromTwo       Defect = "a table of chunks that does not start at the first"
	OutsideByOffset     Defect = "a packet that starts after the file"
	OutsideBySize       Defect = "a packet that ends after the file"
	OutsideBySum        Defect = "a packet whose end overflows"
	ImageOutside        Defect = "an image packet out of the file"
	SoundOnImage        Defect = "a sound chunk at the place of an image chunk"
	SoundTouchesImage   Defect = "a sound packet that takes the first byte of an image"
	SoundTouchesEnd     Defect = "a sound packet that takes the last byte of an image"
	SoundOnSound        Defect = "two sound chunks at the same place"
	SoundTouchesSound   Defect = "a sound packet that takes one byte of the next"
	SoundOnSecondSound  Defect = "a sound chunk at the place of the second sound track"
	ImageTablesMissing  Defect = "an image track without table of offsets"
	ImageTablesCut      Defect = "an image track whose table of sizes is cut"
	ImageWithoutHandler Defect = "an image track that does not say what it is"
	TimesShort          Defect = "fewer packets in the table of times"
	ChunksShort         Defect = "fewer packets in the table of chunks"
	TwoTables           Defect = "two boxes of tables"
	NoTables            Defect = "no box of tables"
	TablesTooHeavy      Defect = "tables over 4 MiB"
	TooManyTracks       Defect = "seventeen tracks"
	Cut                 Defect = "the end of the file missing"
)

// Defects are all of them.
var Defects = []Defect{
	Fragmented,
	FragmentsAnnounced,
	TwoDescriptions,
	OtherCodec,
	OtherStream,
	ConfigOtherObject,
	ConfigFreeRate,
	ConfigNoChannels,
	ConfigShortFrames,
	ConfigCut,
	ConfigMissing,
	TimescaleZero,
	BoxOverParent,
	BoxUnderHeader,
	EntriesOverBox,
	NoSizes,
	TwoSizes,
	BothOffsets,
	ChunksFromTwo,
	OutsideByOffset,
	OutsideBySize,
	OutsideBySum,
	ImageOutside,
	SoundOnImage,
	SoundTouchesImage,
	SoundTouchesEnd,
	SoundOnSound,
	SoundTouchesSound,
	SoundOnSecondSound,
	ImageTablesMissing,
	ImageTablesCut,
	ImageWithoutHandler,
	TimesShort,
	ChunksShort,
	TwoTables,
	NoTables,
	TablesTooHeavy,
	TooManyTracks,
	Cut,
}

// Video is a fictional video. The zero value lasts two seconds, its tables before its packets,
// with one image track and one AAC-LC stereo sound track at 44 100 Hz.
type Video struct {
	// Packets is the number of packets of each sound track; 0 gives two seconds.
	Packets int
	// PacketSize is the size of every sound packet; 0 gives sizes that vary around 200 bytes.
	PacketSize int
	// ConstantSize writes PacketSize once for the whole table instead of once for each packet.
	ConstantSize bool
	// SoundTracks is the number of sound tracks; 0 gives one, NoSound none.
	SoundTracks int
	// ObjectType, Rate and Channels are those of the AAC configuration; 0 gives 2, 44 100 and 2.
	ObjectType, Rate, Channels int
	// PacketTime is the time the tables give to a packet, at the rate; 0 gives 1 024.
	PacketTime int
	// Timescale is the one of the header of the sound, a hostile number; 0 gives the rate.
	Timescale int
	// TablesLast puts the tables after the packets.
	TablesLast bool
	// WideOffsets writes the offsets on 64 bits; WideBoxes the size of the box of the packets.
	WideOffsets, WideBoxes bool
	// SoundFirst puts the sound track before the image track.
	SoundFirst bool
	// MarkDescription puts DescriptionMarker in the description of the sound, after its
	// configuration and in a box of its own.
	MarkDescription bool
	// Weight adds bytes that belong to no track until the file has this size.
	Weight int
	// Defect is what is wrong.
	Defect Defect
}

// NoSound is a Video.SoundTracks without any sound track.
const NoSound = -1

// Seconds is the number of packets that last at least seconds at rate.
func Seconds(seconds, rate int) int {
	return (seconds*rate + packetSamples - 1) / packetSamples
}

func (v Video) filled() Video {
	set := func(field *int, value int) {
		if *field == 0 {
			*field = value
		}
	}
	set(&v.SoundTracks, 1)
	set(&v.ObjectType, 2)
	set(&v.Rate, 44100)
	set(&v.Channels, 2)
	set(&v.PacketTime, packetSamples)
	set(&v.Timescale, v.Rate)
	set(&v.Packets, Seconds(2, v.Rate))
	if v.Defect == SoundOnSecondSound {
		v.SoundTracks = 2
	}
	return v
}

// Sound returns the packets of the sound track n, from 1, in their order.
func (v Video) Sound(n int) [][]byte {
	v = v.filled()
	packets := make([][]byte, v.Packets)
	for i := range packets {
		size := v.PacketSize
		if size == 0 {
			size = 180 + i%41
		}
		packets[i] = fill(fmt.Sprintf("%s%05d.", SoundMarker(n), i), size)
	}
	return packets
}

func (v Video) images() [][]byte {
	count := max(1, v.Packets*packetSamples*imagesPerSec/v.Rate)
	packets := make([][]byte, count)
	for i := range packets {
		packets[i] = fill(ImageMarker, imageSize+i%97)
	}
	return packets
}

func fill(marker string, size int) []byte {
	return bytes.Repeat([]byte(marker), size/len(marker)+1)[:size]
}

// track is one track while its tables are built.
type track struct {
	handler     string
	timescale   int
	packetTime  int
	perChunk    int
	packets     [][]byte
	description []byte
	offsets     []uint64
}

func (t *track) chunks() int { return (len(t.packets) + t.perChunk - 1) / t.perChunk }

func (t *track) chunk(i int) []byte {
	return bytes.Join(t.packets[i*t.perChunk:min((i+1)*t.perChunk, len(t.packets))], nil)
}

// Bytes builds the file.
func (v Video) Bytes() []byte {
	v = v.filled()
	tracks := []*track{{
		handler: "vide", timescale: imageScale, packetTime: imageScale / imagesPerSec, perChunk: imagesPerChunk,
		packets: v.images(), description: box("avc1", make([]byte, 78), box("avcC", []byte(ImageMarker))),
	}}
	for n := range max(0, v.SoundTracks) {
		tracks = append(tracks, &track{
			handler: "soun", timescale: v.Timescale, packetTime: v.PacketTime, perChunk: soundPerChunk,
			packets: v.Sound(n + 1), description: v.soundDescription(),
		})
	}
	if v.Defect == TooManyTracks {
		for len(tracks) < 17 {
			tracks = append(tracks, &track{handler: "meta", timescale: 1000, packetTime: 1000, perChunk: 1, description: box("mett")})
		}
	}

	packets := v.lay(tracks)
	mdat := box("mdat", packets)
	if v.WideBoxes {
		mdat = join(u32(1), []byte("mdat"), u64(uint64(len(packets))+16), packets)
	}
	header := len(mdat) - len(packets)
	ftyp := box("ftyp", []byte("isom"), u32(512), []byte("isomiso2avc1mp41"))
	moov := v.tables(tracks, 0, 0)
	before := len(ftyp)
	if !v.TablesLast {
		before += len(moov)
	}
	size := len(ftyp) + len(moov) + len(mdat)
	moov = v.tables(tracks, uint64(before+header), uint64(size))

	file := join(ftyp, moov, mdat)
	if v.TablesLast {
		file = join(ftyp, mdat, moov)
	}
	if v.Defect == Fragmented {
		file = join(file, box("moof", box("mfhd", u32(0), u32(1))), box("mdat", []byte(ImageMarker)))
	}
	if extra := v.Weight - len(file); extra >= 8 {
		file = join(file, box("free", make([]byte, extra-8)))
	}
	if v.Defect == Cut {
		file = file[:len(file)-100]
	}
	return file
}

// lay puts the chunks of the tracks in turn and keeps their places, from the first packet.
func (v Video) lay(tracks []*track) []byte {
	var packets bytes.Buffer
	for i, more := 0, true; more; i++ {
		more = false
		for _, t := range tracks {
			if i < t.chunks() {
				t.offsets = append(t.offsets, uint64(packets.Len()))
				packets.Write(t.chunk(i))
				more = true
			}
		}
	}
	return packets.Bytes()
}

// tables builds the moov box for packets that start at base in a file of size bytes.
func (v Video) tables(tracks []*track, base, size uint64) []byte {
	parts := [][]byte{box("mvhd", make([]byte, 100))}
	sounds := 0
	for _, t := range tracks {
		if t.handler == "soun" {
			sounds++
		}
		part := v.track(tracks, t, sounds, base, size)
		if t.handler == "soun" && v.SoundFirst && sounds == 1 {
			parts = append([][]byte{parts[0], part}, parts[1:]...)
			continue
		}
		parts = append(parts, part)
	}
	switch v.Defect {
	case FragmentsAnnounced:
		parts = append(parts, box("mvex", box("trex", make([]byte, 24))))
	case TablesTooHeavy:
		parts = append(parts, box("free", make([]byte, 4<<20)))
	case NoTables:
		return box("free", parts...)
	case TwoTables:
		return join(box("moov", parts...), box("moov", parts...))
	}
	return box("moov", parts...)
}

func (v Video) track(tracks []*track, t *track, sounds int, base, size uint64) []byte {
	first := t.handler == "soun" && sounds == 1
	is := func(d Defect) bool { return v.Defect == d && first }
	image := func(d Defect) bool { return v.Defect == d && t.handler == "vide" }

	timescale := u32(uint32(t.timescale))
	if is(TimescaleZero) {
		timescale = u32(0)
	}
	media := [][]byte{box("mdhd", u32(0), u32(0), u32(0), timescale, u32(uint32(len(t.packets)*t.packetTime)), u32(0))}
	if !image(ImageWithoutHandler) {
		media = append(media, box("hdlr", u32(0), u32(0), []byte(t.handler), make([]byte, 13)))
	}
	descriptions := join(u32(0), u32(1), t.description)
	if is(TwoDescriptions) {
		descriptions = join(u32(0), u32(2), t.description, t.description)
	}

	table := [][]byte{box("stsd", descriptions), v.times(t, is), v.sequence(t, is)}
	table = append(table, v.sizes(t, is, image)...)
	table = append(table, v.offsets(tracks, t, is, image, base, size)...)
	if is(BoxOverParent) {
		last := bytes.Clone(table[len(table)-1])
		binary.BigEndian.PutUint32(last, uint32(len(last)+1))
		table[len(table)-1] = last
	}
	if is(BoxUnderHeader) {
		table = append(table, join(u32(7), []byte("free")))
	}
	media = append(media, box("minf", box("stbl", table...)))
	return box("trak", box("tkhd", make([]byte, 84)), box("mdia", media...))
}

func (v Video) times(t *track, is func(Defect) bool) []byte {
	count := len(t.packets)
	if is(TimesShort) {
		count--
	}
	return box("stts", u32(0), u32(1), u32(uint32(count)), u32(uint32(t.packetTime)))
}

func (v Video) sequence(t *track, is func(Defect) bool) []byte {
	first, last := t.perChunk, len(t.packets)-(t.chunks()-1)*t.perChunk
	if len(t.packets) == 0 {
		return box("stsc", u32(0), u32(0))
	}
	if is(ChunksShort) {
		last++
	}
	start := uint32(1)
	if is(ChunksFromTwo) {
		start = 2
	}
	if t.chunks() == 1 {
		return box("stsc", u32(0), u32(1), u32(start), u32(uint32(last)), u32(1))
	}
	return box("stsc", u32(0), u32(2), u32(start), u32(uint32(first)), u32(1),
		u32(uint32(t.chunks())), u32(uint32(last)), u32(1))
}

func (v Video) sizes(t *track, is, image func(Defect) bool) [][]byte {
	if is(NoSizes) {
		return nil
	}
	if t.handler == "soun" && v.ConstantSize {
		return [][]byte{box("stsz", u32(0), u32(uint32(v.PacketSize)), u32(uint32(len(t.packets))))}
	}
	sizes := make([]uint32, len(t.packets))
	for i, packet := range t.packets {
		sizes[i] = uint32(len(packet))
	}
	switch {
	case is(OutsideBySize):
		sizes[len(sizes)-1] = math.MaxUint32
	case is(SoundTouchesImage): // the last packet of the first chunk, before the next image chunk
		sizes[min(t.perChunk, len(sizes))-1]++
	}
	entries := make([]byte, 0, 4*len(sizes))
	for _, size := range sizes {
		entries = binary.BigEndian.AppendUint32(entries, size)
	}
	count := uint32(len(sizes))
	if is(EntriesOverBox) {
		count++
	}
	if image(ImageTablesCut) {
		entries = entries[:len(entries)-4]
	}
	table := box("stsz", u32(0), u32(0), u32(count), entries)
	if is(TwoSizes) {
		return [][]byte{table, table}
	}
	return [][]byte{table}
}

func (v Video) offsets(tracks []*track, t *track, is, image func(Defect) bool, base, size uint64) [][]byte {
	if image(ImageTablesMissing) {
		return nil
	}
	offsets := make([]uint64, len(t.offsets))
	for i, offset := range t.offsets {
		offsets[i] = base + offset
	}
	wide := v.WideOffsets
	switch {
	case is(OutsideByOffset):
		offsets[len(offsets)-1] = size + 1
	case is(OutsideBySum):
		offsets[len(offsets)-1], wide = math.MaxUint64-10, true
	case image(ImageOutside):
		offsets[len(offsets)-1] = size - 1
	case is(SoundOnImage):
		offsets[1] = base + tracks[0].offsets[1]
	case is(SoundOnSound):
		offsets[1] = offsets[0]
	case is(SoundTouchesSound):
		offsets[1] = offsets[0] + uint64(len(t.chunk(0))) - 1
	case is(SoundTouchesEnd): // the second chunk, just after an image chunk
		offsets[1]--
	case is(SoundOnSecondSound):
		offsets[1] = base + tracks[2].offsets[1]
	}
	kind, entries := "stco", []byte{}
	for _, offset := range offsets {
		if wide {
			kind, entries = "co64", binary.BigEndian.AppendUint64(entries, offset)
		} else {
			entries = binary.BigEndian.AppendUint32(entries, uint32(offset))
		}
	}
	table := box(kind, u32(0), u32(uint32(len(offsets))), entries)
	if is(BothOffsets) {
		return [][]byte{table, box("co64", u32(0), u32(0))}
	}
	return [][]byte{table}
}

// soundDescription is the description of the sound: an mp4a entry and its esds box.
func (v Video) soundDescription() []byte {
	config := v.config()
	stream := byte(0x40) // AAC
	if v.Defect == OtherStream {
		stream = 0x6B // MP3
	}
	var specific []byte
	if v.Defect != ConfigMissing {
		specific = descriptor(5, config)
	}
	if v.MarkDescription {
		specific = descriptor(5, config, []byte(DescriptionMarker))
	}
	decoder := descriptor(4, []byte{stream, 0x15, 0, 0, 0}, u32(128000), u32(128000), specific)
	esds := box("esds", u32(0), descriptor(3, []byte{0, 1, 0}, decoder, descriptor(6, []byte{2})))
	entry := join(make([]byte, 6), []byte{0, 1}, make([]byte, 8), []byte{0, byte(v.Channels), 0, 16, 0, 0, 0, 0},
		u32(uint32(v.Rate)<<16), esds)
	if v.MarkDescription {
		entry = join(entry, box("free", []byte(DescriptionMarker)))
	}
	if v.Defect == OtherCodec {
		return box("ac-3", entry)
	}
	return box("mp4a", entry)
}

var rates = []int{96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350}

func rateIndex(rate int) uint32 {
	for i, r := range rates {
		if r == rate {
			return uint32(i)
		}
	}
	panic(fmt.Sprintf("soundtest: no AAC rate %d", rate))
}

// config is the AAC configuration, its fields put one after the other from the highest bit. Types
// 5 and 29 double the rate and are built on type 2.
func (v Video) config() []byte {
	object, rate, channels := uint32(v.ObjectType), rateIndex(v.Rate), uint32(v.Channels)
	switch v.Defect {
	case ConfigOtherObject:
		object = 1
	case ConfigFreeRate:
		return []byte{2<<3 | 15>>1, 1 << 7, 0x56, 0x22, 0x10}
	case ConfigNoChannels:
		channels = 0
	case ConfigCut:
		return []byte{2 << 3}
	}
	if object == 5 || object == 29 {
		return u32(object<<27 | rate<<23 | channels<<19 | rateIndex(2*v.Rate)<<15 | 2<<10)
	}
	config := object<<11 | rate<<7 | channels<<3
	if v.Defect == ConfigShortFrames {
		config |= 1 << 2
	}
	return []byte{byte(config >> 8), byte(config)}
}

func descriptor(tag byte, parts ...[]byte) []byte {
	body := join(parts...)
	return join([]byte{tag, 0x80, 0x80, 0x80, byte(len(body))}, body)
}

func box(kind string, parts ...[]byte) []byte {
	body := join(parts...)
	return join(u32(uint32(len(body)+8)), []byte(kind), body)
}

func join(parts ...[]byte) []byte { return bytes.Join(parts, nil) }

func u32(n uint32) []byte { return binary.BigEndian.AppendUint32(nil, n) }

func u64(n uint64) []byte { return binary.BigEndian.AppendUint64(nil, n) }

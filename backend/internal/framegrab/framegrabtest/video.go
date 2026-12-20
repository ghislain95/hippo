// Package framegrabtest gives the tests the fictional videos of backend/testdata/screen, made by its
// make-videos.sh, and the defects derived from them in code (reel-images, task 3.1): a cut file, a
// file without image track, tables that point out of the file, a picture too large, another codec,
// markers in the metadata and in the image packets. Nothing of a real reel is ever in them.
package framegrabtest

import (
	"bytes"
	"encoding/binary"
	"os"
	"path/filepath"
	"runtime"
	"testing"
)

// MaxTables is the largest moov box a video may have, the bound of internal/framegrab.
const MaxTables = 4 << 20

// Fixture reads the fictional video or cover name of backend/testdata/screen.
func Fixture(t testing.TB, name string) []byte {
	t.Helper()
	_, here, _, ok := runtime.Caller(0)
	if !ok {
		t.Fatal("no path of the package")
	}
	b, err := os.ReadFile(filepath.Join(filepath.Dir(here), "..", "..", "..", "testdata", "screen", name)) //nolint:gosec // a fixture of the repository, named by a test
	if err != nil {
		t.Fatal(err)
	}
	return b
}

// Markers written into a video by the tests: no picture may hold them.
const (
	MetadataMarker = "HIPPO-METADATA-MARKER"
	ImageMarker    = "HIPPO-IMAGE-PACKET-MARKER"
)

// box is an MP4 box of the moov tree: a container holds kids after its fixed prefix (8 bytes for
// stsd, 78 for a visual sample entry), a leaf its body.
type box struct {
	kind   string
	prefix []byte
	kids   []*box
	body   []byte
}

// containers are the boxes whose kids the tests walk, and the bytes before their kids.
var containers = map[string]int{
	"moov": 0, "trak": 0, "mdia": 0, "minf": 0, "stbl": 0, "edts": 0, "udta": 0,
	"stsd": 8, "avc1": 78, "avc3": 78, "hvc1": 78,
}

// parseBoxes reads the boxes of b; the tests only read videos of make-videos.sh.
func parseBoxes(t testing.TB, b []byte) []*box {
	t.Helper()
	var boxes []*box
	for len(b) > 0 {
		size := int(binary.BigEndian.Uint32(b))
		if size < 8 || size > len(b) {
			t.Fatalf("a box of %d bytes in %d", size, len(b))
		}
		x := &box{kind: string(b[4:8])}
		body := b[8:size]
		if skip, ok := containers[x.kind]; ok {
			x.prefix = append([]byte(nil), body[:skip]...)
			x.kids = parseBoxes(t, body[skip:])
		} else {
			x.body = append([]byte(nil), body...)
		}
		boxes = append(boxes, x)
		b = b[size:]
	}
	return boxes
}

func (x *box) bytes() []byte {
	var body []byte
	if _, ok := containers[x.kind]; ok {
		body = append(body, x.prefix...)
		for _, kid := range x.kids {
			body = append(body, kid.bytes()...)
		}
	} else {
		body = x.body
	}
	out := binary.BigEndian.AppendUint32(nil, uint32(8+len(body))) //nolint:gosec // a test video
	return append(append(out, x.kind...), body...)
}

// find returns the first box of kind under x, depth first.
func (x *box) find(kind string) *box {
	for _, kid := range x.kids {
		if kid.kind == kind {
			return kid
		}
		if found := kid.find(kind); found != nil {
			return found
		}
	}
	return nil
}

// mp4File is a video split into its top-level boxes, its moov tree read.
type mp4File struct {
	top      []*box
	moov     *box
	moovSize int // as read, so that the chunk offsets follow a change of it
}

func readMP4(t testing.TB, b []byte) *mp4File {
	t.Helper()
	f := &mp4File{}
	for b := b; len(b) > 0; {
		size := int(binary.BigEndian.Uint32(b))
		if string(b[4:8]) == "moov" {
			f.moov = parseBoxes(t, b[:size])[0]
			f.top = append(f.top, f.moov)
		} else {
			f.top = append(f.top, &box{kind: string(b[4:8]), body: append([]byte(nil), b[8:size]...)})
		}
		b = b[size:]
	}
	if f.moov == nil {
		t.Fatal("no moov box")
	}
	return f
}

// videoTrack is the trak whose handler is vide.
func (f *mp4File) videoTrack(t testing.TB) *box {
	t.Helper()
	for _, trak := range f.moov.kids {
		if trak.kind == "trak" && string(trak.find("hdlr").body[8:12]) == "vide" {
			return trak
		}
	}
	t.Fatal("no video track")
	return nil
}

// bytes writes the file again; the chunk offsets move with the size of the moov box when it comes
// before the media, as make-videos.sh writes it.
func (f *mp4File) bytes(t testing.TB) []byte {
	t.Helper()
	before := 0
	for _, x := range f.top {
		if x == f.moov {
			break
		}
		before += len(x.bytes())
	}
	var out []byte
	for _, x := range f.top {
		if x == f.moov {
			out = append(out, f.shifted(t).bytes()...)
		} else {
			out = append(out, x.bytes()...)
		}
	}
	return out
}

// shifted is the moov box with its chunk offsets moved by the change of its own size.
func (f *mp4File) shifted(t testing.TB) *box {
	t.Helper()
	delta := len(f.moov.bytes()) - f.moovSize
	if delta == 0 || f.moovSize == 0 {
		return f.moov
	}
	for _, trak := range f.moov.kids {
		if trak.kind != "trak" {
			continue
		}
		stco := trak.find("stco")
		if stco == nil {
			t.Fatal("no stco")
		}
		for i := 8; i+4 <= len(stco.body); i += 4 {
			offset := int(binary.BigEndian.Uint32(stco.body[i:]))
			binary.BigEndian.PutUint32(stco.body[i:], uint32(offset+delta)) //nolint:gosec // a test video
		}
	}
	f.moovSize = len(f.moov.bytes())
	return f.moov
}

// Patched gives the video b changed by change, through its moov tree.
func Patched(t testing.TB, b []byte, change func(f *mp4File)) []byte {
	t.Helper()
	f := readMP4(t, b)
	f.moovSize = len(f.moov.bytes())
	change(f)
	return f.bytes(t)
}

// Stretched gives the video b whose image samples each last num/den times as long as they did.
func Stretched(t testing.TB, b []byte, num, den uint64) []byte {
	t.Helper()
	return Patched(t, b, func(f *mp4File) {
		stts := f.videoTrack(t).find("stts").body
		for i := 12; i+4 <= len(stts); i += 8 { // version and flags, count, then (count, delta)
			delta := uint64(binary.BigEndian.Uint32(stts[i:]))
			binary.BigEndian.PutUint32(stts[i:], uint32(delta*num/den)) //nolint:gosec // a test video
		}
	})
}

// WithSPS gives the video b whose AVC description holds sps as its only sequence parameter set.
func WithSPS(t testing.TB, b []byte, sps []byte) []byte {
	t.Helper()
	return Patched(t, b, func(f *mp4File) {
		avcC := f.videoTrack(t).find("avcC")
		old := avcC.body
		spsCount := int(old[5] & 0x1f)
		rest := old[6:]
		for range spsCount {
			rest = rest[2+int(binary.BigEndian.Uint16(rest)):]
		}
		body := append([]byte{1, 66, 0, 51, 0xFF, 0xE1}, binary.BigEndian.AppendUint16(nil, uint16(len(sps)))...) //nolint:gosec // a test SPS
		body = append(body, sps...)
		avcC.body = append(body, rest[:1+2+int(binary.BigEndian.Uint16(rest[1:]))]...) // one PPS, the old one
	})
}

// bitWriter writes the bits of a parameter set.
type bitWriter struct {
	b []byte
	n int
}

func (w *bitWriter) bit(v uint32) {
	if w.n%8 == 0 {
		w.b = append(w.b, 0)
	}
	if v != 0 {
		w.b[len(w.b)-1] |= 0x80 >> (w.n % 8)
	}
	w.n++
}

func (w *bitWriter) bits(v uint32, n int) {
	for i := n - 1; i >= 0; i-- {
		w.bit(v >> i & 1)
	}
}

func (w *bitWriter) ue(v uint32) {
	v++
	n := 0
	for x := v; x > 1; x >>= 1 {
		n++
	}
	w.bits(0, n)
	w.bits(v, n+1)
}

// BaselineSPS is a sequence parameter set of the baseline profile for w × h macroblocks.
func BaselineSPS(w, h uint32) []byte {
	var bw bitWriter
	bw.bits(0x67, 8) // NAL header: a reference sequence parameter set
	bw.bits(66, 8)   // profile_idc: baseline
	bw.bits(0, 8)    // constraint flags
	bw.bits(51, 8)   // level_idc
	bw.ue(0)         // seq_parameter_set_id
	bw.ue(0)         // log2_max_frame_num_minus4
	bw.ue(2)         // pic_order_cnt_type
	bw.ue(1)         // max_num_ref_frames
	bw.bit(0)        // gaps_in_frame_num_value_allowed_flag
	bw.ue(w - 1)     // pic_width_in_mbs_minus1
	bw.ue(h - 1)     // pic_height_in_map_units_minus1
	bw.bit(1)        // frame_mbs_only_flag
	bw.bit(1)        // direct_8x8_inference_flag
	bw.bit(0)        // frame_cropping_flag
	bw.bit(0)        // vui_parameters_present_flag
	bw.bit(1)        // rbsp_stop_one_bit
	return bw.b
}

// Defects are derived from a fixture, for the reasons of a refusal and as seeds of the fuzz test.
func Defects(t testing.TB, b []byte) map[string][]byte {
	t.Helper()
	return map[string][]byte{
		"cut": b[:len(b)/2],
		"no image track": Patched(t, b, func(f *mp4File) {
			copy(f.videoTrack(t).find("hdlr").body[8:12], "text")
		}),
		"tables out of the file": Patched(t, b, func(f *mp4File) {
			stco := f.videoTrack(t).find("stco").body
			binary.BigEndian.PutUint32(stco[8:], 0xFFFFFF00)
		}),
		"moov over 4 MiB": Patched(t, b, func(f *mp4File) {
			f.moov.kids = append(f.moov.kids, &box{kind: "free", body: make([]byte, MaxTables)})
		}),
		"an SPS of 2160 × 3840": WithSPS(t, b, BaselineSPS(2160/16, 3840/16)),
		"an image track that is not AVC": Patched(t, b, func(f *mp4File) {
			f.videoTrack(t).find("stsd").kids[0].kind = "hvc1"
		}),
		"fragments":  append(append([]byte(nil), b...), 0, 0, 0, 8, 'm', 'o', 'o', 'f'),
		"not an MP4": []byte("this is a text, not a video of a reel"),
		"too long":   Stretched(t, b, 40, 1),
		// 2^23 samples of one byte announced in 12 bytes, the file made long enough for them by a
		// free box: the demuxer would hold 32 bytes for each, 256 MiB.
		"a uniform stsz of 2^23 samples": UniformSizes(t, b, 1<<23, true),
		// Sizes of 4 bits: 2^23 - 2^16 samples in a moov under 4 MiB, 289 MiB in the demuxer.
		"a 4-bit stz2": CompactSizes(t, b, 1<<23-1<<16),
	}
}

// UniformSizes gives the video b whose image track announces count samples of one byte each, in a
// stsz box of 20 bytes; padded, the file is made long enough for them by a free box at its end.
func UniformSizes(t testing.TB, b []byte, count uint32, padded bool) []byte {
	t.Helper()
	return Patched(t, b, func(f *mp4File) {
		stsz := f.videoTrack(t).find("stsz")
		stsz.body = binary.BigEndian.AppendUint32(binary.BigEndian.AppendUint32(make([]byte, 4), 1), count)
		if padded {
			f.top = append(f.top, &box{kind: "free", body: make([]byte, count)})
		}
	})
}

// CompactSizes gives the video b whose image track gives the sizes of n samples on 4 bits each,
// in a stz2 box in place of its stsz.
func CompactSizes(t testing.TB, b []byte, n uint32) []byte {
	t.Helper()
	return Patched(t, b, func(f *mp4File) {
		stbl := f.videoTrack(t).find("stbl")
		body := append(make([]byte, 7), 4) // version and flags, reserved, field size
		body = binary.BigEndian.AppendUint32(body, n)
		for i, kid := range stbl.kids {
			if kid.kind == "stsz" {
				stbl.kids[i] = &box{kind: "stz2", body: append(body, make([]byte, n/2)...)}
			}
		}
	})
}

// WithMarkers gives the video b with a marker in its metadata, over the name of the encoder in
// its moov box, and one in its image packets, over the x264 options its first picture carries in a
// message the decoder skips; and the two markers.
func WithMarkers(t testing.TB, b []byte) (video []byte, markers []string) {
	t.Helper()
	out := append([]byte(nil), b...)
	for _, m := range []struct{ old, marker string }{{"Lavf", MetadataMarker}, {"x264 - core", ImageMarker}} {
		at := bytes.Index(out, []byte(m.old))
		if at < 0 || bytes.Count(out, []byte(m.old)) != 1 {
			t.Fatalf("%q is not once in the video", m.old)
		}
		n := 0
		for at+n < len(out) && n < len(m.marker) && out[at+n] >= 0x20 && out[at+n] < 0x7F {
			n++
		}
		if n < 10 {
			t.Fatalf("%q is followed by %d characters only", m.old, n)
		}
		copy(out[at:], m.marker[:n])
		markers = append(markers, m.marker[:n])
	}
	return out, markers
}

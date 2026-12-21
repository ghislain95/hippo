package framegrab

import (
	"bytes"
	"image"
	"image/jpeg"
	"slices"
	"testing"
)

// fullLimits are the bounds of production.
var fullLimits = request{MemoryLimit: ChildMemoryLimit, SoftStopMS: SoftStop.Milliseconds(), FramesLimit: MaxFramesBytes, SheetsLimit: MaxSheetsBytes}

func never() bool { return false }

// grabbed takes the frames of file in this process.
func grabbed(t testing.TB, file []byte, limits request, stop func() bool) (ans answer, frames, sheets []byte) {
	t.Helper()
	var f, s bytes.Buffer
	ans, err := grab(bytes.NewReader(file), int64(len(file)), &f, &s, limits, stop)
	if err != nil {
		t.Fatalf("grab: %v", err)
	}
	return ans, f.Bytes(), s.Bytes()
}

// pictures checks each place of ans against its file, as the parent does, and decodes the JPEG
// there with the decoder of the standard library.
func pictures(t testing.TB, file []byte, places []place) []image.Image {
	t.Helper()
	var images []image.Image
	end := int64(0)
	for _, p := range places {
		if p.Offset != end || p.Size <= 0 || p.Offset+p.Size > int64(len(file)) {
			t.Fatalf("a picture at %d of %d bytes in %d, after %d", p.Offset, p.Size, len(file), end)
		}
		end = p.Offset + p.Size
		b := file[p.Offset:end]
		w, h, err := jpegSize(bytes.NewReader(b), p.Size)
		if err != nil {
			t.Fatalf("a picture that is not a JPEG without metadata: %v", err)
		}
		img, err := jpeg.Decode(bytes.NewReader(b))
		if err != nil || img.Bounds().Dx() != w || img.Bounds().Dy() != h {
			t.Fatalf("a JPEG of %d × %d that decodes as %v: %v", w, h, img.Bounds(), err)
		}
		images = append(images, img)
	}
	if end != int64(len(file)) {
		t.Fatalf("%d bytes written beyond the pictures", int64(len(file))-end)
	}
	return images
}

func placesOf(frames []framePlace) []place {
	var places []place
	for _, f := range frames {
		places = append(places, f.place)
	}
	return places
}

func secondsOf(frames []framePlace) []int {
	var seconds []int
	for _, f := range frames {
		seconds = append(seconds, f.Second)
	}
	return seconds
}

func upTo(n int) []int {
	var s []int
	for i := range n {
		s = append(s, i)
	}
	return s
}

// luma is the brightness of the pixel at p, 0 to 255.
func luma(img image.Image, p image.Point) int {
	r, g, b, _ := img.At(p.X, p.Y).RGBA()
	return int((299*r + 587*g + 114*b) / 1000 >> 8)
}

func TestGrab(t *testing.T) {
	// Parallel, subtests included: each decodes in this process, reads only its fixture and
	// depends on no time; the race detector makes the decoding about 25 times slower.
	t.Parallel()
	for _, tc := range []struct {
		name          string
		video         string
		seconds       int
		width, height int
	}{
		{"an upright reel keeps its size", "short-12s.mp4", 12, 720, 1280},
		{"a 1080p reel is scaled down to 720 × 1280", "large-1080.mp4", 10, 720, 1280},
		{"a landscape video fits in 1280 × 720", "landscape-1920.mp4", 4, 1280, 720},
		{"a small video is never scaled up", "small-480.mp4", 4, 480, 854},
	} {
		t.Run("one frame per whole second, numbered by it: "+tc.name, func(t *testing.T) {
			t.Parallel()
			ans, frames, sheets := grabbed(t, fixture(t, tc.video), fullLimits, never)
			if ans.Reason != ReasonOK || ans.Partial || ans.Seconds < float64(tc.seconds) || ans.Seconds > float64(tc.seconds)+0.1 {
				t.Fatalf("answer %+v; want ok for %d s", ans, tc.seconds)
			}
			if got := secondsOf(ans.Frames); !slices.Equal(got, upTo(tc.seconds)) {
				t.Errorf("frames at %v; want one per second from 0", got)
			}
			for i, img := range pictures(t, frames, placesOf(ans.Frames)) {
				if img.Bounds().Dx() != tc.width || img.Bounds().Dy() != tc.height {
					t.Fatalf("frame %d of %v; want %d × %d", i, img.Bounds(), tc.width, tc.height)
				}
			}
			if sheets := pictures(t, sheets, ans.Sheets); len(sheets) != 1 {
				t.Errorf("%d sheets; want 1", len(sheets))
			}
		})
	}

	t.Run("301 frames at most, on 7 sheets of 1166 × 1546 that number them", func(t *testing.T) {
		t.Parallel()
		// One picture a second, from 0 to 300 s: the most a video gives.
		ans, frames, sheets := grabbed(t, fixture(t, "frames-301s.mp4"), fullLimits, never)
		if ans.Reason != ReasonOK || !slices.Equal(secondsOf(ans.Frames), upTo(MaxFrames)) {
			t.Fatalf("answer %s with frames at %v; want ok and 301 frames", ans.Reason, secondsOf(ans.Frames))
		}
		pictures(t, frames, placesOf(ans.Frames))
		images := pictures(t, sheets, ans.Sheets)
		if len(images) != MaxSheets {
			t.Fatalf("%d sheets; want %d", len(images), MaxSheets)
		}
		for i, img := range images {
			if img.Bounds() != image.Rect(0, 0, 1166, 1546) {
				t.Fatalf("sheet %d of %v; want 1166 × 1546", i, img.Bounds())
			}
			for cell := range FramesPerSheet {
				second := i*FramesPerSheet + cell
				box := cellOf(cell)
				if second >= MaxFrames {
					if l := luma(img, box.Min.Add(image.Pt(70, 128))); l > 25 {
						t.Errorf("sheet %d, empty cell %d is not black: %d", i, cell, l)
					}
					continue
				}
				// The thumbnail fills its cell: the background of the video (#224466) shows past
				// the number.
				if l := luma(img, box.Min.Add(image.Pt(130, 20))); l < 40 || l > 85 {
					t.Errorf("sheet %d, cell %d: the background reads %d", i, cell, l)
				}
				for d, digit := range digitsOf(second) {
					at := digitAt(box.Min.X, box.Min.Y, d)
					for row, bits := range glyphs[digit] {
						for col := range glyphWidth {
							centre := at.Add(image.Pt(col*digitScale+digitScale/2, row*digitScale+digitScale/2))
							lit, l := bits&(1<<(glyphWidth-1-col)) != 0, luma(img, centre)
							if lit && l < 130 || !lit && l > 80 {
								t.Fatalf("sheet %d, the number %d: cell (%d, %d) of its digit %d reads %d", i, second, col, row, digit, l)
							}
						}
					}
				}
			}
		}
	})

	t.Run("a landscape thumbnail is letterboxed in black", func(t *testing.T) {
		t.Parallel()
		ans, _, sheets := grabbed(t, fixture(t, "landscape-1920.mp4"), fullLimits, never)
		img := pictures(t, sheets, ans.Sheets)[0]
		// 1280 × 720 in 144 × 256: 144 × 81, from row 87 of its cell. The video is #333333.
		for _, c := range []struct {
			at       image.Point
			from, to int
		}{{image.Pt(72, 60), 0, 25}, {image.Pt(72, 100), 35, 70}, {image.Pt(72, 200), 0, 25}} {
			if l := luma(img, c.at); l < c.from || l > c.to {
				t.Errorf("at %v the luma is %d; want %d to %d", c.at, l, c.from, c.to)
			}
		}
	})

	for name, reason := range map[string]string{
		"cut":                            ReasonDamaged,
		"no image track":                 ReasonNoVideo,
		"tables out of the file":         ReasonDamaged,
		"moov over 4 MiB":                ReasonTooLarge,
		"an SPS of 2160 × 3840":          ReasonTooLarge,
		"an image track that is not AVC": ReasonCodec,
		"fragments":                      ReasonCodec,
		"not an MP4":                     ReasonDamaged,
		"too long":                       ReasonTooLong,
		"a uniform stsz of 2^23 samples": ReasonTooLarge,
		"a 4-bit stz2":                   ReasonTooLarge,
	} {
		t.Run("a refused video gives its reason and no frame: "+name, func(t *testing.T) {
			t.Parallel()
			video := defects(t, fixture(t, "short-12s.mp4"))[name]
			ans, frames, sheets := grabbed(t, video, fullLimits, never)
			if ans.Reason != reason || len(ans.Frames) != 0 || len(ans.Sheets) != 0 || len(frames) != 0 || len(sheets) != 0 {
				t.Errorf("answer %s with %d frames, %d bytes; want %s and none", ans.Reason, len(ans.Frames), len(frames), reason)
			}
		})
	}

	t.Run("a video too long gives its length", func(t *testing.T) {
		t.Parallel()
		ans, _, _ := grabbed(t, defects(t, fixture(t, "short-12s.mp4"))["too long"], fullLimits, never)
		if ans.Reason != ReasonTooLong || ans.Seconds < 479.9 || ans.Seconds > 480.1 {
			t.Errorf("answer %+v; want too_long at 480 s", ans)
		}
	})

	t.Run("an empty video is damaged", func(t *testing.T) {
		t.Parallel()
		if ans, _, _ := grabbed(t, nil, fullLimits, never); ans.Reason != ReasonDamaged {
			t.Errorf("answer %s; want damaged", ans.Reason)
		}
	})

	t.Run("the soft stop keeps the frames taken", func(t *testing.T) {
		t.Parallel()
		pics := 0
		stop := func() bool { pics++; return pics > 35 } // 35 pictures of 10 a second: 4 frames
		ans, frames, sheets := grabbed(t, fixture(t, "short-12s.mp4"), fullLimits, stop)
		if ans.Reason != ReasonOK || !ans.Partial || !slices.Equal(secondsOf(ans.Frames), upTo(4)) {
			t.Fatalf("answer %s, partial %v, frames at %v; want ok, partial, 0 to 3", ans.Reason, ans.Partial, secondsOf(ans.Frames))
		}
		pictures(t, frames, placesOf(ans.Frames))
		if len(pictures(t, sheets, ans.Sheets)) != 1 {
			t.Error("no sheet for the frames taken")
		}
	})

	t.Run("a soft stop before any frame is a timeout", func(t *testing.T) {
		t.Parallel()
		ans, frames, _ := grabbed(t, fixture(t, "short-12s.mp4"), fullLimits, func() bool { return true })
		if ans.Reason != ReasonTimeout || len(ans.Frames) != 0 || len(frames) != 0 {
			t.Errorf("answer %s with %d frames; want timeout and none", ans.Reason, len(ans.Frames))
		}
	})

	for name, limits := range map[string]request{
		"frames": {FramesLimit: 50_000, SheetsLimit: MaxSheetsBytes},
		"sheets": {FramesLimit: MaxFramesBytes, SheetsLimit: 10_000},
	} {
		t.Run("a file over its bound is too large: "+name, func(t *testing.T) {
			t.Parallel()
			ans, _, _ := grabbed(t, fixture(t, "short-12s.mp4"), limits, never)
			if ans.Reason != ReasonTooLarge || len(ans.Frames) != 0 {
				t.Errorf("answer %s with %d frames; want too_large and none", ans.Reason, len(ans.Frames))
			}
		})
	}

	t.Run("no picture holds a byte of the metadata nor of the image packets", func(t *testing.T) {
		t.Parallel()
		video, markers := withMarkers(t, fixture(t, "short-12s.mp4"))
		ans, frames, sheets := grabbed(t, video, fullLimits, never)
		if ans.Reason != ReasonOK || len(ans.Frames) != 12 {
			t.Fatalf("answer %s with %d frames; want ok and 12", ans.Reason, len(ans.Frames))
		}
		for _, marker := range markers {
			if bytes.Contains(frames, []byte(marker)) || bytes.Contains(sheets, []byte(marker)) {
				t.Errorf("a picture holds %q", marker)
			}
		}
		for _, b := range [][]byte{frames, sheets} {
			if bytes.Contains(b, []byte("Lavf")) || bytes.Contains(b, []byte("x264")) {
				t.Error("a picture holds the name of the encoder of the video")
			}
		}
	})
}

func TestJPEGSize(t *testing.T) {
	var plain bytes.Buffer
	if err := jpeg.Encode(&plain, image.NewRGBA(image.Rect(0, 0, 30, 20)), &jpeg.Options{Quality: 85}); err != nil {
		t.Fatal(err)
	}
	b := plain.Bytes()
	if w, h, err := jpegSize(bytes.NewReader(b), int64(len(b))); err != nil || w != 30 || h != 20 {
		t.Fatalf("jpegSize: %d × %d, %v; want 30 × 20", w, h, err)
	}
	segment := func(marker byte, body string) []byte {
		out := []byte{0xFF, marker, 0, byte(2 + len(body))}
		return append(out, body...)
	}
	for name, file := range map[string][]byte{
		"an EXIF segment":    slices.Concat(b[:2], segment(0xE1, "Exif\x00\x00"), b[2:]),
		"a JFIF segment":     slices.Concat(b[:2], segment(0xE0, "JFIF\x00"), b[2:]),
		"an XMP segment":     slices.Concat(b[:2], segment(0xE1, "http://ns.adobe.com/xap/1.0/\x00"), b[2:]),
		"a comment":          slices.Concat(b[:2], segment(0xFE, "a comment"), b[2:]),
		"a progressive JPEG": bytes.Replace(b, []byte{0xFF, 0xC0}, []byte{0xFF, 0xC2}, 1),
		"no end":             b[:len(b)-2],
		"no start":           b[2:],
		"nothing":            nil,
	} {
		t.Run("a JPEG that this package did not write is refused: "+name, func(t *testing.T) {
			if _, _, err := jpegSize(bytes.NewReader(file), int64(len(file))); err == nil {
				t.Error("jpegSize: no error")
			}
		})
	}
}

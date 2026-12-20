package framegrab

import (
	"bytes"
	"testing"
)

// FuzzGrab checks, on any file, that the grab ends without a panic and within its bounds: a reason
// of the child; no picture with a refusal; with frames, at most 301 of them, one per second in the
// order of the video, each a JPEG without metadata within the size of a frame, and their sheets.
// A refusal may follow frames already written: the parent then drops both files.
// Its seeds are the small fictional videos and their defects (design D15):
//
//	go test -tags noasm -run '^$' -fuzz FuzzGrab -fuzztime 10m ./internal/framegrab/
func FuzzGrab(f *testing.F) {
	for _, name := range []string{"small-480.mp4", "landscape-1920.mp4", "short-12s.mp4"} {
		f.Add(fixture(f, name))
	}
	for name, video := range defects(f, fixture(f, "small-480.mp4")) {
		switch name {
		case "moov over 4 MiB", "a uniform stsz of 2^23 samples", "a 4-bit stz2":
			// Megabytes of zeros teach the fuzzer nothing and slow it down a thousand times; the
			// bombs of samples come in small, with the same tables, below.
		default:
			f.Add(video)
		}
	}
	small := fixture(f, "small-480.mp4")
	f.Add(uniformSizes(f, small, 1<<23, false))
	f.Add(compactSizes(f, small, 1<<18))
	f.Fuzz(func(t *testing.T, file []byte) {
		pics := 0
		stop := func() bool { pics++; return pics > 400 } // the soft stop, counted, not timed
		ans, frames, sheets := grabbed(t, file, fullLimits, stop)
		if !childReasons[ans.Reason] {
			t.Fatalf("reason %q", ans.Reason)
		}
		if ans.Reason != ReasonOK {
			// A stream refused in its middle leaves the bytes written before: the parent closes
			// both files of a refusal, unread.
			if len(ans.Frames) != 0 || len(ans.Sheets) != 0 {
				t.Fatalf("%s with %d frames and %d sheets", ans.Reason, len(ans.Frames), len(ans.Sheets))
			}
			return
		}
		n := len(ans.Frames)
		if n == 0 || n > MaxFrames || len(ans.Sheets) != (n+FramesPerSheet-1)/FramesPerSheet ||
			ans.Width <= 0 || ans.Height <= 0 || int64(ans.Width)*int64(ans.Height) > SizeLimit {
			t.Fatalf("answer %+v", ans)
		}
		bw, bh := frameBounds(ans.Width, ans.Height)
		for i, frame := range ans.Frames {
			if frame.Second < 0 || frame.Second > MaxSeconds || i > 0 && frame.Second <= ans.Frames[i-1].Second {
				t.Fatalf("frame %d at %d s", i, frame.Second)
			}
			if w, h := checked(t, frames, frame.place); w > bw || h > bh {
				t.Fatalf("frame %d of %d × %d, for a video of %d × %d", i, w, h, ans.Width, ans.Height)
			}
		}
		for i, sheet := range ans.Sheets {
			if w, h := checked(t, sheets, sheet); w != SheetWidth || h != SheetHeight {
				t.Fatalf("sheet %d of %d × %d", i, w, h)
			}
		}
	})
}

// checked is the size of the JPEG at p in file, which it must lie in, without metadata.
func checked(t *testing.T, file []byte, p place) (int, int) {
	t.Helper()
	if p.Offset < 0 || p.Size <= 0 || p.Size > int64(len(file))-p.Offset {
		t.Fatalf("a picture at %d of %d bytes in %d", p.Offset, p.Size, len(file))
	}
	w, h, err := jpegSize(bytes.NewReader(file[p.Offset:p.Offset+p.Size]), p.Size)
	if err != nil {
		t.Fatalf("a picture that is not a JPEG without metadata: %v", err)
	}
	return w, h
}

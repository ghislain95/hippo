package extraction_test

import (
	"bytes"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"math"
	"math/rand/v2"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
)

// BenchmarkCoverCopy measures the copy of a cover under the limits of production (item-covers design
// D6, task 3.4), on images made here: copy-KB is the weight of the copy, child-held-MB the highest
// memory the runtime of the child held, child-rss-MB its resident set at its peak. The images of 8
// million pixels are the largest accepted. A progressive JPEG is made by jpegtran, and skipped without
// it. Run it without -race, which changes the memory of the child:
//
//	go test -tags noasm -run '^$' -bench CoverCopy -benchtime 5x ./internal/extraction/
func BenchmarkCoverCopy(b *testing.B) {
	jpegOf := func(img image.Image) []byte {
		var buf bytes.Buffer
		if err := jpeg.Encode(&buf, img, &jpeg.Options{Quality: 90}); err != nil {
			b.Fatal(err)
		}
		return buf.Bytes()
	}
	pngOf := func(img image.Image) []byte {
		var buf bytes.Buffer
		if err := png.Encode(&buf, img); err != nil {
			b.Fatal(err)
		}
		return buf.Bytes()
	}
	progressive := func(file []byte) []byte {
		path, err := exec.LookPath("jpegtran")
		if err != nil {
			b.Skip("no jpegtran: no progressive JPEG measured")
		}
		cmd := exec.CommandContext(b.Context(), path, "-progressive")
		cmd.Stdin = bytes.NewReader(file)
		out, err := cmd.Output()
		if err != nil {
			b.Fatal(err)
		}
		return out
	}
	for _, m := range []struct {
		name string
		file func() []byte
	}{
		{"share-1200x630-jpeg", func() []byte { return jpegOf(scene(1200, 630, 6)) }},
		{"share-1200x630-jpeg-grainy", func() []byte { return jpegOf(scene(1200, 630, 40)) }},
		{"reel-1080x1920-jpeg", func() []byte { return jpegOf(scene(1080, 1920, 6)) }},
		{"video-1280x720-jpeg", func() []byte { return jpegOf(scene(1280, 720, 6)) }},
		{"8Mpx-3264x2448-jpeg", func() []byte { return jpegOf(scene(3264, 2448, 6)) }},
		{"8Mpx-3264x2448-jpeg-progressive", func() []byte { return progressive(jpegOf(scene(3264, 2448, 6))) }},
		{"8Mpx-3264x2448-png-8bit", func() []byte { return pngOf(scene(3264, 2448, 6)) }},
		{"8Mpx-3264x2448-png-16bit", func() []byte { return pngOf(deep(scene(3264, 2448, 6))) }},
		{"2Mpx-1600x1200-jpeg-progressive", func() []byte { return progressive(jpegOf(scene(1600, 1200, 6))) }},
		{"4Mpx-2400x1600-jpeg-progressive", func() []byte { return progressive(jpegOf(scene(2400, 1600, 6))) }},
	} {
		b.Run(m.name, func(b *testing.B) {
			dir := b.TempDir()
			path := filepath.Join(dir, "image")
			if err := os.WriteFile(path, m.file(), 0o600); err != nil {
				b.Fatal(err)
			}
			in, err := os.Open(path)
			if err != nil {
				b.Fatal(err)
			}
			defer func() { _ = in.Close() }()
			out, err := os.Create(filepath.Join(dir, "copy"))
			if err != nil {
				b.Fatal(err)
			}
			defer func() { _ = out.Close() }()
			copier := imagecopy.NewCopier([]string{os.Args[0], imagecopy.ChildCommand}, extraction.CoverLimits())
			var worst imagecopy.Result
			reasons := map[string]int{}
			start := time.Now()
			for b.Loop() {
				res, err := copier.Copy(b.Context(), in, out)
				if err != nil {
					b.Fatal(err)
				}
				reasons[res.Reason]++
				worst.PeakBytes, worst.MaxRSS, worst.Size = max(worst.PeakBytes, res.PeakBytes), max(worst.MaxRSS, res.MaxRSS), max(worst.Size, res.Size)
			}
			b.Logf("reasons %v", reasons)
			b.ReportMetric(float64(time.Since(start).Milliseconds())/float64(b.N), "copy-ms")
			b.ReportMetric(float64(worst.PeakBytes)/(1<<20), "child-held-MB")
			b.ReportMetric(float64(worst.MaxRSS)/(1<<20), "child-rss-MB")
			b.ReportMetric(float64(worst.Size)/(1<<10), "copy-KB")
		})
	}
}

// scene is a fictional photo: soft shapes of several sizes, edges, and a grain of the given strength.
func scene(width, height, grain int) *image.NRGBA {
	img := image.NewNRGBA(image.Rect(0, 0, width, height))
	rng := rand.New(rand.NewPCG(1, 2))
	for y := range height {
		v := float64(y) / float64(height)
		for x := range width {
			u := float64(x) / float64(width)
			light := 128 + 60*math.Sin(7*u+3*v) + 35*math.Sin(31*u*v+11*v) + 15*math.Sin(140*u+90*v)
			if math.Hypot(u-0.6, v-0.4) < 0.2 {
				light -= 50
			}
			shade := func(offset float64) uint8 {
				return uint8(min(255, max(0, light+offset+float64(rng.IntN(2*grain+1)-grain))))
			}
			img.SetNRGBA(x, y, color.NRGBA{R: shade(25 * u), G: shade(0), B: shade(-40 * v), A: 255})
		}
	}
	return img
}

// deep is img with 16 bits per channel.
func deep(img image.Image) image.Image {
	out := image.NewNRGBA64(img.Bounds())
	for y := range img.Bounds().Dy() {
		for x := range img.Bounds().Dx() {
			out.Set(x, y, img.At(x, y))
		}
	}
	return out
}

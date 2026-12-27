package imagecopy

import (
	"bytes"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"os"
	"path/filepath"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
)

// copied is the copy of file, that of a shared preview when preview is set.
func copied(t *testing.T, file []byte, preview bool) image.Image {
	t.Helper()
	req := defaultRequest()
	req.EraseFooter = preview
	var out bytes.Buffer
	ans, err := copyImage(bytes.NewReader(file), int64(len(file)), &out, req)
	if err != nil || ans.Reason != ReasonOK {
		t.Fatalf("copyImage = %+v, %v", ans, err)
	}
	img, err := jpeg.Decode(&out)
	if err != nil {
		t.Fatal(err)
	}
	return img
}

// darkRows counts the rows of img, from the row top to the row bottom, that hold something else than white.
func darkRows(img image.Image, top, bottom int) (n int) {
	b := img.Bounds()
	for y := top; y < bottom; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			if color.GrayModel.Convert(img.At(x, y)).(color.Gray).Y < 0xE0 {
				n++
				break
			}
		}
	}
	return n
}

func TestEraseFooter(t *testing.T) {
	text := image.Rect(56, 262, 950, 290)
	for _, tc := range []struct {
		name   string
		file   []byte
		footer image.Rectangle // in the copy
		erased bool
	}{
		{"the line alone at the bottom of a post", imagetest.PostCard(), imagetest.PostFooter, true},
		{
			"that of a larger preview, scaled down", imagetest.Lines(2048, 2048, image.Rect(112, 524, 1900, 580), image.Rect(112, 1888, 968, 1940)),
			image.Rect(86, 1445, 741, 1486), true,
		},
		{"the last line of a text, a paragraph below the others", imagetest.Lines(1024, 1024, text, image.Rect(56, 852, 900, 880), image.Rect(56, 944, 484, 970)), image.Rect(56, 944, 484, 970), false},
		{"a line just above the bottom", imagetest.Lines(1024, 1024, text, image.Rect(56, 890, 484, 916)), image.Rect(56, 890, 484, 916), false},
		{"a line that is not at the bottom", imagetest.Lines(1024, 1024, text, image.Rect(56, 800, 484, 826)), image.Rect(56, 800, 484, 826), false},
		{"a block higher than a line", imagetest.Lines(1024, 1024, text, image.Rect(56, 910, 484, 980)), image.Rect(56, 910, 484, 980), false},
		{"the bottom line of a view of a video", imagetest.Lines(1024, 576, text, image.Rect(56, 530, 484, 550)), image.Rect(56, 530, 484, 550), false},
		{
			"a line in a picture with a border", imagetest.Lines(1024, 1024, text, image.Rect(0, 0, 8, 1024), image.Rect(56, 944, 484, 970)),
			image.Rect(56, 944, 484, 970), false,
		},
		{"the only line of a picture", imagetest.Lines(1024, 1024, image.Rect(56, 944, 484, 970)), image.Rect(56, 944, 484, 970), false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			whole, got := copied(t, tc.file, false), copied(t, tc.file, true)
			b := got.Bounds()
			if n := darkRows(whole, tc.footer.Min.Y, tc.footer.Max.Y); n < tc.footer.Dy()-2 {
				t.Fatalf("the captured image kept %d rows of its line, want all %d", n, tc.footer.Dy())
			}
			if n := darkRows(got, tc.footer.Min.Y-8, b.Max.Y); (n == 0) != tc.erased {
				t.Errorf("%d rows left of the line, erased must be %t", n, tc.erased)
			}
			above := tc.footer.Min.Y - 24
			if n, want := darkRows(got, 0, above), darkRows(whole, 0, above); n != want {
				t.Errorf("%d rows above the line, want the %d of the whole picture", n, want)
			}
		})
	}

	card, err := png.Decode(bytes.NewReader(imagetest.PostCard()))
	if err != nil {
		t.Fatal(err)
	}
	t.Run("a preview received as a JPEG", func(t *testing.T) {
		// The strong quality loss leaves noise around the line, which must go with it.
		for _, quality := range []int{90, 60} {
			var file bytes.Buffer
			if err := jpeg.Encode(&file, card, &jpeg.Options{Quality: quality}); err != nil {
				t.Fatal(err)
			}
			if n := darkRows(copied(t, file.Bytes(), true), 900, 1024); n != 0 {
				t.Errorf("quality %d: %d rows left of the line", quality, n)
			}
		}
	})
	t.Run("a dark preview", func(t *testing.T) {
		dark := image.NewRGBA(card.Bounds())
		for i, v := range card.(*image.RGBA).Pix {
			dark.Pix[i] = 0xFF - v
			if i%4 == 3 {
				dark.Pix[i] = v
			}
		}
		var file bytes.Buffer
		if err := png.Encode(&file, dark); err != nil {
			t.Fatal(err)
		}
		middle := image.Pt((imagetest.PostFooter.Min.X+imagetest.PostFooter.Max.X)/2, (imagetest.PostFooter.Min.Y+imagetest.PostFooter.Max.Y)/2)
		whole, got := rgbaAt(copied(t, file.Bytes(), false), middle.X, middle.Y), rgbaAt(copied(t, file.Bytes(), true), middle.X, middle.Y)
		if whole.R < 0x80 || got.R > 0x10 {
			t.Errorf("the line is %v, then %v; want light, then the dark background", whole, got)
		}
	})

	for name, file := range map[string][]byte{
		"an empty picture": imagetest.Lines(1024, 1024), "one pixel": imagetest.PNG(1, 1),
		"a photo": imagetest.QuadrantJPEG(1024, 1024), "a gradient": imagetest.PNG(1024, 1024),
	} {
		t.Run(name+" is copied whole", func(t *testing.T) {
			if whole, got := copied(t, file, false), copied(t, file, true); !samePixels(whole, got) {
				t.Error("the copy of a preview differs from that of a captured image")
			}
		})
	}

	// The fictional pictures of the paid trial, laid out after the real previews that were seen.
	pictures, err := filepath.Glob("../../testdata/eval/*-reddit-preview-*/preview.png")
	if err != nil || len(pictures) != 4 {
		t.Fatalf("%d previews in the eval set, %v; want 4", len(pictures), err)
	}
	for _, name := range pictures {
		t.Run(filepath.Base(filepath.Dir(name)), func(t *testing.T) {
			file, err := os.ReadFile(name)
			if err != nil {
				t.Fatal(err)
			}
			whole, got := copied(t, file, false), copied(t, file, true)
			if darkRows(whole, 900, 1024) == 0 || darkRows(got, 900, 1024) != 0 {
				t.Errorf("%d rows at the bottom, then %d; want some, then none", darkRows(whole, 900, 1024), darkRows(got, 900, 1024))
			}
			if n, want := darkRows(got, 0, 880), darkRows(whole, 0, 880); n != want {
				t.Errorf("%d rows of text, want all %d", n, want)
			}
		})
	}
}

func samePixels(a, b image.Image) bool {
	if a.Bounds() != b.Bounds() {
		return false
	}
	for y := a.Bounds().Min.Y; y < a.Bounds().Max.Y; y++ {
		for x := a.Bounds().Min.X; x < a.Bounds().Max.X; x++ {
			if a.At(x, y) != b.At(x, y) {
				return false
			}
		}
	}
	return true
}

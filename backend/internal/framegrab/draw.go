package framegrab

import (
	"image"
	"image/color"

	"golang.org/x/image/draw"
)

// fit is the size of a w×h picture within bw×bh, its proportions kept, never scaled up, never
// below one pixel.
func fit(w, h, bw, bh int) (int, int) {
	if w <= bw && h <= bh {
		return w, h
	}
	// Scaled by the smaller of bw/w and bh/h, compared without division.
	if int64(bw)*int64(h) <= int64(bh)*int64(w) {
		return bw, max(1, int((int64(h)*int64(bw)+int64(w)/2)/int64(w)))
	}
	return max(1, int((int64(w)*int64(bh)+int64(h)/2)/int64(h))), bh
}

// frameBounds is the box a frame of a w×h video fits in: 720 × 1280, or 1280 × 720 for a
// landscape video.
func frameBounds(w, h int) (int, int) {
	if w > h {
		return FrameHeight, FrameWidth
	}
	return FrameWidth, FrameHeight
}

// scaler scales pictures down, in two steps as internal/imagecopy does: an integer box reduction
// when the factor is 2 or more, which averages blocks and is the anti-aliasing filter, then
// draw.ApproxBiLinear to the exact size, which needs no buffer of the size of the source. It
// keeps its images from one picture to the next.
type scaler struct {
	boxed, out *image.RGBA
}

// scale returns src at w×h; the result is src itself when sizes are equal, else an image the next
// call reuses.
func (s *scaler) scale(src *image.RGBA, w, h int) *image.RGBA {
	b := src.Bounds()
	if b.Dx() == w && b.Dy() == h {
		return src
	}
	mid := src
	if k := min(b.Dx()/w, b.Dy()/h); k >= 2 {
		s.boxed = reuse(s.boxed, (b.Dx()+k-1)/k, (b.Dy()+k-1)/k)
		boxReduce(s.boxed, src, k)
		mid = s.boxed
		if mid.Bounds().Dx() == w && mid.Bounds().Dy() == h {
			return mid
		}
	}
	s.out = reuse(s.out, w, h)
	draw.ApproxBiLinear.Scale(s.out, s.out.Bounds(), mid, mid.Bounds(), draw.Src, nil)
	return s.out
}

// reuse returns img when it is w×h, else a new image of that size.
func reuse(img *image.RGBA, w, h int) *image.RGBA {
	if img != nil && img.Bounds().Dx() == w && img.Bounds().Dy() == h {
		return img
	}
	return image.NewRGBA(image.Rect(0, 0, w, h))
}

// boxReduce averages the k×k blocks of src, opaque, into dst, whose size is src's divided by k
// rounded up: the blocks of the last row and column may be smaller.
func boxReduce(dst, src *image.RGBA, k int) {
	w, h := src.Bounds().Dx(), src.Bounds().Dy()
	dw := dst.Bounds().Dx()
	sums := make([]int, 3*dw)
	for dy := range dst.Bounds().Dy() {
		clear(sums)
		y0, y1 := dy*k, min((dy+1)*k, h)
		for y := y0; y < y1; y++ {
			row := src.Pix[y*src.Stride:][:4*w]
			for x := range w {
				p := sums[3*(x/k):][:3]
				p[0] += int(row[4*x])
				p[1] += int(row[4*x+1])
				p[2] += int(row[4*x+2])
			}
		}
		out := dst.Pix[dy*dst.Stride:][:4*dw]
		for dx := range dw {
			n := (min((dx+1)*k, w) - dx*k) * (y1 - y0)
			p := sums[3*dx:][:3]
			o := out[4*dx:][:4]
			o[0], o[1], o[2], o[3] = uint8((p[0]+n/2)/n), uint8((p[1]+n/2)/n), uint8((p[2]+n/2)/n), 0xFF //nolint:gosec // averages of bytes
		}
	}
}

// Colours of a sheet: black gaps and letterboxes, the number of a cell yellow on a black box.
var (
	black  = color.RGBA{A: 0xFF}
	yellow = color.RGBA{R: 0xFF, G: 0xE0, A: 0xFF}
)

// Each digit is drawn from a glyph of 5 × 7 cells, each cell digitScale pixels square: 15 × 21
// pixels, about the 20 pixels of the trial, without a font nor a dependency.
const (
	glyphWidth, glyphHeight = 5, 7
	digitScale              = 3
	digitGap                = digitScale // between two digits
	numberPad               = 2          // the black box around the digits
)

// glyphs are the ten digits, a row of five cells per byte, the leftmost cell in the bit 4.
var glyphs = [10][glyphHeight]uint8{
	{0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110}, // 0
	{0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110}, // 1
	{0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0b01000, 0b11111}, // 2
	{0b11111, 0b00010, 0b00100, 0b00010, 0b00001, 0b10001, 0b01110}, // 3
	{0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010}, // 4
	{0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110}, // 5
	{0b00110, 0b01000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110}, // 6
	{0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000}, // 7
	{0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110}, // 8
	{0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00010, 0b01100}, // 9
}

// digitsOf are the decimal digits of n ≥ 0, the first one first.
func digitsOf(n int) []int {
	if n == 0 {
		return []int{0}
	}
	var digits []int
	for ; n > 0; n /= 10 {
		digits = append([]int{n % 10}, digits...)
	}
	return digits
}

// digitAt is the top left pixel of the i-th digit of a number drawn at (x, y).
func digitAt(x, y, i int) image.Point {
	return image.Pt(x+numberPad+i*(glyphWidth*digitScale+digitGap), y+numberPad)
}

// drawNumber draws n at (x, y): yellow digits on a black box.
func drawNumber(dst *image.RGBA, x, y, n int) {
	digits := digitsOf(n)
	box := image.Rect(x, y,
		x+2*numberPad+len(digits)*glyphWidth*digitScale+(len(digits)-1)*digitGap,
		y+2*numberPad+glyphHeight*digitScale)
	draw.Draw(dst, box, image.NewUniform(black), image.Point{}, draw.Src)
	for i, d := range digits {
		at := digitAt(x, y, i)
		for row, bits := range glyphs[d] {
			for col := range glyphWidth {
				if bits&(1<<(glyphWidth-1-col)) == 0 {
					continue
				}
				cell := image.Rect(0, 0, digitScale, digitScale).Add(at.Add(image.Pt(col*digitScale, row*digitScale)))
				draw.Draw(dst, cell, image.NewUniform(yellow), image.Point{}, draw.Src)
			}
		}
	}
}

// cellOf is the rectangle of the i-th cell of a sheet, in reading order.
func cellOf(i int) image.Rectangle {
	col, row := i%SheetColumns, i/SheetColumns
	at := image.Pt(col*(ThumbWidth+SheetGap), row*(ThumbHeight+SheetGap))
	return image.Rect(0, 0, ThumbWidth, ThumbHeight).Add(at)
}

// sheet is the sheet being filled: its image, black, and the cells drawn.
type sheet struct {
	img   *image.RGBA
	cells int
	thumb scaler
}

// add draws frame, a picture of the video at its frame size, as the next thumbnail, letterboxed
// in its cell, with second written at its top left.
func (s *sheet) add(frame *image.RGBA, second int) {
	if s.img == nil {
		s.img = image.NewRGBA(image.Rect(0, 0, SheetWidth, SheetHeight))
	}
	if s.cells == 0 {
		draw.Draw(s.img, s.img.Bounds(), image.NewUniform(black), image.Point{}, draw.Src)
	}
	cell := cellOf(s.cells)
	b := frame.Bounds()
	w, h := fit(b.Dx(), b.Dy(), ThumbWidth, ThumbHeight)
	thumb := s.thumb.scale(frame, w, h)
	at := cell.Min.Add(image.Pt((ThumbWidth-w)/2, (ThumbHeight-h)/2))
	draw.Draw(s.img, image.Rect(0, 0, w, h).Add(at), thumb, image.Point{}, draw.Src)
	drawNumber(s.img, cell.Min.X, cell.Min.Y, second)
	s.cells++
}

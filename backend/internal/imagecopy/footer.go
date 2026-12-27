package imagecopy

import (
	"image"
	"image/color"
	"image/draw"
)

// The preview that an iPhone makes of a post of Reddit ends with a line like « 214 votes · 0 commentaires »,
// whose count is false: the AI took it for a fact, even told not to (RG-154, link-preview design D4). It is
// looked for, never supposed: a picture that is not laid out this way is left whole.

// Where that line is, in hundredths of the height of the picture.
const (
	footerFrom   = 88 // it starts at this height or lower
	footerHeight = 5  // it is this high at most
	footerGap    = 8  // it stands under an empty band of this height at least: two paragraphs are closer
	footerHalo   = 1  // what a JPEG blurs around it goes too, up to this height above it
	// footerContrast is how much a channel differs from the background where something is drawn: more than
	// the noise of a JPEG on a flat colour.
	footerContrast = 24
)

// eraseFooter paints over the last line of img with its background when img is square and that line is
// thin, alone at the very bottom, under a wide empty band with something above it.
func eraseFooter(img *image.RGBA) {
	b := img.Bounds()
	height := b.Dy()
	if b.Dx() != height {
		return
	}
	background := img.RGBAAt(b.Min.X, b.Max.Y-1)
	// up returns the first row, from y upwards, that is empty or not, -1 when there is none.
	up := func(y int, empty bool) int {
		for y >= 0 && emptyRow(img, b.Min.Y+y, background) != empty {
			y--
		}
		return y
	}
	last := up(height-1, false)
	gapEnd := up(last, true)
	above := up(gapEnd, false)
	switch {
	case above < 0: // nothing at all, one block that reaches the top, or that line alone
	case (gapEnd+1)*100 < height*footerFrom:
	case (last-gapEnd)*100 > height*footerHeight:
	case (gapEnd-above)*100 < height*footerGap:
	default:
		from := b.Min.Y + gapEnd + 1 - height*footerHalo/100
		draw.Draw(img, image.Rect(b.Min.X, from, b.Max.X, b.Max.Y), image.NewUniform(background), image.Point{}, draw.Src)
	}
}

// emptyRow tells whether the row y of img holds nothing but background.
func emptyRow(img *image.RGBA, y int, background color.RGBA) bool {
	b := img.Bounds()
	row := img.Pix[img.PixOffset(b.Min.X, y):][:4*b.Dx()]
	for i := 0; i < len(row); i += 4 {
		if differ(row[i], background.R) || differ(row[i+1], background.G) || differ(row[i+2], background.B) {
			return false
		}
	}
	return true
}

func differ(a, b uint8) bool {
	return max(a, b)-min(a, b) > footerContrast
}

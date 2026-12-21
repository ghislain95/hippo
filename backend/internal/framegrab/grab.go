package framegrab

import (
	"bytes"
	"errors"
	"image"
	"image/jpeg"
	"io"
	"time"

	"github.com/gen2brain/demux/mp4"
	"github.com/gen2brain/h264/avc"
)

// output is a file the child writes its pictures to, bounded: past limit, the grab is refused
// as too_large. Its error is the one of the file.
type output struct {
	w      io.Writer
	limit  int64
	offset int64
}

// put writes one encoded picture and returns its place.
func (o *output) put(b []byte) (place, error) {
	size := int64(len(b))
	if size > o.limit-o.offset {
		return place{}, refusal(ReasonTooLarge)
	}
	if _, err := o.w.Write(b); err != nil {
		return place{}, err
	}
	p := place{Offset: o.offset, Size: size}
	o.offset += size
	return p, nil
}

// grabber holds what one grab reuses from one picture to the next.
type grabber struct {
	frames, sheets output
	// stop tells, before each picture, whether to stop and keep the frames taken (the soft stop).
	stop  func() bool
	rgba  *image.RGBA
	frame scaler
	sheet sheet
	buf   bytes.Buffer
	ans   answer
}

// grab takes the frames of the video of size bytes: one per whole second, written to frames, and
// their sheets, written to sheets. A refusal of the video is the reason of the answer; the error
// is the one of a file only.
func grab(video io.ReaderAt, size int64, frames, sheets io.Writer, limits request, stop func() bool) (answer, error) {
	g := &grabber{
		frames: output{w: frames, limit: limits.FramesLimit},
		sheets: output{w: sheets, limit: limits.SheetsLimit},
		stop:   stop,
	}
	err := g.run(video, size)
	var refused refusal
	if errors.As(err, &refused) {
		return answer{Reason: string(refused), Seconds: g.ans.Seconds, Width: g.ans.Width, Height: g.ans.Height}, nil
	}
	if err != nil {
		return answer{}, err
	}
	g.ans.Reason = ReasonOK
	return g.ans, nil
}

func (g *grabber) run(video io.ReaderAt, size int64) error {
	if size < 0 {
		return refusal(ReasonDamaged)
	}
	if err := checkTables(video, uint64(size)); err != nil {
		return err
	}
	file, err := mp4.Open(video, size)
	if err != nil {
		return demuxRefusal(err)
	}
	track := file.Video()
	if track == nil || track.Len() == 0 {
		return refusal(ReasonNoVideo)
	}
	if err := checkTrack(track); err != nil {
		return err
	}
	shown, end := lastTimes(track)
	g.ans.Seconds = end.Seconds()
	if shown >= (MaxSeconds+1)*time.Second {
		return refusal(ReasonTooLong)
	}
	decoded, err := avc.NewVideo(track)
	if err != nil {
		return decoderRefusal(err)
	}
	decoded.Decoder.Threads = 1
	decoded.Decoder.SizeLimit = SizeLimit
	if err := g.decode(decoded); err != nil {
		return err
	}
	if len(g.ans.Frames) == 0 {
		if g.ans.Partial {
			return refusal(ReasonTimeout)
		}
		return refusal(ReasonDamaged)
	}
	return g.flushSheet()
}

// decode takes, from the pictures in display order, the first one whose time reaches each whole
// second, numbered by it; a gap in the video skips the seconds it holds.
func (g *grabber) decode(video *avc.Video) error {
	next := 0
	for {
		if g.stop() {
			g.ans.Partial = true
			return nil
		}
		pic, at, err := video.Next()
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return decoderRefusal(err)
		}
		second := int(at / time.Second)
		switch {
		case at < 0 || second < next:
		case second > MaxSeconds:
			pic.Release()
			return refusal(ReasonTooLong)
		default:
			err = g.take(pic, second)
			next = second + 1
		}
		pic.Release()
		if err != nil {
			return err
		}
	}
}

// take writes pic as the frame of second and draws its thumbnail.
func (g *grabber) take(pic *avc.Picture, second int) error {
	w, h := pic.CropW, pic.CropH
	if w <= 0 || h <= 0 || int64(w)*int64(h) > SizeLimit {
		return refusal(ReasonDamaged)
	}
	if g.ans.Width == 0 {
		g.ans.Width, g.ans.Height = w, h
	}
	g.rgba = reuse(g.rgba, w, h)
	pic.ToRGBA(g.rgba)
	bw, bh := frameBounds(w, h)
	fw, fh := fit(w, h, bw, bh)
	frame := g.frame.scale(g.rgba, fw, fh)

	g.buf.Reset()
	if err := jpeg.Encode(&g.buf, frame, &jpeg.Options{Quality: FrameQuality}); err != nil {
		return err
	}
	at, err := g.frames.put(g.buf.Bytes())
	if err != nil {
		return err
	}
	g.ans.Frames = append(g.ans.Frames, framePlace{Second: second, place: at})

	g.sheet.add(frame, second)
	if g.sheet.cells == FramesPerSheet {
		return g.flushSheet()
	}
	return nil
}

// flushSheet writes the sheet being filled, if it has a cell.
func (g *grabber) flushSheet() error {
	if g.sheet.cells == 0 {
		return nil
	}
	g.buf.Reset()
	if err := jpeg.Encode(&g.buf, g.sheet.img, &jpeg.Options{Quality: SheetQuality}); err != nil {
		return err
	}
	at, err := g.sheets.put(g.buf.Bytes())
	if err != nil {
		return err
	}
	g.ans.Sheets = append(g.ans.Sheets, at)
	g.sheet.cells = 0
	return nil
}

// checkTrack refuses an image track that is not AVC, and pictures over SizeLimit, from the
// sequence parameter sets of its descriptions, before anything is decoded. The decoder bounds a
// set met later in the stream itself.
func checkTrack(track *mp4.Track) error {
	for _, entry := range track.Entries {
		if (entry.Codec != "avc1" && entry.Codec != "avc3") || entry.ConfigType != "avcC" {
			return refusal(ReasonCodec)
		}
		config, err := avc.ParseConfig(entry.Config)
		if err != nil {
			return refusal(ReasonDamaged)
		}
		for _, set := range config.SPS {
			nal, ok := avc.ParseNAL(set)
			if !ok {
				return refusal(ReasonDamaged)
			}
			sps, err := avc.ParseSPS(nal.RBSP)
			if err != nil {
				return refusal(ReasonDamaged)
			}
			if int64(sps.PicWidthInMbs())*int64(sps.FrameHeightInMbs())*256 > SizeLimit {
				return refusal(ReasonTooLarge)
			}
		}
	}
	return nil
}

// lastTimes are when the last picture of track is shown, and when it ends.
func lastTimes(track *mp4.Track) (shown, end time.Duration) {
	for i := range track.Len() {
		s := track.Info(i)
		shown = max(shown, track.Time(s.PTS))
		end = max(end, track.Time(s.PTS+int64(s.Duration)))
	}
	return shown, end
}

// demuxRefusal is the reason of an error of the demuxer.
func demuxRefusal(err error) error {
	if errors.Is(err, mp4.ErrUnsupported) {
		return refusal(ReasonCodec)
	}
	return refusal(ReasonDamaged)
}

// decoderRefusal is the reason of an error of the decoder, which reads its samples through the
// demuxer.
func decoderRefusal(err error) error {
	if errors.Is(err, avc.ErrUnsupported) || errors.Is(err, mp4.ErrUnsupported) {
		return refusal(ReasonCodec)
	}
	return refusal(ReasonDamaged)
}

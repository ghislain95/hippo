package soundcopy

import (
	"cmp"
	"errors"
	"io"
	"slices"
)

// span is a place in the video.
type span struct{ offset, length uint64 }

func (s span) end() uint64 { return s.offset + s.length }

// within refuses a span out of a file of size bytes, without a sum that could overflow.
func (s span) within(size uint64) error {
	if s.offset > size || s.length > size-s.offset {
		return refusal(ReasonOutside)
	}
	return nil
}

// track is a track of the video: what it holds, its timescale and its tables.
type track struct {
	handler   string
	timescale uint64
	stbl      map[string][]byte
}

// sound is what the tables of a video say of its first sound track, all of it checked.
type sound struct {
	aac     aac
	packets []span // in the order of the track
	bytes   uint64
	seconds float64
}

// copySound writes to out the sound of a video of size bytes. The answer says why when there is
// none; the error is one of the video or of out that says nothing of the sound.
func copySound(video io.ReaderAt, size int64, out io.Writer) (answer, error) {
	ans := answer{Reason: ReasonOK}
	s, tracks, err := readSound(video, uint64(max(size, 0)))
	ans.SoundTracks = tracks
	if refused, ok := errors.AsType[refusal](err); ok {
		ans.Reason = string(refused)
		return ans, nil
	}
	if err != nil {
		return answer{}, err
	}
	header := s.header()
	if _, err := out.Write(header); err != nil {
		return answer{}, err
	}
	if err := copySpans(video, s.packets, out); err != nil {
		return answer{}, err
	}
	ans.Seconds, ans.Size = s.seconds, int64(len(header))+int64(s.bytes) //nolint:gosec // at most maxSound
	return ans, nil
}

// readSound reads and checks the tables of the video, and tells how many sound tracks it has.
func readSound(video io.ReaderAt, size uint64) (sound, int, error) {
	moov, err := readTables(video, size)
	if err != nil {
		return sound{}, 0, err
	}
	tracks, err := tracksOf(moov)
	if err != nil {
		return sound{}, 0, err
	}
	first, sounds := -1, 0
	for i, t := range tracks {
		if t.handler != "soun" {
			continue
		}
		if sounds++; first < 0 {
			first = i
		}
	}
	if first < 0 {
		return sound{}, 0, refusal(ReasonNoSound)
	}
	s, err := tracks[first].sound(size)
	if err != nil {
		return sound{}, sounds, err
	}
	taken, err := disjoint(s.packets)
	if err != nil {
		return sound{}, sounds, err
	}
	for i, t := range tracks {
		if i == first {
			continue
		}
		if err := t.avoids(taken, size); err != nil {
			return sound{}, sounds, err
		}
	}
	return s, sounds, nil
}

func tracksOf(moov []byte) ([]track, error) {
	var tracks []track
	err := eachBox(moov, func(kind string, body []byte) error {
		switch kind {
		case "mvex":
			return refusal(ReasonFragmented)
		case "trak":
			if len(tracks) == maxTracks {
				return refusal(ReasonTooLarge)
			}
			t, err := trackOf(body)
			if err != nil {
				return err
			}
			tracks = append(tracks, t)
		}
		return nil
	})
	if err == nil && len(tracks) == 0 {
		err = refusal(ReasonDamaged)
	}
	return tracks, err
}

func trackOf(trak []byte) (track, error) {
	outer, err := boxesOf(trak, "mdia")
	if err != nil {
		return track{}, err
	}
	media, err := boxesOf(outer["mdia"], "mdhd", "hdlr", "minf")
	if err != nil {
		return track{}, err
	}
	info, err := boxesOf(media["minf"], "stbl")
	if err != nil {
		return track{}, err
	}
	stbl, err := boxesOf(info["stbl"], "stsd", "stts", "stsc", "stsz", "stco", "co64")
	if err != nil {
		return track{}, err
	}
	handler, header := media["hdlr"], media["mdhd"]
	if len(handler) < 12 || len(header) < 24 {
		return track{}, refusal(ReasonDamaged)
	}
	timescale := at32(header, 3)
	if header[0] == 1 { // dates on 64 bits
		timescale = at32(header, 5)
	}
	return track{handler: string(handler[8:12]), timescale: timescale, stbl: stbl}, nil
}

// sound reads the packets of t, the sound track that is copied.
func (t track) sound(size uint64) (sound, error) {
	description, err := aacOf(t.stbl["stsd"])
	if err != nil {
		return sound{}, err
	}
	tables, err := packetTablesOf(t.stbl)
	if err != nil {
		return sound{}, err
	}
	if t.timescale == 0 || tables.count == 0 {
		return sound{}, refusal(ReasonDamaged)
	}
	// The packets first: they cannot lie about their number, and bounded they keep the sum of
	// their times from overflowing.
	s := sound{aac: description, seconds: float64(tables.count) * packetSamples / float64(description.hertz())}
	if s.seconds > MaxSeconds {
		return sound{}, refusal(ReasonTooLong)
	}
	if tables.count > maxPackets {
		return sound{}, refusal(ReasonTooLarge)
	}
	_, time := tables.timed()
	if s.seconds = max(s.seconds, float64(time)/float64(t.timescale)); s.seconds > MaxSeconds {
		return sound{}, refusal(ReasonTooLong)
	}
	s.packets = make([]span, 0, tables.count)
	err = tables.eachChunk(func(offset, first, packets uint64) error {
		for packet := first; packet < first+packets; packet++ {
			p := span{offset: offset, length: tables.sizeOf(packet)}
			if err := p.within(size); err != nil {
				return err
			}
			s.packets = append(s.packets, p)
			s.bytes += p.length
			offset = p.end()
		}
		return nil
	})
	if err == nil && s.bytes > maxSound {
		err = refusal(ReasonTooLarge)
	}
	return s, err
}

// disjoint returns packets in the order of the file, and refuses two that share a byte.
func disjoint(packets []span) ([]span, error) {
	sorted := slices.DeleteFunc(slices.Clone(packets), func(s span) bool { return s.length == 0 })
	slices.SortFunc(sorted, func(a, b span) int { return cmp.Compare(a.offset, b.offset) })
	for i := 1; i < len(sorted); i++ {
		if sorted[i].offset < sorted[i-1].end() {
			return nil, refusal(ReasonShared)
		}
	}
	return sorted, nil
}

// avoids refuses t, a track that is not copied, when one of its packets shares a byte with the
// sound or when its tables do not say where they are. The packets of a chunk follow each other:
// their bytes are those of the chunk.
func (t track) avoids(sound []span, size uint64) error {
	tables, err := packetTablesOf(t.stbl)
	if err != nil {
		return err
	}
	return tables.eachChunk(func(offset, first, packets uint64) error {
		chunk := span{offset: offset, length: tables.length(first, packets)}
		if err := chunk.within(size); err != nil {
			return err
		}
		next, _ := slices.BinarySearchFunc(sound, chunk.offset, func(s span, offset uint64) int {
			if s.end() <= offset {
				return -1
			}
			return 1
		})
		if chunk.length > 0 && next < len(sound) && sound[next].offset < chunk.end() {
			return refusal(ReasonShared)
		}
		return nil
	})
}

// copySpans copies spans in their order, those that follow each other together.
func copySpans(video io.ReaderAt, spans []span, out io.Writer) error {
	buf := make([]byte, 64<<10)
	for len(spans) > 0 {
		whole := spans[0]
		for spans = spans[1:]; len(spans) > 0 && spans[0].offset == whole.end(); spans = spans[1:] {
			whole.length += spans[0].length
		}
		for whole.length > 0 {
			part := buf[:min(whole.length, uint64(len(buf)))]
			if err := readAt(video, part, whole.offset); err != nil {
				return err
			}
			if _, err := out.Write(part); err != nil {
				return err
			}
			whole.offset += uint64(len(part))
			whole.length -= uint64(len(part))
		}
	}
	return nil
}

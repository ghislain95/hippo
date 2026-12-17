package soundcopy

import (
	"bytes"
	"errors"
	"io"
	"math"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/soundcopy/soundtest"
)

// copied runs the copy in this process.
func copied(t testing.TB, file []byte) (answer, []byte) {
	t.Helper()
	var out bytes.Buffer
	ans, err := copySound(bytes.NewReader(file), int64(len(file)), &out)
	if err != nil {
		t.Fatalf("copySound: %v", err)
	}
	return ans, out.Bytes()
}

// onlyTrack reads an M4A with the reader of the tests, which shares no code with the copy.
func onlyTrack(t testing.TB, m4a []byte) soundtest.Track {
	t.Helper()
	tracks, err := soundtest.Read(m4a)
	if err != nil || len(tracks) != 1 || tracks[0].Handler != "soun" {
		t.Fatalf("tracks of the copy: %+v, %v; want one sound track", tracks, err)
	}
	return tracks[0]
}

func TestCopySound(t *testing.T) {
	accepted := []struct {
		name   string
		video  soundtest.Video
		config []byte
		tracks int
	}{
		{"tables first", soundtest.Video{}, []byte{0x12, 0x10}, 1},
		{"tables last", soundtest.Video{TablesLast: true}, []byte{0x12, 0x10}, 1},
		{"offsets on 64 bits", soundtest.Video{WideOffsets: true}, []byte{0x12, 0x10}, 1},
		{"a box of packets sized on 64 bits", soundtest.Video{WideBoxes: true}, []byte{0x12, 0x10}, 1},
		{"tables last, all on 64 bits", soundtest.Video{TablesLast: true, WideOffsets: true, WideBoxes: true}, []byte{0x12, 0x10}, 1},
		{"the sound before the images", soundtest.Video{SoundFirst: true}, []byte{0x12, 0x10}, 1},
		{"two sound tracks", soundtest.Video{SoundTracks: 2}, []byte{0x12, 0x10}, 2},
		{"packets of one size", soundtest.Video{PacketSize: 256, ConstantSize: true}, []byte{0x12, 0x10}, 1},
		{"one packet", soundtest.Video{Packets: 1}, []byte{0x12, 0x10}, 1},
		{"a marked description", soundtest.Video{MarkDescription: true}, []byte{0x12, 0x10}, 1},
		{"mono at 48 kHz", soundtest.Video{Rate: 48000, Channels: 1}, []byte{0x11, 0x88}, 1},
		{"seven channels at 96 kHz", soundtest.Video{Rate: 96000, Channels: 7}, []byte{0x10, 0x38}, 1},
		{"HE-AAC", soundtest.Video{ObjectType: 5, Rate: 22050}, []byte{0x2B, 0x92, 0x08, 0x00}, 1},
		{"HE-AAC v2", soundtest.Video{ObjectType: 29, Rate: 24000, Channels: 1}, []byte{0xEB, 0x09, 0x88, 0x00}, 1},
	}
	for _, tc := range accepted {
		t.Run("the packets are copied in their order: "+tc.name, func(t *testing.T) {
			ans, m4a := copied(t, tc.video.Bytes())
			if ans.Reason != ReasonOK || ans.SoundTracks != tc.tracks || ans.Size != int64(len(m4a)) {
				t.Fatalf("answer %+v for %d bytes; want ok, %d tracks", ans, len(m4a), tc.tracks)
			}
			track := onlyTrack(t, m4a)
			want := tc.video.Sound(1)
			if !slices.EqualFunc(track.Packets(m4a), want, bytes.Equal) {
				t.Error("the packets are not those of the first sound track, in their order")
			}
			rate := cmpOr(tc.video.Rate, 44100)
			if track.Timescale != uint32(rate) || track.Duration != uint32(1024*len(want)) {
				t.Errorf("%d at timescale %d; want %d at %d", track.Duration, track.Timescale, 1024*len(want), rate)
			}
			if want := 1024 * float64(len(want)) / float64(rate); math.Abs(ans.Seconds-want) > 1e-9 {
				t.Errorf("%v seconds, want %v", ans.Seconds, want)
			}
			if config := append([]byte{5, byte(len(tc.config))}, tc.config...); !bytes.Contains(m4a, config) {
				t.Errorf("the configuration % x is not in the copy", tc.config)
			}
			for _, marker := range []string{soundtest.ImageMarker, soundtest.SoundMarker(2), soundtest.DescriptionMarker} {
				if bytes.Contains(m4a, []byte(marker)) {
					t.Errorf("the copy holds %q", marker)
				}
			}
		})
	}

	t.Run("nothing of the description is copied but object type, rate and channels", func(t *testing.T) {
		_, plain := copied(t, soundtest.Video{}.Bytes())
		for name, video := range map[string]soundtest.Video{
			"marked":                {MarkDescription: true},
			"laid out another way":  {TablesLast: true, WideOffsets: true, WideBoxes: true, SoundFirst: true},
			"beside a second sound": {SoundTracks: 2},
		} {
			if _, m4a := copied(t, video.Bytes()); !bytes.Equal(m4a, plain) {
				t.Errorf("%s: the copy changes with what it must not depend on", name)
			}
		}
	})

	t.Run("a copy of the copy is the same", func(t *testing.T) {
		_, once := copied(t, soundtest.Video{}.Bytes())
		if ans, twice := copied(t, once); ans.Reason != ReasonOK || !bytes.Equal(once, twice) {
			t.Errorf("answer %+v; the second copy differs", ans)
		}
	})
}

func cmpOr(n, other int) int {
	if n == 0 {
		return other
	}
	return n
}

func TestCopySoundDuration(t *testing.T) {
	minutes := func(seconds int) int { return soundtest.Seconds(seconds, 44100) }
	for _, tc := range []struct {
		name   string
		video  soundtest.Video
		reason string
		least  float64
	}{
		{"just under five minutes", soundtest.Video{Packets: 300 * 44100 / 1024}, ReasonOK, 299.9},
		{"tables slower than the packets", soundtest.Video{PacketTime: 2048}, ReasonOK, 4},
		{"tables faster than the packets", soundtest.Video{PacketTime: 512}, ReasonOK, 2},
		{"too long by both", soundtest.Video{Packets: minutes(301)}, ReasonTooLong, 0},
		{"too long by the table", soundtest.Video{PacketTime: 200 * 1024}, ReasonTooLong, 0},
		{"too long by the packets: a minute announced, 400 s held", soundtest.Video{Packets: minutes(400), PacketTime: 1024 * 60 / 400}, ReasonTooLong, 0},
		{"a timescale ten times too high: 40 s by the header, 400 s held", soundtest.Video{Packets: minutes(400), PacketSize: 64, Timescale: 441_000}, ReasonTooLong, 0},
		{"a timescale ten times too high, for two seconds", soundtest.Video{Timescale: 441_000}, ReasonOK, 2},
		{"far too long", soundtest.Video{Packets: minutes(1200), PacketSize: 8, ConstantSize: true}, ReasonTooLong, 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			ans, m4a := copied(t, tc.video.Bytes())
			if ans.Reason != tc.reason || ans.Seconds < tc.least || ans.Seconds > max(tc.least+0.2, 0) {
				t.Errorf("answer %+v, want %s and %v s", ans, tc.reason, tc.least)
			}
			if tc.reason != ReasonOK && len(m4a) > 0 {
				t.Errorf("%d bytes written", len(m4a))
			}
		})
	}
}

func TestCopySoundRefusals(t *testing.T) {
	for _, tc := range []struct {
		video  soundtest.Video
		reason string
	}{
		{soundtest.Video{Defect: soundtest.Fragmented}, ReasonFragmented},
		{soundtest.Video{Defect: soundtest.Fragmented, TablesLast: true}, ReasonFragmented},
		{soundtest.Video{Defect: soundtest.FragmentsAnnounced}, ReasonFragmented},
		{soundtest.Video{SoundTracks: soundtest.NoSound}, ReasonNoSound},
		{soundtest.Video{Defect: soundtest.TwoDescriptions}, ReasonCodec},
		{soundtest.Video{Defect: soundtest.OtherCodec}, ReasonCodec},
		{soundtest.Video{Defect: soundtest.OtherStream}, ReasonCodec},
		{soundtest.Video{Defect: soundtest.ConfigOtherObject}, ReasonCodec},
		{soundtest.Video{Defect: soundtest.ConfigFreeRate}, ReasonCodec},
		{soundtest.Video{Defect: soundtest.ConfigNoChannels}, ReasonCodec},
		{soundtest.Video{Defect: soundtest.ConfigShortFrames}, ReasonCodec},
		{soundtest.Video{Defect: soundtest.ConfigCut}, ReasonCodec},
		{soundtest.Video{Defect: soundtest.ConfigMissing}, ReasonCodec},
		{soundtest.Video{Defect: soundtest.TimescaleZero}, ReasonDamaged},
		{soundtest.Video{Defect: soundtest.BoxOverParent}, ReasonDamaged},
		{soundtest.Video{Defect: soundtest.BoxUnderHeader}, ReasonDamaged},
		{soundtest.Video{Defect: soundtest.EntriesOverBox}, ReasonDamaged},
		{soundtest.Video{Defect: soundtest.NoSizes}, ReasonDamaged},
		{soundtest.Video{Defect: soundtest.TwoSizes}, ReasonDamaged},
		{soundtest.Video{Defect: soundtest.BothOffsets}, ReasonDamaged},
		{soundtest.Video{Defect: soundtest.ChunksFromTwo}, ReasonDamaged},
		{soundtest.Video{Defect: soundtest.OutsideByOffset}, ReasonOutside},
		{soundtest.Video{Defect: soundtest.OutsideBySize}, ReasonOutside},
		{soundtest.Video{Defect: soundtest.OutsideBySum}, ReasonOutside},
		{soundtest.Video{Defect: soundtest.ImageOutside}, ReasonOutside},
		{soundtest.Video{Defect: soundtest.SoundOnImage}, ReasonShared},
		{soundtest.Video{Defect: soundtest.SoundTouchesImage}, ReasonShared},
		{soundtest.Video{Defect: soundtest.SoundTouchesEnd}, ReasonShared},
		{soundtest.Video{Defect: soundtest.SoundOnSound}, ReasonShared},
		{soundtest.Video{Defect: soundtest.SoundTouchesSound}, ReasonShared},
		{soundtest.Video{Defect: soundtest.SoundOnSecondSound}, ReasonShared},
		{soundtest.Video{Defect: soundtest.ImageTablesMissing}, ReasonDamaged},
		{soundtest.Video{Defect: soundtest.ImageTablesCut}, ReasonDamaged},
		{soundtest.Video{Defect: soundtest.ImageWithoutHandler}, ReasonDamaged},
		{soundtest.Video{Defect: soundtest.TimesShort}, ReasonDamaged},
		{soundtest.Video{Defect: soundtest.ChunksShort}, ReasonDamaged},
		{soundtest.Video{Defect: soundtest.TwoTables}, ReasonDamaged},
		{soundtest.Video{Defect: soundtest.NoTables}, ReasonDamaged},
		{soundtest.Video{Defect: soundtest.TablesTooHeavy}, ReasonTooLarge},
		{soundtest.Video{Defect: soundtest.TooManyTracks}, ReasonTooLarge},
		{soundtest.Video{Defect: soundtest.Cut}, ReasonDamaged},
		{soundtest.Video{Defect: soundtest.Cut, TablesLast: true}, ReasonDamaged},
		{soundtest.Video{Packets: maxPackets + 1, Rate: 96000, PacketSize: 8}, ReasonTooLarge},
		{soundtest.Video{Packets: 8193, PacketSize: 2048}, ReasonTooLarge},
	} {
		name := string(tc.video.Defect)
		if name == "" {
			name = "a video without defect but its size or its tracks"
		}
		t.Run(name+" is "+tc.reason, func(t *testing.T) {
			ans, m4a := copied(t, tc.video.Bytes())
			if ans.Reason != tc.reason || ans.Seconds != 0 || ans.Size != 0 || len(m4a) > 0 {
				t.Errorf("answer %+v and %d bytes; want %s and none", ans, len(m4a), tc.reason)
			}
		})
	}

	for name, file := range map[string][]byte{
		"an empty file":            {},
		"a web page":               []byte("<!doctype html><html><body>Connexion</body></html>"),
		"a header alone":           {0, 0, 0, 8, 'm', 'o', 'o', 'v'},
		"a size on 64 bits cut":    {0, 0, 0, 1, 'm', 'd', 'a', 't', 0, 0},
		"a size on 64 bits of all": {0, 0, 0, 1, 'm', 'd', 'a', 't', 255, 255, 255, 255, 255, 255, 255, 255},
	} {
		t.Run(name+" gives no sound", func(t *testing.T) {
			ans, m4a := copied(t, file)
			if ans.Reason != ReasonDamaged || len(m4a) > 0 {
				t.Errorf("answer %+v and %d bytes; want damaged and none", ans, len(m4a))
			}
		})
	}
}

// TestHugeConstantTables: a constant size needs no entry, so that a small file may announce
// billions of packets. They are counted, never gone through.
func TestHugeConstantTables(t *testing.T) {
	const many = math.MaxUint32
	stbl := map[string][]byte{
		"stsz": joined(be32(0), be32(many), be32(many)),
		"stco": joined(be32(0), be32(1), be32(0)),
		"stsc": joined(be32(0), be32(1), be32(1), be32(many), be32(1)),
		"stts": joined(be32(0), be32(1), be32(many), be32(many)),
	}
	if err := (track{stbl: stbl}).avoids(nil, math.MaxInt64); !errors.Is(err, refusal(ReasonOutside)) {
		t.Errorf("avoids: %v, want %s", err, ReasonOutside)
	}
	stbl["stsd"] = joined(be32(0), be32(1), sound{aac: aac{objectType: aacLC, rate: 4, channels: 2}}.entry())
	if _, err := (track{handler: "soun", timescale: 1, stbl: stbl}).sound(math.MaxInt64); !errors.Is(err, refusal(ReasonTooLong)) {
		t.Errorf("sound: %v, want %s", err, ReasonTooLong)
	}
}

type failing struct{ err error }

func (f failing) ReadAt([]byte, int64) (int, error) { return 0, f.err }
func (f failing) Write([]byte) (int, error)         { return 0, f.err }

func TestCopySoundFailures(t *testing.T) {
	broken := errors.New("broken")
	t.Run("a video that cannot be read is an error, not a reason", func(t *testing.T) {
		if ans, err := copySound(failing{broken}, 100, io.Discard); !errors.Is(err, broken) {
			t.Errorf("copySound: %+v, %v", ans, err)
		}
	})
	t.Run("a sound that cannot be written is an error, not a reason", func(t *testing.T) {
		file := soundtest.Video{}.Bytes()
		if ans, err := copySound(bytes.NewReader(file), int64(len(file)), failing{broken}); !errors.Is(err, broken) {
			t.Errorf("copySound: %+v, %v", ans, err)
		}
	})
}

// FuzzCopySound checks, on any file, that the copy ends without a panic and within its bounds,
// and, with a reader that shares no code with it, that each byte it gives as sound is one of the
// first sound track and of no other packet:
//
//	go test -run '^$' -fuzz FuzzCopySound -fuzztime 10m -fuzzminimizetime 10x ./internal/soundcopy/
func FuzzCopySound(f *testing.F) {
	small := soundtest.Video{Packets: 24, PacketSize: 20}
	add := func(change func(*soundtest.Video)) {
		v := small
		change(&v)
		f.Add(v.Bytes())
	}
	for _, change := range []func(*soundtest.Video){
		func(*soundtest.Video) {},
		func(v *soundtest.Video) { v.TablesLast = true },
		func(v *soundtest.Video) { v.WideOffsets = true },
		func(v *soundtest.Video) { v.WideBoxes = true },
		func(v *soundtest.Video) { v.SoundFirst = true },
		func(v *soundtest.Video) { v.SoundTracks = 2 },
		func(v *soundtest.Video) { v.SoundTracks = soundtest.NoSound },
		func(v *soundtest.Video) { v.ConstantSize = true },
		func(v *soundtest.Video) { v.MarkDescription = true },
		func(v *soundtest.Video) { v.ObjectType, v.Rate = 5, 22050 },
		func(v *soundtest.Video) { v.PacketTime = 200_000 },
	} {
		add(change)
	}
	for _, defect := range soundtest.Defects {
		if defect != soundtest.TablesTooHeavy { // 4 MiB of zeros teach the fuzzer nothing
			add(func(v *soundtest.Video) { v.Defect = defect })
		}
	}
	f.Fuzz(func(t *testing.T, file []byte) {
		ans, m4a := copied(t, file)
		if ans.Reason != ReasonOK {
			if !childReasons[ans.Reason] || len(m4a) > 0 || ans.Seconds != 0 {
				t.Fatalf("answer %+v with %d bytes", ans, len(m4a))
			}
			return
		}
		if ans.Seconds <= 0 || ans.Seconds > MaxSeconds || ans.SoundTracks < 1 || ans.Size != int64(len(m4a)) || ans.Size > maxOutput {
			t.Fatalf("answer %+v with %d bytes", ans, len(m4a))
		}
		tracks, err := soundtest.Read(file)
		if errors.Is(err, soundtest.ErrTooManyPackets) {
			return
		}
		if err != nil {
			t.Fatalf("a video was copied that cannot be read: %v", err)
		}
		first := slices.IndexFunc(tracks, func(track soundtest.Track) bool { return track.Handler == "soun" })
		taken := make([]bool, len(file))
		for _, place := range tracks[first].Places {
			for i := place[0]; i < place[1]; i++ {
				if taken[i] {
					t.Fatalf("byte %d is in two sound packets", i)
				}
				taken[i] = true
			}
		}
		for n, track := range tracks {
			if n == first {
				continue
			}
			for _, place := range track.Places {
				if slices.Contains(taken[place[0]:place[1]], true) {
					t.Fatalf("a packet of track %d (%s) was copied as sound", n, track.Handler)
				}
			}
		}
		if !slices.EqualFunc(onlyTrack(t, m4a).Packets(m4a), tracks[first].Packets(file), bytes.Equal) {
			t.Fatal("the packets of the copy are not those of the first sound track")
		}
		if again, twice := copied(t, m4a); again.Reason == ReasonOK && !bytes.Equal(m4a, twice) {
			t.Fatal("a copy of the copy differs")
		}
	})
}

package analysis

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"math"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
)

// The bodies of the screen calls, built from the real child on the fictional videos of
// backend/testdata/screen (reel-images design D4, D7).

var testPrices = Prices{InputPerMTok: 0.10, OutputPerMTok: 0.50}

// grabbedFixture takes the frames of the fictional video name with the real child.
func grabbedFixture(t *testing.T, name string) *framegrab.Result {
	t.Helper()
	tmp, _, err := extraction.OpenTempDir(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	video, err := os.Open(filepath.Join("..", "..", "testdata", "screen", name))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = video.Close() })
	limits := framegrab.DefaultLimits()
	limits.Timeout, limits.SoftStop = 5*time.Minute, framegrab.MaxSoftStop
	got, err := framegrab.NewGrabber([]string{os.Args[0], framegrab.ChildCommand}, tmp, limits).Grab(t.Context(), video)
	if err != nil || got.Reason != framegrab.ReasonOK {
		t.Fatalf("Grab(%s) = %+v, %v", name, got, err)
	}
	t.Cleanup(func() { _ = got.Close() })
	return &got
}

func framesOf(t *testing.T, r *framegrab.Result, count int) []framegrab.Picture {
	t.Helper()
	frames := make([]framegrab.Picture, 0, count)
	for i := range count {
		frame, err := r.Frame(i)
		if err != nil {
			t.Fatal(err)
		}
		frames = append(frames, frame)
	}
	return frames
}

func sheetsOf(t *testing.T, r *framegrab.Result) []framegrab.Picture {
	t.Helper()
	sheets := make([]framegrab.Picture, 0, r.Sheets)
	for i := range r.Sheets {
		sheet, err := r.Sheet(i)
		if err != nil {
			t.Fatal(err)
		}
		sheets = append(sheets, sheet)
	}
	return sheets
}

// sentBody is a body as the service reads it.
type sentBody struct {
	Model     string `json:"model"`
	MaxTokens int    `json:"max_tokens"`
	Thinking  struct {
		Type string `json:"type"`
	} `json:"thinking"`
	System   string `json:"system"`
	Messages []struct {
		Role    string `json:"role"`
		Content []struct {
			Type   string `json:"type"`
			Text   string `json:"text"`
			Source *struct {
				Type      string `json:"type"`
				MediaType string `json:"media_type"`
				Data      string `json:"data"`
			} `json:"source"`
		} `json:"content"`
	} `json:"messages"`
}

func bodyOf(t *testing.T, call screenCall, prompts prompt.Screen) ([]byte, sentBody) {
	t.Helper()
	var raw bytes.Buffer
	if err := writeScreenBody(&raw, "claude-haiku-5-5", prompts.System, call); err != nil {
		t.Fatalf("writeScreenBody: %v", err)
	}
	var body sentBody
	decoder := json.NewDecoder(bytes.NewReader(raw.Bytes()))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&body); err != nil {
		t.Fatalf("the body is not the JSON of a call: %v\n%.300s", err, raw.String())
	}
	return raw.Bytes(), body
}

// wantCleanJPEG checks that data is a JPEG with no metadata segment: no EXIF nor XMP (APP1), no
// comment (COM), nothing but the JFIF header among the application segments.
func wantCleanJPEG(t *testing.T, data []byte) {
	t.Helper()
	if len(data) < 4 || data[0] != 0xFF || data[1] != 0xD8 {
		t.Fatal("not a JPEG")
	}
	for i := 2; i+4 <= len(data) && data[i] == 0xFF; {
		marker := data[i+1]
		if marker == 0xDA { // the scan: the segments are over
			return
		}
		if marker == 0xFE || (marker >= 0xE1 && marker <= 0xEF) {
			t.Errorf("a metadata segment 0xFF%X", marker)
		}
		i += 2 + int(data[i+2])<<8 + int(data[i+3])
	}
}

func TestScreenBodies(t *testing.T) {
	t.Parallel()
	prompts, err := prompt.LoadScreen()
	if err != nil {
		t.Fatal(err)
	}
	short := grabbedFixture(t, "short-12s.mp4")
	long := grabbedFixture(t, "frames-301s.mp4")

	t.Run("the choice holds the sheets after their labels, then its instruction, and asks for no thinking", func(t *testing.T) {
		raw, body := bodyOf(t, chooseCall(prompts, sheetsOf(t, long)), prompts)
		if body.Model != "claude-haiku-5-5" || body.MaxTokens != ChooseMaxTokens || body.Thinking.Type != "disabled" ||
			body.System != prompts.System || len(body.Messages) != 1 || body.Messages[0].Role != "user" {
			t.Fatalf("body = %+v", body)
		}
		content := body.Messages[0].Content
		if len(content) != 2*framegrab.MaxSheets+1 || content[len(content)-1].Text != prompts.Choose {
			t.Fatalf("%d blocks, want 7 sheets after their labels and the instruction", len(content))
		}
		for i := range framegrab.MaxSheets {
			label, image := content[2*i], content[2*i+1]
			data, err := base64.StdEncoding.DecodeString(image.Source.Data)
			if label.Text != "Planche "+string(rune('1'+i)) || image.Type != "image" || image.Source.MediaType != "image/jpeg" || err != nil {
				t.Errorf("block %d: %q, %s %s, %v", i, label.Text, image.Type, image.Source.MediaType, err)
			}
			wantCleanJPEG(t, data)
		}
		if bytes.Contains(raw, []byte(prompts.Read)) {
			t.Error("the choice holds the instruction of the reading")
		}
	})

	t.Run("the reading holds each frame after its rank and its second", func(t *testing.T) {
		frames := framesOf(t, short, 12)
		_, body := bodyOf(t, readCall(prompts, []framegrab.Picture{frames[3], frames[7], frames[11]}), prompts)
		content := body.Messages[0].Content
		if body.MaxTokens != ReadMaxTokens || body.Thinking.Type != "disabled" || len(content) != 7 || content[6].Text != prompts.Read {
			t.Fatalf("body = %+v", body)
		}
		for i, want := range []string{"Image 1 (à 3 s)", "Image 2 (à 7 s)", "Image 3 (à 11 s)"} {
			if content[2*i].Text != want {
				t.Errorf("label %d = %q, want %q", i, content[2*i].Text, want)
			}
		}
	})

	t.Run("the texts are the labels and the fixed texts alone", func(t *testing.T) {
		// What the call holds is what it is given: the body knows nothing of the item.
		for _, call := range []screenCall{chooseCall(prompts, sheetsOf(t, long)), readCall(prompts, framesOf(t, short, 12))} {
			_, body := bodyOf(t, call, prompts)
			for _, block := range body.Messages[0].Content {
				if block.Type == "text" && block.Text != call.instruction && !strings.HasPrefix(block.Text, "Planche ") &&
					!strings.HasPrefix(block.Text, "Image ") {
					t.Errorf("a text block %q", block.Text)
				}
			}
		}
	})

	t.Run("the highest cost of 7 sheets and of 16 frames", func(t *testing.T) {
		choose := chooseCall(prompts, sheetsOf(t, long))
		read := readCall(prompts, framesOf(t, long, 16))
		for name, c := range map[string]struct {
			got, want float64
		}{
			"7 sheets":  {choose.highestCost(testPrices), (19_200*0.10 + 2_000*0.50) / 1e6},
			"16 frames": {read.highestCost(testPrices), (22_300*0.10 + 8_000*0.50) / 1e6},
		} {
			if math.Abs(c.got-c.want) > 1e-12 {
				t.Errorf("%s: %v, want %v", name, c.got, c.want)
			}
		}
		if got := choose.highestCost(testPrices); math.Round(got*1e4)/1e4 != 0.0029 {
			t.Errorf("the choice of 7 sheets: %v, want about 0.0029 $", got)
		}
		if got := read.highestCost(testPrices); math.Round(got*1e4)/1e4 != 0.0062 {
			t.Errorf("the reading of 16 frames: %v, want about 0.0062 $", got)
		}
	})

	t.Run("no picture made by Hippo is larger than its bound", func(t *testing.T) {
		for _, name := range []string{"large-1080.mp4", "landscape-1920.mp4", "short-12s.mp4"} {
			r := grabbedFixture(t, name)
			for _, f := range framesOf(t, r, len(r.Frames)) {
				p := framePicture(1, f)
				if squares(p.width, p.height) > frameTokens || max(p.width, p.height) > framegrab.FrameHeight || min(p.width, p.height) > framegrab.FrameWidth {
					t.Errorf("%s: a frame of %d × %d over its bound of %d tokens", name, p.width, p.height, frameTokens)
				}
			}
			for _, s := range sheetsOf(t, r) {
				if p := sheetPicture(1, s); squares(p.width, p.height) > sheetTokens {
					t.Errorf("%s: a sheet of %d × %d over its bound", name, p.width, p.height)
				}
			}
		}
		cover, copied := copiedCover(t)
		if p := coverPicture(cover, copied); squares(p.width, p.height) > p.tokens || p.tokens < coverTokens {
			t.Errorf("a cover of %d × %d counted %d tokens", p.width, p.height, p.tokens)
		}
		if got := coverCall(prompts, coverPicture(cover, copied)).highestCost(testPrices); math.Abs(got-(4_100*0.10+8_000*0.50)/1e6) > 1e-12 {
			t.Errorf("the reading of a cover: %v, want 0.0044 $", got)
		}
	})

	t.Run("a cover is read alone, as such, re-encoded without metadata", func(t *testing.T) {
		cover, copied := copiedCover(t)
		_, body := bodyOf(t, coverCall(prompts, coverPicture(cover, copied)), prompts)
		content := body.Messages[0].Content
		if len(content) != 3 || content[0].Text != "Image 1 (couverture)" || content[2].Text != prompts.Read {
			t.Fatalf("body = %+v", body)
		}
		data, _ := base64.StdEncoding.DecodeString(content[1].Source.Data)
		wantCleanJPEG(t, data)
	})

	t.Run("a cover larger than a sheet is counted by its size", func(t *testing.T) {
		if p := coverPicture(nil, imagecopy.Result{Width: 1568, Height: 1568}); p.tokens != squares(1568, 1568)*11/10 {
			t.Errorf("a square cover of 1568 px: %d tokens", p.tokens)
		}
	})
}

// copiedCover is the fictional cover, copied by the real child.
func copiedCover(t *testing.T) (*os.File, imagecopy.Result) {
	t.Helper()
	tmp, _, err := extraction.OpenTempDir(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	in, err := os.Open(filepath.Join("..", "..", "testdata", "screen", "cover.jpg"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = in.Close() })
	w, r, err := tmp.NewFile()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = w.Close(), r.Close() })
	got, err := imagecopy.NewCopier([]string{os.Args[0], imagecopy.ChildCommand}, imagecopy.DefaultLimits()).Copy(t.Context(), in, w)
	if err != nil || got.Reason != imagecopy.ReasonOK {
		t.Fatalf("Copy = %+v, %v", got, err)
	}
	return r, got
}

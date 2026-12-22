package httpapi_test

import (
	"bytes"
	"context"
	"image/jpeg"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/framegrab/framegrabtest"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The screen of a reel (RG-107, change reel-images, spec reel-screen): the scenarios run from the API
// or the nightly pass, with the real children and the fictional videos of testdata/screen.

// screenFiche holds every figure of the caption, the voice and the default reading: no second pass
// is asked for it.
const screenFiche = `{"template":"tip","tip":"Laisser reposer 25 minutes, puis brindle draft --all.","steps":[],"materials":[],"warnings":[]}`

// hundredSeconds is a fictional video of 100 seconds, one picture a second: 101 frames, 3 sheets.
func hundredSeconds(t *testing.T) []byte {
	return framegrabtest.Stretched(t, framegrabtest.Fixture(t, "frames-301s.mp4"), 1, 3)
}

// lookedAt analyses id now with an answer that holds screenFiche, and returns the item answered.
func (f *reelFixture) lookedAt(t *testing.T, id string) map[string]any {
	t.Helper()
	f.script(f.validAnswer(t, screenFiche))
	return f.analysed(t, id)
}

// imageSize is the size of a JPEG.
func imageSize(t *testing.T, b []byte) (int, int) {
	t.Helper()
	c, err := jpeg.DecodeConfig(bytes.NewReader(b))
	if err != nil {
		t.Fatalf("not a JPEG: %v", err)
	}
	return c.Width, c.Height
}

func TestReelLookedAtBeforeItsAnalysis(t *testing.T) {
	t.Parallel()

	t.Run("A reel is looked at before the batch leaves", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), file: hundredSeconds(t)})
		page := f.saved(t, f.userID, "https://blog.example.com/post", "Un article public.")
		f.ai.OnCreate(func(_ context.Context) { f.screen.wantSteps(t, store.ScreenChoose, store.ScreenRead) })
		f.night(t)
		texts := f.wantBatch(t, id, page)
		if !strings.Contains(texts[id], "\n<ecran_ecrit>\n"+onScreen+"\n</ecran_ecrit>") {
			t.Errorf("message of the reel:\n%s", texts[id])
		}
		if strings.Contains(texts[page], "ecran") {
			t.Errorf("message of the page:\n%s", texts[page])
		}
		f.wantScreen(t, store.ScreenRead, id)
		f.wantScreen(t, "", page)
		if !strings.Contains(f.logs.String(), `"looked":1,`) {
			t.Errorf("no line of the pass with one reel looked at:\n%s", f.logs.String())
		}
	})

	t.Run("A reel is looked at when it is analysed now", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, screenReel(t, 1, "short-12s.mp4"))
		item := f.lookedAt(t, id)
		sources, _ := item["reel_sources"].(map[string]any)
		assertMembers(t, sources, map[string]any{"screen": "read", "screen_in_fiche": true, "screen_text": onScreen, "screen_shown": shownScreen})
		if !strings.Contains(messageText(t, f.ai.MessageBodies()[0]), "<ecran_ecrit>\n"+onScreen) {
			t.Error("the analysis did not receive the screen text")
		}
	})

	t.Run("One download serves the voice and the screen", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, screenReel(t, 1, "large-1080.mp4")) // pictures and a sound
		f.lookedAt(t, id)
		f.web.wantAsked(1, "www.instagram.com")
		f.web.wantAsked(1, "scontent")
		f.wantVoice(t, "read", id)
		f.wantScreen(t, store.ScreenRead, id)
	})

	t.Run("Without a transcription key the screen is still read", func(t *testing.T) {
		f := newReelFixture(t, func(b *voiceBounds) { b.noVoice = true })
		id := f.stored(t, 1, screenReel(t, 1, "short-12s.mp4"))
		item := f.lookedAt(t, id)
		f.web.wantAsked(1, "scontent")
		f.wantSounds(t, 0)
		sources, _ := item["reel_sources"].(map[string]any)
		assertMembers(t, sources, map[string]any{"voice": nil, "screen": "read"})
	})

	t.Run("A capture looks at nothing", func(t *testing.T) {
		f := newReelFixture(t)
		f.serve(1, screenReel(t, 1, "short-12s.mp4"))
		_, captured := capturedItem(t, f.capture(t, testToken, `{"url": "`+addressOf(1)+`"}`), http.StatusCreated)
		f.extractAll(t, f.web, "www.instagram.com", "scontent.example.com")
		id, _ := captured["id"].(string)
		if item := f.storedItem(t, f.userID, id); item.Status != "extracted" {
			t.Fatalf("status %s, want extracted", item.Status)
		}
		f.screen.wantSteps(t)
		f.web.wantAsked(0, "scontent")
		if f.ai.Calls() != 0 {
			t.Errorf("%d calls to the AI", f.ai.Calls())
		}
		if sources := f.sourcesOf(t, id); sources != nil {
			t.Errorf("reel_sources = %v, want null", sources)
		}
	})

	t.Run("Another link is never looked at", func(t *testing.T) {
		f := newReelFixture(t)
		ids := []string{
			f.saved(t, f.userID, "https://blog.example.com/post", "Un article."),
			f.saved(t, f.userID, "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "Une description."),
			f.saved(t, f.userID, "https://www.instagram.com/example.user/", ""),
		}
		f.night(t)
		f.wantBatch(t, ids...)
		f.screen.wantSteps(t)
		f.web.wantAsked(0, "")
		f.wantScreen(t, "", ids...)
	})

	t.Run("Several reels are looked at one at a time", func(t *testing.T) {
		f := newReelFixture(t)
		var ids []string
		for n := 1; n <= 3; n++ {
			ids = append(ids, f.stored(t, n, screenReel(t, n, "short-12s.mp4")))
		}
		f.screen.read = func(n int) screenAnswer { return reading("écran "+strconv.Itoa(n+1), "") }
		f.night(t)
		texts := f.wantBatch(t, ids...)
		for i, id := range ids {
			if !strings.Contains(texts[id], "<ecran_ecrit>\nécran "+strconv.Itoa(i+1)+"\n</ecran_ecrit>") {
				t.Errorf("the reel %d has not its own screen:\n%s", i+1, texts[id])
			}
		}
		if f.screen.most != 1 {
			t.Errorf("%d screen calls at once, want 1", f.screen.most)
		}
	})
}

func TestModelChoosesThePictures(t *testing.T) {
	t.Parallel()

	t.Run("The sheets come first, then the chosen pictures", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), file: hundredSeconds(t)})
		f.screen.choose = func(int) screenAnswer { return choosing(3, 40, 77) }
		f.lookedAt(t, id)
		calls := f.screen.received()
		if len(calls) != 2 || calls[0].step != store.ScreenChoose || calls[1].step != store.ScreenRead {
			t.Fatalf("calls %v, want a choice then a reading", f.screen.steps())
		}
		if want := []string{"Planche 1", "Planche 2", "Planche 3"}; !slices.Equal(calls[0].labels, want) {
			t.Errorf("the choice holds %v, want %v", calls[0].labels, want)
		}
		for _, sheet := range calls[0].images {
			if w, h := imageSize(t, sheet); w > framegrab.SheetWidth || h > framegrab.SheetHeight {
				t.Errorf("a sheet of %d × %d", w, h)
			}
		}
		if want := []string{"Image 1 (à 3 s)", "Image 2 (à 40 s)", "Image 3 (à 77 s)"}; !slices.Equal(calls[1].labels, want) {
			t.Errorf("the reading holds %v, want %v", calls[1].labels, want)
		}
		for _, frame := range calls[1].images {
			if w, h := imageSize(t, frame); w > framegrab.FrameWidth || h > framegrab.FrameHeight {
				t.Errorf("a frame of %d × %d", w, h)
			}
		}
	})

	t.Run("A short video is read without a choice", func(t *testing.T) {
		f := newReelFixture(t)
		f.lookedAt(t, f.stored(t, 1, screenReel(t, 1, "short-12s.mp4")))
		calls := f.screen.received()
		if len(calls) != 1 || calls[0].step != store.ScreenRead || len(calls[0].images) != 12 {
			t.Fatalf("calls %v, want one reading of 12 pictures\n%s", f.screen.steps(), f.logs.String())
		}
	})

	var evenly []string // 16 of the 101 frames of hundredSeconds
	for i := range 16 {
		evenly = append(evenly, "Image "+strconv.Itoa(i+1)+" (à "+strconv.Itoa(i*100/15)+" s)")
	}

	t.Run("An unreadable choice falls back on evenly spaced pictures", func(t *testing.T) {
		f := newReelFixture(t)
		ids := []string{f.stored(t, 1, reel{caption: captionOf(1), file: hundredSeconds(t)}), f.stored(t, 2, reel{caption: captionOf(2), file: hundredSeconds(t)})}
		f.screen.choose = func(n int) screenAnswer {
			if n == 0 {
				return readsAs("Je choisis les vignettes 3 et 40.", 800, 20)
			}
			return readsAs(`{"choix": []}`, 800, 10)
		}
		for _, id := range ids {
			f.lookedAt(t, id)
		}
		for _, call := range f.screen.received() {
			if call.step == store.ScreenRead && !slices.Equal(call.labels, evenly) {
				t.Errorf("the reading holds %v, want %v", call.labels, evenly)
			}
		}
		if lines := f.screenLinesOf(ids[0]) + f.screenLinesOf(ids[1]); strings.Count(lines, `"fallback":true`) != 2 {
			t.Errorf("log lines without fallback:\n%s", lines)
		}
	})

	t.Run("Invalid numbers are left out", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), file: hundredSeconds(t)})
		f.screen.choose = func(int) screenAnswer { return choosing(5, 5, 140, -1, "douze", 60) }
		f.lookedAt(t, id)
		if calls := f.screen.received(); len(calls) != 2 || !slices.Equal(calls[1].labels, []string{"Image 1 (à 5 s)", "Image 2 (à 60 s)"}) {
			t.Errorf("the reading holds %v", calls[len(calls)-1].labels)
		}
	})

	t.Run("More than 16 numbers are thinned out", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), file: hundredSeconds(t)})
		var picks []any
		var want []string
		for i := range 30 {
			picks = append(picks, 3*i+2)
		}
		for i := range 16 {
			want = append(want, "Image "+strconv.Itoa(i+1)+" (à "+strconv.Itoa(3*(i*29/15)+2)+" s)")
		}
		f.screen.choose = func(int) screenAnswer { return choosing(picks...) }
		f.lookedAt(t, id)
		if calls := f.screen.received(); len(calls) != 2 || !slices.Equal(calls[1].labels, want) {
			t.Errorf("the reading holds %v\nwant %v", calls[len(calls)-1].labels, want)
		}
	})
}

package httpapi_test

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/framegrab/framegrabtest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The bounds of the screen of a reel: its length, weight and size, its cost, its time, and whatever
// fails (RG-81, RG-107; reel-images design D2, D4, D7, D8).

func TestReelScreenTooLongOrTooLarge(t *testing.T) {
	t.Parallel()

	t.Run("A long reel is not downloaded", func(t *testing.T) {
		f := newReelFixture(t)
		r := screenReel(t, 1, "short-12s.mp4")
		r.seconds = 301
		id := f.stored(t, 1, r)
		f.lookedAt(t, id)
		f.web.wantAsked(0, "scontent")
		f.wantScreen(t, store.ScreenTooLong, id)
		f.screen.wantSteps(t)
	})

	t.Run("Pictures longer than announced are not sent", func(t *testing.T) {
		f := newReelFixture(t)
		long := framegrabtest.Stretched(t, framegrabtest.Fixture(t, "short-12s.mp4"), 26, 1) // 312 s
		id := f.stored(t, 1, reel{caption: captionOf(1), file: long, seconds: 60})
		f.lookedAt(t, id)
		f.screen.wantSteps(t)
		f.wantScreen(t, store.ScreenTooLong, id)
	})

	t.Run("A heavy video is given up once", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), media: func(rw http.ResponseWriter, _ *http.Request) {
			rw.Header().Set("Content-Length", fmt.Sprint(81<<20))
			rw.WriteHeader(http.StatusOK)
		}})
		f.lookedAt(t, id)
		f.lookedAt(t, id)
		f.wantScreen(t, store.ScreenTooLarge, id)
		f.web.wantAsked(1, videoAddress(1))
		f.screen.wantSteps(t)
	})

	t.Run("A video too large or of another codec is unreadable", func(t *testing.T) {
		f := newReelFixture(t)
		defects := framegrabtest.Defects(t, framegrabtest.Fixture(t, "short-12s.mp4"))
		for n, name := range []string{"an SPS of 2160 × 3840", "an image track that is not AVC"} {
			id := f.stored(t, n+1, reel{caption: captionOf(n + 1), file: defects[name]})
			assertMembers(t, f.lookedAt(t, id), map[string]any{"status": "analyzed"})
			f.wantScreen(t, store.ScreenUnreadable, id)
		}
		f.screen.wantSteps(t)
	})
}

func TestScreenCostReserved(t *testing.T) {
	t.Parallel()

	t.Run("The highest cost is recorded before the answer", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), file: hundredSeconds(t)})
		f.screen.during = func(_ context.Context, call sentScreen) {
			if call.step == store.ScreenChoose {
				f.wantSpent(t, highestChoice(3))
			}
		}
		f.night(t)
		f.wantScreen(t, store.ScreenRead, id)
		f.wantScreenCalls(t, choosingCost, readingCost)
	})

	t.Run("A screen that could reach the budget is not sent", func(t *testing.T) {
		f := newReelFixture(t, func(b *voiceBounds) { b.noVoice = true })
		f.spent(t, f.userID, 4.998)
		id := f.stored(t, 1, screenReel(t, 1, "short-12s.mp4"))
		f.night(t)
		f.screen.wantSteps(t)
		f.wantScreen(t, store.ScreenBudget, id)
		if text := f.wantBatch(t, id)[id]; strings.Contains(text, "ecran") {
			t.Errorf("message %s, want no screen", text)
		}
	})

	t.Run("A budget reached between the two calls stops the reading", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), file: hundredSeconds(t)})
		f.screen.during = func(_ context.Context, call sentScreen) {
			if call.step == store.ScreenChoose {
				storetest.AddEditionCall(t, f.store, f.userID, f.clock.Now(), 4.97) // an edition, outside the lock of the pass
			}
		}
		f.night(t)
		f.screen.wantSteps(t, store.ScreenChoose)
		f.wantScreenCalls(t, choosingCost)
		f.wantScreen(t, store.ScreenBudget, id)
	})

	t.Run("A lost answer keeps its highest cost", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), file: hundredSeconds(t)})
		f.screen.read = func(int) screenAnswer { return screenAnswer{Answer: analysistest.Answer{NoAnswer: true}} }
		item := f.lookedAt(t, id)
		f.screen.wantSteps(t, store.ScreenChoose, store.ScreenRead)
		f.wantScreenCalls(t, choosingCost, highestReading(2))
		f.wantScreen(t, store.ScreenUnavailable, id)
		assertMembers(t, item, map[string]any{"analysis_cost_micro_usd": float64(1100 + 2000)})
	})

	t.Run("An error of the service is not sent again", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), file: hundredSeconds(t)})
		f.screen.choose = func(int) screenAnswer { return screenAnswer{Answer: analysistest.ServerFailure(500, "api_error")} }
		f.lookedAt(t, id)
		f.screen.wantSteps(t, store.ScreenChoose)
		f.wantScreenCalls(t, highestChoice(3))
		f.wantScreen(t, store.ScreenUnavailable, id)
	})

	t.Run("A refused picture costs nothing", func(t *testing.T) {
		f := newReelFixture(t)
		ids := []string{f.stored(t, 1, screenReel(t, 1, "short-12s.mp4")), f.stored(t, 2, screenReel(t, 2, "short-12s.mp4"))}
		f.screen.read = func(n int) screenAnswer {
			if n == 0 {
				return screenRefused(400, "invalid_request_error")
			}
			return reading(onScreen, shownScreen)
		}
		f.night(t)
		f.wantScreenCalls(t, 0, readingCost)
		f.wantScreen(t, store.ScreenUnreadable, ids[0])
		f.wantScreen(t, store.ScreenRead, ids[1])
	})

	t.Run("The screen counts in the cost of its item", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), file: hundredSeconds(t)})
		f.screen.choose = func(int) screenAnswer { return readsAs(`{"choix": [{"n": 4}]}`, 800, 0) }
		f.screen.read = func(int) screenAnswer { return readsAs("ÉCRIT À L'ÉCRAN\n"+onScreen, 2400, 0) }
		answer := f.validAnswer(t, screenFiche)
		answer.Result.Usage = analysis.Usage{Input: 1800}
		f.script(answer)
		assertMembers(t, f.analysed(t, id), map[string]any{"analysis_cost_micro_usd": float64(5000)})
	})

	t.Run("Another user's spend does not stop a screen", func(t *testing.T) {
		f := newReelFixture(t)
		f.spent(t, f.otherID, 5)
		f.lookedAt(t, f.stored(t, 1, reel{caption: captionOf(1), file: hundredSeconds(t)}))
		f.screen.wantSteps(t, store.ScreenChoose, store.ScreenRead)
		f.wantScreenCalls(t, choosingCost, readingCost)
		if calls := storetest.ScreenCalls(t, f.dbPath, f.otherID); len(calls) != 0 {
			t.Errorf("the other user paid %+v", calls)
		}
	})
}

func TestScreenThatFails(t *testing.T) {
	t.Parallel()

	t.Run("A decoder that fails leaves the analysis on what it has", func(t *testing.T) {
		f := newReelFixture(t, func(b *voiceBounds) { b.grabLimits.Memory = 4 << 20 })
		defects := framegrabtest.Defects(t, framegrabtest.Fixture(t, "short-12s.mp4"))
		var ids []string
		for n, file := range [][]byte{defects["cut"], defects["no image track"], defects["tables out of the file"], framegrabtest.Fixture(t, "large-1080.mp4")} {
			id := f.stored(t, n+1, reel{caption: captionOf(n + 1), file: file})
			assertMembers(t, f.lookedAt(t, id), map[string]any{"status": "analyzed"})
			ids = append(ids, id)
		}
		f.screen.wantSteps(t)
		f.wantScreen(t, store.ScreenUnreadable, ids...)
		if line := f.screenLinesOf(ids[3]); !strings.Contains(line, `"reason":"grab_memory"`) {
			t.Errorf("log line %s, want grab_memory", line)
		}
	})

	t.Run("A slow decoding keeps what it has seen", func(t *testing.T) {
		f := newReelFixture(t, func(b *voiceBounds) { b.grabLimits.SoftStop = 2 * time.Second })
		id := f.stored(t, 1, screenReel(t, 1, "long-100s.mp4"))
		f.lookedAt(t, id)
		f.wantScreen(t, store.ScreenRead, id)
		if line := f.screenLinesOf(id); !strings.Contains(line, `"partial":true`) {
			t.Errorf("log line %s, want partial", line)
		}
		if steps := f.screen.steps(); len(steps) == 0 || steps[len(steps)-1] != store.ScreenRead {
			t.Errorf("screen calls %v, want a reading", steps)
		}
	})

	t.Run("A decoding that hangs is given up", func(t *testing.T) {
		f := newReelFixture(t, func(b *voiceBounds) { b.grab = 300 * time.Millisecond })
		f.duringGrab = func(ctx context.Context) (framegrab.Result, bool, error) {
			<-ctx.Done()
			return framegrab.Result{}, true, fmt.Errorf("hung: %w", framegrab.ErrStopped)
		}
		id := f.stored(t, 1, screenReel(t, 1, "short-12s.mp4"))
		begin := time.Now()
		assertMembers(t, f.lookedAt(t, id), map[string]any{"status": "analyzed"})
		if took := time.Since(begin); took > time.Minute {
			t.Errorf("the analysis took %v", took)
		}
		f.wantScreen(t, store.ScreenUnreadable, id)
	})

	t.Run("A call that has no time left is not sent", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), file: hundredSeconds(t)})
		f.screen.during = func(context.Context, sentScreen) {
			f.clock.Advance(30*time.Minute - 30*time.Second) // the bound of the reel in the fixture, but 30 s
		}
		f.night(t)
		f.screen.wantSteps(t, store.ScreenChoose)
		f.wantScreenCalls(t, choosingCost)
		f.wantScreen(t, store.ScreenUnavailable, id)
	})

	for _, c := range []struct {
		name   string
		answer screenAnswer
		cost   float64
	}{
		{"A refused key is asked once in a night", screenRefused(401, "authentication_error"), 0},
		{"A rate limit costs nothing and stops the screens of the pass", screenRefused(429, "rate_limit_error"), 0},
		{"A silent service is waited for once in a night", screenAnswer{silent: true}, highestChoice(3)},
	} {
		t.Run(c.name, func(t *testing.T) {
			f := newReelFixture(t, func(b *voiceBounds) { b.choose = 500 * time.Millisecond })
			var ids []string
			for n := 1; n <= 3; n++ {
				ids = append(ids, f.stored(t, n, reel{caption: captionOf(n), file: hundredSeconds(t)}))
			}
			f.screen.choose = func(int) screenAnswer { return c.answer }
			f.night(t)
			f.screen.wantSteps(t, store.ScreenChoose)
			f.wantScreenCalls(t, c.cost)
			f.wantScreen(t, store.ScreenUnavailable, ids...)
			f.wantBatch(t, ids...)
		})
	}

	t.Run("An empty reading is tried again at the next analysis", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, screenReel(t, 1, "short-12s.mp4"))
		f.screen.read = func(n int) screenAnswer {
			if n == 0 {
				return readsAs("", 2400, 0)
			}
			return reading(onScreen, shownScreen)
		}
		f.lookedAt(t, id)
		f.wantScreen(t, store.ScreenUnavailable, id)
		f.wantScreenCalls(t, 2400/1e6)
		f.lookedAt(t, id)
		f.wantScreen(t, store.ScreenRead, id)
	})

	t.Run("A cut reading keeps its whole lines", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, screenReel(t, 1, "short-12s.mp4"))
		f.screen.read = func(int) screenAnswer {
			a := readsAs("ÉCRIT À L'ÉCRAN\n"+onScreen+"\n$ brindle pu", 2400, 8000)
			a.Result.StopReason = "max_tokens"
			return a
		}
		f.lookedAt(t, id)
		f.wantScreen(t, store.ScreenRead, id)
		if item := f.storedItem(t, f.userID, id); item.ScreenText == nil || *item.ScreenText != onScreen {
			t.Errorf("screen text %v, want %q", deref(item.ScreenText), onScreen)
		}
		if line := f.screenLinesOf(id); !strings.Contains(line, `"cut":true`) {
			t.Errorf("log line %s, want cut", line)
		}
		f.lookedAt(t, id)
		f.screen.wantSteps(t, store.ScreenRead)
	})

	t.Run("A reading that sees nothing is final", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, screenReel(t, 1, "short-12s.mp4"))
		f.screen.read = func(int) screenAnswer { return readsAs("ÉCRIT À L'ÉCRAN\n(rien d'écrit)\n\nMONTRÉ\n", 2400, 20) }
		f.lookedAt(t, id)
		f.wantScreen(t, store.ScreenBlank, id)
		if strings.Contains(messageText(t, f.ai.MessageBodies()[0]), "ecran") {
			t.Error("the request holds a screen block")
		}
		f.lookedAt(t, id)
		f.screen.wantSteps(t, store.ScreenRead)
	})

	t.Run("The reels of a night are bounded", func(t *testing.T) {
		f := newReelFixture(t, func(b *voiceBounds) { b.reel, b.screen, b.grab = time.Minute, 2*time.Minute, time.Minute })
		var ids []string
		for n := 1; n <= 4; n++ {
			ids = append(ids, f.stored(t, n, screenReel(t, n, "short-12s.mp4")))
		}
		f.screen.during = func(context.Context, sentScreen) {
			f.clock.Advance(14 * time.Minute) // 28 min after two reels: less than their 3 minutes are left
		}
		f.night(t)
		f.wantScreen(t, store.ScreenRead, ids[:2]...)
		f.wantScreen(t, store.ScreenUnavailable, ids[2:]...)
		f.screen.wantSteps(t, store.ScreenRead, store.ScreenRead)
		f.wantBatch(t, ids...)
	})

	t.Run("An immediate analysis keeps the time of its call", func(t *testing.T) {
		// A step of 6 s that runs 4 s past its bound, in real time, as a slow child or a write may:
		// the call still has its whole 3 minutes.
		f := newReelFixture(t, func(b *voiceBounds) {
			b.noVoice, b.reel, b.screen, b.grab, b.choose, b.read = true, time.Second, 5*time.Second, time.Second, time.Second, time.Second
		})
		id := f.stored(t, 1, screenReel(t, 1, "short-12s.mp4"))
		var began time.Time
		f.duringGrab = func(context.Context) (framegrab.Result, bool, error) {
			time.Sleep(time.Until(began.Add(10 * time.Second))) // past the 6 s of the step, its context ignored
			return framegrab.Result{}, true, fmt.Errorf("slow: %w", framegrab.ErrStopped)
		}
		var left time.Duration
		f.ai.OnMessage(func(ctx context.Context, _ int) {
			if deadline, ok := ctx.Deadline(); ok {
				left = time.Until(deadline)
			}
		})
		f.script(f.validAnswer(t, screenFiche))
		began = time.Now()
		capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
		if left < analysis.DirectCallTimeout-time.Second {
			t.Errorf("the analysis call had %v, want its %v", left, analysis.DirectCallTimeout)
		}
		f.wantScreen(t, store.ScreenUnreadable, id)
	})
}

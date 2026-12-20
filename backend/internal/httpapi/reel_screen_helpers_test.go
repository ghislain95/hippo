package httpapi_test

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"slices"
	"strings"
	"sync"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/framegrab/framegrabtest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The screen of a reel is tested from the API to the services it meets (reel-images design D5):
// Instagram serves the fictional videos and covers of testdata/screen, the screen calls go to a fake
// of the Messages API that records every byte and plays what the test scripts, the analysis calls and
// the batches to the fake of the fixture. Between them everything is real: the reader of the reels and
// its address policy, the children that take the frames and copy a cover, the pass and SQLite.

const (
	// onScreen is what the fake reading reads unless a test scripts something else.
	onScreen    = "$ brindle draft --all"
	shownScreen = "1. Un terminal montre une commande."
)

// screenSystem is the start of the body of a screen call, which the router tells them by.
var screenSystem = func() []byte {
	p, err := prompt.LoadScreen()
	if err != nil {
		panic(err)
	}
	quoted, _ := json.Marshal(p.System)
	return append([]byte(`"system":`), quoted...)
}()

// screenRouter is the AI service of a reel fixture: the screen calls to the screen fake, the rest to
// the fake of the fixture.
type screenRouter struct {
	*analysistest.Analyzer
	screen *screenService
}

func (r *screenRouter) Message(ctx context.Context, body io.ReadSeeker, size int64) (analysis.Result, error) {
	if _, err := body.Seek(0, io.SeekStart); err != nil {
		return analysis.Result{}, err
	}
	raw, err := io.ReadAll(io.LimitReader(body, size+1))
	if err != nil || int64(len(raw)) != size {
		return analysis.Result{}, &analysis.RejectedError{Status: 400, Type: "invalid_request_error"}
	}
	if bytes.Contains(raw, screenSystem) {
		return r.screen.message(ctx, raw)
	}
	return r.Analyzer.Message(ctx, bytes.NewReader(raw), size)
}

// sentScreen is a screen call as the service read it.
type sentScreen struct {
	step      string // store.ScreenChoose or store.ScreenRead
	raw       []byte
	maxTokens int
	thinking  string
	labels    []string // the text before each image
	images    [][]byte
	text      string // every text block, joined
}

// screenAnswer is what a screen call answers: a message, an error status, no answer, an unreadable
// answer, or nothing until the call is given up.
type screenAnswer struct {
	analysistest.Answer
	silent bool
}

func readsAs(text string, input, output int64) screenAnswer {
	return screenAnswer{Answer: analysistest.Answered(analysis.Result{
		Kind: analysis.ResultSucceeded, StopReason: "end_turn", Text: text, Usage: analysis.Usage{Input: input, Output: output},
	})}
}

// reading is the answer of a reading that saw written and shown.
func reading(written, shown string) screenAnswer {
	return readsAs("ÉCRIT À L'ÉCRAN\n"+written+"\n\nMONTRÉ\n"+shown, 2400, 200)
}

// choosing is the answer of a choice of the seconds.
func choosing(seconds ...any) screenAnswer {
	picks := make([]map[string]any, 0, len(seconds))
	for _, s := range seconds {
		picks = append(picks, map[string]any{"n": s, "raison": "texte nouveau"})
	}
	raw, _ := json.Marshal(map[string]any{"choix": picks})
	return readsAs("Voici mon choix : "+string(raw), 800, 60)
}

func screenRefused(status int, errorType string) screenAnswer {
	return screenAnswer{Answer: analysistest.Rejected(status, errorType)}
}

// screenService is the fake of the screen calls.
type screenService struct {
	t  *testing.T
	mu sync.Mutex
	// choose and read answer the n-th call of their step, counted from 0; during runs in each call,
	// before it answers.
	choose, read func(n int) screenAnswer
	during       func(ctx context.Context, call sentScreen)
	calls        []sentScreen
	atOnce, most int
}

func newScreenService(t *testing.T) *screenService {
	return &screenService{
		t:      t,
		choose: func(int) screenAnswer { return choosing(1, 2) },
		read:   func(int) screenAnswer { return reading(onScreen, shownScreen) },
	}
}

func (s *screenService) message(ctx context.Context, raw []byte) (analysis.Result, error) {
	call := parseScreen(s.t, raw)
	s.mu.Lock()
	s.atOnce++
	s.most = max(s.most, s.atOnce)
	n := 0
	for _, c := range s.calls {
		if c.step == call.step {
			n++
		}
	}
	s.calls = append(s.calls, call)
	answer, during := s.read, s.during
	if call.step == store.ScreenChoose {
		answer = s.choose
	}
	s.mu.Unlock()
	defer func() {
		s.mu.Lock()
		s.atOnce--
		s.mu.Unlock()
	}()
	if during != nil {
		during(ctx, call)
	}
	a := answer(n)
	switch {
	case a.silent:
		<-ctx.Done()
		return analysis.Result{}, fmt.Errorf("screen fake: %w", ctx.Err())
	case a.Rejected != nil:
		return analysis.Result{}, a.Rejected
	case a.Server != nil:
		return analysis.Result{}, a.Server
	case a.NoAnswer:
		return analysis.Result{}, analysistest.ErrLost
	case a.Unreadable:
		return analysis.Result{}, fmt.Errorf("screen fake: %w", analysis.ErrUnreadableAnswer)
	}
	if err := ctx.Err(); err != nil {
		return analysis.Result{}, err
	}
	return a.Result, nil
}

// parseScreen reads a body of a screen call; anything but the body Hippo writes fails the test.
func parseScreen(t *testing.T, raw []byte) sentScreen {
	var body struct {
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
				Source struct {
					Type      string `json:"type"`
					MediaType string `json:"media_type"`
					Data      string `json:"data"`
				} `json:"source"`
			} `json:"content"`
		} `json:"messages"`
	}
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&body); err != nil || len(body.Messages) != 1 {
		t.Errorf("a screen call that is not the body of Hippo: %v", err)
		return sentScreen{raw: raw}
	}
	call := sentScreen{raw: raw, maxTokens: body.MaxTokens, thinking: body.Thinking.Type, step: store.ScreenRead}
	var texts []string
	last := ""
	for _, block := range body.Messages[0].Content {
		switch block.Type {
		case "text":
			texts = append(texts, block.Text)
			last = block.Text
		case "image":
			data, err := base64.StdEncoding.DecodeString(block.Source.Data)
			if err != nil || block.Source.MediaType != "image/jpeg" {
				t.Errorf("an image that is not a JPEG in base64: %v", err)
			}
			call.images, call.labels = append(call.images, data), append(call.labels, last)
		}
	}
	if len(call.labels) > 0 && strings.HasPrefix(call.labels[0], "Planche ") {
		call.step = store.ScreenChoose
	}
	call.text = strings.Join(texts, "\n")
	return call
}

func (s *screenService) received() []sentScreen {
	s.mu.Lock()
	defer s.mu.Unlock()
	return slices.Clone(s.calls)
}

// steps are the steps of the calls received, in order.
func (s *screenService) steps() []string {
	var steps []string
	for _, c := range s.received() {
		steps = append(steps, c.step)
	}
	return steps
}

func (s *screenService) wantSteps(t *testing.T, want ...string) {
	t.Helper()
	if got := s.steps(); !slices.Equal(got, want) {
		t.Errorf("screen calls %v, want %v", got, want)
	}
}

func (s *screenService) bytes() []byte {
	var all [][]byte
	for _, c := range s.received() {
		all = append(all, c.raw)
	}
	return bytes.Join(all, []byte("\n"))
}

// hookedGrabber is the real grabber, with the hook of the test.
type hookedGrabber struct {
	grabber *framegrab.Grabber
	f       *reelFixture
}

func (g *hookedGrabber) Grab(ctx context.Context, video *os.File) (framegrab.Result, error) {
	g.f.grabs.Add(1)
	if hook := g.f.duringGrab; hook != nil {
		if res, answered, err := hook(ctx); answered {
			return res, err
		}
	}
	return g.grabber.Grab(ctx, video)
}

// screenReel is a reel whose video is the fictional one name, with a caption.
func screenReel(t *testing.T, n int, name string) reel {
	return reel{caption: captionOf(n), file: framegrabtest.Fixture(t, name)}
}

// coverPage is an embed page without video that gives the cover at address, blocked by copyright
// or a photo.
func coverPage(n int, address string, blocked bool) http.HandlerFunc {
	r := pagestest.Reel{ID: reelName(n), Caption: captionOf(n), CoverURL: address}
	if blocked {
		r.Seconds, r.Blocked = 12, true
	}
	return htmlAnswer(pagestest.ReelPage(r))
}

// coverAddress is where the fake Instagram serves the cover of the reel n.
func coverAddress(n int) string { return "scontent.example.com/v/" + reelName(n) + ".jpg" }

// serveCover has Instagram serve body as the cover of the reel n.
func (f *reelFixture) serveCover(n int, body []byte) {
	f.web.handle(coverAddress(n), func(rw http.ResponseWriter, _ *http.Request) {
		rw.Header().Set("Content-Type", "image/jpeg")
		_, _ = rw.Write(body)
	})
}

// wantScreen checks how the screens of ids ended.
func (f *reelFixture) wantScreen(t *testing.T, want string, ids ...string) {
	t.Helper()
	for _, id := range ids {
		item := f.storedItem(t, f.userID, id)
		switch got := item.ScreenOutcome; {
		case got == nil && want != "", got != nil && *got != want:
			t.Errorf("screen of %s = %v, want %q\n%s", id, deref(got), want, f.screenLinesOf(id))
		}
		if reading := want == store.ScreenRead || want == store.ScreenCover; (item.ScreenText != nil || item.ScreenShown != nil) != reading {
			t.Errorf("screen text of %s = %v, %v with the screen %q", id, deref(item.ScreenText), deref(item.ScreenShown), want)
		}
	}
}

// screenLinesOf are the log lines of the screen of id.
func (f *reelFixture) screenLinesOf(id string) string {
	var lines []string
	for line := range strings.SplitSeq(f.logs.String(), "\n") {
		if strings.Contains(line, `"msg":"reel screen"`) && strings.Contains(line, id) {
			lines = append(lines, line)
		}
	}
	return strings.Join(lines, "\n")
}

// wantScreenCalls checks the cost of each screen call recorded, in order.
func (f *reelFixture) wantScreenCalls(t *testing.T, want ...float64) {
	t.Helper()
	calls := storetest.ScreenCalls(t, f.dbPath, f.userID)
	costs := make([]float64, len(calls))
	for i, call := range calls {
		costs[i] = call.CostUSD
	}
	if !slices.EqualFunc(costs, want, func(a, b float64) bool { return max(a-b, b-a) < 1e-9 }) {
		t.Errorf("costs of the screen calls %v, want %v", costs, want)
	}
}

// Costs at the prices of the fixture (1 $ and 5 $ a million tokens).
const (
	readingCost  = (2400*1 + 200*5) / 1e6 // the default answer of a reading
	choosingCost = (800*1 + 60*5) / 1e6   // the answer of choosing
)

// highestChoice and highestReading are the highest costs of a choice of sheets and of a reading of
// frames, at the prices of the fixture.
func highestChoice(sheets int) float64 { return (float64(sheets*2600+1000)*1 + 2000*5) / 1e6 }

func highestReading(frames int) float64 {
	return (float64(frames*1300+1500)*1 + 8000*5) / 1e6
}

// giveScreen writes outcome on the screen of id, as a reading before the test would have: with the
// default reading for read and cover.
func (f *reelFixture) giveScreen(t *testing.T, id, outcome string) {
	t.Helper()
	seen := store.Seen{Outcome: outcome}
	switch outcome {
	case store.ScreenRead, store.ScreenCover:
		seen.Text, seen.Shown, seen.Model, seen.PromptVersion = onScreen, shownScreen, "claude-haiku-5-5", 1
	case store.ScreenBlank:
		seen.Model, seen.PromptVersion = "claude-haiku-5-5", 1
	}
	if written, err := f.store.WriteScreenOutcome(t.Context(), f.userID, id, seen); err != nil || !written {
		t.Fatalf("WriteScreenOutcome = %t, %v", written, err)
	}
}

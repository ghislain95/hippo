package httpapi_test

import (
	"bytes"
	"context"
	"crypto/tls"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/http/httputil"
	"net/netip"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/analysis/mistral"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/soundcopy"
	"github.com/ghislain95/hippo/backend/internal/soundcopy/soundtest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The voice of a reel is tested from the API to the three services it meets: Instagram and the
// transcription service are servers of the test that record every byte, the AI is the fake Analyzer,
// which records every body (reel-voice design D5). Everything between them is real: the fetcher and its
// address policy, the two children, the transcription client, the pass and SQLite.

const (
	voiceKey = "test-voice-key-MUST-NOT-LEAK"
	// spoken is what the voice says unless a test scripts something else, and spokenFiche a fiche that
	// holds its only figure: no second pass is asked for it.
	spoken      = "Mélange le sarrasin et laisse reposer 25 minutes."
	spokenFiche = `{"template":"tip","tip":"Laisser reposer 25 minutes.","steps":[],"materials":[],"warnings":[]}`
)

// reelWeb is Instagram and every other site, served over TLS under their real names.
type reelWeb struct {
	server *httptest.Server
	t      *testing.T

	mu       sync.Mutex
	handlers map[string]http.HandlerFunc // by host + path
	asked    []string                    // host + path?query of every request
	received bytes.Buffer                // every request, whole
}

func (w *reelWeb) ServeHTTP(rw http.ResponseWriter, r *http.Request) {
	dump, _ := httputil.DumpRequest(r, true) // a cut request fails the checks on what was asked
	w.mu.Lock()
	address := r.Host + r.URL.Path
	if r.URL.RawQuery != "" {
		address += "?" + r.URL.RawQuery
	}
	w.asked = append(w.asked, address)
	w.received.Write(dump)
	handler := w.handlers[r.Host+r.URL.Path]
	w.mu.Unlock()
	if handler == nil {
		http.NotFound(rw, r)
		return
	}
	handler(rw, r)
}

func (w *reelWeb) handle(address string, handler http.HandlerFunc) {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.handlers[address] = handler
}

// requests are the addresses asked so far that hold part.
func (w *reelWeb) requests(part string) []string {
	w.mu.Lock()
	defer w.mu.Unlock()
	return slices.DeleteFunc(slices.Clone(w.asked), func(address string) bool { return !strings.Contains(address, part) })
}

func (w *reelWeb) wantAsked(want int, part string) {
	w.t.Helper()
	if got := w.requests(part); len(got) != want {
		w.t.Errorf("%d requests to %q: %v; want %d", len(got), part, got, want)
	}
}

func (w *reelWeb) bytes() []byte {
	w.mu.Lock()
	defer w.mu.Unlock()
	return bytes.Clone(w.received.Bytes())
}

// voiceService is the transcription service.
type voiceService struct {
	server *httptest.Server

	mu           sync.Mutex
	script       []http.HandlerFunc // the next answers, the last one repeated
	bodies       [][]byte
	headers      []http.Header
	atOnce, most int
}

func (s *voiceService) ServeHTTP(rw http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	s.atOnce++
	s.most = max(s.most, s.atOnce)
	s.mu.Unlock()
	defer func() {
		s.mu.Lock()
		s.atOnce--
		s.mu.Unlock()
	}()
	body, _ := io.ReadAll(r.Body) // a cut body fails the checks on what was received
	s.mu.Lock()
	s.bodies, s.headers = append(s.bodies, body), append(s.headers, r.Header.Clone())
	handler := hears(spoken, 60)
	if len(s.script) > 0 {
		handler = s.script[0]
		if len(s.script) > 1 {
			s.script = s.script[1:]
		}
	}
	s.mu.Unlock()
	handler(rw, r)
}

func (s *voiceService) answers(handlers ...http.HandlerFunc) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.script = handlers
}

func (s *voiceService) sounds() [][]byte {
	s.mu.Lock()
	defer s.mu.Unlock()
	return slices.Clone(s.bodies)
}

// hears is the answer of the service to a voice that says text for seconds.
func hears(text string, seconds float64) http.HandlerFunc {
	return func(rw http.ResponseWriter, _ *http.Request) {
		rw.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(rw).Encode(map[string]any{
			"model": analysis.TranscriptionModel, "text": text, "usage": map[string]any{"prompt_audio_seconds": seconds},
		})
	}
}

func refuses(status int, body string) http.HandlerFunc {
	return func(rw http.ResponseWriter, _ *http.Request) {
		rw.WriteHeader(status)
		_, _ = rw.Write([]byte(body))
	}
}

func hangsUp(http.ResponseWriter, *http.Request) { panic(http.ErrAbortHandler) }

// reelFixture is an API whose analysis listens to the reels and reads their screen.
type reelFixture struct {
	fixture
	web     *reelWeb
	service *voiceService
	screen  *screenService
	// duringGrab, when set, runs as the frames of a video are taken, before the real child; a
	// grab that returns ok=false is answered by it instead.
	duringGrab func(ctx context.Context) (res framegrab.Result, answered bool, err error)
	// grabs counts the frames asked of the grabber.
	grabs atomic.Int32
	tmp   string // the temporary folder of the pass
	// scripted tells that the AI has its answers; else analysed gives it one that holds spokenFiche.
	scripted bool
}

// script sets what the AI answers to the next direct calls, the last one repeated.
func (f *reelFixture) script(answers ...analysistest.Answer) {
	f.ai.ScriptMessages(answers...)
	f.scripted = true
}

// voiceBounds are the bounds of the step of a reel in a test: those of production unless it sets
// them, since the clock of the fixture does not move by itself. The steps before the calls get
// minutes, so that a loaded machine does not miss them.
type voiceBounds struct {
	reel, call, client time.Duration
	endpoint           string // of the transcription service; "" for the one of the fixture
	local              netip.AddrPort
	// noVoice is a NAS without transcription key: the screen alone is read.
	noVoice bool
	// screen is the bound of the screen, after the voice; grab, choose and read those of its steps,
	// and grabLimits the limits of the child.
	screen, grab, choose, read time.Duration
	grabLimits                 framegrab.Limits
}

func newReelFixture(t *testing.T, change ...func(*voiceBounds)) *reelFixture {
	t.Helper()
	return newReelFixtureAt(t, "", change...)
}

// newReelFixtureAt is newReelFixture on the database at dbPath.
func newReelFixtureAt(t *testing.T, dbPath string, change ...func(*voiceBounds)) *reelFixture {
	t.Helper()
	limits := framegrab.DefaultLimits()
	limits.Timeout, limits.SoftStop = 5*time.Minute, framegrab.MaxSoftStop // under the race detector, the decoding is slow
	bounds := voiceBounds{reel: 10 * time.Minute, client: 5 * time.Minute, screen: 20 * time.Minute, grab: 5 * time.Minute, grabLimits: limits}
	for _, c := range change {
		c(&bounds)
	}
	f := &reelFixture{tmp: filepath.Join(t.TempDir(), "tmp")}
	cert, roots := pagestest.Certificate(t, "www.instagram.com", "*.example.com", "www.youtube.com")
	f.web = &reelWeb{t: t, handlers: map[string]http.HandlerFunc{}}
	f.web.server = httptest.NewUnstartedServer(f.web)
	f.web.server.TLS = &tls.Config{Certificates: []tls.Certificate{cert}, MinVersion: tls.VersionTLS12}
	f.web.server.StartTLS()
	t.Cleanup(f.web.server.Close)
	f.service = &voiceService{}
	f.service.server = httptest.NewServer(f.service)
	t.Cleanup(f.service.server.Close)
	f.screen = newScreenService(t)
	if bounds.endpoint == "" {
		bounds.endpoint = f.service.server.URL
	}

	f.fixture = newFixtureWith(t, dbPath, func(cfg *analysis.PassConfig) {
		tmp, _, err := extraction.OpenTempDir(f.tmp)
		if err != nil {
			t.Fatal(err)
		}
		cfg.Temp = tmp
		// The real copier of the images: one sent by mistake would reach the AI, where a test looks for it.
		cfg.Copier = imagecopy.NewCopier([]string{os.Args[0], imagecopy.ChildCommand}, imagecopy.DefaultLimits())
		client, err := mistral.New(voiceKey, mistral.WithEndpoint(bounds.endpoint), mistral.WithTimeout(bounds.client))
		if err != nil {
			t.Fatal(err)
		}
		soundLimits := soundcopy.DefaultLimits()
		soundLimits.Timeout = 5 * time.Minute
		cfg.Reels = &analysis.ReelConfig{
			Reels: extraction.NewReelReader(extraction.ReelReaderOptions{
				Policy:   func(addr netip.AddrPort) bool { return addr != bounds.local },
				Resolver: resolveTo(f.web.server.Listener.Addr().(*net.TCPAddr).AddrPort()), RootCAs: roots, Version: "test",
				ReaderCommand: []string{os.Args[0], extraction.ChildCommand}, TempDir: tmp,
				PageTimeout: 5 * time.Minute, VideoTimeout: 5 * time.Minute, CoverTimeout: 5 * time.Minute,
			}),
			Frames:       &hookedGrabber{grabber: framegrab.NewGrabber(grabCommand(bounds.grabLimits != limits || bounds.grab < time.Minute), tmp, bounds.grabLimits), f: f},
			Covers:       imagecopy.NewCopier([]string{os.Args[0], imagecopy.ChildCommand}, imagecopy.DefaultLimits()),
			VoiceTimeout: bounds.reel, ReelTimeout: bounds.reel + bounds.screen, GrabTimeout: bounds.grab,
			ChooseTimeout: bounds.choose, ReadTimeout: bounds.read, Pause: 10 * time.Millisecond,
		}
		if !bounds.noVoice {
			cfg.Reels.Voice = &analysis.VoiceConfig{
				Transcriber: client, Sounds: soundcopy.NewCopier([]string{os.Args[0], soundcopy.ChildCommand}, tmp, soundLimits), CallTimeout: bounds.call,
			}
		}
		// The screen calls go to their own fake; the analysis calls and the batches to the fixture's.
		cfg.Analyzer = &screenRouter{Analyzer: cfg.Analyzer.(*analysistest.Analyzer), screen: f.screen}
	})
	return f
}

// reel is a fictional reel of Instagram: its page and its video.
type reel struct {
	caption string // "" when it could not be read: the item is in fallback
	video   soundtest.Video
	// file, when set, is the video served in place of video: a fictional one of testdata/screen.
	file    []byte
	seconds any // announced by the page
	// onPage and onVideo run while Instagram answers.
	onPage, onVideo func()
	// page and media replace the answers.
	page, media http.HandlerFunc
}

func reelName(n int) string     { return fmt.Sprintf("FAKEREEL%03d", n) }
func embedAddress(n int) string { return "www.instagram.com/reel/" + reelName(n) + "/embed/captioned/" }
func videoAddress(n int) string { return "scontent.example.com/v/" + reelName(n) + ".mp4" }
func addressOf(n int) string    { return "https://www.instagram.com/reel/" + reelName(n) + "/" }
func captionOf(n int) string    { return "Légende de la recette " + strings.Repeat("x", n) }
func htmlAnswer(b []byte) http.HandlerFunc {
	return func(rw http.ResponseWriter, _ *http.Request) {
		rw.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = rw.Write(b)
	}
}

// serve has Instagram answer for the reel n.
func (f *reelFixture) serve(n int, r reel) {
	if r.seconds == nil {
		r.seconds = 60
	}
	page := r.page
	if page == nil {
		page = htmlAnswer(pagestest.ReelPage(pagestest.Reel{
			ID: reelName(n), Caption: r.caption, Seconds: r.seconds, VideoURL: "https://" + videoAddress(n) + "?oe=6A",
		}))
	}
	media := r.media
	if media == nil {
		file := r.file
		if file == nil {
			file = r.video.Bytes()
		}
		media = func(rw http.ResponseWriter, _ *http.Request) {
			rw.Header().Set("Content-Type", "video/mp4")
			_, _ = rw.Write(file)
		}
	}
	after := func(run func(), handler http.HandlerFunc) http.HandlerFunc {
		return func(rw http.ResponseWriter, r *http.Request) {
			if run != nil {
				run()
			}
			handler(rw, r)
		}
	}
	f.web.handle(embedAddress(n), after(r.onPage, page))
	f.web.handle(videoAddress(n), after(r.onVideo, media))
}

// stored is the reel n, saved by the owner at address, extracted, and served by Instagram.
func (f *reelFixture) stored(t *testing.T, n int, r reel) string {
	t.Helper()
	f.serve(n, r)
	return f.saved(t, f.userID, addressOf(n), r.caption)
}

// reels are n reels like any other.
func (f *reelFixture) reels(t *testing.T, n int) []string {
	t.Helper()
	ids := make([]string, n)
	for i := range ids {
		ids[i] = f.stored(t, i+1, reel{caption: captionOf(i + 1)})
	}
	return ids
}

// saved is an extracted public link of userID, in fallback without content when caption is "".
func (f *reelFixture) saved(t *testing.T, userID, address, caption string) string {
	t.Helper()
	captured, _, err := f.store.CaptureItem(t.Context(), userID, linkTo(address), nil)
	if err != nil {
		t.Fatalf("CaptureItem: %v", err)
	}
	extracted := store.Extraction{Mode: "fallback"}
	if caption != "" {
		extracted = store.Extraction{Mode: "full", ContentText: &caption}
	}
	if written, err := f.store.WriteExtraction(t.Context(), userID, captured.ID, extracted); err != nil || !written {
		t.Fatalf("WriteExtraction = %v, %v", written, err)
	}
	return captured.ID
}

// night runs the nightly pass.
func (f *reelFixture) night(t *testing.T) {
	t.Helper()
	if err := f.pass.Run(t.Context()); err != nil {
		t.Fatalf("Run: %v", err)
	}
}

// analysed analyses id now, and returns the item answered.
func (f *reelFixture) analysed(t *testing.T, id string) map[string]any {
	t.Helper()
	if !f.scripted {
		f.script(f.validAnswer(t, spokenFiche))
	}
	raw, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
	wantItemSchema(t, raw)
	assertMembers(t, item, map[string]any{"status": "analyzed"})
	return item
}

// wantVoice checks how the voices of ids ended.
func (f *reelFixture) wantVoice(t *testing.T, want string, ids ...string) {
	t.Helper()
	for _, id := range ids {
		item := f.storedItem(t, f.userID, id)
		switch got := item.VoiceOutcome; {
		case got == nil && want != "", got != nil && *got != want:
			t.Errorf("voice of %s = %v, want %q\n%s", id, deref(got), want, f.linesOf(id))
		}
		if (item.Transcript != nil) != (want == "read") {
			t.Errorf("transcript of %s = %v with the voice %q", id, deref(item.Transcript), want)
		}
	}
}

func deref(s *string) string {
	if s == nil {
		return "<nil>"
	}
	return *s
}

// wantSounds checks how many sounds the transcription service received.
func (f *reelFixture) wantSounds(t *testing.T, want int) {
	t.Helper()
	if got := len(f.service.sounds()); got != want {
		t.Errorf("the transcription service received %d sounds, want %d", got, want)
	}
}

// wantSpent checks the month's spend as the statistics give it.
func (f *reelFixture) wantSpent(t *testing.T, want float64) {
	t.Helper()
	wantCost(t, f.statsOf(t, testToken), want)
}

// lastBatch returns the text of the message of each item of the last batch sent.
func (f *reelFixture) lastBatch(t *testing.T) map[string]string {
	t.Helper()
	bodies := f.ai.Bodies()
	if len(bodies) == 0 {
		t.Fatal("no batch was sent")
	}
	var body struct {
		Requests []struct {
			CustomID string          `json:"custom_id"`
			Params   json.RawMessage `json:"params"`
		} `json:"requests"`
	}
	if err := json.Unmarshal(bodies[len(bodies)-1].Raw, &body); err != nil {
		t.Fatal(err)
	}
	texts := map[string]string{}
	for _, r := range body.Requests {
		texts[r.CustomID] = messageText(t, r.Params)
	}
	return texts
}

// messageText is the text of the message of a request.
func messageText(t *testing.T, params []byte) string {
	t.Helper()
	var request struct {
		Messages []struct {
			Content []struct {
				Text string `json:"text"`
			} `json:"content"`
		} `json:"messages"`
	}
	if err := json.Unmarshal(params, &request); err != nil || len(request.Messages) != 1 || len(request.Messages[0].Content) == 0 {
		t.Fatalf("request without its message: %v", err)
	}
	return request.Messages[0].Content[0].Text
}

// transcription is the block of a message that holds text.
func transcription(text string) string { return "\n<transcription>\n" + text + "\n</transcription>" }

// wantBatch checks that the last batch carries exactly ids.
func (f *reelFixture) wantBatch(t *testing.T, ids ...string) map[string]string {
	t.Helper()
	texts := f.lastBatch(t)
	for _, id := range ids {
		if _, ok := texts[id]; !ok {
			t.Errorf("the batch does not carry %s", id)
		}
	}
	if len(texts) != len(ids) || f.ai.Creates() != 1 {
		t.Errorf("%d batches, the last of %d items; want one of %d", f.ai.Creates(), len(texts), len(ids))
	}
	return texts
}

// toTheAI is every byte the AI received.
func (f *reelFixture) toTheAI() []byte {
	sent := f.ai.MessageBodies()
	for _, body := range f.ai.Bodies() {
		sent = append(sent, body.Raw)
	}
	return bytes.Join(sent, []byte("\n"))
}

// linesOf are the log lines of the listening to id.
func (f *reelFixture) linesOf(id string) string {
	var lines []string
	for line := range strings.SplitSeq(f.logs.String(), "\n") {
		if strings.Contains(line, `"msg":"reel voice"`) && strings.Contains(line, id) {
			lines = append(lines, line)
		}
	}
	return strings.Join(lines, "\n")
}

func (f *reelFixture) makePrivate(t *testing.T, id string) func() {
	return func() {
		if _, err := f.store.SetPrivate(context.Background(), f.userID, id, true); err != nil {
			t.Errorf("SetPrivate: %v", err)
		}
	}
}

// wantCalls checks the cost of each sound sent, in order.
func (f *reelFixture) wantCalls(t *testing.T, want ...float64) {
	t.Helper()
	calls := storetest.TranscriptionCalls(t, f.dbPath, f.userID)
	costs := make([]float64, len(calls))
	for i, call := range calls {
		costs[i] = call.CostUSD
	}
	if !slices.EqualFunc(costs, want, func(a, b float64) bool { return max(a-b, b-a) < 1e-9 }) {
		t.Errorf("costs of the sounds %v, want %v", costs, want)
	}
}

// plainServer is a server in http that records how many requests it got.
func plainServer(t *testing.T) (address *url.URL, requests func() int) {
	t.Helper()
	var mu sync.Mutex
	count := 0
	server := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		mu.Lock()
		defer mu.Unlock()
		count++
	}))
	t.Cleanup(server.Close)
	address, err := url.Parse(server.URL)
	if err != nil {
		t.Fatal(err)
	}
	return address, func() int {
		mu.Lock()
		defer mu.Unlock()
		return count
	}
}

// refusingService is an address whose connections are all cut at once, and how many there were.
func refusingService(t *testing.T) (address string, connections func() int) {
	t.Helper()
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = listener.Close() })
	var mu sync.Mutex
	count := 0
	go func() {
		for {
			conn, err := listener.Accept()
			if err != nil {
				return
			}
			mu.Lock()
			count++
			mu.Unlock()
			_ = conn.Close()
		}
	}()
	return "http://" + listener.Addr().String(), func() int {
		mu.Lock()
		defer mu.Unlock()
		return count
	}
}

// unlinkedFiles counts the descriptors of the process open on a regular file without name.
func unlinkedFiles(t *testing.T) int {
	t.Helper()
	dir := "/dev/fd"
	if runtime.GOOS == "linux" {
		dir = "/proc/self/fd"
	}
	list, err := os.ReadDir(dir)
	if err != nil {
		t.Fatalf("list descriptors: %v", err)
	}
	n := 0
	for _, e := range list {
		fd, err := strconv.Atoi(e.Name())
		if err != nil {
			continue
		}
		var st syscall.Stat_t
		if syscall.Fstat(fd, &st) == nil && st.Mode&syscall.S_IFMT == syscall.S_IFREG && st.Nlink == 0 {
			n++
		}
	}
	return n
}

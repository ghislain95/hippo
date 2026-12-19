package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
	_ "time/tzdata" // the Paris zone without the machine's time zone database

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/assetfs"
	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/classification"
	"github.com/ghislain95/hippo/backend/internal/editing"
	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/export"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/httpapi"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/library"
	"github.com/ghislain95/hippo/backend/internal/news"
	"github.com/ghislain95/hippo/backend/internal/newswriting"
	"github.com/ghislain95/hippo/backend/internal/review"
	"github.com/ghislain95/hippo/backend/internal/stats"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// testToken and otherToken are fake tokens of two users, valid only in these tests.
const (
	testToken  = "test-token-0123456789abcdef012345"
	otherToken = "other-token-0123456789abcdef01234"
)

const notImplementedType = "urn:hippo:problem:not-implemented"

// testBudgetUSD is the monthly budget of the fixtures (MONTHLY_BUDGET_USD), in US dollars.
const testBudgetUSD = 5.0

type fixture struct {
	server    *httptest.Server
	pass      *analysis.Pass         // the analysis of newAnalysisFixture, nil otherwise
	ai        *analysistest.Analyzer // its fake AI service
	store     *store.Store
	dbPath    string
	assetsDir string // DATA_DIR/assets of this test
	logs      *syncBuffer
	logLevel  *slog.LevelVar // of logs: info, unless the test lowers it
	clock     *testClock     // the store's clock
	userID    string         // owner of testToken
	otherID   string         // owner of otherToken
	// exportHook is the export's AfterPage, which a scenario sets to pause an export after a
	// page; exportFiles counts the image files the exports open.
	exportHook  *pageHook
	exportFiles *countingFiles
}

// serverSetup changes the server of a fixture: the export's deadlines and the server's own
// timeouts and socket buffers, for the transfer scenarios of markdown-export. The zero value is
// the server of every other test.
type serverSetup struct {
	exportIdle, exportMax time.Duration // zero means the defaults of httpapi
	// timeouts, when set, are the server's ReadTimeout and WriteTimeout (60 s in cmd/hippo).
	timeouts time.Duration
	// smallBuffers gives each accepted connection a small send buffer, so that a client that
	// stops reading blocks the server's writes after a few kilobytes.
	smallBuffers bool
	// watch changes the choices of the watch: their catalogue, and the sites they ask. Without it
	// they know the catalogue of the service, and reach no site at all.
	watch func(*news.ChoicesOptions)
}

// nowhere resolves no name, and refuses every address: no test reaches a real site.
type nowhere struct{}

func (nowhere) Resolve(_ context.Context, host string, _ uint16) ([]netip.AddrPort, error) {
	return nil, &net.DNSError{Err: "no such host", Name: host, IsNotFound: true}
}

func (nowhere) policy(netip.AddrPort) bool { return false }

// smallSocketBuffer is the send buffer of a connection under serverSetup.smallBuffers.
const smallSocketBuffer = 8 << 10

// pageHook is the AfterPage of a fixture's export service, settable once the fixture exists.
type pageHook struct {
	mu sync.Mutex
	fn func(itemIDs []string)
}

func (h *pageHook) set(fn func(itemIDs []string)) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.fn = fn
}

func (h *pageHook) call(itemIDs []string) {
	h.mu.Lock()
	fn := h.fn
	h.mu.Unlock()
	if fn != nil {
		fn(itemIDs)
	}
}

// countingFiles opens the image files of the assets directory for the export, and counts them.
type countingFiles struct {
	dir   *assetfs.Dir
	opens atomic.Int64
}

func (c *countingFiles) Open(rel string) (*os.File, error) {
	c.opens.Add(1)
	return c.dir.Open(rel)
}

// smallBufferListener gives each accepted TCP connection a small send buffer.
type smallBufferListener struct{ net.Listener }

func (l smallBufferListener) Accept() (net.Conn, error) {
	conn, err := l.Listener.Accept()
	if tcp, ok := conn.(*net.TCPConn); ok && err == nil {
		if err := tcp.SetWriteBuffer(smallSocketBuffer); err != nil {
			return nil, errors.Join(err, conn.Close())
		}
	}
	return conn, err
}

// newFixture starts the real handler on a real SQLite database (docs/dev/testing.md), with two
// users: testToken authenticates the owner, otherToken a second user (RG-90). The store reads
// the time from f.clock, and the capture dates notes in the Paris zone of the embedded time
// zone database, whatever the zone of the machine.
func newFixture(t *testing.T) fixture {
	t.Helper()
	return newFixtureAt(t, "")
}

// newFixtureAt is newFixture on the database at dbPath, migrated as the service does at
// start-up; its first user becomes the owner of testToken. An empty dbPath is a new database.
func newFixtureAt(t *testing.T, dbPath string) fixture {
	t.Helper()
	return newFixtureWith(t, dbPath, nil)
}

// newAnalysisFixture is newFixture with the real analysis pass (analyze-and-retry): the fake AI
// service, a budget of 5 dollars, the store's clock, the prices of Haiku. configure changes its
// configuration (no API key, another AI service…). f.pass.Run runs the nightly pass on demand.
func newAnalysisFixture(t *testing.T, configure ...func(*analysis.PassConfig)) fixture {
	t.Helper()
	return newFixtureWith(t, "", func(cfg *analysis.PassConfig) {
		for _, c := range configure {
			c(cfg)
		}
	})
}

// newFixtureWith is newFixtureAt; a non-nil configure wires the analysis pass.
func newFixtureWith(t *testing.T, dbPath string, configure func(*analysis.PassConfig)) fixture {
	t.Helper()
	return newFixtureSetup(t, dbPath, configure, serverSetup{})
}

// newFixtureSetup is newFixtureWith on a server changed by setup.
func newFixtureSetup(t *testing.T, dbPath string, configure func(*analysis.PassConfig), setup serverSetup) fixture {
	t.Helper()
	clock := &testClock{now: fixtureStart}
	if dbPath == "" {
		users, err := twoUsersDatabase()
		if err != nil {
			t.Fatalf("database of the two users: %v", err)
		}
		st, path := storetest.OpenImage(t, users.image, clock.Now)
		return serveSetup(t, st, path, clock, users.userID, users.otherID, configure, setup)
	}
	st := storetest.OpenAt(t, dbPath, clock.Now)
	// The database may hold its owner already: EnsureSingleUser finds them, as the service does.
	userID, err := st.EnsureSingleUser(context.Background(), auth.HashToken(testToken))
	if err != nil {
		t.Fatalf("EnsureSingleUser: %v", err)
	}
	otherID, err := createOtherUser(context.Background(), st)
	if err != nil {
		t.Fatal(err)
	}
	return serveSetup(t, st, dbPath, clock, userID, otherID, configure, setup)
}

// fixtureStart is the time of f.clock when a fixture starts, and the time its two users and
// their starting categories were created.
var fixtureStart = time.Date(2026, 10, 27, 10, 0, 0, 0, time.UTC)

// createTwoUsers creates on st the owner of testToken and the second user, of otherToken, both with
// the former starting tree, the one of the only user in production (docs/dev/testing.md).
func createTwoUsers(ctx context.Context, st *store.Store) (userID, otherID string, err error) {
	if userID, err = st.CreateUserWithTree(ctx, "owner", auth.HashToken(testToken), store.FormerStartingTree); err != nil {
		return "", "", fmt.Errorf("CreateUserWithTree: %w", err)
	}
	if otherID, err = createOtherUser(ctx, st); err != nil {
		return "", "", err
	}
	return userID, otherID, nil
}

// createOtherUser creates on st the second user, of otherToken, with the former starting tree.
func createOtherUser(ctx context.Context, st *store.Store) (string, error) {
	otherID, err := st.CreateUserWithTree(ctx, "other", auth.HashToken(otherToken), store.FormerStartingTree)
	if err != nil {
		return "", fmt.Errorf("CreateUserWithTree: %w", err)
	}
	return otherID, nil
}

// twoUsersImage is a new database once createTwoUsers ran on it at fixtureStart, and the ids of
// its two users.
type twoUsersImage struct {
	image           storetest.Image
	userID, otherID string
}

// twoUsersDatabase builds, once per test binary, the database every new fixture starts from:
// creating the two users and their starting categories cost about a seventh of the package's
// time under -race (docs/dev/testing.md). Each fixture opens a copy of its own, with an epoch of
// its own: the same users, ids and categories as if it had created them at fixtureStart.
var twoUsersDatabase = sync.OnceValues(func() (twoUsersImage, error) {
	var users twoUsersImage
	image, err := storetest.NewImage(func() time.Time { return fixtureStart }, func(ctx context.Context, st *store.Store) error {
		var err error
		users.userID, users.otherID, err = createTwoUsers(ctx, st)
		return err
	})
	users.image = image
	return users, err
})

// serve starts the real handler on st, the store of the database at dbPath, for the two users
// userID (testToken) and otherID (otherToken), whatever created them.
func serve(t *testing.T, st *store.Store, dbPath string, clock *testClock, userID, otherID string) fixture {
	t.Helper()
	return serveWith(t, st, dbPath, clock, userID, otherID, nil)
}

// serveWith is serve; a non-nil configure wires the analysis pass (newPass).
func serveWith(t *testing.T, st *store.Store, dbPath string, clock *testClock, userID, otherID string,
	configure func(*analysis.PassConfig),
) fixture {
	t.Helper()
	return serveSetup(t, st, dbPath, clock, userID, otherID, configure, serverSetup{})
}

// serveSetup is serveWith on a server changed by setup. The export reads pages of 2 items, so
// that a few items make several pages.
func serveSetup(t *testing.T, st *store.Store, dbPath string, clock *testClock, userID, otherID string,
	configure func(*analysis.PassConfig), setup serverSetup,
) fixture {
	t.Helper()
	paris, err := capture.LoadParis()
	if err != nil {
		t.Fatalf("LoadParis: %v", err)
	}
	assetsDir := filepath.Join(t.TempDir(), "assets")
	assets, err := assetfs.Open(assetsDir)
	if err != nil {
		t.Fatalf("assetfs.Open: %v", err)
	}
	t.Cleanup(func() { _ = assets.Close() }) // after the server: nothing reads it any more
	logs := &syncBuffer{}
	logLevel := &slog.LevelVar{}
	logger := slog.New(slog.NewJSONHandler(logs, &slog.HandlerOptions{Level: logLevel}))
	var (
		pass     *analysis.Pass
		ai       *analysistest.Analyzer
		analyses httpapi.Analyses
		// The statistics read the budget of the pass, as both read MONTHLY_BUDGET_USD in cmd/hippo.
		budget = testBudgetUSD
	)
	if configure != nil {
		pass, ai = newPass(t, st, assets, clock, paris, logger, func(cfg *analysis.PassConfig) {
			configure(cfg)
			budget = cfg.BudgetUSD
		})
		analyses = pass
	}
	watch := news.ChoicesOptions{
		Store: st, Catalogue: news.DefaultCatalogue(), CapUSD: newswriting.CapUSD, Location: paris, Now: clock.Now, Logger: logger,
		Finder: extraction.NewFeedFinder(extraction.FeedFinderOptions{Policy: nowhere{}.policy, Resolver: nowhere{}, Version: "test"}),
	}
	if setup.watch != nil {
		setup.watch(&watch)
	}
	hook, files := &pageHook{}, &countingFiles{dir: assets}
	handler := httpapi.NewServer(httpapi.Options{
		Analyses:   analyses,
		Store:      st,
		Auth:       twoUsers{auth.NewSingleUser(userID, auth.HashToken(testToken)), auth.NewSingleUser(otherID, auth.HashToken(otherToken))},
		Capture:    capture.NewService(st, noWake{}, paris, logger),
		Assets:     st,
		Items:      editing.NewService(st, paris, logger),
		Library:    library.NewService(st, clock.Now),
		Reviews:    review.NewService(st),
		Editions:   edition.NewReader(st, clock.Now, paris),
		Watch:      news.NewChoices(watch),
		Shopping:   st,
		Follows:    st,
		Categories: classification.NewService(st, logger),
		Stats:      stats.NewService(st, stats.Config{Now: clock.Now, Location: paris, BudgetUSD: budget}),
		Export: export.NewService(st, files, export.Config{
			Now: clock.Now, Location: paris, PageSize: 2, Logger: logger, AfterPage: hook.call,
		}),
		ItemGestures:      st,
		ExportIdleTimeout: setup.exportIdle,
		ExportMaxDuration: setup.exportMax,
		AssetFiles:        assets,
		Logger:            logger,
		Version:           "test",
	})
	server := httptest.NewUnstartedServer(handler)
	if setup.timeouts > 0 {
		server.Config.ReadTimeout, server.Config.WriteTimeout = setup.timeouts, setup.timeouts
		// As cmd/hippo: the headers have their own bound, so that a loaded machine reading them
		// slowly does not drop the connection before the export starts.
		server.Config.ReadHeaderTimeout = 10 * time.Second
	}
	if setup.smallBuffers {
		server.Listener = smallBufferListener{server.Listener}
	}
	server.Start()
	t.Cleanup(server.Close)
	return fixture{
		server: server, pass: pass, ai: ai, store: st, dbPath: dbPath, assetsDir: assetsDir, logs: logs, logLevel: logLevel, clock: clock,
		userID: userID, otherID: otherID, exportHook: hook, exportFiles: files,
	}
}

// newPass returns the real analysis pass over the fake AI service, closed at the end of the
// test after the server.
func newPass(t *testing.T, st *store.Store, assets *assetfs.Dir, clock *testClock, paris *time.Location, logger *slog.Logger,
	configure func(*analysis.PassConfig),
) (*analysis.Pass, *analysistest.Analyzer) {
	t.Helper()
	p, err := prompt.Load()
	if err != nil {
		t.Fatal(err)
	}
	tmp, _, err := extraction.OpenTempDir(filepath.Join(t.TempDir(), "tmp"))
	if err != nil {
		t.Fatal(err)
	}
	ai := analysistest.New(clock.Now)
	cfg := analysis.PassConfig{
		Store: st, Analyzer: ai, Model: "claude-haiku-5-5", Prompt: p, BudgetUSD: testBudgetUSD, Location: paris, Now: clock.Now,
		Prices: analysis.Prices{InputPerMTok: 1, OutputPerMTok: 5}, Assets: assets, Temp: tmp, Logger: logger,
		// Links and notes only: no image is copied in these tests.
		Copier: imagecopy.NewCopier([]string{"/nonexistent/hippo", imagecopy.ChildCommand}, imagecopy.DefaultLimits()),
	}
	configure(&cfg)
	pass, err := analysis.NewPass(cfg)
	if err != nil {
		t.Fatalf("NewPass: %v", err)
	}
	t.Cleanup(pass.Close)
	return pass, ai
}

// testClock is a settable clock, safe for the goroutines of concurrent requests.
type testClock struct {
	mu  sync.Mutex
	now time.Time
}

func (c *testClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.now
}

func (c *testClock) Set(now time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.now = now
}

func (c *testClock) Advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.now = c.now.Add(d)
}

// noWake is the waker of a capture without extraction worker: the scenarios of the API stay
// deterministic, and the items stay queued.
type noWake struct{}

func (noWake) Wake() {}

// twoUsers authenticates the tokens of two users with the real single-user authenticator.
type twoUsers [2]auth.SingleUser

func (a twoUsers) Authenticate(token string) (string, bool) {
	for _, user := range a {
		if userID, ok := user.Authenticate(token); ok {
			return userID, true
		}
	}
	return "", false
}

// syncBuffer is a log buffer that concurrent requests can write to.
type syncBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *syncBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *syncBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.String()
}

func (f fixture) get(t *testing.T, path, token string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodGet, path, token, "", "")
}

// do sends a request; authorization is the full header value ("" for none).
func (f fixture) do(t *testing.T, method, path, token, contentType, body string) *http.Response {
	t.Helper()
	authorization := ""
	if token != "" {
		authorization = "Bearer " + token
	}
	return f.send(t, method, path, authorization, contentType, body)
}

func (f fixture) send(t *testing.T, method, path, authorization, contentType, body string) *http.Response {
	t.Helper()
	var reader io.Reader
	if body != "" {
		reader = strings.NewReader(body)
	}
	req, err := http.NewRequestWithContext(context.Background(), method, f.server.URL+path, reader)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	if authorization != "" {
		req.Header.Set("Authorization", authorization)
	}
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	resp, err := f.server.Client().Do(req)
	if err != nil {
		t.Fatalf("%s %s: %v", method, path, err)
	}
	t.Cleanup(func() { _ = resp.Body.Close() })
	return resp
}

func decode[T any](t *testing.T, resp *http.Response) T {
	t.Helper()
	var body T
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatalf("decode body: %v", err)
	}
	return body
}

func assertProblem(t *testing.T, resp *http.Response, status int) httpapi.Problem {
	t.Helper()
	if resp.StatusCode != status {
		t.Fatalf("status = %d, want %d", resp.StatusCode, status)
	}
	if got := resp.Header.Get("Content-Type"); got != "application/problem+json" {
		t.Errorf("Content-Type = %q, want application/problem+json", got)
	}
	problem := decode[httpapi.Problem](t, resp)
	if problem.Status != status || problem.Type == "" || problem.Title == "" {
		t.Errorf("problem = %+v, want status %d with a type and a title", problem, status)
	}
	return problem
}

// TestAPIConventions follows openspec/changes/api-contract-v1/specs/api-conventions/spec.md:
// one subtest per scenario, named after it.
func TestAPIConventions(t *testing.T) {
	t.Parallel()
	const wrongToken = "wrong-token-0123456789abcdef0123"

	t.Run("API routes require the bearer token", func(t *testing.T) {
		t.Run("Request without token is rejected", func(t *testing.T) {
			f := newFixture(t)
			resp := f.get(t, "/api/items", "")
			assertProblem(t, resp, http.StatusUnauthorized)
			if !strings.HasPrefix(resp.Header.Get("WWW-Authenticate"), "Bearer") {
				t.Errorf("WWW-Authenticate = %q, want a Bearer challenge", resp.Header.Get("WWW-Authenticate"))
			}
		})

		t.Run("Request with a wrong token is rejected", func(t *testing.T) {
			f := newFixture(t)
			assertProblem(t, f.get(t, "/api/items", wrongToken), http.StatusUnauthorized)
		})

		t.Run("The bearer scheme is case-insensitive", func(t *testing.T) {
			f := newFixture(t)
			resp := f.send(t, http.MethodGet, "/api/stats", "bearer "+testToken, "", "")
			if resp.StatusCode != http.StatusOK {
				t.Errorf("status = %d, want 200", resp.StatusCode)
			}
		})

		t.Run("Unknown API paths are not revealed without a token", func(t *testing.T) {
			f := newFixture(t)
			assertProblem(t, f.get(t, "/api/does-not-exist", ""), http.StatusUnauthorized)
		})
	})

	t.Run("The health check is public", func(t *testing.T) {
		t.Run("Health check without token", func(t *testing.T) {
			f := newFixture(t)
			resp := f.get(t, "/healthz", "")
			if resp.StatusCode != http.StatusOK {
				t.Fatalf("status = %d, want 200", resp.StatusCode)
			}
			health := decode[httpapi.Health](t, resp)
			if health.Status != httpapi.Ok || health.Version != "test" {
				t.Errorf("health = %+v, want status ok and version test", health)
			}
		})

		t.Run("Health check with the database down", func(t *testing.T) {
			f := newFixture(t)
			if err := f.store.Close(); err != nil {
				t.Fatalf("Close: %v", err)
			}
			assertProblem(t, f.get(t, "/healthz", ""), http.StatusServiceUnavailable)
		})
	})

	t.Run("Errors are problem documents", func(t *testing.T) {
		t.Run("A generic error uses about:blank", func(t *testing.T) {
			f := newFixture(t)
			problem := assertProblem(t, f.get(t, "/api/items", ""), http.StatusUnauthorized)
			if problem.Type != "about:blank" {
				t.Errorf("type = %q, want about:blank", problem.Type)
			}
		})

		// "A business error uses its catalogue type": TestNotImplementedOperation
		// (notimplemented_internal_test.go), since markdown-export implemented the last operation.
	})

	// "Declared but not implemented routes answer 501": every operation of the contract is
	// implemented since markdown-export (E4-10), so "Declared route not implemented yet" runs on
	// an operation stubbed by the test, in TestNotImplementedOperation; "Every declared operation
	// answers 501 until implemented": TestEveryOperationAnswers501.

	t.Run("Unknown routes answer 404", func(t *testing.T) {
		t.Run("Unknown path outside the API", func(t *testing.T) {
			f := newFixture(t)
			assertProblem(t, f.get(t, "/nope", ""), http.StatusNotFound)
		})

		t.Run("Unknown path under the API with a valid token", func(t *testing.T) {
			f := newFixture(t)
			assertProblem(t, f.get(t, "/api/does-not-exist", testToken), http.StatusNotFound)
		})

		t.Run("Wrong method on a declared path", func(t *testing.T) {
			f := newFixture(t)
			assertProblem(t, f.do(t, http.MethodPut, "/api/items", testToken, "", ""), http.StatusNotFound)
		})
	})

	t.Run("Requests that break the contract answer 400", func(t *testing.T) {
		t.Run("Query parameter of the wrong type", func(t *testing.T) {
			f := newFixture(t)
			problem := assertProblem(t, f.get(t, "/api/items?limit=abc", testToken), http.StatusBadRequest)
			if problem.Type != "about:blank" {
				t.Errorf("type = %q, want about:blank", problem.Type)
			}
		})

		t.Run("Malformed JSON body", func(t *testing.T) {
			f := newFixture(t)
			resp := f.do(t, http.MethodPost, "/api/items", testToken, "application/json", "{not json")
			problem := assertProblem(t, resp, http.StatusBadRequest)
			if problem.Type != "about:blank" {
				t.Errorf("type = %q, want about:blank", problem.Type)
			}
		})

		t.Run("Undeclared member in the body of an implemented operation", func(t *testing.T) {
			f := newFixture(t)
			resp := f.do(t, http.MethodPost, "/api/items", testToken, "application/json", `{"url": "https://example.com/a", "unknown": 1}`)
			problem := assertProblem(t, resp, http.StatusBadRequest)
			if problem.Type != "about:blank" {
				t.Errorf("type = %q, want about:blank", problem.Type)
			}
		})

		// Delta openspec/changes/fix-strict-body-member-names/specs/api-conventions/spec.md.
		t.Run("Member name in another case", func(t *testing.T) {
			f := newFixture(t)
			cuisine := f.categoryID(t, "Cuisine")
			f.refused(t, func() *http.Response { return f.patchCategory(t, testToken, cuisine, `{"NAME": "Photo"}`) }, http.StatusBadRequest, blankType)
		})

		t.Run("Member given twice", func(t *testing.T) {
			f := newFixture(t)
			cuisine := f.categoryID(t, "Cuisine")
			f.refused(t, func() *http.Response {
				return f.patchCategory(t, testToken, cuisine, `{"name": null, "name": "Photo"}`)
			}, http.StatusBadRequest, blankType)
		})
	})

	// Delta openspec/changes/capture-image/specs/api-conventions/spec.md.
	t.Run("Every response forbids content sniffing", func(t *testing.T) {
		t.Run("Every response carries nosniff", func(t *testing.T) {
			f := newFixture(t)
			contentType, image := multipartBody(t, imagePart(imagetest.PNG(8, 8)))
			for name, resp := range map[string]*http.Response{
				"GET /healthz":            f.get(t, "/healthz", ""),
				"API route without token": f.get(t, "/api/items", ""),
				"unknown route":           f.get(t, "/nope", ""),
				"link capture":            f.capture(t, testToken, `{"url": "https://example.com/a"}`),
				"image capture":           f.do(t, http.MethodPost, "/api/items", testToken, contentType, string(image)),
				"refused capture":         f.capture(t, testToken, `{}`),
			} {
				if got := resp.Header.Get("X-Content-Type-Options"); got != "nosniff" {
					t.Errorf("%s (status %d): X-Content-Type-Options = %q, want nosniff", name, resp.StatusCode, got)
				}
			}
		})
	})

	t.Run("JSON bodies are bounded", func(t *testing.T) {
		t.Run("Oversized JSON body", func(t *testing.T) {
			f := newFixture(t)
			body := `{"url": "https://example.com/a", "user_note": "` + strings.Repeat("a", 2<<20) + `"}`
			resp := f.do(t, http.MethodPost, "/api/items", testToken, "application/json", body)
			problem := assertProblem(t, resp, http.StatusRequestEntityTooLarge)
			if problem.Type != "about:blank" {
				t.Errorf("type = %q, want about:blank", problem.Type)
			}
			if got := f.itemCount(t, f.userID); got != 0 {
				t.Errorf("items = %d, want 0", got)
			}
		})

		// Same rule on another operation with a strict body: every JSON body is strict since
		// manage-types-and-tags, so the bound is met before the strict decoding, and the 413 of
		// the generated decoder (RequestErrorHandlerFunc) is no longer reached by a JSON test.
		t.Run("oversized JSON body of another operation", func(t *testing.T) {
			f := newFixture(t)
			body := `{"name": "` + strings.Repeat("a", 2<<20) + `"}`
			resp := f.do(t, http.MethodPatch, "/api/tags/1", testToken, "application/json", body)
			problem := assertProblem(t, resp, http.StatusRequestEntityTooLarge)
			if problem.Type != "about:blank" {
				t.Errorf("type = %q, want about:blank", problem.Type)
			}
		})

		// The generated decoder of a JSON-only operation reads the body as JSON whatever its
		// Content-Type: the bound does not depend on the header either.
		t.Run("oversized body without the JSON content type", func(t *testing.T) {
			f := newFixture(t)
			for _, path := range []string{"/api/tags/1", "/api/items/01JB8Z6Q4M1X2Y3Z4A5B6C7D8E"} {
				for _, contentType := range []string{"", "text/plain"} {
					body := `{"name": "` + strings.Repeat("a", 2<<20) + `"}`
					resp := f.do(t, http.MethodPatch, path, testToken, contentType, body)
					if problem := assertProblem(t, resp, http.StatusRequestEntityTooLarge); problem.Type != "about:blank" {
						t.Errorf("%s with %q: type = %q, want about:blank", path, contentType, problem.Type)
					}
				}
			}
		})
	})
}

func TestRequestLogs(t *testing.T) {
	t.Parallel()
	t.Run("never logs the token nor the requested path", func(t *testing.T) {
		f := newFixture(t)
		f.get(t, "/api/items/private-note-title", testToken)
		f.get(t, "/api/items?q=secret", "wrong-token-0123456789abcdef0123")
		f.get(t, "/nope", "")
		f.get(t, "/healthz", "")
		logs := f.logs.String()
		for _, leak := range []string{testToken, "wrong-token", "secret", "private-note-title", "nope"} {
			if strings.Contains(logs, leak) {
				t.Errorf("logs contain %q:\n%s", leak, logs)
			}
		}
		for _, want := range []string{`"status":401`, `"route":"-"`, `"route":"GET /healthz"`, `"route":"GET /api/items/{item_id}"`, `"route":"/"`} {
			if !strings.Contains(logs, want) {
				t.Errorf("logs do not contain %s:\n%s", want, logs)
			}
		}
	})

	// "logs a not implemented route below the error level": TestNotImplementedOperation.
}

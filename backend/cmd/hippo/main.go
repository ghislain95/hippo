// Command hippo is the Hippo backend: HTTP API, SQLite storage, the extraction of captured
// items, the nightly analysis pass and the reading of the watch sources (ADR-0003).
//
// Usage:
//
//	hippo               start the server (configuration from environment variables)
//	hippo healthcheck   probe the local /healthz, for the Docker healthcheck
//	hippo backup        make one backup of the database and the images in BACKUP_DIR, in the
//	                    running container (docker compose exec hippo /hippo backup)
//	hippo extract-page  read one page from stdin, or one PDF from descriptor 3, as the child of
//	                    the extraction (internal use)
//	hippo copy-image    copy the image of descriptor 3 to descriptor 4, as the child of the
//	                    analysis or of the extraction, for a cover (internal use)
//	hippo copy-sound    copy the sound of the video of descriptor 3 to descriptor 4, as the child
//	                    of the analysis (internal use)
//	hippo grab-frames   take the frames of the video of descriptor 3 to descriptor 4, and their
//	                    sheets to descriptor 5, as the child of the analysis (internal use)
package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"runtime/debug"
	"syscall"
	"time"
	_ "time/tzdata" // the Paris zone of RG-04 without a time zone database in the image

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/anthropic"
	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/analysis/mistral"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/assetfs"
	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/backup"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/classification"
	"github.com/ghislain95/hippo/backend/internal/config"
	"github.com/ghislain95/hippo/backend/internal/editing"
	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/export"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/httpapi"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/library"
	"github.com/ghislain95/hippo/backend/internal/news"
	"github.com/ghislain95/hippo/backend/internal/newswriting"
	"github.com/ghislain95/hippo/backend/internal/review"
	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/soundcopy"
	"github.com/ghislain95/hippo/backend/internal/stats"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// version is set at build time (-ldflags "-X main.version=<git revision>").
var version = "dev"

const (
	databaseFile    = "hippo.db"
	assetsDirectory = "assets" // image files, under DATA_DIR (ADR-0004, ADR-0019)
	tempDirectory   = "tmp"    // PDFs being downloaded, without name, under DATA_DIR (E2-08)
	shutdownTimeout = 10 * time.Second
)

func main() {
	// The child that reads one page for the extraction, bounded in memory and in time: it loads
	// no configuration, opens no database and logs nothing (internal/extraction, RunChild).
	if len(os.Args) > 1 && os.Args[1] == extraction.ChildCommand {
		os.Exit(extraction.RunChild(os.Stdin, os.Stdout))
	}
	// The child that copies one image, for the analysis or for a cover, under the same rules
	// (internal/imagecopy, RunChild).
	if len(os.Args) > 1 && os.Args[1] == imagecopy.ChildCommand {
		os.Exit(imagecopy.RunChild(os.Stdin, os.Stdout))
	}
	// The child that copies the sound of one reel out of its video, under the same rules
	// (internal/soundcopy, RunChild).
	if len(os.Args) > 1 && os.Args[1] == soundcopy.ChildCommand {
		os.Exit(soundcopy.RunChild(os.Stdin, os.Stdout))
	}
	// The child that takes the frames of one reel out of its video, under the same rules
	// (internal/framegrab, RunChild).
	if len(os.Args) > 1 && os.Args[1] == framegrab.ChildCommand {
		os.Exit(framegrab.RunChild(os.Stdin, os.Stdout))
	}
	// `hippo backup` runs beside the service and a batch's child in the container's memory: a
	// soft limit on its Go heap (nightly-backup design D13).
	if len(os.Args) > 1 && os.Args[1] == backupCommandName {
		debug.SetMemoryLimit(backupMemoryLimit)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	// After the first signal, restore the default handling: a second Ctrl-C during the drain
	// stops the process at once.
	go func() {
		<-ctx.Done()
		stop()
	}()
	err := run(ctx, os.Args[1:], os.Getenv, os.Stdout)
	stop()
	if err != nil {
		fmt.Fprintln(os.Stderr, "hippo:", err)
		os.Exit(1)
	}
}

// run runs the command args, the service without any.
func run(ctx context.Context, args []string, getenv func(string) string, stdout io.Writer) error {
	return runWith(ctx, args, getenv, stdout, startNews)
}

// runWith is run, the reading of the watch sources started by starter: a test turns it on without
// reaching their sites.
func runWith(ctx context.Context, args []string, getenv func(string) string, stdout io.Writer, starter newsStarter) error {
	if len(args) > 0 {
		switch args[0] {
		case "healthcheck":
			return healthcheck(ctx, getenv)
		case backupCommandName:
			return backupCommand(ctx, getenv, stdout, backupLockWait)
		}
		return fmt.Errorf("unknown command %q (want no argument, healthcheck or backup)", args[0])
	}

	cfg, err := config.Load(getenv)
	if err != nil {
		return err
	}
	logger := slog.New(slog.NewJSONHandler(stdout, &slog.HandlerOptions{Level: cfg.LogLevel}))

	// The dates of a duplicate's note are in Paris time (RG-04), and so is the schedule of the
	// nightly pass (RG-30): no start without the zone.
	paris, err := capture.LoadParis()
	if err != nil {
		return err
	}

	// The fixed part of the prompt and the classify_item tool are embedded, as the prompts of the
	// comparison of two fiches and of the web search, and those of what a capture note asks: an unreadable copy
	// is a broken build, which must not start.
	analysisPrompt, err := prompt.Load()
	if err != nil {
		return err
	}
	relatedPrompt, err := prompt.LoadRelated()
	if err != nil {
		return err
	}
	webPrompt, err := prompt.LoadWeb()
	if err != nil {
		return err
	}
	askedPrompt, err := prompt.LoadAsked()
	if err != nil {
		return err
	}
	comparePrompt, err := prompt.LoadCompare()
	if err != nil {
		return err
	}
	analyzer, err := newAnalyzer(cfg.AnthropicAPIKey, logger)
	if err != nil {
		return err
	}
	transcriber, err := newTranscriber(cfg.MistralAPIKey, logger)
	if err != nil {
		return err
	}

	if err := os.MkdirAll(cfg.DataDir, 0o750); err != nil {
		return fmt.Errorf("create data directory: %w", err)
	}
	// A missing or unwritable backup folder stops the start-up, before the database is opened,
	// rather than leaving the service without backups (nightly-backup design D15).
	if err := backup.CheckDir(cfg.BackupDir); err != nil {
		return err
	}
	st, err := store.Open(ctx, filepath.Join(cfg.DataDir, databaseFile))
	if err != nil {
		return err
	}
	defer func() {
		if err := st.Close(); err != nil {
			logger.Error("close database", slog.String("error", err.Error()))
		}
	}()
	if filled := st.CategoryKeysFilled(); filled > 0 {
		logger.Info("category names normalised", slog.Int("count", filled))
	}
	// After the migrations, before the server listens (edit-and-delete design D8).
	purgeTombstones(ctx, st, time.Now(), logger)
	purgeNewsArticles(ctx, st, time.Now(), logger)
	purgeNewsEditions(ctx, st, time.Now(), logger)
	purgeFollows(ctx, st, time.Now(), logger)

	assets, err := openAssets(filepath.Join(cfg.DataDir, assetsDirectory), logger)
	if err != nil {
		return err
	}
	defer func() {
		if err := assets.Close(); err != nil {
			logger.Error("close assets directory", slog.String("error", err.Error()))
		}
	}()
	// After the purge, which may drop the asset rows of old tombstones, and before the server
	// accepts captures (design D9).
	removeOrphanImages(ctx, st, assets, logger)

	// Closed after the worker has stopped: the deferred functions run in reverse order.
	tmp, err := openTempDir(filepath.Join(cfg.DataDir, tempDirectory), logger)
	if err != nil {
		return err
	}
	defer func() {
		if err := tmp.Close(); err != nil {
			logger.Error("close temporary directory", slog.String("error", err.Error()))
		}
	}()

	tokenHash := auth.HashToken(cfg.APIToken)
	userID, err := st.EnsureSingleUser(ctx, tokenHash)
	if err != nil {
		return err
	}

	// The extraction runs in the background, one item at a time; it never reaches a local or
	// private address (RG-27). The deferred functions run in reverse order: Run has returned,
	// so nothing writes any more, before the store is closed.
	// Each page or PDF is read by a child process of this binary (`hippo extract-page`), so that
	// a page whose tree is too heavy, or a hostile PDF, kills the child, not the service.
	executable, err := os.Executable()
	if err != nil {
		return fmt.Errorf("locate the binary for the child processes: %w", err)
	}
	// The children that hold the memory of a photo, or of the pictures of a reel, run one at a time, for
	// the extraction as for the analysis (turn.go).
	large := newLargeChildren(assets, analyzer, transcriber, executable, tmp)
	worker := extraction.NewWorker(extraction.Options{
		Store:         st,
		Policy:        extraction.PublicAddress,
		Logger:        logger,
		Version:       version,
		ReaderCommand: []string{executable, extraction.ChildCommand},
		TempDir:       tmp,
		Covers:        large.covers,
	})
	// The worker has its own context: a server that fails without any signal (port taken) stops
	// it too, instead of waiting for a signal that never comes.
	workerCtx, cancelWorker := context.WithCancel(ctx)
	workerDone := make(chan struct{})
	go func() {
		defer close(workerDone)
		worker.Run(workerCtx)
	}()
	defer func() {
		cancelWorker()
		<-workerDone
	}()
	worker.Wake() // the items left queued at the last stop
	stopCovers := startCovers(ctx, paris, schedule.SystemClock{}, logger, worker.CatchUp)
	defer stopCovers()

	// The nightly pass, and the reconciliation of the batches a stop left pending. Stopped
	// before the store, the images and the temporary files are closed (deferred functions run
	// in reverse order); each image is copied by a child of this binary (`hippo copy-image`).
	pass, stopAnalysis, err := startAnalysis(ctx, analysisOptions{
		Store:     st,
		Analyzer:  analyzer,
		Reels:     large.reels,
		Model:     cfg.AnalysisModel,
		Prompt:    analysisPrompt,
		Related:   relatedPrompt,
		Web:       webPrompt,
		Asked:     askedPrompt,
		Compare:   comparePrompt,
		BudgetUSD: cfg.MonthlyBudgetUSD,
		Prices:    analysis.Prices(cfg.Prices),
		Schedule:  cfg.BatchSchedule,
		Location:  paris,
		Assets:    assets,
		Temp:      tmp,
		Copier:    large.images,
		Clock:     schedule.SystemClock{},
		Logger:    logger,
	})
	if err != nil {
		return err
	}
	defer stopAnalysis()

	// The nightly backup reads the database through its own read-only connection and the
	// images through its own root: it is stopped before they are closed all the same.
	stopBackup := startBackup(ctx, nightlyBackupOptions(cfg, st, paris, schedule.SystemClock{}, logger))
	defer stopBackup()

	// The reading of the watch sources, and the morning edition made from them in the same loop,
	// off unless NEWS_ENABLED is true: no test nor `make dev` reaches their sites (news-collect
	// design D11). The AI that tells the edition is the client of the analysis, under the same
	// budget and without its lock (news-writing design D2). Like the extraction, it never reaches a
	// local or private address (RG-27), and it is stopped before the store is closed.
	catalogue := news.DefaultCatalogue()
	if cfg.NewsEnabled {
		stopNews, err := starter(ctx, newsOptions{
			Store:     st,
			Catalogue: catalogue.Feeds(),
			Feeds:     extraction.FeedReaderOptions{Policy: extraction.PublicAddress, Version: version},
			Sites: extraction.SiteReaderOptions{
				Policy: extraction.PublicAddress, Version: version, ReaderCommand: []string{executable, extraction.ChildCommand},
			},
			Analyzer:  analyzer,
			Invented:  factcheck.Invented,
			BudgetUSD: cfg.MonthlyBudgetUSD,
			Location:  paris,
			Clock:     schedule.SystemClock{},
			Logger:    logger,
		})
		if err != nil {
			return err
		}
		defer stopNews()
	}

	finder := extraction.NewFeedFinder(extraction.FeedFinderOptions{Policy: extraction.PublicAddress, Version: version})
	server := newServer(cfg.HTTPAddr, httpapi.NewServer(httpapi.Options{
		Store:   st,
		Auth:    auth.NewSingleUser(userID, tokenHash),
		Capture: capture.NewService(st, worker, paris, logger),
		Assets:  st,
		Items:   editing.NewService(st, paris, logger),
		Library: library.NewService(st, time.Now),
		Reviews: review.NewService(st),
		// With the watch on or off: what it made stays readable (news-today design D3).
		Editions: edition.NewReader(st, time.Now, paris),
		// The topics and the sources are chosen with the watch on or off. An address the user gives
		// is asked under the policy of the extraction (RG-27, news-sources design D7).
		Watch: news.NewChoices(news.ChoicesOptions{
			Store: st, Catalogue: catalogue, CapUSD: newswriting.CapUSD, Location: paris, Now: time.Now, Logger: logger,
			Finder: finder,
		}),
		Shopping:   st,
		Follows:    st,
		Categories: classification.NewService(st, logger),
		// The statistics compare the month's spend to the very budget of the analysis guards.
		Stats: stats.NewService(st, stats.Config{Now: time.Now, Location: paris, BudgetUSD: cfg.MonthlyBudgetUSD}),
		// The swipe setting of « À lire », straight from the store: no rule beyond its defaults
		// (reading-gestures design D2).
		ItemGestures: st,
		// The archive is named after the Paris date and reads the image files through the
		// assets directory's os.Root; its deadlines are httpapi's defaults (markdown-export D9, D12).
		Export: export.NewService(st, assets, export.Config{
			Now: time.Now, Location: paris, PageSize: export.DefaultPageSize, Logger: logger,
		}),
		Analyses:   pass,
		AssetFiles: assets,
		Logger:     logger,
		Version:    version,
	}), pass.Abort, finder.Abort)
	return serve(ctx, server, logger)
}

// newServer returns the HTTP server of handler on addr, with its timeouts. When its shutdown
// starts, each of aborts is called: an immediate analysis or the search of a feed in flight ends at
// once, nothing written, and the shutdown waits for no answer from outside (analyze-and-retry design
// D9, news-sources design D7).
func newServer(addr string, handler http.Handler, aborts ...func()) *http.Server {
	server := &http.Server{
		Addr:              addr,
		Handler:           handler,
		ReadHeaderTimeout: 10 * time.Second,
		// Image uploads and downloads, and an immediate analysis, get 5 minutes, set per request
		// by httpapi; the export, as long as bytes flow, up to 2 hours.
		ReadTimeout:  60 * time.Second,
		WriteTimeout: 60 * time.Second,
		IdleTimeout:  120 * time.Second,
	}
	for _, abort := range aborts {
		server.RegisterOnShutdown(abort)
	}
	return server
}

// newAnalyzer returns the client of the AI service, or nil without an API key: the pass then
// sends nothing (RG-81, design.md D3). The returned interface is nil itself, never a nil
// client.
func newAnalyzer(apiKey string, logger *slog.Logger) (analysis.Analyzer, error) {
	if apiKey == "" {
		logger.Warn("no ANTHROPIC_API_KEY: the nightly analysis sends nothing")
		return nil, nil
	}
	client, err := anthropic.New(apiKey)
	if err != nil {
		return nil, fmt.Errorf("create the AI service client: %w", err)
	}
	return client, nil
}

// newTranscriber returns the client of the service that writes down the voice of reels, or nil
// without a key: no reel is then listened to (RG-106). The returned interface is nil itself, never a
// nil client.
func newTranscriber(apiKey string, logger *slog.Logger) (analysis.Transcriber, error) {
	if apiKey == "" {
		logger.Info("no MISTRAL_API_KEY: the voice of reels is not listened to")
		return nil, nil
	}
	client, err := mistral.New(apiKey)
	if err != nil {
		return nil, fmt.Errorf("create the transcription client: %w", err)
	}
	return client, nil
}

// reelConfig is what the analysis needs to listen to the reels and read their screen, nil without
// the AI service: then nothing is asked of Instagram (RG-106, RG-107). Their videos and covers come
// under the address policy of the extraction (RG-27); the sound, the frames and the cover are taken
// by children of this binary (`hippo copy-sound`, `hippo grab-frames`, `hippo copy-image`), the two that
// hold pictures in turn. Without a transcriber, the voice is not listened to and the screen is still read.
func reelConfig(analyzer analysis.Analyzer, transcriber analysis.Transcriber, executable string, tmp *extraction.TempDir, turn heavyTurn) *analysis.ReelConfig {
	if analyzer == nil {
		return nil
	}
	reels := &analysis.ReelConfig{
		Reels: extraction.NewReelReader(extraction.ReelReaderOptions{
			Policy: extraction.PublicAddress, Version: version, ReaderCommand: []string{executable, extraction.ChildCommand}, TempDir: tmp,
		}),
		Frames: turn.grabber(framegrab.NewGrabber([]string{executable, framegrab.ChildCommand}, tmp, framegrab.DefaultLimits())),
		Covers: turn.copier(imagecopy.NewCopier([]string{executable, imagecopy.ChildCommand}, imagecopy.DefaultLimits())),
	}
	if transcriber != nil {
		reels.Voice = &analysis.VoiceConfig{
			Transcriber: transcriber,
			Sounds:      soundcopy.NewCopier([]string{executable, soundcopy.ChildCommand}, tmp, soundcopy.DefaultLimits()),
		}
	}
	return reels
}

// openAssets creates the assets directory if needed, removes the temporary files an
// interrupted upload left, and fails at once when the service cannot write there.
func openAssets(path string, logger *slog.Logger) (*assetfs.Dir, error) {
	assets, err := assetfs.Open(path)
	if err != nil {
		return nil, err
	}
	removed, err := assets.RemoveTemps()
	if err == nil {
		err = assets.CheckWritable()
	}
	if err != nil {
		return nil, errors.Join(err, assets.Close())
	}
	if removed > 0 {
		logger.Info("removed leftover temporary uploads", slog.Int("count", removed))
	}
	return assets, nil
}

// openTempDir creates the temporary directory of the PDFs if needed, removes the files a crash
// left in it, and fails at once when the service cannot write there.
func openTempDir(path string, logger *slog.Logger) (*extraction.TempDir, error) {
	tmp, removed, err := extraction.OpenTempDir(path)
	if err != nil {
		return nil, err
	}
	if removed > 0 {
		logger.Info("removed leftover temporary files", slog.Int("count", removed))
	}
	return tmp, nil
}

// serve runs the server until ctx is cancelled (SIGINT, SIGTERM), then drains it.
func serve(ctx context.Context, server *http.Server, logger *slog.Logger) error {
	listener, err := (&net.ListenConfig{}).Listen(ctx, "tcp", server.Addr)
	if err != nil {
		return fmt.Errorf("listen on %s: %w", server.Addr, err)
	}
	logger.Info("hippo started", slog.String("addr", listener.Addr().String()), slog.String("version", version))

	errs := make(chan error, 1)
	go func() { errs <- server.Serve(listener) }()

	select {
	case err := <-errs:
		return fmt.Errorf("serve: %w", err)
	case <-ctx.Done():
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
	defer cancel()
	if err := server.Shutdown(shutdownCtx); err != nil {
		return fmt.Errorf("shutdown: %w", err)
	}
	if err := <-errs; !errors.Is(err, http.ErrServerClosed) {
		return fmt.Errorf("serve: %w", err)
	}
	logger.Info("hippo stopped")
	return nil
}

// healthcheck calls the local /healthz and fails unless it answers 200. The distroless image has
// no curl: the Docker healthcheck runs `hippo healthcheck`.
func healthcheck(ctx context.Context, getenv func(string) string) error {
	addr := getenv("HTTP_ADDR")
	if addr == "" {
		addr = ":8080"
	}
	_, port, err := net.SplitHostPort(addr)
	if err != nil {
		return fmt.Errorf("HTTP_ADDR %q: %w", addr, err)
	}
	ctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://"+net.JoinHostPort("127.0.0.1", port)+"/healthz", nil)
	if err != nil {
		return fmt.Errorf("healthcheck: %w", err)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return fmt.Errorf("healthcheck: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("healthcheck: status %d", resp.StatusCode)
	}
	return nil
}

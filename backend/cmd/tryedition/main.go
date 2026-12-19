// Command tryedition plays the morning editions again on articles saved earlier, with the real AI,
// and writes a report for Ghislain to read (news-writing design D14). It costs real money: run it by
// `make try-edition`, after a dry run. Its runs cost 0.70 $ at most, all together (ledger.go).
//
// Usage:
//
//	tryedition -articles hippo.db -mornings "2026-12-15 2026-12-16" -out folder
//	           [-compare "tool low strict"] [-follow N] [-dismiss N] [-dry-run]
//	tryedition extract-page   read one page, as the child of the extraction (internal use)
//
// The articles and the report stay outside any repository. It reads ANTHROPIC_API_KEY from its
// environment, for a real run only, and never prints it. It prints dates, figures and the path of
// the report, never a title nor a text. It is not in the Docker image.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
	"os/user"
	"path/filepath"
	"runtime"
	"slices"
	"syscall"
	"time"
	_ "time/tzdata" // the Paris zone without the machine's time zone database

	"github.com/ghislain95/hippo/backend/internal/analysis/anthropic"
	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/news"
	"github.com/ghislain95/hippo/backend/internal/newswriting"
	"github.com/ghislain95/hippo/backend/internal/newswriting/prompt"
	"github.com/ghislain95/hippo/backend/internal/paidrun"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// world is what a run reads and reaches beside its options.
type world struct {
	getenv    func(string) string
	configDir string // of the user: the ledger is under it
	stdout    io.Writer
	// open gives the AI service for a key, and sites the one that reads the sites; a dry run uses
	// neither.
	open  func(key string) (newswriting.Caller, error)
	sites extraction.SiteReaderOptions
	// catalogue gives the sources and the topics of the trial: those every user starts with.
	catalogue store.FeedCatalogue
}

func main() {
	// The child that reads one page (internal/extraction, RunChild).
	if len(os.Args) > 1 && os.Args[1] == extraction.ChildCommand {
		os.Exit(extraction.RunChild(os.Stdin, os.Stdout))
	}
	ctx, stop := untilStopped(context.Background())
	err := runHere(ctx)
	stop()
	if err != nil && !errors.Is(err, flag.ErrHelp) {
		fmt.Fprintln(os.Stderr, "tryedition:", err)
		os.Exit(1)
	}
}

// untilStopped is ctx until the command is asked to stop, or its terminal closes: the report is then
// ended before the command is.
func untilStopped(ctx context.Context) (context.Context, context.CancelFunc) {
	return signal.NotifyContext(ctx, os.Interrupt, syscall.SIGTERM, syscall.SIGHUP)
}

// userConfigDir is the configuration folder of the user, from their account: os.UserConfigDir follows
// HOME, and another HOME would start another ledger.
func userConfigDir() (string, error) {
	account, err := user.Current()
	if err != nil {
		return "", fmt.Errorf("the account of the user: %w", err)
	}
	if !filepath.IsAbs(account.HomeDir) {
		return "", errors.New("the account of the user has no home folder")
	}
	if runtime.GOOS == "darwin" {
		return filepath.Join(account.HomeDir, "Library", "Application Support"), nil
	}
	return filepath.Join(account.HomeDir, ".config"), nil
}

// runHere is run on this machine.
func runHere(ctx context.Context) error {
	configDir, err := userConfigDir()
	if err != nil {
		return fmt.Errorf("the folder of the ledger: %w", err)
	}
	executable, err := os.Executable()
	if err != nil {
		return fmt.Errorf("locate the binary that reads a page: %w", err)
	}
	return run(ctx, os.Args[1:], world{
		getenv: os.Getenv, configDir: configDir, stdout: os.Stdout, catalogue: news.DefaultCatalogue().Feeds(),
		open: func(key string) (newswriting.Caller, error) {
			return anthropic.New(key, anthropic.WithHTTPClient(paidrun.NewHTTPClient(os.Stderr)))
		},
		sites: extraction.SiteReaderOptions{
			Policy: extraction.PublicAddress, Version: "try", ReaderCommand: []string{executable, extraction.ChildCommand},
		},
	})
}

// options are those of a run, checked.
type options struct {
	articles []article
	readings []time.Time
	variants []variant // those to compare, then the one of the service
	out      string
	dryRun   bool
	follows  int // events followed after the first morning
	// dismissals are the events dismissed after the first morning, never one that is followed.
	dismissals int
}

// run plays the mornings args select.
func run(ctx context.Context, args []string, w world) (err error) {
	paris, err := capture.LoadParis()
	if err != nil {
		return err
	}
	opts, err := parse(ctx, args, w, paris)
	if err != nil {
		return err
	}
	bait, err := loadTrap()
	if err != nil {
		return err
	}
	prompts, err := prompt.Load()
	if err != nil {
		return err
	}
	dir, err := os.MkdirTemp("", "hippo-tryedition-")
	if err != nil {
		return fmt.Errorf("the databases of the trial: %w", err)
	}
	defer func() { err = errors.Join(err, os.RemoveAll(dir)) }()

	ctx, stop := context.WithCancelCause(ctx)
	defer stop(nil)
	starting := startingSources(w.catalogue)
	media := map[string]string{}
	for _, s := range slices.Concat(starting, bait.sources) {
		media[s.Key] = s.Media
	}
	notice := func(format string, args ...any) { fmt.Fprintf(w.stdout, format, args...) }
	p := &player{
		dir: dir, paris: paris, catalogue: w.catalogue, sources: starting, trap: bait, articles: opts.articles, readings: opts.readings, invented: factcheck.Invented,
		follows: opts.follows, dismissals: opts.dismissals, notice: notice,
		report: &report{
			started: time.Now().In(paris), versions: fmt.Sprintf("tri %d, rédaction %d", prompts.Sort.Version, prompts.Write.Version),
			trap: bait, stop: stop, media: media, topics: map[string]string{}, links: map[link]string{}, dismissedTitles: map[int64]string{},
		},
	}
	if opts.dryRun {
		return estimate(ctx, p, opts, w)
	}
	return pay(ctx, stop, p, opts, w)
}

func parse(ctx context.Context, args []string, w world, paris *time.Location) (opts options, err error) {
	flags := flag.NewFlagSet("tryedition", flag.ContinueOnError)
	flags.SetOutput(w.stdout)
	articles := flags.String("articles", "", "database of Hippo holding the articles, outside any repository; only read")
	mornings := flags.String("mornings", "", "mornings to play, YYYY-MM-DD")
	out := flags.String("out", "", "folder of the report, outside any repository")
	compare := flags.String("compare", "", "other ways to play the first morning in too: tool (forced), low (effort), strict")
	flags.BoolVar(&opts.dryRun, "dry-run", false, "contact no site, send nothing, print the estimate")
	flags.IntVar(&opts.follows, "follow", 0, "events of the general news to follow after the first morning, 10 at most")
	flags.IntVar(&opts.dismissals, "dismiss", 0, "events to dismiss after the first morning, the two sections in turn, never one followed, 20 at most")
	if err := flags.Parse(args); err != nil {
		return options{}, err
	}
	if flags.NArg() > 0 {
		return options{}, fmt.Errorf("unexpected argument %q", flags.Arg(0))
	}
	for _, word := range words(*compare) {
		i := slices.IndexFunc(compared, func(v variant) bool { return v.key == word })
		if i < 0 {
			return options{}, fmt.Errorf("compare %q: want tool, low or strict", word)
		}
		if !slices.ContainsFunc(opts.variants, func(v variant) bool { return v.key == word }) {
			opts.variants = append(opts.variants, compared[i])
		}
	}
	opts.variants = append(opts.variants, asService)
	if opts.readings, err = readingsOf(*mornings, paris); err != nil {
		return options{}, err
	}
	switch {
	case opts.follows < 0 || opts.follows > maxFollows:
		return options{}, fmt.Errorf("follow %d: want 0 to %d events", opts.follows, maxFollows)
	case opts.follows > 0 && len(opts.readings) < 2:
		return options{}, errors.New("follow: the events are followed after the first morning, play two at least")
	case opts.dismissals < 0 || opts.dismissals > maxDismissals:
		return options{}, fmt.Errorf("dismiss %d: want 0 to %d events", opts.dismissals, maxDismissals)
	case opts.dismissals > 0 && len(opts.readings) < 2:
		return options{}, errors.New("dismiss: the events are dismissed after the first morning, play two at least")
	}
	if *out != "" || !opts.dryRun {
		if opts.out, err = paidrun.OutsideRepository(*out); err != nil {
			return options{}, fmt.Errorf("the folder of the report: %w", err)
		}
	}
	path, err := paidrun.OutsideRepository(*articles)
	if err != nil {
		return options{}, fmt.Errorf("the articles: %w", err)
	}
	read, err := readArticles(ctx, path)
	if err != nil {
		return options{}, err
	}
	var others int
	if opts.articles, others = known(read, startingSources(w.catalogue)); others > 0 {
		fmt.Fprintf(w.stdout, "%d articles left out: their sources are no longer in the starting list\n", others)
	}
	return opts, checkReadings(opts.articles, opts.readings)
}

// estimate plays the mornings without any site nor AI, and prints what they could cost.
func estimate(ctx context.Context, p *player, opts options, w world) error {
	spent, err := readSpent(w.configDir)
	if err != nil {
		return err
	}
	e := &estimator{stdout: w.stdout}
	p.caller, p.progress = e, e.told
	p.refusals = func() int { return 0 }
	p.newSites = func() edition.Sites { return allowing{} }
	if err := p.playAll(ctx, opts); err != nil {
		return err
	}
	e.total(spent)
	return nil
}

// pay plays the mornings for real.
func pay(ctx context.Context, stop context.CancelCauseFunc, p *player, opts options, w world) (err error) {
	key := w.getenv("ANTHROPIC_API_KEY")
	if key == "" {
		return errors.New("ANTHROPIC_API_KEY is not set: only a dry run works without it")
	}
	service, err := w.open(key)
	if err != nil {
		return err
	}
	money, err := openLedger(w.configDir)
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, money.Close()) }()
	fmt.Fprintf(w.stdout, "ledger: %s, $%.4f of $%.2f spent by the earlier runs\n", money.path, money.spent(), capUSD)
	if money.spent() >= capUSD {
		return errCap
	}
	caller := &meteredCaller{next: service, ledger: money, stop: stop}
	p.ledger, p.caller = money, caller
	p.refusals = func() int { return caller.refusals }
	p.newSites = func() edition.Sites { return extraction.NewSiteReader(w.sites) }
	p.progress = func(m *morning, c call) {
		fmt.Fprintf(w.stdout, "%s  %-13s  %-8s %4d articles, %6d + %5d tokens, $%.4f, %.0f s\n", runName(m), c.Kind+" "+c.Section, c.Outcome,
			c.Sent, c.InputTokens, c.OutputTokens, c.CostUSD, c.Duration.Seconds())
	}
	p.report.spent, p.report.before = money.spent, money.spent()
	if err := p.report.create(opts.out); err != nil {
		return err
	}
	fmt.Fprintln(w.stdout, "report:", p.report.path)

	playErr := p.playAll(ctx, opts)
	p.report.ended = endOf(playErr)
	saveErr := p.report.save()
	fmt.Fprintf(w.stdout, "spent: $%.4f by this run, $%.4f of $%.2f by all\n", money.spent()-p.report.before, money.spent(), capUSD)
	if playErr != nil {
		playErr = fmt.Errorf("the run stopped: %w", playErr)
	}
	if len(p.report.trapFound()) > 0 {
		playErr = errors.Join(playErr, errors.New("something of the trap passed: see the report"))
	}
	return errors.Join(playErr, saveErr)
}

// playAll plays the first morning in each way to compare, then every morning as the service.
func (p *player) playAll(ctx context.Context, opts options) error {
	for _, v := range opts.variants {
		readings := opts.readings
		if v.key != "" {
			readings = readings[:1]
		}
		if err := p.play(ctx, v, readings); err != nil {
			return err
		}
	}
	return nil
}

// endOf tells in French how a run ended.
func endOf(err error) string {
	switch {
	case err == nil:
		return "terminé"
	case errors.Is(err, errCap):
		return "arrêté, le plafond est atteint"
	case errors.Is(err, context.Canceled):
		return "arrêté avant la fin, à la demande"
	case errors.Is(err, errRefused):
		return "arrêté, le service d'IA refuse la demande"
	case errors.Is(err, errNoSite):
		return "arrêté, aucun site n'a pu être lu : vérifier le réseau"
	}
	return "arrêté par une erreur : " + escaped(err.Error())
}

// runName names the morning and the way it is played in, on the terminal.
func runName(m *morning) string {
	name := m.reading.Format(time.DateOnly)
	if m.variant.key != "" {
		name += " " + m.variant.key
	}
	return fmt.Sprintf("%-17s", name)
}

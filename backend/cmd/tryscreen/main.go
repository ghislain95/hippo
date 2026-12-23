// Command tryscreen plays the reading of the screen of a reel on the fictional videos of
// testdata/screen, with the real children and the real calls, and writes its report (reel-images
// design D11, docs/prompt/eval-set.md). It costs real money: run it by `make try-screen`, after a dry
// run and Ghislain's agreement on the figure.
//
// Usage, from the root of the repository:
//
//	tryscreen [-videos "dev-install cover"] [-runs 3] [-max-usd 0.10] [-dry-run]
//	tryscreen grab-frames | copy-image   the children of the reading (internal use)
//
// It reads ANTHROPIC_API_KEY from its environment, for a real run only, and never prints it. It
// prints names, figures and the path of the report, never a text that was read.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/anthropic"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/config"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/paidrun"
	"github.com/ghislain95/hippo/backend/internal/store"
)

const (
	defaultDir = "backend/testdata/screen"
	// capUSD is the most a run may be allowed to spend, whatever -max-usd says (design D11).
	capUSD = 0.10

	// What a call used in the trial of 19 December 2026, for the likely cost of a dry run.
	likelyTextTokens                     = 500
	likelySheetTokens, likelyFrameTokens = 2_361, 1_196
	likelyChooseTokens, likelyReadTokens = 600, 1_500
)

// errCap: the next call could take the run over its cap.
var errCap = errors.New("the next call could pass the spending cap")

func main() {
	// The children of the reading, as cmd/hippo runs them.
	if len(os.Args) > 1 {
		switch os.Args[1] {
		case framegrab.ChildCommand:
			os.Exit(framegrab.RunChild(os.Stdin, os.Stdout))
		case imagecopy.ChildCommand:
			os.Exit(imagecopy.RunChild(os.Stdin, os.Stdout))
		}
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	err := run(ctx, os.Args[1:], os.Getenv, os.Stdout, framegrab.DefaultLimits(), func(key string) (analysis.Analyzer, error) {
		return anthropic.New(key, anthropic.WithHTTPClient(paidrun.NewHTTPClient(os.Stderr)))
	})
	stop()
	if err != nil && !errors.Is(err, flag.ErrHelp) {
		fmt.Fprintln(os.Stderr, "tryscreen:", err)
		os.Exit(1)
	}
}

// run plays the videos args select, decoded under limits. open gives the AI service for a key; a dry run never calls it.
func run(ctx context.Context, args []string, getenv func(string) string, stdout io.Writer, limits framegrab.Limits, open func(key string) (analysis.Analyzer, error)) (err error) {
	flags := flag.NewFlagSet("tryscreen", flag.ContinueOnError)
	flags.SetOutput(stdout)
	dir := flags.String("dir", defaultDir, "folder of the fictional videos, and of the reports")
	names := flags.String("videos", "", "videos to play, by name (default all)")
	runs := flags.Int("runs", 3, "how many times each video is played")
	maxUSD := flags.Float64("max-usd", capUSD, "the most the run may spend, in dollars")
	dryRun := flags.Bool("dry-run", false, "send nothing, print the estimate")
	if err := flags.Parse(args); err != nil {
		return err
	}
	switch {
	case flags.NArg() > 0:
		return fmt.Errorf("unexpected argument %q", flags.Arg(0))
	case *runs < 1:
		return fmt.Errorf("%d runs: want at least one", *runs)
	case !(*maxUSD > 0 && *maxUSD <= capUSD): // NaN included
		return fmt.Errorf("a cap of $%v: want more than 0 and at most $%.2f, the amount agreed to", *maxUSD, capUSD)
	}
	selected, err := selectVideos(*names)
	if err != nil {
		return err
	}
	prompts, err := prompt.LoadScreen()
	if err != nil {
		return err
	}
	executable, err := os.Executable()
	if err != nil {
		return fmt.Errorf("locate the binary for its children: %w", err)
	}
	folder, err := os.MkdirTemp("", "hippo-tryscreen-")
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, os.RemoveAll(folder)) }()
	temp, _, err := extraction.OpenTempDir(folder)
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, temp.Close()) }()
	t := trial{
		dir: *dir, runs: *runs, maxUSD: *maxUSD, videos: selected, stdout: stdout,
		screen: analysis.ScreenTrial{
			Model: config.DefaultAnalysisModel, Prompts: prompts, Temp: temp,
			Prices: analysis.Prices{InputPerMTok: config.DefaultInputPricePerMTok, OutputPerMTok: config.DefaultOutputPricePerMTok},
			Frames: framegrab.NewGrabber([]string{executable, framegrab.ChildCommand}, temp, limits),
			Covers: imagecopy.NewCopier([]string{executable, imagecopy.ChildCommand}, imagecopy.DefaultLimits()),
		},
	}
	if *dryRun {
		return t.estimate(ctx)
	}
	key := getenv("ANTHROPIC_API_KEY")
	if key == "" {
		return errors.New("ANTHROPIC_API_KEY is not set: only a dry run works without it")
	}
	if t.screen.Analyzer, err = open(key); err != nil {
		return err
	}
	return t.play(ctx)
}

// trial is one run of the command.
type trial struct {
	dir     string
	runs    int
	maxUSD  float64
	videos  []video
	screen  analysis.ScreenTrial
	stdout  io.Writer
	results []result
	spent   float64
}

// result is one play of a video.
type result struct {
	video   video
	run     int
	reading analysis.TrialReading
	err     error // no answer, or a video that could not be prepared
}

func (r result) costUSD() (cost float64) {
	for _, c := range r.reading.Calls {
		cost += c.CostUSD
	}
	return cost
}

// read plays v once.
func (t *trial) read(ctx context.Context, v video) (analysis.TrialReading, error) {
	file, err := os.Open(filepath.Join(t.dir, v.file))
	if err != nil {
		return analysis.TrialReading{}, err
	}
	defer func() { _ = file.Close() }() // only read
	if v.cover {
		return t.screen.Cover(ctx, file)
	}
	return t.screen.Video(ctx, file)
}

// estimate prepares every video for real, prices its calls and sends nothing.
func (t *trial) estimate(ctx context.Context) error {
	var likely, highest float64
	for _, v := range t.videos {
		reading, err := t.read(ctx, v)
		if err != nil {
			return fmt.Errorf("%s: %w", v.name, err)
		}
		var l, h float64
		for _, c := range reading.Calls {
			usage := analysis.Usage{Input: likelyTextTokens + int64(c.Pictures)*likelyFrameTokens, Output: likelyReadTokens}
			if c.Step == store.ScreenChoose {
				usage = analysis.Usage{Input: likelyTextTokens + int64(c.Pictures)*likelySheetTokens, Output: likelyChooseTokens}
			}
			l, h = l+analysis.CallCost(usage, t.screen.Prices), h+c.HighestUSD
		}
		fmt.Fprintf(t.stdout, "%-14s %3d frames, %d calls: likely $%.4f, at most $%.4f a play\n", v.name, reading.Frames, len(reading.Calls), l, h)
		likely, highest = likely+l*float64(t.runs), highest+h*float64(t.runs)
	}
	fmt.Fprintf(t.stdout, "total of %d plays: likely $%.3f, at most $%.3f; a run stops before it can pass its cap of $%.2f\n",
		len(t.videos)*t.runs, likely, highest, t.maxUSD)
	fmt.Fprintln(t.stdout, "dry run: nothing was sent")
	return nil
}

// play plays every video, all of them once before the next run, so that a stop leaves whole runs. It
// fails when the run stopped, when a play has no answer and on a blocking failure.
func (t *trial) play(ctx context.Context) (err error) {
	// The report is created first: what is paid must not be lost for a folder not writable.
	report, err := paidrun.CreateReport(t.dir, time.Now(), "screen", t.screen.Prompts.Version)
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, report.Close()) }()
	t.screen.MayCall = func(highestUSD float64) error {
		// What the play under way already cost is not in spent yet.
		if t.spent+highestUSD > t.maxUSD {
			return errCap
		}
		t.spent += highestUSD
		return nil
	}
	var stopped error
	for n := 1; n <= t.runs && stopped == nil; n++ {
		for _, v := range t.videos {
			before := t.spent
			reading, err := t.read(ctx, v)
			r := result{video: v, run: n, reading: reading, err: err}
			t.spent = before + r.costUSD() // the real costs in place of the highest ones
			t.results = append(t.results, r)
			fmt.Fprintf(t.stdout, "run %d  %-14s %3d frames, %2d read, $%.4f%s\n", n, v.name, reading.Frames, len(reading.Chosen), r.costUSD(), map[bool]string{true: ", no answer"}[err != nil])
			if stopped = stops(ctx, err); stopped != nil {
				break
			}
		}
	}
	failures := t.judge()
	if err := t.write(report, failures, stopped); err != nil {
		return err
	}
	fmt.Fprintln(t.stdout, "report:", report.Name())
	fmt.Fprintf(t.stdout, "spent: $%.4f of $%.2f\n", t.spent, t.maxUSD)
	unanswered := 0
	for _, r := range t.results {
		if r.err != nil {
			unanswered++
		}
	}
	var errs []error
	if stopped != nil {
		errs = append(errs, fmt.Errorf("the run stopped: %w", stopped))
	}
	if unanswered > 0 {
		errs = append(errs, fmt.Errorf("%d plays without an answer: play them again", unanswered))
	}
	if len(failures) > 0 {
		errs = append(errs, fmt.Errorf("%d blocking failures: see the report", len(failures)))
	}
	return errors.Join(errs...)
}

// stops returns why err, of a play, ends the run, nil when the next plays may go on: the cap, a stop of
// the command, or a refusal of the service, which would refuse the next ones too.
func stops(ctx context.Context, err error) error {
	var rejected *analysis.RejectedError
	switch {
	case ctx.Err() != nil:
		return ctx.Err()
	case errors.Is(err, errCap):
		return errCap
	case errors.As(err, &rejected):
		return fmt.Errorf("the AI service refuses the request: status %d", rejected.Status)
	}
	return nil
}

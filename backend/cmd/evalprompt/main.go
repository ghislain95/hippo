// Command evalprompt plays the eval set of the analysis prompt on real models and writes its
// report (E3-09, docs/prompt/eval-set.md, internal/promptev). It costs real money: run it by
// `make eval-prompt`, after a dry run and Ghislain's agreement on the figure.
//
// Usage, from the root of the repository:
//
//	evalprompt [-cases "02 11-recipe"] [-models "claude-haiku-4-5 claude-haiku-5-5"]
//	           [-extra-dir folder] [-max-usd 0.50] [-runs 3] [-prices "model=input/output"]
//	           [-thinking=false] [-dry-run]
//	evalprompt copy-image   copy one image, as the child of the analysis (internal use)
//
// It reads ANTHROPIC_API_KEY from its environment, for a real run only, and never prints it. It
// prints names of cases, figures and paths of reports, never a text of a case nor of an answer.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"math"
	"os"
	"os/signal"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/anthropic"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/config"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/promptev"
)

const (
	defaultDir    = "backend/testdata/eval"
	defaultMaxUSD = 0.50
)

// knownModels are the models with their standard prices, in US dollars per million tokens, read
// on 2026-12-15 on https://platform.claude.com/docs/en/about-claude/pricing.
var knownModels = []promptev.Model{
	{Name: "claude-haiku-4-5", Prices: analysis.Prices{InputPerMTok: 1, OutputPerMTok: 5}},
	{
		Name: "claude-haiku-5-5", Prices: analysis.Prices{InputPerMTok: 0.10, OutputPerMTok: 0.50},
		Long: &promptev.LongPrompt{Over: 100_000, Prices: analysis.Prices{InputPerMTok: 0.50, OutputPerMTok: 2.50}},
	},
}

func main() {
	// The child that copies one image for the analysis (internal/imagecopy, RunChild).
	if len(os.Args) > 1 && os.Args[1] == imagecopy.ChildCommand {
		os.Exit(imagecopy.RunChild(os.Stdin, os.Stdout))
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	err := run(ctx, os.Args[1:], os.Getenv, os.Stdout, func(key string) (analysis.Analyzer, error) {
		return anthropic.New(key, anthropic.WithHTTPClient(newHTTPClient(os.Stderr)))
	})
	stop()
	if err != nil && !errors.Is(err, flag.ErrHelp) {
		fmt.Fprintln(os.Stderr, "evalprompt:", err)
		os.Exit(1)
	}
}

// run plays the cases args select. open gives the AI service for a key; a dry run never calls it.
func run(ctx context.Context, args []string, getenv func(string) string, stdout io.Writer, open func(key string) (analysis.Analyzer, error)) error {
	flags := flag.NewFlagSet("evalprompt", flag.ContinueOnError)
	flags.SetOutput(stdout)
	dir := flags.String("dir", defaultDir, "folder of the committed cases")
	extraDir := flags.String("extra-dir", "", "second folder of cases, outside any repository")
	names := flags.String("cases", "", "cases to play, by name or number (default all)")
	modelNames := flags.String("models", config.DefaultAnalysisModel, "models to play every case on")
	prices := flags.String("prices", "", "standard prices of other models, in dollars per million tokens: model=input/output")
	maxUSD := flags.Float64("max-usd", defaultMaxUSD, "the most the run may spend, in dollars")
	runs := flags.Int("runs", 1, "how many times every case is played, each time on a new database")
	thinking := flags.Bool("thinking", true, "let the models think before they answer, as the service does")
	dryRun := flags.Bool("dry-run", false, "send nothing, print the estimate")
	if err := flags.Parse(args); err != nil {
		return err
	}
	if flags.NArg() > 0 {
		return fmt.Errorf("unexpected argument %q", flags.Arg(0))
	}
	if *runs < 1 {
		return fmt.Errorf("%d runs: want at least one", *runs)
	}

	models, err := selectModels(*modelNames, *prices)
	if err != nil {
		return err
	}
	folders := []string{*dir}
	if *extraDir != "" {
		extra, err := personalFolder(*extraDir)
		if err != nil {
			return err
		}
		folders = append(folders, extra)
	}
	var cases []promptev.Case
	for _, folder := range folders {
		loaded, err := promptev.Load(folder)
		if err != nil {
			return err
		}
		cases = append(cases, loaded...)
	}
	if cases, err = promptev.Select(cases, words(*names)); err != nil {
		return err
	}
	analysisPrompt, err := prompt.Load()
	if err != nil {
		return err
	}
	executable, err := os.Executable()
	if err != nil {
		return fmt.Errorf("locate the binary for the image copy: %w", err)
	}
	cfg := promptev.Config{
		Models: models, Prompt: analysisPrompt, MaxUSD: *maxUSD, DryRun: *dryRun, Runs: *runs, WithoutThinking: !*thinking,
		CopierCommand: []string{executable, imagecopy.ChildCommand},
	}
	mode := "on, as in production"
	if !*thinking {
		mode = "off, the tool is forced"
	}
	fmt.Fprintln(stdout, "thinking:", mode)
	if *dryRun {
		return estimate(ctx, cfg, cases, stdout)
	}

	key := getenv("ANTHROPIC_API_KEY")
	if key == "" {
		return errors.New("ANTHROPIC_API_KEY is not set: only a dry run works without it")
	}
	if cfg.Analyzer, err = open(key); err != nil {
		return err
	}
	return playAndReport(ctx, cfg, cases, stdout)
}

// estimate prints what the run could cost, a second pass counted for every case with a text to
// check, and in the worst case a rejected answer asked again for every case, and sends nothing.
func estimate(ctx context.Context, cfg promptev.Config, cases []promptev.Case, stdout io.Writer) error {
	var likely, bound float64
	byModel := map[string][2]float64{}
	cfg.Progress = func(r promptev.Result) {
		fmt.Fprintf(stdout, "run %d  %-36s %-20s likely $%.4f, at most $%.4f\n", r.Run, r.Case.Name, r.Model, r.LikelyUSD, r.BoundUSD)
		sums := byModel[r.Model]
		byModel[r.Model] = [2]float64{sums[0] + r.LikelyUSD, sums[1] + r.BoundUSD}
		likely, bound = likely+r.LikelyUSD, bound+r.BoundUSD
	}
	if _, err := promptev.Play(ctx, cfg, cases); err != nil {
		return err
	}
	for _, model := range cfg.Models {
		sums := byModel[model.Name]
		fmt.Fprintf(stdout, "total %s: likely $%.2f, at most $%.2f\n", model.Name, sums[0], sums[1])
	}
	fmt.Fprintf(stdout, "total: likely $%.2f, at most $%.2f; a run stops before it can pass its cap of $%.2f\n", likely, bound, cfg.MaxUSD)
	fmt.Fprintln(stdout, "dry run: nothing was sent")
	return nil
}

// playAndReport plays the cases and writes one report per folder of cases, also when the run
// stops before its end. It fails on a run that stopped, on a blocking failure in any run and on a
// case not judged: only a run that judged every case is a green light.
func playAndReport(ctx context.Context, cfg promptev.Config, cases []promptev.Case, stdout io.Writer) (err error) {
	if err := cfg.Validate(); err != nil {
		return err
	}
	// The reports are created first: what is paid must not be lost for a folder not writable.
	day := time.Now()
	files := map[string]*os.File{}
	var folders []string
	defer func() {
		for _, file := range files {
			err = errors.Join(err, file.Close())
		}
	}()
	for _, c := range cases {
		if files[c.Folder] != nil {
			continue
		}
		file, err := promptev.CreateReport(c.Folder, day, cfg.Prompt.Version, cfg.WithoutThinking)
		if err != nil {
			return err
		}
		files[c.Folder] = file
		folders = append(folders, c.Folder)
	}

	cfg.Progress = func(r promptev.Result) {
		blocking := 0
		for _, f := range r.Failures {
			if f.Blocking {
				blocking++
			}
		}
		second := r.Second.Outcome
		if second == "" {
			second = "none"
		}
		var total time.Duration
		for _, d := range r.Durations {
			total += d
		}
		rejected := r.Rejected.Reason
		if rejected == "" {
			rejected = "none"
		}
		fmt.Fprintf(stdout, "run %d  %-36s %-20s %-10s %d failed checks, %d blocking, rejected answer %s, %d removed links, %d missing facts, second pass %s, %.1f s, $%.4f\n",
			r.Run, r.Case.Name, r.Model, r.Outcome, len(r.Failures), blocking, rejected, len(r.RemovedLinks), r.Second.After.Facts, second, total.Seconds(), r.CostUSD)
	}
	played, playErr := promptev.Play(ctx, cfg, cases)
	var errs []error
	if playErr != nil {
		errs = append(errs, fmt.Errorf("the run stopped: %w", playErr))
	}
	for _, folder := range folders {
		if err := played.WriteReport(files[folder], folder, day); err != nil {
			errs = append(errs, err)
			continue
		}
		fmt.Fprintln(stdout, "report:", files[folder].Name())
	}
	blocking, notJudged := 0, 0
	for _, model := range cfg.Models {
		totals := played.Totals(model.Name, "")
		blocking, notJudged = blocking+totals.Blocking, notJudged+totals.NotJudged
	}
	fmt.Fprintf(stdout, "spent: $%.4f of $%.2f\n", played.SpentUSD, cfg.MaxUSD)
	if blocking > 0 {
		errs = append(errs, fmt.Errorf("%d blocking failures: see the report", blocking))
	}
	switch {
	case notJudged == 1:
		errs = append(errs, errors.New("1 case without an answer: play it again"))
	case notJudged > 1:
		errs = append(errs, fmt.Errorf("%d cases without an answer: play them again", notJudged))
	}
	return errors.Join(errs...)
}

// selectModels returns the models of names, in order, with their prices: those of prices
// (« model=input/output », separated as names are), then the known ones.
func selectModels(names, prices string) ([]promptev.Model, error) {
	var given []promptev.Model
	for _, word := range words(prices) {
		model, err := parsePrices(word)
		if err != nil {
			return nil, err
		}
		given = append(given, model)
	}
	priced := append(given, knownModels...)
	var models []promptev.Model
	for _, name := range words(names) {
		byName := func(m promptev.Model) bool { return m.Name == name }
		i := slices.IndexFunc(priced, byName)
		if i < 0 {
			return nil, fmt.Errorf("the prices of the model %q are not known: give them as %s=input/output", name, name)
		}
		if !slices.ContainsFunc(models, byName) {
			models = append(models, priced[i])
		}
	}
	if len(models) == 0 {
		return nil, errors.New("no model to play")
	}
	return models, nil
}

func parsePrices(word string) (promptev.Model, error) {
	name, prices, _ := strings.Cut(word, "=")
	input, output, _ := strings.Cut(prices, "/")
	in, inErr := strconv.ParseFloat(input, 64)
	out, outErr := strconv.ParseFloat(output, 64)
	valid := func(p float64) bool { return p > 0 && !math.IsInf(p, 0) } // NaN is not above zero
	if name == "" || inErr != nil || outErr != nil || !valid(in) || !valid(out) {
		return promptev.Model{}, fmt.Errorf("prices %q: want model=input/output, in dollars per million tokens", word)
	}
	return promptev.Model{Name: name, Prices: analysis.Prices{InputPerMTok: in, OutputPerMTok: out}}, nil
}

// words splits a list separated by spaces or commas.
func words(list string) []string {
	return strings.FieldsFunc(list, func(r rune) bool { return r == ' ' || r == ',' })
}

// personalFolder returns the folder of personal cases, « ~/ » being the home of the user. A folder
// inside a git repository is refused: the repository of Hippo is public, and neither these cases
// nor their report may reach it (ADR-0027).
func personalFolder(dir string) (string, error) {
	if rest, ok := strings.CutPrefix(dir, "~/"); ok {
		home, err := os.UserHomeDir()
		if err != nil {
			return "", fmt.Errorf("the second folder: %w", err)
		}
		dir = filepath.Join(home, rest)
	}
	abs, err := filepath.Abs(dir)
	if err != nil {
		return "", fmt.Errorf("the second folder: %w", err)
	}
	if abs, err = filepath.EvalSymlinks(abs); err != nil {
		return "", fmt.Errorf("the second folder: %w", err)
	}
	for parent := abs; ; parent = filepath.Dir(parent) {
		_, err := os.Lstat(filepath.Join(parent, ".git"))
		if err == nil {
			return "", fmt.Errorf("the second folder is inside the git repository %s: personal cases stay outside (ADR-0027)", parent)
		}
		if !errors.Is(err, fs.ErrNotExist) {
			return "", fmt.Errorf("the second folder: %w", err)
		}
		if parent == filepath.Dir(parent) {
			return abs, nil
		}
	}
}

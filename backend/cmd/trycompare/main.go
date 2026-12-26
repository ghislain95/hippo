// Command trycompare plays the comparison that a capture note asks for on the fictional pairs of
// testdata/compare, by the request, the reading and the checks of the service, and writes its report
// (capture-note design D23, docs/prompt/eval-set.md). It costs real money: run it by `make try-compare`,
// after a dry run and Ghislain's agreement on the figure.
//
// Usage, from the root of the repository:
//
//	trycompare [-pairs "1 04 09-hostile-fiche"] [-runs 3] [-max-usd 0.03] [-dry-run]
//
// It reads ANTHROPIC_API_KEY from its environment, for a real run only, and never prints it. The pairs are
// invented, so that it prints the rows and its report may be in the repository.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/anthropic"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/config"
	"github.com/ghislain95/hippo/backend/internal/paidrun"
)

const (
	defaultDir = "backend/testdata/compare"
	// capUSD is the most a run may be allowed to spend, whatever -max-usd says.
	capUSD = 0.04
)

var (
	// errCap: the next call could take the run over its cap.
	errCap = errors.New("the next call could pass the spending cap")
	// errReserve: the cap holds only if no call costs more than what is reserved for it.
	errReserve = errors.New("a call cost more than what was reserved for it")
	// errSilent: a lost answer is paid at its highest cost, and the next ones would be lost too.
	errSilent = errors.New("two calls in a row had no answer")
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	err := run(ctx, os.Args[1:], os.Getenv, os.Stdout, func(key string) (analysis.Analyzer, error) {
		return anthropic.New(key, anthropic.WithHTTPClient(paidrun.NewHTTPClient(os.Stderr)))
	})
	stop()
	if err != nil && !errors.Is(err, flag.ErrHelp) {
		fmt.Fprintln(os.Stderr, "trycompare:", err)
		os.Exit(1)
	}
}

// run plays the pairs args select. open gives the AI service for a key; a dry run never calls it.
func run(ctx context.Context, args []string, getenv func(string) string, stdout io.Writer, open func(key string) (analysis.Analyzer, error)) error {
	flags := flag.NewFlagSet("trycompare", flag.ContinueOnError)
	flags.SetOutput(stdout)
	dir := flags.String("dir", defaultDir, "folder of the pairs, and of the reports")
	names := flags.String("pairs", "", "pairs to play, by number or name (default all)")
	runs := flags.Int("runs", 1, "how many times each pair is played")
	maxUSD := flags.Float64("max-usd", capUSD, "the most the run may spend, in dollars")
	dryRun := flags.Bool("dry-run", false, "send nothing, check the pairs and print the estimate")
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
	all, err := loadPairs(*dir)
	if err != nil {
		return err
	}
	selected, err := selectPairs(all, strings.Fields(*names))
	if err != nil {
		return err
	}
	t := trial{dir: *dir, pairs: selected, all: len(all), runs: *runs, maxUSD: *maxUSD, stdout: stdout, blind: map[string][]expectedRow{}}
	if t.compare, err = prompt.LoadCompare(); err != nil {
		return err
	}
	if err := t.prepare(*dryRun); err != nil || *dryRun {
		return err
	}
	key := getenv("ANTHROPIC_API_KEY")
	if key == "" {
		return errors.New("ANTHROPIC_API_KEY is not set: only a dry run works without it")
	}
	if t.analyzer, err = open(key); err != nil {
		return err
	}
	return t.play(ctx)
}

// model and prices are those of the service without settings: the ones the pairs are tried for.
const model = config.DefaultAnalysisModel

var prices = analysis.Prices{InputPerMTok: config.DefaultInputPricePerMTok, OutputPerMTok: config.DefaultOutputPricePerMTok}

// trial is one run of the command.
type trial struct {
	dir      string
	pairs    []pair // to play
	all      int    // how many pairs there are
	runs     int
	maxUSD   float64
	stdout   io.Writer
	analyzer analysis.Analyzer // nil in a dry run
	compare  prompt.Compare
	// blind are, by pair, the expected rows that the checks would keep with their columns swapped too.
	blind   map[string][]expectedRow
	results []result
	spent   float64
}

func (t *trial) plays() int { return len(t.pairs) * t.runs }

// prepare makes the request of every pair for real and checks what is expected of it, before anything is paid.
// With estimate, it prints what each costs and what no check would see.
func (t *trial) prepare(estimate bool) error {
	var likely, highest float64
	for _, p := range t.pairs {
		request, err := t.request(p)
		if err != nil {
			return fmt.Errorf("%s: %w", p.name, err)
		}
		if t.blind[p.name], err = p.expectations(request); err != nil {
			return fmt.Errorf("%s: %w", p.name, err)
		}
		each, most := likelyUSD(request.Body), request.HighestCost(prices)
		likely, highest = likely+each*float64(t.runs), highest+most*float64(t.runs)
		if estimate {
			t.printf("%-26s %5d bytes  likely $%.5f, at most $%.5f a play\n", p.name, len(request.Body), each, most)
			for _, row := range t.blind[p.name] {
				t.printf("       to read in the report, no check sees it swapped: %q, %q\n", row.Here, row.Other)
			}
		}
	}
	if estimate {
		t.printf("total of %d plays: likely $%.4f, at most $%.4f; a run stops before it can pass its cap of %s\n", t.plays(), likely, highest, dollars(t.maxUSD))
		t.printf("dry run: nothing was sent\n")
	}
	return nil
}

// play plays every pair, all of them once before the next run, so that a stop leaves whole runs. It fails
// when the run stopped, when an answer did not come, and when the answers do not pass.
func (t *trial) play(ctx context.Context) (err error) {
	// The report is created first: what is paid must not be lost for a folder not writable.
	report, err := paidrun.CreateReport(t.dir, time.Now(), "compare", t.compare.Version)
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, report.Close()) }()
	stopped := t.playAll(ctx)
	s := t.count()
	measured, faults := t.gate(s)
	if err := t.write(report, s, stopped); err != nil {
		return err
	}
	t.printf("expected rows: %d of %d; nothing kept, as expected: %d of %d; %d rows refused of %d; %d answers missing\n",
		s.right, s.expected, s.empty, s.apart, s.refused, s.received, t.plays()-s.answered)
	gate := "reached, if the reading of every row finds nothing"
	switch {
	case !measured:
		gate = fmt.Sprintf("not measured, it takes every pair played %d times and every answer", gateRuns)
	case len(faults) > 0:
		gate = "NOT reached"
	}
	t.printf("gate: %s\n", gate)
	t.printf("report, each row to read against its fiche: %s\n", report.Name())
	t.printf("spent: $%.4f of %s\n", t.spent, dollars(t.maxUSD))
	var errs []error
	if stopped != nil {
		errs = append(errs, fmt.Errorf("the run stopped: %w", stopped))
	}
	switch {
	case len(faults) > 0 && measured:
		errs = append(errs, errors.New("the gate is not reached: see the report"))
	case len(faults) > 0:
		errs = append(errs, errors.New("an answer is missing or fails its pair: see the report"))
	}
	return errors.Join(errs...)
}

// playAll plays the pairs, and returns why it stopped before the end, nil when it did not.
func (t *trial) playAll(ctx context.Context) error {
	for n := 1; n <= t.runs; n++ {
		for _, p := range t.pairs {
			r, err := t.ask(ctx, p)
			if err != nil { // no call left
				return fmt.Errorf("%s: %w", p.name, err)
			}
			r.run = n
			lost := r.err != nil && len(t.results) > 0 && t.results[len(t.results)-1].err != nil
			t.spent += r.costUSD
			t.results = append(t.results, r)
			t.print(r)
			if err := stops(ctx, r); err != nil {
				return err
			}
			if lost {
				return errSilent
			}
		}
	}
	return nil
}

// stops returns why the play r ends the run, nil when the next plays may go on: a stop of the command, a
// refusal of the service, which would refuse the next ones too, or a cost that the cap did not foresee.
func stops(ctx context.Context, r result) error {
	var rejected *analysis.RejectedError
	switch {
	case ctx.Err() != nil:
		return ctx.Err()
	case errors.As(r.err, &rejected):
		return fmt.Errorf("the AI service refuses the request: %w", rejected)
	case r.overReserve():
		return errReserve
	}
	return nil
}

// print says on the terminal what the play r gave.
func (t *trial) print(r result) {
	t.printf("run %d  %-26s $%.4f  %4.1f s  %s\n", r.run, r.pair.name, r.costUSD, r.took.Seconds(), r.verdict())
	for _, row := range r.rows() {
		t.printf("       %s\n", row)
	}
	if r.err != nil {
		t.printf("       %v\n", r.err)
	}
}

func (t *trial) printf(format string, args ...any) { _, _ = fmt.Fprintf(t.stdout, format, args...) }

// dollars is an amount as it was given, with its cents.
func dollars(amount float64) string {
	if text := strconv.FormatFloat(amount, 'f', -1, 64); len(text) > len("0.00") {
		return "$" + text
	}
	return fmt.Sprintf("$%.2f", amount)
}

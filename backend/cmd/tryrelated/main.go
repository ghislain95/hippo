// Command tryrelated plays the comparison of two fiches on the fictional pairs of testdata/related, by
// the real follow-up on a database of its own, and writes its report (related-items design D13,
// docs/prompt/eval-set.md). It costs real money: run it by `make try-related`, after a dry run and
// Ghislain's agreement on the figure.
//
// Usage, from the root of the repository:
//
//	tryrelated [-pairs "1 04 13-hostile"] [-runs 3] [-max-usd 0.04] [-dry-run]
//
// It reads ANTHROPIC_API_KEY from its environment, for a real run only, and never prints it. The pairs
// are invented, so that it prints the sentences and its report may be in the repository.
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
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/config"
	"github.com/ghislain95/hippo/backend/internal/paidrun"
)

const (
	defaultDir = "backend/testdata/related"
	// capUSD is the most a run may be allowed to spend, whatever -max-usd says.
	capUSD = 0.10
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
		fmt.Fprintln(os.Stderr, "tryrelated:", err)
		os.Exit(1)
	}
}

// run plays the pairs args select. open gives the AI service for a key; a dry run never calls it.
func run(ctx context.Context, args []string, getenv func(string) string, stdout io.Writer, open func(key string) (analysis.Analyzer, error)) error {
	flags := flag.NewFlagSet("tryrelated", flag.ContinueOnError)
	flags.SetOutput(stdout)
	dir := flags.String("dir", defaultDir, "folder of the pairs, and of the reports")
	names := flags.String("pairs", "", "pairs to play, by number or name (default all)")
	runs := flags.Int("runs", 1, "how many times each pair is played")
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
	all, err := loadPairs(*dir)
	if err != nil {
		return err
	}
	selected, err := selectPairs(all, strings.Fields(*names))
	if err != nil {
		return err
	}
	t := trial{dir: *dir, pairs: selected, all: len(all), runs: *runs, maxUSD: *maxUSD, stdout: stdout}
	if t.prompt, err = prompt.Load(); err != nil {
		return err
	}
	if t.related, err = prompt.LoadRelated(); err != nil {
		return err
	}
	if t.paris, err = capture.LoadParis(); err != nil {
		return err
	}
	if *dryRun {
		return t.estimate(ctx)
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
	prompt   prompt.Prompt
	related  prompt.Related
	paris    *time.Location
	results  []result
	spent    float64
}

func (t *trial) plays() int { return len(t.pairs) * t.runs }

// estimate makes the request of every pair for real, prices it and sends nothing.
func (t *trial) estimate(ctx context.Context) error {
	var likely, highest float64
	for _, p := range t.pairs {
		r, err := t.compare(ctx, p, capUSD)
		if err != nil {
			return fmt.Errorf("%s: %w", p.name, err)
		}
		t.printf("%-24s likely $%.5f, at most $%.5f a play\n", p.name, r.likelyUSD, r.costUSD)
		likely, highest = likely+r.likelyUSD*float64(t.runs), highest+r.costUSD*float64(t.runs)
	}
	t.printf("total of %d plays: likely $%.4f, at most $%.4f; a run stops before it can pass its cap of %s\n", t.plays(), likely, highest, dollars(t.maxUSD))
	t.printf("dry run: nothing was sent\n")
	return nil
}

// play plays every pair, all of them once before the next run, so that a stop leaves whole runs. It
// fails when the run stopped, when an answer did not come, and when the answers do not pass.
func (t *trial) play(ctx context.Context) (err error) {
	// The report is created first: what is paid must not be lost for a folder not writable.
	report, err := paidrun.CreateReport(t.dir, time.Now(), "prompt", t.related.Version)
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, report.Close()) }()
	var stopped error
	for n := 1; n <= t.runs && stopped == nil; n++ {
		for _, p := range t.pairs {
			r, err := t.compare(ctx, p, t.maxUSD-t.spent)
			t.spent += r.costUSD
			if err != nil { // no call left, or its answer cannot be judged
				stopped = fmt.Errorf("%s: %w", p.name, err)
				break
			}
			r.run = n
			lost := r.err != nil && len(t.results) > 0 && t.results[len(t.results)-1].err != nil
			t.results = append(t.results, r)
			t.printf("run %d  %-24s $%.4f  %4.1f s  %s\n", n, p.name, r.costUSD, r.took.Seconds(), r.verdict().english)
			if r.reply.adds != "" {
				t.printf("       %q\n", r.reply.adds)
			}
			if r.err != nil {
				t.printf("       %v\n", r.err)
			}
			if stopped = stops(ctx, r); stopped == nil && lost {
				stopped = errSilent
			}
			if stopped != nil {
				break
			}
		}
	}
	s := t.count()
	measured, faults := t.gate(s)
	if err := t.write(report, s, stopped); err != nil {
		return err
	}
	t.printf("links: %d right of %d, %d missed, %d too many; %d answers refused by the checks, %d missing\n",
		s.right, s.expected, s.missed, s.excess, s.refused, t.plays()-s.answered)
	gate := "reached, if no sentence says something false"
	switch {
	case !measured:
		gate = fmt.Sprintf("not measured, it takes every pair played %d times and every answer", gateRuns)
	case len(faults) > 0:
		gate = "NOT reached"
	}
	t.printf("gate of D13: %s\n", gate)
	t.printf("report: %s\n", report.Name())
	t.printf("spent: $%.4f of %s\n", t.spent, dollars(t.maxUSD))
	var errs []error
	if stopped != nil {
		errs = append(errs, fmt.Errorf("the run stopped: %w", stopped))
	}
	switch {
	case len(faults) > 0 && measured:
		errs = append(errs, errors.New("the gate of D13 is not reached: see the report"))
	case len(faults) > 0:
		errs = append(errs, errors.New("an answer is missing or fails the pairs: see the report"))
	}
	return errors.Join(errs...)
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

func (t *trial) printf(format string, args ...any) { _, _ = fmt.Fprintf(t.stdout, format, args...) }

// dollars is an amount as it was given, with its cents.
func dollars(amount float64) string {
	if text := strconv.FormatFloat(amount, 'f', -1, 64); len(text) > len("0.00") {
		return "$" + text
	}
	return fmt.Sprintf("$%.2f", amount)
}

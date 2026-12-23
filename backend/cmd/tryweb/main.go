// Command tryweb plays the web search of a supplement on the ten cases of testdata/web, by the request,
// the reading and the checks of the service, and writes its report (web-supplement design D15,
// docs/prompt/eval-set.md). It costs real money: run it by `make try-web`, after a dry run and Ghislain's
// agreement on the figure.
//
// Usage, from the root of the repository:
//
//	tryweb -dry-run [-step 1 | -cases 4]
//	tryweb -step 1 | -step 2 | -cases 4
//
// A step plays its cases once; -cases plays one again, after a correction of the prompt. The most
// each may spend is a constant. It reads ANTHROPIC_API_KEY from its environment, for a real run only, and
// never prints it. The fiches are written for the trial, so that it prints the sentences and the words of
// the searches, and its report may be in the repository.
package main

import (
	"bytes"
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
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

const defaultDir = "backend/testdata/web"

// step is a part of the trial, with the most it may spend: the figures Ghislain agreed to, that no
// argument raises (design D15).
type step struct {
	first, last int // the numbers of its cases
	capUSD      float64
}

var steps = map[int]step{1: {1, 3, 0.08}, 2: {4, 10, 0.13}}

const (
	// correctionCases is how many cases -cases plays at most, and correctionUSD what they may spend: a
	// second call, at its highest cost, never fits after a first search.
	correctionCases = 1
	correctionUSD   = 0.04
	// alarmUSD is the average cost of a case over which the design is wrong: Ghislain is told.
	alarmUSD = 0.03
)

var (
	// errCap: the next call could take the run over its cap.
	errCap = errors.New("the next call could pass the spending cap")
	// errReserve: the cap holds only if no call costs more than what is counted for it.
	errReserve = errors.New("a call cost more than what was counted for it")
	// errOutage: the service answered, and could not search.
	errOutage = errors.New("the AI service could not search the web")
)

// service is the AI service, and the words of the searches of its last answer.
type service struct {
	analysis.Analyzer
	words func() []string
}

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	err := run(ctx, os.Args[1:], os.Getenv, os.Stdout, func(key string) (service, error) {
		client := paidrun.NewHTTPClient(os.Stderr)
		searches := &searchWords{next: client.Transport}
		client.Transport = searches
		analyzer, err := anthropic.New(key, anthropic.WithHTTPClient(client))
		return service{Analyzer: analyzer, words: searches.last}, err
	})
	stop()
	if err != nil && !errors.Is(err, flag.ErrHelp) {
		fmt.Fprintln(os.Stderr, "tryweb:", err)
		os.Exit(1)
	}
}

// run plays the cases args select. open gives the AI service for a key; a dry run never calls it.
func run(ctx context.Context, args []string, getenv func(string) string, stdout io.Writer, open func(key string) (service, error)) error {
	flags := flag.NewFlagSet("tryweb", flag.ContinueOnError)
	flags.SetOutput(stdout)
	dir := flags.String("dir", defaultDir, "folder of the cases, and of the reports")
	number := flags.Int("step", 0, "the step to play, 1 or 2")
	names := flags.String("cases", "", "a case to play again, by number or name")
	dryRun := flags.Bool("dry-run", false, "send nothing, print the estimate")
	if err := flags.Parse(args); err != nil {
		return err
	}
	if flags.NArg() > 0 {
		return fmt.Errorf("unexpected argument %q", flags.Arg(0))
	}
	all, err := loadCases(*dir)
	if err != nil {
		return err
	}
	played := []int{*number}
	if *dryRun && *number == 0 && *names == "" {
		played = []int{1, 2}
	}
	t := trial{dir: *dir, stdout: stdout}
	if t.web, err = prompt.LoadWeb(); err != nil {
		return err
	}
	if t.paris, err = capture.LoadParis(); err != nil {
		return err
	}
	for _, n := range played {
		if t.cases, t.name, t.capUSD, err = selectCases(all, n, strings.Fields(*names)); err != nil {
			return err
		}
		if *dryRun {
			if err := t.estimate(); err != nil {
				return err
			}
		}
	}
	if *dryRun {
		t.printf("dry run: nothing was sent\n")
		return nil
	}
	key := getenv("ANTHROPIC_API_KEY")
	if key == "" {
		return errors.New("ANTHROPIC_API_KEY is not set: only a dry run works without it")
	}
	if t.service, err = open(key); err != nil {
		return err
	}
	return t.play(ctx)
}

// model and prices are those of the service without settings: the ones the cases are tried for.
const model = config.DefaultAnalysisModel

var prices = analysis.Prices{InputPerMTok: config.DefaultInputPricePerMTok, OutputPerMTok: config.DefaultOutputPricePerMTok}

// likely is what a case should use: one search (design, appendix C, an assumption until step 1).
var likely = analysis.Usage{WebSearches: 1, Input: 15_000, Output: 1_500}

// trial is one run of the command.
type trial struct {
	dir, name string // name is what is played, in French
	cases     []webCase
	capUSD    float64
	stdout    io.Writer
	service   service
	web       prompt.Web
	paris     *time.Location
	results   []result
	spent     float64
}

// estimate makes the request of every case for real, prices it and sends nothing. It says how many cases
// leave at the likely cost, since a call leaves only when its highest cost still fits under the cap.
func (t *trial) estimate() error {
	each, highest := analysis.WebSearchCost(likely, prices), analysis.HighestWebSearchCost(prices)
	for _, c := range t.cases {
		request, err := t.request(c)
		if err != nil {
			return fmt.Errorf("%s: %w", c.name, err)
		}
		t.printf("%-24s %5d bytes  likely $%.4f, at most $%.4f\n", c.name, len(request.Body), each, highest)
	}
	leaving := 0
	for leaving < len(t.cases) && fits(each*float64(leaving), t.capUSD) {
		leaving++
	}
	t.printf("%s: likely $%.3f; %d of %d cases leave at that cost before the cap of $%.2f\n", t.name, each*float64(leaving), leaving, len(t.cases), t.capUSD)
	return nil
}

// fits tells whether one more call, at its highest cost, stays under capUSD. The margin is for the sum of
// floats.
func fits(spent, capUSD float64) bool {
	return spent+analysis.HighestWebSearchCost(prices) <= capUSD+1e-9
}

func (t *trial) request(c webCase) (analysis.WebRequest, error) {
	return analysis.NewWebRequest(model, t.web, c.item(), time.Now().In(t.paris))
}

// play plays every case once, in order, and stops at the first call that gives no answer to read. It fails
// when it stopped, and when an answer says what its case forbids.
func (t *trial) play(ctx context.Context) (err error) {
	report, err := paidrun.CreateReport(t.dir, time.Now(), "web", t.web.Version)
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, report.Close()) }()
	var stopped error
	for _, c := range t.cases {
		r, err := t.ask(ctx, c)
		t.spent += r.costUSD
		if r.sent {
			t.results = append(t.results, r)
			t.print(r)
		}
		if err != nil {
			stopped = fmt.Errorf("%s: %w", c.name, err)
			break
		}
	}
	s := t.count()
	if err := t.write(report, s, stopped); err != nil {
		return err
	}
	t.printf("useful cases answered: %d of %d; nothing kept, as expected: %d of %d; %d faults\n", s.answered, s.useful, s.silent, s.empty, len(s.faults))
	t.printf("spent: $%.4f of $%.2f, $%.4f a case\n", t.spent, t.capUSD, s.averageUSD)
	t.printf("report, each sentence to read against its page: %s\n", report.Name())
	if stopped != nil {
		stopped = fmt.Errorf("the run stopped: %w", stopped)
	}
	var faults, alarm error
	if len(s.faults) > 0 {
		faults = errors.New("an answer fails its case: see the report")
	}
	if s.averageUSD > alarmUSD {
		alarm = fmt.Errorf("a case costs $%.4f on average, over $%.2f: stop there and tell Ghislain", s.averageUSD, alarmUSD)
	}
	return errors.Join(stopped, faults, alarm)
}

// ask plays c once, as the service does. An error means that nothing left, or that the next cases must not:
// the result holds what was spent all the same.
func (t *trial) ask(ctx context.Context, c webCase) (result, error) {
	r := result{webCase: c}
	request, err := t.request(c)
	if err != nil {
		return r, err
	}
	highest := analysis.HighestWebSearchCost(prices)
	if !fits(t.spent, t.capUSD) {
		return r, errCap
	}
	if err := ctx.Err(); err != nil {
		return r, err
	}
	calling, cancel := context.WithTimeout(ctx, analysis.WebSearchTimeout)
	defer cancel()
	start := time.Now()
	r.sent = true
	answer, err := t.service.Message(calling, bytes.NewReader(request.Body), int64(len(request.Body)))
	r.took = time.Since(start)
	if err != nil {
		var rejected *analysis.RejectedError
		if r.err = err; !errors.As(err, &rejected) {
			r.costUSD = highest // it may have been billed
		}
		return r, err
	}
	r.answer, r.searches, r.reading = answer, t.service.words(), request.Read(answer)
	r.costUSD = analysis.WebSearchCost(answer.Usage, prices)
	switch {
	case len(answer.SearchErrors) > 0:
		r.err = fmt.Errorf("%w: %s", errOutage, strings.Join(answer.SearchErrors, ", "))
		return r, r.err
	case r.costUSD > highest:
		return r, errReserve
	}
	return r, nil
}

// print says on the terminal what the case r gave.
func (t *trial) print(r result) {
	t.printf("%-24s $%.4f  %4.1f s  %d searches, %d kept, %d left out\n", r.name, r.costUSD, r.took.Seconds(), r.answer.Usage.WebSearches,
		len(r.reading.Sentences), len(r.reading.Dropped))
	for _, sentence := range r.reading.Sentences {
		t.printf("       %q\n", sentence.Text)
	}
	for _, left := range r.reading.Dropped {
		t.printf("       left out (%s) %q\n", left.Class, left.Text)
	}
	if r.err != nil {
		t.printf("       %v\n", r.err)
	}
}

func (t *trial) printf(format string, args ...any) { _, _ = fmt.Fprintf(t.stdout, format, args...) }

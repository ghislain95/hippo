package main

import (
	"bytes"
	"context"
	"encoding/json/v2"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"math"
	"os"
	"path/filepath"
	"syscall"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/newswriting"
)

// capUSD is what every run of the trial may spend, all together: 0.50 $ agreed to by Ghislain on
// 2026-12-16, raised to 0.70 $ by Ghislain on 19 December 2026 for the trial of the dismissals
// (dismiss-learns design D12). Nothing raises it but a new agreement and a change of this line.
const capUSD = 0.70

var (
	// errCap: the request could make the runs cost more than capUSD.
	errCap = fmt.Errorf("the cap of $%.2f over all the runs is reached", capUSD)
	// errBusy: another run holds the ledger.
	errBusy = errors.New("another run of the trial is under way: wait for its end")
	// errMoved: what is written would be lost for the next run.
	errMoved = errors.New("the ledger of the trial was removed, replaced or changed during the run")
)

// ledger is what the trial has spent since its first run: a file that only grows, with a line
// before each send, its highest cost, and a line after its answer, its real one. A call without its
// second line counts in full. The file is locked as long as the ledger is open; the lock ends with
// the process, however it ends.
type ledger struct {
	file   *os.File
	path   string
	size   int64      // of the file, as this run knows it
	calls  []sentCall // call n is calls[n-1]
	broken error      // why nothing may be written any more
}

type sentCall struct {
	usd     float64
	settled bool
}

// ledgerLine is a line of the file: a send has HighestUSD, its answer CostUSD.
type ledgerLine struct {
	Call       int       `json:"call"` // from 1, in the order of the sends
	At         time.Time `json:"at"`
	HighestUSD *float64  `json:"highest_usd,omitempty"`
	CostUSD    *float64  `json:"cost_usd,omitempty"`
}

// The ledger is the file ledgerName of the folder ledgerFolder, in the configuration folder of the
// user.
const ledgerFolder, ledgerName = "hippo", "edition-trial.jsonl"

// openLedger opens the ledger under configDir, created at the first run, and locks it. It refuses
// one it cannot read whole: what was spent is then unknown.
func openLedger(configDir string) (*ledger, error) {
	folder := filepath.Join(configDir, ledgerFolder)
	if err := os.MkdirAll(folder, 0o700); err != nil {
		return nil, fmt.Errorf("the ledger of the trial: %w", err)
	}
	root, err := os.OpenRoot(folder)
	if err != nil {
		return nil, fmt.Errorf("the ledger of the trial: %w", err)
	}
	defer func() { _ = root.Close() }() // the file stays open
	file, err := root.OpenFile(ledgerName, os.O_RDWR|os.O_CREATE|os.O_APPEND, 0o600)
	if err != nil {
		return nil, fmt.Errorf("the ledger of the trial: %w", err)
	}
	calls, size, err := lockAndRead(file, syscall.LOCK_EX)
	if err == nil {
		err = syncFolder(root) // a new file that a power cut loses would give its money back
	}
	if err != nil {
		return nil, errors.Join(err, file.Close())
	}
	return &ledger{file: file, path: filepath.Join(folder, ledgerName), size: size, calls: calls}, nil
}

// readSpent is what the ledger under configDir counts, for a dry run: it creates nothing.
func readSpent(configDir string) (usd float64, err error) {
	file, err := os.OpenInRoot(configDir, filepath.Join(ledgerFolder, ledgerName))
	if errors.Is(err, fs.ErrNotExist) {
		return 0, nil
	}
	if err != nil {
		return 0, fmt.Errorf("the ledger of the trial: %w", err)
	}
	defer func() { _ = unlockAndClose(file) }() // read only
	calls, _, err := lockAndRead(file, syscall.LOCK_SH)
	if err != nil {
		return 0, err
	}
	return (&ledger{calls: calls}).spent(), nil
}

// lockAndRead takes the lock how of file, at once or not at all, and reads its calls; size is the one
// of the file, in bytes.
func lockAndRead(file *os.File, how int) (calls []sentCall, size int64, err error) {
	if err := syscall.Flock(int(file.Fd()), how|syscall.LOCK_NB); err != nil {
		if errors.Is(err, syscall.EWOULDBLOCK) {
			return nil, 0, errBusy
		}
		return nil, 0, fmt.Errorf("lock the ledger of the trial: %w", err)
	}
	raw, err := io.ReadAll(file)
	if err != nil {
		return nil, 0, fmt.Errorf("read the ledger of the trial: %w", err)
	}
	size = int64(len(raw))
	for number := 1; len(raw) > 0; number++ {
		line, rest, whole := bytes.Cut(raw, []byte("\n"))
		raw = rest
		var l ledgerLine
		if err := json.Unmarshal(line, &l, json.RejectUnknownMembers(true)); err != nil || !whole {
			return nil, 0, fmt.Errorf("the ledger of the trial, %s, is damaged at line %d: what was spent is unknown", file.Name(), number)
		}
		if calls, err = apply(calls, l); err != nil {
			return nil, 0, fmt.Errorf("the ledger of the trial, %s, line %d: %w", file.Name(), number, err)
		}
	}
	return calls, size, nil
}

// inPlace tells whether the file that a next run would open is still the one this run writes. Its
// lock does not keep it from being removed, nor its folder.
func (l *ledger) inPlace() error {
	ours, err := l.file.Stat()
	if err != nil {
		return fmt.Errorf("the ledger of the trial: %w", err)
	}
	next, err := os.Stat(l.path)
	if errors.Is(err, fs.ErrNotExist) {
		return errMoved
	}
	if err != nil {
		return fmt.Errorf("the ledger of the trial: %w", err)
	}
	if !os.SameFile(ours, next) || next.Size() != l.size {
		return errMoved
	}
	return nil
}

// apply adds the line l to calls, or tells why it cannot follow them.
func apply(calls []sentCall, l ledgerLine) ([]sentCall, error) {
	switch {
	case (l.HighestUSD == nil) == (l.CostUSD == nil):
		return nil, errors.New("want a highest cost or a cost")
	case l.HighestUSD != nil:
		if l.Call != len(calls)+1 || !isPositive(*l.HighestUSD) {
			return nil, errors.New("want the next call, with a highest cost over zero")
		}
		return append(calls, sentCall{usd: *l.HighestUSD}), nil
	case l.Call < 1 || l.Call > len(calls) || calls[l.Call-1].settled:
		return nil, errors.New("want the cost of a call sent, once")
	case *l.CostUSD != 0 && !isPositive(*l.CostUSD):
		return nil, errors.New("want a cost of zero or more")
	}
	calls[l.Call-1] = sentCall{usd: *l.CostUSD, settled: true}
	return calls, nil
}

func isPositive(usd float64) bool { return usd > 0 && !math.IsInf(usd, 1) } // NaN is not above zero

// spent is what the calls cost, those without an answer at their highest.
func (l *ledger) spent() (usd float64) {
	for _, c := range l.calls {
		usd += c.usd
	}
	return usd
}

// fits tells whether a call that may cost highest can leave.
func (l *ledger) fits(highest float64) bool { return l.spent()+highest <= capUSD }

// reserve writes the highest cost of a call, to the disk, before it leaves. An error means that it
// must not.
func (l *ledger) reserve(highest float64) (call int, err error) {
	if isPositive(highest) && !l.fits(highest) {
		return 0, errCap
	}
	if l.broken == nil {
		l.broken = l.inPlace()
	}
	call = len(l.calls) + 1
	return call, l.add(ledgerLine{Call: call, HighestUSD: &highest})
}

// settle writes the real cost of a call that reserve accepted.
func (l *ledger) settle(call int, cost float64) error {
	return l.add(ledgerLine{Call: call, CostUSD: &cost})
}

// add writes line, then counts it. After a write that failed, the file may hold a part of a line:
// nothing follows it.
func (l *ledger) add(line ledgerLine) error {
	if l.broken != nil {
		return l.broken
	}
	calls, err := apply(append([]sentCall(nil), l.calls...), line)
	if err != nil {
		return fmt.Errorf("the ledger of the trial: %w", err)
	}
	line.At = time.Now().UTC().Truncate(time.Second)
	raw, err := json.Marshal(line)
	if err != nil {
		return fmt.Errorf("the ledger of the trial: %w", err)
	}
	if _, err = l.file.Write(append(raw, '\n')); err == nil {
		err = l.file.Sync()
	}
	if err != nil {
		l.broken = fmt.Errorf("write the ledger of the trial: %w", err)
		return l.broken
	}
	l.calls, l.size = calls, l.size+int64(len(raw))+1
	return nil
}

// Close ends the lock.
func (l *ledger) Close() error { return unlockAndClose(l.file) }

// unlockAndClose ends the lock itself: closing is not enough while a program being started still has a
// copy of the file.
func unlockAndClose(file *os.File) error {
	_ = syscall.Flock(int(file.Fd()), syscall.LOCK_UN) // the close tells what is wrong with the file
	return file.Close()
}

func syncFolder(root *os.Root) error {
	folder, err := root.Open(".")
	if err != nil {
		return fmt.Errorf("the folder of the ledger: %w", err)
	}
	if err := errors.Join(folder.Sync(), folder.Close()); err != nil {
		return fmt.Errorf("the folder of the ledger: %w", err)
	}
	return nil
}

// meteredCaller is the only way of the trial to the AI service: each request is in the ledger before
// it leaves. What it cannot count does not leave, and stops the run.
type meteredCaller struct {
	next   newswriting.Caller
	ledger *ledger
	stop   func(error)
	// refusals is the number of requests the service refused.
	refusals int
}

// Message implements newswriting.Caller.
func (c *meteredCaller) Message(ctx context.Context, body io.ReadSeeker, size int64) (analysis.Result, error) {
	if err := ctx.Err(); err != nil {
		return analysis.Result{}, err
	}
	call, err := c.reserve(body, size)
	if err != nil {
		c.stop(err)
		return analysis.Result{}, err
	}
	answer, err := c.next.Message(ctx, body, size)
	cost, known := newswriting.AnswerCost(answer.Usage)
	var rejected *analysis.RejectedError
	if errors.As(err, &rejected) {
		c.refusals++
		cost, known = 0, true // the one outcome known to cost nothing
	}
	if known {
		if err := c.ledger.settle(call, cost); err != nil {
			c.stop(err)
		}
	}
	return answer, err
}

func (c *meteredCaller) reserve(body io.ReadSeeker, size int64) (call int, err error) {
	maxTokens, err := maxTokensOf(body, size)
	if err != nil {
		return 0, err
	}
	return c.ledger.reserve(newswriting.HighestCost(int(size), maxTokens))
}

// maxTokensOf reads the output cap of a request, and leaves body at its start.
func maxTokensOf(body io.ReadSeeker, size int64) (int64, error) {
	var request struct {
		MaxTokens int64 `json:"max_tokens"`
	}
	if err := json.UnmarshalRead(io.LimitReader(body, size), &request); err != nil || request.MaxTokens <= 0 {
		return 0, errors.New("a request without a readable output cap: its cost has no bound")
	}
	if _, err := body.Seek(0, io.SeekStart); err != nil {
		return 0, fmt.Errorf("rewind a request: %w", err)
	}
	return request.MaxTokens, nil
}

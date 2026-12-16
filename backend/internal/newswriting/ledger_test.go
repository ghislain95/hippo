package newswriting_test

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/anthropic"
	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/newswriting"
	"github.com/ghislain95/hippo/backend/internal/store"
)

func contextOf(t *testing.T) (context.Context, context.CancelFunc) {
	t.Helper()
	ctx, cancel := context.WithCancel(t.Context())
	t.Cleanup(cancel)
	return ctx, cancel
}

// stoppingLedger is the real one, the service stopping between an answer and its settlement.
type stoppingLedger struct {
	*store.Store
	stop context.CancelFunc
	left time.Duration // of the settlement
}

func (l *stoppingLedger) SettleEditionCall(ctx context.Context, userID string, id int64, tokens store.EditionTokens, costUSD float64) error {
	l.stop()
	if deadline, ok := ctx.Deadline(); ok {
		l.left = time.Until(deadline)
	}
	return l.Store.SettleEditionCall(ctx, userID, id, tokens, costUSD)
}

// failingLedger is the real one, whose settlements fail.
type failingLedger struct{ *store.Store }

func (*failingLedger) SettleEditionCall(context.Context, string, int64, store.EditionTokens, float64) error {
	return errors.New("the disk is full")
}

// blindLedger is the real one, which cannot count the sends.
type blindLedger struct{ *store.Store }

func (*blindLedger) EditionSends(context.Context, string, string) (int, error) {
	return 0, errors.New("the disk is full")
}

// timedCaller is an AI that never answers, and keeps the time it was given.
type timedCaller struct{ left time.Duration }

func (c *timedCaller) Message(ctx context.Context, _ io.ReadSeeker, _ int64) (analysis.Result, error) {
	if deadline, ok := ctx.Deadline(); ok {
		c.left = time.Until(deadline)
	}
	return analysis.Result{}, errors.New("no answer")
}

// writerWith is the writer of e on ledger.
func (e *env) writerWith(ledger newswriting.Ledger) *newswriting.Writer {
	e.t.Helper()
	client, err := anthropic.New("test-key", anthropic.WithBaseURL(e.aiURL))
	if err != nil {
		e.t.Fatal(err)
	}
	return e.writerOf(client, ledger)
}

// writerOf is the writer of e on caller and ledger.
func (e *env) writerOf(caller newswriting.Caller, ledger newswriting.Ledger) *newswriting.Writer {
	e.t.Helper()
	opts := newswriting.Options{
		Caller: caller, Ledger: ledger, Invented: factcheck.Invented, BudgetUSD: e.budgetUSD, Location: e.zone(), Now: e.clock.Now,
		Logger: slog.New(slog.NewJSONHandler(e.logs, nil)), Tuning: e.tuning, CallTimeout: e.timeout,
	}
	if e.observe != nil {
		e.observe(&opts)
	}
	writer, err := newswriting.New(opts)
	if err != nil {
		e.t.Fatal(err)
	}
	return writer
}

// oneArticle is a sorting of one article.
func oneArticle() edition.SortRequest {
	return edition.SortRequest{Date: "2026-12-16", Section: store.SectionGeneral, Groups: [][]edition.Article{{{ID: 1, Media: "Le Marais", Title: barrage}}}}
}

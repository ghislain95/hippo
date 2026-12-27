package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// A play is the follow-up of production, whole: the two fiches of a pair are written in a new database
// by the store, and analysis.Pass finds them, reads them again, reserves the cost, sends the request,
// checks the answer and writes the link. Nothing of it is written twice here.

// What the likely cost of a call is made of (related-items design, appendix C). The input follows the 42
// calls of the first trial, within 2 %; the answer, with its facts, is an estimate.
const (
	bytesPerToken = 2.38
	toolTokens    = 325
	likelyAnswer  = 350
)

// errNotSent is what a dry run answers to the pass, which then keeps the highest cost of the call.
var errNotSent = errors.New("dry run: not sent")

// meter gives the call of a play to the AI service, and keeps what the report says of it.
type meter struct {
	analysis.Analyzer // nil in a dry run
	// reserved is what the database holds for the call, read as it leaves.
	reserved    func(ctx context.Context) (float64, error)
	calls       int
	bytes       int64
	reservedUSD float64
	answer      *analysis.Result
	err         error
	took        time.Duration
}

// Message implements analysis.Analyzer.
func (m *meter) Message(ctx context.Context, body io.ReadSeeker, size int64) (analysis.Result, error) {
	m.calls++
	m.bytes = size
	if m.reservedUSD, m.err = m.reserved(ctx); m.err == nil && m.reservedUSD <= 0 {
		m.err = errors.New("a call without a reserve is not sent")
	}
	if m.err != nil {
		return analysis.Result{}, m.err
	}
	if m.Analyzer == nil {
		m.err = errNotSent
		return analysis.Result{}, m.err
	}
	start := time.Now()
	answer, err := m.Analyzer.Message(ctx, body, size)
	m.took, m.err = time.Since(start), err
	if err == nil {
		m.answer = &answer
	}
	return answer, err
}

// noImage stands for the files of the images, which no comparison reads.
type noImage struct{}

var errNoImage = errors.New("a comparison reads no image")

func (noImage) Open(string) (*os.File, error)       { return nil, errNoImage }
func (noImage) NewFile() (w, r *os.File, err error) { return nil, nil, errNoImage }
func (noImage) Wake()                               {} // capture.Waker: nothing to extract
func (noImage) Copy(context.Context, *os.File, *os.File) (imagecopy.Result, error) {
	return imagecopy.Result{}, errNoImage
}

func (noImage) CopyPreview(context.Context, *os.File, *os.File) (imagecopy.Result, error) {
	return imagecopy.Result{}, errNoImage
}

// compare plays p once, with leftUSD to spend at most: it is the budget of the month in the database of
// the play, which refuses the call that could reach it (RG-81). An error means that no call left, or that
// its answer cannot be judged; the result holds what was spent all the same.
func (t *trial) compare(ctx context.Context, p pair, leftUSD float64) (r result, err error) {
	r = result{pair: p}
	folder, err := os.MkdirTemp("", "hippo-tryrelated-")
	if err != nil {
		return r, fmt.Errorf("create the folder of the database: %w", err)
	}
	defer func() { err = errors.Join(err, os.RemoveAll(folder)) }()
	st, err := store.Open(ctx, filepath.Join(folder, "hippo.db"))
	if err != nil {
		return r, err
	}
	defer func() { err = errors.Join(err, st.Close()) }()
	userID, newerID, err := t.fill(ctx, st, p)
	if err != nil {
		return r, err
	}

	spend := func(ctx context.Context) (float64, error) {
		now := time.Now()
		return st.MonthSpend(ctx, userID, now.AddDate(0, 0, -1), now.AddDate(0, 0, 1))
	}
	m := &meter{Analyzer: t.analyzer, reserved: spend}
	var logs bytes.Buffer
	pass, err := analysis.NewPass(analysis.PassConfig{
		Store: st, Analyzer: m, Model: model, Prompt: t.prompt, Related: &t.related, Prices: prices, BudgetUSD: leftUSD,
		Location: t.paris, Assets: noImage{}, Copier: noImage{}, Temp: noImage{},
		Logger: slog.New(slog.NewJSONHandler(&logs, &slog.HandlerOptions{Level: slog.LevelDebug})),
	})
	if err != nil {
		return r, err
	}
	defer pass.Close()
	followed := pass.Follow(ctx)

	// Read even when ctx ended meanwhile: the answer is paid.
	after := context.WithoutCancel(ctx)
	spent, err := spend(after)
	if err != nil {
		return r, err
	}
	item, err := st.Item(after, userID, newerID)
	if err != nil {
		return r, err
	}
	line, err := readLog(&logs)
	if err != nil {
		return r, err
	}
	r.costUSD, r.reservedUSD, r.bytes, r.class, r.took = spent, m.reservedUSD, m.bytes, line.class, m.took
	if len(item.Related) > 0 {
		r.link = item.Related[0].Adds
	}
	switch {
	case errors.Is(m.err, errNotSent):
		r.likelyUSD = analysis.CallCost(analysis.Usage{Input: int64(float64(m.bytes)/bytesPerToken) + toolTokens, Output: likelyAnswer}, prices)
	case m.calls == 0 && line.stoppedBy == "budget_reached":
		return r, errCap
	case m.calls == 0 && followed != nil:
		return r, followed
	case m.calls != 1:
		return r, fmt.Errorf("%d calls for a pair, want one (class %q, stopped by %q)", m.calls, line.class, line.stoppedBy)
	case m.answer != nil:
		r.usage, r.reply = m.answer.Usage, replyOf(*m.answer)
		// The database never holds more than what it reserved.
		r.costUSD = analysis.CallCost(m.answer.Usage, prices)
		if !line.compared || !knownClasses[line.class] || (line.class == "") != (r.link != "") {
			return r, fmt.Errorf("an answer the follow-up did not judge (class %q, stopped by %q)", line.class, line.stoppedBy)
		}
	case !errors.Is(m.err, analysis.ErrUnreadableAnswer): // whose class is unreadable
		r.err = m.err
	}
	return r, nil
}

// fill writes the two fiches of p in st, the older one first, as two analysed notes of a new user.
func (t *trial) fill(ctx context.Context, st *store.Store, p pair) (userID, newerID string, err error) {
	userID, err = st.CreateUser(ctx, "owner", "tryrelated") // no API, so no token to hash
	if err != nil {
		return "", "", err
	}
	categories, err := st.Categories(ctx, userID)
	if err != nil {
		return "", "", err
	}
	service := capture.NewService(st, noImage{}, t.paris, slog.New(slog.DiscardHandler))
	var ids [2]string
	for i, s := range []side{p.Older, p.Newer} {
		note := "Note fictive."
		captured, err := service.Capture(ctx, userID, capture.Request{Note: &note})
		if err != nil {
			return "", "", err
		}
		ids[i] = captured.Item.ID
		if _, err := st.WriteExtraction(ctx, userID, ids[i], store.Extraction{Mode: "none"}); err != nil {
			return "", "", err
		}
		// The first line in the tip and the others in its steps: a line stays a line in the text sent.
		fiche, err := json.Marshal(struct {
			Template  string   `json:"template"`
			Tip       string   `json:"tip"`
			Steps     []string `json:"steps"`
			Materials []string `json:"materials"`
			Warnings  []string `json:"warnings"`
		}{"tip", s.Text[0], s.Text[1:], []string{}, []string{}})
		if err != nil {
			return "", "", err
		}
		written, err := st.WriteCallAnalysis(ctx, userID, ids[i], store.Provenance{Model: model, PromptVersion: t.prompt.Version, EnvelopeVersion: t.prompt.EnvelopeVersion}, store.Analysis{
			Type: store.TypeChoice{Key: "tip"}, Template: "tip", Category: store.CategoryChoice{ID: categories[0].ID}, Tags: []string{"essai", "fictif"},
			Title: s.Title, FicheJSON: fiche, SearchText: s.text(), Language: "fr", Freshness: "timeless", ContentOK: true, SchemaVersion: 1, Subjects: p.Subjects,
		})
		if err != nil {
			return "", "", err
		}
		if written.Settlement != store.SettledAnalyzed {
			return "", "", fmt.Errorf("the fiche %q was not written: %v", s.Title, written.Settlement)
		}
	}
	if ids[0] >= ids[1] { // the order of the ids is the one of the capture
		return "", "", errors.New("the clock went back between two captures")
	}
	return userID, ids[1], nil
}

// logged is what the follow-up logs of a pair (related-items design D14).
type logged struct {
	compared         bool
	class, stoppedBy string
}

func readLog(logs io.Reader) (l logged, err error) {
	for decoder := json.NewDecoder(logs); ; {
		var line struct {
			Msg       string `json:"msg"`
			Class     string `json:"class"`
			StoppedBy string `json:"stopped_by"`
		}
		switch err := decoder.Decode(&line); {
		case errors.Is(err, io.EOF):
			return l, nil
		case err != nil:
			return l, fmt.Errorf("read the log of the follow-up: %w", err)
		}
		switch line.Msg {
		case "related pair":
			l.compared, l.class = true, line.Class
		case "related items":
			l.stoppedBy = line.StoppedBy
		}
	}
}

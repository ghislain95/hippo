package analysistest_test

import (
	"bytes"
	"context"
	"errors"
	"io"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
)

const twoRequests = `{"requests":[{"custom_id":"a","params":{}},{"custom_id":"b","params":{}}]}`

func create(t *testing.T, a *analysistest.Analyzer, body string) (analysis.BatchRef, error) {
	t.Helper()
	return a.CreateBatch(context.Background(), bytes.NewReader([]byte(body)), int64(len(body)))
}

func TestAnalyzer(t *testing.T) {
	now := time.Date(2027, 1, 10, 1, 0, 0, 0, time.UTC)
	clock := func() time.Time { return now }

	t.Run("records each body and accepts by default", func(t *testing.T) {
		a := analysistest.New(clock)
		ref, err := create(t, a, twoRequests)
		if err != nil || ref.ID == "" || !ref.CreatedAt.Equal(now) {
			t.Fatalf("CreateBatch = %+v, %v", ref, err)
		}
		bodies := a.Bodies()
		if len(bodies) != 1 || string(bodies[0].Raw) != twoRequests || len(bodies[0].IDs()) != 2 || bodies[0].IDs()[1] != "b" {
			t.Errorf("bodies = %+v", bodies)
		}
		listed, err := a.ListBatches(context.Background(), now.Add(-time.Hour))
		if err != nil || len(listed) != 1 || listed[0].ID != ref.ID || listed[0].RequestCount != 2 {
			t.Errorf("ListBatches = %+v, %v", listed, err)
		}
	})

	t.Run("plays the scripted outcomes in order", func(t *testing.T) {
		a := analysistest.New(clock)
		a.Script(analysistest.Reject, analysistest.Unknown, analysistest.AcceptLost)
		if _, err := create(t, a, twoRequests); !errors.Is(err, analysis.ErrRejected) {
			t.Errorf("first create = %v, want rejected", err)
		}
		if _, err := create(t, a, twoRequests); !errors.Is(err, analysistest.ErrLost) || errors.Is(err, analysis.ErrRejected) {
			t.Errorf("second create = %v, want an unknown outcome", err)
		}
		if _, err := create(t, a, twoRequests); !errors.Is(err, analysistest.ErrLost) {
			t.Errorf("third create = %v, want an unknown outcome", err)
		}
		if _, err := create(t, a, twoRequests); err != nil {
			t.Errorf("fourth create = %v, want accepted", err)
		}
		listed, err := a.ListBatches(context.Background(), time.Time{})
		if err != nil || len(listed) != 2 {
			t.Errorf("ListBatches = %+v, %v; want the lost and the accepted batches", listed, err)
		}
		if a.Creates() != 4 || a.Lists() != 1 || a.Calls() != 5 {
			t.Errorf("calls = %d creates, %d lists", a.Creates(), a.Lists())
		}
	})

	t.Run("lists the held batches newest first, without those before since", func(t *testing.T) {
		a := analysistest.New(clock)
		a.Hold(analysis.BatchInfo{ID: "old", CreatedAt: now.Add(-2 * time.Hour), RequestCount: 1})
		a.Hold(analysis.BatchInfo{ID: "mid", CreatedAt: now.Add(-time.Hour), RequestCount: 1})
		a.Hold(analysis.BatchInfo{ID: "new", CreatedAt: now, RequestCount: 1})
		listed, err := a.ListBatches(context.Background(), now.Add(-time.Hour))
		if err != nil || len(listed) != 2 || listed[0].ID != "new" || listed[1].ID != "mid" {
			t.Errorf("ListBatches = %+v, %v", listed, err)
		}
	})

	t.Run("plays a server error as an unknown outcome", func(t *testing.T) {
		a := analysistest.New(clock)
		a.Script(analysistest.ServerFail)
		_, err := create(t, a, twoRequests)
		var server *analysis.ServerError
		if errors.Is(err, analysis.ErrRejected) || !errors.As(err, &server) || server.Status != 503 {
			t.Errorf("CreateBatch = %v, want a server error", err)
		}
	})

	t.Run("runs its hooks and blocks the lists when told to", func(t *testing.T) {
		a := analysistest.New(clock)
		var creates, lists int
		a.OnCreate(func(context.Context) { creates++ })
		a.OnList(func(context.Context) { lists++ })
		a.BlockLists()
		if _, err := create(t, a, twoRequests); err != nil {
			t.Fatal(err)
		}
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Millisecond)
		defer cancel()
		if _, err := a.ListBatches(ctx, now); !errors.Is(err, context.DeadlineExceeded) {
			t.Errorf("ListBatches = %v, want the deadline", err)
		}
		if creates != 1 || lists != 1 {
			t.Errorf("hooks ran %d and %d times, want 1 and 1", creates, lists)
		}
	})

	t.Run("fails the lists when told to", func(t *testing.T) {
		a := analysistest.New(clock)
		a.FailLists(true)
		if _, err := a.ListBatches(context.Background(), now); !errors.Is(err, analysistest.ErrList) {
			t.Errorf("ListBatches = %v, want ErrList", err)
		}
	})

	t.Run("refuses a body that is not JSON or not of its size", func(t *testing.T) {
		a := analysistest.New(clock)
		if _, err := create(t, a, "not json"); !errors.Is(err, analysis.ErrRejected) {
			t.Errorf("not JSON = %v, want rejected", err)
		}
		if _, err := a.CreateBatch(context.Background(), bytes.NewReader([]byte(twoRequests)), 3); !errors.Is(err, analysis.ErrRejected) {
			t.Errorf("wrong size = %v, want rejected", err)
		}
		if len(a.Bodies()) != 2 {
			t.Errorf("%d bodies recorded, want 2", len(a.Bodies()))
		}
	})

	t.Run("plays the scripted states of a batch, the last one again", func(t *testing.T) {
		a := analysistest.New(clock)
		ended := now.Add(time.Hour)
		a.ScriptStates("b1", analysistest.Processing(), analysistest.Canceling(), analysistest.QueryFailure(503, "overloaded_error"),
			analysistest.Ended(ended))
		ctx := context.Background()
		for _, want := range []string{analysis.ProcessingInProgress, analysis.ProcessingCanceling} {
			if state, err := a.GetBatch(ctx, "b1"); err != nil || state.Processing != want {
				t.Errorf("GetBatch = %+v, %v; want %s", state, err, want)
			}
		}
		var query *analysis.QueryError
		if _, err := a.GetBatch(ctx, "b1"); !errors.As(err, &query) || query.Status != 503 || query.Type != "overloaded_error" {
			t.Errorf("GetBatch = %v, want a query error 503", err)
		}
		for range 2 {
			if state, err := a.GetBatch(ctx, "b1"); err != nil || state.Processing != analysis.ProcessingEnded || !state.EndedAt.Equal(ended) {
				t.Errorf("GetBatch = %+v, %v; want ended at %s", state, err, ended)
			}
		}
		if a.Gets() != 5 || a.Calls() != 5 {
			t.Errorf("%d gets, %d calls; want 5", a.Gets(), a.Calls())
		}
	})

	t.Run("answers archived and unknown batches as unavailable, a held one as processing", func(t *testing.T) {
		a := analysistest.New(clock)
		a.ScriptStates("archived", analysistest.Archived(now))
		a.ScriptStates("gone", analysistest.NotFound())
		ctx := context.Background()
		for _, id := range []string{"archived", "gone", "never-seen"} {
			if _, err := a.GetBatch(ctx, id); !errors.Is(err, analysis.ErrResultsUnavailable) {
				t.Errorf("GetBatch(%s) = %v, want ErrResultsUnavailable", id, err)
			}
		}
		ref, err := create(t, a, twoRequests)
		if err != nil {
			t.Fatal(err)
		}
		if state, err := a.GetBatch(ctx, ref.ID); err != nil || state.Processing != analysis.ProcessingInProgress {
			t.Errorf("GetBatch(held) = %+v, %v; want in progress", state, err)
		}
	})

	t.Run("plays results files line by line, unreadable lines, cut and missing downloads", func(t *testing.T) {
		a := analysistest.New(clock)
		first := analysis.Result{CustomID: "a", Kind: analysis.ResultSucceeded, Usage: analysis.Usage{Input: 10}}
		second := analysis.Result{CustomID: "b", Kind: analysis.ResultExpired}
		a.ScriptResults("b1",
			analysistest.Download{Lines: append(analysistest.Lines(first), analysistest.UnreadableLine(), analysistest.Lines(second)[0])},
			analysistest.Download{Lines: analysistest.Lines(first, second), Cut: true, CutAfter: 1},
			analysistest.Download{Status: 500, Type: "api_error"},
			analysistest.Download{NotFound: true})
		var seen []int
		a.OnLine(func(_ context.Context, n int) { seen = append(seen, n) })
		ctx := context.Background()

		r, err := a.Results(ctx, "b1")
		if err != nil {
			t.Fatal(err)
		}
		if got, err := r.Next(); err != nil || got.CustomID != "a" || got.Usage.Input != 10 {
			t.Errorf("line 1 = %+v, %v", got, err)
		}
		if _, err := r.Next(); !errors.Is(err, analysis.ErrUnreadableLine) {
			t.Errorf("line 2 = %v, want unreadable", err)
		}
		if got, err := r.Next(); err != nil || got.Kind != analysis.ResultExpired {
			t.Errorf("line 3 = %+v, %v", got, err)
		}
		if _, err := r.Next(); !errors.Is(err, io.EOF) {
			t.Errorf("end = %v, want io.EOF", err)
		}
		_ = r.Close()
		if len(seen) != 3 {
			t.Errorf("the line hook ran for %v, want 3 lines", seen)
		}

		r, err = a.Results(ctx, "b1")
		if err != nil {
			t.Fatal(err)
		}
		if _, err := r.Next(); err != nil {
			t.Errorf("line 1 of the cut download = %v", err)
		}
		if _, err := r.Next(); !errors.Is(err, analysistest.ErrCut) || errors.Is(err, analysis.ErrUnreadableLine) {
			t.Errorf("line 2 of the cut download = %v, want ErrCut", err)
		}
		_ = r.Close()

		var query *analysis.QueryError
		if _, err := a.Results(ctx, "b1"); !errors.As(err, &query) || query.Status != 500 {
			t.Errorf("third download = %v, want a query error 500", err)
		}
		for range 2 {
			if _, err := a.Results(ctx, "b1"); !errors.Is(err, analysis.ErrResultsUnavailable) {
				t.Errorf("fourth download = %v, want ErrResultsUnavailable", err)
			}
		}
		if _, err := a.Results(ctx, "unscripted"); !errors.Is(err, analysis.ErrResultsUnavailable) {
			t.Errorf("unscripted download = %v, want ErrResultsUnavailable", err)
		}
		if a.Reads() != 6 || a.Creates() != 0 || a.Gets() != 0 {
			t.Errorf("%d reads, %d creates, %d gets; want 6, 0, 0", a.Reads(), a.Creates(), a.Gets())
		}
	})
}

const oneMessage = `{"model":"m","max_tokens":4000,"messages":[]}`

func message(ctx context.Context, a *analysistest.Analyzer, body string) (analysis.Result, error) {
	return a.Message(ctx, bytes.NewReader([]byte(body)), int64(len(body)))
}

func TestAnalyzerMessages(t *testing.T) {
	ctx := context.Background()

	t.Run("records each body, counts the calls, and plays the scripted answers in order", func(t *testing.T) {
		a := analysistest.New(nil)
		a.ScriptMessages(
			analysistest.Answered(analysis.Result{StopReason: "tool_use", Usage: analysis.Usage{Input: 10}}),
			analysistest.Rejected(400, "invalid_request_error"),
			analysistest.ServerFailure(529, "overloaded_error"),
			analysistest.Answer{NoAnswer: true},
			analysistest.Answer{Unreadable: true},
		)
		got, err := message(ctx, a, oneMessage)
		if err != nil || got.Kind != analysis.ResultSucceeded || got.StopReason != "tool_use" || got.Usage.Input != 10 {
			t.Errorf("first call = %+v, %v; want the scripted message", got, err)
		}
		var rejected *analysis.RejectedError
		if _, err := message(ctx, a, oneMessage); !errors.As(err, &rejected) || rejected.Status != 400 || rejected.Type != "invalid_request_error" {
			t.Errorf("second call = %v, want a 400 invalid_request_error", err)
		}
		var server *analysis.ServerError
		if _, err := message(ctx, a, oneMessage); !errors.As(err, &server) || server.Status != 529 {
			t.Errorf("third call = %v, want a 529", err)
		}
		if _, err := message(ctx, a, oneMessage); !errors.Is(err, analysistest.ErrLost) {
			t.Errorf("fourth call = %v, want no answer", err)
		}
		if _, err := message(ctx, a, oneMessage); !errors.Is(err, analysis.ErrUnreadableAnswer) {
			t.Errorf("fifth call = %v, want an unreadable answer", err)
		}
		if _, err := message(ctx, a, oneMessage); !errors.Is(err, analysis.ErrUnreadableAnswer) {
			t.Errorf("sixth call = %v, want the last answer again", err)
		}
		if a.Messages() != 6 || a.Calls() != 6 || len(a.MessageBodies()) != 6 || string(a.MessageBodies()[0]) != oneMessage {
			t.Errorf("messages %d, calls %d, bodies %d; want 6 each, the bodies kept", a.Messages(), a.Calls(), len(a.MessageBodies()))
		}
	})

	t.Run("answers no answer without a script, and refuses a body that is not JSON or of another size", func(t *testing.T) {
		a := analysistest.New(nil)
		if _, err := message(ctx, a, oneMessage); !errors.Is(err, analysistest.ErrLost) {
			t.Errorf("unscripted call = %v, want no answer", err)
		}
		if _, err := message(ctx, a, "not json"); err == nil {
			t.Error("a body that is not JSON was answered")
		}
		if _, err := a.Message(ctx, bytes.NewReader([]byte(oneMessage)), int64(len(oneMessage)+1)); err == nil {
			t.Error("a body of another size was answered")
		}
	})

	t.Run("holds a call until it is released", func(t *testing.T) {
		a := analysistest.New(nil)
		a.ScriptMessages(analysistest.Answered(analysis.Result{StopReason: "tool_use"}))
		started, release := a.HoldMessages()
		done := make(chan error, 1)
		go func() {
			_, err := message(ctx, a, oneMessage)
			done <- err
		}()
		<-started
		select {
		case err := <-done:
			t.Fatalf("the held call returned %v before its release", err)
		default:
		}
		release()
		if err := <-done; err != nil {
			t.Errorf("released call = %v, want the message", err)
		}
	})

	t.Run("a held call ends with its context", func(t *testing.T) {
		a := analysistest.New(nil)
		a.ScriptMessages(analysistest.Answered(analysis.Result{StopReason: "tool_use"}))
		started, release := a.HoldMessages()
		defer release()
		callCtx, cancel := context.WithCancel(ctx)
		done := make(chan error, 1)
		go func() {
			_, err := message(callCtx, a, oneMessage)
			done <- err
		}()
		<-started
		cancel()
		if err := <-done; !errors.Is(err, context.Canceled) {
			t.Errorf("cancelled call = %v, want context.Canceled", err)
		}
	})

	t.Run("runs the hook of a call once its body is recorded, with the rank of the call", func(t *testing.T) {
		a := analysistest.New(nil)
		a.ScriptMessages(analysistest.Answered(analysis.Result{StopReason: "tool_use"}))
		var ranks []int
		a.OnMessage(func(_ context.Context, n int) {
			if a.Messages() != n+1 {
				t.Errorf("%d bodies at call %d", a.Messages(), n)
			}
			ranks = append(ranks, n)
		})
		for range 2 {
			if _, err := message(ctx, a, oneMessage); err != nil {
				t.Fatal(err)
			}
		}
		if len(ranks) != 2 || ranks[0] != 0 || ranks[1] != 1 {
			t.Errorf("ranks %v, want 0 and 1", ranks)
		}
	})
}

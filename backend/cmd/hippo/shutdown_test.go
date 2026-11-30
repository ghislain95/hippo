package main

import (
	"context"
	"net"
	"net/http"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/httpapi"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestShutdownDuringImmediateAnalysis is the scenario « A stop during the call writes nothing »
// through the wiring of main (analyze-and-retry task 6.5): the server built by newServer aborts
// the analysis when its shutdown starts, so the stop does not wait for the answer.
func TestShutdownDuringImmediateAnalysis(t *testing.T) {
	t.Run("A stop during the call writes nothing", func(t *testing.T) {
		e := newAnalysisEnv(t)
		id := e.waiting(t)
		e.ai.ScriptMessages(analysistest.Answered(e.validResult(t, id)))
		started, release := e.ai.HoldMessages()
		t.Cleanup(release)
		before, err := e.st.Item(context.Background(), e.userID, id)
		if err != nil {
			t.Fatal(err)
		}
		pass, stop := e.startPass(t)
		const token = "test-token-of-the-shutdown-test-0123"
		server := newServer("127.0.0.1:0", httpapi.NewServer(httpapi.Options{
			Store: e.st, Auth: auth.NewSingleUser(e.userID, auth.HashToken(token)), Items: e.st, Analyses: pass,
			Logger: e.opts.Logger, Version: "test",
		}), pass)
		listener, err := (&net.ListenConfig{}).Listen(context.Background(), "tcp", server.Addr)
		if err != nil {
			t.Fatal(err)
		}
		go func() { _ = server.Serve(listener) }()

		status := make(chan int, 1)
		go func() {
			req, err := http.NewRequestWithContext(context.Background(), http.MethodPost,
				"http://"+listener.Addr().String()+"/api/items/"+id+"/analyze", nil)
			if err != nil {
				status <- 0
				return
			}
			req.Header.Set("Authorization", "Bearer "+token)
			resp, err := (&http.Client{}).Do(req)
			if err != nil {
				status <- 0
				return
			}
			_ = resp.Body.Close()
			status <- resp.StatusCode
		}()
		receive(t, started, "the direct call")

		begin := time.Now()
		ctx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
		defer cancel()
		if err := server.Shutdown(ctx); err != nil {
			t.Fatalf("Shutdown: %v", err)
		}
		if elapsed := time.Since(begin); elapsed >= shutdownTimeout/2 {
			t.Errorf("the shutdown took %v, want it not to wait for the answer", elapsed)
		}
		if got := <-status; got != http.StatusServiceUnavailable {
			t.Errorf("the analysis answered %d, want 503", got)
		}
		stop()
		after, err := e.st.Item(context.Background(), e.userID, id)
		if err != nil {
			t.Fatal(err)
		}
		if after.Status != "extracted" || after.ChangeSeq != before.ChangeSeq {
			t.Errorf("item %s, seq %d → %d; want unchanged", after.Status, before.ChangeSeq, after.ChangeSeq)
		}
		if calls := storetest.AnalysisCalls(t, e.path, e.userID); len(calls) != 0 {
			t.Errorf("%d costs recorded, want none", len(calls))
		}
	})
}

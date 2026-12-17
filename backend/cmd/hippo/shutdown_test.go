package main

import (
	"context"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/httpapi"
	"github.com/ghislain95/hippo/backend/internal/news"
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
		status, stop := e.shutDownDuring(t, id, started)
		if status != http.StatusServiceUnavailable {
			t.Errorf("the analysis answered %d, want 503", status)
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

// shutDownDuring serves the API as main does, asks for the immediate analysis of id, and shuts the
// server down once started tells that a direct call waits for its answer. It checks that the
// shutdown does not wait for that answer, and returns the status of the analysis and the stop of
// the analysis.
func (e *analysisEnv) shutDownDuring(t *testing.T, id string, started <-chan struct{}) (int, func()) {
	t.Helper()
	pass, stop := e.startPass(t)
	e.follow.Wait(t) // the start-up follow-up has run: it would answer « analysis busy »
	const token = "test-token-of-the-shutdown-test-0123"
	server := newServer("127.0.0.1:0", httpapi.NewServer(httpapi.Options{
		Store: e.st, Auth: auth.NewSingleUser(e.userID, auth.HashToken(token)), Analyses: pass,
		Logger: e.opts.Logger, Version: "test",
	}), pass.Abort)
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
	return <-status, stop
}

// TestShutdownDuringSearch is the same for the search of a feed (news-sources design D7): the server
// built by newServer ends it when its shutdown starts.
func TestShutdownDuringSearch(t *testing.T) {
	t.Run("a stop does not wait for a site that never answers", func(t *testing.T) {
		st := storetest.Open(t)
		userID, err := st.EnsureSingleUser(t.Context(), auth.HashToken(testToken))
		if err != nil {
			t.Fatal(err)
		}
		asked := make(chan struct{}, 1)
		site := httptest.NewServer(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
			asked <- struct{}{}
			<-r.Context().Done()
		}))
		t.Cleanup(site.Close)
		// Without the abort, the search would last an hour: the limit below only keeps the test from
		// hanging.
		finder := extraction.NewFeedFinder(extraction.FeedFinderOptions{
			Policy: func(netip.AddrPort) bool { return true }, Version: "test", Timeout: time.Hour, RequestTimeout: time.Hour,
		})
		logger := slog.New(slog.DiscardHandler)
		server := newServer("127.0.0.1:0", httpapi.NewServer(httpapi.Options{
			Store: st, Auth: auth.NewSingleUser(userID, auth.HashToken(testToken)), Logger: logger, Version: "test",
			Watch: news.NewChoices(news.ChoicesOptions{Store: st, Finder: finder, Catalogue: news.DefaultCatalogue(), Location: time.UTC, Now: time.Now, Logger: logger}),
		}), finder.Abort)
		listener, err := (&net.ListenConfig{}).Listen(t.Context(), "tcp", server.Addr)
		if err != nil {
			t.Fatal(err)
		}
		go func() { _ = server.Serve(listener) }()
		status := make(chan int, 1)
		go func() {
			defer close(status)
			code, _ := sendToService(t, map[string]string{"HTTP_ADDR": listener.Addr().String()}, http.MethodPost, "/api/news/feeds/lookup", `{"address": "`+site.URL+`"}`)
			status <- code
		}()
		<-asked
		ctx, cancel := context.WithTimeout(t.Context(), shutdownTimeout)
		defer cancel()
		if err := server.Shutdown(ctx); err != nil {
			t.Fatalf("Shutdown: %v", err)
		}
		if code := <-status; code != http.StatusServiceUnavailable {
			t.Errorf("the search answered %d, want 503", code)
		}
	})
}

// The stops during a second pass (haiku-5-5 task 7.3, RG-39), through the wiring of main: the
// content holds two figures that the fiche of validResult lacks.
func TestShutdownDuringSecondPass(t *testing.T) {
	const content = "Le lot de 20 donne 7900 jobs par seconde."
	wantFirst := func(t *testing.T, e *analysisEnv, id string, costs int) {
		t.Helper()
		item, err := e.st.Item(context.Background(), e.userID, id)
		if err != nil {
			t.Fatal(err)
		}
		if item.Status != "analyzed" || item.Attempts != 0 || !strings.Contains(string(item.FicheJSON), "Une astuce fictive.") {
			t.Errorf("item %s, %d attempts, fiche %s; want analyzed with its first fiche", item.Status, item.Attempts, item.FicheJSON)
		}
		if calls := storetest.AnalysisCalls(t, e.path, e.userID); len(calls) != costs {
			t.Errorf("%d costs recorded, want %d", len(calls), costs)
		}
	}

	t.Run("A stop during the second pass keeps the first fiche", func(t *testing.T) {
		e := newAnalysisEnv(t)
		id := e.waitingWith(t, content)
		e.ai.ScriptMessages(analysistest.Answered(e.validResult(t, id)))
		started := make(chan struct{}, 1)
		e.ai.OnMessage(func(_ context.Context, n int) {
			if n == 0 {
				_, release := e.ai.HoldMessages() // the next call
				t.Cleanup(release)
				return
			}
			started <- struct{}{}
		})
		status, stop := e.shutDownDuring(t, id, started)
		if status != http.StatusOK {
			t.Errorf("the analysis answered %d, want 200 with the first fiche", status)
		}
		stop()
		wantFirst(t, e, id, 1)
		if e.ai.Messages() != 2 {
			t.Errorf("%d direct calls, want 2", e.ai.Messages())
		}
	})

	t.Run("A stop during the second passes leaves the first fiches", func(t *testing.T) {
		e := newAnalysisEnv(t)
		id := e.waitingWith(t, content)
		anthropicID := e.inProgress(t, id)
		e.ai.ScriptStates(anthropicID, analysistest.Ended(e.clock.Now()))
		e.ai.ScriptResults(anthropicID, analysistest.Download{Lines: analysistest.Lines(e.validResult(t, id))})
		started, release := e.ai.HoldMessages()
		t.Cleanup(release)
		stop := e.start(t) // the start-up follow-up reads the batch
		receive(t, started, "the second call")
		begin := time.Now()
		stop()
		if elapsed := time.Since(begin); elapsed >= shutdownTimeout/2 {
			t.Errorf("the stop took %v, want it not to wait for the answer", elapsed)
		}
		wantFirst(t, e, id, 0)

		stop = e.start(t)
		e.follow.Wait(t) // the start-up follow-up has run
		stop()
		wantFirst(t, e, id, 0)
		if e.ai.Messages() != 1 {
			t.Errorf("%d direct calls, want none after the start", e.ai.Messages())
		}
	})
}

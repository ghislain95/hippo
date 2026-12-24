package httpapi_test

import (
	"bytes"
	"context"
	"crypto/tls"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
)

// resolveTo resolves every host to one server, so that no test touches the network.
type resolveTo netip.AddrPort

func (r resolveTo) Resolve(context.Context, string, uint16) ([]netip.AddrPort, error) {
	return []netip.AddrPort{netip.AddrPort(r)}, nil
}

// extractAll runs the real extraction worker over the items queued in f, its pages served by
// pages under hosts, until its first pass ends.
func (f fixture) extractAll(t *testing.T, pages http.Handler, hosts ...string) {
	t.Helper()
	w := f.startWorker(t, f.covers(), pages, hosts...)
	defer w.stop()
	w.pass(t)
}

// runningWorker is the real extraction worker of a fixture, asked for one thing at a time.
type runningWorker struct {
	*extraction.Worker
	waiting <-chan struct{} // it has nothing to do
	stop    func()          // and waits for its end
}

// pass extracts the queued items.
func (w *runningWorker) pass(t *testing.T) {
	t.Helper()
	w.Wake()
	w.settled(t)
}

// night makes the covers of the items already there.
func (w *runningWorker) night(t *testing.T) {
	t.Helper()
	w.CatchUp()
	w.settled(t)
}

// settled waits until the worker has nothing to do.
func (w *runningWorker) settled(t *testing.T) {
	t.Helper()
	select {
	case <-w.waiting:
	case <-time.After(30 * time.Second):
		t.Fatal("the extraction did not end")
	}
}

// startWorker starts the real extraction worker of f, its pages served by pages under hosts; covers is nil
// before the covers.
func (f fixture) startWorker(t *testing.T, covers *extraction.CoverOptions, pages http.Handler, hosts ...string) *runningWorker {
	t.Helper()
	cert, roots := pagestest.Certificate(t, hosts...)
	server := httptest.NewUnstartedServer(pages)
	server.TLS = &tls.Config{Certificates: []tls.Certificate{cert}, MinVersion: tls.VersionTLS12}
	server.StartTLS()
	tmp, _, err := extraction.OpenTempDir(filepath.Join(t.TempDir(), "extraction"))
	if err != nil {
		t.Fatal(err)
	}

	// The worker asks for its next timer each time it starts waiting: before the pass, then after.
	waiting := make(chan struct{})
	ctx, stop := context.WithCancel(context.Background())
	worker := extraction.NewWorker(extraction.Options{
		Store: f.store, Policy: func(netip.AddrPort) bool { return true }, RootCAs: roots,
		Resolver: resolveTo(server.Listener.Addr().(*net.TCPAddr).AddrPort()),
		Logger:   slog.New(slog.NewJSONHandler(f.logs, nil)), Version: "test",
		ReaderCommand: []string{os.Args[0], extraction.ChildCommand}, TempDir: tmp,
		Covers: covers,
		After: func(d time.Duration) <-chan time.Time {
			if d == extraction.CoverPause {
				over := make(chan time.Time, 1)
				over <- time.Now()
				return over
			}
			select {
			case waiting <- struct{}{}:
			case <-ctx.Done():
			}
			return nil
		},
	})
	done := make(chan struct{})
	go func() {
		defer close(done)
		worker.Run(ctx)
	}()
	w := &runningWorker{Worker: worker, waiting: waiting, stop: sync.OnceFunc(func() {
		stop()
		<-done
		_ = tmp.Close()
		server.Close()
	})}
	t.Cleanup(w.stop) // when the test fails
	w.settled(t)
	return w
}

// TestPrivateReel follows openspec/changes/reel-caption/specs/item-extraction/spec.md (« A private
// reel is read and never sent to the AI »), from the capture to the AI service: the real API,
// extraction worker, nightly pass and immediate analysis.
func TestPrivateReel(t *testing.T) {
	t.Parallel()
	t.Run("A private reel keeps its caption on the NAS", func(t *testing.T) {
		f := newAnalysisFixture(t)
		const (
			reelID   = "EEEEEEEEEE5"
			title    = "Heron lantern at the window"
			sentence = "the velvet kayak sleeps under seven maps"
			article  = "ferrets index the quiet database"
		)
		caption := title + "\n\nAnd then " + sentence + ".\n#heronlantern"
		pages := http.NewServeMux()
		serve := func(pattern string, body []byte) {
			pages.HandleFunc(pattern, func(rw http.ResponseWriter, _ *http.Request) {
				rw.Header().Set("Content-Type", "text/html; charset=utf-8")
				_, _ = rw.Write(body)
			})
		}
		serve("www.instagram.com/reel/"+reelID+"/embed/captioned/", pagestest.ReelPage(pagestest.Reel{ID: reelID, Caption: caption, Seconds: 64.2}))
		serve("blog.example.com/post", pagestest.Article("A public article", string(bytes.Repeat([]byte(article+". "), 20))))

		_, reel := capturedItem(t, f.capture(t, testToken,
			`{"url": "https://www.instagram.com/secret.user/reel/`+reelID+`/?abcd=x1", "is_private": true}`), http.StatusCreated)
		_, public := capturedItem(t, f.capture(t, testToken, `{"url": "https://blog.example.com/post"}`), http.StatusCreated)
		f.extractAll(t, pages, "www.instagram.com", "blog.example.com")

		id, _ := reel["id"].(string)
		publicID, _ := public["id"].(string)
		item := f.storedItem(t, f.userID, id)
		sources, err := f.store.ItemSource(context.Background(), f.userID, id)
		content := sources.Content
		if err != nil {
			t.Fatal(err)
		}
		if item.Status != "extracted" || item.Title != title || !item.IsPrivate || content == nil || *content != caption {
			t.Fatalf("reel: status %q, title %q, private %v, content %v; want it extracted with its caption", item.Status, item.Title, item.IsPrivate, content)
		}

		f.ai.ScriptMessages(f.validAnswer(t, newTipFiche)) // an immediate analysis would be answered
		if err := f.pass.Run(context.Background()); err != nil {
			t.Fatalf("Run: %v", err)
		}
		assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemPrivateItem)

		// Every byte the service received, of the batches and of the direct calls.
		sent := f.ai.MessageBodies()
		for _, body := range f.ai.Bodies() {
			sent = append(sent, body.Raw)
		}
		received := bytes.Join(sent, []byte("\n"))
		for _, want := range []string{publicID, article, "https://blog.example.com/post"} {
			if !bytes.Contains(received, []byte(want)) {
				t.Errorf("the service did not receive %q of the public link: the test proves nothing", want)
			}
		}
		for _, secret := range []string{reelID, id, "instagram.com", "secret.user", "abcd=x1", title, "heronlantern", sentence} {
			if bytes.Contains(received, []byte(secret)) {
				t.Errorf("the service received %q of the private reel", secret)
			}
		}
		if f.ai.Messages() != 0 {
			t.Errorf("%d direct calls, want none", f.ai.Messages())
		}
	})
}

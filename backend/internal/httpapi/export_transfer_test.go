package httpapi_test

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The transfer scenarios of GET /api/export (markdown-export): failures, deadlines, a client
// that goes away, deletions during the export, HEAD, concurrency, the AI, the logs and the
// token. The deadline scenarios run on a server whose timeouts are shorter than the transfer
// and whose connections have small socket buffers (serverSetup), with a client whose receive
// buffer is small too: a client that stops reading blocks the server's writes after a few
// kilobytes, whatever the machine. The server's timeouts are 50 ms, the idle time and the
// maximum a second or more, so that a loaded machine never reaches them by accident; their
// client reads at a steady pace, the scenario itself; every other wait is on a condition.

// transferTimeouts are the server's ReadTimeout and WriteTimeout in the deadline scenarios.
const transferTimeouts = 50 * time.Millisecond

// Pace of a slow but steady client: chunkSize bytes every chunkPause.
const (
	chunkSize  = 16 << 10
	chunkPause = 5 * time.Millisecond
)

// waitUntil polls cond, bounded: a wait on a condition, never a sleep that hopes.
func waitUntil(t *testing.T, cond func() bool, what string) {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	for !cond() {
		if time.Now().After(deadline) {
			t.Fatalf("%s never happened", what)
		}
		time.Sleep(5 * time.Millisecond)
	}
}

// logLines decodes the log lines whose msg is msg.
func (f fixture) logLines(t *testing.T, msg string) []map[string]any {
	t.Helper()
	var lines []map[string]any
	for line := range strings.SplitSeq(strings.TrimSpace(f.logs.String()), "\n") {
		var entry map[string]any
		if line == "" || json.Unmarshal([]byte(line), &entry) != nil {
			continue
		}
		if entry["msg"] == msg {
			lines = append(lines, entry)
		}
	}
	return lines
}

// abortLine waits for the export aborted line and returns it.
func (f fixture) abortLine(t *testing.T) map[string]any {
	t.Helper()
	waitUntil(t, func() bool { return len(f.logLines(t, "export aborted")) > 0 }, "the export aborted line")
	return f.logLines(t, "export aborted")[0]
}

// requestID is the request id of a log line, "" when it has none.
func requestID(line map[string]any) string {
	id, _ := line["request_id"].(string)
	return id
}

// wantNoExportLine checks that no line of the export was logged.
func (f fixture) wantNoExportLine(t *testing.T) {
	t.Helper()
	for _, msg := range []string{"export finished", "export aborted"} {
		if lines := f.logLines(t, msg); len(lines) != 0 {
			t.Errorf("logged %v", lines)
		}
	}
}

// smallClient is a client whose connections have a small receive buffer.
func smallClient(t *testing.T) *http.Client {
	t.Helper()
	transport := &http.Transport{
		DialContext: func(ctx context.Context, network, addr string) (net.Conn, error) {
			conn, err := (&net.Dialer{}).DialContext(ctx, network, addr)
			if err != nil {
				return nil, err
			}
			if tcp, ok := conn.(*net.TCPConn); ok {
				if err := tcp.SetReadBuffer(smallSocketBuffer); err != nil {
					return nil, errors.Join(err, conn.Close())
				}
			}
			return conn, nil
		},
	}
	t.Cleanup(transport.CloseIdleConnections)
	return &http.Client{Transport: transport}
}

// startExport sends GET /api/export for the owner through client, checks the 200 and returns
// the response, its body not read yet.
func (f fixture) startExport(t *testing.T, client *http.Client) *http.Response {
	t.Helper()
	req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, f.server.URL+"/api/export", nil)
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Authorization", "Bearer "+testToken)
	resp, err := client.Do(req)
	if err != nil {
		t.Fatalf("GET /api/export: %v", err)
	}
	t.Cleanup(func() { _ = resp.Body.Close() })
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status %d, want 200", resp.StatusCode)
	}
	return resp
}

// readPaced reads body chunkSize bytes every chunkPause, until its end or an error.
func readPaced(body io.Reader) ([]byte, error) {
	var out bytes.Buffer
	chunk := make([]byte, chunkSize)
	ticker := time.NewTicker(chunkPause)
	defer ticker.Stop()
	for {
		n, err := body.Read(chunk)
		out.Write(chunk[:n])
		if errors.Is(err, io.EOF) {
			return out.Bytes(), nil
		}
		if err != nil {
			return out.Bytes(), err
		}
		<-ticker.C
	}
}

// bigImages seeds n image items of 128 KiB each, an archive larger than the network buffers.
func (f fixture) bigImages(t *testing.T, n int) []seeded {
	t.Helper()
	items := make([]seeded, n)
	for i := range items {
		data := bytes.Repeat([]byte{byte(i + 1)}, 128<<10)
		items[i] = f.seed(t, f.userID, seed{kind: "image", title: fmt.Sprintf("Grande image %d", i), image: &seedImage{"image/png", "png", data}})
	}
	return items
}

// unreadable puts a folder in place of the image file of item: opening it works, reading it
// fails.
func (f fixture) unreadable(t *testing.T, item seeded) {
	t.Helper()
	file := filepath.Join(f.assetsDir, f.userID, item.assetID+".png")
	if err := os.Remove(file); err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(file, 0o750); err != nil {
		t.Fatal(err)
	}
}

// filesUnder lists every file under dir with its size, folders included.
func filesUnder(t *testing.T, dir string, sizes bool) []string {
	t.Helper()
	var found []string
	err := filepath.WalkDir(dir, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		rel, err := filepath.Rel(dir, path)
		if err != nil {
			return err
		}
		if !sizes || entry.IsDir() {
			found = append(found, rel)
			return nil
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		found = append(found, fmt.Sprintf("%s %d %s", rel, info.Size(), info.ModTime()))
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	return found
}

// pauseAfterFirstPage makes the next export of f wait once its first page is read: paused
// receives the ids of that page, and resume lets the export go on.
func (f fixture) pauseAfterFirstPage(t *testing.T) (paused <-chan []string, resume func()) {
	t.Helper()
	pages := make(chan []string, 1)
	resumed := make(chan struct{})
	var first, closing sync.Once
	f.exportHook.set(func(ids []string) {
		isFirst := false
		first.Do(func() { isFirst = true })
		if !isFirst {
			return
		}
		pages <- ids
		select {
		case <-resumed:
		case <-time.After(10 * time.Second): // the test failed; the export goes on
		}
	})
	resume = func() { closing.Do(func() { close(resumed) }) }
	t.Cleanup(resume)
	return pages, resume
}

func receivePage(t *testing.T, paused <-chan []string) []string {
	t.Helper()
	select {
	case ids := <-paused:
		return ids
	case <-time.After(10 * time.Second):
		t.Fatal("the export never paused after its first page")
		return nil
	}
}

// markedItems seeds items whose title, URL, notes, annotations, fiche, category, type, tags and
// image all hold marker, and returns the image item.
func (f fixture) markedItems(t *testing.T, marker string) (items []seeded, image seeded) {
	t.Helper()
	category := f.rootCategory(t, f.userID, "Catégorie "+marker, "active")
	fiche := exampleFiche(t, "generic")
	fiche["summary"] = "Résumé " + marker
	link := f.seed(t, f.userID, seed{
		title: "Titre " + marker, url: "https://example.com/" + marker, note: ptrTo("Note " + marker), category: &category,
		analysed: true, typeKey: "generic", fiche: jsonOf(t, fiche), annotations: ptrTo("Annotations " + marker),
	})
	f.tag(t, f.userID, "tag-"+marker, link.id)
	other := f.seed(t, f.userID, seed{title: "Autre " + marker, note: ptrTo(marker)})
	storetest.AddProposedType(t, f.dbPath, f.userID, other.id, storetest.NewProposedType{
		Key: marker + "_type", Name: "Type " + marker, Reason: "Raison " + marker,
	})
	image = f.seed(t, f.userID, seed{kind: "image", title: "Image " + marker, note: ptrTo(marker), image: pngImage("png " + marker)})
	return []seeded{link, other, image}, image
}

func (f fixture) wantNoMarkerLogged(t *testing.T, marker string) {
	t.Helper()
	for line := range strings.SplitSeq(f.logs.String(), "\n") {
		if strings.Contains(line, marker) {
			t.Errorf("a log line holds item content: %s", line)
		}
	}
}

func TestExportTransfer(t *testing.T) {
	t.Parallel()
	t.Run("The archive is never stored", func(t *testing.T) {
		t.Run("Nothing is written to the data directory", func(t *testing.T) {
			f := newExportFixture(t)
			f.seed(t, f.userID, seed{title: "Un lien", note: ptrTo("Une note")})
			f.seed(t, f.userID, seed{kind: "image", title: "Une image", image: pngImage("png bytes")})
			f.seed(t, f.userID, seed{kind: "image", title: "Une photo", image: jpegImage("jpeg bytes")})
			dataDir := filepath.Dir(f.dbPath)
			data, assets := filesUnder(t, dataDir, false), filesUnder(t, f.assetsDir, true)
			if a := f.export(t); len(a.markdown()) != 3 {
				t.Fatalf("Markdown files = %v, want 3", a.markdown())
			}
			if after := filesUnder(t, dataDir, false); !slices.Equal(after, data) {
				t.Errorf("the data directory changed:\nbefore %v\nafter  %v", data, after)
			}
			if after := filesUnder(t, f.assetsDir, true); !slices.Equal(after, assets) {
				t.Errorf("the assets directory changed:\nbefore %v\nafter  %v", assets, after)
			}
		})
	})

	t.Run("A failure before the archive starts answers 500", func(t *testing.T) {
		t.Run("An unreadable database answers 500", func(t *testing.T) {
			f := newExportFixture(t)
			f.seed(t, f.userID, seed{title: "Un lien"})
			if err := f.store.Close(); err != nil {
				t.Fatalf("Close: %v", err)
			}
			if problem := assertProblem(t, f.get(t, "/api/export", testToken), http.StatusInternalServerError); problem.Type != blankType {
				t.Errorf("type = %q, want about:blank", problem.Type)
			}
		})
	})

	t.Run("A failure during the transfer aborts it", func(t *testing.T) {
		t.Run("An unreadable image aborts the transfer", func(t *testing.T) {
			f := newExportFixture(t)
			f.seed(t, f.userID, seed{title: "Premier"})
			f.seed(t, f.userID, seed{title: "Deuxième"})
			image := f.seed(t, f.userID, seed{kind: "image", title: "Illisible", image: pngImage("png")})
			f.seed(t, f.userID, seed{title: "Quatrième"})
			f.unreadable(t, image)
			resp := f.get(t, "/api/export", testToken)
			if resp.StatusCode != http.StatusOK {
				t.Fatalf("status %d, want 200", resp.StatusCode)
			}
			raw, err := io.ReadAll(resp.Body)
			if err == nil {
				t.Errorf("reading the body ended cleanly after %d bytes, want a transfer error", len(raw))
			}
			if _, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw))); err == nil {
				t.Errorf("the %d bytes received open as a zip archive", len(raw))
			}
			if line := f.abortLine(t); line["reason"] != "failed" || line["level"] != "ERROR" {
				t.Errorf("abort line %v, want the reason failed at error", line)
			}
			for _, msg := range []string{"handler failed", "handler panicked"} {
				if lines := f.logLines(t, msg); len(lines) != 0 {
					t.Errorf("logged %v", lines)
				}
			}
		})
	})

	t.Run("A transfer lasts as long as bytes flow", func(t *testing.T) {
		t.Run("A slow client gets the whole archive", func(t *testing.T) {
			// An idle time far above the client's pause: only the server's own timeouts could cut it.
			f := newExportFixture(t, serverSetup{timeouts: transferTimeouts, smallBuffers: true, exportIdle: time.Second})
			images := f.bigImages(t, 12)
			start := time.Now()
			raw, err := readPaced(f.startExport(t, smallClient(t)).Body)
			if err != nil {
				t.Fatalf("the transfer failed after %d bytes: %v", len(raw), err)
			}
			if elapsed := time.Since(start); elapsed < 4*transferTimeouts {
				t.Fatalf("the transfer took %v, not longer than the server's timeouts: it proves nothing", elapsed)
			}
			a := openArchive(t, raw)
			if got := len(a.markdown()); got != len(images) {
				t.Errorf("%d Markdown files, want %d", got, len(images))
			}
			if lines := f.logLines(t, "export finished"); len(lines) != 1 {
				t.Errorf("export finished lines %v, want one", lines)
			}
		})

		t.Run("A stalled client is aborted", func(t *testing.T) {
			// The client stops reading for good: an idle time of a second also covers Prepare and
			// the headers on a loaded machine, and the abort is still certain.
			f := newExportFixture(t, serverSetup{timeouts: transferTimeouts, smallBuffers: true, exportIdle: time.Second})
			f.bigImages(t, 12)
			resp := f.startExport(t, smallClient(t))
			if _, err := io.ReadFull(resp.Body, make([]byte, 1024)); err != nil {
				t.Fatalf("read the first bytes: %v", err)
			}
			if line := f.abortLine(t); line["reason"] != "write_timeout" || line["level"] != "WARN" {
				t.Errorf("abort line %v, want the reason write_timeout at warn", line)
			}
		})

		t.Run("A transfer longer than the maximum is aborted", func(t *testing.T) {
			const maxDuration = time.Second
			f := newExportFixture(t, serverSetup{
				timeouts: transferTimeouts, smallBuffers: true, exportIdle: 5 * time.Second, exportMax: maxDuration,
			})
			f.bigImages(t, 4)
			// The export holds after its first page, its 200 sent, until the maximum has passed:
			// whatever the load, Prepare and the headers are done within it, and the transfer
			// outlasts it.
			paused, resume := f.pauseAfterFirstPage(t)
			resp := f.startExport(t, smallClient(t))
			started := time.Now() // after the server's start: the maximum has passed once this has
			receivePage(t, paused)
			waitUntil(t, func() bool { return time.Since(started) > maxDuration }, "the maximum duration")
			resume()
			if raw, err := readPaced(resp.Body); err == nil {
				t.Errorf("the transfer ended cleanly after %d bytes, want it aborted", len(raw))
			}
			if line := f.abortLine(t); line["reason"] != "max_duration" || line["level"] != "WARN" {
				t.Errorf("abort line %v, want the reason max_duration at warn", line)
			}
		})
	})

	t.Run("A client that goes away stops the export", func(t *testing.T) {
		t.Run("A client that goes away stops the export", func(t *testing.T) {
			f := newExportFixture(t, serverSetup{smallBuffers: true})
			images := f.bigImages(t, 8)
			resp := f.startExport(t, smallClient(t))
			if _, err := io.ReadFull(resp.Body, make([]byte, 1024)); err != nil {
				t.Fatalf("read the first bytes: %v", err)
			}
			if err := resp.Body.Close(); err != nil {
				t.Fatal(err)
			}
			line := f.abortLine(t)
			if line["reason"] != "client_gone" || line["level"] != "INFO" {
				t.Errorf("abort line %v, want the reason client_gone at info", line)
			}
			opened := f.exportFiles.opens.Load()
			if written, _ := line["images"].(float64); opened >= int64(len(images)) || int(written) >= len(images) {
				t.Errorf("%d image files opened, %v written, of %d: the export did not stop", opened, line["images"], len(images))
			}
			// The line is written once the export has returned: nothing reads any more.
			if again := f.exportFiles.opens.Load(); again != opened {
				t.Errorf("%d image files opened after the abort, want %d", again, opened)
			}
		})
	})

	t.Run("An item deleted during the export is left out", func(t *testing.T) {
		t.Run("An item deleted before its page is read is left out", func(t *testing.T) {
			f := newExportFixture(t)
			first := f.seed(t, f.userID, seed{title: "Premier"})
			f.seed(t, f.userID, seed{title: "Deuxième"})
			f.seed(t, f.userID, seed{title: "Troisième"})
			later := f.seed(t, f.userID, seed{kind: "image", title: "Supprimé plus tard", image: pngImage("png")})
			paused, resume := f.pauseAfterFirstPage(t)
			resp := f.get(t, "/api/export", testToken)
			if ids := receivePage(t, paused); ids[0] != first.id || slices.Contains(ids, later.id) {
				t.Fatalf("first page %v, want it without the deleted item", ids)
			}
			f.deleted(t, later.id)
			resume()
			raw, err := io.ReadAll(resp.Body)
			if err != nil {
				t.Fatal(err)
			}
			a := openArchive(t, raw)
			if a.hasItem(t, later.id) || len(a.holding(t, later.assetID)) != 0 || len(a.markdown()) != 3 {
				t.Errorf("entries %v, want the three other items only", a.names())
			}
		})

		t.Run("An image item deleted after its page is read is left out", func(t *testing.T) {
			f := newExportFixture(t)
			image := f.seed(t, f.userID, seed{kind: "image", title: "Supprimée", image: pngImage("png")})
			f.seed(t, f.userID, seed{title: "Deuxième"})
			f.seed(t, f.userID, seed{title: "Troisième"})
			paused, resume := f.pauseAfterFirstPage(t)
			resp := f.get(t, "/api/export", testToken)
			if ids := receivePage(t, paused); !slices.Contains(ids, image.id) {
				t.Fatalf("first page %v, want the image item", ids)
			}
			f.deleted(t, image.id)
			resume()
			raw, err := io.ReadAll(resp.Body)
			if err != nil {
				t.Fatal(err)
			}
			a := openArchive(t, raw)
			if a.hasItem(t, image.id) || len(a.holding(t, image.assetID)) != 0 || len(a.markdown()) != 2 {
				t.Errorf("entries %v, want the two other items only", a.names())
			}
		})

		t.Run("A link deleted after its page is read is exported as read", func(t *testing.T) {
			f := newExportFixture(t)
			link := f.seed(t, f.userID, seed{title: "Lien supprimé", note: ptrTo("Sa note")})
			f.seed(t, f.userID, seed{title: "Deuxième"})
			paused, resume := f.pauseAfterFirstPage(t)
			resp := f.get(t, "/api/export", testToken)
			if ids := receivePage(t, paused); !slices.Contains(ids, link.id) {
				t.Fatalf("first page %v, want the link", ids)
			}
			f.deleted(t, link.id)
			resume()
			raw, err := io.ReadAll(resp.Body)
			if err != nil {
				t.Fatal(err)
			}
			_, body := openArchive(t, raw).fileOf(t, link.id)
			wantContains(t, body, "\n# Lien supprimé\n", "\n## Note de capture\n\nSa note\n")
		})
	})

	t.Run("A live item's missing image does not stop the export", func(t *testing.T) {
		t.Run("A live item with a missing image file is exported with a notice", func(t *testing.T) {
			f := newExportFixture(t)
			image := f.seed(t, f.userID, seed{kind: "image", title: "Image perdue", image: pngImage("png")})
			f.seed(t, f.userID, seed{title: "Un lien"})
			if err := os.Remove(filepath.Join(f.assetsDir, f.userID, image.assetID+".png")); err != nil {
				t.Fatal(err)
			}
			a := f.export(t)
			_, body := a.fileOf(t, image.id)
			wantContains(t, body, "\n# Image perdue\n\nImage introuvable sur le serveur.\n")
			if found := a.holding(t, image.assetID); len(found) != 0 || len(a.markdown()) != 2 {
				t.Errorf("entries %v, want both items and no entry of the missing image", a.names())
			}
			lines := f.logLines(t, "export image missing")
			if len(lines) != 1 || lines[0]["item_id"] != image.id || lines[0]["asset_id"] != image.assetID || lines[0]["level"] != "WARN" {
				t.Errorf("warnings %v, want one naming the item and the image", lines)
			}
		})
	})

	t.Run("HEAD builds nothing", func(t *testing.T) {
		t.Run("HEAD answers the headers only", func(t *testing.T) {
			f := newExportFixture(t)
			f.seed(t, f.userID, seed{title: "Un lien"})
			f.unreadable(t, f.seed(t, f.userID, seed{kind: "image", title: "Illisible", image: pngImage("png")}))
			resp := f.do(t, http.MethodHead, "/api/export", testToken, "", "")
			raw, err := io.ReadAll(resp.Body)
			if err != nil || resp.StatusCode != http.StatusOK || len(raw) != 0 {
				t.Fatalf("HEAD: status %d, %d bytes, %v; want 200 without body", resp.StatusCode, len(raw), err)
			}
			for header, want := range map[string]string{
				"Content-Type": "application/zip", "Cache-Control": "no-store",
				"Content-Disposition": `attachment; filename="hippo-export-2026-12-07.zip"`,
			} {
				if got := resp.Header.Get(header); got != want {
					t.Errorf("%s = %q, want %q", header, got, want)
				}
			}
			if opened := f.exportFiles.opens.Load(); opened != 0 {
				t.Errorf("%d image files opened", opened)
			}
			f.wantNoExportLine(t)
		})
	})

	t.Run("Two exports may run at once", func(t *testing.T) {
		t.Run("Two simultaneous exports both complete", func(t *testing.T) {
			f := newExportFixture(t)
			first := f.seed(t, f.userID, seed{title: "Premier"})
			f.seed(t, f.userID, seed{kind: "image", title: "Une image", image: pngImage("png")})
			f.seed(t, f.userID, seed{title: "Troisième"})
			// Each export waits, after its first page, for the other one to be there too.
			var (
				mu      sync.Mutex
				arrived int
			)
			both := make(chan struct{})
			f.exportHook.set(func(ids []string) {
				if len(ids) == 0 || ids[0] != first.id {
					return
				}
				mu.Lock()
				if arrived++; arrived == 2 {
					close(both)
				}
				mu.Unlock()
				select {
				case <-both:
				case <-time.After(10 * time.Second): // the test fails below
				}
			})
			type result struct {
				raw []byte
				err error
			}
			results := make(chan result, 2)
			for range 2 {
				go func() {
					req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, f.server.URL+"/api/export", nil)
					if err != nil {
						results <- result{err: err}
						return
					}
					req.Header.Set("Authorization", "Bearer "+testToken)
					resp, err := f.server.Client().Do(req)
					if err != nil {
						results <- result{err: err}
						return
					}
					defer func() { _ = resp.Body.Close() }()
					raw, err := io.ReadAll(resp.Body)
					results <- result{raw: raw, err: err}
				}()
			}
			var archives []exportArchive
			for range 2 {
				r := <-results
				if r.err != nil {
					t.Fatalf("an export failed: %v", r.err)
				}
				archives = append(archives, openArchive(t, r.raw))
			}
			select {
			case <-both:
			default:
				t.Error("the two exports never ran at the same time")
			}
			if a, b := archives[0].names(), archives[1].names(); !slices.Equal(a, b) || len(archives[0].markdown()) != 3 {
				t.Errorf("entries %v and %v, want the same three items", a, b)
			}
		})
	})

	t.Run("The export sends nothing to the AI", func(t *testing.T) {
		t.Run("An export calls no AI", func(t *testing.T) {
			f := newAnalysisFixture(t)
			f.clock.Set(exportNow)
			ids := f.atEveryStatus(t, f.userID)
			for _, s := range []seed{
				{title: "Privé en attente", private: true},
				{title: "Privé extrait", private: true, extracted: "Le contenu."},
				{title: "Privé en échec", private: true, extracted: "Le contenu.", failed: true},
				{
					title: "Privé analysé", private: true, extracted: "Le contenu.", analysed: true, typeKey: "tip",
					fiche: jsonOf(t, exampleFiche(t, "tip")),
				},
				{kind: "image", title: "Image privée", private: true, image: pngImage("png")},
			} {
				ids = append(ids, f.seed(t, f.userID, s).id)
			}
			a := f.export(t)
			if f.ai.Calls() != 0 || f.ai.Messages() != 0 {
				t.Errorf("%d calls, %d messages; want no request to the AI", f.ai.Calls(), f.ai.Messages())
			}
			if got := len(a.markdown()); got != len(ids) {
				t.Errorf("%d Markdown files, want %d", got, len(ids))
			}
		})
	})

	t.Run("The export logs no item content", func(t *testing.T) {
		const marker = "marker"
		t.Run("A finished export logs no content", func(t *testing.T) {
			f := newExportFixture(t)
			items, _ := f.markedItems(t, marker)
			if a := f.export(t); len(a.markdown()) != len(items) || len(a.holding(t, marker)) == 0 {
				t.Fatalf("entries %v, want the marked items", a.names())
			}
			lines := f.logLines(t, "export finished")
			if len(lines) != 1 || lines[0]["items"] != float64(len(items)) || lines[0]["images"] != float64(1) ||
				requestID(lines[0]) == "" || lines[0]["bytes"] == nil || lines[0]["duration"] == nil {
				t.Errorf("export finished lines %v, want one with the counts", lines)
			}
			f.wantNoMarkerLogged(t, marker)
		})

		t.Run("An aborted export logs no content", func(t *testing.T) {
			f := newExportFixture(t)
			_, image := f.markedItems(t, marker)
			f.unreadable(t, image)
			if raw, err := io.ReadAll(f.get(t, "/api/export", testToken).Body); err == nil {
				t.Errorf("the transfer ended cleanly after %d bytes", len(raw))
			}
			if line := f.abortLine(t); line["reason"] != "failed" || requestID(line) == "" {
				t.Errorf("abort line %v, want the reason failed and the request id", line)
			}
			f.wantNoMarkerLogged(t, marker)
		})
	})

	t.Run("The export requires the bearer token", func(t *testing.T) {
		for scenario, token := range map[string]string{
			"An export without token is refused":      "",
			"An export with a wrong token is refused": "wrong-token-0123456789abcdef0123",
		} {
			t.Run(scenario, func(t *testing.T) {
				f := newExportFixture(t)
				f.seed(t, f.userID, seed{kind: "image", title: "Une image", image: pngImage("png")})
				assertProblem(t, f.get(t, "/api/export", token), http.StatusUnauthorized)
				if opened := f.exportFiles.opens.Load(); opened != 0 {
					t.Errorf("%d image files opened", opened)
				}
				f.wantNoExportLine(t)
			})
		}
	})
}

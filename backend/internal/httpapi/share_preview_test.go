package httpapi_test

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"image"
	"io"
	"log/slog"
	"net"
	"net/http"
	"path"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/changes/link-preview/specs/share-preview, one subtest each, named after it: the
// real API, store and assets directory; the real worker, copier and nightly pass where a scenario needs them.
// Every community, post and picture is invented.

const (
	noSharePreviewType = "urn:hippo:problem:no-share-preview"
	shortRedditAddress = "https://www.reddit.com/r/example/s/AbCdEf1234"
	redditHost         = "www.reddit.com"
)

// longRedditAddress is the full address of the invented post n.
func longRedditAddress(n int) string {
	return fmt.Sprintf("https://www.reddit.com/r/example/comments/abc%d/heron_lantern_on_a_small_nas/", n)
}

// sendPreview sends picture as the preview of the item id.
func (f fixture) sendPreview(t *testing.T, token, id string, picture []byte) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPut, "/api/items/"+id+"/share-preview", token, "image/png", string(picture))
}

// previewed sends picture as the preview of the owner's item id, and checks its empty 204.
func (f fixture) previewed(t *testing.T, id string, picture []byte) {
	t.Helper()
	resp := f.sendPreview(t, testToken, id, picture)
	raw, err := io.ReadAll(resp.Body)
	if err != nil || resp.StatusCode != http.StatusNoContent || len(raw) != 0 {
		t.Fatalf("PUT share-preview: status %d, body %q, %v; want an empty 204", resp.StatusCode, raw, err)
	}
}

// post captures the link at address for the owner, through the API, and returns the id of the new item.
func (f fixture) post(t *testing.T, address string, more ...string) string {
	t.Helper()
	body := `{"url": "` + address + `"` + strings.Join(append([]string{""}, more...), ", ") + `}`
	_, item := capturedItem(t, f.capture(t, testToken, body), http.StatusCreated)
	id, _ := item["id"].(string)
	return id
}

// extractedPost is post once extracted: in fallback, since nothing opens a post of Reddit.
func (f fixture) extractedPost(t *testing.T, address string, more ...string) string {
	t.Helper()
	id := f.post(t, address, more...)
	if written, err := f.store.WriteExtraction(t.Context(), f.userID, id, store.Extraction{Mode: "fallback"}); err != nil || !written {
		t.Fatalf("WriteExtraction = %v, %v", written, err)
	}
	return id
}

// dateOf is the date member of object, in the format of the API.
func dateOf(t *testing.T, object map[string]any, member string) time.Time {
	t.Helper()
	raw, _ := object[member].(string)
	date, err := time.Parse(time.RFC3339, raw)
	if err != nil {
		t.Fatalf("%s: %v", member, err)
	}
	return date
}

// previewReceived is the date of the only image of item, as it was read, which a sync gives too: a fiche
// compares it with analyzed_at to tell whether its analysis read the preview (link-preview design D6).
func (f fixture) previewReceived(t *testing.T, item map[string]any) time.Time {
	t.Helper()
	received := dateOf(t, singleAsset(t, item), "created_at")
	for _, page := range f.syncPages(t, testToken, "") {
		for _, synced := range page.Items {
			if synced["id"] == item["id"] {
				if got := dateOf(t, singleAsset(t, synced), "created_at"); !got.Equal(received) {
					t.Errorf("the sync gives %v, the item %v; want the same date", got, received)
				}
				return received
			}
		}
	}
	t.Fatalf("no item %v in the sync", item["id"])
	return time.Time{}
}

// wantFiles checks the files of the assets directory, temporary ones included.
func (f fixture) wantFiles(t *testing.T, want ...string) {
	t.Helper()
	got := f.assetFiles(t)
	slices.Sort(got)
	slices.Sort(want)
	if !slices.Equal(got, want) {
		t.Errorf("files = %v, want %v", got, want)
	}
}

// batchRequest is the request of the item id in the last batch sent, nil without one.
func (f fixture) batchRequest(t *testing.T, id string) []byte {
	t.Helper()
	bodies := f.ai.Bodies()
	if len(bodies) == 0 {
		t.Fatal("no batch was sent")
	}
	var body struct {
		Requests []struct {
			CustomID string          `json:"custom_id"`
			Params   json.RawMessage `json:"params"`
		} `json:"requests"`
	}
	if err := json.Unmarshal(bodies[len(bodies)-1].Raw, &body); err != nil {
		t.Fatal(err)
	}
	for _, r := range body.Requests {
		if r.CustomID == id {
			return r.Params
		}
	}
	return nil
}

// answerBatch ends the only batch to follow with a valid answer for the item id holding fiche, and applies it.
func (f fixture) answerBatch(t *testing.T, id, fiche string) {
	t.Helper()
	batches, err := f.store.BatchesToFollow(t.Context(), f.userID)
	if err != nil || len(batches) != 1 || batches[0].AnthropicBatchID == nil {
		t.Fatalf("batches to follow = %+v, %v; want the nightly batch", batches, err)
	}
	line := f.validAnswer(t, fiche).Result
	line.CustomID, line.Kind = id, analysis.ResultSucceeded
	f.ai.ScriptStates(*batches[0].AnthropicBatchID, analysistest.Ended(f.clock.Now()))
	f.ai.ScriptResults(*batches[0].AnthropicBatchID, analysistest.Download{Lines: analysistest.Lines(line)})
	if err := f.pass.Follow(t.Context()); err != nil {
		t.Fatalf("Follow: %v", err)
	}
}

func TestSharePreview(t *testing.T) {
	t.Parallel()

	t.Run("A shared preview is added to the item of its post", func(t *testing.T) {
		t.Run("A waiting post gets its preview", func(t *testing.T) {
			f := newFixture(t)
			posts := map[string]string{
				"queued": f.post(t, longRedditAddress(1)), "extracted": f.extractedPost(t, shortRedditAddress), "failed": f.extractedPost(t, longRedditAddress(2)),
			}
			for range 3 { // rejected answers
				if _, err := f.store.SettleItem(t.Context(), f.userID, f.submit(t, posts["failed"]), posts["failed"], store.OutcomeInvalid, 0); err != nil {
					t.Fatal(err)
				}
			}
			_, syncToken := f.fullSync(t)
			for status, id := range posts {
				picture := imagetest.PNG(1024, 700+len(status))
				before := f.storedItem(t, f.userID, id)
				f.clock.Advance(time.Minute)
				f.previewed(t, id, picture)

				asset := singleAsset(t, f.itemJSON(t, id))
				assertMembers(t, asset, map[string]any{
					"mime_type": "image/png", "width": float64(1024), "height": float64(700 + len(status)), "size_bytes": float64(len(picture)),
				})
				if got := f.download(t, asset["id"].(string)); !bytes.Equal(got, picture) {
					t.Errorf("%s: %d bytes served, want the %d of the picture", status, len(got), len(picture))
				}
				after := f.storedItem(t, f.userID, id)
				if after.Title != before.Title || after.Status != status || after.Attempts != before.Attempts {
					t.Errorf("%s: %q, %s, %d attempts; want %q and %d", status, after.Title, after.Status, after.Attempts, before.Title, before.Attempts)
				}
				if !after.UpdatedAt.After(before.UpdatedAt) || after.ChangeSeq <= before.ChangeSeq {
					t.Errorf("%s: updated_at %v → %v, seq %d → %d; want later and greater", status, before.UpdatedAt, after.UpdatedAt, before.ChangeSeq, after.ChangeSeq)
				}
			}
			synced := all(f.syncPages(t, testToken, params("sync_token", syncToken))).Items
			if got := keys(synced); len(got) != len(posts) {
				t.Errorf("synced items = %v, want the three posts", got)
			}
			for _, item := range synced {
				singleAsset(t, item)
			}
		})

		t.Run("The first preview stays", func(t *testing.T) {
			f := newFixture(t)
			id := f.extractedPost(t, longRedditAddress(1))
			first := imagetest.PNG(1024, 1024)
			f.previewed(t, id, first)
			before, files := f.storedItem(t, f.userID, id), f.assetFiles(t)
			f.clock.Advance(time.Minute)
			f.previewed(t, id, imagetest.JPEG(640, 480))
			f.previewed(t, id, first)
			f.unchanged(t, f.userID, id, before)
			if after := f.storedItem(t, f.userID, id); len(after.Assets) != 1 || after.Assets[0].ID != before.Assets[0].ID {
				t.Errorf("assets = %+v, want the first picture only: %+v", after.Assets, before.Assets)
			}
			f.wantFiles(t, files...)
		})

		t.Run("Two previews at once leave one", func(t *testing.T) {
			f := newFixture(t)
			id := f.extractedPost(t, longRedditAddress(1))
			pictures := [][]byte{imagetest.PNG(1024, 1024), imagetest.JPEG(640, 480)}
			statuses := make([]int, len(pictures))
			var sent sync.WaitGroup
			for i, picture := range pictures {
				sent.Go(func() { // t.Fatal cannot be called here: a status left at 0 fails below
					req, err := http.NewRequestWithContext(context.Background(), http.MethodPut, f.server.URL+"/api/items/"+id+"/share-preview", bytes.NewReader(picture))
					if err != nil {
						return
					}
					req.Header.Set("Authorization", "Bearer "+testToken)
					resp, err := f.server.Client().Do(req)
					if err != nil {
						return
					}
					_ = resp.Body.Close()
					statuses[i] = resp.StatusCode
				})
			}
			sent.Wait()
			if !slices.Equal(statuses, []int{http.StatusNoContent, http.StatusNoContent}) {
				t.Errorf("statuses = %v, want 204 twice", statuses)
			}
			assets := f.storedItem(t, f.userID, id).Assets
			if len(assets) != 1 {
				t.Fatalf("assets = %+v, want one", assets)
			}
			f.wantFiles(t, assets[0].Path)
			if got := f.download(t, assets[0].ID); !bytes.Equal(got, pictures[0]) && !bytes.Equal(got, pictures[1]) {
				t.Error("the picture served is neither of those sent")
			}
		})
	})

	t.Run("A preview for a post already analysed queues it once", func(t *testing.T) {
		t.Run("A post shared again is analysed with its preview", func(t *testing.T) {
			f := newReelFixture(t)
			id := f.extractedPost(t, longRedditAddress(1), `"user_note": "Pour le jardin"`)
			f.analyse(t, id, "tip", tipFiche, "go")
			cuisine := f.categoryID(t, "Cuisine")
			f.patchOK(t, id, fmt.Sprintf(`{"category_id": %d, "annotations": "À relire"}`, cuisine))
			if resp := f.do(t, http.MethodPut, "/api/items/"+id+"/progress", testToken, "application/json", `{"read_status": "read"}`); resp.StatusCode != http.StatusOK {
				t.Fatalf("progress: status %d", resp.StatusCode)
			}
			f.clock.Advance(24 * time.Hour)

			_, again := capturedItem(t, f.capture(t, testToken, `{"url": "`+longRedditAddress(1)+`"}`), http.StatusOK)
			assertMembers(t, again, map[string]any{"id": id, "status": "analyzed"})
			f.previewed(t, id, imagetest.PNG(1024, 1024))
			waiting := f.itemJSON(t, id)
			assertMembers(t, waiting, map[string]any{"status": "extracted", "attempts": float64(0), "last_error": nil})
			wantFiche(t, waiting, tipFiche)
			if n := f.ai.Calls(); n != 0 {
				t.Errorf("%d calls to the AI by the preview itself, want none", n)
			}
			received := f.previewReceived(t, waiting)
			if !received.Equal(f.clock.Now()) || !received.After(dateOf(t, waiting, "analyzed_at")) {
				t.Errorf("preview received at %v, want now, %v, after the analysis of %v", received, f.clock.Now(), waiting["analyzed_at"])
			}

			f.clock.Advance(time.Hour)
			f.night(t)
			if sizes := sizesIn(t, f.batchRequest(t, id)); !slices.Equal(sizes, []image.Point{{X: 1024, Y: 1024}}) {
				t.Errorf("images of %v sent, want the picture", sizes)
			}
			f.answerBatch(t, id, newTipFiche)
			analysed := f.itemJSON(t, id)
			assertMembers(t, analysed, map[string]any{
				"status": "analyzed", "category_id": float64(cuisine), "annotations": "À relire", "user_note": "Pour le jardin", "read_status": "read",
			})
			wantFiche(t, analysed, newTipFiche)
			if got := f.previewReceived(t, analysed); !got.Equal(received) || !got.Before(dateOf(t, analysed, "analyzed_at")) {
				t.Errorf("preview received at %v, want %v still, before the analysis of %v", got, received, analysed["analyzed_at"])
			}
		})

		t.Run("A second share changes nothing more", func(t *testing.T) {
			f := newReelFixture(t)
			id := f.extractedPost(t, longRedditAddress(1))
			f.previewed(t, id, imagetest.PNG(1024, 1024))
			f.analyse(t, id, "tip", tipFiche)
			capturedItem(t, f.capture(t, testToken, `{"url": "`+longRedditAddress(1)+`"}`), http.StatusOK)
			before := f.storedItem(t, f.userID, id)
			f.previewed(t, id, imagetest.PNG(1024, 1024))
			f.unchanged(t, f.userID, id, before)
			if before.Status != "analyzed" {
				t.Errorf("status %s, want analyzed", before.Status)
			}
			waiting := f.extractedPost(t, longRedditAddress(2))
			if f.nightCarries(t, id) {
				t.Error("the next batch holds the item: a preview gives one analysis more, not two")
			}
			if f.batchRequest(t, waiting) == nil {
				t.Error("the next batch holds no waiting post: the test proves nothing")
			}
		})

		t.Run("The budget reached makes it wait", func(t *testing.T) {
			// The same night with less spent sends the item: the budget alone holds it back.
			for spent, want := range map[float64]string{0.01: "submitted", testBudgetUSD: "extracted"} {
				f := newReelFixture(t)
				id := f.extractedPost(t, longRedditAddress(1))
				f.analyse(t, id, "tip", tipFiche)
				f.batchSpent(t, f.userID, "01JB8Z6Q4M1X2Y3Z4A5B6C7G07", f.clock.Now().Add(-time.Hour), spent)
				f.previewed(t, id, imagetest.PNG(1024, 1024))
				carried := f.nightCarries(t, id)
				item := f.itemJSON(t, id)
				assertMembers(t, item, map[string]any{"status": want})
				wantFiche(t, item, tipFiche)
				singleAsset(t, item)
				// Not Calls: the pass asks the service for the list of its batches, which says nothing of an item.
				reached, sent := spent == testBudgetUSD, f.ai.Creates()+f.ai.Messages()
				if carried == reached || (reached && sent != 0) {
					t.Errorf("$%v spent: item sent %v, in %d calls; want nothing sent once the budget is reached, the item before", spent, carried, sent)
				}
			}
		})
	})

	// The other scenario of this requirement needs a hook of the pass (internal/analysis, TestPreviewComesLate).
	t.Run("A preview the AI did not read waits for the next night", func(t *testing.T) {
		t.Run("A preview that comes during an immediate analysis", func(t *testing.T) {
			f := newReelFixture(t)
			id := f.extractedPost(t, longRedditAddress(1))
			f.script(f.validAnswer(t, tipFiche))
			f.ai.OnMessage(func(context.Context, int) { f.previewed(t, id, imagetest.PNG(1024, 1024)) })
			raw, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
			wantItemSchema(t, raw)
			assertMembers(t, item, map[string]any{"status": "extracted", "attempts": float64(0), "last_error": nil})
			wantFiche(t, item, tipFiche)
			singleAsset(t, item)
			if item["analyzed_at"] == nil || f.ai.Messages() != 1 {
				t.Errorf("analyzed_at %v after %d calls, want a date after one", item["analyzed_at"], f.ai.Messages())
			}

			f.night(t)
			if sizes := sizesIn(t, f.batchRequest(t, id)); !slices.Equal(sizes, []image.Point{{X: 1024, Y: 1024}}) {
				t.Errorf("images of %v sent, want the picture", sizes)
			}
			f.answerBatch(t, id, newTipFiche)
			item = f.itemJSON(t, id)
			assertMembers(t, item, map[string]any{"status": "analyzed"})
			wantFiche(t, item, newTipFiche)
		})
	})

	t.Run("A preview is refused where it has no place", func(t *testing.T) {
		picture := imagetest.PNG(1024, 1024)
		// refused checks that the preview of each item answers 409 with problemType and changes nothing.
		refused := func(t *testing.T, f fixture, problemType string, items map[string]string) {
			t.Helper()
			files := f.assetFiles(t)
			for what, id := range items {
				before := f.storedItem(t, f.userID, id)
				resp := f.sendPreview(t, testToken, id, picture)
				if problem := assertProblem(t, resp, http.StatusConflict); problem.Type != problemType {
					t.Errorf("%s: type %q, want %s", what, problem.Type, problemType)
				}
				f.unchanged(t, f.userID, id, before)
				if after := f.storedItem(t, f.userID, id); len(after.Assets) != len(before.Assets) {
					t.Errorf("%s: assets %+v, want %+v", what, after.Assets, before.Assets)
				}
			}
			f.wantFiles(t, files...)
		}

		t.Run("A private post keeps no preview", func(t *testing.T) {
			f := newFixture(t)
			const private = `"is_private": true`
			posts := map[string]string{
				"queued": f.post(t, longRedditAddress(1), private), "extracted": f.extractedPost(t, longRedditAddress(2), private),
				"analyzed": f.extractedPost(t, longRedditAddress(3), private),
			}
			storetest.SetAnalysisState(t, f.dbPath, f.userID, posts["analyzed"], "analyzed", &analysedAt, 0)
			refused(t, f, problemPrivateItem, posts)
			f.wantFiles(t)
		})

		t.Run("Only a post of Reddit takes a preview", func(t *testing.T) {
			f := newFixture(t)
			_, note := capturedItem(t, f.capture(t, testToken, `{"note": "https://www.reddit.com/r/example/comments/abc1/"}`), http.StatusCreated)
			captured, _ := f.pictured(t, imagetest.PNG(64, 64))
			refused(t, f, noSharePreviewType, map[string]string{
				"another site": f.post(t, "https://example.com/r/example/comments/abc1/title/"), "a community": f.post(t, "https://www.reddit.com/r/example/"),
				"a note": note["id"].(string), "a captured image": captured,
			})
		})

		t.Run("A post already sent to the AI refuses its preview", func(t *testing.T) {
			f := newFixture(t)
			id := f.extractedPost(t, longRedditAddress(1))
			f.submit(t, id)
			refused(t, f, problemSubmitted, map[string]string{"submitted": id})
		})

		t.Run("a post kept as a link alone refuses its preview", func(t *testing.T) {
			f := newFixture(t)
			id := f.post(t, longRedditAddress(1))
			if _, err := f.store.WriteExtraction(t.Context(), f.userID, id, store.Extraction{Mode: "fallback", LinkOnly: true}); err != nil {
				t.Fatal(err)
			}
			refused(t, f, problemLinkOnlyItem, map[string]string{"link only": id})
		})

		t.Run("Another user's post is not found", func(t *testing.T) {
			f := newFixture(t)
			_, theirs := capturedItem(t, f.capture(t, otherToken, `{"url": "`+longRedditAddress(1)+`"}`), http.StatusCreated)
			theirID, _ := theirs["id"].(string)
			deleted := f.post(t, longRedditAddress(2))
			f.deleted(t, deleted)
			before := f.storedItem(t, f.otherID, theirID)
			for _, id := range []string{theirID, deleted, unknownItemID, "not-an-id"} {
				assertProblem(t, f.sendPreview(t, testToken, id, picture), http.StatusNotFound)
			}
			f.unchanged(t, f.otherID, theirID, before)
			f.wantFiles(t)
		})

		t.Run("What is not a picture is refused", func(t *testing.T) {
			f := newFixture(t)
			id := f.extractedPost(t, longRedditAddress(1))
			before := f.storedItem(t, f.userID, id)
			assertProblemType(t, f.sendPreview(t, testToken, id, []byte("a text named as a PNG")), http.StatusBadRequest, unsupportedImageType)
			assertProblemType(t, f.sendPreview(t, testToken, id, nil), http.StatusBadRequest, unsupportedImageType)
			assertProblemType(t, f.sendPreview(t, testToken, id, imagetest.PNGOfSize(8, 8, maxImage+1)), http.StatusRequestEntityTooLarge, imageTooLargeType)
			f.unchanged(t, f.userID, id, before)
			f.wantFiles(t)
		})

		t.Run("a body cut before its end is refused", func(t *testing.T) {
			f := newFixture(t)
			id := f.extractedPost(t, longRedditAddress(1))
			conn, err := (&net.Dialer{}).DialContext(t.Context(), "tcp", f.server.Listener.Addr().String())
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = conn.Close() }()
			if _, err := fmt.Fprintf(conn, "PUT /api/items/%s/share-preview HTTP/1.1\r\nHost: hippo\r\nAuthorization: Bearer %s\r\nContent-Length: %d\r\n\r\n%s",
				id, testToken, len(picture), picture[:len(picture)/2]); err != nil {
				t.Fatal(err)
			}
			if err := conn.(*net.TCPConn).CloseWrite(); err != nil {
				t.Fatal(err)
			}
			resp, err := http.ReadResponse(bufio.NewReader(conn), nil)
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = resp.Body.Close() }()
			assertProblemType(t, resp, http.StatusBadRequest, blankType)
			f.wantFiles(t)
			if strings.Contains(f.logs.String(), `"level":"ERROR"`) {
				t.Errorf("a cut body was logged at ERROR:\n%s", f.logs.String())
			}
		})

		t.Run("a picture over 1 MiB passes whatever its declared type", func(t *testing.T) {
			f := newFixture(t)
			id := f.extractedPost(t, longRedditAddress(1))
			resp := f.do(t, http.MethodPut, "/api/items/"+id+"/share-preview", testToken, "application/json", string(imagetest.PNGOfSize(64, 64, 2<<20)))
			if resp.StatusCode != http.StatusNoContent {
				t.Errorf("status %d, want 204: the bound of a JSON body is not its own", resp.StatusCode)
			}
		})
	})

	t.Run("A preview lives as the images of its item", func(t *testing.T) {
		t.Run("The export holds the preview", func(t *testing.T) {
			f := newFixture(t)
			id, picture := f.extractedPost(t, longRedditAddress(1)), imagetest.PNG(1024, 1024)
			f.previewed(t, id, picture)
			asset := f.storedItem(t, f.userID, id).Assets[0]
			archive := f.export(t)
			file := "images/" + path.Base(asset.Path)
			_, body := archive.fileOf(t, id)
			if !strings.Contains(body, "![Image](") || !strings.Contains(body, file) {
				t.Errorf("the file of the item does not embed %s:\n%s", file, body)
			}
			names := slices.DeleteFunc(archive.names(), func(name string) bool { return !strings.HasSuffix(name, file) })
			if len(names) != 1 || archive.read(t, names[0]) != string(picture) {
				t.Errorf("archive = %v, want the picture byte for byte", archive.names())
			}
		})

		t.Run("A preview leaves with its item", func(t *testing.T) {
			f := newFixture(t)
			id := f.post(t, longRedditAddress(1))
			f.previewed(t, id, imagetest.PNG(1024, 1024))
			f.extractAll(t, http.NotFoundHandler(), redditHost)
			item := f.storedItem(t, f.userID, id)
			if item.Cover == nil || len(f.assetFiles(t)) != 2 {
				t.Fatalf("cover %+v, files %v; want the preview and its cover", item.Cover, f.assetFiles(t))
			}
			f.deleted(t, id)
			f.wantFiles(t)
			for _, image := range []string{item.Assets[0].ID, item.Cover.ID} {
				assertNoImage(t, f.get(t, "/api/assets/"+image, testToken))
			}
		})

		t.Run("a preview is served to its owner only", func(t *testing.T) {
			f := newFixture(t)
			id := f.extractedPost(t, longRedditAddress(1))
			f.previewed(t, id, imagetest.PNG(1024, 1024))
			assertNoImage(t, f.get(t, "/api/assets/"+f.storedItem(t, f.userID, id).Assets[0].ID, otherToken))
		})

		t.Run("The logs say nothing of a preview", func(t *testing.T) {
			f := newFixture(t)
			f.logLevel.Set(slog.LevelDebug)
			id := f.post(t, longRedditAddress(1))
			private := f.post(t, longRedditAddress(2), `"is_private": true`)
			f.previewed(t, id, imagetest.PNG(1024, 1024))
			f.extractAll(t, http.NotFoundHandler(), redditHost)
			assertProblem(t, f.sendPreview(t, testToken, private, imagetest.PNG(1024, 1024)), http.StatusConflict)
			assertProblem(t, f.sendPreview(t, testToken, id, []byte("not a picture")), http.StatusBadRequest)

			logs := strings.ToLower(f.logs.String())
			if !strings.Contains(logs, "share-preview") || !strings.Contains(logs, "item cover") {
				t.Fatalf("neither the requests nor the cover were logged: the test proves nothing\n%s", logs)
			}
			asset := f.storedItem(t, f.userID, id).Assets[0]
			for _, secret := range []string{"heron", "lantern", "reddit.com", "r/example", asset.Path, path.Base(asset.Path), f.assetsDir} {
				if strings.Contains(logs, strings.ToLower(secret)) {
					t.Errorf("a log line holds %q:\n%s", secret, logs)
				}
			}
		})
	})
}

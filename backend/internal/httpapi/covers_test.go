package httpapi_test

import (
	"bytes"
	"context"
	"encoding/base64"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/specs/item-covers/spec.md that the API answers
// (RG-147): one subtest each, named after it, grouped by requirement. Those of the worker are in
// internal/extraction, those of the AI in covers_private_test.go.

// covered gives the extracted item id of userID a cover of 800 × 533 whose file holds content.
func (f fixture) covered(t *testing.T, userID, id, content string) store.NewCover {
	t.Helper()
	cover := storetest.GiveCover(t, f.store, userID, id)
	path := filepath.Join(f.assetsDir, filepath.FromSlash(cover.Path))
	if err := os.MkdirAll(filepath.Dir(path), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0o640); err != nil {
		t.Fatal(err)
	}
	return cover
}

// covers are the options of the covers in production, over the assets folder of f.
func (f fixture) covers() *extraction.CoverOptions {
	return &extraction.CoverOptions{
		Files:    &pagestest.CoverFolder{Path: f.assetsDir},
		Copier:   imagecopy.NewCopier([]string{os.Args[0], imagecopy.ChildCommand}, extraction.CoverLimits()),
		Captured: imagecopy.NewCopier([]string{os.Args[0], imagecopy.ChildCommand}, extraction.CapturedLimits()),
		Timeout:  time.Minute, // a loaded machine does not miss it
	}
}

// pictured captures content for the owner of testToken, through the API, and returns the ids of the item,
// still queued, and of its image.
func (f fixture) pictured(t *testing.T, content []byte, parts ...part) (id, assetID string) {
	t.Helper()
	_, item := capturedItem(t, f.captureImage(t, testToken, append([]part{imagePart(content)}, parts...)...), http.StatusCreated)
	id, _ = item["id"].(string)
	assetID, _ = singleAsset(t, item)["id"].(string)
	return id, assetID
}

// heldCopier is a copier whose copy waits: begun is closed when it starts, and it goes on once release is.
type heldCopier struct {
	extraction.CoverCopier
	begun, release chan struct{}
}

func (c *heldCopier) Copy(ctx context.Context, asset, out *os.File) (imagecopy.Result, error) {
	close(c.begun)
	select {
	case <-c.release:
		return c.CoverCopier.Copy(ctx, asset, out)
	case <-ctx.Done():
		return imagecopy.Result{}, imagecopy.ErrStopped
	}
}

// download is the body of the image id, asked by the owner of testToken.
func (f fixture) download(t *testing.T, id string) []byte {
	t.Helper()
	resp := f.get(t, "/api/assets/"+id, testToken)
	defer func() { _ = resp.Body.Close() }()
	body, err := io.ReadAll(resp.Body)
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("the image %s answers %d, %v; want 200", id, resp.StatusCode, err)
	}
	return body
}

func TestItemCovers(t *testing.T) {
	t.Parallel()
	t.Run("An item carries its cover", func(t *testing.T) {
		t.Run("The list and the detail carry the cover", func(t *testing.T) {
			f := newFixture(t)
			link := f.extracted(t, "avec-couverture")
			_, noted := capturedItem(t, f.capture(t, testToken, `{"note": "Une note"}`), http.StatusCreated)
			note, _ := noted["id"].(string)
			cover := f.covered(t, f.userID, link, "octets")
			want := map[string]any{"id": cover.ID, "width": float64(800), "height": float64(533)}
			listed := map[string]map[string]any{}
			for _, entry := range f.list(t, "").Entries {
				listed[key(entry)] = entry
			}
			for id, want := range map[string]any{link: want, note: nil} {
				for name, item := range map[string]map[string]any{"list": listed[id], "detail": f.itemJSON(t, id)} {
					if got, there := item["cover"]; !there || !reflect.DeepEqual(got, want) {
						t.Errorf("%s: cover = %v (present: %t), want %v", name, got, there, want)
					}
				}
			}
		})

		t.Run("A cover comes with the next sync", func(t *testing.T) {
			f := newFixture(t)
			id, other := f.extracted(t, "synchronise"), f.extracted(t, "autre")
			_, token := f.fullSync(t)
			f.clock.Advance(time.Minute)
			cover := f.covered(t, f.userID, id, "octets")
			items := all(f.syncPages(t, testToken, params("sync_token", token))).Items
			if got := keys(items); !slices.Equal(got, []string{id}) {
				t.Fatalf("the sync answers %v, want the item alone, without %s", got, other)
			}
			if got, _ := items[0]["cover"].(map[string]any); got["id"] != cover.ID {
				t.Errorf("cover = %v, want %s", items[0]["cover"], cover.ID)
			}
		})

		t.Run("Only the cover of an image changes", func(t *testing.T) {
			f := newFixture(t)
			content := imagetest.PNG(400, 300)
			id, asset := f.pictured(t, content, field("user_note", "Une note de capture"))
			before := f.startWorker(t, nil, http.NotFoundHandler(), "blog.example.com") // it makes no cover
			before.pass(t)
			before.stop()
			analysed, annotations := f.clock.Now(), "Une annotation"
			storetest.SetAnalysisState(t, f.dbPath, f.userID, id, "analyzed", &analysed, 0)
			storetest.SetFicheJSON(t, f.dbPath, f.userID, id, zanzibarFiche)
			storetest.SetAnnotations(t, f.dbPath, f.userID, id, &annotations)
			if _, err := f.store.UpdateReading(t.Context(), f.userID, id, func(_ store.Reading, now time.Time) store.Reading {
				return store.Reading{Status: "read", Progress: 1, ReadAt: &now, ProgressAt: &now}
			}); err != nil {
				t.Fatal(err)
			}
			pages, token := f.fullSync(t)
			synced := all(pages).Items
			if len(synced) != 1 || synced[0]["cover"] != nil || synced[0]["annotations"] != annotations || synced[0]["read_status"] != "read" {
				t.Fatalf("the app has %v, want the image read and annotated, without cover", synced)
			}

			f.clock.Advance(24 * time.Hour)
			after := f.startWorker(t, f.covers(), http.NotFoundHandler(), "blog.example.com")
			after.night(t)
			after.stop()
			items := all(f.syncPages(t, testToken, params("sync_token", token))).Items
			if got := keys(items); !slices.Equal(got, []string{id}) {
				t.Fatalf("the sync answers %v, want the image", got)
			}
			cover, _ := items[0]["cover"].(map[string]any)
			if cover["width"] != float64(400) || cover["height"] != float64(300) {
				t.Errorf("cover = %v, want one of 400 × 300", items[0]["cover"])
			}
			for _, changing := range []string{"cover", "updated_at"} {
				delete(items[0], changing)
				delete(synced[0], changing)
			}
			if !reflect.DeepEqual(items[0], synced[0]) {
				t.Errorf("item %v\nwant %v", items[0], synced[0])
			}
			if !bytes.Equal(f.download(t, asset), content) {
				t.Error("the captured image changed")
			}
		})

		t.Run("The update of the covers brings no item again", func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "hippo.db")
			seed := storetest.SeedBeforeItemCost(t, path)
			storetest.CreateAtVersion(t, path, beforeItemCovers)
			token := "t1." + base64.RawURLEncoding.EncodeToString(fmt.Appendf(nil, `{"e":%q,"s":%d,"t":%d}`,
				storetest.DatabaseEpoch(t, path), seed.Sequence, fixtureStart.Add(-time.Hour).UnixMilli()))

			f := newFixtureAt(t, path) // the service starts on it and migrates it
			if got := keys(all(f.syncPages(t, testToken, params("sync_token", token))).Items); len(got) != 0 {
				t.Errorf("the sync answers the items %v, want none", got)
			}
			if got, there := f.itemJSON(t, seed.Analysed)["cover"]; !there || got != nil {
				t.Errorf("cover = %v (present: %t), want null", got, there)
			}
		})
	})

	t.Run("A cover is served to its owner only", func(t *testing.T) {
		t.Run("A cover is downloaded", func(t *testing.T) {
			f := newFixture(t)
			content := string(imagetest.JPEG(800, 533))
			cover := f.covered(t, f.userID, f.extracted(t, "servie"), content)
			resp := f.get(t, "/api/assets/"+cover.ID, testToken)
			if resp.StatusCode != http.StatusOK {
				t.Fatalf("status = %d, want 200", resp.StatusCode)
			}
			for header, want := range map[string]string{
				"Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": assetCacheControl,
				"Content-Length": fmt.Sprint(len(content)),
			} {
				if got := resp.Header.Get(header); got != want {
					t.Errorf("%s = %q, want %q", header, got, want)
				}
			}
			if body, err := io.ReadAll(resp.Body); err != nil || string(body) != content {
				t.Errorf("body of %d bytes (%v), want the %d bytes kept", len(body), err, len(content))
			}
		})

		t.Run("Another user's cover is not found", func(t *testing.T) {
			f := newFixture(t)
			mine := f.extracted(t, "la-mienne")
			theirs := f.extractedItem(t, f.otherID, linkTo("https://example.com/la-leur"))
			const content = "octets de l'autre"
			cover := f.covered(t, f.otherID, theirs, content)
			assertNoImage(t, f.get(t, "/api/assets/"+cover.ID, testToken))
			if resp := f.get(t, "/api/assets/"+cover.ID, otherToken); resp.StatusCode != http.StatusOK {
				t.Fatalf("its owner gets %d: the test proves nothing", resp.StatusCode)
			}
			answers := map[string]string{
				"list": bodyOf(t, f.get(t, "/api/items", testToken)), "sync": bodyOf(t, f.get(t, "/api/sync", testToken)),
			}
			archive := f.export(t)
			for _, name := range archive.names() {
				answers["export "+name] = name + archive.read(t, name)
			}
			if !strings.Contains(answers["sync"], mine) {
				t.Fatalf("the sync does not hold the user's own item: %s", answers["sync"])
			}
			for name, answer := range answers {
				if strings.Contains(answer, cover.ID) || strings.Contains(answer, content) {
					t.Errorf("%s holds the cover of another user", name)
				}
			}
		})
	})

	t.Run("A cover leaves with its item", func(t *testing.T) {
		t.Run("Deleting an item removes its cover", func(t *testing.T) {
			f := newFixture(t)
			id, kept := f.extracted(t, "supprime"), f.extracted(t, "garde")
			cover, other := f.covered(t, f.userID, id, "octets"), f.covered(t, f.userID, kept, "autres")
			f.deleted(t, id)
			assertNoImage(t, f.get(t, "/api/assets/"+cover.ID, testToken))
			if got := f.assetFiles(t); !slices.Equal(got, []string{other.Path}) {
				t.Errorf("files = %v, want the cover of the other item alone", got)
			}
		})

		t.Run("Deleting a captured image removes its two files", func(t *testing.T) {
			f := newFixture(t)
			first, firstAsset := f.pictured(t, imagetest.PNG(400, 300))
			covers := f.covers()
			held := &heldCopier{CoverCopier: covers.Captured, begun: make(chan struct{}), release: make(chan struct{})}
			worker := f.startWorker(t, covers, http.NotFoundHandler(), "blog.example.com")
			worker.pass(t)
			worker.stop()
			cover := f.storedItem(t, f.userID, first).Cover
			if cover == nil || len(f.assetFiles(t)) != 2 {
				t.Fatalf("cover %+v, files %v: the test proves nothing", cover, f.assetFiles(t))
			}

			second, secondAsset := f.pictured(t, imagetest.PNG(300, 400))
			covers.Captured = held
			worker = f.startWorker(t, covers, http.NotFoundHandler(), "blog.example.com")
			worker.Wake()
			select {
			case <-held.begun:
			case <-time.After(30 * time.Second):
				t.Fatal("the copy never started")
			}
			f.deleted(t, first)
			f.deleted(t, second)
			close(held.release)
			worker.settled(t)
			worker.stop()
			for _, id := range []string{firstAsset, secondAsset, cover.ID} {
				assertNoImage(t, f.get(t, "/api/assets/"+id, testToken))
			}
			if got := f.assetFiles(t); len(got) != 0 {
				t.Errorf("files %v, want none", got)
			}
			if row := storetest.Cover(t, f.dbPath, f.userID, second); row != nil {
				t.Errorf("row %+v left for a deleted item", row)
			}
		})
	})

	t.Run("Covers are backed up and not exported", func(t *testing.T) {
		t.Run("The export holds no cover", func(t *testing.T) {
			f := newFixture(t)
			id := f.extracted(t, "exporte")
			const content = "octets de la couverture"
			cover := f.covered(t, f.userID, id, content)
			image := imagetest.PNG(8, 8)
			pictured, asset := f.pictured(t, image)
			if written, err := f.store.WriteExtraction(t.Context(), f.userID, pictured, store.Extraction{Mode: "none"}); err != nil || !written {
				t.Fatalf("WriteExtraction = %t, %v", written, err)
			}
			own := f.covered(t, f.userID, pictured, content)
			archive, images := f.export(t), 0
			for _, name := range archive.names() {
				body := archive.read(t, name)
				if strings.Contains(body, content) {
					t.Errorf("the entry %s holds the file of a cover", name)
				}
				for _, id := range []string{cover.ID, own.ID} {
					if strings.Contains(name, id) || strings.Contains(body, id) {
						t.Errorf("the entry %s names the cover %s", name, id)
					}
				}
				if strings.Contains(name, "/images/") {
					images++
					if !strings.Contains(name, asset) || !bytes.Equal([]byte(body), image) {
						t.Errorf("the image %s is not the captured one", name)
					}
				}
			}
			if images != 1 {
				t.Errorf("%d images in the archive, want the captured one: %v", images, archive.names())
			}
			if _, body := archive.fileOf(t, id); strings.Contains(body, "![") || strings.Contains(body, "/images/") {
				t.Errorf("the file of the link embeds an image:\n%s", body)
			}
		})
	})
}

// beforeItemCovers is the version just before *_item_covers.sql: to change with its number.
const beforeItemCovers = 32

package extraction_test

import (
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"fmt"
	"image/color"
	"image/jpeg"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The cover of a captured image (RG-147, image-covers design D1 to D5): the scenarios of « The cover of a
// captured image is a small copy of it » and of « Captured images already there are copied by night » that
// the worker answers, one subtest each, named after it. The images are fictional, their files are in the
// folder of the covers as in production, the copier is the real child.

// photoCopier is the copier of the captured images, under the limits of production with more time: a
// loaded machine does not miss it. It keeps the files it was given, in order, and a test may hold it.
type photoCopier struct {
	*imagecopy.Copier

	mu     sync.Mutex
	copied []string // the names of the files, a copy each
	begun  chan string
	hold   chan struct{}
	held   int // the rank of the copy that waits for hold, from 1
}

func newPhotoCopier() *photoCopier {
	limits := extraction.CapturedLimits()
	limits.Timeout = 5 * time.Minute
	return &photoCopier{Copier: imagecopy.NewCopier(childArgv(imagecopy.ChildCommand), limits)}
}

// killedCopier is a copier whose child is killed from outside, as by a NAS short of memory.
func killedCopier() *imagecopy.Copier {
	return imagecopy.NewCopier([]string{"/bin/sh", "-c", "kill -9 $$"}, extraction.CapturedLimits())
}

// lateCopier is a copier whose child is out of time before it starts to copy.
func lateCopier() *imagecopy.Copier {
	limits := extraction.CapturedLimits()
	limits.Timeout = time.Nanosecond
	return imagecopy.NewCopier(childArgv(imagecopy.ChildCommand), limits)
}

// holdAt makes the n-th copy to come wait: begun gives the name of its file, then it goes on once release
// is closed, or ends with its context.
func (c *photoCopier) holdAt(n int) (begun <-chan string, release chan struct{}) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.begun, c.hold, c.held = make(chan string, 1), make(chan struct{}), len(c.copied)+n
	return c.begun, c.hold
}

// Copy is imagecopy.Copier.Copy, recorded.
func (c *photoCopier) Copy(ctx context.Context, asset, out *os.File) (imagecopy.Result, error) {
	c.mu.Lock()
	name := filepath.Base(asset.Name())
	c.copied = append(c.copied, name)
	begun, hold, wait := c.begun, c.hold, len(c.copied) == c.held
	c.mu.Unlock()
	if wait {
		begun <- name
		select {
		case <-hold:
		case <-ctx.Done():
			return imagecopy.Result{}, fmt.Errorf("%w: %w", imagecopy.ErrStopped, ctx.Err())
		}
	}
	return c.Copier.Copy(ctx, asset, out)
}

// copies are the names of the files given to the copier so far, in order.
func (c *photoCopier) copies() []string {
	c.mu.Lock()
	defer c.mu.Unlock()
	return slices.Clone(c.copied)
}

// fileImage is the file of an image capture, written to folder.
type fileImage struct {
	*bytes.Reader
	folder  string
	content []byte
}

func (i fileImage) Commit(rel string) error {
	path := filepath.Join(i.folder, filepath.FromSlash(rel))
	if err := os.MkdirAll(filepath.Dir(path), 0o750); err != nil {
		return err
	}
	return os.WriteFile(path, i.content, 0o600)
}
func (fileImage) Keep()         {}
func (fileImage) Remove() error { return errors.New("the capture refused the image") }

// captureImage captures content for the owner; a running worker is woken.
func (h *harness) captureImage(content []byte) store.Item {
	h.t.Helper()
	return h.captureNoted(content, "Une note")
}

// captureNoted is captureImage with note.
func (h *harness) captureNoted(content []byte, note string) store.Item {
	h.t.Helper()
	result, err := h.capture.CaptureImage(context.Background(), h.owner, capture.ImageRequest{
		Image: fileImage{bytes.NewReader(content), h.covers.Path, content}, UserNote: &note,
	})
	if err != nil || !result.Created || result.Item.Status != "queued" {
		h.t.Fatalf("CaptureImage = %+v, %v; want a new queued item", result, err)
	}
	return result.Item
}

// olderImage is an image of userID captured, extracted and analysed before the update that gives the images
// their covers: never looked at.
func (h *harness) olderImage(userID string, content []byte) store.Item {
	h.t.Helper()
	id, err := h.store.NewID()
	if err != nil {
		h.t.Fatal(err)
	}
	path := userID + "/" + id + ".png"
	if err := (fileImage{folder: h.covers.Path, content: content}).Commit(path); err != nil {
		h.t.Fatal(err)
	}
	item, _, err := h.store.CaptureItem(context.Background(), userID, store.NewItem{
		Kind: "image", Source: "share", Status: "queued", Title: "Une ancienne image",
		Asset: &store.NewAsset{ID: id, Path: path, MimeType: "image/png", SizeBytes: int64(len(content))},
	}, nil)
	if err != nil {
		h.t.Fatal(err)
	}
	if written, err := h.store.WriteExtraction(context.Background(), userID, item.ID, store.Extraction{Mode: "none"}); err != nil || !written {
		h.t.Fatalf("WriteExtraction = %t, %v", written, err)
	}
	analysed := time.Now().Add(-time.Hour)
	storetest.SetAnalysisState(h.t, h.dbPath, userID, item.ID, "analyzed", &analysed, 0)
	return h.item(userID, item.ID)
}

// olderImages is olderImage for n images of userID, the oldest first.
func (h *harness) olderImages(userID string, n int) (items []store.Item) {
	h.t.Helper()
	content := imagetest.PNG(300, 200)
	for range n {
		items = append(items, h.olderImage(userID, content))
	}
	return items
}

// withCover are the items of items that have a cover.
func (h *harness) withCover(userID string, items []store.Item) (found []store.Item) {
	h.t.Helper()
	for _, item := range items {
		if h.item(userID, item.ID).Cover != nil {
			found = append(found, item)
		}
	}
	return found
}

// fileOf is the name of the file of the first image of item, as the copier knows it.
func fileOf(item store.Item) string { return filepath.Base(item.Assets[0].Path) }

// filesOf are the names of the files of items, the last one first: the order of a night.
func filesOf(items []store.Item) (names []string) {
	for _, item := range slices.Backward(items) {
		names = append(names, fileOf(item))
	}
	return names
}

func sameItems(a, b []store.Item) bool {
	return slices.EqualFunc(a, b, func(x, y store.Item) bool { return x.ID == y.ID })
}

// wantAsCaptured checks that the image of item is still in the folder, byte for byte, and is still the only
// one the item gives.
func (h *harness) wantAsCaptured(id string, content []byte) {
	h.t.Helper()
	assets := h.item(h.owner, id).Assets
	if len(assets) != 1 {
		h.t.Fatalf("item %s has the images %+v, want the captured one alone", id, assets)
	}
	raw, err := os.ReadFile(filepath.Join(h.covers.Path, filepath.FromSlash(assets[0].Path)))
	if err != nil || !bytes.Equal(raw, content) {
		h.t.Errorf("the image of item %s holds %d bytes, %v; want the %d captured", id, len(raw), err, len(content))
	}
}

// wantNothingAsked checks that no site was asked, nor even looked for.
func (h *harness) wantNothingAsked() {
	h.t.Helper()
	if asked, looked := h.web.requested(), h.web.lookups.Load(); len(asked) != 0 || looked != 0 {
		h.t.Errorf("requests %v and %d names looked for, want none", asked, looked)
	}
}

// nearColour tells whether a and b are the same colour, through the loss of a JPEG.
func nearColour(a color.Color, b color.RGBA) bool {
	r, g, blue, _ := a.RGBA()
	for _, pair := range [][2]int{{int(r >> 8), int(b.R)}, {int(g >> 8), int(b.G)}, {int(blue >> 8), int(b.B)}} {
		if pair[0]-pair[1] > 40 || pair[1]-pair[0] > 40 {
			return false
		}
	}
	return true
}

func TestCoverOfACapturedImage(t *testing.T) {
	t.Parallel()

	t.Run("A captured photo has its small copy", func(t *testing.T) {
		h := newHarness(t)
		// 12 megapixels, above what the copy of a link's image accepts.
		photo := imagetest.WithEXIF(imagetest.QuadrantJPEG(4000, 3000), imagetest.EXIF(binary.BigEndian, 6))
		camera, place := []byte(imagetest.FictionalModel), binary.BigEndian.AppendUint32(nil, imagetest.FictionalLatitude)
		if !bytes.Contains(photo, camera) || !bytes.Contains(photo, place) {
			t.Fatal("the photo holds no camera name nor place: the test proves nothing")
		}
		h.start()
		id := h.captureImage(photo).ID
		select {
		case <-h.passes:
		case <-time.After(6 * time.Minute): // the photo is decoded under the race detector
			t.Fatal("the worker made no pass")
		}
		assertExtracted(t, h.item(h.owner, id), "none")
		raw := h.wantCover(id, 600, 800)
		if len(raw) >= 300<<10 || bytes.Contains(raw, camera) || bytes.Contains(raw, place) || bytes.Contains(raw, []byte("Exif")) {
			t.Errorf("a cover of %d bytes, want less than 300 KiB without the metadata of the photo", len(raw))
		}
		upright, err := jpeg.Decode(bytes.NewReader(raw))
		if err != nil {
			t.Fatal(err)
		}
		if got := upright.At(5, 5); !nearColour(got, imagetest.BottomLeft) {
			t.Errorf("the corner is %v, want the one a quarter turn brings there, %v", got, imagetest.BottomLeft)
		}
		h.wantAsCaptured(id, photo)
		h.wantNothingAsked()
		h.wantEmptyTemp()
	})

	t.Run("Each format captured has its copy", func(t *testing.T) {
		h := newHarness(t)
		stored := func(name string) []byte {
			raw, err := os.ReadFile(filepath.Join("..", "..", "testdata", "images", name))
			if err != nil {
				t.Fatal(err)
			}
			return raw
		}
		h.start()
		for _, c := range []struct {
			name          string
			content       []byte
			width, height int
		}{
			{"a PNG", imagetest.PNG(1000, 700), 800, 560},
			{"a HEIC", stored("rotated.heic"), 480, 640},
			{"a HEIC made of tiles", stored("grid.heic"), 800, 600},
			{"a WebP", stored("quadrants.webp"), 640, 480},
		} {
			t.Run(c.name, func(t *testing.T) {
				id := h.captureImage(c.content).ID
				h.waitPass()
				h.wantCover(id, c.width, c.height)
				h.wantAsCaptured(id, c.content)
			})
		}
	})

	t.Run("a photo larger in memory than the copy of a link's image has its cover", func(t *testing.T) {
		h := newHarness(t)
		photo := imagetest.PNG(4200, 3200) // 54 MB of pixels, more than the 48 MiB of that copy
		h.start()
		id := h.captureImage(photo).ID
		select {
		case <-h.passes:
		case <-time.After(6 * time.Minute): // the photo is decoded under the race detector
			t.Fatal("the worker made no pass")
		}
		h.wantCover(id, 800, 610)
	})

	t.Run("A capture does not wait for its copy", func(t *testing.T) {
		h := newHarness(t)
		begun, release := h.photos.holdAt(1)
		h.start()
		content := imagetest.PNG(300, 200)
		id := h.captureImage(content).ID // answered
		waitFor(t, begun, "the copy never started")
		item := h.item(h.owner, id)
		assertExtracted(t, item, "none")
		if item.Cover != nil {
			t.Errorf("cover %+v while its copy is under way, want none", item.Cover)
		}
		close(release)
		h.waitPass()
		h.wantCover(id, 300, 200)
		h.wantAsCaptured(id, content)
	})

	t.Run("An image without a usable copy keeps none", func(t *testing.T) {
		h := newHarness(t)
		h.start()
		contents, files := map[string][]byte{}, []string{}
		for name, content := range map[string][]byte{
			"cut after its header":       imagetest.JPEGCut(800, 600),
			"above 50 million pixels":    imagetest.JPEGDeclaring(8000, 7000),
			"over four times as tall":    imagetest.PNG(400, 4000),
			"too small":                  imagetest.PNG(150, 150),
			"a HEIC that is not decoded": imagetest.HEIC("heic"),
		} {
			item := h.captureImage(content)
			h.waitPass()
			contents[item.ID] = content
			files = append(files, item.Assets[0].Path)
			if got := h.item(h.owner, item.ID); got.Status != "extracted" {
				t.Errorf("%s: status %s, want extracted", name, got.Status)
			}
		}
		h.night()
		for id, content := range contents {
			h.wantNoCover(id, store.CoverNone)
			h.wantAsCaptured(id, content)
		}
		slices.Sort(files)
		if got := h.coverFiles(); !slices.Equal(got, files) {
			t.Errorf("files %v, want those captured alone, %v", got, files)
		}
		if n := len(h.photos.copies()); n != len(contents) {
			t.Errorf("%d copies, want one of each image", n)
		}
		h.wantEmptyTemp()
	})

	// The disk or the child failed, not the image: another night makes it.
	for name, fail := range map[string]func(h *harness, path string){
		"a file that does not open leaves it for later": func(h *harness, path string) {
			if err := os.Rename(path, path+".away"); err != nil {
				h.t.Fatal(err)
			}
		},
		"a disk without room leaves it for later": func(h *harness, _ string) { h.covers.Full.Store(true) },
		"a copier that cannot start leaves it for later": func(h *harness, _ string) {
			h.photos.Copier = imagecopy.NewCopier([]string{filepath.Join(h.tmpPath, "missing")}, extraction.CapturedLimits())
		},
		"a copy killed from outside leaves it for later": func(h *harness, _ string) { h.photos.Copier = killedCopier() },
		"a copy out of time leaves it for later":         func(h *harness, _ string) { h.photos.Copier = lateCopier() },
	} {
		t.Run(name, func(t *testing.T) {
			h := newHarness(t)
			content := imagetest.PNG(300, 200)
			item := h.captureImage(content)
			path := filepath.Join(h.covers.Path, filepath.FromSlash(item.Assets[0].Path))
			copier := h.photos.Copier
			fail(h, path)
			h.start()
			assertExtracted(t, h.item(h.owner, item.ID), "none")
			h.wantNoCover(item.ID, store.CoverLater)

			h.photos.Copier = copier
			h.covers.Full.Store(false)
			if _, err := os.Stat(path); err != nil {
				if err := os.Rename(path+".away", path); err != nil {
					t.Fatal(err)
				}
			}
			h.night()
			h.wantCover(item.ID, 300, 200)
			h.wantEmptyTemp()
		})
	}

	t.Run("a copy over its memory settles it", func(t *testing.T) {
		h := newHarness(t)
		h.photos.Copier = imagecopy.NewCopier(childArgv(memoryChild), extraction.CapturedLimits())
		h.start()
		id := h.captureImage(imagetest.PNG(300, 200)).ID
		h.waitPass()
		h.wantNoCover(id, store.CoverNone)
		h.wantLogged(imagecopy.ReasonTooLarge)
	})

	t.Run("A stop during the copy leaves the image to the night", func(t *testing.T) {
		h := newHarness(t)
		begun, _ := h.photos.holdAt(1)
		stop := h.start()
		content := imagetest.PNG(300, 200)
		item := h.captureImage(content)
		waitFor(t, begun, "the copy never started")
		stop()
		assertExtracted(t, h.item(h.owner, item.ID), "none")
		h.wantNoCover(item.ID, "")
		if got := h.coverFiles(); !slices.Equal(got, []string{item.Assets[0].Path}) {
			t.Errorf("files %v, want the captured one alone", got)
		}
		h.wantEmptyTemp()

		h.start()
		h.wantNoCover(item.ID, "") // extracted: a start alone looks for nothing
		h.night()
		h.wantCover(item.ID, 300, 200)
		h.wantAsCaptured(item.ID, content)
	})

	t.Run("The first image of an item is the one copied", func(t *testing.T) {
		h := newHarness(t)
		item := h.olderImage(h.owner, imagetest.PNG(300, 200))
		second := h.owner + "/7ZZZZZZZZZZZZZZZZZZZZZZZZZ.png"
		if err := (fileImage{folder: h.covers.Path, content: imagetest.PNG(200, 400)}).Commit(second); err != nil {
			t.Fatal(err)
		}
		storetest.AddAsset(t, h.dbPath, h.owner, item.ID, "7ZZZZZZZZZZZZZZZZZZZZZZZZZ", second)
		h.start()
		h.night()
		h.wantCover(item.ID, 300, 200)
		if got := h.photos.copies(); !slices.Equal(got, []string{fileOf(item)}) {
			t.Errorf("copies of %v, want the first image alone", got)
		}
	})
}

func TestCapturedImagesByNight(t *testing.T) {
	t.Parallel()

	t.Run("A night copies the twenty newest images", func(t *testing.T) {
		h := newHarness(t)
		mine, theirs := h.olderImages(h.owner, 15), h.olderImages(h.other, 10)
		h.start()
		h.night()
		if got := h.withCover(h.owner, mine); len(got) != 15 {
			t.Errorf("%d images of the first user have a cover after a night, want 15", len(got))
		}
		if got := h.withCover(h.other, theirs); !sameItems(got, theirs[5:]) {
			t.Errorf("%d images of the other have a cover after a night, want the 5 newest", len(got))
		}
		if n := h.rested.Load(); n != 0 {
			t.Errorf("%d pauses, want none: no site is asked", n)
		}
		h.night()
		if got := h.withCover(h.other, theirs); len(got) != 10 {
			t.Errorf("%d images of the other have a cover after two nights, want 10", len(got))
		}
		h.night()
		if got, want := h.photos.copies(), append(filesOf(mine), filesOf(theirs)...); !slices.Equal(got, want) {
			t.Errorf("copies %v\nwant %v: each image once, the newest of each user first", got, want)
		}
		h.wantNothingAsked()
		h.wantEmptyTemp()
	})

	t.Run("The images of before need no network", func(t *testing.T) {
		h := newHarness(t)
		links, pages := h.illustrated("p", 5)
		images := h.olderImages(h.owner, 4)
		h.start()
		h.web.failDNS.Store(true)
		h.night()
		if got := h.withCover(h.owner, images); len(got) != 4 {
			t.Errorf("%d images have a cover without network, want 4\n%s", len(got), h.logs)
		}
		for i, id := range links {
			h.wantNoCover(id, map[bool]string{true: store.CoverLater, false: ""}[i >= 2]) // three failures in a row
		}
		if asked := h.web.requested(); len(asked) != 0 {
			t.Errorf("requests %v, want none", asked)
		}
		if n := h.web.lookups.Load(); n != 3 {
			t.Errorf("%d names looked for, want those of 3 links", n)
		}
		h.web.failDNS.Store(false)
		h.night()
		for _, page := range pages { // the images took no place of the links
			if n := h.web.requestsTo(page); n != 1 {
				t.Errorf("%s was asked %d times the next night, want once", page, n)
			}
		}
	})

	t.Run("the images take no place of the links", func(t *testing.T) {
		h := newHarness(t)
		links, _ := h.illustrated("p", 21)
		images := h.olderImages(h.owner, 21)
		h.start()
		h.night()
		if got := h.withCover(h.owner, images); !sameItems(got, images[1:]) {
			t.Errorf("%d images have a cover, want the 20 newest", len(got))
		}
		if got := h.covered(links); !slices.Equal(got, links[1:]) {
			t.Errorf("%d links have a cover, want the 20 newest", len(got))
		}
	})

	t.Run("A night cut short goes on the next one", func(t *testing.T) {
		h := newHarness(t)
		images := h.olderImages(h.owner, 5)
		stop := h.start()
		begun, _ := h.photos.holdAt(3)
		h.startNight()
		waitFor(t, begun, "the third copy never started")
		stop()
		kept := map[string]string{}
		for _, item := range h.withCover(h.owner, images) {
			kept[item.ID] = h.item(h.owner, item.ID).Cover.ID
		}
		if len(kept) != 2 || kept[images[4].ID] == "" || kept[images[3].ID] == "" {
			t.Fatalf("covers %v, want those of the two newest", kept)
		}
		h.wantNoCover(images[2].ID, "")
		if n := len(h.coverFiles()); n != 5+2 {
			t.Errorf("%d files, want the 5 images and 2 covers", n)
		}
		h.wantEmptyTemp()

		h.start()
		h.night()
		if got := h.withCover(h.owner, images); len(got) != 5 {
			t.Errorf("%d images have a cover after the next night, want 5", len(got))
		}
		for id, cover := range kept {
			if got := h.item(h.owner, id).Cover; got == nil || got.ID != cover {
				t.Errorf("cover of %s = %+v, want %s kept", id, got, cover)
			}
		}
	})

	t.Run("An image the NAS fails to copy does not hold back the others", func(t *testing.T) {
		h := newHarness(t)
		images := h.olderImages(h.owner, 22)
		lost := images[21]
		if err := os.Remove(filepath.Join(h.covers.Path, filepath.FromSlash(lost.Assets[0].Path))); err != nil {
			t.Fatal(err)
		}
		h.start()
		for night, tries := range []int{1, 2, 3, 3} {
			h.night()
			if row := storetest.Cover(t, h.dbPath, h.owner, lost.ID); row == nil || row.Tries != tries {
				t.Errorf("after the night %d: %+v, want %d tries", night+1, row, tries)
			}
		}
		if got := h.withCover(h.owner, images); !sameItems(got, images[:21]) {
			t.Errorf("%d images have a cover, want the 21 others", len(got))
		}
		h.wantNoCover(lost.ID, store.CoverNone)
		h.wantLogged("storage_unavailable")
	})

	t.Run("three failures of the disk in a row end the night, links included", func(t *testing.T) {
		h := newHarness(t)
		links, pages := h.illustrated("p", 1)
		images := h.olderImages(h.owner, 5)
		h.covers.Full.Store(true)
		h.start()
		h.night()
		for i, item := range images {
			h.wantNoCover(item.ID, map[bool]string{true: store.CoverLater, false: ""}[i >= 2])
		}
		h.wantNoCover(links[0], "")
		if n := h.web.requestsTo(pages[0]); n != 0 {
			t.Errorf("a page was asked %d times for a cover that no disk would hold", n)
		}
	})

	// The child was killed, or late: another night may do better, but nothing says that the disk is down.
	for name, copier := range map[string]func() *imagecopy.Copier{
		"a copy killed from outside is tried on three nights": killedCopier,
		"a copy out of time is tried on three nights":         lateCopier,
	} {
		t.Run(name, func(t *testing.T) {
			h := newHarness(t)
			links, _ := h.illustrated("p", 1)
			images := h.olderImages(h.owner, 4)
			h.photos.Copier = copier()
			h.start()
			for night, want := range []storetest.CoverRow{
				{Outcome: store.CoverLater, Tries: 1}, {Outcome: store.CoverLater, Tries: 2}, {Outcome: store.CoverNone, Tries: 3}, {Outcome: store.CoverNone, Tries: 3},
			} {
				h.night()
				for _, item := range images {
					if row := storetest.Cover(t, h.dbPath, h.owner, item.ID); row == nil || *row != want {
						t.Errorf("after the night %d: %+v, want %+v", night+1, row, want)
					}
				}
			}
			if n := len(h.photos.copies()); n != 3*len(images) {
				t.Errorf("%d copies, want 3 of each image", n)
			}
			if got := h.covered(links); len(got) != 1 {
				t.Error("the link has no cover: the night ended with the images")
			}
		})
	}

	t.Run("an image the store does not take does not hold back the others", func(t *testing.T) {
		h := newHarness(t)
		images := h.olderImages(h.owner, 4)
		storetest.RefuseCovers(t, h.dbPath, images[3].ID, "")
		h.start()
		h.night()
		if got, want := h.photos.copies(), filesOf(images); !slices.Equal(got, want) {
			t.Errorf("%d copies %v\nwant %v, each image once", len(got), got, want)
		}
		if got := h.withCover(h.owner, images); !sameItems(got, images[:3]) {
			t.Errorf("%d images have a cover, want the 3 others", len(got))
		}
		if n := len(h.coverFiles()); n != 4+3 {
			t.Errorf("%d files, want the 4 images and 3 covers", n)
		}
	})

	t.Run("a cover the store does not take is tried on three nights", func(t *testing.T) {
		h := newHarness(t)
		images := h.olderImages(h.owner, 2)
		storetest.RefuseCovers(t, h.dbPath, images[1].ID, store.CoverKept)
		h.start()
		for night, tries := range []int{1, 2, 3, 3} {
			h.night()
			if row := storetest.Cover(t, h.dbPath, h.owner, images[1].ID); row == nil || row.Tries != tries {
				t.Errorf("after the night %d: %+v, want %d tries", night+1, row, tries)
			}
		}
		h.wantNoCover(images[1].ID, store.CoverNone)
		h.wantCover(images[0].ID, 300, 200)
	})

	t.Run("three failures of the store in a row end the night, links included", func(t *testing.T) {
		h := newHarness(t)
		links, pages := h.illustrated("p", 1)
		images := h.olderImages(h.owner, 5)
		allow := storetest.RefuseCovers(t, h.dbPath, "", "")
		h.start()
		h.night()
		if got, want := h.photos.copies(), filesOf(images[2:]); !slices.Equal(got, want) {
			t.Errorf("%d copies %v\nwant those of the 3 newest, %v", len(got), got, want)
		}
		if n := h.web.requestsTo(pages[0]); n != 0 {
			t.Errorf("a page was asked %d times for a cover that no store would take", n)
		}
		if n := len(h.coverFiles()); n != len(images) {
			t.Errorf("%d files, want the %d images alone", n, len(images))
		}

		allow()
		h.night()
		if got := h.withCover(h.owner, images); len(got) != len(images) {
			t.Errorf("%d images have a cover the next night, want %d", len(got), len(images))
		}
		if got := h.covered(links); len(got) != 1 {
			t.Error("the link has no cover the next night")
		}
	})

	// The copy says why it settles the image, but the row of that is not written.
	t.Run("three looks the store does not take in a row end the night", func(t *testing.T) {
		h := newHarness(t)
		for range 5 {
			h.olderImage(h.owner, imagetest.PNG(150, 150))
		}
		storetest.RefuseCovers(t, h.dbPath, "", "")
		h.start()
		h.night()
		if n := len(h.photos.copies()); n != 3 {
			t.Errorf("%d copies, want 3", n)
		}
	})

	t.Run("a new capture goes before the images already there", func(t *testing.T) {
		h := newHarness(t)
		images := h.olderImages(h.owner, 2)
		h.start()
		begun, release := h.photos.holdAt(1)
		h.startNight()
		waitFor(t, begun, "the first copy never started")
		captured := h.captureImage(imagetest.PNG(400, 300))
		close(release)
		waitFor(t, h.nights, "the night never ended")
		want := []string{fileOf(images[1]), fileOf(captured), fileOf(images[0])}
		if got := h.photos.copies(); !slices.Equal(got, want) {
			t.Errorf("copies %v, want %v", got, want)
		}
		h.wantCover(captured.ID, 400, 300)
	})

	t.Run("an image deleted during its copy keeps no cover", func(t *testing.T) {
		h := newHarness(t)
		images := h.olderImages(h.owner, 2)
		h.start()
		begun, release := h.photos.holdAt(1)
		h.startNight()
		waitFor(t, begun, "the first copy never started")
		if _, err := h.store.DeleteItem(t.Context(), h.owner, images[1].ID); err != nil {
			t.Fatal(err)
		}
		close(release)
		waitFor(t, h.nights, "the night never ended")
		if row := storetest.Cover(t, h.dbPath, h.owner, images[1].ID); row != nil {
			t.Errorf("row %+v left for a deleted item", row)
		}
		h.wantCover(images[0].ID, 300, 200) // the night goes on
		if n := len(h.coverFiles()); n != 2+1 {
			t.Errorf("%d files, want the 2 images and the cover of the one left", n)
		}
		if strings.Contains(h.logs.String(), `"level":"ERROR"`) {
			t.Errorf("logs hold an error:\n%s", h.logs)
		}
	})
}

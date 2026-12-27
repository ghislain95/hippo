package extraction

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file looks for the cover of an item (RG-147). For a link (item-covers design D3 to D6): one request
// for the image its page gives, under the address policy of a page (RG-27), a reduced copy made in a
// bounded child, the file, then its row. For a captured image (image-covers design D1 to D3) and for the
// shared preview of a post (link-preview design D5): the same from its own file, without any request. It
// runs once the item is extracted, in the goroutine of the worker: nothing it meets changes the extraction,
// nor the image. No cover goes to an AI (RG-12): nothing here talks to one, and the store gives nobody but
// its owner the way to its file. Its logs hold no address, host, title nor path.

const (
	// CoverTimeout bounds the download of an image; MaxCoverSize is the largest one.
	CoverTimeout = 5 * time.Second
	// MinCoverSide is the smallest side of a copy kept, in pixels: a logo of one pixel, a favicon and a
	// thin banner say nothing of a page.
	MinCoverSide = 200

	// acceptImage asks for the formats imagecopy reads: a site that negotiates does not answer AVIF.
	acceptImage = "image/jpeg,image/png,image/webp;q=0.9"
)

// Reasons of a look, beside those of a download and of a copy.
const (
	reasonNoImage           = "no_image"        // the page gives none
	reasonTooSmall          = "too_small"       // its copy is under MinCoverSide
	reasonLogin             = "instagram_login" // Instagram sends to its login page
	reasonCopierUnavailable = "copier_unavailable"
)

// CoverLimits are the bounds of the copy of a cover (design D5). Its memory is the one of the child that
// reads a page, over by then: an image that needs more gives no cover.
func CoverLimits() imagecopy.Limits {
	return imagecopy.Limits{
		MaxPixels: 8_000_000, LongEdge: 800, Quality: 80, MaxOutput: 300 << 10,
		Memory: ChildMemoryLimit, Timeout: 10 * time.Second,
	}
}

// CapturedLimits are the bounds of the copy of an image of an item, captured or shared as a preview: it
// reads the photos that the copy for the AI reads (imagecopy.DefaultLimits), and gives a cover like the
// others. Its child holds 256 MiB: it runs apart from the other large ones (image-covers design D4).
func CapturedLimits() imagecopy.Limits {
	limits := CoverLimits()
	limits.MaxPixels, limits.Memory, limits.Timeout = imagecopy.MaxPixels, imagecopy.ChildMemoryLimit, imagecopy.Timeout
	return limits
}

// CoverFiles keeps the files of the covers beside those of the images. Their errors name no file.
type CoverFiles interface {
	// Open opens for reading the captured image at path, relative to the folder.
	Open(path string) (*os.File, error)
	// Keep writes r, durably, as the cover id of userID and returns its path, relative to the folder.
	// Nothing is left when it fails.
	Keep(ctx context.Context, userID, id string, r io.Reader) (path string, err error)
	// Remove removes the file of a cover that no row references.
	Remove(path string) error
}

// CoverCopier copies an image in a bounded child that keeps nothing but its pixels (imagecopy.Copier).
type CoverCopier interface {
	Copy(ctx context.Context, asset, out *os.File) (imagecopy.Result, error)
}

// CoverOptions is what the covers need.
type CoverOptions struct {
	Files    CoverFiles
	Copier   CoverCopier // of the image a page gives, under CoverLimits in production
	Captured CoverCopier // of an image of an item, under CapturedLimits in production, one large child at a time
	// Timeout bounds the download of an image; 0 means CoverTimeout.
	Timeout time.Duration
}

// coverLook is how a look for a cover ended.
type coverLook struct {
	outcome string // store.CoverKept, CoverNone or CoverLater; "" when nothing is written: a stop, an item deleted
	reason  string // for the logs
	status  int    // the HTTP status of the last answer, 0 without one
	stopped bool   // the worker is stopping
	ofImage bool   // at the image of the item, not at its page
	// nasFault tells that the network, the disk or the store of the NAS failed, refused that Instagram asks
	// to wait or to log in.
	nasFault, refused bool
}

// noCover is a look that ended for good without cover.
func noCover(reason string, status int) coverLook {
	return coverLook{outcome: store.CoverNone, reason: reason, status: status}
}

// faultOfNAS is a look to make again: the NAS failed, not the site nor the image.
func faultOfNAS(reason string) coverLook {
	return coverLook{outcome: store.CoverLater, reason: reason, nasFault: true}
}

// refusedByStore is a look whose cover the store of the NAS did not take, which nothing says of yet.
func refusedByStore() coverLook {
	return coverLook{reason: reasonStorageUnavailable, nasFault: true}
}

// refusedBy is a look to make again: Instagram asks to wait or to log in.
func refusedBy(refusal string, status int) coverLook {
	return coverLook{outcome: store.CoverLater, reason: refusal, status: status, refused: true}
}

// coverOf looks for the cover of item, just extracted as out. A note and a link alone have none (RG-125).
// A post whose preview came before its extraction is left to coverPreviews: the store takes no row of its
// page.
func (w *Worker) coverOf(ctx context.Context, userID string, item store.QueuedItem, out outcome) {
	if w.covers == nil {
		return
	}
	if item.Kind == capture.KindImage {
		w.coverOfImage(ctx, userID, item.ID)
		return
	}
	if out.Extraction.Mode == ModeNone || out.Extraction.LinkOnly {
		return
	}
	start := w.now()
	var look coverLook
	switch {
	case out.Cover != "":
		look = w.takeCover(ctx, userID, item.ID, out.Cover, out.Format == formatInstagram)
	case out.CoverRefusal != "":
		look = refusedBy(out.CoverRefusal, out.Status)
	case out.Reason == reasonNetwork:
		look = faultOfNAS(reasonNetwork)
	default:
		look = noCover(reasonNoImage, 0)
	}
	if item.Source == capture.SourceRSS && (look.stopped || look.outcome == store.CoverLater) {
		look.outcome = store.CoverNone // the night never asks the page of a kept article (RG-125)
	}
	w.settleCover(ctx, userID, item.ID, look, start)
}

// coverOfImage makes the cover of the captured image itemID, just extracted. Without a row, the night makes
// it.
func (w *Worker) coverOfImage(ctx context.Context, userID, itemID string) {
	start := w.now()
	path, err := w.store.ImageToCopy(ctx, userID, itemID)
	if err != nil {
		if ctx.Err() == nil && !errors.Is(err, store.ErrNotFound) { // deleted meanwhile
			w.logStoreError(ctx, "read image to copy", itemID, err)
		}
		return
	}
	w.settleCover(ctx, userID, itemID, w.copyImage(ctx, userID, itemID, path), start)
}

// coverPreviews makes the covers of the shared previews of userID never looked at, each once, even one
// whose look the store did not take (link-preview design D5). What fails is left to the night, among the
// captured images.
func (w *Worker) coverPreviews(ctx context.Context, userID string) {
	var last *store.ImageWithoutCover
	for {
		preview, err := w.store.NextPreviewWithoutCover(ctx, userID, last)
		if err != nil && ctx.Err() == nil {
			w.logStoreError(ctx, "next preview without cover", "", err)
		}
		if err != nil || preview == nil {
			return
		}
		last = preview
		start := w.now()
		look := w.copyImage(ctx, userID, preview.ItemID, preview.Path)
		if look.stopped {
			return
		}
		w.settleCover(ctx, userID, preview.ItemID, look, start)
	}
}

// copyImage keeps the copy of the image at path as the cover of itemID. Nothing is asked of a site.
// What the NAS prevented is to make again: a file that does not open, a cover the store did not take, and a
// child killed from outside or out of time, which a night with more memory or less to do may let end. What
// the child says of the image settles it, its limits of memory and of pixels included.
func (w *Worker) copyImage(ctx context.Context, userID, itemID, path string) coverLook {
	image, err := w.covers.Files.Open(path)
	if err != nil {
		look := faultOfNAS(reasonStorageUnavailable)
		look.ofImage = true
		return look
	}
	defer func() { _ = image.Close() }() // read-only
	look := w.keepCopy(ctx, w.covers.Captured, userID, itemID, image)
	look.ofImage = true
	if look.nasFault || look.reason == imagecopy.ReasonCopyFailed || look.reason == imagecopy.ReasonTimeout {
		look.outcome = store.CoverLater
	}
	return look
}

// settleCover writes how the look for the cover of itemID ended, unless takeCover did or nothing is to be
// written, and logs it. ok is false when the store did not take it.
func (w *Worker) settleCover(ctx context.Context, userID, itemID string, look coverLook, start time.Time) (ok bool) {
	if look.outcome == "" {
		return true
	}
	if look.outcome != store.CoverKept {
		writeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
		defer cancel()
		written, err := w.store.WriteNoCover(writeCtx, userID, itemID, look.ofImage, look.outcome == store.CoverLater)
		if err != nil {
			w.logStoreError(ctx, "write no cover", itemID, err)
			return false
		}
		if written == "" {
			return true // deleted, settled or given a preview meanwhile
		}
		look.outcome = written // none at the last try
	}
	attrs := []slog.Attr{
		slog.String("item_id", itemID), slog.String("outcome", look.outcome), slog.String("reason", look.reason),
	}
	if look.status != 0 {
		attrs = append(attrs, slog.Int("http_status", look.status))
	}
	w.logger.LogAttrs(ctx, slog.LevelInfo, "item cover", append(attrs, w.duration(start))...)
	return true
}

// takeCover asks the image at address once and keeps its copy as the cover of itemID. instagram tells that
// the item is a reel or a post.
func (w *Worker) takeCover(ctx context.Context, userID, itemID, address string, instagram bool) coverLook {
	target := httpsAddress(address)
	if target == nil {
		return noCover(reasonNoImage, 0)
	}
	answer, err := w.fetcher.fetch(ctx, target, fetchRequest{Timeout: w.covers.Timeout, Accept: acceptImage, Mode: modeCover})
	if answer.Video != nil {
		defer func() { _ = answer.Video.Close() }() // no name, nothing to flush: its data goes with it
	}
	if ctx.Err() != nil {
		return coverLook{stopped: true, reason: reasonStopped}
	}
	if refusal := instagramRefusal(answer, instagram); refusal != "" {
		return refusedBy(refusal, answer.Status)
	}
	switch {
	case err != nil:
		if reason := classify(ctx, err); reason == reasonNetwork || reason == reasonStorageUnavailable {
			return faultOfNAS(reason)
		} else {
			return noCover(reason, answer.Status)
		}
	case !isSuccess(answer.Status):
		return noCover(reasonStatus, answer.Status)
	case answer.TooLarge || answer.Video == nil:
		return noCover(reasonTooLarge, answer.Status)
	}
	look := w.keepCopy(ctx, w.covers.Copier, userID, itemID, answer.Video.r)
	look.status = answer.Status
	return look
}

// keepCopy keeps the copy that copier makes of image, a file downloaded or captured, as the cover of itemID:
// its file first, then its row, so that a row never points to a missing file (ADR-0004). A look whose cover
// the store did not take has no outcome: nothing is written of it.
func (w *Worker) keepCopy(ctx context.Context, copier CoverCopier, userID, itemID string, image *os.File) coverLook {
	out, copied, err := w.fetcher.temp.NewFile()
	if err != nil {
		return faultOfNAS(reasonStorageUnavailable)
	}
	defer func() { _, _ = out.Close(), copied.Close() }() // no name, nothing to flush
	result, err := copier.Copy(ctx, image, out)
	switch {
	case ctx.Err() != nil || errors.Is(err, imagecopy.ErrStopped):
		return coverLook{stopped: true, reason: reasonStopped}
	case errors.Is(err, imagecopy.ErrUnavailable):
		return faultOfNAS(reasonCopierUnavailable)
	case err != nil:
		return faultOfNAS(reasonStorageUnavailable)
	case result.Reason != imagecopy.ReasonOK:
		return noCover(result.Reason, 0)
	case min(result.Width, result.Height) < MinCoverSide:
		return noCover(reasonTooSmall, 0)
	}

	id, err := w.store.NewID()
	if err != nil {
		w.logStoreError(ctx, "new cover", itemID, err)
		return refusedByStore()
	}
	// A copy already made is kept even when the worker is stopping.
	writeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	path, err := w.covers.Files.Keep(writeCtx, userID, id, copied)
	if err != nil {
		w.logStoreError(ctx, "keep cover file", itemID, err)
		return faultOfNAS(reasonStorageUnavailable)
	}
	kept, err := w.store.KeepCover(writeCtx, userID, itemID, store.NewCover{
		ID: id, Path: path, Width: result.Width, Height: result.Height, SizeBytes: result.Size,
	})
	if err != nil {
		w.logStoreError(ctx, "keep cover", itemID, err)
	}
	if kept {
		return coverLook{outcome: store.CoverKept, reason: reasonOK}
	}
	// The item was deleted meanwhile, or the row was refused: the file is of no use. Left there, it would
	// be removed at start-up.
	if removeErr := w.covers.Files.Remove(path); removeErr != nil {
		w.logStoreError(ctx, "remove cover file", itemID, fmt.Errorf("cover of no item: %w", removeErr))
	}
	if err != nil {
		return refusedByStore()
	}
	return coverLook{}
}

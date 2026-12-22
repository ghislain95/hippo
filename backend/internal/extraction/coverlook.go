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

// This file looks for the cover of a link (RG-147, item-covers design D3 to D6): one request for the
// image its page gives, under the address policy of a page (RG-27), a reduced copy made in a bounded
// child, the file, then its row. It runs once the item is extracted, in the goroutine of the worker:
// nothing it meets changes the extraction. No cover goes to an AI (RG-12): nothing here talks to one,
// and the store gives nobody but its owner the way to its file. Its logs hold no address, host, title
// nor path.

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

// CoverFiles keeps the files of the covers beside those of the images. Their errors name no file.
type CoverFiles interface {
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
	Files  CoverFiles
	Copier CoverCopier // under CoverLimits in production
	// Timeout bounds the download of an image; 0 means CoverTimeout.
	Timeout time.Duration
}

// coverLook is how a look for a cover ended.
type coverLook struct {
	outcome string // store.CoverKept, CoverNone or CoverLater; "" when nothing is written: a stop, an item deleted
	reason  string // for the logs
	status  int    // the HTTP status of the last answer, 0 without one
	stopped bool   // the worker is stopping
	// nasFault tells that the network or the disk of the NAS failed, refused that Instagram asks to wait
	// or to log in.
	nasFault, refused bool
}

// noCover is a look that ended for good without cover.
func noCover(reason string, status int) coverLook {
	return coverLook{outcome: store.CoverNone, reason: reason, status: status}
}

// faultOfNAS is a look to make again: the NAS failed, not the site.
func faultOfNAS(reason string) coverLook {
	return coverLook{outcome: store.CoverLater, reason: reason, nasFault: true}
}

// refusedBy is a look to make again: Instagram asks to wait or to log in.
func refusedBy(refusal string, status int) coverLook {
	return coverLook{outcome: store.CoverLater, reason: refusal, status: status, refused: true}
}

// coverOf looks for the cover of item, just extracted as out. A note, an image and a link alone have none
// (RG-125).
func (w *Worker) coverOf(ctx context.Context, userID string, item store.QueuedItem, out outcome) {
	if w.covers == nil || out.Extraction.Mode == ModeNone || out.Extraction.LinkOnly {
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

// settleCover writes how the look for the cover of itemID ended, unless takeCover did or nothing is to be
// written, and logs it.
func (w *Worker) settleCover(ctx context.Context, userID, itemID string, look coverLook, start time.Time) {
	if look.outcome == "" {
		return
	}
	if look.outcome != store.CoverKept {
		writeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
		defer cancel()
		written, err := w.store.WriteNoCover(writeCtx, userID, itemID, look.outcome == store.CoverLater)
		if err != nil {
			w.logStoreError(ctx, "write no cover", itemID, err)
			return
		}
		if written == "" {
			return // deleted or settled meanwhile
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
	look := w.keepCopy(ctx, userID, itemID, answer.Video.r)
	look.status = answer.Status
	return look
}

// keepCopy keeps the copy of image, a file downloaded, as the cover of itemID: its file first, then its
// row, so that a row never points to a missing file (ADR-0004).
func (w *Worker) keepCopy(ctx context.Context, userID, itemID string, image *os.File) coverLook {
	out, copied, err := w.fetcher.temp.NewFile()
	if err != nil {
		return faultOfNAS(reasonStorageUnavailable)
	}
	defer func() { _, _ = out.Close(), copied.Close() }() // no name, nothing to flush
	result, err := w.covers.Copier.Copy(ctx, image, out)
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
		return coverLook{}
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
	if err := w.covers.Files.Remove(path); err != nil {
		w.logStoreError(ctx, "remove cover file", itemID, fmt.Errorf("cover of no item: %w", err))
	}
	return coverLook{}
}

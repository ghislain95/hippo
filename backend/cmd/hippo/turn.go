package main

import (
	"context"
	"fmt"
	"os"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/assetfs"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
)

// heavyTurn is the turn of the large children, one for the process: one at a time holds the memory of a
// photo or of the pictures of a reel, whoever asks for it: two do not fit in the 384 MB of the container
// (ADR-0038, image-covers design D4). They are `hippo copy-image` under its large limits, for the AI or for
// the cover of a captured image, and `hippo grab-frames`. Whoever holds the turn only waits for its child,
// under the time limit of that child: it takes no lock and asks nothing of the store meanwhile, so that
// waiting for the turn never deadlocks, the lock of the analysis held or not.
type heavyTurn chan struct{}

func newHeavyTurn() heavyTurn { return make(heavyTurn, 1) }

// take waits for the turn, until ctx is done; the error is then the one of ctx, and there is nothing to
// give back.
func (t heavyTurn) take(ctx context.Context) error {
	select {
	case t <- struct{}{}:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

// giveBack lets the next one go, whatever became of the child.
func (t heavyTurn) giveBack() { <-t }

// copier is c, each copy in the turn.
func (t heavyTurn) copier(c *imagecopy.Copier) turnCopier { return turnCopier{turn: t, copier: c} }

// grabber is g, each grab in the turn.
func (t heavyTurn) grabber(g *framegrab.Grabber) turnGrabber { return turnGrabber{turn: t, grabber: g} }

// largeChildren are those who run the large children of the service, all in one turn.
type largeChildren struct {
	covers *extraction.CoverOptions // of the extraction, for the captured images
	reels  *analysis.ReelConfig     // of the analysis, nil without the AI service
	images turnCopier               // of the analysis, for the images it sends
}

// newLargeChildren makes the turn of the service and everyone who takes it: whoever runs a large child is
// built here, so that there is one turn only.
func newLargeChildren(assets *assetfs.Dir, analyzer analysis.Analyzer, transcriber analysis.Transcriber, executable string, tmp *extraction.TempDir) largeChildren {
	turn := newHeavyTurn()
	return largeChildren{
		covers: coverOptions(assets, executable, turn),
		reels:  reelConfig(analyzer, transcriber, executable, tmp, turn),
		images: turn.copier(imagecopy.NewCopier([]string{executable, imagecopy.ChildCommand}, imagecopy.DefaultLimits())),
	}
}

// turnCopier copies images in the turn (analysis.ImageCopier, extraction.CoverCopier).
type turnCopier struct {
	turn   heavyTurn
	copier *imagecopy.Copier
}

// Copy is imagecopy.Copier.Copy, once its turn has come. The error is imagecopy.ErrStopped when ctx is done
// before; the time limit of the child starts with the child.
func (c turnCopier) Copy(ctx context.Context, asset, out *os.File) (imagecopy.Result, error) {
	return c.inTurn(ctx, asset, out, c.copier.Copy)
}

// CopyPreview is imagecopy.Copier.CopyPreview, once its turn has come, as Copy.
func (c turnCopier) CopyPreview(ctx context.Context, asset, out *os.File) (imagecopy.Result, error) {
	return c.inTurn(ctx, asset, out, c.copier.CopyPreview)
}

// inTurn runs copyImage, a method of the copier, once its turn has come.
func (c turnCopier) inTurn(ctx context.Context, asset, out *os.File,
	copyImage func(ctx context.Context, asset, out *os.File) (imagecopy.Result, error),
) (imagecopy.Result, error) {
	if err := c.turn.take(ctx); err != nil {
		return imagecopy.Result{}, fmt.Errorf("%w: waiting for its turn: %w", imagecopy.ErrStopped, err)
	}
	defer c.turn.giveBack()
	return copyImage(ctx, asset, out)
}

// turnGrabber takes the pictures of reels in the turn (analysis.FrameGrabber).
type turnGrabber struct {
	turn    heavyTurn
	grabber *framegrab.Grabber
}

// Grab is framegrab.Grabber.Grab, once its turn has come. The error is framegrab.ErrStopped when ctx is done
// before; the time limit of the child starts with the child.
func (g turnGrabber) Grab(ctx context.Context, video *os.File) (framegrab.Result, error) {
	if err := g.turn.take(ctx); err != nil {
		return framegrab.Result{}, fmt.Errorf("%w: waiting for its turn: %w", framegrab.ErrStopped, err)
	}
	defer g.turn.giveBack()
	return g.grabber.Grab(ctx, video)
}

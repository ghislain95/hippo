package main

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strconv"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
)

// The turn of the large children (image-covers design D4), on real child processes: the test binary run
// as heldChild, which says that it has started and ends when the test lets it.

// heldChild is the mode of the test binary that holds a child: heldChild <folder> <name> writes the file
// <name>.started in folder, then exits with the code the file <name>.end holds, once it is there.
const heldChild = "held-child"

// runHeldChild is the child of heldChild.
func runHeldChild(folder, name string) (exitCode int) {
	if err := os.WriteFile(filepath.Join(folder, name+".started"), nil, 0o600); err != nil {
		return 1
	}
	for {
		if raw, err := os.ReadFile(filepath.Join(folder, name+".end")); err == nil && len(raw) > 0 {
			code, _ := strconv.Atoi(string(raw))
			return code
		}
		time.Sleep(2 * time.Millisecond)
	}
}

// heldChildren are the children a test holds, and the files they are given.
type heldChildren struct {
	folder string
	files  *extraction.TempDir
	image  *os.File
}

func newHeldChildren(t *testing.T) *heldChildren {
	t.Helper()
	files, _, err := extraction.OpenTempDir(filepath.Join(t.TempDir(), "tmp"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = files.Close() })
	image, err := os.Open(os.DevNull)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = image.Close() })
	return &heldChildren{folder: t.TempDir(), files: files, image: image}
}

// argv runs the child name.
func (h *heldChildren) argv(name string) []string {
	return []string{os.Args[0], heldChild, h.folder, name}
}

func (h *heldChildren) copier(name string) *imagecopy.Copier {
	limits := imagecopy.DefaultLimits()
	limits.Timeout = time.Minute
	return imagecopy.NewCopier(h.argv(name), limits)
}

func (h *heldChildren) grabber(name string) *framegrab.Grabber {
	limits := framegrab.DefaultLimits()
	limits.Timeout = time.Minute
	return framegrab.NewGrabber(h.argv(name), h.files, limits)
}

// copying starts a copy by c, whose error is sent once it is over.
func (h *heldChildren) copying(ctx context.Context, t *testing.T, c extraction.CoverCopier) <-chan error {
	t.Helper()
	out, copied, err := h.files.NewFile()
	if err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	go func() {
		_, err := c.Copy(ctx, h.image, out)
		_, _ = out.Close(), copied.Close()
		done <- err
	}()
	return done
}

// previewCopier copies a shared preview where a copy of an image is asked.
type previewCopier struct{ turnCopier }

func (c previewCopier) Copy(ctx context.Context, asset, out *os.File) (imagecopy.Result, error) {
	return c.CopyPreview(ctx, asset, out)
}

// grabbing starts a grab by g, whose error is sent once it is over.
func (h *heldChildren) grabbing(ctx context.Context, g turnGrabber) <-chan error {
	done := make(chan error, 1)
	go func() {
		result, err := g.Grab(ctx, h.image)
		_ = result.Close()
		done <- err
	}()
	return done
}

func (h *heldChildren) hasStarted(name string) bool {
	_, err := os.Stat(filepath.Join(h.folder, name+".started"))
	return err == nil
}

// started waits for the child name.
func (h *heldChildren) started(t *testing.T, name string) {
	t.Helper()
	for deadline := time.Now().Add(20 * time.Second); !h.hasStarted(name); time.Sleep(2 * time.Millisecond) {
		if time.Now().After(deadline) {
			t.Fatalf("the child %q never started", name)
		}
	}
}

// waits checks that the child name does not start.
func (h *heldChildren) waits(t *testing.T, name string) {
	t.Helper()
	time.Sleep(negativeWait)
	if h.hasStarted(name) {
		t.Fatalf("the child %q started beside another", name)
	}
}

// end lets the child name end with code.
func (h *heldChildren) end(t *testing.T, name string, code int) {
	t.Helper()
	// Written, then renamed: the child never reads half of it.
	whole := filepath.Join(h.folder, name+".code")
	if err := os.WriteFile(whole, []byte(strconv.Itoa(code)), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.Rename(whole, filepath.Join(h.folder, name+".end")); err != nil {
		t.Fatal(err)
	}
}

// over waits for the end of a copy or of a grab and returns its error.
func over(t *testing.T, done <-chan error) error {
	t.Helper()
	select {
	case err := <-done:
		return err
	case <-time.After(20 * time.Second):
		t.Fatal("still waiting")
		return nil
	}
}

func TestLargeChildrenTakeTurns(t *testing.T) {
	t.Run("a second large copy starts once the first has ended", func(t *testing.T) {
		held, turn := newHeldChildren(t), newHeavyTurn()
		first := held.copying(t.Context(), t, turn.copier(held.copier("first")))
		held.started(t, "first")
		second := held.copying(t.Context(), t, turn.copier(held.copier("second")))
		held.waits(t, "second")
		held.end(t, "first", 0)
		held.started(t, "second")
		held.end(t, "second", 0)
		if err := errors.Join(over(t, first), over(t, second)); err != nil {
			t.Error(err)
		}
	})

	t.Run("a grab waits for a copy, and a copy for a grab", func(t *testing.T) {
		held, turn := newHeldChildren(t), newHeavyTurn()
		photo := held.copying(t.Context(), t, turn.copier(held.copier("photo")))
		held.started(t, "photo")
		reel := held.grabbing(t.Context(), turn.grabber(held.grabber("reel")))
		held.waits(t, "reel")
		held.end(t, "photo", 0)
		held.started(t, "reel")
		next := held.copying(t.Context(), t, turn.copier(held.copier("next")))
		held.waits(t, "next")
		held.end(t, "reel", 0)
		held.started(t, "next")
		held.end(t, "next", 0)
		if err := errors.Join(over(t, photo), over(t, reel), over(t, next)); err != nil {
			t.Error(err)
		}
	})

	t.Run("a wait stops with its context, as a child of its package does", func(t *testing.T) {
		held, turn := newHeldChildren(t), newHeavyTurn()
		first := held.copying(t.Context(), t, turn.copier(held.copier("first")))
		held.started(t, "first")
		ctx, cancel := context.WithCancel(t.Context())
		photo := held.copying(ctx, t, turn.copier(held.copier("photo")))
		reel := held.grabbing(ctx, turn.grabber(held.grabber("reel")))
		held.waits(t, "photo")
		cancel()
		if err := over(t, photo); !errors.Is(err, imagecopy.ErrStopped) || !errors.Is(err, context.Canceled) {
			t.Errorf("the copy ended with %v, want imagecopy.ErrStopped and the reason of its context", err)
		}
		if err := over(t, reel); !errors.Is(err, framegrab.ErrStopped) || !errors.Is(err, context.Canceled) {
			t.Errorf("the grab ended with %v, want framegrab.ErrStopped and the reason of its context", err)
		}
		if held.hasStarted("photo") || held.hasStarted("reel") {
			t.Error("a child started for a caller that is gone")
		}
		// Those who gave up do not give a turn back that is not theirs.
		third := held.copying(t.Context(), t, turn.copier(held.copier("third")))
		held.waits(t, "third")
		held.end(t, "first", 0)
		held.started(t, "third")
		held.end(t, "third", 0)
		if err := errors.Join(over(t, first), over(t, third)); err != nil {
			t.Error(err)
		}
	})

	t.Run("the copy of a shared preview takes its turn too", func(t *testing.T) {
		held, turn := newHeldChildren(t), newHeavyTurn()
		first := held.copying(t.Context(), t, turn.copier(held.copier("first")))
		held.started(t, "first")
		preview := held.copying(t.Context(), t, previewCopier{turn.copier(held.copier("preview"))})
		held.waits(t, "preview")
		held.end(t, "first", 0)
		held.started(t, "preview")
		held.end(t, "preview", 0)
		if err := errors.Join(over(t, first), over(t, preview)); err != nil {
			t.Error(err)
		}
	})

	t.Run("the turn is given back after a failure", func(t *testing.T) {
		held, turn := newHeldChildren(t), newHeavyTurn()
		missing := imagecopy.NewCopier([]string{filepath.Join(held.folder, "missing"), "copy-image"}, imagecopy.DefaultLimits())
		if err := over(t, held.copying(t.Context(), t, turn.copier(missing))); !errors.Is(err, imagecopy.ErrUnavailable) {
			t.Fatalf("a child that cannot start: %v, want ErrUnavailable", err)
		}
		absent := framegrab.NewGrabber([]string{filepath.Join(held.folder, "missing"), "grab-frames"}, held.files, framegrab.DefaultLimits())
		if err := over(t, held.grabbing(t.Context(), turn.grabber(absent))); !errors.Is(err, framegrab.ErrUnavailable) {
			t.Fatalf("a child that cannot start: %v, want ErrUnavailable", err)
		}

		held.end(t, "crashed", 2) // the exit code of a panic
		if err := over(t, held.copying(t.Context(), t, turn.copier(held.copier("crashed")))); err != nil {
			t.Fatalf("a child that panics: %v, want a reason and no error", err)
		}

		ctx, cancel := context.WithCancel(t.Context())
		stopped := held.copying(ctx, t, turn.copier(held.copier("stopped")))
		held.started(t, "stopped")
		cancel()
		if err := over(t, stopped); !errors.Is(err, imagecopy.ErrStopped) {
			t.Fatalf("a copy stopped: %v, want ErrStopped", err)
		}

		last := held.copying(t.Context(), t, turn.copier(held.copier("last")))
		held.started(t, "last")
		held.end(t, "last", 0)
		if err := over(t, last); err != nil {
			t.Error(err)
		}
	})

	t.Run("every large child of the service takes the same turn", func(t *testing.T) {
		large := newLargeChildren(nil, analysistest.New(time.Now), nil, os.Args[0], newHeldChildren(t).files)
		turn := large.images.turn
		if cap(turn) != 1 {
			t.Fatalf("%d large children at a time, want one", cap(turn))
		}
		if g, ok := large.reels.Frames.(turnGrabber); !ok || g.turn != turn {
			t.Errorf("the pictures of a reel are taken by %T, want in the turn of the images of the analysis", large.reels.Frames)
		}
		if c, ok := large.reels.Covers.(turnCopier); !ok || c.turn != turn {
			t.Errorf("the cover of a reel is copied for the AI by %T, want in the turn of the images of the analysis", large.reels.Covers)
		}
		if c, ok := large.covers.Captured.(turnCopier); !ok || c.turn != turn {
			t.Errorf("a captured image is copied by %T, want in the turn of the images of the analysis", large.covers.Captured)
		}
		if _, ok := large.covers.Copier.(*imagecopy.Copier); !ok {
			t.Errorf("the cover of a link is copied by %T, want out of the turn: its child is small", large.covers.Copier)
		}
		if without := newLargeChildren(nil, nil, nil, os.Args[0], nil); without.reels != nil {
			t.Errorf("reels %+v without the AI service, want none", without.reels)
		}
	})
}

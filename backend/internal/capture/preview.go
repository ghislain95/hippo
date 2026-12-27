package capture

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// previewWriteTimeout bounds the transaction of a preview, which outlives its request.
const previewWriteTimeout = 10 * time.Second

// TakesSharePreview tells whether rawURL, the address of a link, names a post whose preview the iPhone
// makes from its share sheet: a post of Reddit, by a long or a short address (RG-154, ADR-0058).
func TakesSharePreview(rawURL string) bool {
	u, ok := webAddress(rawURL)
	if !ok {
		return false
	}
	_, ok = RedditPostOf(u.Hostname(), u.Path)
	return ok
}

// AddSharePreview adds image, the preview the iPhone made of a shared post, to the item itemID of userID,
// and wakes the worker, which makes its cover. An item that already holds an image keeps it, without error.
// It returns ErrImageTooLarge and ErrUnsupportedImage as CaptureImage does, then the refusals of
// store.AddSharePreview.
//
// As for a captured image, the file is renamed before the transaction, so that no row ever points to a
// missing file (ADR-0004), and removed on every path that does not keep it.
func (s *Service) AddSharePreview(ctx context.Context, userID, itemID string, image Image) error {
	kept, assetID := false, ""
	defer func() {
		if kept {
			image.Keep()
			return
		}
		if err := image.Remove(); err != nil {
			// The answer stands: a file no row references is removed at the next start-up. Only the
			// identifier the server made: the error names the file, and the item's is the client's.
			s.logger.WarnContext(ctx, "remove the file of a share preview not kept", slog.String("asset_id", assetID))
		}
	}()

	if image.Size() > MaxImageSize {
		return ErrImageTooLarge
	}
	format, err := detectImage(image, image.Size())
	if err != nil {
		return err
	}
	assetID, err = s.store.NewID()
	if err != nil {
		return fmt.Errorf("share preview: %w", err)
	}
	// Server identifiers only: nothing the client sent reaches the path.
	path := userID + "/" + assetID + "." + format.ext
	if err := image.Commit(path); err != nil {
		return fmt.Errorf("share preview: %w", err)
	}
	// The picture is whole on the disk: the system may stop the extension right after its last byte.
	writeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), previewWriteTimeout)
	defer cancel()
	kept, err = s.store.AddSharePreview(writeCtx, userID, itemID, store.NewAsset{
		ID: assetID, Path: path, MimeType: format.mimeType, Width: format.width, Height: format.height, SizeBytes: image.Size(),
	}, TakesSharePreview)
	if err != nil {
		return fmt.Errorf("share preview: %w", err)
	}
	if kept {
		s.waker.Wake()
	}
	return nil
}

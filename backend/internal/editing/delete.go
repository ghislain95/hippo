package editing

import (
	"context"
	"log/slog"
)

// AssetRemover removes the image file of an asset, rel relative to the assets directory; a
// missing file is no error (*assetfs.Dir, wired by httpapi).
type AssetRemover interface {
	Remove(rel string) error
}

// Delete deletes the item itemID of userID for good (E4-05, RG-79, edit-and-delete design D6):
// the store turns it into a tombstone without content and deletes its tags, assets, cover, extraction
// attempt and capture ids in one transaction; then each of its image files is removed through
// files. A file that cannot be removed is logged and left to the start-up removal of orphan
// files: the deletion still succeeds, the row being gone. An item already deleted and not purged
// yet is no error, so that a delete replayed by the app's queue succeeds; an unknown, purged or
// another user's item is store.ErrNotFound (RG-90). The logs hold ids and counts only.
func (s *Service) Delete(ctx context.Context, userID, itemID string, files AssetRemover) error {
	deleted, err := s.store.DeleteItem(ctx, userID, itemID)
	if err != nil {
		return err
	}
	if deleted.AlreadyDeleted {
		s.logger.DebugContext(ctx, "delete item: already deleted", slog.String("item_id", itemID))
		return nil
	}
	notRemoved := 0
	remove := func(id, path string) {
		if err := files.Remove(path); err != nil {
			notRemoved++
			// The errors of assetfs name no file.
			s.logger.WarnContext(ctx, "delete item: file not removed", slog.String("item_id", itemID),
				slog.String("asset_id", id), slog.String("error", err.Error()))
		}
	}
	for _, asset := range deleted.Assets {
		remove(asset.ID, asset.Path)
	}
	if deleted.Cover != nil {
		remove(deleted.Cover.ID, deleted.Cover.Path)
	}
	s.logger.InfoContext(ctx, "delete item", slog.String("item_id", itemID), slog.Int("assets", len(deleted.Assets)),
		slog.Int("files_not_removed", notRemoved))
	return nil
}

package editing

import (
	"context"
	"log/slog"
)

// RemoveWebSupplement removes for good what the AI found on the web about the item itemID of userID
// (E9-12, RG-143): the item is never searched again. A supplement removed already is no error and writes
// nothing. An unknown, deleted or another user's item, or one without supplement, is store.ErrNotFound
// (RG-90). The log holds the id only.
func (s *Service) RemoveWebSupplement(ctx context.Context, userID, itemID string) error {
	if err := s.store.RemoveWebSupplement(ctx, userID, itemID); err != nil {
		return err
	}
	s.logger.DebugContext(ctx, "remove web supplement", slog.String("item_id", itemID))
	return nil
}

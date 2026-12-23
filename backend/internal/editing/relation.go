package editing

import (
	"context"
	"log/slog"
)

// RemoveRelation removes for good the link between two items of userID, whichever is named first
// (E9-11, RG-144): neither shows it any more, and the pair is never compared nor linked again. A link
// that something else undid meanwhile is removed for good too; one already removed is no error and writes
// nothing. An unknown, deleted or another user's item, or two items never compared, is store.ErrNotFound
// (RG-90). The log holds ids only.
func (s *Service) RemoveRelation(ctx context.Context, userID, itemID, otherID string) error {
	if err := s.store.RemoveRelation(ctx, userID, itemID, otherID); err != nil {
		return err
	}
	s.logger.DebugContext(ctx, "remove link", slog.String("item_id", itemID), slog.String("other_id", otherID))
	return nil
}

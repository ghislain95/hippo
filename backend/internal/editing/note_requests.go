package editing

import (
	"context"
	"log/slog"
	"time"
)

// RemoveRequestAnswer removes the answer to what the capture note of the item itemID of userID asks, a
// search or a comparison by kind (E7-06, RG-158), when it is the one of answeredAt, which the user saw: no
// analysis asks it again while the note asks with the same words. An answer removed already is no error and
// writes nothing. An unknown, deleted or another user's item, one without answer of this kind or with a later
// one, or an unknown kind, is store.ErrNotFound (RG-90). The log holds the id only.
func (s *Service) RemoveRequestAnswer(ctx context.Context, userID, itemID, kind string, answeredAt time.Time) error {
	if err := s.store.RemoveRequestAnswer(ctx, userID, itemID, kind, answeredAt); err != nil {
		return err
	}
	s.logger.DebugContext(ctx, "remove request answer", slog.String("item_id", itemID))
	return nil
}

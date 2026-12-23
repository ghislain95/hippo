package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// RemoveRelatedItem removes for good the link between two items of the authenticated user, whichever
// is named first, DELETE /api/items/{item_id}/related/{other_id} (E9-11, RG-144, related-items design
// D10), and answers 204, also for a link the user removed already. An item unknown, deleted or another
// user's, a malformed identifier and two items without a link answer the same 404 (RG-90).
func (h *handlers) RemoveRelatedItem(ctx context.Context, request RemoveRelatedItemRequestObject) (RemoveRelatedItemResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("remove related item: no authenticated user")
	}
	err := h.items.RemoveRelation(ctx, userID, request.ItemId, request.OtherId)
	switch {
	case errors.Is(err, store.ErrNotFound):
		return RemoveRelatedItem404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(newProblem(
			http.StatusNotFound, problemTypeBlank, "Not found", "Ce lien entre deux éléments n'existe pas.",
			itemsPath+"/"+request.ItemId+"/related/"+request.OtherId))}, nil
	case err != nil:
		// No item id here: the path segments are the client's, not checked as ULIDs.
		return nil, fmt.Errorf("remove related item: %w", err)
	}
	return RemoveRelatedItem204Response{}, nil
}

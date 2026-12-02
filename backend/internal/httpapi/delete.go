package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// DeleteItem deletes an item of the authenticated user for good, DELETE /api/items/{item_id}
// (E4-05, RG-79, edit-and-delete design D6): it calls editing with the assets directory, which
// removes the image files once the item is a tombstone, and answers 204. An item already deleted
// and not purged yet answers 204 too, so that a delete replayed by the app's queue succeeds; an
// unknown, purged or another user's item answers 404 (RG-90).
func (h *handlers) DeleteItem(ctx context.Context, request DeleteItemRequestObject) (DeleteItemResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("delete item: no authenticated user")
	}
	err := h.items.Delete(ctx, userID, request.ItemId, h.assetFiles)
	switch {
	case errors.Is(err, store.ErrNotFound):
		return DeleteItem404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(newProblem(
			http.StatusNotFound, problemTypeBlank, "Not found", "Cet élément n'existe pas.", itemsPath+"/"+request.ItemId))}, nil
	case err != nil:
		// No item id here: the path segment is the client's, not checked as a ULID.
		return nil, fmt.Errorf("delete item: %w", err)
	}
	return DeleteItem204Response{}, nil
}

package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/editing"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// UpdateReadingProgress records the reading position or a forced read status of an item of the
// authenticated user, PUT /api/items/{item_id}/progress (E4-04, edit-and-delete design D5): it
// decodes the body, calls editing and maps its errors; the rules of RG-75 live in editing. A null,
// an undeclared member or data after the value is refused before, by strictJSONBodies. Another
// user's, a deleted or an unknown item answers 404 (RG-90).
func (h *handlers) UpdateReadingProgress(ctx context.Context, request UpdateReadingProgressRequestObject) (UpdateReadingProgressResponseObject, error) {
	instance := itemsPath + "/" + request.ItemId + "/progress"
	if request.Body == nil {
		return progressBadRequest(instance), nil
	}
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("update reading progress: no authenticated user")
	}
	item, err := h.items.UpdateReading(ctx, userID, request.ItemId, progressFromBody(*request.Body))
	var validation *editing.ValidationError
	switch {
	case errors.As(err, &validation):
		return progressBadRequest(instance), nil
	case errors.Is(err, store.ErrNotFound):
		return UpdateReadingProgress404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(newProblem(
			http.StatusNotFound, problemTypeBlank, "Not found", "Cet élément n'existe pas.", instance))}, nil
	case err != nil:
		// No item id here: the path segment is the client's, not checked as a ULID.
		return nil, fmt.Errorf("update reading progress: %w", err)
	}
	answer, err := itemFromStore(item)
	if err != nil {
		return nil, fmt.Errorf("update reading progress: %w", err)
	}
	return UpdateReadingProgress200JSONResponse(answer), nil
}

// progressFromBody maps the decoded ReadingProgress to the write of editing. The position is a
// float64 (format double in the contract), so 0.95 stays 0.95 against the threshold of RG-75.
func progressFromBody(body ReadingProgress) editing.Progress {
	var progress editing.Progress
	if body.ReadProgress != nil {
		position := *body.ReadProgress
		progress.Position = &position
	}
	if body.ReadStatus != nil {
		status := string(*body.ReadStatus)
		progress.Status = &status
	}
	return progress
}

// progressBadRequest is the 400 answer of PUT /api/items/{item_id}/progress.
func progressBadRequest(instance string) UpdateReadingProgressResponseObject {
	return UpdateReadingProgress400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(newProblem(
		http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.", instance))}
}

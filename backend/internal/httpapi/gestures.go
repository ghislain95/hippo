package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The swipe setting of the editions (RG-134, edition-redesign design D2, D13): one for every iPhone
// of the user, apart from the sync.

// gesturesPath is the path of the swipe setting, the instance of its problems.
const gesturesPath = "/api/news/gestures"

// GetEditionGestures answers the swipe setting of the authenticated user, GET /api/news/gestures.
func (h *handlers) GetEditionGestures(ctx context.Context, _ GetEditionGesturesRequestObject) (GetEditionGesturesResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("read edition gestures: no authenticated user")
	}
	g, err := h.editions.Gestures(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("read edition gestures: %w", err)
	}
	return GetEditionGestures200JSONResponse{Body: gesturesOf(g), Headers: GetEditionGestures200ResponseHeaders{CacheControl: noStore()}}, nil
}

// SetEditionGestures replaces the swipe setting of the authenticated user, PUT /api/news/gestures.
// The members missing, undeclared, null or given twice are refused before by strictJSONBodies.
func (h *handlers) SetEditionGestures(ctx context.Context, request SetEditionGesturesRequestObject) (SetEditionGesturesResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("set edition gestures: no authenticated user")
	}
	if request.Body == nil || !request.Body.Right.Valid() || !request.Body.Left.Valid() {
		return SetEditionGestures400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(newProblem(
			http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.", gesturesPath))}, nil
	}
	g, err := h.editions.SetGestures(ctx, userID, store.EditionGestures{Right: string(request.Body.Right), Left: string(request.Body.Left)})
	if err != nil {
		return nil, fmt.Errorf("set edition gestures: %w", err)
	}
	return SetEditionGestures200JSONResponse{Body: gesturesOf(g), Headers: SetEditionGestures200ResponseHeaders{CacheControl: noStore()}}, nil
}

func gesturesOf(g store.EditionGestures) EditionGestures {
	return EditionGestures{Right: EditionGestureAction(g.Right), Left: EditionGestureAction(g.Left)}
}

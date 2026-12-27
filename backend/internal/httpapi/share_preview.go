package httpapi

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// French details of the refusals of a share preview that differ from those of an analysis.
const (
	detailPreviewPrivate = "Cet élément est privé : il ne reçoit pas d'aperçu."
	detailNoPreview      = "Seule une publication Reddit reçoit un aperçu."
)

// PutSharePreview adds the preview the iPhone made of a shared post to its item, PUT
// /api/items/{item_id}/share-preview (RG-154): the picture goes to a temporary file as it arrives,
// then the domain keeps it or removes it.
func (h *handlers) PutSharePreview(ctx context.Context, request PutSharePreviewRequestObject) (PutSharePreviewResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("put share preview: no authenticated user")
	}
	image, err := readImage(request.Body, h.assetFiles)
	if err == nil {
		err = h.capture.AddSharePreview(ctx, userID, request.ItemId, image) // it removes the file it does not keep
	} else if image != nil {
		// assetfs errors carry no file name.
		if removeErr := image.Remove(); removeErr != nil {
			h.logger.ErrorContext(ctx, "remove uploaded image", slog.String("error", removeErr.Error()))
		}
	}
	if err == nil {
		return PutSharePreview204Response{}, nil
	}

	problem := func(status int, problemType, title, detail string) Problem {
		return newProblem(status, problemType, title, detail, itemsPath+"/"+request.ItemId+"/share-preview")
	}
	badRequest := func(problemType, title, detail string) PutSharePreviewResponseObject {
		return PutSharePreview400ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse(problem(http.StatusBadRequest, problemType, title, detail)),
		}
	}
	conflict := func(problemType, title, detail string) PutSharePreviewResponseObject {
		return PutSharePreview409ApplicationProblemPlusJSONResponse(problem(http.StatusConflict, problemType, title, detail))
	}
	var unread *formError
	switch {
	case errors.As(err, &unread):
		h.logger.InfoContext(ctx, "share preview body refused", slog.String("kind", unread.kind))
		return badRequest(problemTypeBlank, "Bad request", "La requête est invalide."), nil
	case errors.Is(err, capture.ErrUnsupportedImage):
		return badRequest(problemTypeUnsupportedImage, "Unsupported image", detailUnsupportedImage), nil
	case errors.Is(err, capture.ErrImageTooLarge):
		return PutSharePreview413ApplicationProblemPlusJSONResponse(problem(http.StatusRequestEntityTooLarge,
			problemTypeImageTooLarge, "Image too large", detailImageTooLarge)), nil
	case errors.Is(err, store.ErrNotFound):
		return PutSharePreview404ApplicationProblemPlusJSONResponse{
			NotFoundApplicationProblemPlusJSONResponse(problem(http.StatusNotFound, problemTypeBlank, "Not found", detailNotFound)),
		}, nil
	case errors.Is(err, store.ErrPrivate):
		return conflict(problemTypePrivateItem, "Private item", detailPreviewPrivate), nil
	case errors.Is(err, store.ErrNoSharePreview):
		return conflict(problemTypeNoSharePreview, "No share preview", detailNoPreview), nil
	case errors.Is(err, store.ErrLinkOnly):
		return conflict(problemTypeLinkOnlyItem, "Link-only item", detailLinkOnly), nil
	case errors.Is(err, store.ErrSubmitted):
		return conflict(problemTypeAlreadySubmitted, "Item already submitted", detailSubmitted), nil
	}
	// No item id here: the path segment is the client's, not checked as a ULID.
	return nil, fmt.Errorf("put share preview: %w", err)
}

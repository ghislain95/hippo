package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/classification"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// contentTypesPath is the instance of every problem of a content type operation: never the path
// of the request, which holds the key, the AI's word for the user's item (manage-types-and-tags
// design D12).
const contentTypesPath = "/api/content-types"

// ListContentTypes answers every live content type, active and proposed, with the authenticated
// user's counts, GET /api/content-types (E4-08). The rules of the three type operations live in
// internal/classification and the store; the handlers decode, map the refusals and encode
// (manage-types-and-tags design D3, D5).
func (h *handlers) ListContentTypes(ctx context.Context, _ ListContentTypesRequestObject) (ListContentTypesResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("list content types: no authenticated user")
	}
	types, err := h.categories.ListContentTypes(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("list content types: %w", err)
	}
	list := ContentTypeList{ContentTypes: make([]ContentType, 0, len(types))}
	for _, ct := range types {
		list.ContentTypes = append(list.ContentTypes, contentTypeFromStore(ct))
	}
	return ListContentTypes200JSONResponse(list), nil
}

// UpdateContentType renames or accepts a content type, PATCH /api/content-types/{type_key} (E4-08,
// RG-72). Types are shared (ADR-0022): the edit holds for every user.
func (h *handlers) UpdateContentType(ctx context.Context, request UpdateContentTypeRequestObject) (UpdateContentTypeResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("update content type: no authenticated user")
	}
	if request.Body == nil {
		return updateContentTypeProblem(invalidRequest()), nil
	}
	edit := classification.TypeEdit{Name: request.Body.Name}
	if request.Body.Status != nil {
		status := string(*request.Body.Status)
		edit.Status = &status
	}
	updated, err := h.categories.EditContentType(ctx, userID, request.TypeKey, edit)
	if err != nil {
		if problem, ok := contentTypeProblem(err); ok {
			return updateContentTypeProblem(problem), nil
		}
		return nil, fmt.Errorf("update content type: %w", err)
	}
	return UpdateContentType200JSONResponse(contentTypeFromStore(updated)), nil
}

// updateContentTypeProblem is problem as an answer of PATCH /api/content-types/{type_key}.
func updateContentTypeProblem(problem Problem) UpdateContentTypeResponseObject {
	switch problem.Status {
	case http.StatusNotFound:
		return UpdateContentType404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(problem)}
	case http.StatusConflict:
		return UpdateContentType409ApplicationProblemPlusJSONResponse(problem)
	default:
		return UpdateContentType400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}
	}
}

// MergeContentType merges a proposed content type into another, POST
// /api/content-types/{type_key}/merge (E4-08, RG-57, RG-72), and answers the target. A merge
// already done, sent again, answers it too. Nothing is queued.
func (h *handlers) MergeContentType(ctx context.Context, request MergeContentTypeRequestObject) (MergeContentTypeResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("merge content type: no authenticated user")
	}
	if request.Body == nil {
		return mergeContentTypeProblem(invalidRequest()), nil
	}
	target, err := h.categories.MergeContentType(ctx, userID, request.TypeKey, request.Body.TargetKey)
	if err != nil {
		if problem, ok := contentTypeProblem(err); ok {
			return mergeContentTypeProblem(problem), nil
		}
		return nil, fmt.Errorf("merge content type: %w", err)
	}
	return MergeContentType200JSONResponse(contentTypeFromStore(target)), nil
}

// mergeContentTypeProblem is problem as an answer of POST /api/content-types/{type_key}/merge.
func mergeContentTypeProblem(problem Problem) MergeContentTypeResponseObject {
	switch problem.Status {
	case http.StatusNotFound:
		return MergeContentType404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(problem)}
	case http.StatusConflict:
		return MergeContentType409ApplicationProblemPlusJSONResponse(problem)
	default:
		return MergeContentType400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}
	}
}

// contentTypeProblem maps a refusal of classification or of the store to its problem; false for
// any other error, a failure of the server. A problem never quotes a value received, nor the key
// of the path.
func contentTypeProblem(err error) (Problem, bool) {
	var validation *classification.ValidationError
	switch {
	case errors.As(err, &validation):
		return invalidRequest(), true
	case errors.Is(err, store.ErrNotFound):
		return newProblem(http.StatusNotFound, problemTypeBlank, "Not found", "Ce type de contenu n'existe pas.", contentTypesPath), true
	case errors.Is(err, store.ErrNameTaken):
		return newProblem(http.StatusConflict, problemTypeNameTaken, "Name taken",
			"Un autre type de contenu porte déjà ce nom.", contentTypesPath), true
	case errors.Is(err, store.ErrInvalidMergeTarget):
		return newProblem(http.StatusBadRequest, problemTypeInvalidMergeTarget, "Invalid merge target",
			"Un type de contenu ne peut pas être fusionné dans lui-même.", contentTypesPath), true
	case errors.Is(err, store.ErrUnknownContentType):
		return newProblem(http.StatusBadRequest, problemTypeUnknownContentType, "Unknown content type",
			"Le type de contenu choisi n'existe pas.", contentTypesPath), true
	case errors.Is(err, store.ErrTypeNotProposed):
		return newProblem(http.StatusConflict, problemTypeTypeNotProposed, "Type not proposed",
			"Seul un type de contenu proposé peut être fusionné.", contentTypesPath), true
	default:
		return Problem{}, false
	}
}

// invalidRequest is the problem of a request to a content type outside the contract.
func invalidRequest() Problem {
	return newProblem(http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.", contentTypesPath)
}

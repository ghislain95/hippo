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
// user's counts, GET /api/content-types (E4-08). The rules of the five type operations live in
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

// CreateContentType creates an active content type without its own template, POST
// /api/content-types (E9-08, RG-57, RG-72). Types are shared (ADR-0022): it is created for every
// user. Nothing is queued.
func (h *handlers) CreateContentType(ctx context.Context, request CreateContentTypeRequestObject) (CreateContentTypeResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("create content type: no authenticated user")
	}
	if request.Body == nil {
		return createContentTypeProblem(invalidRequest()), nil
	}
	created, err := h.categories.CreateContentType(ctx, userID, classification.TypeCreation{
		Name: request.Body.Name, Description: changeOf(request.Body.Description).Value,
	})
	if err != nil {
		if problem, ok := contentTypeProblem(err); ok {
			return createContentTypeProblem(problem), nil
		}
		return nil, fmt.Errorf("create content type: %w", err)
	}
	return CreateContentType201JSONResponse(contentTypeFromStore(created)), nil
}

// createContentTypeProblem is problem as an answer of POST /api/content-types.
func createContentTypeProblem(problem Problem) CreateContentTypeResponseObject {
	if problem.Status == http.StatusConflict {
		return CreateContentType409ApplicationProblemPlusJSONResponse(problem)
	}
	return CreateContentType400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}
}

// UpdateContentType renames, describes or accepts a content type, PATCH
// /api/content-types/{type_key} (E4-08, E9-08, RG-72). Types are shared (ADR-0022): the edit holds
// for every user.
func (h *handlers) UpdateContentType(ctx context.Context, request UpdateContentTypeRequestObject) (UpdateContentTypeResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("update content type: no authenticated user")
	}
	if request.Body == nil {
		return updateContentTypeProblem(invalidRequest()), nil
	}
	edit := classification.TypeEdit{Name: request.Body.Name, Description: changeOf(request.Body.Description)}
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

// MergeContentType merges a content type without its own template into another, POST
// /api/content-types/{type_key}/merge (E4-08, E9-08, RG-57, RG-72), and answers the target. A merge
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

// DeleteContentType deletes an empty content type without its own template for good, for every user
// (ADR-0022), DELETE /api/content-types/{type_key} (E9-08, RG-57, RG-72). A type already deleted or
// merged, and not purged yet, answers 204 too. Nothing is queued.
func (h *handlers) DeleteContentType(ctx context.Context, request DeleteContentTypeRequestObject) (DeleteContentTypeResponseObject, error) {
	if _, ok := auth.UserID(ctx); !ok {
		return nil, errors.New("delete content type: no authenticated user")
	}
	if err := h.categories.DeleteContentType(ctx, request.TypeKey); err != nil {
		if problem, ok := contentTypeProblem(err); ok {
			return deleteContentTypeProblem(problem), nil
		}
		return nil, fmt.Errorf("delete content type: %w", err)
	}
	return DeleteContentType204Response{}, nil
}

// deleteContentTypeProblem is problem as an answer of DELETE /api/content-types/{type_key}.
func deleteContentTypeProblem(problem Problem) DeleteContentTypeResponseObject {
	switch problem.Status {
	case http.StatusNotFound:
		return DeleteContentType404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(problem)}
	case http.StatusConflict:
		return DeleteContentType409ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}
	default:
		return DeleteContentType400ApplicationProblemPlusJSONResponse{BadRequestApplicationProblemPlusJSONResponse(problem)}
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
	case errors.Is(err, store.ErrTypeHasTemplate):
		return newProblem(http.StatusConflict, problemTypeTypeHasTemplate, "Type has its own template",
			"Un type qui a son propre format ne se fusionne pas et ne se supprime pas.", contentTypesPath), true
	case errors.Is(err, store.ErrTypeNotEmpty):
		return newProblem(http.StatusConflict, problemTypeTypeNotEmpty, "Type not empty",
			"Seul un type sans élément peut être supprimé. Fusionne-le dans un autre pour le vider.", contentTypesPath), true
	default:
		return Problem{}, false
	}
}

// invalidRequest is the problem of a request to a content type outside the contract.
func invalidRequest() Problem {
	return newProblem(http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.", contentTypesPath)
}

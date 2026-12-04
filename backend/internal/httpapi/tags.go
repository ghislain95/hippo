package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strconv"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/classification"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// tagPath is the instance of the problems of the tag id.
func tagPath(id int64) string { return "/api/tags/" + strconv.FormatInt(id, 10) }

// ListTags answers the authenticated user's live tags by name, with their counts, GET /api/tags
// (E4-08). The rules of the three tag operations live in internal/classification and the store;
// the handlers decode, map the refusals and encode (manage-types-and-tags design D3, D5).
func (h *handlers) ListTags(ctx context.Context, _ ListTagsRequestObject) (ListTagsResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("list tags: no authenticated user")
	}
	tags, err := h.categories.ListTags(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("list tags: %w", err)
	}
	list := TagList{Tags: make([]Tag, 0, len(tags))}
	for _, tag := range tags {
		list.Tags = append(list.Tags, tagFromStore(tag))
	}
	return ListTags200JSONResponse(list), nil
}

// UpdateTag renames a tag of the authenticated user, PATCH /api/tags/{tag_id} (E4-08, RG-58,
// RG-74).
func (h *handlers) UpdateTag(ctx context.Context, request UpdateTagRequestObject) (UpdateTagResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("update tag: no authenticated user")
	}
	instance := tagPath(request.TagId)
	if request.Body == nil {
		return updateTagProblem(invalidTagRequest(instance)), nil
	}
	renamed, err := h.categories.RenameTag(ctx, userID, request.TagId, request.Body.Name)
	if err != nil {
		if problem, ok := tagProblem(err, instance); ok {
			return updateTagProblem(problem), nil
		}
		return nil, fmt.Errorf("update tag: %w", err)
	}
	return UpdateTag200JSONResponse(tagFromStore(renamed)), nil
}

// updateTagProblem is problem as an answer of PATCH /api/tags/{tag_id}.
func updateTagProblem(problem Problem) UpdateTagResponseObject {
	switch problem.Status {
	case http.StatusNotFound:
		return UpdateTag404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(problem)}
	case http.StatusConflict:
		return UpdateTag409ApplicationProblemPlusJSONResponse(problem)
	default:
		return UpdateTag400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}
	}
}

// MergeTag merges a tag of the authenticated user into another, POST /api/tags/{tag_id}/merge
// (E4-08, RG-58, RG-74), and answers the target. A merge already done, sent again, answers it
// too.
func (h *handlers) MergeTag(ctx context.Context, request MergeTagRequestObject) (MergeTagResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("merge tag: no authenticated user")
	}
	instance := tagPath(request.TagId) + "/merge"
	if request.Body == nil {
		return mergeTagProblem(invalidTagRequest(instance)), nil
	}
	target, err := h.categories.MergeTag(ctx, userID, request.TagId, request.Body.TargetId)
	if err != nil {
		if problem, ok := tagProblem(err, instance); ok {
			return mergeTagProblem(problem), nil
		}
		return nil, fmt.Errorf("merge tag: %w", err)
	}
	return MergeTag200JSONResponse(tagFromStore(target)), nil
}

// mergeTagProblem is problem as an answer of POST /api/tags/{tag_id}/merge.
func mergeTagProblem(problem Problem) MergeTagResponseObject {
	if problem.Status == http.StatusNotFound {
		return MergeTag404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(problem)}
	}
	return MergeTag400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}
}

// tagProblem maps a refusal of classification or of the store to its problem; false for any
// other error, a failure of the server. A problem never quotes a value received.
func tagProblem(err error, instance string) (Problem, bool) {
	var validation *classification.ValidationError
	switch {
	case errors.As(err, &validation):
		return invalidTagRequest(instance), true
	case errors.Is(err, classification.ErrInvalidTag):
		return newProblem(http.StatusBadRequest, problemTypeInvalidTag, "Invalid tag",
			"Un tag ne contient que des lettres minuscules sans accent, des chiffres et des tirets.", instance), true
	case errors.Is(err, store.ErrNotFound):
		return newProblem(http.StatusNotFound, problemTypeBlank, "Not found", "Ce tag n'existe pas.", instance), true
	case errors.Is(err, store.ErrNameTaken):
		return newProblem(http.StatusConflict, problemTypeNameTaken, "Name taken", "Un autre tag porte déjà ce nom.", instance), true
	case errors.Is(err, store.ErrInvalidMergeTarget):
		return newProblem(http.StatusBadRequest, problemTypeInvalidMergeTarget, "Invalid merge target",
			"Un tag ne peut pas être fusionné dans lui-même.", instance), true
	case errors.Is(err, store.ErrUnknownTag):
		return newProblem(http.StatusBadRequest, problemTypeUnknownTag, "Unknown tag", "Le tag choisi n'existe pas.", instance), true
	default:
		return Problem{}, false
	}
}

// invalidTagRequest is the problem of a request to a tag outside the contract.
func invalidTagRequest(instance string) Problem {
	return newProblem(http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.", instance)
}

// tagFromStore maps a tag of the store, its count read with it, to the Tag of the contract.
func tagFromStore(tag store.SyncTag) Tag {
	return Tag{Id: tag.ID, Name: tag.Name, ItemCount: tag.ItemCount}
}

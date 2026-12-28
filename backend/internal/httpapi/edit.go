package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/oapi-codegen/nullable"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/editing"
	"github.com/ghislain95/hippo/backend/internal/fiche"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// UpdateItem changes an item of the authenticated user, PATCH /api/items/{item_id} (E4-03,
// edit-and-delete design D1, D4): it decodes the patch, calls editing and maps its errors. Every
// member is applied in one write, all or nothing; the rules live in editing and the store. A
// null for a member the contract does not declare nullable is refused before, by
// strictJSONBodies. Another user's item or an unknown one answers 404 (RG-90).
func (h *handlers) UpdateItem(ctx context.Context, request UpdateItemRequestObject) (UpdateItemResponseObject, error) {
	instance := itemsPath + "/" + request.ItemId
	if request.Body == nil {
		return updateItemProblem(http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.", instance), nil
	}
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("update item: no authenticated user")
	}
	item, err := h.items.Edit(ctx, userID, request.ItemId, patchFromBody(*request.Body))
	if err != nil {
		if problem, ok := editProblem(err, instance); ok {
			return problem, nil
		}
		// No item id here: the path segment is the client's, not checked as a ULID.
		return nil, fmt.Errorf("update item: %w", err)
	}
	answer, err := itemFromStore(item)
	if err != nil {
		return nil, fmt.Errorf("update item: %w", err)
	}
	return UpdateItem200JSONResponse(answer), nil
}

// patchFromBody maps the decoded ItemPatch to the patch of editing: absent members stay
// absent, an explicit null of a nullable member clears it.
func patchFromBody(body ItemPatch) editing.Patch {
	var contentType *string
	if body.ContentType != nil {
		key := *body.ContentType
		contentType = &key
	}
	return editing.Patch{
		ContentType:          contentType,
		CategoryID:           changeOf(body.CategoryId),
		SecondaryCategoryIDs: body.SecondaryCategoryIds,
		Tags:                 body.Tags,
		Title:                changeOf(body.Title),
		IsPinned:             body.IsPinned,
		Annotations:          changeOf(body.Annotations),
		UserNote:             changeOf(body.UserNote),
		UserNoteBases:        basesOf(body.UserNoteBases),
		IsPrivate:            body.IsPrivate,
		Passage:              passageFromBody(body.Passage),
		RemovedPassage:       body.RemovedPassage,
	}
}

// passageFromBody maps the passage of a body, nil without one.
func passageFromBody(body *PassageChange) *fiche.Passage {
	if body == nil {
		return nil
	}
	return &fiche.Passage{
		ID: body.Id, Change: string(body.Change), AnalyzedAt: body.AnalyzedAt, Path: body.Path,
		HippoText: body.HippoText, HippoQuantity: changeOf(body.HippoQuantity).Value,
		Text: changeOf(body.Text).Value, Quantity: changeOf(body.Quantity).Value,
	}
}

// basesOf are the notes a change may have started from, nil for none: an absent list stays absent.
func basesOf(notes *[]nullable.Nullable[string]) *[]*string {
	if notes == nil {
		return nil
	}
	bases := make([]*string, len(*notes))
	for i, note := range *notes {
		bases[i] = changeOf(note).Value
	}
	return &bases
}

// changeOf is the store.Change of a nullable member: absent, null or its value.
func changeOf[T any](member nullable.Nullable[T]) store.Change[T] {
	switch {
	case !member.IsSpecified():
		return store.Change[T]{}
	case member.IsNull():
		return store.Change[T]{Set: true}
	default:
		value := member.GetOrEmpty()
		return store.Change[T]{Set: true, Value: &value}
	}
}

// editProblem maps a refusal of editing or of the store to its problem; false for any other
// error, a failure of the server.
func editProblem(err error, instance string) (UpdateItemResponseObject, bool) {
	var validation *editing.ValidationError
	switch {
	case errors.As(err, &validation):
		return updateItemProblem(http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.", instance), true
	case errors.Is(err, editing.ErrInvalidTag):
		return updateItemProblem(http.StatusBadRequest, problemTypeInvalidTag, "Invalid tag",
			"Un tag ne peut contenir que des lettres sans accent, des chiffres et des tirets.", instance), true
	case errors.Is(err, editing.ErrTooManyTags):
		return updateItemProblem(http.StatusBadRequest, problemTypeTooManyTags, "Too many tags",
			"Un élément porte 5 tags au plus.", instance), true
	case errors.Is(err, editing.ErrEmptyNote):
		return updateItemProblem(http.StatusBadRequest, problemTypeEmptyNote, "Empty note",
			"Le texte d'une note ne peut pas être vide.", instance), true
	case errors.Is(err, store.ErrUnknownCategory):
		return updateItemProblem(http.StatusBadRequest, problemTypeUnknownCategory, "Unknown category",
			"Cette catégorie n'existe pas.", instance), true
	case errors.Is(err, store.ErrNoMainCategory):
		return updateItemProblem(http.StatusBadRequest, problemTypeNoMainCategory, "No main category",
			"Un élément sans catégorie principale ne peut pas en avoir d'autres.", instance), true
	case errors.Is(err, store.ErrUnknownContentType):
		return updateItemProblem(http.StatusBadRequest, problemTypeUnknownContentType, "Unknown content type",
			"Ce type de contenu n'existe pas.", instance), true
	case errors.Is(err, store.ErrNotFound):
		return UpdateItem404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(newProblem(
			http.StatusNotFound, problemTypeBlank, "Not found", "Cet élément n'existe pas.", instance))}, true
	default:
		return nil, false
	}
}

// updateItemProblem is a 400 answer of PATCH /api/items/{item_id}.
func updateItemProblem(status int, problemType, title, detail, instance string) UpdateItemResponseObject {
	return UpdateItem400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(newProblem(
		status, problemType, title, detail, instance))}
}

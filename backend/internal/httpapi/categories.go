package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strconv"

	"github.com/oapi-codegen/nullable"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/classification"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// categoriesPath is the instance of the problems of POST and PATCH /api/categories, and the start
// of those of a category.
const categoriesPath = "/api/categories"

// categoryPath is the instance of the problems of the category id.
func categoryPath(id int64) string { return categoriesPath + "/" + strconv.FormatInt(id, 10) }

// ListCategories answers the categories of the authenticated user, active and proposed, as the
// sync answers them, GET /api/categories (E4-07). The rules of the six category operations live
// in internal/classification and the store; the handlers decode, map the refusals and encode
// (manage-categories design D3, D5).
func (h *handlers) ListCategories(ctx context.Context, _ ListCategoriesRequestObject) (ListCategoriesResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("list categories: no authenticated user")
	}
	categories, err := h.categories.List(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("list categories: %w", err)
	}
	list := CategoryList{Categories: make([]Category, 0, len(categories))}
	for _, c := range categories {
		list.Categories = append(list.Categories, categoryFromStore(c))
	}
	return ListCategories200JSONResponse(list), nil
}

// CreateCategory creates an active category of the authenticated user, POST /api/categories
// (E4-07, RG-72).
func (h *handlers) CreateCategory(ctx context.Context, request CreateCategoryRequestObject) (CreateCategoryResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("create category: no authenticated user")
	}
	if request.Body == nil {
		return createCategoryProblem(invalidCategoryRequest(categoriesPath)), nil
	}
	icon, ok := iconChange(request.Body.Icon)
	if !ok {
		return createCategoryProblem(invalidCategoryRequest(categoriesPath)), nil
	}
	created, err := h.categories.Create(ctx, userID, classification.Creation{
		Name: request.Body.Name, ParentID: changeOf(request.Body.ParentId).Value,
		Description: changeOf(request.Body.Description).Value, Color: changeOf(request.Body.Color).Value,
		Icon: icon.Value,
	})
	if err != nil {
		if problem, ok := categoryProblem(err, categoriesPath); ok {
			return createCategoryProblem(problem), nil
		}
		return nil, fmt.Errorf("create category: %w", err)
	}
	return CreateCategory201JSONResponse(categoryFromStore(created)), nil
}

// createCategoryProblem is problem as an answer of POST /api/categories.
func createCategoryProblem(problem Problem) CreateCategoryResponseObject {
	if problem.Status == http.StatusConflict {
		return CreateCategory409ApplicationProblemPlusJSONResponse(problem)
	}
	return CreateCategory400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}
}

// ArrangeCategories moves and orders categories of the authenticated user at once, PATCH
// /api/categories (RG-132). The nested members are checked before, by strictJSONBodies: a parent_id
// here is an id or an explicit null.
func (h *handlers) ArrangeCategories(ctx context.Context, request ArrangeCategoriesRequestObject) (ArrangeCategoriesResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("arrange categories: no authenticated user")
	}
	if request.Body == nil {
		return arrangeCategoriesProblem(invalidCategoryRequest(categoriesPath)), nil
	}
	if err := h.categories.Arrange(ctx, userID, arrangementFromBody(*request.Body)); err != nil {
		if problem, ok := categoryProblem(err, categoriesPath); ok {
			return arrangeCategoriesProblem(problem), nil
		}
		return nil, fmt.Errorf("arrange categories: %w", err)
	}
	return ArrangeCategories204Response{}, nil
}

// arrangementFromBody maps the decoded CategoryArrangement to the one of the store: an absent list
// stays nil, an empty one does not.
func arrangementFromBody(body CategoryArrangement) store.CategoryArrangement {
	var a store.CategoryArrangement
	if body.Moves != nil {
		a.Moves = make([]store.CategoryMove, 0, len(*body.Moves))
		for _, move := range *body.Moves {
			a.Moves = append(a.Moves, store.CategoryMove{ID: move.CategoryId, ParentID: changeOf(move.ParentId).Value})
		}
	}
	if body.Orders != nil {
		a.Orders = make([]store.CategoryOrder, 0, len(*body.Orders))
		for _, order := range *body.Orders {
			a.Orders = append(a.Orders, store.CategoryOrder{ParentID: changeOf(order.ParentId).Value, IDs: order.CategoryIds})
		}
	}
	return a
}

// arrangeCategoriesProblem is problem as an answer of PATCH /api/categories.
func arrangeCategoriesProblem(problem Problem) ArrangeCategoriesResponseObject {
	if problem.Status == http.StatusConflict {
		return ArrangeCategories409ApplicationProblemPlusJSONResponse(problem)
	}
	return ArrangeCategories400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}
}

// UpdateCategory renames, moves, describes, recolours or accepts a category of the authenticated
// user, PATCH /api/categories/{category_id} (E4-07, RG-72, RG-74). A null for a member the
// contract does not declare nullable is refused before, by strictJSONBodies.
func (h *handlers) UpdateCategory(ctx context.Context, request UpdateCategoryRequestObject) (UpdateCategoryResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("update category: no authenticated user")
	}
	instance := categoryPath(request.CategoryId)
	if request.Body == nil {
		return updateCategoryProblem(invalidCategoryRequest(instance)), nil
	}
	edit, ok := categoryEditFromBody(*request.Body)
	if !ok {
		return updateCategoryProblem(invalidCategoryRequest(instance)), nil
	}
	updated, err := h.categories.Edit(ctx, userID, request.CategoryId, edit)
	if err != nil {
		if problem, ok := categoryProblem(err, instance); ok {
			return updateCategoryProblem(problem), nil
		}
		return nil, fmt.Errorf("update category: %w", err)
	}
	return UpdateCategory200JSONResponse(categoryFromStore(updated)), nil
}

// categoryEditFromBody maps the decoded CategoryPatch to the edit of classification: absent
// members stay absent, an explicit null of a nullable member clears it. It is false for an icon out
// of the list.
func categoryEditFromBody(body CategoryPatch) (classification.Edit, bool) {
	icon, ok := iconChange(body.Icon)
	if !ok {
		return classification.Edit{}, false
	}
	edit := classification.Edit{
		Name: body.Name, ParentID: changeOf(body.ParentId), Description: changeOf(body.Description), Color: changeOf(body.Color), Icon: icon,
	}
	if body.Status != nil {
		status := string(*body.Status)
		edit.Status = &status
	}
	return edit, true
}

// iconChange is the change of an icon sent by the user, false for a key out of the contract's list,
// which the generated decoder does not check. It is the one form of a category checked here and not
// in internal/classification: the list belongs to the contract (category-icons design D2).
func iconChange(member nullable.Nullable[CategoryIcon]) (store.Change[string], bool) {
	change := changeOf(member)
	if change.Value != nil && !change.Value.Valid() {
		return store.Change[string]{}, false
	}
	return store.Change[string]{Set: change.Set, Value: (*string)(change.Value)}, true
}

// updateCategoryProblem is problem as an answer of PATCH /api/categories/{category_id}.
func updateCategoryProblem(problem Problem) UpdateCategoryResponseObject {
	switch problem.Status {
	case http.StatusNotFound:
		return UpdateCategory404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(problem)}
	case http.StatusConflict:
		return UpdateCategory409ApplicationProblemPlusJSONResponse(problem)
	default:
		return UpdateCategory400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}
	}
}

// DeleteCategory deletes an empty category of the authenticated user for good, DELETE
// /api/categories/{category_id} (E4-07, RG-74). A category already deleted or merged, and not
// purged yet, answers 204 too; an unknown, purged or another user's one answers 404 (RG-90).
func (h *handlers) DeleteCategory(ctx context.Context, request DeleteCategoryRequestObject) (DeleteCategoryResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("delete category: no authenticated user")
	}
	err := h.categories.Delete(ctx, userID, request.CategoryId)
	if err != nil {
		problem, ok := categoryProblem(err, categoryPath(request.CategoryId))
		switch {
		case ok && problem.Status == http.StatusNotFound:
			return DeleteCategory404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(problem)}, nil
		case ok && problem.Status == http.StatusConflict:
			return DeleteCategory409ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}, nil
		}
		return nil, fmt.Errorf("delete category: %w", err)
	}
	return DeleteCategory204Response{}, nil
}

// MergeCategory merges a category of the authenticated user into another, POST
// /api/categories/{category_id}/merge (E4-07, RG-72, RG-74), and answers the target. A merge
// already done, sent again, answers it too.
func (h *handlers) MergeCategory(ctx context.Context, request MergeCategoryRequestObject) (MergeCategoryResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("merge category: no authenticated user")
	}
	instance := categoryPath(request.CategoryId) + "/merge"
	if request.Body == nil {
		return mergeCategoryProblem(invalidCategoryRequest(instance)), nil
	}
	target, err := h.categories.Merge(ctx, userID, request.CategoryId, request.Body.TargetId)
	if err != nil {
		if problem, ok := categoryProblem(err, instance); ok {
			return mergeCategoryProblem(problem), nil
		}
		return nil, fmt.Errorf("merge category: %w", err)
	}
	return MergeCategory200JSONResponse(categoryFromStore(target)), nil
}

// mergeCategoryProblem is problem as an answer of POST /api/categories/{category_id}/merge.
func mergeCategoryProblem(problem Problem) MergeCategoryResponseObject {
	if problem.Status == http.StatusNotFound {
		return MergeCategory404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(problem)}
	}
	return MergeCategory400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}
}

// categoryProblem maps a refusal of classification or of the store to its problem; false for any
// other error, a failure of the server. A problem never quotes a value received.
func categoryProblem(err error, instance string) (Problem, bool) {
	var validation *classification.ValidationError
	switch {
	case errors.As(err, &validation):
		return invalidCategoryRequest(instance), true
	case errors.Is(err, store.ErrNotFound):
		return newProblem(http.StatusNotFound, problemTypeBlank, "Not found", "Cette catégorie n'existe pas.", instance), true
	case errors.Is(err, store.ErrUnknownCategory):
		return newProblem(http.StatusBadRequest, problemTypeUnknownCategory, "Unknown category",
			"La catégorie choisie n'existe pas.", instance), true
	case errors.Is(err, store.ErrCategoryLoop):
		return newProblem(http.StatusBadRequest, problemTypeCategoryLoop, "Category loop",
			"Une catégorie ne peut être placée ni sous elle-même ni sous une de ses sous-catégories.", instance), true
	case errors.Is(err, store.ErrInvalidMergeTarget):
		return newProblem(http.StatusBadRequest, problemTypeInvalidMergeTarget, "Invalid merge target",
			"Une catégorie ne peut être fusionnée ni dans elle-même ni dans une de ses sous-catégories.", instance), true
	case errors.Is(err, store.ErrNameTaken):
		return newProblem(http.StatusConflict, problemTypeNameTaken, "Name taken",
			"Une autre catégorie porte déjà ce nom à cet endroit.", instance), true
	case errors.Is(err, store.ErrCategoryNotEmpty):
		return newProblem(http.StatusConflict, problemTypeCategoryNotEmpty, "Category not empty",
			"Seule une catégorie sans élément ni sous-catégorie peut être supprimée.", instance), true
	default:
		return Problem{}, false
	}
}

// invalidCategoryRequest is the problem of a request outside the contract.
func invalidCategoryRequest(instance string) Problem {
	return newProblem(http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.", instance)
}

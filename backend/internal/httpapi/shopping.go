package httpapi

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"unicode/utf8"

	"github.com/oklog/ulid/v2"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The shopping list (RG-109, shopping-list design D2). What each change does lives in the store;
// the handlers check the bounds the contract declares, which the generated code does not. Nothing
// of the list is logged but counts, nor quoted in a refusal (ADR-0027).

// shoppingChangesPath is the path of the changes, the instance of their problems.
const shoppingChangesPath = "/api/shopping-list/changes"

// Bounds of a ShoppingChanges body; the texts are counted in characters.
const (
	maxShoppingChanges = 100
	maxShoppingLines   = 200 // of a put_recipe
	maxShoppingIDs     = 500 // of a tick or a remove
	maxShoppingName    = 500 // the title of a recipe, too
	maxQuantityLength  = 200
)

// GetShoppingList answers the list of the authenticated user, GET /api/shopping-list.
func (h *handlers) GetShoppingList(ctx context.Context, _ GetShoppingListRequestObject) (GetShoppingListResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("get shopping list: no authenticated user")
	}
	lines, err := h.shopping.ShoppingList(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("get shopping list: %w", err)
	}
	return GetShoppingList200JSONResponse{Body: shoppingListOf(lines), Headers: GetShoppingList200ResponseHeaders{CacheControl: noStore()}}, nil
}

// ChangeShoppingList applies changes to the list of the authenticated user, all or nothing, and
// answers it whole, POST /api/shopping-list/changes. The members missing, undeclared, null or given
// twice are refused before, at any depth, by strictJSONBodies.
func (h *handlers) ChangeShoppingList(ctx context.Context, request ChangeShoppingListRequestObject) (ChangeShoppingListResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("change shopping list: no authenticated user")
	}
	if request.Body == nil {
		return invalidShoppingChanges(), nil
	}
	changes, ok := shoppingChangesOf(*request.Body)
	if !ok {
		return invalidShoppingChanges(), nil
	}
	lines, err := h.shopping.ChangeShoppingList(ctx, userID, changes)
	if err != nil {
		return nil, err // it names the operation already
	}
	h.logger.InfoContext(ctx, "change shopping list", slog.Int("changes", len(changes)), slog.Int("lines", len(lines)))
	return ChangeShoppingList200JSONResponse{Body: shoppingListOf(lines), Headers: ChangeShoppingList200ResponseHeaders{CacheControl: noStore()}}, nil
}

// invalidShoppingChanges is the answer to changes outside the contract. It does not tell which one:
// the app sends them one by one to find it (design D3).
func invalidShoppingChanges() ChangeShoppingListResponseObject {
	return ChangeShoppingList400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(newProblem(
		http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.", shoppingChangesPath))}
}

// shoppingChangesOf maps the decoded changes to those of the store, false when one of them is
// outside the contract.
func shoppingChangesOf(body ShoppingChanges) ([]store.ShoppingChange, bool) {
	if !within(len(body.Changes), maxShoppingChanges) {
		return nil, false
	}
	changes := make([]store.ShoppingChange, 0, len(body.Changes))
	for _, c := range body.Changes {
		change, ok := shoppingChangeOf(c)
		if !ok {
			return nil, false
		}
		changes = append(changes, change)
	}
	return changes, true
}

// shoppingChangeOf maps a change, false unless it has its id and exactly one other member, each
// within its bounds.
func shoppingChangeOf(c ShoppingChange) (store.ShoppingChange, bool) {
	change, members, valid := store.ShoppingChange{ID: c.Id}, 0, isULID(c.Id)
	if c.PutRecipe != nil {
		put, ok := shoppingRecipeOf(*c.PutRecipe)
		change.PutRecipe, members, valid = &put, members+1, valid && ok
	}
	if c.AddLine != nil {
		change.AddLine, members = &store.ShoppingAddedLine{ID: c.AddLine.Id, Name: c.AddLine.Name}, members+1
		valid = valid && isULID(c.AddLine.Id) && isShoppingName(c.AddLine.Name)
	}
	if c.Tick != nil {
		change.Tick, members = &store.ShoppingTick{IDs: c.Tick.Ids, Ticked: c.Tick.Ticked}, members+1
		valid = valid && areShoppingIDs(c.Tick.Ids)
	}
	if c.Remove != nil {
		change.Remove, members = c.Remove.Ids, members+1
		valid = valid && areShoppingIDs(c.Remove.Ids)
	}
	return change, valid && members == 1
}

// shoppingRecipeOf maps a put_recipe, false when it is out of its bounds or holds the same line
// twice.
func shoppingRecipeOf(r ShoppingRecipe) (store.ShoppingRecipeLines, bool) {
	put := store.ShoppingRecipeLines{
		ShoppingRecipe: store.ShoppingRecipe{ItemID: r.ItemId, Title: r.Title, Portions: changeOf(r.Portions).Value, Factor: r.Factor},
		Lines:          make([]store.ShoppingIngredient, 0, len(r.Lines)),
	}
	if !isULID(r.ItemId) || !isShoppingName(r.Title) || r.Factor <= 0 || (put.Portions != nil && *put.Portions < 1) ||
		!within(len(r.Lines), maxShoppingLines) {
		return put, false
	}
	seen := make(map[string]bool, len(r.Lines))
	for _, line := range r.Lines {
		quantity := changeOf(line.Quantity).Value
		if !isULID(line.Id) || seen[line.Id] || !isShoppingName(line.Name) ||
			(quantity != nil && utf8.RuneCountInString(*quantity) > maxQuantityLength) {
			return put, false
		}
		seen[line.Id] = true
		put.Lines = append(put.Lines, store.ShoppingIngredient{ID: line.Id, Name: line.Name, Quantity: quantity})
	}
	return put, true
}

// within tells whether n is from 1 to most.
func within(n, most int) bool { return n >= 1 && n <= most }

func isShoppingName(text string) bool { return within(utf8.RuneCountInString(text), maxShoppingName) }

func areShoppingIDs(ids []Ulid) bool {
	if !within(len(ids), maxShoppingIDs) {
		return false
	}
	for _, id := range ids {
		if !isULID(id) {
			return false
		}
	}
	return true
}

// isULID tells whether id is a ULID in its canonical form, as the client_id of a capture
// (internal/capture).
func isULID(id Ulid) bool {
	parsed, err := ulid.ParseStrict(id)
	return err == nil && parsed.String() == id
}

// shoppingListOf maps the lines to the ShoppingList of the contract: an empty array, never null.
func shoppingListOf(lines []store.ShoppingLine) ShoppingList {
	list := ShoppingList{Lines: make([]ShoppingLine, 0, len(lines))}
	for _, l := range lines {
		line := ShoppingLine{
			Id: l.ID, Name: l.Name, Quantity: nullableOf(l.Quantity), Ticked: l.Ticked,
			ItemId: nullableOf[Ulid](nil), RecipeTitle: nullableOf[string](nil), Portions: nullableOf[int](nil), Factor: nullableOf[float64](nil),
		}
		if l.Recipe != nil {
			line.ItemId, line.RecipeTitle = nullableOf(&l.Recipe.ItemID), nullableOf(&l.Recipe.Title)
			line.Portions, line.Factor = nullableOf(l.Recipe.Portions), nullableOf(&l.Recipe.Factor)
		}
		list.Lines = append(list.Lines, line)
	}
	return list
}

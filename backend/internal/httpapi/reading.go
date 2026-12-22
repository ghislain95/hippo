package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/library"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// ListItems lists, filters and searches the items of the authenticated user, GET /api/items
// (E4-01). The rules (bounds, words of q, order, cursor) belong to internal/library. A problem
// never quotes q nor the cursor: its instance is the path without the query string, and an
// unexpected error, logged by the server, holds neither (read-api design D16).
func (h *handlers) ListItems(ctx context.Context, request ListItemsRequestObject) (ListItemsResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("list items: no authenticated user")
	}
	params := request.Params
	req := library.ListRequest{
		Q: params.Q, TypeKey: params.Type, CategoryID: params.Category,
		Status: stringOf(params.Status), ReadStatus: stringOf(params.ReadStatus),
		Pinned: params.Pinned, Unsorted: params.Unsorted, Cursor: params.Cursor, Limit: params.Limit,
	}
	if params.Tag != nil {
		req.TagIDs = *params.Tag
	}
	page, err := h.library.List(ctx, userID, req)
	var validation *library.ValidationError
	switch {
	case errors.As(err, &validation), errors.Is(err, library.ErrBadCursor):
		return ListItems400ApplicationProblemPlusJSONResponse{BadRequestApplicationProblemPlusJSONResponse(newProblem(
			http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.", itemsPath))}, nil
	case err != nil:
		return nil, fmt.Errorf("list items: %w", err)
	}
	summaries := make([]ItemSummary, 0, len(page.Items))
	for _, item := range page.Items {
		summaries = append(summaries, itemSummaryFromStore(item))
	}
	return ListItems200JSONResponse{Items: summaries, NextCursor: nullableOf(page.NextCursor)}, nil
}

// GetItem answers the complete item of the authenticated user, GET /api/items/{item_id}
// (E4-02): the Item that capture and PATCH answer, never its extracted content. An unknown,
// deleted, another user's or malformed id answers 404, as PATCH does (RG-90, read-api design
// D10). A stored fiche that does not decode answers 500, logged with the item id only (D15).
func (h *handlers) GetItem(ctx context.Context, request GetItemRequestObject) (GetItemResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("get item: no authenticated user")
	}
	item, err := h.library.Item(ctx, userID, request.ItemId)
	if errors.Is(err, store.ErrNotFound) {
		return GetItem404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(newProblem(
			http.StatusNotFound, problemTypeBlank, "Not found", "Cet élément n'existe pas.", itemsPath+"/"+request.ItemId))}, nil
	}
	if err != nil {
		// No item id here: the path segment is the client's, not checked as a ULID.
		return nil, fmt.Errorf("get item: %w", err)
	}
	answer, err := itemFromStore(item)
	if err != nil {
		return nil, fmt.Errorf("get item: %w", err)
	}
	return GetItem200JSONResponse(answer), nil
}

// itemSummaryFromStore maps a stored item to the ItemSummary of a list: its classification
// (type key, main category, ids of the others and of the live tags ascending), never its fiche, note
// nor extracted content. Every nullable member is set explicitly, as in itemFromStore.
func itemSummaryFromStore(item store.Item) ItemSummary {
	return ItemSummary{
		Id:                   item.ID,
		Kind:                 ItemKind(item.Kind),
		Title:                item.Title,
		Url:                  nullableOf(item.URL),
		SiteName:             nullableOf(item.SiteName),
		IsPrivate:            item.IsPrivate,
		LinkOnly:             item.LinkOnly,
		IsPinned:             item.IsPinned,
		Status:               ProcessingStatus(item.Status),
		ReadStatus:           ReadStatus(item.ReadStatus),
		ReadProgress:         item.ReadProgress,
		ReadProgressAt:       nullableOf(item.ReadProgressAt),
		ReadingMinutes:       nullableOf(intOf(item.ReadingMinutes)),
		ContentOk:            nullableOf(item.ContentOK),
		ContentType:          nullableOf(item.TypeKey),
		CategoryId:           nullableOf(item.CategoryID),
		SecondaryCategoryIds: idsOf(item.SecondaryCategoryIDs),
		TagIds:               idsOf(item.TagIDs),
		Cover:                nullableOf(coverFromStore(item.Cover)),
		CreatedAt:            item.CreatedAt,
		UpdatedAt:            item.UpdatedAt,
	}
}

// idsOf is ids as a member of an answer: [] and never null.
func idsOf(ids []int64) []int64 {
	if ids == nil {
		return []int64{}
	}
	return ids
}

// stringOf is the value of an enum parameter as a plain string, nil when absent.
func stringOf[E ~string](value *E) *string {
	if value == nil {
		return nil
	}
	converted := string(*value)
	return &converted
}

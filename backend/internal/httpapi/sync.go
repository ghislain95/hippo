package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strconv"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/library"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// syncPath is the instance of the problems of the sync: the path, never the query string, which
// holds the token and the cursor.
const syncPath = "/api/sync"

// problemTypeSyncExpired is the answer to a token or cursor that no longer matches the database
// (ADR-0035): the app drops its cache and syncs everything again.
const problemTypeSyncExpired = "urn:hippo:problem:sync-expired"

// SyncChanges answers a page of the offline sync of the authenticated user, GET /api/sync
// (E4-09). The rules (token, cursor, bound, expiry, default colour) belong to internal/library;
// the handler maps errors and rows. A problem never quotes the token nor the cursor, and an
// unexpected error, logged by the server, holds neither (read-api design D16). A stored fiche
// that does not decode fails the page with 500, logged with the item id only (D15).
func (h *handlers) SyncChanges(ctx context.Context, request SyncChangesRequestObject) (SyncChangesResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("sync: no authenticated user")
	}
	params := request.Params
	res, err := h.library.Sync(ctx, userID, library.SyncRequest{Token: params.SyncToken, Cursor: params.Cursor, Limit: params.Limit})
	var validation *library.ValidationError
	switch {
	case errors.As(err, &validation), errors.Is(err, library.ErrBadCursor), errors.Is(err, library.ErrBadToken):
		return SyncChanges400ApplicationProblemPlusJSONResponse{BadRequestApplicationProblemPlusJSONResponse(newProblem(
			http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.", syncPath))}, nil
	case errors.Is(err, library.ErrSyncExpired):
		return SyncChanges410ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(newProblem(
			http.StatusGone, problemTypeSyncExpired, "Sync expired",
			"La synchronisation a expiré : videz le cache et synchronisez tout de nouveau.", syncPath))}, nil
	case err != nil:
		return nil, fmt.Errorf("sync: %w", err)
	}
	page, err := syncPageOf(res)
	if err != nil {
		return nil, fmt.Errorf("sync: %w", err)
	}
	return SyncChanges200JSONResponse(page), nil
}

// syncPageOf maps a page of the library to the SyncPage of the contract: every array empty,
// never null; tombstones with their id (a content type's key) and deletion date only (RG-79).
func syncPageOf(res library.SyncResult) (SyncPage, error) {
	page := SyncPage{
		Items: make([]Item, 0, len(res.Items)), Categories: make([]Category, 0, len(res.Categories)),
		ContentTypes: make([]ContentType, 0, len(res.ContentTypes)), Tags: make([]Tag, 0, len(res.Tags)),
		NextCursor: nullableOf(res.NextCursor), SyncToken: nullableOf(res.Token),
		// Set explicitly: a Nullable left unset marshals the zero value, the year 1, not null.
		LastReviewAt: nullableOf(res.LastReviewAt),
	}
	page.Deleted.Items, page.Deleted.Categories = []ItemTombstone{}, []IdTombstone{}
	page.Deleted.ContentTypes, page.Deleted.Tags = []KeyTombstone{}, []IdTombstone{}
	for _, item := range res.Items {
		mapped, err := itemFromStore(item)
		if err != nil {
			return SyncPage{}, err
		}
		page.Items = append(page.Items, mapped)
	}
	for _, c := range res.Categories {
		page.Categories = append(page.Categories, categoryFromStore(c))
	}
	for _, ct := range res.ContentTypes {
		page.ContentTypes = append(page.ContentTypes, contentTypeFromStore(ct))
	}
	for _, tag := range res.Tags {
		page.Tags = append(page.Tags, tagFromStore(tag))
	}
	for _, tomb := range res.Tombstones {
		switch tomb.Rank {
		case store.RankItem:
			page.Deleted.Items = append(page.Deleted.Items, ItemTombstone{Id: tomb.ID, DeletedAt: tomb.DeletedAt})
		case store.RankContentType:
			page.Deleted.ContentTypes = append(page.Deleted.ContentTypes, KeyTombstone{Id: tomb.ID, DeletedAt: tomb.DeletedAt})
		case store.RankCategory, store.RankTag:
			id, err := strconv.ParseInt(tomb.ID, 10, 64)
			if err != nil {
				return SyncPage{}, fmt.Errorf("tombstone of rank %d: id not an integer: %w", tomb.Rank, err)
			}
			if tomb.Rank == store.RankCategory {
				page.Deleted.Categories = append(page.Deleted.Categories, IdTombstone{Id: id, DeletedAt: tomb.DeletedAt})
			} else {
				page.Deleted.Tags = append(page.Deleted.Tags, IdTombstone{Id: id, DeletedAt: tomb.DeletedAt})
			}
		default:
			return SyncPage{}, fmt.Errorf("tombstone of unknown rank %d", tomb.Rank)
		}
	}
	return page, nil
}

// categoryFromStore maps a category of the store, its counts and colours read with it, to the
// Category of the contract.
func categoryFromStore(c store.SyncCategory) Category {
	return Category{
		Id: c.ID, Name: c.Name, Description: nullableOf(c.Description), ParentId: nullableOf(c.ParentID),
		Status: ProposalStatus(c.Status), ProposalReason: nullableOf(c.ProposalReason), Color: nullableOf(c.Color),
		DisplayColor: c.DisplayColor(), Icon: nullableOf((*CategoryIcon)(c.Icon)), DisplayIcon: CategoryIcon(c.DisplayIcon()),
		Position:  nullableOf(c.Position),
		ItemCount: c.ItemCount, CreatedAt: c.CreatedAt, UpdatedAt: c.UpdatedAt,
	}
}

// contentTypeFromStore maps a content type of the store, its count read with it, to the
// ContentType of the contract.
func contentTypeFromStore(ct store.SyncContentType) ContentType {
	return ContentType{
		Key: ct.Key, Name: ct.Name, Description: nullableOf(ct.Description), Status: ProposalStatus(ct.Status), HasTemplate: ct.HasTemplate,
		ProposalReason: nullableOf(ct.ProposalReason), ItemCount: ct.ItemCount,
	}
}

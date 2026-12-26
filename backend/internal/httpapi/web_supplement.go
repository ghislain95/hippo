package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// RemoveWebSupplement removes for good what the AI found on the web about an item of the authenticated
// user, DELETE /api/items/{item_id}/web-supplement (E9-12, RG-143, web-supplement design D12), and
// answers 204, also for a supplement the user removed already. An item unknown, deleted, another user's
// or without supplement and a malformed identifier answer the same 404 (RG-90).
func (h *handlers) RemoveWebSupplement(ctx context.Context, request RemoveWebSupplementRequestObject) (RemoveWebSupplementResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("remove web supplement: no authenticated user")
	}
	err := h.items.RemoveWebSupplement(ctx, userID, request.ItemId)
	switch {
	case errors.Is(err, store.ErrNotFound):
		return RemoveWebSupplement404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(newProblem(
			http.StatusNotFound, problemTypeBlank, "Not found", "Cet élément n'a rien de trouvé sur le web.",
			itemsPath+"/"+request.ItemId+"/web-supplement"))}, nil
	case err != nil:
		// No item id here: the path segment is the client's, not checked as a ULID.
		return nil, fmt.Errorf("remove web supplement: %w", err)
	}
	return RemoveWebSupplement204Response{}, nil
}

// supplementFromStore maps what was found on the web about an item, nil without any.
func supplementFromStore(found *store.WebSupplement) *WebSupplement {
	if found == nil {
		return nil
	}
	return &WebSupplement{SearchedAt: found.SearchedAt, Sentences: sentencesFromStore(found.Sentences)}
}

// sentencesFromStore maps sentences found on the web, each with its pages; never null.
func sentencesFromStore(found []store.WebSentence) []WebSentence {
	sentences := make([]WebSentence, len(found))
	for i, sentence := range found {
		sources := make([]WebSource, len(sentence.Sources))
		for j, page := range sentence.Sources {
			sources[j] = WebSource{Site: page.Site, Url: page.URL}
		}
		sentences[i] = WebSentence{Text: sentence.Text, Sources: sources}
	}
	return sentences
}

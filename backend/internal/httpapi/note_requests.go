package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// RemoveRequestAnswer removes the answer to what the capture note of an item of the authenticated user
// asks, DELETE /api/items/{item_id}/requests/{kind}?answered_at= (E7-06, RG-158, capture-note design D17),
// and answers 204, also for an answer the user removed already. An item unknown, deleted, another user's,
// without answer of this kind or with another one than that of this date, a malformed identifier and an
// unknown kind answer the same 404 (RG-90); a missing or malformed date, 400.
func (h *handlers) RemoveRequestAnswer(ctx context.Context, request RemoveRequestAnswerRequestObject) (RemoveRequestAnswerResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("remove request answer: no authenticated user")
	}
	if request.Params.AnsweredAt.IsZero() { // the generated code reads an empty value as no error
		return RemoveRequestAnswer400ApplicationProblemPlusJSONResponse{BadRequestApplicationProblemPlusJSONResponse(newProblem(
			http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.",
			itemsPath+"/"+request.ItemId+"/requests/"+string(request.Kind)))}, nil
	}
	err := h.items.RemoveRequestAnswer(ctx, userID, request.ItemId, string(request.Kind), request.Params.AnsweredAt)
	switch {
	case errors.Is(err, store.ErrNotFound):
		return RemoveRequestAnswer404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(newProblem(
			http.StatusNotFound, problemTypeBlank, "Not found", "Cet élément n'a pas de réponse à cette demande.",
			itemsPath+"/"+request.ItemId+"/requests/"+string(request.Kind)))}, nil
	case err != nil:
		// No item id here: the path segment is the client's, not checked as a ULID.
		return nil, fmt.Errorf("remove request answer: %w", err)
	}
	return RemoveRequestAnswer204Response{}, nil
}

// requestsFromStore maps what the capture note of an item asks, the search first; never null.
func requestsFromStore(requests []store.NoteRequest) []NoteRequest {
	mapped := make([]NoteRequest, len(requests))
	for i, r := range requests {
		mapped[i] = NoteRequest{
			Kind: NoteRequestKind(r.Kind), State: NoteRequestState(r.State), StateAt: r.StateAt,
			Asked: nullableOf(r.Asked), Answer: nullableOf(answerFromStore(r.Answer)),
		}
	}
	return mapped
}

// answerFromStore maps the answer to a request, nil without any; its lists are never null.
func answerFromStore(answer *store.RequestAnswer) *NoteRequestAnswer {
	if answer == nil {
		return nil
	}
	compared := make([]ComparedFiche, len(answer.Compared))
	for i, fiche := range answer.Compared {
		rows := make([]ComparedRow, len(fiche.Rows))
		for j, row := range fiche.Rows {
			rows[j] = ComparedRow{Aspect: row.Aspect, Here: row.Here, Other: row.Other}
		}
		compared[i] = ComparedFiche{ItemId: fiche.ItemID, Rows: rows}
	}
	return &NoteRequestAnswer{
		Asked: answer.Asked, AnsweredAt: answer.AnsweredAt, Sentences: sentencesFromStore(answer.Sentences), Compared: compared,
	}
}

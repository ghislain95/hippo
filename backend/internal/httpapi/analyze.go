package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// French details of the refusals of an immediate analysis and of « Relancer » (design D1, D9 of
// analyze-and-retry): shown as they are by the app.
const (
	detailNotFound     = "Cet élément n'existe pas."
	detailPrivate      = "Cet élément est privé : il n'est jamais envoyé à l'IA ni réanalysé."
	detailLinkOnly     = "Le site de cet élément refuse l'IA : il n'est jamais envoyé à l'IA."
	detailNotReady     = "Cet élément est encore en cours d'extraction."
	detailSubmitted    = "Cet élément part déjà dans le batch de cette nuit."
	detailBusy         = "Une analyse est déjà en cours, elle peut durer quelques minutes. Réessaie plus tard."
	detailBudget       = "Le budget IA du mois est atteint : l'analyse reprendra le 1er du mois prochain."
	detailUnavailable  = "L'IA ne peut pas répondre pour l'instant : rien n'a été modifié, réessaie plus tard."
	detailNotRetryable = "Seul un élément en échec ou déjà analysé peut être relancé."
)

// refusal is the status, problem type, title and detail of an error of Analyses; ok is false
// for an error that is none of them (a 500).
func refusal(err error) (status int, problemType, title, detail string, ok bool) {
	switch {
	case errors.Is(err, store.ErrNotFound):
		return http.StatusNotFound, problemTypeBlank, "Not found", detailNotFound, true
	case errors.Is(err, analysis.ErrPrivate):
		return http.StatusConflict, problemTypePrivateItem, "Private item", detailPrivate, true
	case errors.Is(err, analysis.ErrLinkOnly):
		return http.StatusConflict, problemTypeLinkOnlyItem, "Link-only item", detailLinkOnly, true
	case errors.Is(err, analysis.ErrNotReady):
		return http.StatusConflict, problemTypeNotReady, "Item not ready", detailNotReady, true
	case errors.Is(err, analysis.ErrSubmitted):
		return http.StatusConflict, problemTypeAlreadySubmitted, "Item already submitted", detailSubmitted, true
	case errors.Is(err, analysis.ErrBusy):
		return http.StatusConflict, problemTypeAnalysisBusy, "Another analysis is running", detailBusy, true
	case errors.Is(err, analysis.ErrBudgetReached):
		return http.StatusConflict, problemTypeBudgetExceeded, "Monthly AI budget reached", detailBudget, true
	case errors.Is(err, analysis.ErrUnavailable):
		return http.StatusServiceUnavailable, problemTypeAnalysisDown, "Analysis unavailable", detailUnavailable, true
	case errors.Is(err, analysis.ErrNotRetryable):
		return http.StatusConflict, problemTypeNotRetryable, "Item not retryable", detailNotRetryable, true
	}
	return 0, "", "", "", false
}

// AnalyzeItem analyses an item of the authenticated user now, POST
// /api/items/{item_id}/analyze (E3-06): the handler calls the analysis and maps its refusals;
// whatever the outcome of the AI's response, a written item answers 200. The request waits for
// the call, its write deadline extended by boundTransfers.
func (h *handlers) AnalyzeItem(ctx context.Context, request AnalyzeItemRequestObject) (AnalyzeItemResponseObject, error) {
	instance := itemsPath + "/" + request.ItemId + "/analyze"
	if h.analyses == nil {
		return AnalyzeItem503ApplicationProblemPlusJSONResponse(newProblem(http.StatusServiceUnavailable,
			problemTypeAnalysisDown, "Analysis unavailable", detailUnavailable, instance)), nil
	}
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("analyze item: no authenticated user")
	}
	item, err := h.analyses.Analyze(ctx, userID, request.ItemId)
	if err != nil {
		status, problemType, title, detail, known := refusal(err)
		problem := newProblem(status, problemType, title, detail, instance)
		switch {
		case !known:
			// No item id here: the path segment is the client's, not checked as a ULID.
			return nil, fmt.Errorf("analyze item: %w", err)
		case status == http.StatusNotFound:
			return AnalyzeItem404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(problem)}, nil
		case status == http.StatusServiceUnavailable:
			return AnalyzeItem503ApplicationProblemPlusJSONResponse(problem), nil
		case problemType == problemTypeNotRetryable:
			return nil, fmt.Errorf("analyze item: %w", err) // never an outcome of an analysis
		}
		return AnalyzeItem409ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}, nil
	}
	answer, err := itemFromStore(item)
	if err != nil {
		return nil, fmt.Errorf("analyze item: %w", err)
	}
	return AnalyzeItem200JSONResponse(answer), nil
}

// RetryItem puts an item of the authenticated user back in the nightly queue, POST
// /api/items/{item_id}/retry (« Relancer », E3-07). Nothing is sent to the AI.
func (h *handlers) RetryItem(ctx context.Context, request RetryItemRequestObject) (RetryItemResponseObject, error) {
	if h.analyses == nil {
		return nil, errors.New("retry item: no analysis wired")
	}
	instance := itemsPath + "/" + request.ItemId + "/retry"
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("retry item: no authenticated user")
	}
	item, err := h.analyses.Retry(ctx, userID, request.ItemId)
	if err != nil {
		status, problemType, title, detail, known := refusal(err)
		problem := newProblem(status, problemType, title, detail, instance)
		switch {
		case !known || status == http.StatusServiceUnavailable:
			return nil, fmt.Errorf("retry item: %w", err)
		case status == http.StatusNotFound:
			return RetryItem404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(problem)}, nil
		}
		return RetryItem409ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}, nil
	}
	answer, err := itemFromStore(item)
	if err != nil {
		return nil, fmt.Errorf("retry item: %w", err)
	}
	return RetryItem200JSONResponse(answer), nil
}

package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/review"
)

// GetReview answers what the authenticated user has to review, GET /api/review (E4-06): the
// items as a list shows them, the proposals as the sync answers them. The rules belong to
// internal/review and the store; the handler maps rows.
func (h *handlers) GetReview(ctx context.Context, _ GetReviewRequestObject) (GetReviewResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("review: no authenticated user")
	}
	r, err := h.reviews.Read(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("review: %w", err)
	}
	return GetReview200JSONResponse(reviewOf(r)), nil
}

// reviewDonePath is the instance of the problems of a completion.
const reviewDonePath = "/api/review/done"

// CompleteReview records the date up to which the authenticated user has seen the analysed items,
// POST /api/review/done (E4-06), and answers the stored date. The body was decoded strictly by
// the middleware; internal/review refuses the dates outside the contract and holds the rule. A
// problem never quotes the date.
func (h *handlers) CompleteReview(ctx context.Context, request CompleteReviewRequestObject) (CompleteReviewResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("complete review: no authenticated user")
	}
	if request.Body == nil {
		return completeReviewBadRequest(), nil
	}
	stored, err := h.reviews.Complete(ctx, userID, request.Body.ReviewedUntil)
	var validation *review.ValidationError
	switch {
	case errors.As(err, &validation):
		return completeReviewBadRequest(), nil
	case err != nil:
		return nil, fmt.Errorf("complete review: %w", err)
	}
	return CompleteReview200JSONResponse{LastReviewAt: stored}, nil
}

func completeReviewBadRequest() CompleteReviewResponseObject {
	return CompleteReview400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(newProblem(
		http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.", reviewDonePath))}
}

// reviewOf maps a review to the Review of the contract: every array empty, never null.
func reviewOf(r review.Review) Review {
	mapped := Review{
		Items:                make([]ItemSummary, 0, len(r.Items)),
		ProposedCategories:   make([]Category, 0, len(r.ProposedCategories)),
		ProposedContentTypes: make([]ContentType, 0, len(r.ProposedContentTypes)),
		LastReviewAt:         nullableOf(r.LastReviewAt),
		ReviewedUntil:        nullableOf(r.ReviewedUntil),
	}
	for _, item := range r.Items {
		mapped.Items = append(mapped.Items, itemSummaryFromStore(item))
	}
	for _, c := range r.ProposedCategories {
		mapped.ProposedCategories = append(mapped.ProposedCategories, categoryFromStore(c))
	}
	for _, ct := range r.ProposedContentTypes {
		mapped.ProposedContentTypes = append(mapped.ProposedContentTypes, contentTypeFromStore(ct))
	}
	return mapped
}

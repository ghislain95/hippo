package httpapi

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The followed events of the editions and their threads (RG-128, news-follow design D3 to D5).
// What a gesture does lives in the store; the handlers check the form the contract declares, which
// the generated code does not. Nothing of a follow is logged, its identifier included, nor quoted in
// a problem, whose instance is the root of the follows (ADR-0027).

// followsPath is the path of the follows, the instance of their problems.
const followsPath = "/api/follows"

// ListFollows answers the follows of the authenticated user, GET /api/follows.
func (h *handlers) ListFollows(ctx context.Context, _ ListFollowsRequestObject) (ListFollowsResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("list follows: no authenticated user")
	}
	heads, err := h.follows.Follows(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("list follows: %w", err)
	}
	list := FollowList{Follows: make([]FollowHead, 0, len(heads))}
	for _, head := range heads {
		mapped, err := followHeadOf(head)
		if err != nil {
			return nil, fmt.Errorf("list follows: %w", err)
		}
		list.Follows = append(list.Follows, mapped)
	}
	return ListFollows200JSONResponse{Body: list, Headers: ListFollows200ResponseHeaders{CacheControl: noStore()}}, nil
}

// GetFollow answers a follow of the authenticated user and its thread, GET
// /api/follows/{follow_id}. Another user's answers 404 (RG-90).
func (h *handlers) GetFollow(ctx context.Context, request GetFollowRequestObject) (GetFollowResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("get follow: no authenticated user")
	}
	if !isULID(request.FollowId) {
		return GetFollow404ApplicationProblemPlusJSONResponse{followNotFound()}, nil
	}
	follow, err := h.follows.Follow(ctx, userID, request.FollowId)
	if errors.Is(err, store.ErrNotFound) {
		return GetFollow404ApplicationProblemPlusJSONResponse{followNotFound()}, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get follow: %w", err)
	}
	body, err := followOf(follow)
	if err != nil {
		return nil, fmt.Errorf("get follow: %w", err)
	}
	return GetFollow200JSONResponse{Body: body, Headers: GetFollow200ResponseHeaders{CacheControl: noStore()}}, nil
}

// FollowEvent follows an event of an edition of the authenticated user, POST /api/follows: 201 when
// it made the follow, 200 when the user had it already. The members missing, undeclared, null or
// given twice are refused before by strictJSONBodies.
func (h *handlers) FollowEvent(ctx context.Context, request FollowEventRequestObject) (FollowEventResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("follow event: no authenticated user")
	}
	if request.Body == nil {
		return FollowEvent400ApplicationProblemPlusJSONResponse{invalidFollow()}, nil
	}
	b := *request.Body
	if !isULID(b.Id) || !b.Section.Valid() || b.Position < 1 {
		return FollowEvent400ApplicationProblemPlusJSONResponse{invalidFollow()}, nil
	}
	origin := store.FollowOrigin{Date: b.Date.String(), MadeAt: b.MadeAt, Section: string(b.Section), Position: b.Position}
	head, made, err := h.follows.FollowEvent(ctx, userID, b.Id, origin)
	switch {
	case errors.Is(err, store.ErrNotFound):
		return FollowEvent404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(newProblem(
			http.StatusNotFound, problemTypeBlank, "Not found", "Cet événement n'est pas dans l'édition.", followsPath))}, nil
	case errors.Is(err, store.ErrFollowRefused):
		return FollowEvent409ApplicationProblemPlusJSONResponse(newProblem(http.StatusConflict, problemTypeAIRefused,
			"The media of the event refuse the AI", "Pas de suivi possible : ses médias refusent l'IA.", followsPath)), nil
	case errors.Is(err, store.ErrFollowLimit):
		return FollowEvent409ApplicationProblemPlusJSONResponse(followLimit()), nil
	case err != nil:
		return nil, err // it names the operation already
	}
	h.logger.InfoContext(ctx, "follow event", slog.Bool("made", made))
	body, err := followHeadOf(head)
	if err != nil {
		return nil, fmt.Errorf("follow event: %w", err)
	}
	if made {
		return FollowEvent201JSONResponse{Body: body, Headers: FollowEvent201ResponseHeaders{CacheControl: noStore()}}, nil
	}
	return FollowEvent200JSONResponse{Body: body, Headers: FollowEvent200ResponseHeaders{CacheControl: noStore()}}, nil
}

// ChangeFollow stops a follow of the authenticated user or takes it up again, PATCH
// /api/follows/{follow_id}. Another user's answers 404 (RG-90).
func (h *handlers) ChangeFollow(ctx context.Context, request ChangeFollowRequestObject) (ChangeFollowResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("change follow: no authenticated user")
	}
	if request.Body == nil {
		return ChangeFollow400ApplicationProblemPlusJSONResponse{invalidFollow()}, nil
	}
	if !isULID(request.FollowId) {
		return ChangeFollow404ApplicationProblemPlusJSONResponse{followNotFound()}, nil
	}
	head, err := h.follows.ChangeFollow(ctx, userID, request.FollowId, request.Body.Stopped)
	switch {
	case errors.Is(err, store.ErrNotFound):
		return ChangeFollow404ApplicationProblemPlusJSONResponse{followNotFound()}, nil
	case errors.Is(err, store.ErrFollowLimit):
		return ChangeFollow409ApplicationProblemPlusJSONResponse(followLimit()), nil
	case err != nil:
		return nil, err // it names the operation already
	}
	h.logger.InfoContext(ctx, "change follow", slog.Bool("stopped", head.StoppedAt != nil))
	body, err := followHeadOf(head)
	if err != nil {
		return nil, fmt.Errorf("change follow: %w", err)
	}
	return ChangeFollow200JSONResponse{Body: body, Headers: ChangeFollow200ResponseHeaders{CacheControl: noStore()}}, nil
}

func invalidFollow() ProblemApplicationProblemPlusJSONResponse {
	return ProblemApplicationProblemPlusJSONResponse(newProblem(
		http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.", followsPath))
}

func followNotFound() NotFoundApplicationProblemPlusJSONResponse {
	return NotFoundApplicationProblemPlusJSONResponse(newProblem(
		http.StatusNotFound, problemTypeBlank, "Not found", "Cette nouvelle suivie n'existe pas.", followsPath))
}

func followLimit() Problem {
	return newProblem(http.StatusConflict, problemTypeNewsLimit, "Too many followed events",
		fmt.Sprintf("Tu suis déjà %d nouvelles. Arrête-en une pour suivre celle-ci.", store.MaxActiveFollows), followsPath)
}

// followHeadOf maps a follow to the FollowHead of the contract.
func followHeadOf(head store.FollowHead) (FollowHead, error) {
	var (
		mapped = FollowHead{
			Id: head.ID, Title: head.Title, Steps: head.Steps, QuietMornings: head.QuietMornings,
			StoppedAt: nullableOf(head.StoppedAt), StoppedBy: nullableOf(enumOf[FollowStopper](textOf(head.StoppedBy))),
		}
		err error
	)
	if mapped.StartedOn, err = dayOf(head.StartedOn); err != nil {
		return FollowHead{}, fmt.Errorf("first step: %w", err)
	}
	if mapped.LastStepOn, err = dayOf(head.LastStepOn); err != nil {
		return FollowHead{}, fmt.Errorf("last step: %w", err)
	}
	if mapped.Origin.Date, err = dayOf(head.Origin.Date); err != nil {
		return FollowHead{}, fmt.Errorf("origin: %w", err)
	}
	mapped.Origin.MadeAt, mapped.Origin.Position = head.Origin.MadeAt, head.Origin.Position
	mapped.Origin.Section = EditionSection(head.Origin.Section)
	return mapped, nil
}

// followOf maps a follow and its thread to the Follow of the contract.
func followOf(follow store.Follow) (Follow, error) {
	head, err := followHeadOf(follow.FollowHead)
	if err != nil {
		return Follow{}, err
	}
	mapped := Follow{
		Id: head.Id, Title: head.Title, StartedOn: head.StartedOn, LastStepOn: head.LastStepOn, Steps: head.Steps,
		QuietMornings: head.QuietMornings, StoppedAt: head.StoppedAt, StoppedBy: head.StoppedBy, Origin: head.Origin,
		Thread: make([]FollowStep, 0, len(follow.Thread)),
	}
	for _, step := range follow.Thread {
		day, err := dayOf(step.Date)
		if err != nil {
			return Follow{}, fmt.Errorf("step: %w", err)
		}
		mapped.Thread = append(mapped.Thread, FollowStep{
			Date: day, Title: step.Title,
			Sentences: editionSentencesOf(step.Story.Sentences), Articles: editionArticlesOf(step.Story.Articles),
		})
	}
	return mapped, nil
}

// dayOf is the date of a day YYYY-MM-DD.
func dayOf(day string) (openapi_types.Date, error) {
	parsed, err := time.Parse(time.DateOnly, day)
	if err != nil {
		return openapi_types.Date{}, fmt.Errorf("day: %w", err)
	}
	return openapi_types.Date{Time: parsed}, nil
}

package httpapi

import (
	"cmp"
	"context"
	"errors"
	"fmt"
	"net/http"
	"time"

	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The morning editions (news-today design D1 to D3). Nothing of an edition outlives it: the
// answers that hold one forbid the caches of the phone to store it (RG-124).

// editionsPath is the path of the editions, the instance of their problems.
const editionsPath = "/api/editions"

// ListEditions answers the editions of the last seven days of the authenticated user, GET
// /api/editions.
func (h *handlers) ListEditions(ctx context.Context, _ ListEditionsRequestObject) (ListEditionsResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("list editions: no authenticated user")
	}
	heads, err := h.editions.Recent(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("list editions: %w", err)
	}
	list := EditionList{Editions: make([]EditionHead, 0, len(heads))}
	for _, head := range heads {
		mapped, err := editionHeadOf(head)
		if err != nil {
			return nil, fmt.Errorf("list editions: %w", err)
		}
		list.Editions = append(list.Editions, mapped)
	}
	return ListEditions200JSONResponse{Body: list, Headers: ListEditions200ResponseHeaders{CacheControl: noStore()}}, nil
}

// GetEdition answers an edition of the authenticated user whole, GET /api/editions/{date}. Another
// user's answers 404 (RG-90).
func (h *handlers) GetEdition(ctx context.Context, request GetEditionRequestObject) (GetEditionResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("get edition: no authenticated user")
	}
	date := request.Date.String()
	reading, err := h.editions.Read(ctx, userID, date)
	if errors.Is(err, store.ErrNotFound) {
		return GetEdition404ApplicationProblemPlusJSONResponse{editionNotFound(editionsPath + "/" + date)}, nil
	}
	if err != nil {
		return nil, fmt.Errorf("get edition: %w", err)
	}
	body, err := editionOf(reading)
	if err != nil {
		return nil, fmt.Errorf("get edition: %w", err)
	}
	return GetEdition200JSONResponse{Body: body, Headers: GetEdition200ResponseHeaders{CacheControl: noStore()}}, nil
}

// MarkEditionRead records that the authenticated user finished an edition, PUT
// /api/editions/{date}/read. Another user's answers 404 (RG-90).
func (h *handlers) MarkEditionRead(ctx context.Context, request MarkEditionReadRequestObject) (MarkEditionReadResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("mark edition read: no authenticated user")
	}
	date := request.Date.String()
	head, err := h.editions.MarkRead(ctx, userID, date)
	if errors.Is(err, store.ErrNotFound) {
		return MarkEditionRead404ApplicationProblemPlusJSONResponse{editionNotFound(editionsPath + "/" + date + "/read")}, nil
	}
	if err != nil {
		return nil, fmt.Errorf("mark edition read: %w", err)
	}
	body, err := editionHeadOf(head)
	if err != nil {
		return nil, fmt.Errorf("mark edition read: %w", err)
	}
	return MarkEditionRead200JSONResponse{Body: body, Headers: MarkEditionRead200ResponseHeaders{CacheControl: noStore()}}, nil
}

func noStore() *string {
	value := "no-store"
	return &value
}

func editionNotFound(instance string) NotFoundApplicationProblemPlusJSONResponse {
	return NotFoundApplicationProblemPlusJSONResponse(newProblem(
		http.StatusNotFound, problemTypeBlank, "Not found", "Cette édition n'existe pas.", instance))
}

// editionHeadOf maps an edition to the EditionHead of the contract.
func editionHeadOf(head store.EditionHead) (EditionHead, error) {
	day, err := time.Parse(time.DateOnly, head.Date)
	if err != nil {
		return EditionHead{}, fmt.Errorf("day of the edition: %w", err)
	}
	return EditionHead{Date: openapi_types.Date{Time: day}, MadeAt: head.MadeAt, ReadAt: nullableOf(head.ReadAt)}, nil
}

// editionOf maps an edition to the Edition of the contract: every array empty, never null. The next
// steps of the followed events are in followed alone (news-follow design D5).
func editionOf(reading edition.Reading) (Edition, error) {
	head, err := editionHeadOf(reading.EditionHead)
	if err != nil {
		return Edition{}, err
	}
	general, err := editionStoriesOf(reading.General)
	if err != nil {
		return Edition{}, err
	}
	tech, err := editionStoriesOf(reading.Tech)
	if err != nil {
		return Edition{}, err
	}
	followed, err := editionStoriesOf(reading.Followed)
	if err != nil {
		return Edition{}, err
	}
	return Edition{
		Date: head.Date, MadeAt: head.MadeAt, ReadAt: head.ReadAt,
		SourcesFailed: reading.SourcesFailed, ReadingMinutes: nullableOf(reading.Minutes),
		Followed: followed, FollowedQuiet: nullableOf(reading.FollowedQuiet),
		General: general, Tech: tech,
	}, nil
}

func editionStoriesOf(stories []edition.Story) ([]EditionStory, error) {
	mapped := make([]EditionStory, 0, len(stories))
	for _, s := range stories {
		follow, err := editionFollowOf(s.Follow)
		if err != nil {
			return nil, err
		}
		story := EditionStory{
			Title: s.Title, Importance: nullableOf(enumOf[EditionImportance](textOf(s.Importance))), Topic: nullableOf(textOf(s.Topic)),
			Follow: nullableOf(follow), Sentences: editionSentencesOf(s.Sentences), Articles: editionArticlesOf(s.Articles),
		}
		mapped = append(mapped, story)
	}
	return mapped, nil
}

// editionFollowOf maps what a next step continues, nil on any other event.
func editionFollowOf(follow *store.StoryFollow) (*EditionFollow, error) {
	if follow == nil {
		return nil, nil
	}
	since, err := time.Parse(time.DateOnly, follow.Since)
	if err != nil {
		return nil, fmt.Errorf("first step of a follow: %w", err)
	}
	var previous *PreviousStep
	if follow.Previous != nil {
		day, err := time.Parse(time.DateOnly, follow.Previous.Date)
		if err != nil {
			return nil, fmt.Errorf("previous step: %w", err)
		}
		previous = &PreviousStep{Date: openapi_types.Date{Time: day}, Title: follow.Previous.Title}
	}
	return &EditionFollow{Id: follow.ID, Since: openapi_types.Date{Time: since}, Previous: nullableOf(previous)}, nil
}

// editionSentencesOf maps sentences, a sentence without kind a fact: an empty array, never null.
func editionSentencesOf(sentences []store.EditionSentence) []EditionSentence {
	mapped := make([]EditionSentence, 0, len(sentences))
	for _, s := range sentences {
		mapped = append(mapped, EditionSentence{
			Text: s.Text, Kind: EditionSentenceKind(cmp.Or(s.Kind, store.SentenceFact)), Sources: append([]int{}, s.Sources...),
		})
	}
	return mapped
}

// editionArticlesOf maps articles: an empty array, never null.
func editionArticlesOf(articles []store.EditionArticle) []EditionArticle {
	mapped := make([]EditionArticle, 0, len(articles))
	for _, a := range articles {
		mapped = append(mapped, EditionArticle{Media: a.Media, Title: a.Title, Url: a.URL, LinkOnly: a.LinkOnly})
	}
	return mapped
}

// textOf is value, nil when empty.
func textOf(value string) *string {
	if value == "" {
		return nil
	}
	return &value
}

package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strconv"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/news"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The choices of the watch: the topics and the sources a user follows (E8-05, RG-126, RG-127). The
// rules live in internal/news and the store; the handlers decode, map the refusals and encode
// (news-sources design D6). No error of a site is a 5xx: the app would read it as the NAS itself.

// The paths of the watch, the instances of its problems.
const (
	topicsPath = "/api/news/topics"
	feedsPath  = "/api/news/feeds"
	lookupPath = feedsPath + "/lookup"
)

func topicPath(id int64) string { return topicsPath + "/" + strconv.FormatInt(id, 10) }

func feedPath(id int64) string { return feedsPath + "/" + strconv.FormatInt(id, 10) }

func linkPath(topicID, feedID int64) string {
	return topicPath(topicID) + "/feeds/" + strconv.FormatInt(feedID, 10)
}

// GetNewsChoices answers everything the authenticated user chose of the watch, and can choose, GET
// /api/news. What someone follows is personal: no cache may store it.
func (h *handlers) GetNewsChoices(ctx context.Context, _ GetNewsChoicesRequestObject) (GetNewsChoicesResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("get news choices: no authenticated user")
	}
	overview, err := h.watch.Read(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("get news choices: %w", err)
	}
	return GetNewsChoices200JSONResponse{Body: newsChoicesOf(overview), Headers: GetNewsChoices200ResponseHeaders{CacheControl: noStore()}}, nil
}

// FollowTopic has the authenticated user follow a topic, POST /api/news/topics.
func (h *handlers) FollowTopic(ctx context.Context, request FollowTopicRequestObject) (FollowTopicResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("follow topic: no authenticated user")
	}
	topic, err := h.watch.Follow(ctx, userID, news.NewTopic{
		Key: request.Body.Key, Name: request.Body.Name, Text: request.Body.Text,
		FeedIDs: request.Body.FeedIds, CatalogueFeeds: request.Body.CatalogueFeeds,
	})
	if err != nil {
		problem, ok := newsProblem(err, "Ce thème", topicsPath)
		switch {
		case !ok:
			return nil, fmt.Errorf("follow topic: %w", err)
		case problem.Status == http.StatusConflict:
			return FollowTopic409ApplicationProblemPlusJSONResponse(problem), nil
		}
		return FollowTopic400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}, nil
	}
	return FollowTopic201JSONResponse(newsTopicOf(topic)), nil
}

// UpdateTopic changes the name, the words or the weight of a topic of the authenticated user, or
// declines the proposal of less room for it, PATCH /api/news/topics/{topic_id}.
func (h *handlers) UpdateTopic(ctx context.Context, request UpdateTopicRequestObject) (UpdateTopicResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("update topic: no authenticated user")
	}
	change := news.TopicChange{Name: request.Body.Name, Text: request.Body.Text}
	if w := request.Body.Weight; w != nil {
		weight := string(*w)
		change.Weight = &weight
	}
	if d := request.Body.DeclineLess; d != nil {
		decline := bool(*d)
		change.DeclineLess = &decline
	}
	topic, err := h.watch.UpdateTopic(ctx, userID, request.TopicId, change)
	if err != nil {
		problem, ok := newsProblem(err, "Ce thème", topicPath(request.TopicId))
		if !ok {
			return nil, fmt.Errorf("update topic: %w", err)
		}
		switch problem.Status {
		case http.StatusNotFound:
			return UpdateTopic404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(problem)}, nil
		case http.StatusConflict:
			return UpdateTopic409ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}, nil
		}
		return UpdateTopic400ApplicationProblemPlusJSONResponse{BadRequestApplicationProblemPlusJSONResponse(problem)}, nil
	}
	return UpdateTopic200JSONResponse(newsTopicOf(topic)), nil
}

// UnfollowTopic forgets a topic of the authenticated user, DELETE /api/news/topics/{topic_id}.
func (h *handlers) UnfollowTopic(ctx context.Context, request UnfollowTopicRequestObject) (UnfollowTopicResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("unfollow topic: no authenticated user")
	}
	if err := h.watch.Unfollow(ctx, userID, request.TopicId); err != nil {
		problem, ok := newsProblem(err, "Ce thème", topicPath(request.TopicId))
		if !ok || problem.Status != http.StatusNotFound {
			return nil, fmt.Errorf("unfollow topic: %w", err)
		}
		return UnfollowTopic404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(problem)}, nil
	}
	return UnfollowTopic204Response{}, nil
}

// LinkFeed ties a source of the authenticated user to one of their topics, PUT
// /api/news/topics/{topic_id}/feeds/{feed_id}.
func (h *handlers) LinkFeed(ctx context.Context, request LinkFeedRequestObject) (LinkFeedResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("link feed: no authenticated user")
	}
	if err := h.watch.Link(ctx, userID, request.TopicId, request.FeedId); err != nil {
		problem, ok := newsProblem(err, "Ce thème ou cette source", linkPath(request.TopicId, request.FeedId))
		if !ok {
			return nil, fmt.Errorf("link feed: %w", err)
		}
		switch problem.Status {
		case http.StatusNotFound:
			return LinkFeed404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(problem)}, nil
		case http.StatusConflict:
			return LinkFeed409ApplicationProblemPlusJSONResponse(problem), nil
		}
		return LinkFeed400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}, nil
	}
	return LinkFeed204Response{}, nil
}

// UnlinkFeed unties a source of the authenticated user from one of their topics, DELETE
// /api/news/topics/{topic_id}/feeds/{feed_id}.
func (h *handlers) UnlinkFeed(ctx context.Context, request UnlinkFeedRequestObject) (UnlinkFeedResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("unlink feed: no authenticated user")
	}
	if err := h.watch.Unlink(ctx, userID, request.TopicId, request.FeedId); err != nil {
		problem, ok := newsProblem(err, "Ce thème ou cette source", linkPath(request.TopicId, request.FeedId))
		if !ok || problem.Status != http.StatusNotFound {
			return nil, fmt.Errorf("unlink feed: %w", err)
		}
		return UnlinkFeed404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(problem)}, nil
	}
	return UnlinkFeed204Response{}, nil
}

// LookupFeed looks for the feed of a site, POST /api/news/feeds/lookup, and writes nothing.
func (h *handlers) LookupFeed(ctx context.Context, request LookupFeedRequestObject) (LookupFeedResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("lookup feed: no authenticated user")
	}
	found, err := h.watch.Lookup(ctx, userID, request.Body.Address)
	if err != nil {
		problem, ok := newsProblem(err, "Cette source", lookupPath)
		switch {
		case !ok:
			return nil, fmt.Errorf("lookup feed: %w", err)
		case problem.Status == http.StatusConflict:
			return LookupFeed409ApplicationProblemPlusJSONResponse(problem), nil
		}
		return LookupFeed400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}, nil
	}
	return LookupFeed200JSONResponse{
		Url: found.URL, Name: found.Name, Site: found.Site, Language: nullableOf(textOf(found.Language)),
		ArticlesPerWeek: found.PerWeek, Titles: append([]string{}, found.Titles...), LinkOnly: found.LinkOnly, FeedId: nullableOf(idOrNil(found.FeedID)),
	}, nil
}

// AddFeed gives the authenticated user a source, POST /api/news/feeds.
func (h *handlers) AddFeed(ctx context.Context, request AddFeedRequestObject) (AddFeedResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("add feed: no authenticated user")
	}
	source, err := h.watch.Add(ctx, userID, news.NewSource{
		URL: request.Body.Url, CatalogueFeed: request.Body.CatalogueFeed, Section: string(request.Body.Section), TopicIDs: request.Body.TopicIds,
	})
	if err != nil {
		problem, ok := newsProblem(err, "Cette source", feedsPath)
		switch {
		case !ok:
			return nil, fmt.Errorf("add feed: %w", err)
		case problem.Status == http.StatusConflict:
			return AddFeed409ApplicationProblemPlusJSONResponse(problem), nil
		}
		return AddFeed400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}, nil
	}
	return AddFeed201JSONResponse(newsFeedOf(source)), nil
}

// UpdateFeed cuts a source of the authenticated user, turns it on or gives it another address, PATCH
// /api/news/feeds/{feed_id}.
func (h *handlers) UpdateFeed(ctx context.Context, request UpdateFeedRequestObject) (UpdateFeedResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("update feed: no authenticated user")
	}
	source, err := h.watch.Change(ctx, userID, request.FeedId, request.Body.Active, request.Body.Address)
	if err != nil {
		problem, ok := newsProblem(err, "Cette source", feedPath(request.FeedId))
		if !ok {
			return nil, fmt.Errorf("update feed: %w", err)
		}
		switch problem.Status {
		case http.StatusNotFound:
			return UpdateFeed404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(problem)}, nil
		case http.StatusConflict:
			return UpdateFeed409ApplicationProblemPlusJSONResponse(problem), nil
		}
		return UpdateFeed400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}, nil
	}
	return UpdateFeed200JSONResponse(newsFeedOf(source)), nil
}

// RetryFeed asks the feed of a source of the authenticated user at once, POST
// /api/news/feeds/{feed_id}/retry.
func (h *handlers) RetryFeed(ctx context.Context, request RetryFeedRequestObject) (RetryFeedResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("retry feed: no authenticated user")
	}
	source, err := h.watch.Retry(ctx, userID, request.FeedId)
	if err != nil {
		problem, ok := newsProblem(err, "Cette source", feedPath(request.FeedId)+"/retry")
		if !ok {
			return nil, fmt.Errorf("retry feed: %w", err)
		}
		switch problem.Status {
		case http.StatusNotFound:
			return RetryFeed404ApplicationProblemPlusJSONResponse{NotFoundApplicationProblemPlusJSONResponse(problem)}, nil
		case http.StatusConflict:
			return RetryFeed409ApplicationProblemPlusJSONResponse(problem), nil
		}
		return RetryFeed400ApplicationProblemPlusJSONResponse{ProblemApplicationProblemPlusJSONResponse(problem)}, nil
	}
	return RetryFeed200JSONResponse(newsFeedOf(source)), nil
}

// newsProblem maps a refusal of the watch, of the store or of a site to its problem, subject being what
// the operation is about, « Ce thème » or « Cette source »; false for any other error, a failure of the
// server. A problem never quotes a value received.
func newsProblem(err error, subject, instance string) (Problem, bool) {
	refusal := func(status int, problemType, title, detail string) (Problem, bool) {
		return newProblem(status, problemType, title, detail, instance), true
	}
	var (
		validation *news.ValidationError
		site       *extraction.FindError
	)
	switch {
	case errors.As(err, &validation):
		return refusal(http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.")
	case errors.Is(err, store.ErrGeneralFeed):
		return refusal(http.StatusBadRequest, problemTypeBlank, "Bad request", "Une source des Actualités ne sert aucun thème.")
	case errors.Is(err, store.ErrUnknownFeed):
		return refusal(http.StatusBadRequest, problemTypeUnknownFeed, "Unknown feed", "La source choisie n'existe pas.")
	case errors.Is(err, store.ErrUnknownTopic):
		return refusal(http.StatusBadRequest, problemTypeUnknownTopic, "Unknown topic", "Le thème choisi n'existe pas.")
	case errors.Is(err, store.ErrNotFound):
		return refusal(http.StatusNotFound, problemTypeBlank, "Not found", subject+" n'existe pas.")
	case errors.Is(err, store.ErrAlreadyFollowed):
		return refusal(http.StatusConflict, problemTypeAlreadyFollowed, "Already followed", subject+" est déjà dans la veille.")
	case errors.Is(err, store.ErrNameTaken):
		return refusal(http.StatusConflict, problemTypeNameTaken, "Name taken", "Un autre thème porte déjà ce nom.")
	case errors.Is(err, store.ErrAIRefused):
		return refusal(http.StatusConflict, problemTypeAIRefused, "AI refused", "Ce site refuse d'être lu par l'IA : il ne peut pas servir ce thème.")
	case errors.Is(err, store.ErrNewsLimit):
		return refusal(http.StatusConflict, problemTypeNewsLimit, "Limit reached",
			fmt.Sprintf("La veille suit %d thèmes et lit %d sources au plus.", news.MaxTopics, news.MaxFeeds))
	case !errors.As(err, &site):
		return Problem{}, false
	}
	switch site.Reason {
	case extraction.FindInvalid:
		return refusal(http.StatusBadRequest, problemTypeInvalidURL, "Invalid URL", "Cette adresse n'est pas celle d'un site.")
	case extraction.FindNotPublic:
		return refusal(http.StatusBadRequest, problemTypeAddressNotPublic, "Address not public", "Cette adresse est locale ou privée, ou y mène : Hippo ne lit que les sites publics.")
	case extraction.FindNoFeed:
		return refusal(http.StatusConflict, problemTypeNoFeed, "No feed", "Ce site ne donne aucun flux à cette adresse.")
	default:
		return refusal(http.StatusConflict, problemTypeSiteUnreachable, "Site unreachable", "Ce site ne répond pas.")
	}
}

// newsChoicesOf maps the choices of a user to the NewsChoices of the contract: every array empty, never
// null.
func newsChoicesOf(overview news.Overview) NewsChoices {
	choices := NewsChoices{
		Topics: make([]NewsTopic, 0, len(overview.Topics)), Feeds: make([]NewsFeed, 0, len(overview.Sources)),
		Catalogue:       NewsCatalogue{Topics: make([]CatalogueTopic, 0, len(overview.Proposed)), General: catalogueFeedsOf(overview.General)},
		EditionsCostUsd: overview.CostUSD, EditionsCapUsd: overview.CapUSD,
	}
	for _, topic := range overview.Topics {
		choices.Topics = append(choices.Topics, newsTopicOf(topic))
	}
	for _, source := range overview.Sources {
		choices.Feeds = append(choices.Feeds, newsFeedOf(source))
	}
	for _, topic := range overview.Proposed {
		choices.Catalogue.Topics = append(choices.Catalogue.Topics, CatalogueTopic{
			Key: topic.Key, Name: topic.Name, Text: topic.Text, Feeds: catalogueFeedsOf(topic.Sources),
		})
	}
	return choices
}

func catalogueFeedsOf(sources []news.ProposedSource) []CatalogueFeed {
	feeds := make([]CatalogueFeed, 0, len(sources))
	for _, s := range sources {
		feed := CatalogueFeed{
			Key: s.Key, Name: s.Name, Site: s.Site, Language: nullableOf(textOf(s.Language)), ArticlesPerWeek: nullableOf[int](nil),
			Note: nullableOf(textOf(s.Note)), Ticked: !s.Unticked, FeedId: nullableOf(idOrNil(s.FeedID)),
		}
		if s.PerWeek > 0 {
			feed.ArticlesPerWeek = nullableOf(&s.PerWeek)
		}
		feeds = append(feeds, feed)
	}
	return feeds
}

func newsTopicOf(topic store.FollowedTopic) NewsTopic {
	return NewsTopic{
		Id: topic.ID, Key: nullableOf(textOf(topic.Key)), Name: topic.Name, Text: topic.Text, Weight: TopicWeight(topic.Weight),
		FeedIds: append([]int64{}, topic.FeedIDs...),
	}
}

func newsFeedOf(source news.Source) NewsFeed {
	return NewsFeed{
		Id: source.ID, Name: source.Name, Media: source.Media, Site: source.Site, Url: source.URL, Section: NewsFeedSection(source.Section),
		Language: nullableOf(textOf(source.Language)), LinkOnly: source.LinkOnly, Status: NewsFeedStatus(source.Status),
		ArticlesPerWeek: source.PerWeek, Retained: source.Retained,
		LastArticleAt: nullableOf(source.LastArticleAt), LastSuccessAt: nullableOf(source.LastSuccessAt), LastAttemptAt: nullableOf(source.LastAttemptAt),
		FailingSince: nullableOf(source.FailingSince), Failure: nullableOf(enumOf[NewsFeedFailure](textOf(source.FailureReason))),
	}
}

// idOrNil is id, nil for 0.
func idOrNil(id int64) *int64 {
	if id == 0 {
		return nil
	}
	return &id
}

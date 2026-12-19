package news

import (
	"cmp"
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/naming"
	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// What a user reads and changes of the watch (RG-126, RG-127, news-sources design D3, D6 to D8): the
// topics, the sources and their links. Nothing here saves an article, nor sends anything to the AI.

const (
	// MaxTopics and MaxFeeds are the topics followed and the sources read at most by one user.
	MaxTopics = 20
	MaxFeeds  = 120
	// maxTopicName and maxTopicText are the longest name and words of a topic, in characters.
	maxTopicName = 40
	maxTopicText = 500
	// silentAfter is the age of the latest article of a source from which it is silent.
	silentAfter = 30 * 24 * time.Hour
	// shownTitles is the number of titles that show what a feed found is about.
	shownTitles = 3
	week        = 7 * 24 * time.Hour
)

// The states of a source, the first that holds (docs/glossary.md).
const (
	StatusCut     = "cut"     // by the user
	StatusUnused  = "unused"  // not general, and no followed topic uses it
	StatusFailing = "failing" // no answer for more than a day
	StatusSilent  = "silent"  // it answers, without any article for 30 days
	StatusRead    = "read"
)

// ValidationError is a request outside the contract beyond what the generated decoder checks (→ 400).
// It names the member and the rule, never the value.
type ValidationError struct{ Field, Reason string }

func (e *ValidationError) Error() string { return fmt.Sprintf("invalid %s: %s", e.Field, e.Reason) }

// ChoicesOptions configures a Choices. Every field is required.
type ChoicesOptions struct {
	Store     *store.Store
	Finder    *extraction.FeedFinder
	Catalogue Catalogue
	CapUSD    float64        // what the editions cost at most in a month (RG-121)
	Location  *time.Location // Europe/Paris, of that month
	Now       func() time.Time
	// Logger receives the keys of the sources, counts and reasons only: never an address, a host, a
	// name nor the words of a topic (design D13).
	Logger *slog.Logger
}

// Choices reads and changes what the users follow of the watch, whether it is turned on or not.
type Choices struct {
	store     *store.Store
	finder    *extraction.FeedFinder
	catalogue Catalogue
	capUSD    float64
	location  *time.Location
	now       func() time.Time
	logger    *slog.Logger
	rules     store.NewsRules
}

// NewChoices returns the choices configured by opts.
func NewChoices(opts ChoicesOptions) *Choices {
	return &Choices{
		store: opts.Store, finder: opts.Finder, catalogue: opts.Catalogue, capUSD: opts.CapUSD,
		location: opts.Location, now: opts.Now, logger: opts.Logger,
		rules: store.NewsRules{
			MaxTopics: MaxTopics, MaxFeeds: MaxFeeds, Normalize: capture.Normalize,
			Proposed: func(topicKey, feedKey string) bool {
				source := opts.Catalogue.source(feedKey)
				return source != nil && slices.Contains(source.Topics, topicKey)
			},
		},
	}
}

// Source is a source of a user with its state.
type Source struct {
	store.ChosenFeed
	Status string
	// PerWeek is its articles of the last 7 days or, until they were collected whole, its usual pace
	// when the catalogue knows a higher one.
	PerWeek int
}

// ProposedSource is a source of the catalogue, with the one of the user it is, 0 without any.
type ProposedSource struct {
	CatalogueSource
	FeedID int64
}

// ProposedTopic is a topic of the catalogue, with its sources.
type ProposedTopic struct {
	CatalogueTopic
	Sources []ProposedSource
}

// Overview is everything a user chose of the watch, and can choose.
type Overview struct {
	Topics   []store.FollowedTopic
	Sources  []Source
	Proposed []ProposedTopic  // followed or not
	General  []ProposedSource // of the general news
	// CostUSD is what the editions cost this month in Paris, CapUSD at most.
	CostUSD, CapUSD float64
}

// Read returns the choices of userID.
func (c *Choices) Read(ctx context.Context, userID string) (Overview, error) {
	now := c.now()
	from, to := schedule.MonthBounds(now, c.location)
	choices, err := c.store.NewsChoices(ctx, userID, now, from, to)
	if err != nil {
		return Overview{}, err
	}
	overview := Overview{Topics: choices.Topics, CostUSD: choices.EditionsCost, CapUSD: c.capUSD}
	for _, f := range choices.Feeds {
		overview.Sources = append(overview.Sources, c.sourceOf(f, now))
	}
	index := indexOf(choices.Feeds)
	for _, topic := range c.catalogue.Topics {
		proposed := ProposedTopic{CatalogueTopic: topic}
		for _, s := range c.catalogue.Sources {
			if slices.Contains(s.Topics, topic.Key) {
				proposed.Sources = append(proposed.Sources, ProposedSource{s, index.find(s.Key, s.URL)})
			}
		}
		overview.Proposed = append(overview.Proposed, proposed)
	}
	for _, s := range c.catalogue.Sources {
		if s.Section == store.SectionGeneral {
			overview.General = append(overview.General, ProposedSource{s, index.find(s.Key, s.URL)})
		}
	}
	return overview, nil
}

// sourceOf is f with its state at now: what Hippo does not read, it does not judge.
func (c *Choices) sourceOf(f store.ChosenFeed, now time.Time) Source {
	status := StatusRead
	switch {
	case !f.Active:
		status = StatusCut
	case f.Section != store.SectionGeneral && !f.Used:
		status = StatusUnused
	case f.FailingSince != nil && now.Sub(*f.FailingSince) > onceADayAfter:
		status = StatusFailing
	case f.LastArticleAt != nil && now.Sub(*f.LastArticleAt) > silentAfter:
		status = StatusSilent
	}
	source := Source{ChosenFeed: f, Status: status, PerWeek: f.LastWeek}
	// A week is not counted yet: a feed often holds its last day only. One that gives nothing any more
	// has no usual pace.
	isNew := f.CollectedSince == nil || f.CollectedSince.After(now.Add(-week))
	if isNew && status != StatusFailing && status != StatusSilent {
		if known := c.catalogue.source(f.Key); known != nil {
			source.PerWeek = max(f.LastWeek, known.PerWeek)
		}
	}
	return source
}

// feedIndex finds the source of a user by its key, then by an address (RG-05).
type feedIndex struct{ byKey, byAddress map[string]int64 }

func indexOf(feeds []store.ChosenFeed) feedIndex {
	index := feedIndex{byKey: map[string]int64{}, byAddress: map[string]int64{}}
	for _, f := range feeds {
		index.byKey[f.Key], index.byAddress[capture.Normalize(f.URL)] = f.ID, f.ID
	}
	return index
}

// find returns the id of the source at one of addresses, else of key, 0 without any.
func (i feedIndex) find(key string, addresses ...string) int64 {
	if id, has := i.byKey[key]; has {
		return id
	}
	for _, address := range addresses {
		if id, has := i.byAddress[capture.Normalize(address)]; has {
			return id
		}
	}
	return 0
}

// source is the source key of c, nil without any.
func (c Catalogue) source(key string) *CatalogueSource {
	i := slices.IndexFunc(c.Sources, func(s CatalogueSource) bool { return s.Key == key })
	if i < 0 {
		return nil
	}
	return &c.Sources[i]
}

// sourceAt is the source of c at one of addresses (RG-05), nil without any.
func (c Catalogue) sourceAt(addresses ...string) *CatalogueSource {
	for i, s := range c.Sources {
		at := capture.Normalize(s.URL)
		if slices.ContainsFunc(addresses, func(address string) bool { return capture.Normalize(address) == at }) {
			return &c.Sources[i]
		}
	}
	return nil
}

// NewTopic is a topic as a user follows or creates it.
type NewTopic struct {
	Key            *string // of a proposed topic, nil for one they create
	Name, Text     string
	FeedIDs        []int64  // sources they have
	CatalogueFeeds []string // keys of sources of the catalogue
}

// Follow has userID follow a topic. Beside a *ValidationError, the refusals are those of
// store.FollowTopic.
func (c *Choices) Follow(ctx context.Context, userID string, topic NewTopic) (store.FollowedTopic, error) {
	followed := store.NewTopic{FeedIDs: topic.FeedIDs}
	var err error
	if followed.Name, err = checkWords("name", topic.Name, maxTopicName); err != nil {
		return store.FollowedTopic{}, err
	}
	if followed.Text, err = checkWords("text", topic.Text, maxTopicText); err != nil {
		return store.FollowedTopic{}, err
	}
	if err := checkIDs("feed_ids", topic.FeedIDs, MaxFeeds); err != nil {
		return store.FollowedTopic{}, err
	}
	if len(topic.CatalogueFeeds) > MaxFeeds {
		return store.FollowedTopic{}, &ValidationError{Field: "catalogue_feeds", Reason: "too long"}
	}
	if topic.Key != nil {
		if followed.Key = *topic.Key; !slices.ContainsFunc(c.catalogue.Topics, func(t CatalogueTopic) bool { return t.Key == followed.Key }) {
			return store.FollowedTopic{}, &ValidationError{Field: "key", Reason: "unknown"}
		}
	}
	for _, key := range topic.CatalogueFeeds {
		source := c.catalogue.source(key)
		switch {
		case source == nil:
			return store.FollowedTopic{}, store.ErrUnknownFeed
		case source.Section == store.SectionGeneral:
			return store.FollowedTopic{}, store.ErrGeneralFeed
		}
		followed.Feeds = append(followed.Feeds, source.FeedSource)
	}
	return c.store.FollowTopic(ctx, userID, followed, c.rules)
}

// TopicChange is what a user changes of a topic: nil changes nothing.
type TopicChange struct {
	Name, Text *string
	// Weight is store.WeightMore, store.WeightNormal or store.WeightLess (RG-141).
	Weight *string
	// DeclineLess, true, declines the proposal of less room for the topic for 30 days; any other value
	// is refused. Neither changes the words of the topic (dismiss-learns design D7).
	DeclineLess *bool
}

// weights are the weights of a topic (RG-141).
var weights = []string{store.WeightMore, store.WeightNormal, store.WeightLess}

// UpdateTopic changes the name, the words or the weight of a topic, or declines a proposal of less
// room for it, in one write. Nothing else changes a weight (RG-141).
func (c *Choices) UpdateTopic(ctx context.Context, userID string, id int64, change TopicChange) (store.FollowedTopic, error) {
	name, text := change.Name, change.Text
	if name == nil && text == nil && change.Weight == nil && change.DeclineLess == nil {
		return store.FollowedTopic{}, &ValidationError{Field: "body", Reason: "no member"}
	}
	if change.Weight != nil && !slices.Contains(weights, *change.Weight) {
		return store.FollowedTopic{}, &ValidationError{Field: "weight", Reason: "unknown"}
	}
	if change.DeclineLess != nil && !*change.DeclineLess {
		return store.FollowedTopic{}, &ValidationError{Field: "decline_less", Reason: "not true"}
	}
	for _, words := range []struct {
		field string
		value **string
		limit int
	}{{"name", &name, maxTopicName}, {"text", &text, maxTopicText}} {
		if *words.value == nil {
			continue
		}
		checked, err := checkWords(words.field, **words.value, words.limit)
		if err != nil {
			return store.FollowedTopic{}, err
		}
		*words.value = &checked
	}
	return c.store.UpdateTopic(ctx, userID, id, store.TopicEdit{
		Name: name, Text: text, Weight: change.Weight, DeclineLess: change.DeclineLess != nil,
	})
}

// Unfollow forgets a topic, its words and its links.
func (c *Choices) Unfollow(ctx context.Context, userID string, id int64) error {
	return c.store.UnfollowTopic(ctx, userID, id)
}

// Link ties a source to a topic; its refusals are those of store.LinkFeed.
func (c *Choices) Link(ctx context.Context, userID string, topicID, feedID int64) error {
	return c.store.LinkFeed(ctx, userID, topicID, feedID, c.rules)
}

// Unlink unties a source from a topic.
func (c *Choices) Unlink(ctx context.Context, userID string, topicID, feedID int64) error {
	return c.store.UnlinkFeed(ctx, userID, topicID, feedID)
}

// Found is the feed of a site, not stored.
type Found struct {
	extraction.FoundFeed
	PerWeek int      // the articles it gives
	Titles  []string // of its latest articles
	FeedID  int64    // the source of the user it is already, 0 without any
}

// Lookup looks for the feed of a site at address, and writes nothing. A failure of the site is an
// *extraction.FindError.
func (c *Choices) Lookup(ctx context.Context, userID, address string) (Found, error) {
	feed, known, err := c.find(ctx, address, c.finder.Find)
	if err != nil {
		return Found{}, err
	}
	feeds, err := c.store.ChosenFeeds(ctx, userID, c.now())
	if err != nil {
		return Found{}, err
	}
	found := Found{FoundFeed: feed, PerWeek: perWeek(feed.Entries, c.now()), Titles: latestTitles(feed.Entries)}
	key := ""
	if known != nil {
		key = known.Key
	}
	// The address first: the source of the catalogue may have another one, of the user's.
	index := indexOf(feeds)
	if found.FeedID = index.find("", feed.URL, feed.FinalURL); found.FeedID == 0 {
		found.FeedID = index.find(key)
	}
	return found, nil
}

// find runs a search at address, and returns the feed with the source of the catalogue it is, nil
// without any. What the catalogue knows to refuse the AI does, whatever its rules say today.
func (c *Choices) find(ctx context.Context, address string, search func(context.Context, string) (extraction.FoundFeed, error)) (extraction.FoundFeed, *CatalogueSource, error) {
	start := c.now()
	feed, err := search(ctx, address)
	outcome := "found"
	var failure *extraction.FindError
	switch {
	case errors.As(err, &failure):
		outcome = failure.Reason
	case err != nil:
		return extraction.FoundFeed{}, nil, err // the caller left
	}
	c.logger.InfoContext(ctx, "news source search", slog.String("outcome", outcome), slog.Duration("duration", c.now().Sub(start)))
	if err != nil {
		return extraction.FoundFeed{}, nil, err
	}
	known := c.catalogue.sourceAt(feed.URL, feed.FinalURL)
	feed.LinkOnly = feed.LinkOnly || known != nil && known.LinkOnly
	return feed, known, nil
}

// perWeek is the pace of a feed at now, from the dates of its articles. One that holds less than a week
// is taken to go on as it does, over a day at least.
func perWeek(entries []extraction.FeedEntry, now time.Time) int {
	recent, oldest := 0, now
	for _, e := range entries {
		if !e.IsArticle() || e.PublishedAt.IsZero() {
			continue
		}
		if e.PublishedAt.Before(oldest) {
			oldest = e.PublishedAt
		}
		if e.PublishedAt.After(now.Add(-week)) {
			recent++
		}
	}
	covered := min(week, max(24*time.Hour, now.Sub(oldest)))
	return int(math.Round(float64(recent) * float64(week) / float64(covered)))
}

// latestTitles are the titles of the latest articles of a feed, in plain text.
func latestTitles(entries []extraction.FeedEntry) (titles []string) {
	for _, e := range extraction.LatestArticles(entries, shownTitles) {
		titles = append(titles, e.Title)
	}
	return titles
}

// NewSource is a source as a user adds it: exactly one of URL and CatalogueFeed is set.
type NewSource struct {
	URL           *string
	CatalogueFeed *string // a key
	Section       string  // store.SectionGeneral or store.SectionTech
	TopicIDs      []int64 // one at least for the second, none for the first
}

// Add gives userID a source: the one of the catalogue, or the feed at an address, which is read again
// and stored as its site gives it. Beside a *ValidationError and an *extraction.FindError, the refusals
// are those of store.AddFeed.
func (c *Choices) Add(ctx context.Context, userID string, added NewSource) (Source, error) {
	switch {
	case (added.URL == nil) == (added.CatalogueFeed == nil):
		return Source{}, &ValidationError{Field: "body", Reason: "not exactly one of url and catalogue_feed"}
	case added.Section != store.SectionGeneral && added.Section != store.SectionTech:
		return Source{}, &ValidationError{Field: "section", Reason: "unknown"}
	case (added.Section == store.SectionGeneral) != (len(added.TopicIDs) == 0):
		return Source{}, &ValidationError{Field: "topic_ids", Reason: "none for a general source, one at least for another"}
	}
	if err := checkIDs("topic_ids", added.TopicIDs, MaxTopics); err != nil {
		return Source{}, err
	}
	var feed store.NewFeed
	if added.CatalogueFeed != nil {
		source := c.catalogue.source(*added.CatalogueFeed)
		if source == nil {
			return Source{}, store.ErrUnknownFeed
		}
		feed.FeedSource = source.FeedSource
	} else {
		var err error
		if feed, err = c.readNew(ctx, userID, *added.URL); err != nil {
			return Source{}, err
		}
	}
	feed.Section, feed.TopicIDs = added.Section, added.TopicIDs
	id, err := c.store.AddFeed(ctx, userID, feed, c.rules)
	if err != nil {
		return Source{}, err
	}
	c.logger.InfoContext(ctx, "news source added", slog.String("feed", feed.Key), slog.Bool("link_only", feed.LinkOnly), slog.Int("topics", len(feed.TopicIDs)))
	return c.read(ctx, userID, id)
}

// readNew reads the feed at address for userID: the source of the catalogue that has it, else one of
// their own, whose key says nothing of it.
func (c *Choices) readNew(ctx context.Context, userID, address string) (store.NewFeed, error) {
	found, known, err := c.find(ctx, address, c.finder.Read)
	if err != nil {
		return store.NewFeed{}, err
	}
	feed := store.NewFeed{Also: []string{found.URL, found.FinalURL}}
	if known != nil {
		feed.FeedSource = known.FeedSource
		feed.LinkOnly = found.LinkOnly
		return feed, nil
	}
	feeds, err := c.store.ChosenFeeds(ctx, userID, c.now())
	if err != nil {
		return store.NewFeed{}, err
	}
	feed.FeedSource = store.FeedSource{
		Key: "own-" + strings.ToLower(rand.Text()[:12]), Name: found.Name, Media: cmp.Or(c.mediaOf(found.Site, feeds), found.Name),
		URL: found.URL, Site: found.Site, Language: found.Language, LinkOnly: found.LinkOnly,
	}
	return feed, nil
}

// mediaOf is the media of a source of feeds, or else of the catalogue, whose site is of the domain of
// site: two feeds of one publisher count for one media (RG-115). "" without any.
func (c *Choices) mediaOf(site string, feeds []store.ChosenFeed) string {
	domain := extraction.SiteDomain(site)
	for _, f := range feeds {
		if extraction.SiteDomain(f.Site) == domain {
			return f.Media
		}
	}
	for _, s := range c.catalogue.Sources {
		if extraction.SiteDomain(s.Site) == domain {
			return s.Media
		}
	}
	return ""
}

// Change cuts a source or has it read again, gives it the feed found at another address, or both: nil
// changes nothing. An unknown source is store.ErrNotFound before any site is asked; the other refusals
// are those of Lookup and of store.ChangeFeed.
func (c *Choices) Change(ctx context.Context, userID string, id int64, active *bool, address *string) (Source, error) {
	if active == nil && address == nil {
		return Source{}, &ValidationError{Field: "body", Reason: "no member"}
	}
	change := store.FeedChange{Active: active}
	if address != nil {
		current, err := c.store.ChosenFeed(ctx, userID, id, c.now())
		if err != nil {
			return Source{}, err
		}
		if change.Address, err = c.addressFor(ctx, current, *address); err != nil {
			return Source{}, err
		}
	}
	if err := c.store.ChangeFeed(ctx, userID, id, change, c.rules); err != nil {
		return Source{}, err
	}
	return c.read(ctx, userID, id)
}

// addressFor looks for a feed at address for the source current.
func (c *Choices) addressFor(ctx context.Context, current store.ChosenFeed, address string) (*store.FeedAddress, error) {
	found, known, err := c.find(ctx, address, c.finder.Find)
	if err != nil {
		return nil, err
	}
	to := &store.FeedAddress{URL: found.URL, Also: []string{found.FinalURL}, LinkOnly: found.LinkOnly, Own: true}
	if known != nil && known.Key == current.Key {
		to.URL, to.Also, to.Own = known.URL, []string{found.URL, found.FinalURL}, false
	}
	if found.RulesUnread && current.LinkOnly && capture.Normalize(to.URL) == capture.Normalize(current.URL) {
		to.LinkOnly = true // the refusal seen before stands until its site says otherwise
	}
	if c.catalogue.source(current.Key) == nil {
		to.Site = found.Site // the catalogue gives the one of its own sources
	}
	return to, nil
}

// Retry asks the feed of a source at once. When it answers, its failure is forgotten and the collector
// reads it within 15 minutes: an article saved here, beside an edition being made, would be in neither
// that one nor new for the next (design D8). Otherwise nothing is written, and the error is an
// *extraction.FindError.
func (c *Choices) Retry(ctx context.Context, userID string, id int64) (Source, error) {
	current, err := c.store.ChosenFeed(ctx, userID, id, c.now())
	if err != nil {
		return Source{}, err
	}
	if err := c.finder.Ask(ctx, current.URL); err != nil {
		return Source{}, err
	}
	if err := c.store.ForgetFailure(ctx, userID, id); err != nil {
		return Source{}, err
	}
	return c.read(ctx, userID, id)
}

func (c *Choices) read(ctx context.Context, userID string, id int64) (Source, error) {
	now := c.now()
	f, err := c.store.ChosenFeed(ctx, userID, id, now)
	if err != nil {
		return Source{}, err
	}
	return c.sourceOf(f, now), nil
}

// checkWords returns the name or the words of a topic on one line, its white space collapsed: 1 to limit
// characters, one that can be seen at least, and no control character.
func checkWords(field, words string, limit int) (string, error) {
	words = strings.Join(strings.Fields(words), " ")
	switch {
	case utf8.RuneCountInString(words) > limit:
		return "", &ValidationError{Field: field, Reason: "too long"}
	case strings.ContainsFunc(words, unicode.IsControl):
		return "", &ValidationError{Field: field, Reason: "a control character"}
	case naming.CategoryKey(words) == "" || !strings.ContainsFunc(words, isVisible):
		return "", &ValidationError{Field: field, Reason: "blank"}
	}
	return words, nil
}

// isVisible tells whether a reader sees r: a name of spaces without width would be a blank one.
func isVisible(r rune) bool {
	return unicode.IsLetter(r) || unicode.IsNumber(r) || unicode.IsPunct(r) || unicode.IsSymbol(r)
}

// checkIDs refuses more identifiers than could ever be accepted, each one costing a write, and those
// below 1.
func checkIDs(field string, ids []int64, limit int) error {
	if len(ids) > limit {
		return &ValidationError{Field: field, Reason: "too long"}
	}
	if slices.ContainsFunc(ids, func(id int64) bool { return id < 1 }) {
		return &ValidationError{Field: field, Reason: "below 1"}
	}
	return nil
}

package edition

import (
	"context"
	"errors"
	"log/slog"
	"net/url"
	"slices"
	"strings"

	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
)

const (
	// maxSources is the number of articles of an event that its writing is asked from.
	maxSources = 6
	// maxPages is the number of pages of an event asked of their sites.
	maxPages = 2
)

// errPostponed: the AI did not answer, and the next call of the maker may get an edition told.
var errPostponed = errors.New("the edition is postponed")

// try is one making of an edition with the AI (news-writing design D2). It starts from nothing and
// keeps nothing: what an earlier one was answered is asked again.
type try struct {
	writer       Writer
	sites        Sites
	clock        schedule.Clock
	logger       *slog.Logger
	userID, date string
	told         []store.ToldStory    // the two days before
	topics       []Topic              // followed when the try starts
	active       []store.ActiveFollow // the follows active when the try starts
	// weighing are the dismissed events read when the try starts; dismissed and dismissals are what
	// the requests give of them and the dismissal of each number, once the sites were asked
	// (dismiss-learns design D2).
	weighing   []store.WeighingDismissal
	dismissed  []Dismissed
	dismissals map[int]*dismissal
	patient    bool // a silent AI is waited for

	// sent are the follows sent to a sorting, and looked is false once a sorting asked did not answer
	// (news-follow design D10).
	sent   []*following
	looked bool
}

// result is what a try made: the events of the edition, the sentences removed for length, and the
// follows.
type result struct {
	stories []store.EditionStory
	cut     int
	// followed and looked are those of store.Edition: followed are the follows active when the try
	// started; looked tells whether the AI could look for the next step of each of them (RG-128).
	followed []int64
	looked   bool
	sent     int // follows sent to a sorting, for the log
	// close are the events set aside as close to a dismissal, the general news first (RG-140).
	close []store.CloseStory
}

// run sorts both sections, then tells them, and returns what it made. Its only error is errPostponed.
// The end of the time of ctx is a silence of the AI.
func (t *try) run(ctx context.Context, generalGroups, techGroups []*group) (result, error) {
	readable, refused, followed := t.askSites(ctx, slices.Concat(generalGroups, techGroups))
	if !readable || isOver(ctx) {
		// The network is down, or the time over: the sites said nothing of these articles, and the
		// AI would be as silent. The marks made meanwhile are taken back: the edition keeps them
		// (news-keep design D4).
		for _, a := range refused {
			a.LinkOnly = false
		}
		if t.patient {
			return result{}, errPostponed
		}
		return withoutAny(generalGroups, techGroups, t.active), nil
	}

	topics, before := t.topics, t.told
	t.looked = true
	general, generalSteps, generalClose, err := t.sort(ctx, store.SectionGeneral, generalGroups, nil, followed)
	if err != nil {
		return result{}, err
	}
	// The next steps of the general news are told to the tech watch by their headline, and their
	// follows are not (news-follow design D6).
	t.told = slices.Concat(before, headlines(general), headlines(generalSteps))
	continued := continuedBy(generalSteps)
	rest := slices.DeleteFunc(slices.Clone(followed), func(f *following) bool { return continued[f] })
	tech, techSteps, techClose, err := t.sort(ctx, store.SectionTech, techGroups, topics, rest)
	if err != nil {
		return result{}, err
	}

	// The general news first: pages that take all the time do not cost them their text.
	if err := t.write(ctx, t.prepare(store.SectionGeneral, slices.Concat(general, generalSteps), before, nil)); err != nil {
		return result{}, err
	}
	techText := t.prepare(store.SectionTech, slices.Concat(tech, techSteps), before, topics)
	t.readPages(ctx, techText)
	if err := t.write(ctx, techText); err != nil {
		return result{}, err
	}
	cut := shorten(generalSteps, techSteps, general, tech)
	return result{
		stories: storiesOf(general, tech, generalSteps, techSteps), cut: cut,
		followed: seqsOf(t.active, func(f store.ActiveFollow) int64 { return f.Seq }), sent: len(t.sent),
		// Only a morning when the AI could look for every follow counts (RG-128): not when one had
		// nothing to send, nor when no sorting was asked, nor when one did not answer.
		looked: t.looked && len(t.sent) == len(t.active),
		close:  append(closeStoriesOf(store.SectionGeneral, generalClose), closeStoriesOf(store.SectionTech, techClose)...),
	}, nil
}

// withoutAny is the edition made without the AI: nothing is linked to the follows, which were not
// looked for, nor sent (RG-129), and no dismissal weighs (RG-133): nothing is close to one.
func withoutAny(generalGroups, techGroups []*group, active []store.ActiveFollow) result {
	return result{
		stories:  storiesOf(withoutAI(generalGroups, store.SectionGeneral), withoutAI(techGroups, store.SectionTech), nil, nil),
		followed: seqsOf(active, func(f store.ActiveFollow) int64 { return f.Seq }),
	}
}

// isOver tells whether the time of the try is over, or the service stops.
func isOver(ctx context.Context) bool { return ctx.Err() != nil }

// storiesOf are the events of both sections, as they are saved: each next step after the others of
// its section.
func storiesOf(general, tech, generalSteps, techSteps []*event) (stories []store.EditionStory) {
	for _, e := range slices.Concat(general, generalSteps) {
		stories = append(stories, e.story(store.SectionGeneral))
	}
	for _, e := range slices.Concat(tech, techSteps) {
		stories = append(stories, e.story(store.SectionTech))
	}
	return stories
}

// askSites marks as link-only the articles whose site does not let an AI read them (RG-121), and
// returns those it marked. readable is false when not one of the sites asked could be read. When
// they can be, it also asks the sites of the steps without text of the active follows, and returns
// what may be sent of each (news-follow design D6), then those of the dismissed events without a
// title, and keeps what may be sent of them (dismiss-learns design D2): its line of log counts them.
func (t *try) askSites(ctx context.Context, groups []*group) (readable bool, refused []*store.EditionCandidate, followed []*following) {
	start := t.clock.Now()
	refusing := map[string]bool{}
	for _, g := range groups {
		for i := range g.articles {
			a := &g.articles[i]
			if a.LinkOnly || t.sites.Allowed(ctx, a.URL) {
				continue
			}
			a.LinkOnly = true
			refused = append(refused, a)
			refusing[siteOf(a.URL)] = true
		}
	}
	hosts, unreadable := t.sites.Counts()
	if readable = hosts == 0 || unreadable < hosts; readable {
		followed = followedOf(ctx, t.active, t.sites)
		t.dismissed, t.dismissals = dismissedOf(ctx, t.weighing, t.topics, t.sites)
		hosts, unreadable = t.sites.Counts()
	}
	t.logger.InfoContext(ctx, "news edition sites", slog.Int("hosts", hosts), slog.Int("refused", len(refusing)),
		slog.Int("unreadable", unreadable), slog.Int("articles_refused", len(refused)), slog.Duration("duration", t.clock.Now().Sub(start)))
	return readable, refused, followed
}

// siteOf is the scheme and host of a page, or the address itself when it has none.
func siteOf(page string) string {
	u, err := url.Parse(page)
	if err != nil {
		return page
	}
	return strings.ToLower(u.Scheme + "://" + u.Host)
}

// unanswered tells what err, which the AI answered to a request, makes of the try: nil when its
// section goes without that answer, or errPostponed. The errors of a Writer hold no content.
func (t *try) unanswered(ctx context.Context, err error) error {
	if errors.Is(err, ErrNoText) {
		return nil
	}
	if !errors.Is(err, ErrSilent) && !isOver(ctx) {
		t.logger.ErrorContext(ctx, "news edition failed", slog.String("error", err.Error()))
	}
	if t.patient {
		return errPostponed
	}
	return nil
}

// sort returns the events that enter a section, in their order, the next steps of followed it holds
// and the events set aside as close to a dismissal: as the AI sorted its articles, or as without the
// AI when it gave no answer, without any next step nor close event. A section without any article to
// send asks nothing, and counts as looked at.
func (t *try) sort(ctx context.Context, section string, groups []*group, topics []Topic, followed []*following) (events, steps, near []*event, err error) {
	articles, ids := numbered(groups)
	sent, numbers := numberedFollows(followed)
	var sorting Sorting
	if len(articles) > 0 { // otherwise there is nothing to ask
		req := SortRequest{Date: t.date, Section: section, Topics: topics, Told: t.told, Groups: articles, Followed: sent, Dismissed: t.dismissed}
		if section == store.SectionTech {
			req.Keep = byTurns(groups)
		}
		if len(followed) > 0 {
			usual := req.Keep
			if usual == nil {
				for place := range articles {
					usual = append(usual, place)
				}
			}
			req.Keep = likelyFirst(groups, followed, usual)
		}
		for _, f := range followed {
			if !slices.Contains(t.sent, f) {
				t.sent = append(t.sent, f)
			}
		}
		sorting, err = t.writer.Sort(ctx, t.userID, req)
		if err != nil {
			t.looked = false
			return withoutAI(groups, section), nil, nil, t.unanswered(ctx, err)
		}
	}
	sorted := tie(groups, ids, numbers, t.dismissals, sorting)
	steps = sorted.nextSteps()
	near = sorted.closeEvents(section, topics)
	if section == store.SectionGeneral {
		for _, e := range steps {
			judgedGeneral(e)
		}
		return generalNews(sorted), steps, near, nil
	}
	judgedTech(steps, topics)
	return techWatch(sorted, topics), steps, near, nil
}

// numbered returns the articles of groups that may be sent, numbered from 1 in order, and the
// identifier of the article of each number. Nothing tells that a group holds others.
func numbered(groups []*group) (sent [][]Article, ids map[int]int64) {
	ids = map[int]int64{}
	for _, g := range groups {
		var articles []Article
		for _, a := range g.articles {
			if a.LinkOnly {
				continue
			}
			number := len(ids) + 1
			ids[number] = a.ID
			articles = append(articles, sendable(number, a))
		}
		if len(articles) > 0 {
			sent = append(sent, articles)
		}
	}
	return sent, ids
}

// sendable is what may be sent of a, which is not link-only.
func sendable(number int, a store.EditionCandidate) Article {
	return Article{ID: number, Media: a.Media, Title: a.Title, Summary: a.Summary, PublishedAt: a.PublishedAt, New: a.New}
}

// headlines are the events of the general news as the sorting of the tech watch is told them: by
// the title of their first article that may be sent.
func headlines(general []*event) (told []store.ToldStory) {
	for _, e := range general {
		if i := slices.IndexFunc(e.articles, func(a store.EditionCandidate) bool { return !a.LinkOnly }); i >= 0 {
			told = append(told, store.ToldStory{Title: e.articles[i].Title})
		}
	}
	return told
}

// writing is the request of the text of a section, and what its numbers stand for.
type writing struct {
	request WriteRequest
	events  map[int]*event
	sources map[int]source
	pages   map[int][]int // the numbers of the articles of each event, the first to read first
}

// source is an article sent to be told.
type source struct {
	event *event
	place int // in its event, from 1
	url   string
}

// prepare makes the request for the text of the events of a section that the AI sorted, told being
// those of the two days before.
func (t *try) prepare(section string, events []*event, told []store.ToldStory, topics []Topic) writing {
	w := writing{
		request: WriteRequest{Date: t.date, Section: section, Told: told},
		events:  map[int]*event{}, sources: map[int]source{}, pages: map[int][]int{},
	}
	for _, e := range events {
		if !e.sent {
			continue
		}
		asked := WriteEvent{ID: len(w.events) + 1}
		if i := slices.IndexFunc(topics, func(topic Topic) bool { return topic.Key == e.topic }); i >= 0 {
			asked.Topic = topics[i]
		}
		if e.follow != nil {
			previous := e.follow.last
			asked.Previous = &previous
		}
		chosen := sourcesOf(e)
		numbers := map[int]int{} // by place in e.articles
		for _, i := range slices.Sorted(slices.Values(chosen)) {
			number := len(w.sources) + 1
			numbers[i] = number
			w.sources[number] = source{event: e, place: i + 1, url: e.articles[i].URL}
			asked.Articles = append(asked.Articles, sendable(number, e.articles[i]))
		}
		for _, i := range chosen {
			w.pages[asked.ID] = append(w.pages[asked.ID], numbers[i])
		}
		w.events[asked.ID] = e
		w.request.Events = append(w.request.Events, asked)
	}
	return w
}

// sourcesOf are the places of the articles of e that its text is asked from, the most useful first:
// the new ones, then the old ones, those set aside last (RG-114: the text tells what is new; a price
// forecast that two media quote may need them). Among each, one of every media not chosen yet, then
// the others; by date otherwise.
func sourcesOf(e *event) (chosen []int) {
	var byUse [3][]int
	for i, a := range e.articles {
		switch {
		case a.LinkOnly:
		case e.aside[a.ID]:
			byUse[2] = append(byUse[2], i)
		case a.New:
			byUse[0] = append(byUse[0], i)
		default:
			byUse[1] = append(byUse[1], i)
		}
	}
	media := map[string]bool{}
	for _, places := range byUse {
		var others []int
		for _, i := range places {
			if name := e.articles[i].Media; media[name] {
				others = append(others, i)
			} else {
				media[name] = true
				chosen = append(chosen, i)
			}
		}
		chosen = append(chosen, others...)
	}
	return chosen[:min(len(chosen), maxSources)]
}

// readPages adds to each event of w the text of the most useful of its articles, or of the next one
// when that one cannot be read (RG-121).
func (t *try) readPages(ctx context.Context, w writing) {
	for _, e := range w.request.Events {
		pages := w.pages[e.ID]
		for _, number := range pages[:min(len(pages), maxPages)] {
			text, ok := t.sites.Text(ctx, w.sources[number].url)
			if ok {
				i := slices.IndexFunc(e.Articles, func(a Article) bool { return a.ID == number })
				e.Articles[i].Text = text
				break
			}
		}
	}
}

// write gives the events of w the text the AI answers, if any.
func (t *try) write(ctx context.Context, w writing) error {
	if len(w.events) == 0 {
		return nil
	}
	texts, err := t.writer.Write(ctx, t.userID, w.request)
	if err != nil {
		return t.unanswered(ctx, err)
	}
	for _, text := range texts {
		e, asked := w.events[text.Event]
		if !asked {
			continue
		}
		delete(w.events, text.Event) // its first text counts
		e.sentences = w.sentences(e, text.Sentences)
		if len(e.sentences) > 0 && IsTitle(text.Title) {
			e.title = text.Title
		}
	}
	return nil
}

// sentences are those of answered that are within their bounds and name an article of e, with the
// places of these articles (RG-119): the facts, then the disagreements of a next step, each in the
// order written (news-follow design D8). The Writer checked them already; the database would refuse
// the whole edition for any other.
func (w writing) sentences(e *event, answered []Sentence) (kept []store.EditionSentence) {
	var disagreements []store.EditionSentence
	for _, s := range answered {
		var places []int
		for _, number := range s.Sources {
			if from, sent := w.sources[number]; sent && from.event == e {
				places = append(places, from.place)
			}
		}
		slices.Sort(places)
		if places = slices.Compact(places); len(places) == 0 || !IsSentence(s.Text) {
			continue
		}
		if s.Disagreement && e.follow != nil {
			disagreements = append(disagreements, store.EditionSentence{Text: s.Text, Kind: store.SentenceDisagreement, Sources: places})
			continue
		}
		kept = append(kept, store.EditionSentence{Text: s.Text, Sources: places})
	}
	return append(kept, disagreements...)
}

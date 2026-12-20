package edition

import (
	"cmp"
	"slices"
	"strings"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// What enters an edition once the AI sorted the articles, and in which order (news-writing design
// D6, D7, D10). The AI says what belongs together and what it is worth; the rules are here.

const (
	// wordsPerMinute is the reading speed of RG-25.
	wordsPerMinute = 230
	// maxWords is what the titles and sentences of an edition hold: 6 minutes (RG-114).
	maxWords = 6 * wordsPerMinute
	// maxGeneralSentences and maxTechSentences are the number of sentences of an event of each
	// section (RG-114).
	maxGeneralSentences = 3
	maxTechSentences    = 5
)

// importances are those of RG-117, the lowest first.
var importances = []string{store.ImportanceInfo, store.ImportanceNotable, store.ImportanceImportant, store.ImportanceMajor}

// event is an event of an edition: a group of titles, or the articles the AI put together.
type event struct {
	group // without titles once sorted: nothing joins it any more
	// sent: the AI saw one of its articles at least. Otherwise it has neither importance, topic nor
	// text.
	sent              bool
	importance, topic string
	topicName         string         // of topic, in the tech watch
	topicID           int64          // of topic, in the tech watch: never sent
	aside             map[int64]bool // the articles set aside, of the whole section

	title     string
	sentences []store.EditionSentence

	// names is the follow the answer says it continues, nil for none; follow is that follow once the
	// event is its next step (news-follow design D7).
	names, follow *following
	// like is the dismissed event the answer says it continues or resembles, nil for none or for a
	// number the request did not hold, and how (dismiss-learns design D3).
	like *dismissal
	how  string
}

func (e *event) story(section string) store.EditionStory {
	story := e.group.story(section)
	story.Title, story.Sentences = e.title, e.sentences
	story.Importance, story.Topic, story.TopicName, story.TopicID = e.importance, e.topic, e.topicName, e.topicID
	if e.follow != nil {
		story.Follow = e.follow.seq
	}
	return story
}

// withoutAI returns the groups of a section that enter an edition made without the AI, in their
// order (RG-115, RG-116). A group without any new article stays out: it was there for the previous
// edition, and did not enter.
func withoutAI(groups []*group, section string) (kept []*event) {
	for _, g := range groups {
		if g.hasNews() && (section != store.SectionGeneral || g.media() >= minMedia) && len(kept) < maxStories {
			kept = append(kept, &event{group: group{articles: g.articles}})
		}
	}
	return kept
}

// sortedEvents are the events a sorting makes of the groups of a section.
type sortedEvents struct {
	events []*event // in the order of the answer, then those it does not name
	seen   map[int64]bool
	aside  map[int64]bool
}

// tie puts the articles of groups together as the sorting s of the request that held sent, the
// follows of followed and the dismissed events of dismissed, by their numbers, says. An
// article goes to the first event that names it. Those the AI saw and did not name join the only
// event named that holds others of their group: alone, they would tell it twice. When several do,
// the AI split the group on purpose, and when none does it forgot it: they stay together, as info.
// Those it did not see follow most of their group, to the event named first on a tie; a group it saw
// nothing of is an event of its own.
func tie(groups []*group, sent map[int]int64, followed map[int]*following, dismissed map[int]*dismissal, s Sorting) sortedEvents {
	made := sortedEvents{seen: map[int64]bool{}, aside: map[int64]bool{}}
	for _, id := range sent {
		made.seen[id] = true
	}
	for _, n := range s.LeftOut {
		delete(made.seen, sent[n])
	}
	for _, n := range s.SetAside {
		made.aside[sent[n]] = true
	}
	articles := map[int64]store.EditionCandidate{}
	for _, g := range groups {
		for _, a := range g.articles {
			articles[a.ID] = a
		}
	}
	owner := map[int64]int{} // the place in made.events of the event of each article
	// put gives e, at its place, the articles that no event has yet.
	put := func(e *event, place int, ids []int64) {
		for _, id := range ids {
			if _, taken := owner[id]; !taken {
				owner[id] = place
				e.articles = append(e.articles, articles[id])
			}
		}
	}
	add := func(e *event, ids []int64) {
		if put(e, len(made.events), ids); len(e.articles) > 0 {
			e.aside = made.aside
			made.events = append(made.events, e)
		}
	}
	for _, named := range s.Events {
		var ids []int64
		for _, n := range named.Articles {
			if id := sent[n]; made.seen[id] {
				ids = append(ids, id)
			}
		}
		like, how := likeOf(named.Like, dismissed)
		add(&event{sent: true, importance: named.Importance, topic: named.Topic, names: followed[named.Follows], like: like, how: how}, ids)
	}
	for _, g := range groups {
		var seen, others []int64
		holders := map[int]bool{} // the events named that hold articles of the group
		for _, a := range g.articles {
			if !made.seen[a.ID] {
				others = append(others, a.ID)
				continue
			}
			seen = append(seen, a.ID)
			if place, named := owner[a.ID]; named {
				holders[place] = true
			}
		}
		// Those that no event names.
		if len(holders) == 1 {
			for place := range holders {
				put(made.events[place], place, seen)
			}
		} else {
			add(&event{sent: true}, seen)
		}
		if len(seen) == 0 {
			add(&event{}, others)
			continue
		}
		held := make([]int, len(made.events)) // the articles of the group in each event
		for _, id := range seen {
			held[owner[id]]++
		}
		most := made.events[slices.Index(held, slices.Max(held))]
		for _, id := range others {
			most.articles = append(most.articles, articles[id])
		}
	}
	for _, e := range made.events {
		slices.SortFunc(e.articles, byPage)
	}
	return made
}

// hasNews tells whether e may enter: an article collected since the previous edition brings
// something new. The AI judges it by setting it aside or not. A title it did not see counts only
// when no new one was judged, and not for an event all set aside: it says nothing of what is new.
func (s sortedEvents) hasNews(e *event) bool {
	var judged, fresh, unseen bool
	open := !e.sent
	for _, a := range e.articles {
		seen, kept := s.seen[a.ID], !s.aside[a.ID]
		open = open || seen && kept
		judged = judged || seen && a.New
		fresh = fresh || seen && a.New && kept
		unseen = unseen || !seen && a.New
	}
	if judged {
		return fresh
	}
	return unseen && open
}

// generalNews returns the events that enter the general news, in their order (RG-115, RG-117).
func generalNews(s sortedEvents) []*event {
	var kept []*event
	for _, e := range s.events {
		judgedGeneral(e)
		weighty := e.importance == store.ImportanceImportant || e.importance == store.ImportanceMajor
		if s.hasNews(e) && (weighty || e.media() >= minMedia) {
			kept = append(kept, e)
		}
	}
	slices.SortFunc(kept, func(a, b *event) int {
		return cmp.Or(cmp.Compare(rank(b.importance), rank(a.importance)), byImportance(&a.group, &b.group))
	})
	return kept[:min(len(kept), maxStories)]
}

// judgedGeneral gives e, an event of the general news, an importance the edition knows and no topic.
func judgedGeneral(e *event) {
	e.topic = ""
	if e.sent && !slices.Contains(importances, e.importance) {
		e.importance = store.ImportanceInfo
	}
}

// rank is the place of an importance among them. An event without any, told only by titles that the
// AI did not see, ranks with the notable ones (RG-115).
func rank(importance string) int {
	if importance == "" {
		importance = store.ImportanceNotable
	}
	return slices.Index(importances, importance)
}

// techWatch returns the events that enter the tech watch, the most relevant first (RG-118): the Places
// of each topic, as its weight is (RG-141), and maxStories in all. Nothing fills it.
func techWatch(s sortedEvents, topics []Topic) []*event {
	places, byKey := map[string]int{}, map[string]Topic{}
	for _, t := range topics {
		places[t.Key], byKey[t.Key] = t.Places, t
	}
	var kept []*event
	for _, e := range s.events {
		e.importance = ""
		if s.hasNews(e) && places[e.topic] > 0 && len(kept) < maxStories {
			places[e.topic]--
			e.topicName, e.topicID = byKey[e.topic].Name, byKey[e.topic].ID
			kept = append(kept, e)
		}
	}
	return kept
}

// judgedTech gives the next steps of the tech watch the topic the answer gave them when the request
// held it, none otherwise: a next step takes no place of its topic (news-follow design D7).
func judgedTech(steps []*event, topics []Topic) {
	for _, e := range steps {
		e.importance = ""
		i := slices.IndexFunc(topics, func(t Topic) bool { return t.Key == e.topic })
		if i < 0 {
			e.topic = ""
			continue
		}
		e.topicName, e.topicID = topics[i].Name, topics[i].ID
	}
}

// shorten cuts the events of an edition to its length, and returns the number of sentences it removed:
// those beyond the number of their section, then, while the whole is too long, the last one of an
// event, from the last event of the tech watch to the first of the general news, then from the last
// next step to the first, and again (news-follow design D9). A next step has the number of its
// section. The first sentence of an event always stays.
func shorten(generalSteps, techSteps, general, tech []*event) (cut int) {
	events, words := slices.Concat(generalSteps, techSteps, general, tech), 0
	for i, e := range events {
		most := maxTechSentences
		if i < len(generalSteps) || i >= len(generalSteps)+len(techSteps) && i < len(generalSteps)+len(techSteps)+len(general) {
			most = maxGeneralSentences
		}
		if extra := len(e.sentences) - most; extra > 0 {
			e.sentences = e.sentences[:most]
			cut += extra
		}
		words += shownWords(shownTitle(e.title, e.articles[0].EditionArticle), e.sentences)
	}
	for removed := true; removed; {
		removed = false
		for _, e := range slices.Backward(events) {
			if words <= maxWords {
				return cut
			}
			if last := len(e.sentences) - 1; last > 0 {
				words -= wordCount(e.sentences[last].Text)
				e.sentences = e.sentences[:last]
				cut, removed = cut+1, true
			}
		}
	}
	return cut
}

// wordCount counts the words of a text as the reading time of an item does (RG-25).
func wordCount(text string) int { return len(strings.Fields(text)) }

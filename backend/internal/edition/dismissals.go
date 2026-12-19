package edition

import (
	"context"
	"encoding/json"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// The dismissed events that weigh on the sorting (RG-133, RG-140, dismiss-learns design D1 to D3):
// what the requests are told of them, and what is set aside as close to one of them.

const (
	// dismissedDays is the number of days before an edition whose dismissed events weigh on it
	// (RG-133).
	dismissedDays = 7
	// maxDismissed is the number of dismissed events of a request, and maxDismissedBytes what they
	// hold in it: the events of the oldest editions are left out first (design D2).
	maxDismissed      = 40
	maxDismissedBytes = 6_000
	// maxDismissedTitles is the number of titles of articles that tell a dismissed event without a
	// title of its own.
	maxDismissedTitles = 3
)

// The ways an event of an answer is like a dismissed event (design D3).
const (
	LikeContinues = "continues" // the same affair, moving on
	LikeClose     = "close"     // another event of the same topic and kind, in the tech watch only
)

// Dismissed is a dismissed event as a sorting request gives it (design D2): the title the AI wrote
// of it, or, without any, the titles of its first articles that the AI may read that morning. Never
// an identifier of the database or of the app, nor anything of an item (RG-12, RG-112, RG-121).
type Dismissed struct {
	ID     int    // its number in the request, from 1
	Title  string // the one written, "" without any
	Titles []string
	// Topic is the key, in the request, of the followed topic of a dismissed event of the tech watch,
	// "" when it has none or the user follows it no more.
	Topic string
}

// DismissedLike is what an answer says of an event that is like a dismissed event: the number of
// that event in the request, and how, LikeContinues or LikeClose. ID 0 is none.
type DismissedLike struct {
	ID  int
	How string
}

// dismissal is a dismissed event as a try holds it.
type dismissal struct {
	storyID int64  // edition_stories.id: never sent
	topic   string // the key of its topic this morning, "" without any
}

// sentDismissed is the form of a Dismissed in a request, for its length (design D2). Marshalled
// with the escapes of encoding/json, it is never shorter than the request's.
type sentDismissed struct {
	ID     int      `json:"id"`
	Title  string   `json:"title,omitempty"`
	Titles []string `json:"titles,omitempty"`
	Topic  string   `json:"topic,omitempty"`
}

// dismissedOf are the dismissed events of weighing as the requests give them, numbered from 1 in
// their order, and the dismissal of each number. An event without a title of its own gives the titles
// of its first articles that were not link-only that morning and whose site lets the AI read them
// this one, asked through sites; one with nothing to send is left out, and does not weigh. Then
// maxDismissed events at most, and maxDismissedBytes: the last ones are left out.
func dismissedOf(ctx context.Context, weighing []store.WeighingDismissal, topics []Topic, sites Sites) (sent []Dismissed, numbers map[int]*dismissal) {
	keys := map[int64]string{}
	for _, t := range topics {
		keys[t.ID] = t.Key
	}
	var held []*dismissal
	for _, w := range weighing {
		if len(sent) == maxDismissed {
			break
		}
		asked := Dismissed{ID: len(sent) + 1, Title: w.Title}
		if w.Section == store.SectionTech && w.TopicID != 0 {
			asked.Topic = keys[w.TopicID]
		}
		if asked.Title == "" {
			for _, a := range w.Articles {
				if len(asked.Titles) == maxDismissedTitles {
					break
				}
				if !a.LinkOnly && sites.Allowed(ctx, a.URL) {
					asked.Titles = append(asked.Titles, a.Title)
				}
			}
			if len(asked.Titles) == 0 {
				continue // nothing of it may reach the AI this morning
			}
		}
		sent, held = append(sent, asked), append(held, &dismissal{storyID: w.ID, topic: asked.Topic})
	}
	for len(sent) > 0 && dismissedBytes(sent) > maxDismissedBytes {
		sent, held = sent[:len(sent)-1], held[:len(held)-1]
	}
	numbers = map[int]*dismissal{}
	for i, d := range held {
		numbers[i+1] = d
	}
	return sent, numbers
}

// dismissedBytes is the length of sent in a request.
func dismissedBytes(sent []Dismissed) int {
	shaped := make([]sentDismissed, 0, len(sent))
	for _, d := range sent {
		shaped = append(shaped, sentDismissed(d))
	}
	raw, err := json.Marshal(shaped)
	if err != nil {
		return maxDismissedBytes + 1 // strings and numbers always marshal; in doubt, too long
	}
	return len(raw)
}

// likeOf is the dismissal an answer names in like, nil when the request did not hold its number or
// how is unknown.
func likeOf(like DismissedLike, numbers map[int]*dismissal) (*dismissal, string) {
	d := numbers[like.ID]
	if d == nil || like.How != LikeContinues && like.How != LikeClose {
		return nil, ""
	}
	return d, like.How
}

// closeEvents takes out of s the events of section that the answer marks as like a dismissed event,
// once the next steps are out (a next step of a follow wins, RG-128), and returns those kept as
// close to their dismissal, MaxCloseStories at most, in the order of the answer (design D3):
//   - in the general news, an event that continues a dismissed event leaves the section, but one
//     judged important or major, which enters on its own terms; it is kept as close when it would
//     have entered, with news and two media; « close » is ignored;
//   - in the tech watch, an event that continues a dismissed event, or is close to one of its own
//     topic, leaves the section, and is kept as close when it has news and a followed topic.
//
// Any other mark is dropped, and its event judged as any other.
func (s *sortedEvents) closeEvents(section string, topics []Topic) (kept []*event) {
	followed := map[string]bool{}
	for _, t := range topics {
		followed[t.Key] = true
	}
	var others []*event
	for _, e := range s.events {
		out, keep := false, false
		switch {
		case e.like == nil:
		case section == store.SectionGeneral:
			// The importance is read before generalNews judges the events left: judgedGeneral gives the
			// same result twice, so calling it here changes nothing of what generalNews does.
			judgedGeneral(e)
			weighty := e.importance == store.ImportanceImportant || e.importance == store.ImportanceMajor
			if e.how == LikeContinues && !weighty {
				out, keep = true, s.hasNews(e) && e.media() >= minMedia
			}
		case e.how == LikeContinues || e.like.topic != "" && e.like.topic == e.topic:
			out, keep = true, s.hasNews(e) && followed[e.topic]
		}
		if !out {
			e.like, e.how = nil, ""
			others = append(others, e)
			continue
		}
		if keep && len(kept) < store.MaxCloseStories {
			kept = append(kept, e)
		}
	}
	s.events = others
	return kept
}

// closeStoriesOf are the close events of a section as they are saved.
func closeStoriesOf(section string, events []*event) (stories []store.CloseStory) {
	for _, e := range events {
		stories = append(stories, store.CloseStory{Section: section, Articles: e.group.story(section).Articles, DismissedID: e.like.storyID})
	}
	return stories
}

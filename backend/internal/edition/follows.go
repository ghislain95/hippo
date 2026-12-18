package edition

import (
	"context"
	"slices"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// The followed events of an edition (RG-128, RG-129, news-follow design D6, D7, D10, D12): what the
// sorting is told of them, which event continues each, and what is kept first of a full request.

// following is a follow active when a try starts, as its requests give it.
type following struct {
	seq  int64    // never sent
	last Followed // its last step, without a number
}

// followedOf are the active follows as the requests give them, those with nothing to send left out
// (design D6). A step with a text gives it; a step without any gives the titles of its articles that
// were not link-only that morning and whose site lets the AI read them this one, asked through sites.
// The title a step without text is shown with is never sent: it is the one of its first article,
// which may be link-only.
func followedOf(ctx context.Context, active []store.ActiveFollow, sites Sites) (followed []*following) {
	for _, f := range active {
		last := Followed{}
		if len(f.Last.Sentences) > 0 {
			last.Title = f.Last.Title
			for _, s := range f.Last.Sentences {
				last.Sentences = append(last.Sentences, s.Text)
			}
		} else {
			for _, a := range f.Last.Articles {
				if !a.LinkOnly && sites.Allowed(ctx, a.URL) {
					last.Titles = append(last.Titles, a.Title)
				}
			}
			if len(last.Titles) == 0 {
				continue // nothing of it may reach the AI this morning
			}
		}
		followed = append(followed, &following{seq: f.Seq, last: last})
	}
	return followed
}

// seqsOf are the seq of follows.
func seqsOf[F any](follows []F, seq func(F) int64) (seqs []int64) {
	for _, f := range follows {
		seqs = append(seqs, seq(f))
	}
	return seqs
}

// numberedFollows are follows as a request gives them, numbered from 1, and the follow of each
// number.
func numberedFollows(follows []*following) (sent []Followed, numbers map[int]*following) {
	numbers = map[int]*following{}
	for i, f := range follows {
		asked := f.last
		asked.ID = i + 1
		sent = append(sent, asked)
		numbers[asked.ID] = f
	}
	return sent, numbers
}

// likelyFirst returns the places of groups to keep first when a request cannot hold them all (design
// D12): the groups whose titles match the last step of one of follows, then the others in the order of
// usual. A title matches as a title joins a group: at matchingPlaces places. Like usual, the places are
// those among the groups that hold an article to send.
func likelyFirst(groups []*group, follows []*following, usual []int) []int {
	var steps []title
	for _, f := range follows {
		if f.last.Title != "" {
			steps = append(steps, readTitle(f.last.Title))
			continue
		}
		for _, t := range f.last.Titles {
			steps = append(steps, readTitle(t))
		}
	}
	var likely []int
	place := 0
	for _, g := range groups {
		sendable := false
		for _, a := range g.articles {
			if a.LinkOnly {
				continue
			}
			sendable = true
			read := readTitle(a.Title)
			if !slices.Contains(likely, place) && slices.ContainsFunc(steps, func(step title) bool { return places(read, step) >= matchingPlaces }) {
				likely = append(likely, place)
			}
		}
		if sendable {
			place++
		}
	}
	return append(likely, slices.DeleteFunc(slices.Clone(usual), func(p int) bool { return slices.Contains(likely, p) })...)
}

// nextSteps takes out of s the next step of each follow its answer names: the first event that names
// it and has something new, in the order of the answer (design D7). An event whose articles were all
// set aside is no next step, and does not keep a later one from being it: the order the AI gives its
// events in loses no next step. Another event that names the same follow stays an ordinary event.
func (s *sortedEvents) nextSteps() (steps []*event) {
	var others []*event
	for _, e := range s.events {
		if f := e.names; f != nil && !slices.ContainsFunc(steps, func(step *event) bool { return step.follow == f }) && s.hasNews(e) {
			e.follow = f
			steps = append(steps, e)
			continue
		}
		others = append(others, e)
	}
	s.events = others
	return steps
}

// continuedBy are the follows that steps continue.
func continuedBy(steps []*event) map[*following]bool {
	continued := map[*following]bool{}
	for _, e := range steps {
		continued[e.follow] = true
	}
	return continued
}

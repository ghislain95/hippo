package edition

import (
	"fmt"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// Topic is a subject the user follows, in natural language: what is worth telling about it, and
// what is not (RG-118, RG-126).
type Topic struct {
	Key  string // in the answers of the AI and in edition_stories
	Name string
	Text string
	// ID and Places stay in the process (RG-121, dismiss-learns design D5): the requests give the key,
	// the name and the words alone. ID is topics.id; Places is the number of events of the topic in
	// the tech watch, as its weight is (RG-141).
	ID     int64
	Places int
}

// placesOf is the number of events of a topic of weight in the tech watch (RG-141): 3, 2 or 1.
func placesOf(weight string) int {
	switch weight {
	case store.WeightMore:
		return 3
	case store.WeightLess:
		return 1
	}
	return 2
}

// topicsOf are the followed topics as a request gives them. One that the user created has no key in
// the catalogue: it is named « theme-1 », « theme-2 »…, so that no identifier of the database leaves.
func topicsOf(followed []store.Topic) (topics []Topic) {
	created := 0
	for _, t := range followed {
		if t.Key == "" {
			created++
			t.Key = fmt.Sprintf("theme-%d", created)
		}
		topics = append(topics, Topic{Key: t.Key, Name: t.Name, Text: t.Text, ID: t.ID, Places: placesOf(t.Weight)})
	}
	return topics
}

package storetest

import (
	"context"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// FiveTopics are the topics every user starts with, in fictional words.
var FiveTopics = []store.StartingTopic{
	{Key: "java", Name: "Java et JVM", Text: "Nouveautés de Java."},
	{Key: "ai", Name: "IA pour le dev", Text: "Agents de code."},
	{Key: "infra", Name: "Infra et DevOps", Text: "Conteneurs."},
	{Key: "databases", Name: "Bases de données", Text: "PostgreSQL avant tout."},
	{Key: "companies", Name: "Entreprises et innovations", Text: "Contrats et recherche."},
}

// JavaTopic is the first of FiveTopics.
var JavaTopic = FiveTopics[0]

// CatalogueOf is a catalogue whose sources and topics are all given at the start, each topic using
// every source that is not general: JavaTopic alone without any topics.
func CatalogueOf(topics []store.StartingTopic, sources ...store.FeedSource) store.FeedCatalogue {
	if len(topics) == 0 {
		topics = []store.StartingTopic{JavaTopic}
	}
	catalogue := store.FeedCatalogue{Known: sources, Normalize: capture.Normalize}
	var tech []string
	for _, s := range sources {
		catalogue.Starting = append(catalogue.Starting, s.Key)
		if s.Section == store.SectionTech {
			tech = append(tech, s.Key)
		}
	}
	for _, topic := range topics {
		topic.Feeds = tech
		catalogue.Topics = append(catalogue.Topics, topic)
	}
	return catalogue
}

// StartNews gives userID, through the store, sources for starting list, and JavaTopic, which uses
// those that are not general.
func StartNews(t testing.TB, st *store.Store, userID string, sources ...store.FeedSource) {
	t.Helper()
	applied, err := st.ApplyCatalogue(context.Background(), userID, CatalogueOf(nil, sources...))
	if err != nil || !applied.Started {
		t.Fatalf("ApplyCatalogue = %+v, %v; want the starting choices given", applied, err)
	}
}

// FeedTopics reads, read-only, the keys of the topics that each source of userID serves, by the key
// of the source, in the order they were followed; a topic without a key by its name.
func FeedTopics(t testing.TB, path, userID string) map[string][]string {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(context.Background(),
		`SELECT f.key, coalesce(t.key, t.name) FROM feed_topics l
		 JOIN feeds f ON f.id = l.feed_id AND f.user_id = l.user_id
		 JOIN topics t ON t.id = l.topic_id AND t.user_id = l.user_id
		 WHERE l.user_id = ? ORDER BY f.id, t.id`, userID)
	if err != nil {
		t.Fatalf("read the links of the sources: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	links := map[string][]string{}
	for rows.Next() {
		var feed, topic string
		if err := rows.Scan(&feed, &topic); err != nil {
			t.Fatalf("read the links of the sources: %v", err)
		}
		links[feed] = append(links[feed], topic)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read the links of the sources: %v", err)
	}
	return links
}

// What the user changes of the topics and the sources, through the store.

// NewsRules are rules under which no source is proposed for any topic, with the limits of the service.
var NewsRules = store.NewsRules{
	MaxTopics: 20, MaxFeeds: 120, Normalize: capture.Normalize, Proposed: func(string, string) bool { return false },
}

// TopicID is the id of the topic of userID named name.
func TopicID(t testing.TB, st *store.Store, userID, name string) int64 {
	t.Helper()
	topics, err := st.Topics(context.Background(), userID)
	if err != nil {
		t.Fatalf("Topics: %v", err)
	}
	for _, topic := range topics {
		if topic.Name == name {
			return topic.ID
		}
	}
	t.Fatalf("no topic %q among %+v", name, topics)
	return 0
}

// FeedID is the id of the source key of userID.
func FeedID(t testing.TB, st *store.Store, userID, key string) int64 {
	t.Helper()
	feeds, err := st.ChosenFeeds(context.Background(), userID, time.Now())
	if err != nil {
		t.Fatalf("ChosenFeeds: %v", err)
	}
	for _, f := range feeds {
		if f.Key == key {
			return f.ID
		}
	}
	t.Fatalf("no source %q", key)
	return 0
}

// AddTopic has userID follow a topic they created, without any source.
func AddTopic(t testing.TB, st *store.Store, userID, name, text string) {
	t.Helper()
	if _, err := st.FollowTopic(context.Background(), userID, store.NewTopic{Name: name, Text: text}, NewsRules); err != nil {
		t.Fatalf("FollowTopic: %v", err)
	}
}

// SetTopicWords gives the topic of userID named former another name and text.
func SetTopicWords(t testing.TB, st *store.Store, userID, former, name, text string) {
	t.Helper()
	if _, err := st.UpdateTopic(context.Background(), userID, TopicID(t, st, userID, former), store.TopicEdit{Name: &name, Text: &text}); err != nil {
		t.Fatalf("UpdateTopic: %v", err)
	}
}

// StopTopic has userID follow the topic named name no more.
func StopTopic(t testing.TB, st *store.Store, userID, name string) {
	t.Helper()
	if err := st.UnfollowTopic(context.Background(), userID, TopicID(t, st, userID, name)); err != nil {
		t.Fatalf("UnfollowTopic: %v", err)
	}
}

// LinkFeed ties the source key of userID to their topic named name.
func LinkFeed(t testing.TB, st *store.Store, userID, key, name string) {
	t.Helper()
	if err := st.LinkFeed(context.Background(), userID, TopicID(t, st, userID, name), FeedID(t, st, userID, key), NewsRules); err != nil {
		t.Fatalf("LinkFeed: %v", err)
	}
}

// UnlinkFeed unties the source key of userID from their topic named name.
func UnlinkFeed(t testing.TB, st *store.Store, userID, key, name string) {
	t.Helper()
	if err := st.UnlinkFeed(context.Background(), userID, TopicID(t, st, userID, name), FeedID(t, st, userID, key)); err != nil {
		t.Fatalf("UnlinkFeed: %v", err)
	}
}

// SetFeedActive cuts the source key of userID, or turns it on.
func SetFeedActive(t testing.TB, st *store.Store, userID, key string, active bool) {
	t.Helper()
	changeFeed(t, st, userID, key, store.FeedChange{Active: &active})
}

// SetOwnAddress gives the source key of userID an address of their own: it is then to read at once.
func SetOwnAddress(t testing.TB, st *store.Store, userID, key, url string) {
	t.Helper()
	changeFeed(t, st, userID, key, store.FeedChange{Address: &store.FeedAddress{URL: url, Own: true}})
}

func changeFeed(t testing.TB, st *store.Store, userID, key string, change store.FeedChange) {
	t.Helper()
	if err := st.ChangeFeed(context.Background(), userID, FeedID(t, st, userID, key), change, NewsRules); err != nil {
		t.Fatalf("ChangeFeed: %v", err)
	}
}

// AddOwnFeed gives userID the source s, tied to their topics named topics.
func AddOwnFeed(t testing.TB, st *store.Store, userID string, s store.FeedSource, topics ...string) {
	t.Helper()
	feed := store.NewFeed{FeedSource: s}
	for _, name := range topics {
		feed.TopicIDs = append(feed.TopicIDs, TopicID(t, st, userID, name))
	}
	if _, err := st.AddFeed(context.Background(), userID, feed, NewsRules); err != nil {
		t.Fatalf("AddFeed: %v", err)
	}
}

// RefuseTopicWrites makes the database at path refuse every new topic, by a trigger.
func RefuseTopicWrites(t testing.TB, path string) {
	t.Helper()
	refuseOn(t, path, "INSERT", "topics", "storetest_refuse_topic", "1")
}

package storetest

import (
	"context"
	"testing"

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

// What the user changes of the topics and the sources, by SQL until the store does it
// (news-sources, tasks 5.1 and 6.3).

func writeOne(t testing.TB, path, what, statement string, args ...any) {
	t.Helper()
	if n := ExecWithoutSequence(t, path, statement, args...); n != 1 {
		t.Fatalf("%s: %d rows written, want 1", what, n)
	}
}

// AddTopic has userID follow a topic they created.
func AddTopic(t testing.TB, path, userID, name, text string) {
	t.Helper()
	writeOne(t, path, "add topic", `INSERT INTO topics (user_id, name, name_key, text, created_at) VALUES (?1, ?2, lower(?2), ?3, '2026-12-15T04:00:00.000Z')`,
		userID, name, text)
}

// SetTopicWords gives the topic key of userID another name and text.
func SetTopicWords(t testing.TB, path, userID, key, name, text string) {
	t.Helper()
	writeOne(t, path, "set topic words", `UPDATE topics SET name = ?1, name_key = lower(?1), text = ?2 WHERE user_id = ?3 AND key = ?4`,
		name, text, userID, key)
}

// StopTopic has userID follow the topic named name no more: its links go with it.
func StopTopic(t testing.TB, path, userID, name string) {
	t.Helper()
	writeOne(t, path, "stop topic", `DELETE FROM topics WHERE user_id = ? AND name = ?`, userID, name)
}

// LinkFeed ties the source key of userID to their topic named name.
func LinkFeed(t testing.TB, path, userID, key, name string) {
	t.Helper()
	writeOne(t, path, "link feed", `INSERT INTO feed_topics (user_id, topic_id, feed_id)
		SELECT t.user_id, t.id, f.id FROM topics t JOIN feeds f ON f.user_id = t.user_id WHERE t.user_id = ? AND f.key = ? AND t.name = ?`,
		userID, key, name)
}

// UnlinkFeed unties the source key of userID from their topic named name.
func UnlinkFeed(t testing.TB, path, userID, key, name string) {
	t.Helper()
	writeOne(t, path, "unlink feed", `DELETE FROM feed_topics WHERE user_id = ?1
		AND feed_id = (SELECT id FROM feeds WHERE user_id = ?1 AND key = ?2) AND topic_id = (SELECT id FROM topics WHERE user_id = ?1 AND name = ?3)`,
		userID, key, name)
}

// AddOwnFeed gives userID a source they added: its key is in no catalogue.
func AddOwnFeed(t testing.TB, path, userID string, s store.FeedSource) {
	t.Helper()
	writeOne(t, path, "add feed", `INSERT INTO feeds (user_id, key, name, media, section, url, site, language, link_only) VALUES (?, ?, ?, ?, ?, ?, ?, NULLIF(?, ''), ?)`,
		userID, s.Key, s.Name, s.Media, s.Section, s.URL, s.Site, s.Language, s.LinkOnly)
}

// SetOwnAddress gives the source key of userID an address of their own.
func SetOwnAddress(t testing.TB, path, userID, key, url string) {
	t.Helper()
	writeOne(t, path, "set feed address", `UPDATE feeds SET url = ?, own_address = 1 WHERE user_id = ? AND key = ?`, url, userID, key)
}

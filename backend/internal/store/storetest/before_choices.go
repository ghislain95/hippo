package storetest

import (
	"context"
	"fmt"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// beforeNewsChoices is the version of a database whose sources and topics are those of the code
// (news-sources): the number of *_news_choices.sql, less one.
const beforeNewsChoices = 24

// BeforeNewsChoices is what SeedBeforeNewsChoices wrote.
type BeforeNewsChoices struct {
	UserID           string
	Inactive, Failed string // keys of sources
	// Topics are the keys of the events of the edition of 2026-12-15, in order: the five the code
	// knew, then one that no version named.
	Topics []string
}

// SeedBeforeNewsChoices creates the database at path as a service before the choices left it on 15
// December 2026 at 07:00 in Paris, and stores by SQL: a user with sources, each read in full at
// 07:00, with validators and one article; the first source turned off by hand; the second one
// failing since 07:00, last read at 05:00; an edition of that day with an event of each topic.
func SeedBeforeNewsChoices(t testing.TB, path string, sources []store.FeedSource) BeforeNewsChoices {
	t.Helper()
	CreateAtVersion(t, path, beforeNewsChoices)
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // every write below is committed
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := db.ExecContext(context.Background(), query, args...); err != nil {
			t.Fatalf("seed the database before the choices of the watch: %v", err)
		}
	}
	seed := BeforeNewsChoices{
		UserID: "01JB8Z6Q4M1X2Y3Z4A5B6C7G00", Inactive: sources[0].Key, Failed: sources[1].Key,
		Topics: []string{"java", "ai", "infra", "databases", "companies", "gardening"},
	}
	const five, seven = "2026-12-15T04:00:00.000Z", "2026-12-15T06:00:00.000Z"
	exec(`INSERT INTO users (id, name, api_token_hash, created_at, categories_seeded_at) VALUES (?1, 'owner', 'hash', ?2, ?2)`, seed.UserID, five)
	for i, s := range sources {
		id := 100 + i // not those a new database would give
		exec(`INSERT INTO feeds (id, user_id, key, name, media, section, url, link_only, etag, last_modified, last_attempt_at, last_success_at)
			VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, '"v1"', 'Tue, 15 Dec 2026 06:00:00 GMT', ?9, ?9)`,
			id, seed.UserID, s.Key, s.Name, s.Media, s.Section, s.URL, s.LinkOnly, seven)
		exec(`INSERT INTO feed_entries (user_id, feed_id, link_only, url, normalized_url, title, summary, published_at, collected_at)
			VALUES (?1, ?2, ?3, ?4, ?4, ?5, ?6, ?7, ?7)`,
			seed.UserID, id, s.LinkOnly, "https://example.com/"+s.Key, "Titre "+s.Key, map[bool]any{false: "Résumé " + s.Key}[s.LinkOnly], five)
	}
	exec(`UPDATE feeds SET active = 0 WHERE key = ?`, seed.Inactive)
	exec(`UPDATE feeds SET last_success_at = ?, failing_since = last_attempt_at, failure_reason = 'status' WHERE key = ?`, five, seed.Failed)
	exec(`INSERT INTO editions (id, user_id, date, made_at, unread) VALUES (1, ?, '2026-12-15', ?, 0)`, seed.UserID, five)
	for i, topic := range seed.Topics {
		exec(`INSERT INTO edition_stories (id, user_id, edition_id, section, position, topic) VALUES (?1, ?2, 1, 'tech', ?1, ?3)`, i+1, seed.UserID, topic)
		exec(`INSERT INTO edition_articles (user_id, story_id, position, source, media, title, url, normalized_url, published_at)
			VALUES (?1, ?2, 1, 'Octet', 'Octet', ?3, ?4, ?4, ?5)`,
			seed.UserID, i+1, "Titre de "+topic, fmt.Sprintf("https://example.com/edition/%d", i), five)
	}
	return seed
}

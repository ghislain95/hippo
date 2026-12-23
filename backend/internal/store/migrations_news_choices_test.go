package store_test

import (
	"fmt"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// newsChoicesVersion is the number of *_news_choices.sql: the one place of this file to change when
// the migration is renumbered (with latestVersion, and beforeNewsChoices of storetest).
const newsChoicesVersion = 25

// fortyFourSources are fictional sources, as many as a service before the choices has.
func fortyFourSources() []store.FeedSource {
	var sources []store.FeedSource
	for n := range 44 {
		s := store.FeedSource{
			Key: fmt.Sprintf("source-%02d", n), Name: fmt.Sprintf("Source %d", n), Media: fmt.Sprintf("Média %d", n),
			Section: store.SectionTech, URL: fmt.Sprintf("https://source-%d.example.com/feed", n), LinkOnly: n%7 == 3,
		}
		if n < 16 {
			s.Section = store.SectionGeneral
		}
		sources = append(sources, s)
	}
	return sources
}

// TestMigrationNewsChoices checks the migration of the topics and the choices of the watch
// (news-sources design D2).
func TestMigrationNewsChoices(t *testing.T) {
	t.Parallel()
	const uniqueRefused, checkRefused, keyRefused = "UNIQUE constraint failed", "CHECK constraint failed", "FOREIGN KEY constraint failed"

	t.Run("deletes nothing, names the events of the five topics and clears the validators", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.SeedBeforeNewsChoices(t, path, fortyFourSources())
		db := rawDB(t, path)
		// others are the rows of every table but the two that gain columns.
		others := func() (lines []string) {
			for _, name := range tableNames(t, db) {
				if name != "feeds" && name != "edition_stories" {
					lines = append(lines, tableRows(t, db, name)...)
				}
			}
			slices.Sort(lines)
			return lines
		}
		read := func(query string) (value string) {
			t.Helper()
			if err := db.QueryRowContext(t.Context(), query).Scan(&value); err != nil {
				t.Fatal(err)
			}
			return value
		}
		const (
			sources = `SELECT count(*) || group_concat(id || user_id || key || name || media || section || url || link_only || active ||
				last_attempt_at || last_success_at || coalesce(failing_since, '-') || coalesce(failure_reason, '-'), '|') FROM (SELECT * FROM feeds ORDER BY id)`
			stories = `SELECT count(*) || group_concat(id || user_id || edition_id || section || position || topic, '|') FROM (SELECT * FROM edition_stories ORDER BY id)`
		)
		rows, feeds, events, sequence := others(), read(sources), read(stories), sequenceOf(t, db)

		storetest.CreateAtVersion(t, path, newsChoicesVersion)

		db = rawDB(t, path)
		if after := others(); !slices.Equal(rows, after) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", rows, after)
		}
		if n := len(slices.DeleteFunc(rows, func(line string) bool { return !strings.Contains(line, "Titre source-") })); n != 44 {
			t.Errorf("the dump holds %d articles, want the 44", n)
		}
		if after := read(sources); after != feeds {
			t.Errorf("sources\n%s, want\n%s", after, feeds)
		}
		if after := read(stories); after != events {
			t.Errorf("events\n%s, want\n%s", after, events)
		}
		if n := read(`SELECT count(*) FROM feeds WHERE etag IS NULL AND last_modified IS NULL AND site = '' AND language IS NULL
			AND own_address = 0 AND last_article_at IS NULL`); n != "44" {
			t.Errorf("%s sources without validator nor anything the user changed, want the 44", n)
		}
		const named = "Java et JVM|IA pour le dev|Infra et DevOps|Bases de données|Entreprises et innovations|-"
		if names := read(`SELECT group_concat(coalesce(topic_name, '-'), '|') FROM (SELECT topic_name FROM edition_stories ORDER BY id)`); names != named {
			t.Errorf("names of the topics %s, want %s", names, named)
		}
		for _, table := range []string{"topics", "feed_topics"} {
			if !slices.Contains(tableNames(t, db), table) || len(tableRows(t, db, table)) != 0 {
				t.Errorf("want the empty table %s", table)
			}
		}
		if got := sequenceOf(t, db); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged", got, sequence)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("A topic the service no longer knows is not named", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		seed := storetest.SeedBeforeNewsChoices(t, path, fortyFourSources())
		st := storetest.OpenAt(t, path, time.Now)
		kept, err := st.KeptEdition(t.Context(), seed.UserID, "2026-12-15")
		if err != nil || len(kept.Stories) != 6 {
			t.Fatalf("KeptEdition = %+v, %v; want its six events", kept, err)
		}
		if s := kept.Stories[0]; s.Topic != "java" || s.TopicName != "Java et JVM" {
			t.Errorf("event %+v, want the name of the topic of Java", s)
		}
		if s := kept.Stories[5]; s.Topic != "gardening" || s.TopicName != "" {
			t.Errorf("event %+v, want no name for a topic no version named", s)
		}
	})

	t.Run("refuses a link across two users, two topics of one name and words out of their bounds, and unties a topic forgotten", func(t *testing.T) {
		seed, path := beforeEditionText(t)
		db := store.MigrateOnlyForTest(t, path)
		const (
			topic = `INSERT INTO topics (id, user_id, key, name, name_key, text, created_at) VALUES (?, ?, ?, ?, ?, ?, '2026-12-17T04:00:00.000Z')`
			link  = `INSERT INTO feed_topics (user_id, topic_id, feed_id) VALUES (?, ?, ?)` // source 1: the user's, 3: the other's
		)
		for _, c := range []struct {
			what, statement string
			args            []any
			refusal         string // "" when accepted
		}{
			{"a topic", topic, []any{1, seed.UserID, "java", strings.Repeat("é", 40), "a", strings.Repeat("é", 500)}, ""},
			{"a topic created", topic, []any{2, seed.UserID, nil, "B", "b", "Un texte."}, ""},
			{"a second one created", topic, []any{3, seed.UserID, nil, "C", "c", "Un texte."}, ""},
			{"the same key again", topic, []any{4, seed.UserID, "java", "D", "d", "Un texte."}, uniqueRefused},
			{"the same name again", topic, []any{4, seed.UserID, nil, "É", "b", "Un texte."}, uniqueRefused},
			{"the key and the name of another user's", topic, []any{4, seed.OtherUserID, "java", "B", "b", "Un texte."}, ""},
			{"a topic of nobody", topic, []any{5, "nobody", nil, "E", "e", "Un texte."}, keyRefused},
			{"a name too long", topic, []any{5, seed.UserID, nil, strings.Repeat("é", 41), "e", "Un texte."}, checkRefused},
			{"an empty name", topic, []any{5, seed.UserID, nil, "", "e", "Un texte."}, checkRefused},
			{"a text too long", topic, []any{5, seed.UserID, nil, "E", "e", strings.Repeat("é", 501)}, checkRefused},
			{"an empty text", topic, []any{5, seed.UserID, nil, "E", "e", ""}, checkRefused},
			{"a link", link, []any{seed.UserID, 1, 1}, ""},
			{"the same link again", link, []any{seed.UserID, 1, 1}, uniqueRefused},
			{"a link to another user's source", link, []any{seed.UserID, 1, 3}, keyRefused},
			{"a link of another user's topic", link, []any{seed.UserID, 4, 1}, keyRefused},
			{"a link between two users, in the name of the other", link, []any{seed.OtherUserID, 1, 3}, keyRefused},
			{"a link of the source to a second topic", link, []any{seed.UserID, 2, 1}, ""},
			{"a source still link-only or not at will", `UPDATE feed_entries SET summary = NULL`, nil, ""},
			{"a source tied becoming link-only", `UPDATE feeds SET link_only = 1 WHERE id = 1`, nil, ""},
			{"a name of topic too long on an event", `UPDATE edition_stories SET topic_name = ? WHERE id = 2`, []any{strings.Repeat("é", 41)}, checkRefused},
			{"a name of topic on an event", `UPDATE edition_stories SET topic_name = ? WHERE id = 2`, []any{strings.Repeat("é", 40)}, ""},
			{"a topic forgotten", `DELETE FROM topics WHERE id = 1`, nil, ""},
		} {
			_, err := db.ExecContext(t.Context(), c.statement, c.args...)
			wantRefusal(t, c.what, err, c.refusal)
		}
		if links := tableRows(t, db, "feed_topics"); len(links) != 1 || !strings.Contains(links[0], "topic_id=2") {
			t.Errorf("links %v, want the one of the topic kept", links)
		}
	})

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, newsChoicesVersion)
		applied, err := store.MigrateFirstForTest(t, path, newsChoicesVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}

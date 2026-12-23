package store_test

import (
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// editionTextVersion is the number of *_edition_text.sql: the one place of this file to change when
// the migration is renumbered (with latestVersion, for the whole package).
const editionTextVersion = 20

// beforeEditionText is the version-16 seed migrated to the version just before the texts of the
// editions, with an edition of each user: one event of two articles, then one of a single article,
// for the first user; one event of one article for the other.
func beforeEditionText(t *testing.T) (store.Version6ForTest, string) {
	t.Helper()
	seed, path := version16(t)
	storetest.CreateAtVersion(t, path, editionTextVersion-1)
	db := rawDB(t, path)
	for _, row := range []struct {
		statement string
		args      []any
	}{
		{`INSERT INTO editions (id, user_id, date, made_at, unread) VALUES (1, ?, '2026-12-16', '2026-12-16T04:00:00.000Z', 0)`, []any{seed.UserID}},
		{`INSERT INTO editions (id, user_id, date, made_at, unread) VALUES (2, ?, '2026-12-16', '2026-12-16T04:00:00.000Z', 0)`, []any{seed.OtherUserID}},
		{`INSERT INTO edition_stories (id, user_id, edition_id, section, position) VALUES (1, ?1, 1, 'general', 1), (2, ?1, 1, 'tech', 1)`, []any{seed.UserID}},
		{`INSERT INTO edition_stories (id, user_id, edition_id, section, position) VALUES (3, ?, 2, 'tech', 1)`, []any{seed.OtherUserID}},
		{editionArticleRow, []any{seed.UserID, 1, 1}},
		{editionArticleRow, []any{seed.UserID, 1, 2}},
		{editionArticleRow, []any{seed.UserID, 2, 1}},
		{editionArticleRow, []any{seed.OtherUserID, 3, 1}},
	} {
		if _, err := db.ExecContext(t.Context(), row.statement, row.args...); err != nil {
			t.Fatalf("seed an edition: %v", err)
		}
	}
	return seed, path
}

// editionArticleRow inserts an article of a user, a story and a position.
const editionArticleRow = `INSERT INTO edition_articles (user_id, story_id, position, source, media, title, url, normalized_url, published_at)
	VALUES (?, ?, ?, 'Source fictive', 'Source fictive', 'Un titre', 'https://example.com/a', 'https://example.com/a', '2026-12-16T03:00:00.000Z')`

// TestMigrationEditionText checks the migration of the texts of the editions (news-writing design
// D11).
func TestMigrationEditionText(t *testing.T) {
	t.Parallel()
	const uniqueRefused, checkRefused, keyRefused = "UNIQUE constraint failed", "CHECK constraint failed", "FOREIGN KEY constraint failed"

	t.Run("gives the stories three empty columns, creates two empty tables and changes no other row", func(t *testing.T) {
		_, path := beforeEditionText(t)
		db := rawDB(t, path)
		// others are the rows of every table but edition_stories, which gains columns.
		others := func() (lines []string) {
			for _, name := range tableNames(t, db) {
				if name != "edition_stories" {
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
		const stories = `SELECT group_concat(id || user_id || edition_id || section || position, '|') FROM (SELECT * FROM edition_stories ORDER BY id)`
		before, kept, sequence := others(), read(stories), sequenceOf(t, db)

		storetest.CreateAtVersion(t, path, editionTextVersion)

		db = rawDB(t, path)
		if after := others(); !slices.Equal(before, after) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", before, after)
		}
		if after := read(stories); after != kept || !strings.Contains(after, "tech") {
			t.Errorf("stories %q, want %q", after, kept)
		}
		if n := read(`SELECT count(*) FROM edition_stories WHERE title IS NULL AND importance IS NULL AND topic IS NULL`); n != "3" {
			t.Errorf("%s stories without any text, want 3", n)
		}
		for _, table := range []string{"edition_sentences", "edition_sentence_sources"} {
			if !slices.Contains(tableNames(t, db), table) || len(tableRows(t, db, table)) != 0 {
				t.Errorf("want the empty table %s", table)
			}
		}
		if got := sequenceOf(t, db); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged", got, sequence)
		}
		if got := storetest.MigrationVersion(t, path); got != editionTextVersion {
			t.Errorf("version = %d, want %d", got, editionTextVersion)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("refuses a source of another event, what belongs to another user and a text out of its bounds", func(t *testing.T) {
		seed, path := beforeEditionText(t)
		db := store.MigrateOnlyForTest(t, path)
		const (
			title      = `UPDATE edition_stories SET title = ? WHERE id = 1`
			importance = `UPDATE edition_stories SET importance = ? WHERE id = 1`
			topic      = `UPDATE edition_stories SET topic = ? WHERE id = 2`
			sentence   = `INSERT INTO edition_sentences (user_id, story_id, position, text) VALUES (?, ?, ?, ?)`
			source     = `INSERT INTO edition_sentence_sources (user_id, story_id, sentence, article) VALUES (?, ?, ?, ?)`
		)
		for _, c := range []struct {
			what, statement string
			args            []any
			refusal         string // "" when accepted
		}{
			{"a title of 120 characters", title, []any{strings.Repeat("é", 120)}, ""},
			{"a title too long", title, []any{strings.Repeat("é", 121)}, checkRefused},
			{"an empty title", title, []any{""}, checkRefused},
			{"an importance", importance, []any{"major"}, ""},
			{"an unknown importance", importance, []any{"urgent"}, checkRefused},
			{"a topic", topic, []any{"java"}, ""},
			{"an empty topic", topic, []any{""}, checkRefused},
			{"a sentence of 300 characters", sentence, []any{seed.UserID, 1, 1, strings.Repeat("é", 300)}, ""},
			{"a second sentence at the same position", sentence, []any{seed.UserID, 1, 1, "Une phrase."}, uniqueRefused},
			{"a sentence at position 0", sentence, []any{seed.UserID, 1, 0, "Une phrase."}, checkRefused},
			{"a sentence too long", sentence, []any{seed.UserID, 1, 2, strings.Repeat("é", 301)}, checkRefused},
			{"an empty sentence", sentence, []any{seed.UserID, 1, 2, ""}, checkRefused},
			{"a sentence in another user's event", sentence, []any{seed.UserID, 3, 1, "Une phrase."}, keyRefused},
			{"a source", source, []any{seed.UserID, 1, 1, 2}, ""},
			{"the same source again", source, []any{seed.UserID, 1, 1, 2}, uniqueRefused},
			{"a source that the event does not hold", source, []any{seed.UserID, 1, 1, 3}, keyRefused},
			{"a source of a sentence that does not exist", source, []any{seed.UserID, 2, 1, 1}, keyRefused},
			{"a source of another user", source, []any{seed.OtherUserID, 1, 1, 1}, keyRefused},
		} {
			_, err := db.ExecContext(t.Context(), c.statement, c.args...)
			wantRefusal(t, c.what, err, c.refusal)
		}
	})

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, editionTextVersion)
		applied, err := store.MigrateFirstForTest(t, path, editionTextVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}

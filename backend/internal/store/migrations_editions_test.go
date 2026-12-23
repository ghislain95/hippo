package store_test

import (
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// version16 is the version-14 seed migrated to 00016, with the sources of newsRows and one
// article of the source 1.
func version16(t *testing.T) (store.Version6ForTest, string) {
	t.Helper()
	seed, path := version14(t)
	storetest.CreateAtVersion(t, path, 16)
	db := rawDB(t, path)
	newsRows(t, db, seed)
	if err := insertArticle(t, db, seed.UserID, 1, 0, "https://example.com/a", "Un titre", "Un résumé."); err != nil {
		t.Fatal(err)
	}
	return seed, path
}

// TestMigrationEditions checks 00017_editions.sql (news-edition design D6).
func TestMigrationEditions(t *testing.T) {
	t.Parallel()
	const uniqueRefused, checkRefused, keyRefused = "UNIQUE constraint failed", "CHECK constraint failed", "FOREIGN KEY constraint failed"

	t.Run("gives each source its name as media, creates three empty tables and changes no other row", func(t *testing.T) {
		_, path := version16(t)
		db := rawDB(t, path)
		if _, err := db.ExecContext(t.Context(), `UPDATE feeds SET name = 'Autre source' WHERE id = 2`); err != nil {
			t.Fatal(err)
		}
		// others are the rows of every table but feeds, which gains a column.
		others := func() (lines []string) {
			for _, name := range tableNames(t, db) {
				if name != "feeds" {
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
		const facts = `SELECT group_concat(id || user_id || key || name || section || url || link_only || active, '|') FROM (SELECT * FROM feeds ORDER BY id)`
		before, sources, sequence := others(), read(facts), sequenceOf(t, db)

		storetest.CreateAtVersion(t, path, 17)

		db = rawDB(t, path)
		if after := others(); !slices.Equal(before, after) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", before, after)
		}
		if !slices.ContainsFunc(before, func(line string) bool { return strings.Contains(line, "Un résumé.") }) {
			t.Errorf("the dump holds no article: %v", before)
		}
		if after := read(facts); after != sources {
			t.Errorf("sources %q, want %q", after, sources)
		}
		if media := read(`SELECT group_concat(media, '|') FROM (SELECT media FROM feeds ORDER BY id)`); media != "Source fictive|Autre source|Source fictive" {
			t.Errorf("media %q, want the names of the sources", media)
		}
		for _, table := range []string{"editions", "edition_stories", "edition_articles"} {
			if !slices.Contains(tableNames(t, db), table) || len(tableRows(t, db, table)) != 0 {
				t.Errorf("want the empty table %s", table)
			}
		}
		if got := sequenceOf(t, db); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged", got, sequence)
		}
		if got := storetest.MigrationVersion(t, path); got != 17 {
			t.Errorf("version = %d, want 17", got)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("refuses a second edition of a day and what belongs to another user's edition", func(t *testing.T) {
		seed, path := version16(t)
		db := store.MigrateOnlyForTest(t, path)
		const (
			edition = `INSERT INTO editions (id, user_id, date, made_at, unread) VALUES (?, ?, ?, '2026-12-16T04:00:00.000Z', ?)`
			story   = `INSERT INTO edition_stories (id, user_id, edition_id, section, position) VALUES (?, ?, ?, ?, ?)`
			article = `INSERT INTO edition_articles (user_id, story_id, position, source, media, title, url, normalized_url, published_at)
				VALUES (?, ?, ?, 'Source fictive', 'Source fictive', 'Un titre', 'https://example.com/a', 'https://example.com/a', '2026-12-16T03:00:00.000Z')`
		)
		for _, c := range []struct {
			what, statement string
			args            []any
			refusal         string // "" when accepted
		}{
			{"an edition", edition, []any{1, seed.UserID, "2026-12-16", 0}, ""},
			{"a second edition of the day", edition, []any{2, seed.UserID, "2026-12-16", 0}, uniqueRefused},
			{"the edition of the other user", edition, []any{2, seed.OtherUserID, "2026-12-16", 1}, ""},
			{"an edition of nobody", edition, []any{3, "nobody", "2026-12-16", 0}, keyRefused},
			{"an unread that is not a boolean", edition, []any{3, seed.UserID, "2026-12-17", 2}, checkRefused},
			{"a group", story, []any{1, seed.UserID, 1, "general", 1}, ""},
			{"a group of tech at the same position", story, []any{2, seed.UserID, 1, "tech", 1}, ""},
			{"a second group at the same position", story, []any{3, seed.UserID, 1, "general", 1}, uniqueRefused},
			{"a group of an unknown section", story, []any{3, seed.UserID, 1, "sport", 2}, checkRefused},
			{"a group at position 0", story, []any{3, seed.UserID, 1, "general", 0}, checkRefused},
			{"a group in another user's edition", story, []any{3, seed.UserID, 2, "general", 2}, keyRefused},
			{"an article", article, []any{seed.UserID, 1, 1}, ""},
			{"a second article at the same position", article, []any{seed.UserID, 1, 1}, uniqueRefused},
			{"an article at position 0", article, []any{seed.UserID, 1, 0}, checkRefused},
			{"an article in another user's group", article, []any{seed.OtherUserID, 1, 2}, keyRefused},
		} {
			_, err := db.ExecContext(t.Context(), c.statement, c.args...)
			wantRefusal(t, c.what, err, c.refusal)
		}
	})

	t.Run("an older binary opens a version 17 base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, 17)
		applied, err := store.MigrateFirstForTest(t, path, 16)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up with the first 16 migrations on a version-17 base = %v, %v; want nothing applied", applied, err)
		}
	})
}

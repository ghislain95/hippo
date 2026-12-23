package store_test

import (
	"database/sql"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// version14 is the version-13 seed (items, tags and categories of two users) migrated to 00014.
func version14(t *testing.T) (store.Version6ForTest, string) {
	t.Helper()
	seed, path := version13(t)
	storetest.CreateAtVersion(t, path, 14)
	return seed, path
}

// newsRows inserts, by SQL, two sources of the user of seed, 1 read in full and 2 link-only, and
// the source 3 of the other user, read in full.
func newsRows(t *testing.T, db *sql.DB, seed store.Version6ForTest) {
	t.Helper()
	for _, f := range []struct {
		id       int
		userID   string
		key      string
		linkOnly int
	}{{1, seed.UserID, "full", 0}, {2, seed.UserID, "links", 1}, {3, seed.OtherUserID, "full", 0}} {
		if _, err := db.ExecContext(t.Context(),
			`INSERT INTO feeds (id, user_id, key, name, section, url, link_only) VALUES (?, ?, ?, 'Source fictive', 'tech', 'https://example.com/feed', ?)`,
			f.id, f.userID, f.key, f.linkOnly); err != nil {
			t.Fatalf("insert source %d: %v", f.id, err)
		}
	}
}

// insertArticle inserts an article by SQL.
func insertArticle(t *testing.T, db *sql.DB, userID string, feedID, linkOnly int, url, title string, summary any) error {
	t.Helper()
	_, err := db.ExecContext(t.Context(),
		`INSERT INTO feed_entries (user_id, feed_id, link_only, url, normalized_url, title, summary, published_at, collected_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, '2026-12-15T04:00:00.000Z', '2026-12-15T04:00:00.000Z')`,
		userID, feedID, linkOnly, url, url, title, summary)
	return err
}

// wantRefusal checks that err is a refusal of the database that holds refusal, nil when empty.
func wantRefusal(t *testing.T, what string, err error, refusal string) {
	t.Helper()
	switch {
	case refusal == "" && err != nil:
		t.Errorf("%s: %v, want accepted", what, err)
	case refusal != "" && (err == nil || !strings.Contains(err.Error(), refusal)):
		t.Errorf("%s: err = %v, want %q", what, err, refusal)
	}
}

// TestMigrationNews checks 00015_news.sql (news-collect design D2).
func TestMigrationNews(t *testing.T) {
	t.Parallel()
	const checkRefused, keyRefused = "CHECK constraint failed", "FOREIGN KEY constraint failed"

	t.Run("creates two empty tables and changes no existing row", func(t *testing.T) {
		seed, path := version14(t)
		db := rawDB(t, path)
		before, sequence := dumpRows(t, db), sequenceOf(t, db)

		storetest.CreateAtVersion(t, path, 15)

		db = rawDB(t, path)
		if after := dumpRows(t, db); !slices.Equal(before, after) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", before, after)
		}
		if !slices.ContainsFunc(before, func(line string) bool { return strings.Contains(line, seed.ItemIDs[0]) }) {
			t.Errorf("the dump holds no item: %v", before)
		}
		if tables := tableNames(t, db); !slices.Contains(tables, "feeds") || !slices.Contains(tables, "feed_entries") {
			t.Errorf("tables %v, want feeds and feed_entries", tables)
		}
		if got := sequenceOf(t, db); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged", got, sequence)
		}
		if got := storetest.MigrationVersion(t, path); got != 15 {
			t.Errorf("version = %d, want 15", got)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("refuses an article that does not match its source, and a summary of a link-only one", func(t *testing.T) {
		seed, path := version14(t)
		db := store.MigrateOnlyForTest(t, path)
		newsRows(t, db, seed)
		for _, c := range []struct {
			what             string
			userID           string
			feedID, linkOnly int
			url, title       string
			summary          any
			refusal          string // "" when accepted
		}{
			{"an article with a summary", seed.UserID, 1, 0, "https://example.com/a", "Un titre", "Un résumé.", ""},
			{"an article without summary", seed.UserID, 1, 0, "https://example.com/b", "Un titre", nil, ""},
			{"the same link again", seed.UserID, 1, 0, "https://example.com/a", "Un titre", nil, "UNIQUE constraint failed"},
			{"the link of a link-only source", seed.UserID, 2, 1, "https://example.com/a", "Un titre", nil, ""},
			{"a summary of a link-only source", seed.UserID, 2, 1, "https://example.com/c", "Un titre", "Un résumé.", checkRefused},
			{"a summary hidden by a wrong copy of link_only", seed.UserID, 2, 0, "https://example.com/c", "Un titre", "Un résumé.", keyRefused},
			{"a link-only copy of a source read in full", seed.UserID, 1, 1, "https://example.com/c", "Un titre", nil, keyRefused},
			{"the source of another user", seed.UserID, 3, 0, "https://example.com/c", "Un titre", nil, keyRefused},
			{"an unknown source", seed.UserID, 99, 0, "https://example.com/c", "Un titre", nil, keyRefused},
			{"an empty title", seed.UserID, 1, 0, "https://example.com/c", "", nil, checkRefused},
			{"a title of 301 characters", seed.UserID, 1, 0, "https://example.com/c", strings.Repeat("é", 301), nil, checkRefused},
			{"an empty summary", seed.UserID, 1, 0, "https://example.com/c", "Un titre", "", checkRefused},
			{"a summary of 1,001 characters", seed.UserID, 1, 0, "https://example.com/c", "Un titre", strings.Repeat("é", 1001), checkRefused},
			{"a title and a summary at their limits", seed.UserID, 1, 0, "https://example.com/c", strings.Repeat("é", 300), strings.Repeat("é", 1000), ""},
		} {
			wantRefusal(t, c.what, insertArticle(t, db, c.userID, c.feedID, c.linkOnly, c.url, c.title, c.summary), c.refusal)
		}
	})

	t.Run("a source becomes link-only once its summaries are gone", func(t *testing.T) {
		seed, path := version14(t)
		db := store.MigrateOnlyForTest(t, path)
		newsRows(t, db, seed)
		if err := insertArticle(t, db, seed.UserID, 1, 0, "https://example.com/a", "Un titre", "Un résumé."); err != nil {
			t.Fatal(err)
		}
		_, err := db.ExecContext(t.Context(), `UPDATE feeds SET link_only = 1 WHERE id = 1`)
		wantRefusal(t, "link-only with a summary left", err, checkRefused)
		if _, err := db.ExecContext(t.Context(), `UPDATE feed_entries SET summary = NULL WHERE feed_id = 1`); err != nil {
			t.Fatal(err)
		}
		_, err = db.ExecContext(t.Context(), `UPDATE feeds SET link_only = 1 WHERE id = 1`)
		wantRefusal(t, "link-only without summary", err, "")
		var copied int
		if err := db.QueryRowContext(t.Context(), `SELECT link_only FROM feed_entries WHERE feed_id = 1`).Scan(&copied); err != nil || copied != 1 {
			t.Errorf("link_only of the article = %d (%v), want 1 from its source", copied, err)
		}
	})

	t.Run("refuses an unknown section, a second source of the same key and half a failure", func(t *testing.T) {
		seed, path := version14(t)
		db := store.MigrateOnlyForTest(t, path)
		newsRows(t, db, seed)
		for _, c := range []struct{ what, statement, refusal string }{
			{"an unknown section", `UPDATE feeds SET section = 'sport' WHERE id = 1`, checkRefused},
			{"the key of another source of the user", `UPDATE feeds SET key = 'links' WHERE id = 1`, "UNIQUE constraint failed"},
			{"a failure without its class", `UPDATE feeds SET failing_since = '2026-12-15T04:00:00.000Z' WHERE id = 1`, checkRefused},
			{"a class without its failure", `UPDATE feeds SET failure_reason = 'status' WHERE id = 1`, checkRefused},
			{"a whole failure", `UPDATE feeds SET failing_since = '2026-12-15T04:00:00.000Z', failure_reason = 'status' WHERE id = 1`, ""},
		} {
			_, err := db.ExecContext(t.Context(), c.statement)
			wantRefusal(t, c.what, err, c.refusal)
		}
	})

	t.Run("an older binary opens a version 15 base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, 15)
		applied, err := store.MigrateFirstForTest(t, path, 14)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up with the first 14 migrations on a version-15 base = %v, %v; want nothing applied", applied, err)
		}
	})
}

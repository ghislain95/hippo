package store_test

import (
	"database/sql"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// dismissLearnsVersion is the number of *_dismiss_learns.sql: the one place of this file to change
// when the migration is renumbered (with latestVersion, for the whole package).
const dismissLearnsVersion = 30

// closeStoryRow inserts a close event (D4) of a user, an edition, a section and a position, which
// resembles a dismissed event (an edition_stories.id, or nil); closeArticleRow an article of a user,
// a close event and a position, link-only or not.
const (
	closeStoryRow = `INSERT INTO edition_close_stories (id, user_id, edition_id, section, position, dismissed_story_id)
	VALUES (?, ?, ?, ?, ?, ?)`
	closeArticleRow = `INSERT INTO edition_close_articles (user_id, close_story_id, position, source, media, title, url, normalized_url, published_at, link_only)
	VALUES (?, ?, ?, 'Source fictive', 'Source fictive', 'Un titre proche', 'https://example.com/b', 'https://example.com/b', '2026-12-16T03:00:00.000Z', ?)`
)

// TestMigrationDismissLearns checks the migration of the dismissals that weigh and of the weight
// of a topic (dismiss-learns design D4, D5, D6), on the pinned driver.
func TestMigrationDismissLearns(t *testing.T) {
	t.Parallel()
	const checkRefused, keyRefused = "CHECK constraint failed", "FOREIGN KEY constraint failed"

	// before is a database just before the migration: the editions of beforeEditionText, where the
	// tech event of the user (2) is of the topic « java » of the catalogue and the tech event of the
	// other user (3) of « java » too; one more tech event of the user (4) is of a topic it created,
	// « theme-1 ». Each user follows « java » under another id, and the user a created topic.
	before := func(t *testing.T) (seed store.Version6ForTest, path string) {
		t.Helper()
		seed, path = beforeEditionText(t)
		storetest.CreateAtVersion(t, path, dismissLearnsVersion-1)
		db := rawDB(t, path)
		for _, row := range []struct {
			statement string
			args      []any
		}{
			{
				`INSERT INTO topics (id, user_id, key, name, name_key, text, created_at) VALUES
				(5, ?1, 'java', 'Java et JVM', 'java et jvm', 'Un texte fictif.', '2026-12-10T08:00:00.000Z'),
				(6, ?2, 'java', 'Java et JVM', 'java et jvm', 'Un texte fictif.', '2026-12-10T08:00:00.000Z'),
				(7, ?1, NULL, 'Vélo à Lille', 'velo a lille', 'Un texte fictif.', '2026-12-11T08:00:00.000Z')`,
				[]any{seed.UserID, seed.OtherUserID},
			},
			{`UPDATE edition_stories SET topic = 'java', topic_name = 'Java et JVM' WHERE id IN (2, 3)`, nil},
			{`INSERT INTO edition_stories (id, user_id, edition_id, section, position, topic, topic_name) VALUES (4, ?, 1, 'tech', 2, 'theme-1', 'Vélo à Lille')`, []any{seed.UserID}},
			{editionArticleRow, []any{seed.UserID, 4, 1}},
		} {
			if _, err := db.ExecContext(t.Context(), row.statement, row.args...); err != nil {
				t.Fatalf("seed the topics: %v", err)
			}
		}
		return seed, path
	}

	t.Run("a topic of the catalogue gets its id on the events of an edition kept, a created topic none", func(t *testing.T) {
		_, path := before(t)
		storetest.CreateAtVersion(t, path, dismissLearnsVersion)
		got := map[int64]sql.NullInt64{}
		rows, err := rawDB(t, path).QueryContext(t.Context(), `SELECT id, topic_id FROM edition_stories ORDER BY id`)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = rows.Close() }() // read only
		for rows.Next() {
			var id int64
			var topic sql.NullInt64
			if err := rows.Scan(&id, &topic); err != nil {
				t.Fatal(err)
			}
			got[id] = topic
		}
		if err := rows.Err(); err != nil {
			t.Fatal(err)
		}
		want := map[int64]sql.NullInt64{
			1: {},                      // general: no topic
			2: {Int64: 5, Valid: true}, // « java » of the user
			3: {Int64: 6, Valid: true}, // « java » of the other user, never the first's
			4: {},                      // « theme-1 » cannot be resolved
		}
		for id, topic := range want {
			if got[id] != topic {
				t.Errorf("event %d has topic_id %+v, want %+v", id, got[id], topic)
			}
		}
	})

	t.Run("gives the topics their weight and changes nothing else, the sequence included", func(t *testing.T) {
		_, path := before(t)
		db := rawDB(t, path)
		want, sequence := dumpRows(t, db), sequenceOf(t, db)
		storetest.CreateAtVersion(t, path, dismissLearnsVersion)
		db = rawDB(t, path)
		topicID := regexp.MustCompile(`, topic_id=(<nil>|[0-9]+)$`)
		var got []string
		for _, line := range dumpRows(t, db) {
			switch {
			case strings.HasPrefix(line, "edition_stories: "):
				line = topicID.ReplaceAllString(line, "")
			case strings.HasPrefix(line, "topics: "):
				trimmed, ok := strings.CutSuffix(line, ", weight=normal, less_declined_at=<nil>")
				if !ok {
					t.Errorf("topic %q: want the weight normal and no refusal", line)
				}
				line = trimmed
			}
			got = append(got, line)
		}
		slices.Sort(got)
		if !slices.Equal(got, want) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", want, got)
		}
		if got := sequenceOf(t, db); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged: nothing is synced again", got, sequence)
		}
		if got := storetest.MigrationVersion(t, path); got != dismissLearnsVersion {
			t.Errorf("version = %d, want %d", got, dismissLearnsVersion)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("the CHECK refuses a weight double", func(t *testing.T) {
		_, path := before(t)
		storetest.CreateAtVersion(t, path, dismissLearnsVersion)
		db := rawDB(t, path)
		for _, weight := range []string{"double", "Normal", ""} {
			if _, err := db.ExecContext(t.Context(), `UPDATE topics SET weight = ? WHERE id = 5`, weight); err == nil || !strings.Contains(err.Error(), checkRefused) {
				t.Errorf("weight %q: %v, want it refused", weight, err)
			}
		}
		if _, err := db.ExecContext(t.Context(), `UPDATE topics SET weight = NULL WHERE id = 5`); err == nil {
			t.Error("weight NULL accepted, want it refused")
		}
		for _, weight := range []string{"more", "less", "normal"} {
			if _, err := db.ExecContext(t.Context(), `UPDATE topics SET weight = ? WHERE id = 5`, weight); err != nil {
				t.Errorf("weight %q: %v", weight, err)
			}
		}
	})

	t.Run("a close event is of one user, ten at most a section, and resembles an event that exists", func(t *testing.T) {
		seed, path := before(t)
		storetest.CreateAtVersion(t, path, dismissLearnsVersion)
		db := rawDB(t, path)
		if _, err := db.ExecContext(t.Context(), closeStoryRow, 1, seed.UserID, 1, "general", 10, 2); err != nil {
			t.Fatalf("a close event at the tenth place: %v", err)
		}
		if _, err := db.ExecContext(t.Context(), closeStoryRow, 2, seed.UserID, 1, "tech", 1, nil); err != nil {
			t.Fatalf("a close event whose dismissed event is deleted: %v", err)
		}
		for _, link := range []int{0, 1} {
			if _, err := db.ExecContext(t.Context(), closeArticleRow, seed.UserID, 1, link+1, link); err != nil {
				t.Errorf("an article link_only %d: %v", link, err)
			}
		}
		for _, refused := range []struct {
			what, statement, want string
			args                  []any
		}{
			{"an eleventh place", closeStoryRow, checkRefused, []any{3, seed.UserID, 1, "tech", 11, 2}},
			{"a place 0", closeStoryRow, checkRefused, []any{3, seed.UserID, 1, "tech", 0, 2}},
			{"another section", closeStoryRow, checkRefused, []any{3, seed.UserID, 1, "followed", 2, 2}},
			{"the edition of another user", closeStoryRow, keyRefused, []any{3, seed.UserID, 2, "tech", 2, 2}},
			{"a dismissed event that does not exist", closeStoryRow, keyRefused, []any{3, seed.UserID, 1, "tech", 2, 99}},
			{"an article of another user", closeArticleRow, keyRefused, []any{seed.OtherUserID, 1, 3, 0}},
			{"an article at the place 0", closeArticleRow, checkRefused, []any{seed.UserID, 1, 0, 0}},
			{"an article link_only 2", closeArticleRow, checkRefused, []any{seed.UserID, 1, 3, 2}},
			{"an event of the topic 0", `UPDATE edition_stories SET topic_id = 0 WHERE id = 2`, checkRefused, nil},
		} {
			if _, err := db.ExecContext(t.Context(), refused.statement, refused.args...); err == nil || !strings.Contains(err.Error(), refused.want) {
				t.Errorf("%s: %v, want %s", refused.what, err, refused.want)
			}
		}
	})

	t.Run("deleting an edition deletes its close events and their articles", func(t *testing.T) {
		seed, path := before(t)
		storetest.CreateAtVersion(t, path, dismissLearnsVersion)
		db := rawDB(t, path)
		for _, row := range []struct {
			statement string
			args      []any
		}{
			{closeStoryRow, []any{1, seed.UserID, 1, "general", 1, 2}},
			{closeStoryRow, []any{2, seed.UserID, 1, "tech", 1, nil}},
			{closeStoryRow, []any{3, seed.OtherUserID, 2, "tech", 1, 3}},
			{closeArticleRow, []any{seed.UserID, 1, 1, 0}},
			{closeArticleRow, []any{seed.UserID, 1, 2, 1}},
			{closeArticleRow, []any{seed.UserID, 2, 1, 0}},
			{closeArticleRow, []any{seed.OtherUserID, 3, 1, 0}},
		} {
			if _, err := db.ExecContext(t.Context(), row.statement, row.args...); err != nil {
				t.Fatalf("seed a close event: %v", err)
			}
		}
		if _, err := db.ExecContext(t.Context(), `DELETE FROM editions WHERE id = 1 AND user_id = ?`, seed.UserID); err != nil {
			t.Fatalf("delete the edition: %v", err)
		}
		count := func(query string) (n int) {
			t.Helper()
			if err := db.QueryRowContext(t.Context(), query).Scan(&n); err != nil {
				t.Fatal(err)
			}
			return n
		}
		if n := count(`SELECT count(*) FROM edition_close_stories WHERE edition_id = 1`); n != 0 {
			t.Errorf("%d close events left of the deleted edition, want 0", n)
		}
		if n := count(`SELECT count(*) FROM edition_close_articles WHERE close_story_id IN (1, 2)`); n != 0 {
			t.Errorf("%d close articles left of the deleted edition, want 0", n)
		}
		if n := count(`SELECT count(*) FROM edition_close_articles WHERE close_story_id = 3`); n != 1 {
			t.Errorf("%d close articles of the other user, want 1 kept", n)
		}
	})

	// « A close event whose dismissed event is deleted shows no resemblance » (news-edition), for the
	// database: nothing of the deleted event is left in the close event (RG-124).
	t.Run("deleting the edition of a dismissed event leaves its close events without it", func(t *testing.T) {
		seed, path := before(t)
		storetest.CreateAtVersion(t, path, dismissLearnsVersion)
		db := rawDB(t, path)
		for _, row := range []struct {
			statement string
			args      []any
		}{
			{`INSERT INTO editions (id, user_id, date, made_at, unread) VALUES (3, ?, '2026-12-17', '2026-12-17T04:00:00.000Z', 0)`, []any{seed.UserID}},
			{closeStoryRow, []any{1, seed.UserID, 3, "tech", 1, 2}},
			{closeArticleRow, []any{seed.UserID, 1, 1, 0}},
		} {
			if _, err := db.ExecContext(t.Context(), row.statement, row.args...); err != nil {
				t.Fatalf("seed a close event: %v", err)
			}
		}
		if _, err := db.ExecContext(t.Context(), `DELETE FROM editions WHERE id = 1 AND user_id = ?`, seed.UserID); err != nil {
			t.Fatalf("delete the edition of the dismissed event: %v", err)
		}
		var dismissed sql.NullInt64
		var articles int
		if err := db.QueryRowContext(t.Context(),
			`SELECT c.dismissed_story_id, (SELECT count(*) FROM edition_close_articles a WHERE a.close_story_id = c.id)
			   FROM edition_close_stories c WHERE c.id = 1`).Scan(&dismissed, &articles); err != nil {
			t.Fatalf("the close event of 17 December: %v", err)
		}
		if dismissed.Valid || articles != 1 {
			t.Errorf("close event: dismissed_story_id %+v, %d articles; want NULL and its article kept", dismissed, articles)
		}
	})

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, dismissLearnsVersion)
		applied, err := store.MigrateFirstForTest(t, path, dismissLearnsVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}

package store_test

import (
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// newsFollowVersion is the number of *_news_follow.sql: the one place of this file to change when
// the migration is renumbered (with latestVersion, for the whole package).
const newsFollowVersion = 27

// TestMigrationNewsFollow checks the migration of the followed events (news-follow design D2, D11),
// on the pinned driver.
func TestMigrationNewsFollow(t *testing.T) {
	t.Parallel()
	const checkRefused, keyRefused = "CHECK constraint failed", "FOREIGN KEY constraint failed"

	// before is a database just before the migration: the editions of beforeEditionText, and a
	// sentence of the user's first event.
	before := func(t *testing.T) (seed store.Version6ForTest, path string) {
		t.Helper()
		seed, path = beforeEditionText(t)
		storetest.CreateAtVersion(t, path, newsFollowVersion-1)
		if _, err := rawDB(t, path).ExecContext(t.Context(),
			`INSERT INTO edition_sentences (user_id, story_id, position, text) VALUES (?, 1, 1, 'Une phrase fictive.')`, seed.UserID); err != nil {
			t.Fatalf("seed a sentence: %v", err)
		}
		return seed, path
	}

	// « An edition without follows has no next step » of edition-reading, for the database.
	t.Run("the editions kept answer no quiet follow and their sentences are facts", func(t *testing.T) {
		seed, path := before(t)
		st := storetest.OpenAt(t, path, time.Now)
		got, err := st.KeptEdition(t.Context(), seed.UserID, "2026-12-16")
		if err != nil {
			t.Fatal(err)
		}
		if len(got.Stories) != 2 || len(got.Stories[0].Sentences) != 1 || got.Stories[0].Sentences[0].Kind != store.SentenceFact {
			t.Errorf("edition %+v, want its sentence a fact", got)
		}
		var quiet []int
		rows, err := rawDB(t, path).QueryContext(t.Context(), `SELECT followed_quiet FROM editions ORDER BY id`)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = rows.Close() }() // read only
		for rows.Next() {
			var n int
			if err := rows.Scan(&n); err != nil {
				t.Fatal(err)
			}
			quiet = append(quiet, n)
		}
		if err := rows.Err(); err != nil {
			t.Fatal(err)
		}
		if !slices.Equal(quiet, []int{0, 0}) {
			t.Errorf("followed_quiet %v, want 0 for both editions", quiet)
		}
	})

	t.Run("gives each edition and sentence its column and changes nothing else, the sequence included", func(t *testing.T) {
		_, path := before(t)
		db := rawDB(t, path)
		rows := func() []string {
			lines := dumpRows(t, db)
			for i, line := range lines {
				lines[i] = strings.TrimSuffix(strings.TrimSuffix(line, ", kind=fact"), ", followed_quiet=0")
			}
			return lines
		}
		want, sequence := rows(), sequenceOf(t, db)
		storetest.CreateAtVersion(t, path, newsFollowVersion)
		db = rawDB(t, path)
		if got := rows(); !slices.Equal(got, want) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", want, got)
		}
		if got := sequenceOf(t, db); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged: nothing is synced again", got, sequence)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	// followed gives a database at the latest version with an edition of each user, the user's event
	// followed, and the id of the event of each.
	followed := func(t *testing.T) (st *store.Store, path, userID, otherID string, seq, story, theirStory int64) {
		t.Helper()
		st, path, userID, otherID = readingStore(t)
		storetest.AddEdition(t, st, userID, writtenOf("2026-12-16", editionTime))
		storetest.AddEdition(t, st, otherID, writtenOf("2026-12-16", editionTime))
		follow(t, st, userID, followID, store.FollowOrigin{Date: "2026-12-16", MadeAt: editionTime, Section: store.SectionGeneral, Position: 1})
		db := rawDB(t, path)
		for _, q := range []struct {
			query string
			args  []any
			dest  *int64
		}{
			{`SELECT seq FROM follows WHERE user_id = ?`, []any{userID}, &seq},
			{`SELECT id FROM edition_stories WHERE user_id = ? AND section = 'tech' AND position = 1`, []any{userID}, &story},
			{`SELECT id FROM edition_stories WHERE user_id = ? AND section = 'tech' AND position = 1`, []any{otherID}, &theirStory},
		} {
			if err := db.QueryRowContext(t.Context(), q.query, q.args...).Scan(q.dest); err != nil {
				t.Fatal(err)
			}
		}
		return st, path, userID, otherID, seq, story, theirStory
	}

	t.Run("a step that is not JSON is refused", func(t *testing.T) {
		_, path, userID, _, seq, _, _ := followed(t)
		db := rawDB(t, path)
		const step = `INSERT INTO follow_steps (user_id, follow_seq, date, body) VALUES (?, ?, ?, ?)`
		for _, body := range []string{"pas du JSON", `{"title": `, ""} {
			if _, err := db.ExecContext(t.Context(), step, userID, seq, "2026-12-17", body); err == nil || !strings.Contains(err.Error(), checkRefused) {
				t.Errorf("body %q: %v, want it refused", body, err)
			}
		}
		if _, err := db.ExecContext(t.Context(), step, userID, seq, "2026-12-17", `{"title": ""}`); err != nil {
			t.Errorf("a JSON body: %v", err)
		}
	})

	t.Run("a step and a link of another user are refused", func(t *testing.T) {
		_, path, userID, otherID, seq, story, theirStory := followed(t)
		db := rawDB(t, path)
		for what, row := range map[string]struct {
			query string
			args  []any
		}{
			"a step of the user's follow for the other user": {
				`INSERT INTO follow_steps (user_id, follow_seq, date, body) VALUES (?, ?, '2026-12-17', '{}')`, []any{otherID, seq},
			},
			"a link of the user's follow for the other user's event": {
				`INSERT INTO edition_story_follows (story_id, user_id, follow_seq) VALUES (?, ?, ?)`, []any{theirStory, otherID, seq},
			},
			"a link of the user's follow for the other user's event, as the user": {
				`INSERT INTO edition_story_follows (story_id, user_id, follow_seq) VALUES (?, ?, ?)`, []any{theirStory, userID, seq},
			},
		} {
			if _, err := db.ExecContext(t.Context(), row.query, row.args...); err == nil || !strings.Contains(err.Error(), keyRefused) {
				t.Errorf("%s: %v, want it refused", what, err)
			}
		}
		if _, err := db.ExecContext(t.Context(), `INSERT INTO edition_story_follows (story_id, user_id, follow_seq) VALUES (?, ?, ?)`,
			story, userID, seq); err != nil {
			t.Errorf("a link of the user's own: %v", err)
		}
	})

	t.Run("a follow that an edition links cannot be deleted", func(t *testing.T) {
		_, path, userID, _, seq, story, _ := followed(t)
		db := rawDB(t, path)
		if _, err := db.ExecContext(t.Context(), `INSERT INTO edition_story_follows (story_id, user_id, follow_seq) VALUES (?, ?, ?)`,
			story, userID, seq); err != nil {
			t.Fatal(err)
		}
		if _, err := db.ExecContext(t.Context(), `DELETE FROM follows WHERE seq = ?`, seq); err == nil || !strings.Contains(err.Error(), keyRefused) {
			t.Errorf("deleting a linked follow: %v, want it refused", err)
		}
		// Its edition gone, the link goes with its event, and the follow can go.
		if _, err := db.ExecContext(t.Context(), `DELETE FROM editions WHERE user_id = ?`, userID); err != nil {
			t.Fatal(err)
		}
		if _, err := db.ExecContext(t.Context(), `DELETE FROM follows WHERE seq = ?`, seq); err != nil {
			t.Errorf("deleting the follow once its edition is gone: %v", err)
		}
		var steps int
		if err := db.QueryRowContext(t.Context(), `SELECT count(*) FROM follow_steps`).Scan(&steps); err != nil || steps != 0 {
			t.Errorf("%d steps left (%v), want the thread gone with its follow", steps, err)
		}
	})
}

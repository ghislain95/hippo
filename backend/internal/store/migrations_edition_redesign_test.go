package store_test

import (
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// editionRedesignVersion is the number of *_edition_redesign.sql: the one place of this file to
// change when the migration is renumbered (with latestVersion, for the whole package).
const editionRedesignVersion = 28

// TestMigrationEditionRedesign checks the migration of the state of the events and of the swipe
// setting (edition-redesign design D2), on the pinned driver.
func TestMigrationEditionRedesign(t *testing.T) {
	t.Parallel()
	const checkRefused = "CHECK constraint failed"

	// before is a database just before the migration: the editions of beforeEditionText (16
	// December, not read), and two more of the user, of 17 December read at 07:12 in Paris and of
	// 18 December not read, of two events each.
	before := func(t *testing.T) (seed store.Version6ForTest, path string) {
		t.Helper()
		seed, path = beforeEditionText(t)
		storetest.CreateAtVersion(t, path, editionRedesignVersion-1)
		db := rawDB(t, path)
		for _, row := range []struct {
			statement string
			args      []any
		}{
			{`INSERT INTO editions (id, user_id, date, made_at, unread, read_at) VALUES (3, ?, '2026-12-17', '2026-12-17T04:00:00.000Z', 0, '2026-12-17T06:12:00.000Z')`, []any{seed.UserID}},
			{`INSERT INTO editions (id, user_id, date, made_at, unread) VALUES (4, ?, '2026-12-18', '2026-12-18T04:00:00.000Z', 0)`, []any{seed.UserID}},
			{`INSERT INTO edition_stories (id, user_id, edition_id, section, position) VALUES (4, ?1, 3, 'general', 1), (5, ?1, 3, 'tech', 1), (6, ?1, 4, 'general', 1), (7, ?1, 4, 'tech', 1)`, []any{seed.UserID}},
			{editionArticleRow, []any{seed.UserID, 4, 1}},
			{editionArticleRow, []any{seed.UserID, 5, 1}},
			{editionArticleRow, []any{seed.UserID, 6, 1}},
			{editionArticleRow, []any{seed.UserID, 7, 1}},
		} {
			if _, err := db.ExecContext(t.Context(), row.statement, row.args...); err != nil {
				t.Fatalf("seed an edition: %v", err)
			}
		}
		return seed, path
	}

	t.Run("The update reads the events of a finished edition", func(t *testing.T) {
		seed, path := before(t)
		storetest.CreateAtVersion(t, path, editionRedesignVersion)
		st := storetest.OpenAt(t, path, time.Now)
		heads, err := st.EditionHeads(t.Context(), seed.UserID, "2026-12-17", "2026-12-18")
		if err != nil || len(heads) != 2 {
			t.Fatalf("EditionHeads = %+v, %v; want the editions of 17 and 18 December", heads, err)
		}
		for _, head := range heads {
			read := head.Date == "2026-12-17"
			if len(head.States) != 2 {
				t.Errorf("the edition of %s has the states %+v, want 2", head.Date, head.States)
			}
			for _, s := range head.States {
				if s.Read != read || s.Dismissed {
					t.Errorf("an event of %s is %+v, want read %v and not dismissed", head.Date, s, read)
				}
			}
		}
		if readAt := heads[1].ReadAt; heads[1].Date != "2026-12-17" || readAt == nil || !readAt.Equal(time.Date(2026, 12, 17, 6, 12, 0, 0, time.UTC)) {
			t.Errorf("the edition of 17 December is %+v, want it read at 07:12 in Paris still", heads[1])
		}
	})

	t.Run("gives each event its state and changes nothing else, the sequence included", func(t *testing.T) {
		_, path := before(t)
		db := rawDB(t, path)
		want, sequence := dumpRows(t, db), sequenceOf(t, db)
		storetest.CreateAtVersion(t, path, editionRedesignVersion)
		db = rawDB(t, path)
		var got []string
		for _, line := range dumpRows(t, db) {
			for _, suffix := range []string{", read=0, dismissed=0", ", read=1, dismissed=0"} {
				line = strings.TrimSuffix(line, suffix)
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
		if got := storetest.MigrationVersion(t, path); got != editionRedesignVersion {
			t.Errorf("version = %d, want %d", got, editionRedesignVersion)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("a state that is not 0 or 1 and an unknown action are refused", func(t *testing.T) {
		seed, path := before(t)
		storetest.CreateAtVersion(t, path, editionRedesignVersion)
		db := rawDB(t, path)
		for _, statement := range []string{
			`UPDATE edition_stories SET read = 2 WHERE id = 1`,
			`UPDATE edition_stories SET dismissed = 2 WHERE id = 1`,
			`UPDATE edition_stories SET read = -1 WHERE id = 1`,
		} {
			if _, err := db.ExecContext(t.Context(), statement); err == nil || !strings.Contains(err.Error(), checkRefused) {
				t.Errorf("%s: %v, want it refused", statement, err)
			}
		}
		const gestures = `INSERT INTO edition_gestures (user_id, right_action, left_action) VALUES (?, ?, ?)`
		for _, pair := range [][2]string{{"archive", "none"}, {"read", "Dismiss"}, {"", "none"}} {
			if _, err := db.ExecContext(t.Context(), gestures, seed.UserID, pair[0], pair[1]); err == nil || !strings.Contains(err.Error(), checkRefused) {
				t.Errorf("actions %v: %v, want them refused", pair, err)
			}
		}
		for _, action := range []string{"read", "keep", "follow", "dismiss", "none"} {
			if _, err := db.ExecContext(t.Context(), gestures+` ON CONFLICT (user_id) DO UPDATE SET right_action = excluded.right_action`,
				seed.UserID, action, action); err != nil {
				t.Errorf("the action %s: %v", action, err)
			}
		}
	})

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, editionRedesignVersion)
		applied, err := store.MigrateFirstForTest(t, path, editionRedesignVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}

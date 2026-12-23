package store_test

import (
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// editionReadVersion is the number of *_edition_read.sql: the one place of this file to change when
// the migration is renumbered (with latestVersion, for the whole package).
const editionReadVersion = 21

// TestMigrationEditionRead checks the migration of the reading date of the editions (news-today
// design D3).
func TestMigrationEditionRead(t *testing.T) {
	t.Parallel()
	t.Run("an edition made before the migration is kept, not read, and no other row changes", func(t *testing.T) {
		seed, path := beforeEditionText(t)
		storetest.CreateAtVersion(t, path, editionReadVersion-1)
		db := rawDB(t, path)
		// others are the rows of every table but editions, which gains a column.
		others := func() (lines []string) {
			for _, name := range tableNames(t, db) {
				if name != "editions" {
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
		const editions = `SELECT group_concat(id || user_id || date || made_at || unread, '|') FROM (SELECT * FROM editions ORDER BY id)`
		before, kept, sequence := others(), read(editions), sequenceOf(t, db)

		storetest.CreateAtVersion(t, path, editionReadVersion)

		db = rawDB(t, path)
		if after := others(); !slices.Equal(before, after) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", before, after)
		}
		if after := read(editions); after != kept || !strings.Contains(after, seed.UserID) || !strings.Contains(after, seed.OtherUserID) {
			t.Errorf("editions %q, want %q", after, kept)
		}
		if n := read(`SELECT count(*) FROM editions WHERE read_at IS NULL`); n != "2" {
			t.Errorf("%s editions not read, want the 2", n)
		}
		if got := sequenceOf(t, db); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged", got, sequence)
		}
		if got := storetest.MigrationVersion(t, path); got != editionReadVersion {
			t.Errorf("version = %d, want %d", got, editionReadVersion)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, editionReadVersion)
		applied, err := store.MigrateFirstForTest(t, path, editionReadVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}

package store_test

import (
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// typeDescriptionVersion is the number of *_type_description.sql: the one place of this file to
// change when the migration is renumbered (with latestVersion, for the whole package).
const typeDescriptionVersion = 32

// withoutTypeDescription is lines, a dump of a migrated database, without the null description that
// the migration 32 gave each content type.
func withoutTypeDescription(lines []string) []string {
	out := slices.Clone(lines)
	for i, line := range out {
		if strings.HasPrefix(line, "content_types: ") {
			out[i] = strings.TrimSuffix(line, ", description=<nil>")
		}
	}
	return out
}

// TestMigrationTypeDescription checks the migration of the description of a content type
// (content-type-create design D1), on the pinned driver.
func TestMigrationTypeDescription(t *testing.T) {
	t.Parallel()
	// before is a database just before the migration: the seven starting types, a live proposed type
	// and a deleted one, of version12.
	before := func(t *testing.T) string {
		t.Helper()
		_, path := version12(t)
		storetest.CreateAtVersion(t, path, typeDescriptionVersion-1)
		return path
	}

	t.Run("every type keeps its row, its description null, and the sequence stays", func(t *testing.T) {
		path := before(t)
		db := rawDB(t, path)
		want, sequence := dumpRows(t, db), sequenceOf(t, db)
		storetest.CreateAtVersion(t, path, typeDescriptionVersion)
		db = rawDB(t, path)
		got, types := dumpRows(t, db), 0
		for _, line := range got {
			if !strings.HasPrefix(line, "content_types: ") {
				continue
			}
			types++
			if !strings.HasSuffix(line, ", description=<nil>") {
				t.Errorf("a type without a null description: %s", line)
			}
		}
		if types != 9 {
			t.Errorf("%d types, want 9: the seven starting ones, a proposed one and a deleted one", types)
		}
		if got := withoutTypeDescription(got); !slices.Equal(got, want) { // change_seq and updated_at included
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", want, got)
		}
		if got := sequenceOf(t, db); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged: nothing is synced again", got, sequence)
		}
		if got := storetest.MigrationVersion(t, path); got != typeDescriptionVersion {
			t.Errorf("version = %d, want %d", got, typeDescriptionVersion)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, typeDescriptionVersion)
		applied, err := store.MigrateFirstForTest(t, path, typeDescriptionVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}

package backup_test

import (
	"bytes"
	"context"
	"path/filepath"
	"regexp"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/backup"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/changes/read-api/specs/backup/spec.md that a backup answers alone;
// those that need the service (a sync token, a restore) are in cmd/hippo.

func TestBackupEpoch(t *testing.T) {
	// The form of a database epoch: 32 lower-case hex digits (read-api design D14).
	epochForm := regexp.MustCompile(`^[0-9a-f]{32}$`)

	t.Run("A database behind the binary is copied without an epoch", func(t *testing.T) {
		f := newEmptyFixture(t)
		storetest.CreateAtVersion(t, f.dbPath, 7)
		res := f.run(t)
		copied := filepath.Join(f.backupDir, res.Name, "hippo.db")
		if storetest.HasDatabaseEpoch(t, copied) || storetest.HasDatabaseEpoch(t, f.dbPath) {
			t.Error("the copy or the database has an epoch, want none")
		}
		if got := storetest.MigrationVersion(t, copied); got != 7 {
			t.Errorf("the copy is at migration %d, want 7", got)
		}
		if got, want := number(t, f.manifest(t, res.Name), "database_bytes"), size(t, copied); got != want {
			t.Errorf("manifest database_bytes = %d, want the size of the copy %d", got, want)
		}
	})

	t.Run("The manifest counts the copy with its new epoch", func(t *testing.T) {
		f := newFixture(t)
		f.note(t, "Une note fictive", false)
		live := storetest.DatabaseEpoch(t, f.dbPath)

		// The copy as it stands when the backup has measured it, before the images and the
		// manifest: read from the partial folder, read-only.
		var measuredEpoch string
		var measured []byte
		opts := f.options()
		backup.AfterDatabase(&opts, func() {
			partials := f.partials(t)
			if len(partials) != 1 {
				t.Fatalf("partial folders = %v, want one", partials)
			}
			inProgress := filepath.Join(f.backupDir, partials[0], "hippo.db")
			measuredEpoch = storetest.DatabaseEpoch(t, inProgress)
			measured = readFile(t, inProgress)
		})
		res, err := backup.Run(context.Background(), opts)
		if err != nil || res.Outcome != backup.OutcomeOK {
			t.Fatalf("Run = %+v, %v; want ok", res, err)
		}
		copied := filepath.Join(f.backupDir, res.Name, "hippo.db")

		if !epochForm.MatchString(measuredEpoch) || measuredEpoch == live {
			t.Errorf("the measured copy has the epoch %q, want a new one, not the live %q", measuredEpoch, live)
		}
		if got := storetest.DatabaseEpoch(t, copied); got != measuredEpoch {
			t.Errorf("the final copy has the epoch %q, want the measured copy's %q", got, measuredEpoch)
		}
		if final := readFile(t, copied); !bytes.Equal(final, measured) {
			t.Error("the final copy differs from the copy the backup measured")
		}
		if got := storetest.DatabaseEpoch(t, f.dbPath); got != live {
			t.Errorf("the live epoch became %q, want %q", got, live)
		}
		m := f.manifest(t, res.Name)
		if got := number(t, m, "database_bytes"); got != int64(len(measured)) || got != size(t, copied) {
			t.Errorf("manifest database_bytes = %d, want the size of the stamped copy %d", got, size(t, copied))
		}
		if got := storetest.IntegrityCheck(t, copied); got != "ok" {
			t.Errorf("integrity check of the copy = %q, want ok", got)
		}
	})
}

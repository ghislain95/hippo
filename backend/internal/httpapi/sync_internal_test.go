package httpapi

import (
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/library"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// TestSyncPageOf covers the tombstones the store never returns: a tag whose id is not an
// integer and a rank no table has. Each fails the page with an error that names the rank and
// the id only, never the deletion date (read-api design D16).
func TestSyncPageOf(t *testing.T) {
	t.Parallel()
	deletedAt := time.Date(2026, 11, 30, 10, 0, 0, 0, time.UTC)

	t.Run("a tombstone the contract cannot answer fails the page naming its rank and id only", func(t *testing.T) {
		for name, tc := range map[string]struct {
			tomb store.Tombstone
			want string
		}{
			"tag id not an integer": {
				tomb: store.Tombstone{Rank: store.RankTag, ID: "x", DeletedAt: deletedAt},
				want: `tombstone of rank 2: id not an integer: strconv.ParseInt: parsing "x": invalid syntax`,
			},
			"unknown rank": {
				tomb: store.Tombstone{Rank: store.SyncRank(99), ID: "y", DeletedAt: deletedAt},
				want: "tombstone of unknown rank 99",
			},
		} {
			_, err := syncPageOf(library.SyncResult{Tombstones: []store.Tombstone{tc.tomb}})
			if err == nil {
				t.Errorf("%s: syncPageOf succeeded, want an error", name)
				continue
			}
			if err.Error() != tc.want {
				t.Errorf("%s: error = %q, want %q", name, err, tc.want)
			}
			if strings.Contains(err.Error(), "2026") {
				t.Errorf("%s: the error %q quotes the deletion date", name, err)
			}
		}
	})
}

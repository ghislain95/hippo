package store_test

import (
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// withoutNewColumns is lines, a dump of a migrated database, without what the migrations 22,
// 23, 26 and 31 gave each item, no cost, no refusal of the AI, no voice and no screen, and the
// migration 32 each content type, no description.
func withoutNewColumns(lines []string) []string {
	out := make([]string, len(lines))
	for i, line := range withoutTypeDescription(lines) {
		out[i] = strings.TrimSuffix(line, ", analysis_cost_micro_usd=<nil>, link_only=0"+
			", voice_outcome=<nil>, voice_at=<nil>, transcript=<nil>, transcript_model=<nil>"+
			", screen_outcome=<nil>, screen_at=<nil>, screen_text=<nil>, screen_shown=<nil>, screen_model=<nil>, screen_prompt_version=<nil>")
	}
	return out
}

// « The cost of an item starts with the update that brings it » (analysis-cost, RG-105).
func TestMigrationItemCost(t *testing.T) {
	t.Parallel()
	t.Run("Past analyses give no figure", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		seed := storetest.SeedBeforeItemCost(t, path)
		before, epoch := dumpRows(t, rawDB(t, path)), storetest.DatabaseEpoch(t, path)

		after := withoutNewColumns(dumpRows(t, upToDescriptions(t, path)))
		st := storetest.OpenAt(t, path, time.Now)

		item, err := st.Item(t.Context(), seed.UserID, seed.Analysed)
		if err != nil {
			t.Fatalf("Item: %v", err)
		}
		if item.AnalysisCostMicroUSD != nil {
			t.Errorf("cost = %d, want none", *item.AnalysisCostMicroUSD)
		}
		// Every row is as it was, its updated_at, its change_seq and the sequence included.
		if !slices.Equal(before, after) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", before, after)
		}
		if got := storetest.DatabaseEpoch(t, path); got != epoch {
			t.Errorf("epoch = %q, want %q unchanged: the tokens would be refused", got, epoch)
		}
		if got := storetest.MigrationVersion(t, path); got != latestVersion {
			t.Errorf("version = %d, want %d", got, latestVersion)
		}
	})

	t.Run("the base refuses a cost below 1", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		seed := storetest.SeedBeforeItemCost(t, path)
		storetest.OpenAt(t, path, time.Now)
		db := rawDB(t, path)
		for _, cost := range []int{0, -1} {
			if _, err := db.ExecContext(t.Context(), `UPDATE items SET analysis_cost_micro_usd = ? WHERE id = ?`, cost, seed.Analysed); err == nil {
				t.Errorf("the cost %d is accepted", cost)
			}
		}
	})
}

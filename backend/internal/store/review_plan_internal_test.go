package store

import (
	"context"
	"path/filepath"
	"strings"
	"testing"
)

// planOf is the query plan of query on the pinned driver, one line per step.
func planOf(t *testing.T, s *Store, query string, args ...any) string {
	t.Helper()
	rows, err := s.db.QueryContext(context.Background(), `EXPLAIN QUERY PLAN `+query, args...)
	if err != nil {
		t.Fatalf("explain: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var lines []string
	for rows.Next() {
		var (
			id, parent, unused int
			detail             string
		)
		if err := rows.Scan(&id, &parent, &unused, &detail); err != nil {
			t.Fatalf("explain: %v", err)
		}
		lines = append(lines, detail)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("explain: %v", err)
	}
	return strings.Join(lines, "\n")
}

// The columns of the review are those of an item, the contents left out aside.
func TestReviewColumns(t *testing.T) {
	t.Parallel()
	want := strings.NewReplacer("i.user_note", "NULL", "i.annotations", "NULL", "i.fiche_json", "NULL", "i.transcript", "NULL",
		"i.screen_text", "NULL", "i.screen_shown", "NULL", "i.web_supplement", "NULL", "i.web_searched_at", "NULL",
		"i.note_left_out", "NULL", "i.note_added", "NULL", "i.given_title", "NULL", "i.passages", "NULL").Replace(itemColumns)
	if reviewColumns != want || strings.Count(want, "NULL") != 12 {
		t.Errorf("reviewColumns = %s\nwant %s", reviewColumns, want)
	}
}

// The plan of the review's date reads, on the pinned driver (morning-review design D1): the index
// items_user_analyzed serves them in its order, without a sort nor a scan of the table.
func TestReviewQueryPlans(t *testing.T) {
	t.Parallel()
	st, err := Open(t.Context(), filepath.Join(t.TempDir(), "hippo.db"))
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })

	t.Run("the latest analysis date is read from the index", func(t *testing.T) {
		plan := planOf(t, st, latestAnalysisQuery, "01JB8Z6Q4M1X2Y3Z4A5B6C7DB0")
		if !strings.Contains(plan, "SEARCH items USING COVERING INDEX items_user_analyzed (user_id=?") ||
			strings.Contains(plan, "SCAN") || strings.Contains(plan, "TEMP B-TREE") {
			t.Errorf("plan:\n%s\nwant a covering search of items_user_analyzed, without scan nor sort", plan)
		}
	})

	// The write transaction of a completion holds the other writers while it counts (hundredth-item design D1).
	t.Run("the filed items are counted from the index of the categories", func(t *testing.T) {
		plan := planOf(t, st, filedCountQuery, "01JB8Z6Q4M1X2Y3Z4A5B6C7DB0")
		if !strings.Contains(plan, "SEARCH items USING INDEX items_user_category (user_id=? AND category_id>?)") || strings.Contains(plan, "SCAN") {
			t.Errorf("plan:\n%s\nwant a search of items_user_category, without scan", plan)
		}
	})

	t.Run("the items of the review are read from the index, in its order", func(t *testing.T) {
		plan := planOf(t, st, reviewItemsQuery, "01JB8Z6Q4M1X2Y3Z4A5B6C7DB0", "2026-12-03T10:00:00.000Z")
		if !strings.Contains(plan, "SEARCH i USING INDEX items_user_analyzed (user_id=? AND analyzed_at>?)") ||
			strings.Contains(plan, "SCAN") || strings.Contains(plan, "TEMP B-TREE") {
			t.Errorf("plan:\n%s\nwant a search of items_user_analyzed, without scan nor sort", plan)
		}
	})
}

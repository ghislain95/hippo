package store

import "testing"

// The requests of a page of the sync and those of an item, in two queries at most whatever the page holds,
// and what a fiche gave to other items: each read by an index, on the pinned driver.
func TestRequestQueryPlans(t *testing.T) {
	t.Parallel()
	st := openForPlans(t)
	const user, id = "01JB8Z6Q4M1X2Y3Z4A5B6C7DB0", "01JB8Z6Q4M1X2Y3Z4A5B6C7DB1"
	for _, tt := range []struct {
		name, query string
		args        []any
		steps       []string
	}{
		{"the requests", requestsSelect(placeholders(2)), []any{user, id, id}, []string{"SEARCH item_requests USING PRIMARY KEY (item_id=?)"}},
		{"the fiches compared", comparedSelect(placeholders(2)), []any{user, id, id}, []string{
			"SEARCH c USING PRIMARY KEY (item_id=?)", "SEARCH i USING INDEX items_id_user (id=? AND user_id=?)",
		}},
		{"the items compared with one", comparedWithQuery, []any{user, id}, []string{"SEARCH compared_fiches USING INDEX compared_fiches_other (other_id=?)"}},
	} {
		wantInPlan(t, planOf(t, st, tt.query, tt.args...), tt.steps...)
	}
}

// The fiches that a name brings are read from the matches of the indexes, then from the items of the user with
// passages, which no index tells apart: every item of this user is gone through, never those of another.
func TestNamedFichesPlan(t *testing.T) {
	t.Parallel()
	st := openForPlans(t)
	const user, id = "01JB8Z6Q4M1X2Y3Z4A5B6C7DB0", "01JB8Z6Q4M1X2Y3Z4A5B6C7DB1"
	wantInPlan(t, planOf(t, st, namedFichesQuery, user, "parlotte", `"Parlotte"`, `"Parlotte"`, id, MaxCandidates),
		"SEARCH item_subjects USING", "SCAN items_fts VIRTUAL TABLE", "SEARCH m USING INTEGER PRIMARY KEY (rowid=?)",
		"SEARCH items USING INDEX items_user_category (user_id=?)", "SEARCH items USING INDEX items_id_user (id=? AND user_id=?)")
}

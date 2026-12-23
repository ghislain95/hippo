package store

import (
	"encoding/json"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// TestRelatedCandidatesOfALargeLibrary checks the plan of the candidates on 5,000 items with 15,000
// subjects, and that it answers well within the follow-up that waits for it (related-items task 3.2).
// The library is written by SQL, 5,000 captures and analyses being too long. The test measures a time:
// it is not parallel.
func TestRelatedCandidatesOfALargeLibrary(t *testing.T) {
	ctx := t.Context()
	st, err := Open(ctx, filepath.Join(t.TempDir(), "hippo.db"))
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })
	user, err := st.CreateUser(ctx, "Camille", "hash")
	if err != nil {
		t.Fatal(err)
	}
	const id = "01JB8Z6Q4M1X2Y3Z4A5B0"
	for _, statement := range []string{
		// The item n is analysed, with a content, a fiche and a title of ordinary sizes; the words « Orane
		// Build » are in the title of one item in five.
		`WITH RECURSIVE n (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM n WHERE n < 5000)
		 INSERT INTO items (id, user_id, kind, source, status, title, content_text, fiche_json, search_text, content_ok,
		   analyzed_at, created_at, updated_at, change_seq)
		 SELECT printf('` + id + `%05d', n), ?1, 'link', 'share', 'analyzed',
		   printf('Page fictive %d%s', n, IIF(n % 5 = 0, ' sur Orane Build', '')),
		   replace(hex(zeroblob(2000)), '00', 'mot '), json_object('template', 'tip', 'tip', replace(hex(zeroblob(800)), '00', 'mot ')),
		   replace(hex(zeroblob(700)), '00', 'mot ') || n, 1, ?2, ?2, ?2, n FROM n`,
		// Three subjects each: one of 40 broad ones, one of 1,700, and one of its own.
		`WITH RECURSIVE n (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM n WHERE n < 5000), p (p) AS (VALUES (1), (2), (3))
		 INSERT INTO item_subjects (item_id, user_id, position, name, normalized_name)
		 SELECT printf('` + id + `%05d', n), ?1, p, name, lower(name) FROM (SELECT n, p,
		   CASE p WHEN 1 THEN printf('Theme %d', n % 40) WHEN 2 THEN printf('Outil %d', n % 1700) ELSE printf('Chose %d', n) END AS name
		   FROM n, p WHERE ?2 IS NOT NULL)`,
	} {
		if _, err := st.db.ExecContext(ctx, statement, user, time.Now().UTC().Format(TimeLayout)); err != nil {
			t.Fatalf("fill the library: %v", err)
		}
	}
	// The last item is about something in the titles of 1,000 others, and shares a broad subject with 125.
	if _, err := st.db.ExecContext(ctx, `UPDATE item_subjects SET name = 'Orane Build', normalized_name = 'orane build'
		WHERE item_id = '`+id+`05000' AND position = 3`); err != nil {
		t.Fatal(err)
	}

	// About 5 ms without the race detector on the Mac of 23 December 2026, 170 with it; the bound is that
	// of a machine under load, far under the follow-up that waits for the answer.
	var slowest time.Duration
	for range 20 {
		start := time.Now()
		_, got, err := st.RelatedCandidates(ctx, user, id+"05000", func(string, string, json.RawMessage) bool { return true })
		if err != nil || len(got) != MaxCandidates {
			t.Fatalf("RelatedCandidates = %d candidates, %v; want %d", len(got), err, MaxCandidates)
		}
		slowest = max(slowest, time.Since(start))
	}
	t.Logf("slowest of 20 readings: %s", slowest)
	if slowest > 3*time.Second {
		t.Errorf("the candidates took %s, want far less", slowest)
	}

	subjects, err := telling(ctx, st.db, user, id+"05000")
	if err != nil || len(subjects) != 3 {
		t.Fatalf("telling = %v, %v; want 3 subjects", subjects, err)
	}
	query, args, err := candidatesQuery(user, id+"05000", "2026-12-22T09:00:00.000Z", true, subjects, []string{})
	if err != nil {
		t.Fatal(err)
	}
	plan := planOf(t, st, query, args...)
	for _, want := range []string{
		"SEARCH item_subjects USING COVERING INDEX item_subjects_name (user_id=? AND normalized_name=?)",
		"SCAN items_fts VIRTUAL TABLE INDEX 0:M", // the MATCH, not a reading of the whole index
		"SEARCH items USING INDEX items_id_user (id=? AND user_id=?)",
		"SEARCH r USING PRIMARY KEY (older_id=? AND newer_id=?)",
		"SEARCH i USING INDEX items_id_user (id=? AND user_id=?)",
	} {
		if !strings.Contains(plan, want) {
			t.Errorf("the plan lacks %q:\n%s", want, plan)
		}
	}
	for _, table := range []string{"SCAN items\n", "SCAN item_subjects", "SCAN r\n", "SCAN i\n"} {
		if strings.Contains(plan+"\n", table) {
			t.Errorf("the plan reads a whole table, %q:\n%s", strings.TrimSpace(table), plan)
		}
	}
}

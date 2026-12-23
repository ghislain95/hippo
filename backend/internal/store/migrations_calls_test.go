package store_test

import (
	"context"
	"database/sql"
	"fmt"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// version8 seeds a version-8 base: the version-6 seed of E3-01, migrated to 00008 (the search
// index of read-api), with a tag attached to the extracted link. It returns the seed and the
// path.
func version8(t *testing.T) (store.Version6ForTest, string) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "hippo.db")
	seed := store.SeedVersion6ForTest(t, path)
	storetest.CreateAtVersion(t, path, 8)
	db := rawDB(t, path)
	if _, err := db.ExecContext(t.Context(),
		`INSERT INTO tags (id, user_id, name, updated_at, change_seq) VALUES (1, ?, 'go', '2026-11-07T10:00:00.000Z', 100)`,
		seed.UserID); err != nil {
		t.Fatalf("seed tag: %v", err)
	}
	if _, err := db.ExecContext(t.Context(), `INSERT INTO item_tags (item_id, tag_id, user_id) VALUES (?, 1, ?)`,
		seed.ItemIDs[0], seed.UserID); err != nil {
		t.Fatalf("seed item tag: %v", err)
	}
	return seed, path
}

// rawDB opens the database at path without migrating it, closed when the test ends.
func rawDB(t *testing.T, path string) *sql.DB {
	t.Helper()
	db, err := sql.Open("sqlite", "file:"+path+"?_pragma=foreign_keys(1)&_pragma=busy_timeout(5000)")
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })
	return db
}

// dumpRows returns every row of every table of db but goose's, as sorted text lines, so that
// two dumps compare the data a migration could have changed.
func dumpRows(t *testing.T, db *sql.DB) []string {
	t.Helper()
	var lines []string
	for _, name := range tableNames(t, db) {
		lines = append(lines, tableRows(t, db, name)...)
	}
	slices.Sort(lines)
	return lines
}

// tableNames lists the tables of db but goose's.
func tableNames(t *testing.T, db *sql.DB) []string {
	t.Helper()
	rows, err := db.QueryContext(t.Context(),
		`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT IN ('goose_db_version', 'sqlite_sequence') ORDER BY name`)
	if err != nil {
		t.Fatalf("list tables: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var names []string
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			t.Fatalf("list tables: %v", err)
		}
		names = append(names, name)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("list tables: %v", err)
	}
	return names
}

// tableRows returns the rows of the table name of db, one text line each.
func tableRows(t *testing.T, db *sql.DB, name string) []string {
	t.Helper()
	rows, err := db.QueryContext(t.Context(), `SELECT * FROM `+name) // name read from sqlite_master
	if err != nil {
		t.Fatalf("read %s: %v", name, err)
	}
	defer func() { _ = rows.Close() }() // read only
	columns, err := rows.Columns()
	if err != nil {
		t.Fatalf("read %s: %v", name, err)
	}
	var lines []string
	for rows.Next() {
		values := make([]any, len(columns))
		pointers := make([]any, len(columns))
		for i := range values {
			pointers[i] = &values[i]
		}
		if err := rows.Scan(pointers...); err != nil {
			t.Fatalf("read %s: %v", name, err)
		}
		cells := make([]string, len(values))
		for i, v := range values {
			cells[i] = fmt.Sprintf("%s=%v", columns[i], v)
		}
		lines = append(lines, name+": "+strings.Join(cells, ", "))
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read %s: %v", name, err)
	}
	return lines
}

func TestMigrationAnalysisCalls(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("creates an empty analysis_calls table and changes no existing row", func(t *testing.T) {
		seed, path := version8(t)
		before := dumpRows(t, rawDB(t, path))

		// Up to 00009 only: later migrations add columns of their own (00010).
		storetest.CreateAtVersion(t, path, 9)
		db := rawDB(t, path)

		var count int
		if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM analysis_calls`).Scan(&count); err != nil {
			t.Fatalf("count analysis_calls: %v", err)
		}
		if count != 0 {
			t.Errorf("analysis_calls holds %d rows, want 0", count)
		}
		after := dumpRows(t, db)
		if !slices.Equal(before, after) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", before, after)
		}
		if len(before) == 0 || !slices.ContainsFunc(before, func(line string) bool { return strings.Contains(line, seed.ItemIDs[0]) }) {
			t.Errorf("the dump holds no seeded item: %v", before)
		}
	})

	t.Run("refuses a text in input_tokens", func(t *testing.T) {
		seed, path := version8(t)
		db := store.MigrateOnlyForTest(t, path)

		insert := func(inputTokens any) error {
			_, err := db.ExecContext(ctx,
				`INSERT INTO analysis_calls (id, user_id, item_id, model, prompt_version, envelope_version, input_tokens,
				   output_tokens, cache_creation_input_tokens, cache_read_input_tokens, cost_usd, created_at)
				 VALUES (?, ?, ?, 'claude-haiku-test', 3, 1, ?, 200, 0, 0, 0.002, '2026-11-30T10:00:00.000Z')`,
				fmt.Sprint(inputTokens), seed.UserID, seed.ItemIDs[0], inputTokens)
			return err
		}
		if err := insert("many"); err == nil || !strings.Contains(err.Error(), "cannot store TEXT value in INTEGER column") {
			t.Errorf("a text in input_tokens: err = %v, want a STRICT refusal", err)
		}
		if err := insert(1000); err != nil {
			t.Errorf("an integer in input_tokens: %v, want accepted", err)
		}
	})

	t.Run("creates the index on user and creation date", func(t *testing.T) {
		_, path := version8(t)
		db := store.MigrateOnlyForTest(t, path)

		rows, err := db.QueryContext(ctx, `SELECT name FROM pragma_index_info('analysis_calls_user_created') ORDER BY seqno`)
		if err != nil {
			t.Fatalf("read index: %v", err)
		}
		defer func() { _ = rows.Close() }() // read only
		var columns []string
		for rows.Next() {
			var name string
			if err := rows.Scan(&name); err != nil {
				t.Fatalf("read index: %v", err)
			}
			columns = append(columns, name)
		}
		if err := rows.Err(); err != nil {
			t.Fatalf("read index: %v", err)
		}
		if !slices.Equal(columns, []string{"user_id", "created_at"}) {
			t.Errorf("analysis_calls_user_created columns = %v, want [user_id created_at]", columns)
		}
	})

	// Task 2.2: a binary older than the database (a rollback without restoring the backup)
	// opens it. goose v3.29.0 lists no missing migration below the database's highest version
	// and nothing above the binary's, so it applies nothing and does not fail. 00009 is this
	// change's migration (renumbered after read-api's 00008, task 7.1).
	t.Run("an older binary opens a database ahead of its migrations without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, 9)

		applied, err := store.MigrateFirstForTest(t, path, 8)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up with the first 8 migrations on a version-9 base = %v, %v; want nothing applied, no error", applied, err)
		}
		if got := storetest.MigrationVersion(t, path); got != 9 {
			t.Errorf("version after the older binary = %d, want 9", got)
		}
	})
}

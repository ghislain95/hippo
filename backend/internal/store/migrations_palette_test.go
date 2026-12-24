package store_test

import (
	"database/sql"
	"fmt"
	"maps"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/naming"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/changes/category-palette/specs, as category-icons changed
// them: the scenarios of category-management and offline-sync on a database migrated from version 13
// to 00014_category_palette.sql, one subtest per scenario, named after it. Those that say what 00014
// alone writes stop at version 14: 00016_category_icons.sql advances some of the same rows again.

const (
	// paletteDefault is the default category colour of the deltas: the Dev blue of the palette.
	paletteDefault = "#3F71D3"
	// startingSeededAt is the seeding date of the version-6 starting tree of the first user
	// (SeedVersion6ForTest): the created_at of each of its rows and its categories_seeded_at.
	startingSeededAt = "2026-11-06T10:00:00.000Z"
	// otherSeededAt is the seeding date given to the second user, distinct from the first's, so
	// that a seeding date read for the wrong user matches nothing.
	otherSeededAt = "2026-11-08T09:00:00.000Z"
	// sequenceBefore is the modification sequence of the version-13 fixtures, above every
	// change_seq they hold, and purgedBefore their purge horizon.
	sequenceBefore = int64(5000)
	purgedBefore   = int64(3)
)

// version13Untouched seeds a version-13 base: the version-12 seed migrated to 00013, its
// normalised names filled as the start-up after 00007 fills them, the first user's starting tree
// of 24 categories untouched and without colour, the sequence at sequenceBefore and the purge
// horizon at purgedBefore. The rows 901 to 905 of version11 are there too.
func version13Untouched(t *testing.T) (store.Version6ForTest, string) {
	t.Helper()
	seed, path := version12(t)
	storetest.CreateAtVersion(t, path, 13)
	db := rawDB(t, path)
	fillNameKeys(t, db)
	if _, err := db.ExecContext(t.Context(), `UPDATE sync_sequence SET value = ?, purged_through = ? WHERE id = 1`,
		sequenceBefore, purgedBefore); err != nil {
		t.Fatalf("move the sequence: %v", err)
	}
	return seed, path
}

// fillNameKeys writes the normalised name of every category that has none, as fillCategoryKeys
// does at the start-up: a version-13 database in service has every name_key.
func fillNameKeys(t *testing.T, db *sql.DB) {
	t.Helper()
	for id, name := range namesWithoutKey(t, db) {
		if _, err := db.ExecContext(t.Context(), `UPDATE categories SET name_key = ? WHERE id = ?`, naming.CategoryKey(name), id); err != nil {
			t.Fatalf("fill name_key of %d: %v", id, err)
		}
	}
}

// namesWithoutKey reads the name of every category without name_key, by id.
func namesWithoutKey(t *testing.T, db *sql.DB) map[int64]string {
	t.Helper()
	rows, err := db.QueryContext(t.Context(), `SELECT id, name FROM categories WHERE name_key IS NULL`)
	if err != nil {
		t.Fatalf("read categories without key: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	names := map[int64]string{}
	for rows.Next() {
		var (
			id   int64
			name string
		)
		if err := rows.Scan(&id, &name); err != nil {
			t.Fatalf("read categories without key: %v", err)
		}
		names[id] = name
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read categories without key: %v", err)
	}
	return names
}

// version13 is version13Untouched where the users edited their trees before the update
// (design D7): the first user renamed « Actu tech » « actu tech » and « Plantes » « Plantes
// vertes », then created a root « Plantes » (906), moved « Cuisine » under « Maison &
// quotidien », coloured « Infra & DevOps » #AA0000 and « Modèles » #123456, and merged « Jeux
// vidéo » into « IA », its tombstone keeping its name. The second user, seeded at otherSeededAt,
// holds its starting root « Cuisine » (907) and a root « Dev » it created, dated the first
// user's seeding (908). 901 to 905 are a root of the user and its subcategory, a proposed root, a
// category deleted by hand and the second user's own root.
func version13(t *testing.T) (store.Version6ForTest, string) {
	t.Helper()
	seed, path := version13Untouched(t)
	ids := seed.CategoryIDs
	const edited = "2026-11-20T10:00:00.000Z"
	statements := []struct {
		query string
		args  []any
	}{
		{
			`UPDATE categories SET name = 'actu tech', name_key = 'actu tech', updated_at = ?, change_seq = 1201 WHERE id = ?`,
			[]any{edited, ids["Actu tech"]},
		},
		{
			`UPDATE categories SET name = 'Plantes vertes', name_key = 'plantes vertes', updated_at = ?, change_seq = 1202 WHERE id = ?`,
			[]any{edited, ids["Plantes"]},
		},
		{`INSERT INTO categories (id, user_id, name, name_key, description, status, created_at, updated_at, change_seq)
		  VALUES (906, ?, 'Plantes', 'plantes', 'Description fictive.', 'active', ?, ?, 1203)`, []any{seed.UserID, edited, edited}},
		{
			`UPDATE categories SET parent_id = ?, updated_at = ?, change_seq = 1204 WHERE id = ?`,
			[]any{ids["Maison & quotidien"], edited, ids["Cuisine"]},
		},
		{`UPDATE categories SET color = '#AA0000', updated_at = ?, change_seq = 1205 WHERE id = ?`, []any{edited, ids["Infra & DevOps"]}},
		{`UPDATE categories SET color = '#123456', updated_at = ?, change_seq = 1206 WHERE id = ?`, []any{edited, ids["Modèles"]}},
		{
			`UPDATE categories SET deleted_at = ?, merged_into_id = ?, updated_at = ?, change_seq = 1207 WHERE id = ?`,
			[]any{edited, ids["IA"], edited, ids["Jeux vidéo"]},
		},
		{`UPDATE users SET categories_seeded_at = ? WHERE id = ?`, []any{otherSeededAt, seed.OtherUserID}},
		{
			`INSERT INTO categories (id, user_id, name, name_key, description, status, created_at, updated_at, change_seq)
		  VALUES (907, ?, 'Cuisine', 'cuisine', 'Description fictive.', 'active', ?, ?, 1208)`,
			[]any{seed.OtherUserID, otherSeededAt, otherSeededAt},
		},
		{`INSERT INTO categories (id, user_id, name, name_key, status, created_at, updated_at, change_seq)
		  VALUES (908, ?, 'Dev', 'dev', 'active', ?, ?, 1209)`, []any{seed.OtherUserID, startingSeededAt, startingSeededAt}},
	}
	db := rawDB(t, path)
	for _, s := range statements {
		if _, err := db.ExecContext(t.Context(), s.query, s.args...); err != nil {
			t.Fatalf("seed version 13: %v", err)
		}
	}
	return seed, path
}

// paletteRow is a category as the migration reads it.
type paletteRow struct {
	id       int64
	userID   string
	parentID *int64
	color    *string
	deleted  bool
}

// paletteRows reads every category of every user, tombstones included, by id.
func paletteRows(t *testing.T, db *sql.DB) []paletteRow {
	t.Helper()
	rows, err := db.QueryContext(t.Context(),
		`SELECT id, user_id, parent_id, color, deleted_at IS NOT NULL FROM categories ORDER BY id`)
	if err != nil {
		t.Fatalf("read categories: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var out []paletteRow
	for rows.Next() {
		var (
			r        paletteRow
			parentID sql.Null[int64]
			color    sql.Null[string]
		)
		if err := rows.Scan(&r.id, &r.userID, &parentID, &color, &r.deleted); err != nil {
			t.Fatalf("read categories: %v", err)
		}
		if parentID.Valid {
			r.parentID = &parentID.V
		}
		if color.Valid {
			r.color = &color.V
		}
		out = append(out, r)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read categories: %v", err)
	}
	return out
}

// displayedDefault returns the ids, in order, of the live categories of rows that display the
// default colour: neither they nor their root have a colour (design D4, computed in Go from the
// rows read, not by the SQL of the migration).
func displayedDefault(rows []paletteRow) []int64 {
	byID := map[int64]paletteRow{}
	for _, r := range rows {
		byID[r.id] = r
	}
	var ids []int64
	for _, r := range rows {
		if r.deleted || r.color != nil {
			continue
		}
		if r.parentID != nil {
			if root, ok := byID[*r.parentID]; ok && root.userID == r.userID && root.color != nil {
				continue
			}
		}
		ids = append(ids, r.id)
	}
	return ids
}

// columnsByID reads every column of every row of categories, by id, each value as text.
func columnsByID(t *testing.T, db *sql.DB) map[int64]map[string]string {
	t.Helper()
	rows, err := db.QueryContext(t.Context(), `SELECT * FROM categories`)
	if err != nil {
		t.Fatalf("read categories: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	columns, err := rows.Columns()
	if err != nil {
		t.Fatalf("read categories: %v", err)
	}
	out := map[int64]map[string]string{}
	for rows.Next() {
		values := make([]any, len(columns))
		pointers := make([]any, len(columns))
		for i := range values {
			pointers[i] = &values[i]
		}
		if err := rows.Scan(pointers...); err != nil {
			t.Fatalf("read categories: %v", err)
		}
		row := map[string]string{}
		for i, v := range values {
			row[columns[i]] = fmt.Sprintf("%v", v)
		}
		id, ok := values[slices.Index(columns, "id")].(int64)
		if !ok {
			t.Fatalf("category id %v is no integer", values[slices.Index(columns, "id")])
		}
		out[id] = row
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read categories: %v", err)
	}
	return out
}

// sequenceRow reads the value and the purge horizon of the sequence.
func sequenceRow(t *testing.T, db *sql.DB) (value, purged int64) {
	t.Helper()
	if err := db.QueryRowContext(t.Context(), `SELECT value, purged_through FROM sync_sequence WHERE id = 1`).Scan(&value, &purged); err != nil {
		t.Fatalf("read sync_sequence: %v", err)
	}
	return value, purged
}

// listedByID lists the categories of userID through the store, by id.
func listedByID(t *testing.T, st *store.Store, userID string) map[int64]store.SyncCategory {
	t.Helper()
	listed, err := st.ListCategories(t.Context(), userID)
	if err != nil {
		t.Fatalf("ListCategories: %v", err)
	}
	out := map[int64]store.SyncCategory{}
	for _, c := range listed {
		out[c.ID] = c
	}
	return out
}

// wantListed checks the colour and the display colour of the category id in listed; color ""
// wants none of its own.
func wantListed(t *testing.T, listed map[int64]store.SyncCategory, what string, id int64, color, display string) {
	t.Helper()
	c, ok := listed[id]
	if !ok {
		t.Errorf("%s (%d) is not listed", what, id)
		return
	}
	if got := colorText(c.Color); got != color || c.DisplayColor() != display {
		t.Errorf("%s (%d): color %q, display_color %q; want %q, %q", what, id, got, c.DisplayColor(), color, display)
	}
}

// latestVersion is the version of a database the service opened: its last migration.
const latestVersion = 37

// startService starts the service on the database at path: store.Open applies 00014 and the
// migrations after it.
func startService(t *testing.T, path string) *store.Store {
	t.Helper()
	return storetest.OpenAt(t, path, time.Now)
}

func TestMigrationCategoryPalette(t *testing.T) {
	t.Parallel()
	ctx := t.Context()

	// Requirement « The starting roots carry the colours of the category palette ».
	t.Run("An existing starting tree gets the palette", func(t *testing.T) {
		seed, path := version13Untouched(t)
		st := startService(t, path)

		listed, err := st.ListCategories(ctx, seed.UserID)
		if err != nil || len(listed) != 24+3 { // the starting tree, 901, 902 and 903
			t.Fatalf("ListCategories = %d categories (%v), want 27", len(listed), err)
		}
		byID := map[int64]store.SyncCategory{}
		for _, c := range listed {
			byID[c.ID] = c
		}
		for _, want := range formerTree {
			c := byID[seed.CategoryIDs[want.name]]
			display := want.color
			if want.parent != "" {
				display = startingColor(t, want.parent)
			}
			if c.Name != want.name || !equalPtr(c.Color, textOrNil(want.color)) || c.DisplayColor() != display {
				t.Errorf("%q: color %q, display_color %q; want %q, %q", want.name, colorText(c.Color), c.DisplayColor(), want.color, display)
			}
		}
	})

	t.Run("the palette of the migration is the one of the former starting tree, byte for byte", func(t *testing.T) {
		source := store.MigrationSQLForTest(t, "00014_category_palette.sql")
		_, values, found := strings.Cut(source, "INSERT INTO category_palette (name, color) VALUES")
		values, _, ended := strings.Cut(values, ";")
		if !found || !ended {
			t.Fatal("the migration holds no INSERT INTO category_palette (name, color) VALUES … ;")
		}
		pairs := regexp.MustCompile(`\('([^']*)', '([^']*)'\)`).FindAllStringSubmatch(values, -1)
		seeding := store.FormerPaletteForTest()
		if len(pairs) != len(seeding) || len(seeding) != 9 {
			t.Fatalf("the migration holds %d pairs, the seeding %d roots; want 9 each", len(pairs), len(seeding))
		}
		for i, want := range seeding {
			if got := (store.PaletteEntryForTest{Name: pairs[i][1], Color: pairs[i][2]}); got != want {
				t.Errorf("pair %d = %q %q (% x), want %q %q (% x)", i, got.Name, got.Color, got.Name, want.Name, want.Color, want.Name)
			}
			if want.Color != startingColor(t, want.Name) {
				t.Errorf("the seeding gives %q %s, the oracle %s", want.Name, want.Color, startingColor(t, want.Name))
			}
		}
	})

	t.Run("A starting root renamed, moved or coloured by the user is left as it is", func(t *testing.T) {
		seed, path := version13(t)
		ids := seed.CategoryIDs
		listed := listedByID(t, startService(t, path), seed.UserID)

		wantListed(t, listed, "actu tech", ids["Actu tech"], "", paletteDefault)
		wantListed(t, listed, "Plantes vertes", ids["Plantes"], "", paletteDefault)
		wantListed(t, listed, "Cuisine", ids["Cuisine"], "", startingColor(t, "Maison & quotidien"))
		wantListed(t, listed, "Infra & DevOps", ids["Infra & DevOps"], "#AA0000", "#AA0000")
		for _, sub := range []string{"Conteneurs & orchestration", "CI/CD", "Cloud", "Auto-hébergement"} {
			wantListed(t, listed, sub, ids[sub], "", "#AA0000")
		}
		wantListed(t, listed, "Modèles", ids["Modèles"], "#123456", "#123456")
		for _, root := range []string{"Dev", "IA", "Maison & quotidien", "Voyages & sorties"} {
			wantListed(t, listed, root, ids[root], startingColor(t, root), startingColor(t, root))
		}
	})

	t.Run("A root created later keeps no colour, even under a starting name", func(t *testing.T) {
		seed, path := version13(t)
		listed := listedByID(t, startService(t, path), seed.UserID)
		wantListed(t, listed, "the user's root Plantes", 906, "", paletteDefault)
		wantListed(t, listed, "the proposed root", 903, "", paletteDefault)
		if listed[903].Status != "proposed" {
			t.Errorf("903 status = %q, want proposed", listed[903].Status)
		}
	})

	t.Run("A deleted or merged starting root gets no colour", func(t *testing.T) {
		seed, path := version13(t)
		merged := seed.CategoryIDs["Jeux vidéo"]
		listed := listedByID(t, startService(t, path), seed.UserID)
		for _, row := range paletteRows(t, rawDB(t, path)) {
			if (row.id == merged || row.id == 904) && (!row.deleted || row.color != nil) {
				t.Errorf("tombstone %d: deleted %t, color %q; want deleted without colour", row.id, row.deleted, colorText(row.color))
			}
		}
		for _, id := range []int64{merged, 904} {
			if _, ok := listed[id]; ok {
				t.Errorf("tombstone %d is listed", id)
			}
		}
	})

	t.Run("Every user's starting roots get their colour", func(t *testing.T) {
		seed, path := version13(t)
		st := startService(t, path)
		theirs := listedByID(t, st, seed.OtherUserID)
		wantListed(t, theirs, "the second user's Cuisine", 907, startingColor(t, "Cuisine"), startingColor(t, "Cuisine"))
		wantListed(t, theirs, "the second user's own root", 905, "", paletteDefault)
		wantListed(t, theirs, "the second user's Dev, dated the first user's seeding", 908, "", paletteDefault)
		for userID, listed := range map[string]map[int64]store.SyncCategory{seed.UserID: listedByID(t, st, seed.UserID), seed.OtherUserID: theirs} {
			own := map[int64]bool{}
			for _, row := range store.CategoryRowsForTest(t, st, userID) {
				own[row.ID] = !row.Deleted
			}
			for id := range listed {
				if !own[id] {
					t.Errorf("user %s lists category %d, which is not one of its live categories", userID, id)
				}
			}
		}
	})

	t.Run("The palette is given once", func(t *testing.T) {
		seed, path := version13Untouched(t)
		ids := seed.CategoryIDs
		st, err := store.Open(ctx, path)
		if err != nil {
			t.Fatalf("Open: %v", err)
		}
		closed := false
		t.Cleanup(func() {
			if !closed {
				_ = st.Close() // a failed subtest leaves the handle open; nothing to report then
			}
		})
		if _, err := st.UpdateCategory(ctx, seed.UserID, ids["Cuisine"], store.CategoryEdit{Color: cleared[string]()}); err != nil {
			t.Fatalf("UpdateCategory Cuisine: %v", err)
		}
		if _, err := st.UpdateCategory(ctx, seed.UserID, ids["Voyages & sorties"], store.CategoryEdit{Color: set("#AA0000")}); err != nil {
			t.Fatalf("UpdateCategory Voyages & sorties: %v", err)
		}
		closed = true
		if err := st.Close(); err != nil {
			t.Fatalf("Close: %v", err)
		}

		listed := listedByID(t, startService(t, path), seed.UserID)
		wantListed(t, listed, "Cuisine", ids["Cuisine"], "", paletteDefault)
		wantListed(t, listed, "Voyages & sorties", ids["Voyages & sorties"], "#AA0000", "#AA0000")
		wantListed(t, listed, "Lille", ids["Lille"], "", "#AA0000")
		if got := storetest.MigrationVersion(t, path); got != latestVersion {
			t.Errorf("version = %d, want %d", got, latestVersion)
		}
	})

	// Requirement « A category whose displayed colour changes comes with it ».
	t.Run("The palette comes with every category whose displayed colour changes", func(t *testing.T) {
		seed, path := version13(t)
		db := rawDB(t, path)
		changed := ofUser(t, db, seed.UserID, displayedDefault(paletteRows(t, db)))

		storetest.CreateAtVersion(t, path, 14)

		// The rows past the sequence, in its order, and the colour of each.
		db = rawDB(t, path)
		written := columnsByID(t, db)
		var got []int64
		for id, row := range written {
			if seq, err := strconv.ParseInt(row["change_seq"], 10, 64); err != nil {
				t.Fatalf("change_seq of %d: %v", id, err)
			} else if seq > sequenceBefore && row["user_id"] == seed.UserID {
				got = append(got, id)
			}
		}
		slices.Sort(got)
		if !slices.Equal(got, changed) {
			t.Errorf("the migration wrote the categories %v, want %v", got, changed)
		}
		ids := seed.CategoryIDs
		for _, left := range []string{"Infra & DevOps", "Conteneurs & orchestration", "CI/CD", "Cloud", "Auto-hébergement", "Modèles", "Jeux vidéo"} {
			if slices.Contains(got, ids[left]) {
				t.Errorf("%q is written, its displayed colour does not change", left)
			}
		}
		if slices.Contains(got, 904) {
			t.Error("the tombstone 904 is written")
		}
		palette := []string{"Dev", "IA", "Maison & quotidien", "Voyages & sorties"}
		for _, root := range palette {
			if color := written[ids[root]]["color"]; color != startingColor(t, root) {
				t.Errorf("%q has the colour %s, want %s", root, color, startingColor(t, root))
			}
		}
		for _, table := range []string{"items", "content_types", "tags"} {
			var past int
			if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM `+table+` WHERE change_seq > ?`, sequenceBefore).Scan(&past); err != nil || past != 0 {
				t.Errorf("%d rows of %s past the sequence (%v), want none", past, table, err)
			}
		}

		// Once every migration is applied, a sync from that sequence answers them.
		st := startService(t, path)
		page, err := st.ReadSync(ctx, seed.UserID, store.SyncWindow{From: sequenceBefore, Limit: 500})
		if err != nil {
			t.Fatalf("ReadSync: %v", err)
		}
		answered := map[int64]store.SyncCategory{}
		for _, c := range page.Categories {
			answered[c.ID] = c
		}
		for _, id := range changed {
			if _, ok := answered[id]; !ok {
				t.Errorf("the sync does not answer category %d", id)
			}
		}
		for _, root := range palette {
			wantListed(t, answered, root, ids[root], startingColor(t, root), startingColor(t, root))
		}
		for _, other := range []int64{ids["Actu tech"], ids["Plantes"], 901, 902, 903, 906} {
			wantListed(t, answered, fmt.Sprint(other), other, "", paletteDefault)
		}
	})

	t.Run("The palette advances the sequence once per category it changes", func(t *testing.T) {
		seed, path := version13(t)
		db := rawDB(t, path)
		before, beforeCategories := dumpRows(t, db), columnsByID(t, db)
		changed := displayedDefault(paletteRows(t, db))
		epoch := storetest.DatabaseEpoch(t, path)
		start := time.Now().UTC().Truncate(time.Millisecond)

		storetest.CreateAtVersion(t, path, 14)

		end := time.Now().UTC()
		db = rawDB(t, path)
		// D4 on the fixture: the 21 of the first user (17 starting categories, 901, 902, 903,
		// 906) and the 3 of the second (905, 907, 908).
		if len(changed) != 24 {
			t.Fatalf("the fixture has %d categories displaying the default, want 24: %v", len(changed), changed)
		}
		if value, purged := sequenceRow(t, db); value != sequenceBefore+int64(len(changed)) || purged != purgedBefore {
			t.Errorf("sync_sequence = %d, purged_through %d; want %d, %d", value, purged, sequenceBefore+int64(len(changed)), purgedBefore)
		}
		if got := storetest.DatabaseEpoch(t, path); got != epoch {
			t.Errorf("epoch = %q, want %q unchanged", got, epoch)
		}

		colored := map[int64]string{907: startingColor(t, "Cuisine")}
		for _, root := range []string{"Dev", "IA", "Maison & quotidien", "Voyages & sorties"} {
			colored[seed.CategoryIDs[root]] = startingColor(t, root)
		}
		afterCategories := columnsByID(t, db)
		stamp := afterCategories[changed[0]]["updated_at"]
		if at, err := time.Parse(store.TimeLayout, stamp); err != nil || at.Before(start) || at.After(end) {
			t.Errorf("updated_at = %q (%v), want a date of %s between %s and %s", stamp, err, store.TimeLayout, start, end)
		}
		want := map[int64]map[string]string{}
		for id, row := range beforeCategories {
			want[id] = maps.Clone(row)
		}
		for i, id := range changed {
			want[id]["change_seq"] = fmt.Sprint(sequenceBefore + int64(i) + 1)
			want[id]["updated_at"] = stamp
		}
		for id, color := range colored {
			if !slices.Contains(changed, id) {
				t.Errorf("category %d is coloured but not in the changed set", id)
			}
			want[id]["color"] = color
		}
		if !maps.EqualFunc(want, afterCategories, maps.Equal) {
			for id := range afterCategories {
				if !maps.Equal(want[id], afterCategories[id]) {
					t.Errorf("category %d:\nwant %v\ngot  %v", id, want[id], afterCategories[id])
				}
			}
			if len(want) != len(afterCategories) {
				t.Errorf("%d categories, want %d", len(afterCategories), len(want))
			}
		}

		others := func(lines []string) []string {
			return slices.DeleteFunc(slices.Clone(lines), func(line string) bool {
				return strings.HasPrefix(line, "categories: ") || strings.HasPrefix(line, "sync_sequence: ")
			})
		}
		if after := dumpRows(t, db); !slices.Equal(others(before), others(after)) {
			t.Errorf("rows of other tables changed:\nbefore %v\nafter  %v", others(before), others(after))
		}
		if !slices.ContainsFunc(before, func(line string) bool { return strings.Contains(line, seed.OtherUserID) }) {
			t.Error("the dump holds no row of the second user")
		}
		if got := storetest.MigrationVersion(t, path); got != 14 {
			t.Errorf("version = %d, want 14", got)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("Another user's palette never comes", func(t *testing.T) {
		seed, path := version13(t)
		changed := displayedDefault(paletteRows(t, rawDB(t, path)))
		theirs := ofUser(t, rawDB(t, path), seed.OtherUserID, changed)
		mine := ofUser(t, rawDB(t, path), seed.UserID, changed)
		st := startService(t, path)
		for _, c := range []struct {
			userID        string
			want, foreign []int64
		}{
			{seed.UserID, mine, theirs},
			{seed.OtherUserID, theirs, mine},
		} {
			page, err := st.ReadSync(ctx, c.userID, store.SyncWindow{From: sequenceBefore, Limit: 500})
			if err != nil {
				t.Fatalf("ReadSync: %v", err)
			}
			var got []int64
			for _, category := range page.Categories {
				if slices.Contains(c.foreign, category.ID) {
					t.Errorf("user %s is answered category %d of the other user", c.userID, category.ID)
				}
				got = append(got, category.ID)
			}
			// What 00014 changed, and what 00016 advances: the categories that show an icon.
			want := slices.Clone(c.want)
			for id, listed := range listedByID(t, st, c.userID) {
				if listed.DisplayIcon() != store.DefaultCategoryIcon && !slices.Contains(want, id) {
					want = append(want, id)
				}
			}
			slices.Sort(got)
			slices.Sort(want)
			if !slices.Equal(got, want) {
				t.Errorf("user %s is answered %v, want %v", c.userID, got, want)
			}
		}
	})

	t.Run("A database without categories migrates without writing", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, 13)
		db := rawDB(t, path)
		if _, err := db.ExecContext(ctx, `INSERT INTO users (id, name, api_token_hash, created_at)
			VALUES ('01JB8Z6Q4M1X2Y3Z4A5B6C7DB9', 'utilisateur fictif', 'hash fictif', ?)`, startingSeededAt); err != nil {
			t.Fatalf("seed user: %v", err)
		}
		before, sequence := dumpRows(t, db), sequenceOf(t, db)

		db = upToDescriptions(t, path)
		if after := withoutTypeDescription(dumpRows(t, db)); !slices.Equal(before, after) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", before, after)
		}
		if got := sequenceOf(t, db); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged", got, sequence)
		}
		startService(t, path)
		if got := storetest.MigrationVersion(t, path); got != latestVersion {
			t.Errorf("version = %d, want %d", got, latestVersion)
		}
	})

	t.Run("an older binary opens a version 14 base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, 14)
		applied, err := store.MigrateFirstForTest(t, path, 13)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up with the first 13 migrations on a version-14 base = %v, %v; want nothing applied", applied, err)
		}
	})
}

// ofUser keeps the ids of ids that are categories of userID, in their order.
func ofUser(t *testing.T, db *sql.DB, userID string, ids []int64) []int64 {
	t.Helper()
	own := map[int64]bool{}
	for _, r := range paletteRows(t, db) {
		own[r.id] = r.userID == userID
	}
	return slices.DeleteFunc(slices.Clone(ids), func(id int64) bool { return !own[id] })
}

// colorText is the colour color points to, "" for nil.
func colorText(color *string) string {
	if color == nil {
		return ""
	}
	return *color
}

// textOrNil is nil for "", else a pointer to text.
func textOrNil(text string) *string {
	if text == "" {
		return nil
	}
	return &text
}

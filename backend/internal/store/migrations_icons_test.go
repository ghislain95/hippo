package store_test

import (
	"database/sql"
	"fmt"
	"maps"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/naming"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/changes/category-icons/specs: the scenarios of
// category-management and offline-sync on a database migrated from version 15 to
// 00016_category_icons.sql, one subtest per scenario, named after it.

// formerIcons is the icon of each category of the former starting tree: the table of
// docs/metier.md section 6, « Actu tech » with the icon of « Actus » (RG-130). It is written apart
// from the migration.
var formerIcons = map[string]string{
	"Dev": "code", "Java & Spring": "cup", "Bases de données": "database", "Front & mobile": "smartphone",
	"Architecture & pratiques": "layers",
	"IA":                       "sparkles", "Outils & agents": "magic_wand", "Modèles": "brain", "Usages au quotidien": "person",
	"Infra & DevOps": "server", "Conteneurs & orchestration": "package", "CI/CD": "cycle", "Cloud": "cloud",
	"Auto-hébergement": "hard_drive", "Actu tech": "newspaper",
	"Maison & quotidien": "house", "Ménage": "bubbles", "Bricolage": "hammer", "Astuces pratiques": "light_bulb",
	"Cuisine": "cutlery", "Plantes": "leaf", "Jeux vidéo": "game_controller", "Voyages & sorties": "airplane", "Lille": "map_pin",
}

// version15 is a version-15 base being edited as its users did before the update: the first user's
// former starting tree, seeded at startingSeededAt, its palette given by 00014, and the rows 901 to
// 905 of version11 (a root and its subcategory, a proposed root, a tombstone, the second user's own
// root). The second user was seeded at otherSeededAt.
type version15 struct {
	path        string
	owner, next string
	ids         map[string]int64
	db          *sql.DB
	seq         int64
}

func newVersion15(t *testing.T) *version15 {
	t.Helper()
	seed, path := version13Untouched(t)
	storetest.CreateAtVersion(t, path, 15)
	v := &version15{path: path, owner: seed.UserID, next: seed.OtherUserID, ids: seed.CategoryIDs, db: rawDB(t, path), seq: 1200}
	v.exec(t, `UPDATE users SET categories_seeded_at = ? WHERE id = ?`, otherSeededAt, v.next)
	return v
}

const editedAt = "2026-12-01T10:00:00.000Z"

func (v *version15) exec(t *testing.T, query string, args ...any) {
	t.Helper()
	if _, err := v.db.ExecContext(t.Context(), query, args...); err != nil {
		t.Fatalf("seed version 15: %v", err)
	}
}

// write runs an UPDATE of the category id, set being its assignments, with the dates of the sync.
func (v *version15) write(t *testing.T, id int64, set string, args ...any) {
	t.Helper()
	v.seq++
	v.exec(t, `UPDATE categories SET `+set+`, updated_at = ?, change_seq = ? WHERE id = ?`, append(args, editedAt, v.seq, id)...)
}

// add writes the category id of userID, created at createdAt, a root when parent is 0.
func (v *version15) add(t *testing.T, id int64, userID, name string, parent int64, status, createdAt string) int64 {
	t.Helper()
	v.seq++
	v.exec(t, `INSERT INTO categories (id, user_id, name, name_key, parent_id, status, created_at, updated_at, change_seq)
		VALUES (?, ?, ?, ?, NULLIF(?, 0), ?, ?, ?, ?)`, id, userID, name, naming.CategoryKey(name), parent, status, createdAt, createdAt, v.seq)
	return id
}

func (v *version15) move(t *testing.T, id, parent int64) {
	t.Helper()
	v.write(t, id, `parent_id = NULLIF(?, 0)`, parent)
}

func (v *version15) rename(t *testing.T, id int64, name string) {
	t.Helper()
	v.write(t, id, `name = ?, name_key = ?`, name, naming.CategoryKey(name))
}

// bury writes the tombstone of id, as the store does, merged into target unless it is 0.
func (v *version15) bury(t *testing.T, id, target int64) {
	t.Helper()
	v.write(t, id, `name = '', name_key = '', description = NULL, proposal_reason = NULL, color = NULL,
		merged_into_id = NULLIF(?, 0), deleted_at = ?`, target, editedAt)
}

// wantIcon checks the icon and the displayed icon of the category id in listed; icon "" wants none
// of its own.
func wantIcon(t *testing.T, listed map[int64]store.SyncCategory, what string, id int64, icon, display string) {
	t.Helper()
	c, ok := listed[id]
	if !ok {
		t.Errorf("%s (%d) is not listed", what, id)
		return
	}
	if got := colorText(c.Icon); got != icon || c.DisplayIcon() != display {
		t.Errorf("%s (%d): icon %q, display_icon %q; want %q, %q", what, id, got, c.DisplayIcon(), icon, display)
	}
}

func TestMigrationCategoryIcons(t *testing.T) {
	t.Parallel()
	ctx := t.Context()

	// Requirement « The starting categories carry their icon ».
	t.Run("An existing starting tree gets its icons", func(t *testing.T) {
		v := newVersion15(t)
		before := columnsByID(t, v.db)
		after := columnsByID(t, upToDescriptions(t, v.path))
		listed, final := listedByID(t, startService(t, v.path), v.owner), columnsByID(t, rawDB(t, v.path))
		if len(formerIcons) != 24 || len(v.ids) != 24 {
			t.Fatalf("%d icons, %d starting categories; want 24 each", len(formerIcons), len(v.ids))
		}
		for name, id := range v.ids {
			wantIcon(t, listed, name, id, formerIcons[name], formerIcons[name])
		}
		for _, other := range []int64{901, 902, 903} {
			wantIcon(t, listed, "a category of the user", other, "", "folder")
		}
		for id, row := range before {
			for _, column := range []string{"name", "name_key", "parent_id", "color", "description", "status", "created_at"} {
				if after[id][column] != row[column] {
					t.Errorf("%s of %d = %s, want %s unchanged", column, id, after[id][column], row[column])
				}
				if column != "description" && final[id][column] != row[column] { // given by *_analysis_subjects.sql
					t.Errorf("%s of %d = %s at last, want %s unchanged", column, id, final[id][column], row[column])
				}
			}
		}
	})

	t.Run("A starting category keeps its icon where the user moved it", func(t *testing.T) {
		v := newVersion15(t)
		tech := v.add(t, 910, v.owner, "Tech", 0, "active", editedAt)
		parents := map[string]int64{"Dev": tech, "IA": tech, "Infra & DevOps": tech, "Actu tech": tech, "Cloud": 0}
		for name, parent := range parents {
			v.move(t, v.ids[name], parent)
		}
		listed := listedByID(t, startService(t, v.path), v.owner)
		for name, parent := range parents {
			wantIcon(t, listed, name, v.ids[name], formerIcons[name], formerIcons[name])
			if got := listed[v.ids[name]].ParentID; (parent == 0) != (got == nil) || (got != nil && *got != parent) {
				t.Errorf("parent of %s = %v, want %d", name, got, parent)
			}
		}
		wantIcon(t, listed, "Tech", tech, "", "folder")
	})

	t.Run("A category created, renamed or proposed gets no icon of its own", func(t *testing.T) {
		v := newVersion15(t)
		v.rename(t, v.ids["Plantes"], "plantes")
		cloud := v.add(t, 910, v.owner, "Cloud", v.ids["Dev"], "active", editedAt)
		desserts := v.add(t, 911, v.owner, "Desserts", v.ids["Cuisine"], "active", editedAt)
		photo := v.add(t, 912, v.owner, "Photo", 0, "proposed", editedAt)
		// A starting name and the date of the seeding are not enough: the AI proposed this one.
		lille := v.add(t, 913, v.owner, "Lille", 0, "proposed", startingSeededAt)
		listed := listedByID(t, startService(t, v.path), v.owner)
		wantIcon(t, listed, "plantes", v.ids["Plantes"], "", "folder")
		wantIcon(t, listed, "Photo", photo, "", "folder")
		wantIcon(t, listed, "the proposed Lille", lille, "", "folder")
		wantIcon(t, listed, "the new Cloud", cloud, "", "code")
		wantIcon(t, listed, "Desserts", desserts, "", "cutlery")
		wantIcon(t, listed, "the starting Cloud", v.ids["Cloud"], "cloud", "cloud")
	})

	t.Run("A deleted or merged starting category gets no icon", func(t *testing.T) {
		v := newVersion15(t)
		// The tombstones keep their name here, as an older version wrote them: the date and the name
		// alone would give them an icon.
		v.write(t, v.ids["Jeux vidéo"], `merged_into_id = ?, deleted_at = ?`, v.ids["IA"], editedAt)
		v.write(t, v.ids["Lille"], `deleted_at = ?`, editedAt)
		listed := listedByID(t, startService(t, v.path), v.owner)
		rows := columnsByID(t, rawDB(t, v.path))
		for _, name := range []string{"Jeux vidéo", "Lille"} {
			if icon := rows[v.ids[name]]["icon"]; icon != "<nil>" {
				t.Errorf("the tombstone of %s has the icon %s", name, icon)
			}
			if _, ok := listed[v.ids[name]]; ok {
				t.Errorf("%s is listed", name)
			}
		}
	})

	t.Run("Every user's starting categories get their icon", func(t *testing.T) {
		v := newVersion15(t)
		cuisine := v.add(t, 910, v.next, "Cuisine", 0, "active", otherSeededAt)
		dev := v.add(t, 911, v.next, "Dev", 0, "active", startingSeededAt)
		st := startService(t, v.path)
		theirs, mine := listedByID(t, st, v.next), listedByID(t, st, v.owner)
		wantIcon(t, theirs, "the second user's Cuisine", cuisine, "cutlery", "cutlery")
		wantIcon(t, theirs, "the second user's Dev", dev, "", "folder")
		wantIcon(t, mine, "the first user's Dev", v.ids["Dev"], "code", "code")
		if ids := slices.Sorted(maps.Keys(theirs)); !slices.Equal(ids, []int64{905, cuisine, dev}) {
			t.Errorf("the second user lists %v, want their own root, Cuisine and Dev", ids)
		}
		for _, id := range []int64{905, cuisine, dev} {
			if _, ok := mine[id]; ok {
				t.Errorf("the first user lists %d, the second user's", id)
			}
		}
	})

	t.Run("The icons are given once", func(t *testing.T) {
		v := newVersion15(t)
		st, err := store.Open(ctx, v.path)
		if err != nil {
			t.Fatalf("Open: %v", err)
		}
		for name, edit := range map[string]store.CategoryEdit{"Cuisine": {Icon: cleared[string]()}, "Plantes": {Icon: set("tree")}} {
			if _, err := st.UpdateCategory(ctx, v.owner, v.ids[name], edit); err != nil {
				_ = st.Close() // the test fails already
				t.Fatalf("UpdateCategory %s: %v", name, err)
			}
		}
		if err := st.Close(); err != nil {
			t.Fatalf("Close: %v", err)
		}
		listed := listedByID(t, startService(t, v.path), v.owner)
		wantIcon(t, listed, "Cuisine", v.ids["Cuisine"], "", "folder")
		wantIcon(t, listed, "Plantes", v.ids["Plantes"], "tree", "tree")
		if got := storetest.MigrationVersion(t, v.path); got != latestVersion {
			t.Errorf("version = %d, want %d", got, latestVersion)
		}
	})

	// Requirement « A category whose displayed icon changes comes with it ».

	// buried are the starting categories edited deletes.
	buried := map[string]bool{"Jeux vidéo": true, "Lille": true}
	// edited is the base of the scenarios of the sync: « Desserts » created under « Cuisine », a root
	// « Tech » and a « Cloud » under it, « Jeux vidéo » merged, and « Lille » deleted under « Voyages &
	// sorties », which shows an icon: its tombstone must not be advanced with what is below it. It
	// returns the live categories of the first user that show an icon after the migration, by id.
	edited := func(t *testing.T) (*version15, []int64) {
		t.Helper()
		v := newVersion15(t)
		desserts := v.add(t, 910, v.owner, "Desserts", v.ids["Cuisine"], "active", editedAt)
		tech := v.add(t, 911, v.owner, "Tech", 0, "active", editedAt)
		v.add(t, 912, v.owner, "Cloud", tech, "active", editedAt)
		v.bury(t, v.ids["Jeux vidéo"], v.ids["IA"])
		v.bury(t, v.ids["Lille"], 0)
		shown := []int64{desserts}
		for name, id := range v.ids {
			if !buried[name] {
				shown = append(shown, id)
			}
		}
		slices.Sort(shown)
		return v, shown
	}

	t.Run("The starting icons come at the update", func(t *testing.T) {
		v, shown := edited(t)
		sequence, _ := sequenceRow(t, v.db)
		page, err := startService(t, v.path).ReadSync(ctx, v.owner, store.SyncWindow{From: sequence, Limit: 500})
		if err != nil {
			t.Fatalf("ReadSync: %v", err)
		}
		answered, got := map[int64]store.SyncCategory{}, []int64{}
		for _, c := range page.Categories {
			answered[c.ID], got = c, append(got, c.ID)
		}
		slices.Sort(got) // *_analysis_subjects.sql, run too, advances the sub-categories again
		if !slices.Equal(got, shown) {
			t.Errorf("the sync answers the categories %v, want %v", got, shown)
		}
		for name, id := range v.ids {
			if !buried[name] {
				wantIcon(t, answered, name, id, formerIcons[name], formerIcons[name])
			}
		}
		wantIcon(t, answered, "Desserts", 910, "", "cutlery")
		// The seven starting types come for their description, by *_analysis_subjects.sql.
		if len(page.Items)+len(page.Tags)+len(page.Tombstones) != 0 || len(page.ContentTypes) != 7 || page.More {
			t.Errorf("the sync answers %d items, %d types, %d tags, %d tombstones, more %t; want categories and the 7 types only",
				len(page.Items), len(page.ContentTypes), len(page.Tags), len(page.Tombstones), page.More)
		}
		for _, c := range page.ContentTypes {
			if c.Description == nil {
				t.Errorf("the type %s comes without its description", c.Key)
			}
		}
	})

	t.Run("The starting icons advance the sequence once per category", func(t *testing.T) {
		v, shown := edited(t)
		// Its id is between those of the first user: the order is that of the ids, across the users.
		theirs := v.add(t, 909, v.next, "Cuisine", 0, "active", otherSeededAt)
		changed := slices.Sorted(slices.Values(append(shown, theirs)))
		if len(changed) != 22+1+1 {
			t.Fatalf("%d categories to change, want the 22 live starting ones, Desserts and the second user's Cuisine", len(changed))
		}
		before, want := dumpRows(t, v.db), columnsByID(t, v.db)
		sequence, purged := sequenceRow(t, v.db)
		epoch := storetest.DatabaseEpoch(t, v.path)
		start := time.Now().UTC().Truncate(time.Millisecond)

		db := upToDescriptions(t, v.path)

		end := time.Now().UTC()
		if value, horizon := sequenceRow(t, db); value != sequence+int64(len(changed)) || horizon != purged {
			t.Errorf("sync_sequence = %d, purged_through %d; want %d, %d", value, horizon, sequence+int64(len(changed)), purged)
		}
		if got := storetest.DatabaseEpoch(t, v.path); got != epoch {
			t.Errorf("epoch = %q, want %q unchanged", got, epoch)
		}
		after := columnsByID(t, db)
		stamp := after[changed[0]]["updated_at"]
		if at, err := time.Parse(store.TimeLayout, stamp); err != nil || at.Before(start) || at.After(end) {
			t.Errorf("updated_at = %q (%v), want a date of %s between %s and %s", stamp, err, store.TimeLayout, start, end)
		}
		for id := range want {
			want[id]["icon"] = "<nil>"
			want[id]["position"] = "<nil>" // 00018_category_position.sql, run too
		}
		for name, id := range v.ids {
			if !buried[name] {
				want[id]["icon"] = formerIcons[name]
			}
		}
		want[theirs]["icon"] = "cutlery"
		for i, id := range changed {
			want[id]["change_seq"], want[id]["updated_at"] = fmt.Sprint(sequence+int64(i)+1), stamp
		}
		if len(after) != len(want) {
			t.Errorf("%d categories, want %d", len(after), len(want))
		}
		for id := range want {
			if !maps.Equal(want[id], after[id]) {
				t.Errorf("category %d:\nwant %v\ngot  %v", id, want[id], after[id])
			}
		}
		others := func(lines []string) []string {
			return slices.DeleteFunc(slices.Clone(lines), func(line string) bool {
				return strings.HasPrefix(line, "categories: ") || strings.HasPrefix(line, "sync_sequence: ")
			})
		}
		if lines := withoutNewColumns(dumpRows(t, db)); !slices.Equal(others(before), others(lines)) {
			t.Errorf("rows of other tables changed:\nbefore %v\nafter  %v", others(before), others(lines))
		}
		if got := storetest.IntegrityCheck(t, v.path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("The starting icons end on a loop of categories", func(t *testing.T) {
		v := newVersion15(t)
		loop := v.add(t, 910, v.owner, "Boucle", v.ids["Cuisine"], "active", editedAt)
		v.move(t, v.ids["Cuisine"], loop)
		sequence, _ := sequenceRow(t, v.db)
		page, err := startService(t, v.path).ReadSync(ctx, v.owner, store.SyncWindow{From: sequence, Limit: 500})
		if err != nil {
			t.Fatalf("ReadSync: %v", err)
		}
		times := map[int64]int{}
		for _, c := range page.Categories {
			times[c.ID]++
		}
		if len(page.Categories) != 25 || times[loop] != 1 || times[v.ids["Cuisine"]] != 1 {
			t.Errorf("%d categories answered, the loop %d and %d times; want 25, once each",
				len(page.Categories), times[loop], times[v.ids["Cuisine"]])
		}
	})

	t.Run("A database without categories gets its icons without writing", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, 15)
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
	})

	t.Run("an older binary opens a version 16 base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, 16)
		applied, err := store.MigrateFirstForTest(t, path, 15)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up with the first 15 migrations on a version-16 base = %v, %v; want nothing applied", applied, err)
		}
	})
}

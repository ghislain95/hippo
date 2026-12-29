package store_test

import (
	"database/sql"
	"fmt"
	"maps"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// subjectsVersion is the number of *_analysis_subjects.sql: the one place of this file to change
// when the migration is renumbered (with latestVersion, for the whole package).
const subjectsVersion = 35

// startingSubDescriptions is the description of each starting sub-category that had none before
// *_analysis_subjects.sql, by name, from the oracle of the starting tree.
func startingSubDescriptions(t *testing.T) map[string]string {
	t.Helper()
	described := map[string]bool{}
	for _, c := range formerTree {
		described[c.name] = c.description != ""
	}
	out := map[string]string{}
	for _, c := range startingTree {
		if had, former := described[c.name]; former && !had {
			out[c.name] = c.description
		}
	}
	if len(out) != 15 {
		t.Fatalf("%d starting sub-categories to describe, want 15", len(out))
	}
	return out
}

// beforeDescriptions is a base just before the migration, as its users left it: the first user's
// former starting tree and the rows of version15, no description written by a user.
func beforeDescriptions(t *testing.T) *version15 {
	t.Helper()
	v := newVersion15(t)
	storetest.CreateAtVersion(t, v.path, subjectsVersion-1)
	return v
}

// upToDescriptions migrates the database at path to the version before *_analysis_subjects.sql, and
// opens it: what a former migration writes, or leaves as it is, is read there, before this one
// describes the starting types and sub-categories and advances them again.
func upToDescriptions(t *testing.T, path string) *sql.DB {
	t.Helper()
	storetest.CreateAtVersion(t, path, subjectsVersion-1)
	return rawDB(t, path)
}

// describeType writes the description of the type key, with the dates of the sync.
func (v *version15) describeType(t *testing.T, key, description string) {
	t.Helper()
	v.seq++
	v.exec(t, `UPDATE content_types SET description = ?, updated_at = ?, change_seq = ? WHERE key = ?`, description, editedAt, v.seq, key)
}

// typeLines returns the dumped row of each content type, by key.
func typeLines(t *testing.T, lines []string) map[string]string {
	t.Helper()
	key := regexp.MustCompile(`^content_types: id=\d+, key=(\w+), `)
	out := map[string]string{}
	for _, line := range lines {
		if m := key.FindStringSubmatch(line); m != nil {
			out[m[1]] = line
		}
	}
	return out
}

// describedBy returns the description of each of categories by its name.
func describedBy(categories map[int64]store.SyncCategory) map[string]string {
	out := map[string]string{}
	for _, c := range categories {
		out[c.Name] = colorText(c.Description)
	}
	return out
}

// TestMigrationAnalysisSubjects follows the requirement « The starting descriptions reach the users
// who have none » of openspec/changes/analysis-prompt-13/specs/classification, one subtest per
// scenario, then checks the rest of the migration (design D7 and D8).
func TestMigrationAnalysisSubjects(t *testing.T) {
	t.Parallel()
	ctx := t.Context()

	t.Run("A starting sub-category without a description gets one", func(t *testing.T) {
		v := beforeDescriptions(t)
		moved := v.ids["CI/CD"]
		v.move(t, moved, v.ids["Dev"])
		sequence, _ := sequenceRow(t, v.db)

		st, err := store.Open(ctx, v.path) // the first start
		if err != nil {
			t.Fatalf("Open: %v", err)
		}
		if err := st.Close(); err != nil {
			t.Fatalf("Close: %v", err)
		}
		st = startService(t, v.path) // the second
		c := listedByID(t, st, v.owner)[moved]
		if want := startingSubDescriptions(t)["CI/CD"]; colorText(c.Description) != want || c.ParentID == nil || *c.ParentID != v.ids["Dev"] {
			t.Errorf("CI/CD is described %q under %v, want %q under Dev (%d)", colorText(c.Description), c.ParentID, want, v.ids["Dev"])
		}
		page, err := st.ReadSync(ctx, v.owner, store.SyncWindow{From: sequence, Limit: 500})
		if err != nil {
			t.Fatalf("ReadSync: %v", err)
		}
		times := map[int64]int{}
		for _, c := range page.Categories {
			times[c.ID]++
		}
		if times[moved] != 1 || len(page.Categories) != 15 || len(page.ContentTypes) != 7 ||
			len(page.Items)+len(page.Tags)+len(page.Tombstones) != 0 || page.More {
			t.Errorf("the sync gives CI/CD %d times, %d categories, %d types, %d items, %d tags, %d tombstones; want 1, 15, 7, nothing else",
				times[moved], len(page.Categories), len(page.ContentTypes), len(page.Items), len(page.Tags), len(page.Tombstones))
		}
	})

	t.Run("What the user wrote is kept", func(t *testing.T) {
		v := beforeDescriptions(t)
		v.write(t, v.ids["Cloud"], `description = ?`, "Mes nuages fictifs.")
		v.rename(t, v.ids["Ménage"], "Propreté")
		lille := v.add(t, 910, v.owner, "Lille", v.ids["Cuisine"], "active", editedAt)
		v.describeType(t, "tip", "Une astuce, dans mes mots.")
		before, types := columnsByID(t, v.db), typeLines(t, dumpRows(t, v.db))
		if !strings.Contains(types["tip"], "Une astuce, dans mes mots.") {
			t.Fatalf("the type tip is not described in the seed: %s", types["tip"])
		}

		startService(t, v.path)

		db := rawDB(t, v.path)
		after := columnsByID(t, db)
		for what, id := range map[string]int64{"Cloud": v.ids["Cloud"], "Propreté": v.ids["Ménage"], "the user's Lille": lille} {
			if !maps.Equal(before[id], after[id]) {
				t.Errorf("%s changed:\nwas %v\nis  %v", what, before[id], after[id])
			}
		}
		if got := typeLines(t, dumpRows(t, db))["tip"]; got != types["tip"] {
			t.Errorf("the type tip changed:\nwas %s\nis  %s", types["tip"], got)
		}
		if got := after[v.ids["Lille"]]["description"]; got != startingSubDescriptions(t)["Lille"] {
			t.Errorf("the starting Lille is described %q", got)
		}
	})

	t.Run("An updated tree and a new one say the same", func(t *testing.T) {
		v := beforeDescriptions(t)
		st := startService(t, v.path)
		newcomer := newStartingUser(t, st, "newcomer")
		updated, fresh := describedBy(listedByID(t, st, v.owner)), describedBy(listedByID(t, st, newcomer))
		for name, want := range startingSubDescriptions(t) {
			if updated[name] != want || fresh[name] != want {
				t.Errorf("%s is described %q for the user of before, %q for the new one; want %q", name, updated[name], fresh[name], want)
			}
		}
		for _, userID := range []string{v.owner, newcomer} {
			types, err := st.ListContentTypes(ctx, userID)
			if err != nil {
				t.Fatalf("ListContentTypes: %v", err)
			}
			described := map[string]string{}
			for _, ct := range types {
				if ct.Description != nil {
					described[ct.Key] = *ct.Description
				}
			}
			if !maps.Equal(described, startingTypeDescriptions) {
				t.Errorf("types described as %v, want %v", described, startingTypeDescriptions)
			}
		}
	})

	t.Run("the texts of the migration are those of metier.md, byte for byte", func(t *testing.T) {
		source := store.MigrationSQLForTest(t, fmt.Sprintf("%05d_analysis_subjects.sql", subjectsVersion))
		pair := regexp.MustCompile(`\('((?:[^']|'')*)', '((?:[^']|'')*)'\)`)
		for insert, want := range map[string]map[string]string{
			"INSERT INTO type_descriptions (key, description) VALUES":      startingTypeDescriptions,
			"INSERT INTO category_descriptions (name, description) VALUES": startingSubDescriptions(t),
		} {
			_, values, found := strings.Cut(source, insert)
			values, _, ended := strings.Cut(values, ";\n")
			if !found || !ended {
				t.Fatalf("the migration holds no %s … ;", insert)
			}
			got := map[string]string{}
			for _, m := range pair.FindAllStringSubmatch(values, -1) {
				got[strings.ReplaceAll(m[1], "''", "'")] = strings.ReplaceAll(m[2], "''", "'")
			}
			if !maps.Equal(got, want) {
				t.Errorf("%s\n%v\nwant\n%v", insert, got, want)
			}
		}
	})

	t.Run("a deleted type gets no description", func(t *testing.T) {
		v := beforeDescriptions(t)
		v.exec(t, `UPDATE content_types SET deleted_at = ? WHERE key = 'place'`, editedAt)
		before := typeLines(t, dumpRows(t, v.db))["place"]
		startService(t, v.path)
		types := typeLines(t, dumpRows(t, rawDB(t, v.path)))
		if types["place"] != before {
			t.Errorf("the deleted type changed:\nwas %s\nis  %s", before, types["place"])
		}
		if !strings.Contains(types["tip"], startingTypeDescriptions["tip"]) {
			t.Errorf("the type tip is not described: %s", types["tip"])
		}
	})

	t.Run("each row described advances the sequence once, and no other row changes", func(t *testing.T) {
		v := beforeDescriptions(t)
		// Its id is between those of the first user: the order is that of the ids, across the users.
		theirs := v.add(t, 909, v.next, "Cloud", 0, "active", otherSeededAt)
		// Neither the date of another user's seeding, nor a proposal, nor a tombstone gets one.
		v.add(t, 911, v.next, "Bricolage", 0, "active", startingSeededAt)
		v.add(t, 912, v.owner, "Ménage", 0, "proposed", startingSeededAt)
		v.write(t, v.ids["Lille"], `deleted_at = ?`, editedAt)
		if _, err := v.db.ExecContext(ctx, `UPDATE items SET category_id = ? WHERE user_id = ?`, v.ids["Cuisine"], v.owner); err != nil {
			t.Fatalf("file the items: %v", err)
		}
		descriptions := startingSubDescriptions(t)
		changed := []int64{theirs}
		for name := range descriptions {
			if name != "Lille" {
				changed = append(changed, v.ids[name])
			}
		}
		slices.Sort(changed)
		before, want := dumpRows(t, v.db), columnsByID(t, v.db)
		sequence, purged := sequenceRow(t, v.db)
		epoch := storetest.DatabaseEpoch(t, v.path)
		start := time.Now().UTC().Truncate(time.Millisecond)

		startService(t, v.path)

		end, db := time.Now().UTC(), rawDB(t, v.path)
		if value, horizon := sequenceRow(t, db); value != sequence+7+int64(len(changed)) || horizon != purged {
			t.Errorf("sync_sequence = %d, purged_through %d; want %d, %d", value, horizon, sequence+7+int64(len(changed)), purged)
		}
		if got := storetest.DatabaseEpoch(t, v.path); got != epoch {
			t.Errorf("epoch = %q, want %q unchanged", got, epoch)
		}
		after, afterLines := columnsByID(t, db), dumpRows(t, db)
		stamp := after[theirs]["updated_at"]
		if at, err := time.Parse(store.TimeLayout, stamp); err != nil || at.Before(start) || at.After(end) {
			t.Errorf("updated_at = %q (%v), want a date of %s between %s and %s", stamp, err, store.TimeLayout, start, end)
		}
		for i, id := range changed {
			want[id]["description"] = descriptions[want[id]["name"]]
			want[id]["change_seq"], want[id]["updated_at"] = fmt.Sprint(sequence+7+int64(i)+1), stamp
		}
		if len(after) != len(want) {
			t.Errorf("%d categories, want %d", len(after), len(want))
		}
		for id := range want {
			if !maps.Equal(want[id], after[id]) {
				t.Errorf("category %d:\nwant %v\ngot  %v", id, want[id], after[id])
			}
		}
		types := typeLines(t, afterLines)
		for i, key := range []string{"tech_article", "tutorial", "tip", "recipe", "place", "resource", "note"} {
			if !strings.Contains(types[key], fmt.Sprintf(", change_seq=%d, ", sequence+int64(i)+1)) ||
				!strings.HasSuffix(types[key], ", description="+startingTypeDescriptions[key]) {
				t.Errorf("type %s = %s, want its description and the change_seq %d", key, types[key], sequence+int64(i)+1)
			}
		}
		others := func(lines []string) []string {
			var starting []string
			for key, line := range typeLines(t, lines) {
				if startingTypeDescriptions[key] != "" {
					starting = append(starting, line)
				}
			}
			out := slices.DeleteFunc(slices.Clone(lines), func(line string) bool {
				return strings.HasPrefix(line, "categories: ") || strings.HasPrefix(line, "sync_sequence: ") ||
					slices.Contains(starting, line)
			})
			for i, line := range out {
				if strings.HasPrefix(line, "items: ") {
					out[i] = strings.TrimSuffix(line, ", web_question=<nil>, note_changed=0, related_analyzed_at=<nil>"+webColumns+noteColumns+titleColumn+passagesColumns)
				}
			}
			return out
		}
		if want, got := others(before), others(afterLines); !slices.Equal(want, got) {
			t.Errorf("rows of other tables changed:\nbefore %v\nafter  %v", want, got)
		}
		if got := tableNames(t, db); !slices.Contains(got, "item_subjects") || slices.ContainsFunc(got, func(name string) bool {
			return strings.Contains(name, "description") || strings.Contains(name, "described")
		}) {
			t.Errorf("tables %v, want item_subjects and no table of the migration left", got)
		}
		if got := storetest.IntegrityCheck(t, v.path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("a subject belongs to an item of its user, three at most, each once", func(t *testing.T) {
		seed, path := version12(t)
		db := store.MigrateOnlyForTest(t, path)
		const insert = `INSERT INTO item_subjects (item_id, user_id, position, name, normalized_name) VALUES (?, ?, ?, ?, ?)`
		for _, c := range []struct {
			what, userID string
			position     int
			name         string
			refusal      string // "" when accepted
		}{
			{"the item of another user", seed.OtherUserID, 1, "go", "FOREIGN KEY constraint failed"},
			{"a first subject", seed.UserID, 1, "go", ""},
			{"the same position", seed.UserID, 1, "docker", "UNIQUE constraint failed"},
			{"the same name", seed.UserID, 2, "go", "UNIQUE constraint failed"},
			{"a third subject", seed.UserID, 3, "docker", ""},
			{"a fourth position", seed.UserID, 4, "helm", "CHECK constraint failed"},
			{"a position of zero", seed.UserID, 0, "helm", "CHECK constraint failed"},
		} {
			_, err := db.ExecContext(ctx, insert, seed.ItemIDs[0], c.userID, c.position, c.name, c.name)
			if c.refusal == "" && err != nil || c.refusal != "" && (err == nil || !strings.Contains(err.Error(), c.refusal)) {
				t.Errorf("%s: %v, want %q", c.what, err, c.refusal)
			}
		}
	})

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, subjectsVersion)
		applied, err := store.MigrateFirstForTest(t, path, subjectsVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}

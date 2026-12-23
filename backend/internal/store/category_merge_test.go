package store_test

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file check what the API does not show of a merge (manage-categories design D6,
// D7): the order of the sequence values, the columns left alone, the redirections, two merges at
// once. The scenarios are in internal/httpapi.

// merge runs MergeCategory for the owner a minute after the previous write.
func (e *editEnv) merge(t *testing.T, id, targetID int64) (store.CategoryMerge, error) {
	t.Helper()
	e.clock.Advance(time.Minute)
	return e.st.MergeCategory(context.Background(), e.owner, id, targetID)
}

// mustMerge is merge, failing the test on an error or a merge already done.
func (e *editEnv) mustMerge(t *testing.T, id, targetID int64) store.CategoryMerge {
	t.Helper()
	merged, err := e.merge(t, id, targetID)
	if err != nil || merged.AlreadyMerged {
		t.Fatalf("MergeCategory = %+v, %v", merged, err)
	}
	return merged
}

// mustDelete deletes an empty category of the owner.
func (e *editEnv) mustDelete(t *testing.T, id int64) {
	t.Helper()
	if deleted, err := e.st.DeleteCategory(context.Background(), e.owner, id); err != nil || !deleted {
		t.Fatalf("DeleteCategory = %v, %v", deleted, err)
	}
}

// sub adds a subcategory of the owner's category root.
func (e *editEnv) sub(t *testing.T, root int64, name, status string) int64 {
	t.Helper()
	return storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: name, ParentID: &root, Status: status, Description: ptr("Description de " + name)})
}

// filed captures a link of the owner and gives it the category id.
func (e *editEnv) filed(t *testing.T, id int64) string {
	t.Helper()
	item := e.link(t, e.owner)
	e.mustEdit(t, item.ID, store.ItemEdit{CategoryID: set(id)})
	return item.ID
}

// redirections are the merged_into_id of the owner's categories that have one, by id.
func (e *editEnv) redirections(t *testing.T) map[int64]int64 {
	t.Helper()
	return store.CategoryRedirectionsForTest(t, e.st, e.owner)
}

// mergeTree is a source root, with a moved and two reunited subcategories (the second reunited
// with a subcategory of a lower id than the first's), and a proposed target; items in each, filed
// out of the order of the categories.
type mergeTree struct {
	source, moved, joinedA, joinedB, target, twinA, twinB int64
	items                                                 map[string]int64 // item id → its category before the merge
}

func (e *editEnv) mergeTree(t *testing.T) mergeTree {
	t.Helper()
	m := mergeTree{items: map[string]int64{}}
	m.target = storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{
		Name: "Cible fictive", Description: ptr("La cible."), Status: "proposed", ProposalReason: ptr("Raison de la cible"),
	})
	m.twinB, m.twinA = e.sub(t, m.target, "Bois", "proposed"), e.sub(t, m.target, "ACIER", "proposed")
	m.source = e.newCategories(t, "Source fictive")[0]
	storetest.SetCategoryColor(t, e.path, e.owner, m.source, ptr("#AA0000"))
	m.joinedA, m.moved, m.joinedB = e.sub(t, m.source, "Acier", "active"), e.sub(t, m.source, "Cuivre", "proposed"), e.sub(t, m.source, "bois", "active")
	for _, category := range []int64{m.joinedB, m.source, m.moved, m.joinedA, m.source, m.target} {
		m.items[e.filed(t, category)] = category
	}
	return m
}

// destination is the category an item of category is in after the merge.
func (m mergeTree) destination(category int64) int64 {
	switch category {
	case m.source:
		return m.target
	case m.joinedA:
		return m.twinA
	case m.joinedB:
		return m.twinB
	default:
		return category
	}
}

func TestMergeCategory(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("the rows are written in order, each with its own change_seq, the tombstones last", func(t *testing.T) {
		e := newEditEnv(t)
		m := e.mergeTree(t)
		sequence := store.SequenceForTest(t, e.st)
		merged := e.mustMerge(t, m.source, m.target)
		if merged.MovedItems != 4 || merged.MovedSubcategories != 1 || merged.MergedSubcategories != 2 {
			t.Errorf("merged = %+v, want 4 items, 1 subcategory moved, 2 merged", merged)
		}
		page, err := e.st.ReadSync(ctx, e.owner, store.SyncWindow{From: sequence, Limit: 1000})
		if err != nil {
			t.Fatal(err)
		}
		written := map[int64]string{}
		for _, c := range page.Categories {
			written[c.ChangeSeq] = fmt.Sprintf("category %d", c.ID)
		}
		for _, item := range page.Items {
			written[item.ChangeSeq] = "item " + item.ID
		}
		for _, row := range store.CategoryRowsForTest(t, e.st, e.owner) {
			if row.Deleted && row.ChangeSeq > sequence {
				written[row.ChangeSeq] = fmt.Sprintf("tombstone %d", row.ID)
			}
		}
		want := []string{
			fmt.Sprintf("category %d", m.target), fmt.Sprintf("category %d", m.twinA), fmt.Sprintf("category %d", m.twinB),
			fmt.Sprintf("category %d", m.moved),
		}
		var moved []string
		for id, category := range m.items {
			if m.destination(category) != category {
				moved = append(moved, "item "+id)
			}
		}
		slices.Sort(moved)
		want = append(want, moved...)
		want = append(want, fmt.Sprintf("tombstone %d", m.joinedA), fmt.Sprintf("tombstone %d", m.joinedB), fmt.Sprintf("tombstone %d", m.source))
		got := make([]string, 0, len(want))
		for seq := sequence + 1; seq <= store.SequenceForTest(t, e.st); seq++ {
			got = append(got, written[seq])
		}
		if !slices.Equal(got, want) {
			t.Errorf("written in the order\n%v\nwant\n%v", got, want)
		}
	})

	t.Run("the items move alone: no other column, no other table", func(t *testing.T) {
		e := newEditEnv(t)
		m := e.mergeTree(t)
		// An item with everything a merge must leave: pin, corrections, analysis, reading.
		for id := range m.items {
			e.mustEdit(t, id, store.ItemEdit{IsPinned: ptr(true), Annotations: set("Une annotation."), UserNote: set("Une note."), Tags: &[]string{"go"}})
			analysedAt := e.clock.Now()
			storetest.SetAnalysisState(t, e.path, e.owner, id, "analyzed", &analysedAt, 1)
		}
		before := mergeDump(t, e)
		state := store.SearchSegmentsForTest(t, e.st)
		e.mustMerge(t, m.source, m.target)
		if after := mergeDump(t, e); !slices.Equal(after, before) {
			t.Errorf("the merge changed more than the categories of the items:\nbefore %v\nafter  %v", before, after)
		}
		if after := store.SearchSegmentsForTest(t, e.st); after != state {
			t.Errorf("the search index was written: %d segments → %d", state, after)
		}
		date := e.clock.Now()
		for id, category := range m.items {
			item := e.item(t, e.owner, id)
			if item.CategoryID == nil || *item.CategoryID != m.destination(category) {
				t.Errorf("item of %d is in %v, want %d", category, item.CategoryID, m.destination(category))
			}
			if moved := m.destination(category) != category; item.UpdatedAt.Equal(date) != moved {
				t.Errorf("item of %d: updated_at %v, moved %v", category, item.UpdatedAt, moved)
			}
		}
	})

	t.Run("the target keeps its content, the moved subcategory too", func(t *testing.T) {
		e := newEditEnv(t)
		m := e.mergeTree(t)
		storetest.SetCategoryColor(t, e.path, e.owner, m.target, ptr("#3A7D44"))
		rows := map[int64]store.CategoryRowForTest{}
		for _, id := range []int64{m.target, m.twinA, m.twinB, m.moved} {
			rows[id] = e.categoryRow(t, id)
		}
		merged := e.mustMerge(t, m.source, m.target)
		date := e.clock.Now().UTC().Format(store.TimeLayout)
		for id, want := range rows {
			got := e.categoryRow(t, id)
			want.ChangeSeq, want.UpdatedAt = got.ChangeSeq, date
			if id == m.moved {
				want.ParentID = &m.target
			} else {
				want.Status = "active" // each joined by an active one
			}
			if !reflect.DeepEqual(got, want) {
				t.Errorf("category = %+v, want %+v", got, want)
			}
		}
		if merged.Target.ID != m.target || merged.Target.Name != "Cible fictive" || merged.Target.ItemCount != len(m.items) ||
			*merged.Target.Color != "#3A7D44" || merged.Target.Status != "active" {
			t.Errorf("target = %+v", merged.Target)
		}
		e.wantKeys(t)
	})

	t.Run("the tombstones hold no content and say where their category went", func(t *testing.T) {
		e := newEditEnv(t)
		m := e.mergeTree(t)
		e.mustMerge(t, m.source, m.target)
		date := e.clock.Now().UTC().Format(store.TimeLayout)
		parents := map[int64]*int64{m.source: nil, m.joinedA: &m.source, m.joinedB: &m.source}
		keys, nulls := store.CategoryKeysForTest(t, e.st, e.owner)
		for id, parent := range parents {
			row := e.categoryRow(t, id)
			if !row.Deleted || row.Name != "" || row.Description != nil || row.ProposalReason != nil || row.Color != nil ||
				row.UpdatedAt != date || keys[id] != "" || nulls != 0 || !reflect.DeepEqual(row.ParentID, parent) {
				t.Errorf("tombstone = %+v, key %q; want no content, its parent kept", row, keys[id])
			}
		}
		want := map[int64]int64{m.source: m.target, m.joinedA: m.twinA, m.joinedB: m.twinB}
		if got := e.redirections(t); !reflect.DeepEqual(got, want) {
			t.Errorf("redirections = %v, want %v", got, want)
		}
		// A later merge of the target adds its own redirection and leaves the others.
		dev := e.categoryID(t, "Dev")
		e.mustMerge(t, m.target, dev)
		want[m.target] = dev
		if got := e.redirections(t); !reflect.DeepEqual(got, want) {
			t.Errorf("redirections = %v, want %v", got, want)
		}
	})

	t.Run("a target already active is not written", func(t *testing.T) {
		e := newEditEnv(t)
		cuisine, plantes := e.categoryID(t, "Cuisine"), e.categoryID(t, "Plantes")
		e.filed(t, cuisine)
		before := e.categoryRow(t, plantes)
		sequence := store.SequenceForTest(t, e.st)
		merged := e.mustMerge(t, cuisine, plantes)
		if after := e.categoryRow(t, plantes); !reflect.DeepEqual(after, before) || merged.Target.ItemCount != 1 {
			t.Errorf("target = %+v, want %+v unchanged; answered with %d items", after, before, merged.Target.ItemCount)
		}
		if got := store.SequenceForTest(t, e.st); got != sequence+2 {
			t.Errorf("sequence %d → %d, want the item and the tombstone", sequence, got)
		}
	})

	t.Run("a proposal joining a proposal activates nothing, nor does an active one activate elsewhere", func(t *testing.T) {
		e := newEditEnv(t)
		source := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Source", Status: "proposed"})
		root := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Racine", Status: "proposed"})
		target := e.sub(t, root, "Cible", "proposed")
		e.mustMerge(t, source, target)
		cuisine := e.categoryID(t, "Cuisine")
		if e.categoryRow(t, target).Status != "proposed" || e.categoryRow(t, root).Status != "proposed" {
			t.Error("a proposal activated its target")
		}
		rootBefore := e.categoryRow(t, root)
		e.mustMerge(t, cuisine, target)
		if e.categoryRow(t, target).Status != "active" || !reflect.DeepEqual(e.categoryRow(t, root), rootBefore) {
			t.Error("want the target active and its root unchanged")
		}
	})

	t.Run("deleted rows and another user's are left alone", func(t *testing.T) {
		e := newEditEnv(t)
		source, target := e.categoryID(t, "Cuisine"), e.categoryID(t, "Plantes")
		gone, theirs := e.filed(t, source), e.link(t, e.other)
		storetest.DeleteItem(t, e.path, e.owner, gone) // a tombstone that keeps its category
		storetest.SetItemCategory(t, e.path, e.other, theirs.ID, &source)
		deletedSub, deletedTwin := e.sub(t, source, "Outils", "active"), e.sub(t, target, "Outils", "active")
		storetest.DeleteCategory(t, e.path, e.owner, deletedSub)
		storetest.DeleteCategory(t, e.path, e.owner, deletedTwin)
		sub := e.sub(t, source, "Outils", "active") // matches no live subcategory of the target
		rows := map[int64]store.CategoryRowForTest{deletedSub: e.categoryRow(t, deletedSub), deletedTwin: e.categoryRow(t, deletedTwin)}
		goneBefore := store.TombstoneColumnsForTest(t, e.st, e.owner, gone)
		theirsBefore := e.item(t, e.other, theirs.ID)

		merged := e.mustMerge(t, source, target)
		if merged.MovedItems != 0 || merged.MovedSubcategories != 1 || merged.MergedSubcategories != 0 {
			t.Errorf("merged = %+v, want one subcategory moved only", merged)
		}
		if row := e.categoryRow(t, sub); row.Deleted || row.ParentID == nil || *row.ParentID != target {
			t.Errorf("subcategory = %+v, want under the target", row)
		}
		for id, want := range rows {
			if got := e.categoryRow(t, id); !reflect.DeepEqual(got, want) {
				t.Errorf("deleted category = %+v, want %+v unchanged", got, want)
			}
		}
		if after := store.TombstoneColumnsForTest(t, e.st, e.owner, gone); !reflect.DeepEqual(after, goneBefore) {
			t.Errorf("the deleted item changed: %v → %v", goneBefore, after)
		}
		if after := e.item(t, e.other, theirs.ID); !reflect.DeepEqual(after, theirsBefore) {
			t.Errorf("another user's item changed: %+v → %+v", theirsBefore, after)
		}
	})

	t.Run("a subcategory merged into its own root", func(t *testing.T) {
		e := newEditEnv(t)
		cloud, infra := e.categoryID(t, "Cloud"), e.categoryID(t, "Infra & DevOps")
		id := e.filed(t, cloud)
		e.mustMerge(t, cloud, infra)
		if item := e.item(t, e.owner, id); item.CategoryID == nil || *item.CategoryID != infra {
			t.Errorf("item in %v, want in the root", item.CategoryID)
		}
	})

	t.Run("a merge on three levels is written in the order of the plan, then purged whole", func(t *testing.T) {
		e := newEditEnv(t)
		target := e.newCategories(t, "Cible fictive")[0]
		tools := e.sub(t, target, "Outils", "proposed")
		tests := e.sub(t, tools, "Tests", "proposed")
		source := e.newCategories(t, "Source fictive")[0]
		storetest.SetCategoryColor(t, e.path, e.owner, source, ptr("#AA0000"))
		theirTools := e.sub(t, source, "outils", "active")
		theirTests := e.sub(t, theirTools, "TESTS", "active")
		moved := e.sub(t, theirTools, "Retouche", "active") // inherits the colour of the source
		below := e.sub(t, moved, "Filtres", "active")
		items := []string{e.filed(t, theirTests), e.filed(t, source), e.filed(t, below)}
		sequence := store.SequenceForTest(t, e.st)

		merged := e.mustMerge(t, source, target)
		if merged.MovedItems != 2 || merged.MovedSubcategories != 1 || merged.MergedSubcategories != 2 {
			t.Errorf("merged = %+v, want 2 items, 1 subcategory moved, 2 merged, at every level", merged)
		}
		// Each row has the next value of the sequence: nothing else advanced it, the released name
		// included.
		rows := []int64{tools, tests, moved, below}
		for i, id := range rows {
			if got := e.categoryRow(t, id).ChangeSeq; got != sequence+1+int64(i) {
				t.Errorf("category %d has change_seq %d, want %d", id, got, sequence+1+int64(i))
			}
		}
		for i, id := range items[:2] {
			if got := e.item(t, e.owner, id).ChangeSeq; got != sequence+5+int64(i) {
				t.Errorf("item %d has change_seq %d, want %d", i, got, sequence+5+int64(i))
			}
		}
		for i, id := range []int64{theirTests, theirTools, source} {
			if row := e.categoryRow(t, id); !row.Deleted || row.ChangeSeq != sequence+7+int64(i) {
				t.Errorf("category = %+v, want a tombstone of change_seq %d", row, sequence+7+int64(i))
			}
		}
		if got := store.SequenceForTest(t, e.st); got != sequence+9 {
			t.Errorf("sequence = %d, want %d", got, sequence+9)
		}
		e.wantKeys(t)
		want := map[int64]int64{source: target, theirTools: tools, theirTests: tests}
		if got := e.redirections(t); !reflect.DeepEqual(got, want) {
			t.Errorf("redirections = %v, want %v", got, want)
		}

		e.clock.Advance(31 * 24 * time.Hour)
		counts, err := e.st.PurgeTombstones(ctx, e.clock.Now().Add(-store.TombstoneRetention))
		if err != nil || counts.Categories != 3 {
			t.Errorf("PurgeTombstones = %+v, %v; want the three tombstones of the merge", counts, err)
		}
	})

	t.Run("a refusal writes nothing", func(t *testing.T) {
		e := newEditEnv(t)
		cuisine, dev, java := e.categoryID(t, "Cuisine"), e.categoryID(t, "Dev"), e.categoryID(t, "Java & Spring")
		boot := e.sub(t, java, "Spring Boot", "active")
		gone, withProposal := e.newCategories(t, "Supprimée")[0], e.newCategories(t, "Photo")[0]
		e.mustDelete(t, gone)
		film := e.sub(t, withProposal, "Argentique", "proposed")
		others, err := e.st.Categories(ctx, e.other)
		if err != nil {
			t.Fatal(err)
		}
		for _, c := range []struct {
			what     string
			userID   string
			id, into int64
			want     error
		}{
			{"itself", e.owner, cuisine, cuisine, store.ErrInvalidMergeTarget},
			{"its own subcategory", e.owner, dev, java, store.ErrInvalidMergeTarget},
			{"an unknown target", e.owner, cuisine, 999999, store.ErrUnknownCategory},
			{"a deleted target", e.owner, cuisine, gone, store.ErrUnknownCategory},
			{"another user's target", e.owner, cuisine, others[0].ID, store.ErrUnknownCategory},
			{"a category two levels below", e.owner, dev, boot, store.ErrInvalidMergeTarget},
			{"a proposal below", e.owner, withProposal, film, store.ErrInvalidMergeTarget},
			{"an unknown category", e.owner, 999999, cuisine, store.ErrNotFound},
			{"an unknown category into itself", e.owner, 999999, 999999, store.ErrNotFound},
			{"a deleted category", e.owner, gone, cuisine, store.ErrNotFound},
			{"another user's category", e.owner, others[0].ID, cuisine, store.ErrNotFound},
			{"another user's both", e.other, cuisine, dev, store.ErrNotFound},
		} {
			t.Run(c.what, func(t *testing.T) {
				e.wantUnwritten(t, c.want, func() error { _, err := e.st.MergeCategory(ctx, c.userID, c.id, c.into); return err })
			})
		}
	})

	t.Run("a merge sent again writes nothing", func(t *testing.T) {
		e := newEditEnv(t)
		ids := e.newCategories(t, "Une fictive", "Deux fictive", "Trois fictive", "Quatre fictive")
		e.mustMerge(t, ids[0], ids[1])
		again := func(id, target int64, want error) {
			t.Helper()
			e.wantUnwritten(t, want, func() error {
				merged, err := e.merge(t, id, target)
				if err == nil && (!merged.AlreadyMerged || merged.Target.ID != target) {
					t.Errorf("merged = %+v, want already merged into %d", merged, target)
				}
				return err
			})
		}
		again(ids[0], ids[1], nil)
		again(ids[0], ids[0], store.ErrNotFound)
		again(ids[0], ids[2], store.ErrNotFound)
		e.mustMerge(t, ids[1], ids[2])
		again(ids[0], ids[2], nil)
		again(ids[0], ids[1], store.ErrNotFound)
		e.wantUnwritten(t, store.ErrNotFound, func() error { _, err := e.st.MergeCategory(ctx, e.other, ids[0], ids[2]); return err })
		e.mustDelete(t, ids[2])
		again(ids[0], ids[2], store.ErrNotFound)
	})

	t.Run("an item that cannot be written rolls everything back", func(t *testing.T) {
		e := newEditEnv(t)
		m := e.mergeTree(t)
		var last string
		for id, category := range m.items {
			if m.destination(category) != category && id > last {
				last = id
			}
		}
		storetest.RefuseItemWrites(t, e.path, e.owner, last, "")
		sequence, rows := store.SequenceForTest(t, e.st), storetest.CategoryRows(t, e.path)
		if _, err := e.merge(t, m.source, m.target); err == nil {
			t.Fatal("MergeCategory succeeded")
		}
		if store.SequenceForTest(t, e.st) != sequence || !slices.Equal(storetest.CategoryRows(t, e.path), rows) {
			t.Error("the categories or the sequence changed")
		}
		for id, category := range m.items {
			if item := e.item(t, e.owner, id); item.CategoryID == nil || *item.CategoryID != category {
				t.Errorf("item in %v, want %d", item.CategoryID, category)
			}
		}
	})

	t.Run("a name the unique index refuses rolls everything back, its message without the name", func(t *testing.T) {
		e := newEditEnv(t)
		source, target := e.categoryID(t, "Cuisine"), e.categoryID(t, "Plantes")
		e.sub(t, source, "Photo", "active")
		storetest.RivalCategory(t, e.path, e.owner, "Photo")
		sequence, rows := store.SequenceForTest(t, e.st), storetest.CategoryRows(t, e.path)
		_, err := e.merge(t, source, target)
		if err == nil || errors.Is(err, store.ErrNameTaken) || strings.Contains(strings.ToLower(err.Error()), "photo") {
			t.Errorf("err = %v, want a failure that quotes no name", err)
		}
		if store.SequenceForTest(t, e.st) != sequence || !slices.Equal(storetest.CategoryRows(t, e.path), rows) {
			t.Error("the categories or the sequence changed")
		}
	})

	t.Run("two merges of one category at once: one is done", func(t *testing.T) {
		e := newEditEnv(t)
		source := e.newCategories(t, "Source")[0]
		targets := e.newCategories(t, "Cible A", "Cible B")
		item := e.filed(t, source)
		run := func(into [2]int64) (done []store.CategoryMerge, errs []error) {
			var wg sync.WaitGroup
			results, failures := make([]store.CategoryMerge, 2), make([]error, 2)
			for i, target := range into {
				wg.Go(func() { results[i], failures[i] = e.st.MergeCategory(ctx, e.owner, source, target) })
			}
			wg.Wait()
			for i := range into {
				if failures[i] != nil {
					errs = append(errs, failures[i])
				} else {
					done = append(done, results[i])
				}
			}
			return done, errs
		}
		done, errs := run([2]int64{targets[0], targets[1]})
		if len(done) != 1 || len(errs) != 1 || !errors.Is(errs[0], store.ErrNotFound) || done[0].AlreadyMerged {
			t.Fatalf("done %+v, errors %v; want one merge and one not found", done, errs)
		}
		winner := done[0].Target.ID
		if got := e.item(t, e.owner, item); *got.CategoryID != winner {
			t.Errorf("item in %d, want in %d", *got.CategoryID, winner)
		}
		// The same merge twice at once: the second is a replay.
		source = e.newCategories(t, "Autre source")[0]
		done, errs = run([2]int64{winner, winner})
		if len(errs) != 0 || len(done) != 2 || done[0].AlreadyMerged == done[1].AlreadyMerged {
			t.Errorf("done %+v, errors %v; want one merge and its replay", done, errs)
		}
	})
}

// mergeDump is every row of the database a merge must leave alone: each table but the categories
// and the sequence, the items without the three columns a merge writes.
func mergeDump(t *testing.T, e *editEnv) []string {
	t.Helper()
	var lines []string
	for _, line := range dumpRows(t, rawDB(t, e.path)) {
		if strings.HasPrefix(line, "categories: ") || strings.HasPrefix(line, "sync_sequence: ") {
			continue
		}
		if strings.HasPrefix(line, "items: ") {
			cells := slices.DeleteFunc(strings.Split(line, ", "), func(cell string) bool {
				return strings.HasPrefix(cell, "category_id=") || strings.HasPrefix(cell, "updated_at=") || strings.HasPrefix(cell, "change_seq=")
			})
			line = strings.Join(cells, ", ")
		}
		lines = append(lines, line)
	}
	if len(lines) < 10 {
		t.Fatalf("%d lines dumped: the test would prove nothing", len(lines))
	}
	return lines
}

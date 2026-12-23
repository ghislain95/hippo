package store

import (
	"errors"
	"slices"
	"testing"
)

// TestFilingAfter is the rule of what an edit leaves of the categories of an item
// (secondary-categories design D2, RG-50, ADR-0052). 1 is the main category unless said, 2 to 4 the
// others.
func TestFilingAfter(t *testing.T) {
	t.Parallel()
	id := func(id int64) *int64 { return &id }
	sent := func(main *int64) Change[int64] { return Change[int64]{Set: true, Value: main} }
	ids := func(ids ...int64) *[]int64 { return &ids }
	none := &[]int64{}
	var kept Change[int64]

	for _, c := range []struct {
		name          string
		currentMain   *int64
		currentOthers []int64
		main          Change[int64]
		others        *[]int64
		wantMain      *int64
		wantOthers    []int64
		wantErr       error
	}{
		{"nothing sent", id(1), []int64{2, 3}, kept, nil, id(1), []int64{2, 3}, nil},
		{"nothing sent, in À trier", nil, nil, kept, nil, nil, nil, nil},
		{"others given", id(1), nil, kept, ids(3, 2), id(1), []int64{2, 3}, nil},
		{"others replaced, not added", id(1), []int64{2, 3}, kept, ids(4), id(1), []int64{4}, nil},
		{"others sent twice, and the main one among them", id(1), nil, kept, ids(3, 1, 2, 3), id(1), []int64{2, 3}, nil},
		{"only the main one among the others", id(1), []int64{2}, kept, ids(1), id(1), nil, nil},
		{"others removed", id(1), []int64{2, 3}, kept, none, id(1), nil, nil},
		{"a new main one keeps the others", id(1), []int64{2, 3}, sent(id(4)), nil, id(4), []int64{2, 3}, nil},
		{"a new main one, the former one not kept", id(1), nil, sent(id(2)), nil, id(2), nil, nil},
		{"one of the others becomes the main one", id(1), []int64{2, 3}, sent(id(2)), nil, id(2), []int64{3}, nil},
		{"both exchanged", id(1), []int64{2}, sent(id(2)), ids(1), id(2), []int64{1}, nil},
		{"both sent, the new main one among the others", id(1), []int64{2}, sent(id(2)), ids(1, 2), id(2), []int64{1}, nil},
		{"both given from À trier", nil, nil, sent(id(1)), ids(2), id(1), []int64{2}, nil},
		{"À trier leaves the others", id(1), []int64{2, 3}, sent(nil), nil, nil, nil, nil},
		{"À trier with no other", id(1), []int64{2, 3}, sent(nil), none, nil, nil, nil},
		{"À trier with others", id(1), []int64{2}, sent(nil), ids(2), nil, nil, ErrNoMainCategory},
		{"others in À trier", nil, nil, kept, ids(2), nil, nil, ErrNoMainCategory},
		{"no other in À trier", nil, nil, kept, none, nil, nil, nil},
	} {
		t.Run(c.name, func(t *testing.T) {
			current := newFiling(c.currentMain, c.currentOthers)
			got, err := current.after(c.main, c.others)
			if !errors.Is(err, c.wantErr) {
				t.Fatalf("err = %v, want %v", err, c.wantErr)
			}
			if err != nil {
				return
			}
			if !equalPtr(got.main, c.wantMain) || !slices.Equal(got.others, c.wantOthers) {
				t.Errorf("filing = %+v, want %v and %v", got, c.wantMain, c.wantOthers)
			}
			if same := got.equal(current); same != (equalPtr(c.currentMain, c.wantMain) && slices.Equal(c.currentOthers, c.wantOthers)) {
				t.Errorf("equal to the current one = %t", same)
			}
		})
	}
}

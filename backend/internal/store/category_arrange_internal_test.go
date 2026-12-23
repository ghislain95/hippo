package store

import (
	"database/sql"
	"errors"
	"testing"
)

// The plan of an arrangement refuses a name taken by itself, before any write: through the API, the
// unique index categories_user_parent_name would give the same answer and hide a missing check
// (category-order design D3).
func TestPlanArrangementNameTaken(t *testing.T) {
	t.Parallel()
	under := func(parent int64) sql.Null[int64] { return sql.Null[int64]{V: parent, Valid: true} }
	// Two roots, each holding a category of the same normalised name.
	tree := newCategoryTree(map[int64]categoryRow{
		1: {id: 1, nameKey: "dev"},
		2: {id: 2, nameKey: "maison"},
		3: {id: 3, nameKey: "outils", parentID: under(1)},
		4: {id: 4, nameKey: "outils", parentID: under(2)},
	})
	one, two := int64(1), int64(2)
	for _, c := range []struct {
		name  string
		moves []CategoryMove
		want  error
	}{
		{"a category joins one of the same name", []CategoryMove{{ID: 3, ParentID: &two}}, ErrNameTaken},
		{"two categories of the same name become roots", []CategoryMove{{ID: 3}, {ID: 4}}, ErrNameTaken},
		{"two names are swapped", []CategoryMove{{ID: 3, ParentID: &two}, {ID: 4, ParentID: &one}}, nil},
	} {
		t.Run(c.name, func(t *testing.T) {
			if _, err := planArrangement(tree, CategoryArrangement{Moves: c.moves}); !errors.Is(err, c.want) {
				t.Errorf("planArrangement = %v, want %v", err, c.want)
			}
		})
	}
}

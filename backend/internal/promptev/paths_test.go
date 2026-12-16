package promptev_test

import (
	"maps"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/promptev"
	"github.com/ghislain95/hippo/backend/internal/store"
)

func TestCategoryPaths(t *testing.T) {
	t.Parallel()
	under := func(id int64) *int64 { return &id }
	for _, c := range []struct {
		name       string
		categories []store.Category
		want       map[int64]string
	}{
		{
			"three levels, whatever the order of the ids",
			[]store.Category{{ID: 1, Name: "Dev", ParentID: under(3)}, {ID: 2, Name: "Java & Spring", ParentID: under(1)}, {ID: 3, Name: "Tech"}},
			map[int64]string{1: "Tech › Dev", 2: "Tech › Dev › Java & Spring", 3: "Tech"},
		},
		{
			"a loop ends, each category named once",
			[]store.Category{{ID: 1, Name: "Une", ParentID: under(2)}, {ID: 2, Name: "Deux", ParentID: under(1)}},
			map[int64]string{1: "Deux › Une", 2: "Une › Deux"},
		},
	} {
		t.Run(c.name, func(t *testing.T) {
			if got := promptev.CategoryPaths(c.categories); !maps.Equal(got, c.want) {
				t.Errorf("paths = %v, want %v", got, c.want)
			}
		})
	}
}

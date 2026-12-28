package review

import (
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

func TestNextCelebration(t *testing.T) {
	const name, another = "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E", "01JB8Z6Q4M1X2Y3Z4A5B6C7D8F"
	for _, c := range []struct {
		name  string
		last  *store.Celebration
		filed int
		want  store.Celebration
	}{
		{"99 items reach no hundred", &store.Celebration{}, 99, store.Celebration{}},
		{"the hundredth item", &store.Celebration{}, 100, store.Celebration{Hundred: 100, Completion: name}},
		{"from 99 to 104 in a night", &store.Celebration{}, 104, store.Celebration{Hundred: 100, Completion: name}},
		{"several hundreds at once give the highest", &store.Celebration{}, 250, store.Celebration{Hundred: 200, Completion: name}},
		{"the next hundred", &store.Celebration{Hundred: 100, Completion: another}, 200, store.Celebration{Hundred: 200, Completion: name}},
		{"the next hundred, for the completion of the last one", &store.Celebration{Hundred: 100, Completion: name}, 200, store.Celebration{Hundred: 200, Completion: name}},
		{"a hundred answered to another completion", &store.Celebration{Hundred: 100, Completion: another}, 104, store.Celebration{Hundred: 100, Completion: another}},
		{"a hundred answered to this completion", &store.Celebration{Hundred: 100, Completion: name}, 104, store.Celebration{Hundred: 100, Completion: name}},
		{"a hundred answered to nobody", &store.Celebration{Hundred: 100}, 104, store.Celebration{Hundred: 100}},
		{"a greater one, items deleted since", &store.Celebration{Hundred: 300, Completion: another}, 104, store.Celebration{Hundred: 300, Completion: another}},
		{"unreadable, a hundred reached", nil, 104, store.Celebration{Hundred: 100}},
		{"unreadable, before a first hundred", nil, 99, store.Celebration{}},
	} {
		t.Run(c.name, func(t *testing.T) {
			if got := nextCelebration(c.last, c.filed, name); got != c.want {
				t.Errorf("nextCelebration = %+v, want %+v", got, c.want)
			}
		})
	}
}

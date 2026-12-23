package store_test

import (
	"context"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestTitleWithdrawn checks which items make a request be built again: any that may not leave, or that
// is not the user's (RG-12, RG-90, analysis-prompt-13 design D2).
func TestTitleWithdrawn(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	e := newResultsEnv(t)
	owner, other := e.users[0], e.users[1]
	_, ids := e.submitted(t, owner, 3)
	_, others := e.submitted(t, other, 1)
	if _, err := e.st.SetPrivate(ctx, owner, ids[1], true); err != nil {
		t.Fatalf("SetPrivate: %v", err)
	}
	storetest.DeleteItem(t, e.path, owner, ids[2])

	for _, tt := range []struct {
		name string
		ids  []string
		want bool
	}{
		{"no title shown", nil, false},
		{"a public item", ids[:1], false},
		{"a private item among them", ids[:2], true},
		{"a deleted item", ids[2:], true},
		{"another user's item", []string{ids[0], others[0]}, true},
		{"an item purged since", []string{"01JD0000000000000000000000"}, true},
	} {
		t.Run(tt.name, func(t *testing.T) {
			if got, err := e.st.TitleWithdrawn(ctx, owner, tt.ids); err != nil || got != tt.want {
				t.Errorf("TitleWithdrawn = %t, %v; want %t", got, err, tt.want)
			}
		})
	}
}

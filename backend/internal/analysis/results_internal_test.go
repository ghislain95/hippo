package analysis

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"testing"
	"time"
)

// TestCutByContext checks how a failed write of a result is told apart: cut by the bound of the
// read or by the stop once its context is done, whatever the store answered, a failure of the
// store otherwise. database/sql rolls the transaction back when its context ends, and the next
// statement answers sql.ErrTxDone: under load, the bound of the read passes between two
// statements of a write (seen in TestFollowStoreFailures, December 2026).
func TestCutByContext(t *testing.T) {
	t.Parallel()
	txDone := fmt.Errorf("write analysis of item 01ITEM: %w", sql.ErrTxDone)
	expired, cancel := context.WithDeadline(context.Background(), time.Unix(0, 0))
	defer cancel()
	<-expired.Done()
	stopped, stop := context.WithCancel(context.Background())
	stop()

	for _, tc := range []struct {
		name string
		ctx  context.Context
		err  error
		want error
	}{
		{"a write that ends the transaction after the bound is a timeout", expired, txDone, context.DeadlineExceeded},
		{"a write that ends the transaction after the stop is stopped", stopped, txDone, context.Canceled},
		{"a write that answers the error of its context keeps it", expired, fmt.Errorf("write: %w", context.DeadlineExceeded), context.DeadlineExceeded},
		{"a write that fails while its context runs is the store's", context.Background(), txDone, nil},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got := cutByContext(tc.ctx, tc.err)
			if !errors.Is(got, tc.err) {
				t.Errorf("cutByContext = %v, want it to wrap %v", got, tc.err)
			}
			for _, cerr := range []error{context.DeadlineExceeded, context.Canceled} {
				if want := errors.Is(tc.want, cerr); errors.Is(got, cerr) != want {
					t.Errorf("cutByContext = %v: errors.Is(%v) = %t, want %t", got, cerr, !want, want)
				}
			}
		})
	}
}

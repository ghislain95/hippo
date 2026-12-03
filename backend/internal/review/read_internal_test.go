package review

import (
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// dec3 is a date of 3 December 2026, UTC.
func dec3(hour, minute, second, millisecond int) time.Time {
	return time.Date(2026, 12, 3, hour, minute, second, millisecond*int(time.Millisecond), time.UTC)
}

func ptrTo[T any](v T) *T { return &v }

func TestReviewedUntil(t *testing.T) {
	item := func(at time.Time) store.Item { return store.Item{AnalyzedAt: &at} }
	for _, c := range []struct {
		name string
		data store.ReviewData
		want *time.Time
	}{
		{
			"the greatest analysis date listed, wherever it stands",
			store.ReviewData{Items: []store.Item{item(dec3(2, 0, 0, 0)), item(dec3(2, 1, 0, 0)), item(dec3(1, 0, 0, 0))}},
			ptrTo(dec3(2, 1, 0, 0)),
		},
		{
			"the greatest analysis date listed after a review",
			store.ReviewData{LastReviewAt: ptrTo(dec3(1, 0, 0, 0)), Items: []store.Item{item(dec3(2, 0, 0, 0))}},
			ptrTo(dec3(2, 0, 0, 0)),
		},
		{"the review date when nothing is listed", store.ReviewData{LastReviewAt: ptrTo(dec3(1, 0, 0, 0))}, ptrTo(dec3(1, 0, 0, 0))},
		{"none without item nor review", store.ReviewData{}, nil},
	} {
		t.Run(c.name, func(t *testing.T) {
			got := reviewedUntil(c.data)
			if (got == nil) != (c.want == nil) || (got != nil && !got.Equal(*c.want)) {
				t.Errorf("reviewedUntil = %v, want %v", got, c.want)
			}
		})
	}
}

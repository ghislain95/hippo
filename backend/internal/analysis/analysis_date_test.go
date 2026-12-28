package analysis_test

import (
	"context"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The tests of this file follow openspec/changes/morning-review/specs/item-analysis/spec.md: the
// analysis dates of a user strictly increase (design D3), through the real pass, the fake AI
// service and a real database.

// clockAt is a time of 3 December 2026, UTC, to the millisecond.
func clockAt(hour, minute, second, millisecond int) time.Time {
	return time.Date(2026, 12, 3, hour, minute, second, millisecond*int(time.Millisecond), time.UTC)
}

// analysedNow analyses the item id of userID now and returns its analysis date.
func (e *immediateEnv) analysedNow(t *testing.T, userID, id string) time.Time {
	t.Helper()
	r := valid(t, "", tipInput(e.categoryID(t, userID, "Dev")))
	r.CustomID, r.Usage = "", analysis.Usage{Input: 100}
	e.ai.ScriptMessages(analysistest.Answered(r))
	it, err := e.pass.Analyze(context.Background(), userID, id)
	if err != nil || it.Status != "analyzed" || it.AnalyzedAt == nil {
		t.Fatalf("Analyze = %s, analyzed_at %v, %v; want analyzed", it.Status, it.AnalyzedAt, err)
	}
	return *it.AnalyzedAt
}

// extracted captures a link of userID, waiting for its analysis.
func (e *immediateEnv) extracted(t *testing.T, userID string) string {
	t.Helper()
	return e.items(t, userID, 1)[0]
}

// analysedAt is the stored analysis date of the item id of userID.
func (e *immediateEnv) analysedAt(t *testing.T, userID, id string) time.Time {
	t.Helper()
	it := e.item(t, userID, id)
	if it.Status != "analyzed" || it.AnalyzedAt == nil {
		t.Fatalf("item %s is %s, analyzed_at %v; want analyzed", id, it.Status, it.AnalyzedAt)
	}
	return *it.AnalyzedAt
}

// reviewed records date as the review date of userID.
func reviewed(t *testing.T, st *store.Store, userID string, date time.Time) {
	t.Helper()
	if _, _, err := st.UpdateLastReview(context.Background(), userID, func(*time.Time, time.Time) time.Time { return date }, nil); err != nil {
		t.Fatalf("UpdateLastReview: %v", err)
	}
}

func wantDate(t *testing.T, what string, got, want time.Time) {
	t.Helper()
	if !got.Equal(want) {
		t.Errorf("%s analyzed_at = %s, want %s", what, got.Format(store.TimeLayout), want.Format(store.TimeLayout))
	}
}

func TestAnalysisDatesStrictlyIncrease(t *testing.T) {
	t.Parallel()
	t.Run("An analysis is dated by the server's clock", func(t *testing.T) {
		e := newImmediateEnv(t)
		e.clock.Set(clockAt(2, 0, 0, 0))
		wantDate(t, "the first", e.analysedNow(t, e.userID, e.extracted(t, e.userID)), clockAt(2, 0, 0, 0))
		e.clock.Set(clockAt(9, 0, 0, 0))
		id := e.extracted(t, e.userID)
		wantDate(t, "the second", e.analysedNow(t, e.userID, id), clockAt(9, 0, 0, 0))
		wantDate(t, "the second, stored,", e.analysedAt(t, e.userID, id), clockAt(9, 0, 0, 0))
	})

	t.Run("Two items analysed in the same millisecond get increasing dates", func(t *testing.T) {
		e := newImmediateEnv(t)
		b, ids := e.submitted(t, 2)
		in := tipInput(e.categoryID(t, e.userID, "Dev"))
		// The lines come in another order than the submission: the second line counts.
		e.apply(t, b, valid(t, ids[1], in), valid(t, ids[0], in))
		first, second := e.analysedAt(t, e.userID, ids[1]), e.analysedAt(t, e.userID, ids[0])
		wantDate(t, "the first line's item", first, e.clock.Now())
		wantDate(t, "the second line's item", second, first.Add(time.Millisecond))
		// Only the analysis date moves ahead of the clock.
		if it := e.item(t, e.userID, ids[0]); !it.UpdatedAt.Equal(e.clock.Now()) {
			t.Errorf("updated_at = %v, want the clock's %v", it.UpdatedAt, e.clock.Now())
		}
	})

	t.Run("An item analysed after the clock went back gets a later date", func(t *testing.T) {
		e := newImmediateEnv(t)
		e.clock.Set(clockAt(10, 0, 5, 0))
		e.analysedNow(t, e.userID, e.extracted(t, e.userID))
		e.clock.Set(clockAt(10, 0, 2, 0))
		wantDate(t, "the second", e.analysedNow(t, e.userID, e.extracted(t, e.userID)), clockAt(10, 0, 5, 1))
	})

	t.Run("A reanalysis within the same millisecond gets a later date", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.analysed(t)
		before := e.analysedAt(t, e.userID, id)
		if !before.Equal(e.clock.Now()) {
			t.Fatalf("set-up: analysed at %v, want the clock's %v", before, e.clock.Now())
		}
		wantDate(t, "the reanalysed item", e.analysedNow(t, e.userID, id), before.Add(time.Millisecond))
	})

	t.Run("An item is dated after the last review even without a later item", func(t *testing.T) {
		e := newImmediateEnv(t)
		e.clock.Set(clockAt(8, 0, 0, 0))
		e.analysedNow(t, e.userID, e.extracted(t, e.userID))
		e.clock.Set(clockAt(10, 0, 0, 0))
		reviewed(t, e.st, e.userID, clockAt(10, 0, 0, 0))
		e.clock.Set(clockAt(9, 0, 0, 0))
		wantDate(t, "the item", e.analysedNow(t, e.userID, e.extracted(t, e.userID)), clockAt(10, 0, 0, 1))
	})

	t.Run("Another user's dates do not move an analysis date", func(t *testing.T) {
		e := newImmediateEnv(t)
		other := e.user(t, "other")
		// By a batch, which follow applies an hour after the clock was.
		e.clock.Set(clockAt(17, 0, 0, 0))
		theirs := e.extracted(t, other)
		batch := e.sent(t, other, e.newBatch(), theirs)
		e.ended(batch, valid(t, theirs, tipInput(e.categoryID(t, other, "Dev"))))
		e.follow(t, e.cfg, other, batch)
		wantDate(t, "the other user's", e.analysedAt(t, other, theirs), clockAt(18, 0, 0, 0))
		reviewed(t, e.st, other, clockAt(18, 0, 0, 0))
		e.clock.Set(clockAt(9, 0, 0, 0))
		wantDate(t, "the user's", e.analysedNow(t, e.userID, e.extracted(t, e.userID)), clockAt(9, 0, 0, 0))
	})
}

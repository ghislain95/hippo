package httpapi_test

import (
	"path/filepath"
	"testing"
	"time"
)

// The tests of this file follow openspec/changes/morning-review/specs/offline-sync/spec.md: one
// subtest per scenario, named after it.

// wantPagesDate checks the review date of every page, nil for null.
func wantPagesDate(t *testing.T, pages []syncPage, want *time.Time) {
	t.Helper()
	for i, p := range pages {
		if want == nil {
			wantNullDate(t, p.raw)
			continue
		}
		if p.LastReviewAt == nil || !p.LastReviewAt.Equal(*want) {
			t.Errorf("page %d: last_review_at = %v, want %v", i, p.LastReviewAt, want)
		}
	}
}

func TestSyncLastReview(t *testing.T) {
	t.Parallel()
	t.Run("Every page carries the date of the last review", func(t *testing.T) {
		t.Run("A sync before any review carries a null date", func(t *testing.T) {
			f := newFixture(t)
			f.syncLink(t, testToken, false)
			pages := f.syncPages(t, testToken, "limit=10")
			if len(pages) < 2 {
				t.Fatalf("%d pages, want several", len(pages))
			}
			wantPagesDate(t, pages, nil)
		})

		t.Run("Every page of a sync carries the date of the last review", func(t *testing.T) {
			f := newFixture(t)
			for range 3 {
				f.syncLink(t, testToken, false)
			}
			stored := f.completed(t, doneBody(f.clock.Now()))
			pages := f.syncPages(t, testToken, "limit=1")
			if len(pages) < 3 {
				t.Fatalf("%d pages, want one per entry", len(pages))
			}
			wantPagesDate(t, pages, &stored)
		})

		t.Run("A completed review comes with an empty incremental page", func(t *testing.T) {
			f := newFixture(t)
			f.syncLink(t, testToken, false)
			_, token := f.fullSync(t)
			stored := f.completed(t, doneBody(f.clock.Now()))
			pages := f.syncPages(t, testToken, params("sync_token", token))
			if len(pages) != 1 || len(pages[0].entries()) != 0 {
				t.Fatalf("%d pages, entries %v; want one empty page", len(pages), pages[0].entries())
			}
			wantPagesDate(t, pages, &stored)
		})

		t.Run("A review completed between two pages shows on the next page", func(t *testing.T) {
			f := newFixture(t)
			for range 3 {
				f.syncLink(t, testToken, false)
			}
			first := f.completed(t, doneBody(f.clock.Now()))
			one := f.syncOK(t, testToken, "limit=1")
			f.clock.Advance(time.Hour)
			later := f.completed(t, doneBody(f.clock.Now()))
			if !later.After(first) {
				t.Fatalf("completed at %v then %v, want a later date", first, later)
			}
			two := f.syncOK(t, testToken, params("limit", "1", "cursor", *one.NextCursor))
			wantPagesDate(t, []syncPage{one}, &first)
			wantPagesDate(t, []syncPage{two}, &later)
		})

		t.Run("A sync carries the date of its own user", func(t *testing.T) {
			f := newFixture(t)
			stored := f.completedAs(t, otherToken, doneBody(f.clock.Now()))
			pages := f.syncPages(t, otherToken, "limit=100")
			wantPagesDate(t, pages, &stored)
			wantPagesDate(t, f.syncPages(t, testToken, "limit=100"), nil)
			wantPagesDate(t, f.syncPages(t, testToken, params("sync_token", *pages[len(pages)-1].SyncToken)), nil)
		})

		t.Run("A database put back answers its own review date", func(t *testing.T) {
			f := newFixture(t)
			f.syncLink(t, testToken, false)
			first := f.completed(t, doneBody(f.clock.Now()))
			f.stop(t)
			hand := filepath.Join(t.TempDir(), "hippo.db")
			copyDatabase(t, f.dbPath, hand)
			f = f.start(t)
			f.clock.Advance(time.Hour)
			later := f.completed(t, doneBody(f.clock.Now()))
			wantPagesDate(t, f.syncPages(t, testToken, "limit=100"), &later)
			f.stop(t)
			copyDatabase(t, hand, f.dbPath)
			f = f.start(t)
			wantPagesDate(t, f.syncPages(t, testToken, "limit=100"), &first)
		})
	})
}

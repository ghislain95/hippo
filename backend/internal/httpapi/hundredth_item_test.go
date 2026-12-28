package httpapi_test

import (
	"fmt"
	"log/slog"
	"net/http"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/oklog/ulid/v2"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow the requirements of the server in
// openspec/changes/hundredth-item/specs/hundredth-item/spec.md: one subtest per scenario, named after
// it, grouped by requirement. The hundreds of filed items come from storetest.AddFiledItems; those whose
// way of being filed matters come from the API and the analysis.

// completionName is the name of a completion, as the app draws one.
func completionName() string { return ulid.Make().String() }

// hundredOf completes the review of the owner of token at the time of the clock, under name, and returns
// the hundred answered as written, "null" for none.
func (f fixture) hundredOf(t *testing.T, token, name string) string {
	t.Helper()
	_, hundred := f.doneOK(t, token, doneBody(f.clock.Now()), name)
	return hundred
}

// addFiled adds n filed items to the owner.
func (f fixture) addFiled(t *testing.T, n int) []string {
	t.Helper()
	return storetest.AddFiledItems(t, f.dbPath, f.userID, n)
}

// filedByHand is an extracted link of the owner, given its category by hand.
func (f fixture) filedByHand(t *testing.T, name string) string {
	t.Helper()
	id := f.extracted(t, name)
	f.patchOK(t, id, fmt.Sprintf(`{"category_id": %d}`, f.categoryID(t, "Dev")))
	return id
}

func wantHundreds(t *testing.T, got []string, want ...string) {
	t.Helper()
	if !slices.Equal(got, want) {
		t.Errorf("hundred = %v, want %v", got, want)
	}
}

func TestHundredthItem(t *testing.T) {
	t.Parallel()
	t.Run("A completed review answers the hundred reached, once", func(t *testing.T) {
		t.Run("A hundred is answered to the review completed after it", func(t *testing.T) {
			f := newFixture(t)
			f.addFiled(t, 99)
			got := []string{f.hundredOf(t, testToken, completionName())}
			f.addFiled(t, 5)
			got = append(got, f.hundredOf(t, testToken, completionName()), f.hundredOf(t, testToken, completionName()))
			wantHundreds(t, got, "null", "100", "null")
		})

		t.Run("Every item that has a category counts, and no other", func(t *testing.T) {
			f := newFixture(t)
			byAI, byHand, privateOne := f.analysedLink(t, "ai"), f.filedByHand(t, "hand"), f.analysedLink(t, "private")
			f.proposal(t, f.userID, f.extracted(t, "proposed"), "wine", "Vins")
			f.private(t, privateOne, true)
			f.private(t, byHand, true)
			f.addFiled(t, 95)
			unfiled := f.extracted(t, "unfiled")
			got := []string{f.hundredOf(t, testToken, completionName())} // 99 filed
			f.patchOK(t, unfiled, fmt.Sprintf(`{"category_id": %d}`, f.categoryID(t, "Dev")))
			f.deleted(t, byAI)
			got = append(got, f.hundredOf(t, testToken, completionName())) // 99 again
			f.filedByHand(t, "last")
			got = append(got, f.hundredOf(t, testToken, completionName()))
			wantHundreds(t, got, "null", "null", "100")
		})

		t.Run("Several hundreds at once answer the highest", func(t *testing.T) {
			f := newFixture(t)
			f.addFiled(t, 250)
			wantHundreds(t, []string{f.hundredOf(t, testToken, completionName()), f.hundredOf(t, testToken, completionName())}, "200", "null")
		})

		t.Run("Deletions do not bring a hundred back", func(t *testing.T) {
			f := newFixture(t)
			ids := f.addFiled(t, 100)
			got := []string{f.hundredOf(t, testToken, completionName())}
			for _, id := range ids[:5] {
				f.deleted(t, id)
			}
			got = append(got, f.hundredOf(t, testToken, completionName())) // 95 filed
			f.addFiled(t, 6)
			got = append(got, f.hundredOf(t, testToken, completionName()))
			wantHundreds(t, got, "100", "null", "null")
		})

		t.Run("A review with nothing new celebrates too", func(t *testing.T) {
			f := newFixture(t)
			f.addFiled(t, 99)
			body := doneBody(f.clock.Now())
			recorded, before := f.doneOK(t, testToken, body, completionName())
			f.clock.Advance(time.Hour)
			f.filedByHand(t, "hand")
			stored, hundred := f.doneOK(t, testToken, doneBody(recorded), completionName())
			if !stored.Equal(recorded) {
				t.Errorf("last_review_at = %v, want %v unchanged", stored, recorded)
			}
			wantHundreds(t, []string{before, hundred}, "null", "100")
		})

		t.Run("Each user has their own hundreds", func(t *testing.T) {
			f := newFixture(t)
			f.addFiled(t, 100)
			storetest.AddFiledItems(t, f.dbPath, f.otherID, 100)
			wantHundreds(t, []string{f.hundredOf(t, testToken, completionName()), f.hundredOf(t, otherToken, completionName())}, "100", "100")
		})
	})

	t.Run("A hundred belongs to the completion it was answered to", func(t *testing.T) {
		t.Run("The same completion sent again is answered the same hundred", func(t *testing.T) {
			f := newFixture(t)
			f.addFiled(t, 100)
			sent, name := f.clock.Now(), completionName()
			var got []string
			for range 3 {
				stored, hundred := f.doneOK(t, testToken, doneBody(sent), name)
				if !stored.Equal(sent) {
					t.Errorf("last_review_at = %v, want %v", stored, sent)
				}
				got = append(got, hundred)
				f.clock.Advance(time.Minute)
			}
			wantHundreds(t, got, "100", "100", "100")
		})

		t.Run("Two iPhones at once share one moment", func(t *testing.T) {
			f := newFixture(t)
			for _, want := range []string{"100", "200", "300", "400", "500"} { // a race a hundred
				f.addFiled(t, 100)
				body := doneBody(f.clock.Now())
				type answer struct {
					status int
					raw    []byte
				}
				answers := make([]answer, 2)
				var wg sync.WaitGroup
				for i := range answers {
					wg.Add(1)
					go func() {
						defer wg.Done()
						answers[i].status, answers[i].raw, _ = f.sendDone(testToken, body, completionName()) // an error leaves no status
					}()
				}
				wg.Wait()
				var got []string
				for _, a := range answers {
					_, hundred := doneAnswer(t, a.status, a.raw)
					got = append(got, hundred)
				}
				slices.Sort(got)
				wantHundreds(t, got, want, "null")
			}
		})

		t.Run("An app that does not name its completion leaves the hundred", func(t *testing.T) {
			f := newFixture(t)
			f.addFiled(t, 100)
			_, unnamed := f.doneOK(t, testToken, doneBody(f.clock.Now()))
			wantHundreds(t, []string{unnamed, f.hundredOf(t, testToken, completionName())}, "null", "100")
		})
	})

	t.Run("The hundreds reached before are celebrated in silence", func(t *testing.T) {
		t.Run("The first review after the update is silent", func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "hippo.db")
			seed := storetest.SeedBeforeHundreds(t, path, 104, 42)
			clock := &testClock{now: dec3(8, 0, 0, 0)}
			f := serve(t, storetest.OpenAt(t, path, clock.Now), path, clock, seed.UserIDs[0], seed.UserIDs[1]) // migrates it
			got := []string{f.hundredOf(t, testToken, completionName()), f.hundredOf(t, otherToken, completionName())}
			added := storetest.AddFiledItems(t, path, f.otherID, 58)
			got = append(got, f.hundredOf(t, otherToken, completionName()))
			wantHundreds(t, got, "null", "null", "100")
			for userID, want := range map[string][]string{f.userID: nil, f.otherID: added} {
				page, err := f.store.ReadSync(t.Context(), userID, store.SyncWindow{From: seed.Sequence, Limit: 100})
				if err != nil {
					t.Fatalf("ReadSync: %v", err)
				}
				var changed []string
				for _, item := range page.Items {
					changed = append(changed, item.ID)
				}
				if !slices.Equal(changed, want) {
					t.Errorf("the sync since the update sends %v, want the items added alone, %v", changed, want)
				}
			}
		})
	})

	t.Run("The hundred never holds a review back nor leaves the NAS otherwise", func(t *testing.T) {
		t.Run("The hundred sends nothing to the AI and is not logged", func(t *testing.T) {
			f := newAnalysisFixture(t)
			f.logLevel.Set(slog.LevelDebug)
			ids := f.addFiled(t, 100)
			for _, id := range ids[:3] {
				f.private(t, id, true)
			}
			storetest.SetTitle(t, f.dbPath, f.userID, ids[0], "Tarte tatin")
			storetest.SetTitle(t, f.dbPath, f.userID, ids[99], "Clafoutis")
			name, late := completionName(), completionName()
			wantHundreds(t, []string{f.hundredOf(t, testToken, name)}, "100")
			// Beyond the scenario: a name refused, and one whose completion fails, whose cause is logged.
			if status, _, err := f.sendDone(testToken, doneBody(f.clock.Now()), "garbage"); err != nil || status != http.StatusBadRequest {
				t.Errorf("a name that is no ULID: status %d (%v), want 400", status, err)
			}
			f.addFiled(t, 100)
			storetest.RefuseSettingWrites(t, f.dbPath, "")
			if status, _, err := f.sendDone(testToken, doneBody(f.clock.Now()), late); err != nil || status != http.StatusInternalServerError {
				t.Errorf("a completion that cannot be written: status %d (%v), want 500", status, err)
			}
			if f.ai.Calls() != 0 || f.ai.Messages() != 0 {
				t.Errorf("%d batch calls, %d messages; want no request", f.ai.Calls(), f.ai.Messages())
			}
			logs := f.logs.String()
			for _, marker := range []string{name, late, "garbage", "Tarte tatin", "Clafoutis", "Une note fictive", `"hundred"`} {
				if strings.Contains(logs, marker) {
					t.Errorf("the logs hold %q\n%s", marker, logs)
				}
			}
			if !strings.Contains(logs, `"route":"POST /api/review/done"`) || !strings.Contains(logs, "write refused") {
				t.Errorf("no line of a completion, or of its failure: the test would prove nothing\n%s", logs)
			}
		})

		t.Run("An unreadable record does not stop a review", func(t *testing.T) {
			f := newFixture(t)
			f.addFiled(t, 104)
			storetest.SetCelebratedHundred(t, f.dbPath, f.userID, "garbage")
			var got []string
			for _, filed := range []int{0, 96} {
				f.addFiled(t, filed)
				f.clock.Advance(time.Hour)
				sent := f.clock.Now()
				stored, hundred := f.doneOK(t, testToken, doneBody(sent), completionName())
				if !stored.Equal(sent) {
					t.Errorf("last_review_at = %v, want %v", stored, sent)
				}
				got = append(got, hundred)
			}
			wantHundreds(t, got, "null", "200")
		})
	})
}

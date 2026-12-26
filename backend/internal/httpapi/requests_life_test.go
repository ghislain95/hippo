package httpapi_test

import (
	"context"
	"net/http"
	"reflect"
	"slices"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The life of the requests of a capture note, from the note to the sync, by the real analysis, the real
// follow-up and the routes (RG-158): one subtest per scenario of openspec/changes/capture-note/specs, named
// after it. How a follow-up answers them is in internal/analysis.

// answeredAt is the date of the answer of kind that the item id has.
func (f *requesting) answeredAt(t *testing.T, id, kind string) time.Time {
	t.Helper()
	for _, r := range f.storedItem(t, f.userID, id).Requests {
		if r.Kind == kind && r.Answer != nil {
			return r.Answer.AnsweredAt
		}
	}
	t.Fatalf("the item %s has no answer %s", id, kind)
	return time.Time{}
}

// findsNothing makes every search from now on find nothing.
func (f *requesting) findsNothing() {
	f.searches = analysistest.New(f.clock.Now)
	f.searches.ScriptMessages(analysistest.Answered(analysis.Result{
		StopReason: "end_turn", Usage: analysis.Usage{Input: 15_000, Output: 1_200, WebSearches: 1}, Blocks: []analysis.TextBlock{{Text: "RIEN"}},
	}))
	f.service.searches = f.searches
}

func TestSyncBringsWhatBecameOfARequest(t *testing.T) {
	t.Parallel()

	t.Run("A search that finds nothing comes with the next sync", func(t *testing.T) {
		f := newRequesting(t)
		id := f.asksAs(t, asker, "Cherche le prix.")
		f.findsNothing()
		_, token := f.fullSync(t)
		f.requested(t, 1, 0)
		f.wantBrought(t, token, id)
		item := all(f.syncPages(t, testToken, params("sync_token", token))).Items[0]
		requests, _ := item["requests"].([]any)
		if len(requests) != 1 {
			t.Fatalf("requests %v, want one", item["requests"])
		}
		if r, _ := requests[0].(map[string]any); r["state"] != "nothing" || r["state_at"] != f.clock.Now().Format(time.RFC3339) || r["answer"] != nil {
			t.Errorf("request %v, want nothing found, now", r)
		}
	})

	t.Run("A postponed request comes with the next sync, once", func(t *testing.T) {
		f := newRequesting(t)
		id := f.asksAs(t, asker, "Cherche le prix.")
		storetest.InsertWebCall(t, f.dbPath, f.userID, id, f.clock.Now(), store.MaxWebSpendUSD)
		_, token := f.fullSync(t)
		f.requested(t, 0, 0)
		f.wantBrought(t, token, id)
		f.wantStates(t, id, "web postponed")
		_, token = f.fullSync(t)
		f.requested(t, 0, 0)
		f.wantBrought(t, token)
	})
}

func TestSharingAgainLeavesWhatWaits(t *testing.T) {
	t.Parallel()
	f := newRequesting(t)
	f.analysedAll(t, parlotte)
	id := f.asksAs(t, asker, "Cherche le prix.")
	_, item := capturedItem(t, f.capture(t, testToken, members{"url": asker.url(), "user_note": "et compare avec Parlotte"}.json(t)), http.StatusOK)
	assertMembers(t, item, map[string]any{"id": id})
	f.requested(t, 1, 0)
	f.wantStates(t, id, "web answered")
}

func TestRemovedAnswer(t *testing.T) {
	t.Parallel()

	// removed is an item whose requested search was answered, then removed.
	removed := func(t *testing.T) (*requesting, string) {
		t.Helper()
		f := newRequesting(t)
		id := f.asksAs(t, asker, "Cherche le prix.")
		f.requested(t, 1, 0)
		f.requestRemoved(t, id, store.RequestWeb, f.answeredAt(t, id, store.RequestWeb))
		f.wantStates(t, id)
		return f, id
	}

	t.Run("A removed answer does not come back with the same words", func(t *testing.T) {
		f, id := removed(t)
		f.askedAgain(t, id, asker)
		f.requested(t, 1, 0)
		f.wantStates(t, id)
	})

	t.Run("A removed answer comes back when the note asks otherwise", func(t *testing.T) {
		f, id := removed(t)
		f.patchOK(t, id, members{"user_note": noteOf(asker, "Cherche le prix en dollars.")}.json(t))
		f.askedAgain(t, id, asker)
		f.requested(t, 2, 0)
		f.wantStates(t, id, "web answered")
	})

	// asked again is an answered search that waits again for the same passage, after a month.
	askedAgain := func(t *testing.T) (*requesting, string, time.Time) {
		t.Helper()
		f := newRequesting(t)
		id := f.asksAs(t, asker, "Cherche le prix.")
		f.requested(t, 1, 0)
		at := f.answeredAt(t, id, store.RequestWeb)
		f.clock.Advance(31 * 24 * time.Hour)
		f.askedAgain(t, id, asker)
		f.wantStates(t, id, "web waiting")
		return f, id, at
	}

	t.Run("An answer removed during its new search stays removed", func(t *testing.T) {
		f, id, at := askedAgain(t)
		f.searches.OnMessage(func(context.Context, int) { f.requestRemoved(t, id, store.RequestWeb, at) })
		f.requested(t, 2, 0)
		f.wantStates(t, id)
	})

	t.Run("An answer removed while its item is private stays removed", func(t *testing.T) {
		f, id, at := askedAgain(t)
		f.turnPrivate(t, id)
		f.requestRemoved(t, id, store.RequestWeb, at)
		f.patchOK(t, id, `{"is_private": false}`)
		f.wantStates(t, id)
		f.askedAgain(t, id, asker)
		f.requested(t, 1, 0)
		f.wantStates(t, id)
	})
}

func TestAnswerLeavesItsItem(t *testing.T) {
	t.Parallel()

	t.Run("An answer leaves the fiche, its supplement and its links", func(t *testing.T) {
		f := newRequesting(t)
		other := f.analysedAll(t, parlotte)[0]
		id := f.asksAs(t, asker, asksBoth)
		storetest.Supplement(t, f.store, f.userID, id, storetest.Cited(t, "Une phrase trouvée.", fictorPage))
		storetest.Relate(t, f.store, f.userID, other, id, "Donne une astuce.")
		f.progressOK(t, id, `{"read_status": "read"}`)
		f.progressOK(t, id, `{"read_progress": 0.5}`)
		kept := func(id string) map[string]any {
			item := f.itemJSON(t, id)
			for _, changed := range []string{"requests", "analysis_cost_micro_usd", "updated_at"} {
				delete(item, changed)
			}
			return item
		}
		before, beside := kept(id), kept(other)
		if before["web_supplement"] == nil || len(before["related"].([]any)) != 1 || before["read_status"] == nil || before["fiche"] == nil {
			t.Fatalf("item %v: this test proves nothing", before)
		}
		f.requested(t, 1, 1)
		f.wantStates(t, id, "web answered", "compare answered "+other)
		for id, want := range map[string]map[string]any{id: before, other: beside} {
			got := kept(id)
			for name := range want {
				if !reflect.DeepEqual(got[name], want[name]) {
					t.Errorf("%s of %s = %v, want %v", name, id, got[name], want[name])
				}
			}
		}
		if waiting, err := f.store.ItemsToRelate(t.Context(), f.userID, 10); err != nil || slices.ContainsFunc(waiting, func(c store.Compared) bool { return c.ID == other }) {
			t.Errorf("items to relate %v, %v; want none brought back", waiting, err)
		}
	})
}

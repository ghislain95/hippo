package store_test

import (
	"errors"
	"maps"
	"reflect"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/changes/news-follow/specs/news-following/spec.md for the
// store: the copy of a step, the purge. The gestures and their answers are proven through the API
// (internal/httpapi/follows_test.go).

// Fictional identifiers of follows, chosen by an app.
const (
	followID      = "01JFQ0F0110W00000000000001"
	otherFollowID = "01JFQ0F0110W00000000000002"
)

// follow makes the event origin names a follow of userID, which must be new.
func follow(t *testing.T, st *store.Store, userID, id string, origin store.FollowOrigin) store.FollowHead {
	t.Helper()
	head, made, err := st.FollowEvent(t.Context(), userID, id, origin)
	if err != nil || !made {
		t.Fatalf("FollowEvent = %+v, %t, %v; want a new follow", head, made, err)
	}
	return head
}

func TestFollowCopy(t *testing.T) {
	t.Run("the step is the event as the edition holds it, the facts and the disagreements with their sources", func(t *testing.T) {
		st, _, userID, _ := readingStore(t)
		edition := writtenOf("2026-12-16", editionTime)
		general := &edition.Stories[0]
		general.Topic, general.TopicName = "", ""
		general.Sentences = append(general.Sentences, store.EditionSentence{
			Text: "Le Marais dit 3 mois, Le Phare 6 mois.", Kind: store.SentenceDisagreement, Sources: []int{1, 2},
		})
		storetest.AddEdition(t, st, userID, edition)
		follow(t, st, userID, followID, store.FollowOrigin{Date: "2026-12-16", MadeAt: editionTime, Section: store.SectionGeneral, Position: 1})
		got, err := st.Follow(t.Context(), userID, followID)
		if err != nil {
			t.Fatal(err)
		}
		want := factsOf(store.Edition{Stories: []store.EditionStory{*general}}).Stories[0]
		for i := range want.Articles {
			// The copy keeps what the thread shows of an article, not where the watch found it.
			want.Articles[i].Source, want.Articles[i].NormalizedURL = "", ""
		}
		if len(got.Thread) != 1 || got.Thread[0].Date != "2026-12-16" || got.Thread[0].Title != general.Title ||
			!reflect.DeepEqual(got.Thread[0].Story, want) {
			t.Errorf("thread %+v, want one step of 16 December holding\n%+v", got.Thread, want)
		}
	})
}

func TestFollowPurge(t *testing.T) {
	// purgeStore is a store on clock, with the edition of 16 December 2026 of the owner, from which
	// the owner follows two events.
	purgeStore := func(t *testing.T) (st *store.Store, path, userID string, clock *testClock) {
		t.Helper()
		clock = newClock()
		st, path, userID, _ = openWithOwnerAndOther(t, clock)
		storetest.AddEdition(t, st, userID, writtenOf("2026-12-16", editionTime))
		follow(t, st, userID, followID, store.FollowOrigin{Date: "2026-12-16", MadeAt: editionTime, Section: store.SectionGeneral, Position: 1})
		follow(t, st, userID, otherFollowID, store.FollowOrigin{Date: "2026-12-16", MadeAt: editionTime, Section: store.SectionTech, Position: 1})
		return st, path, userID, clock
	}
	stopAt := func(t *testing.T, st *store.Store, clock *testClock, userID, id string, at time.Time) {
		t.Helper()
		clock.Advance(at.Sub(clock.Now()))
		if _, err := st.ChangeFollow(t.Context(), userID, id, true); err != nil {
			t.Fatal(err)
		}
	}
	purge := func(t *testing.T, st *store.Store, now time.Time) int {
		t.Helper()
		n, err := st.PurgeFollows(t.Context(), now.Add(-store.FollowRetention))
		if err != nil {
			t.Fatalf("PurgeFollows: %v", err)
		}
		return n
	}

	t.Run("A follow stopped 31 days ago is deleted", func(t *testing.T) {
		st, path, userID, clock := purgeStore(t)
		now := time.Date(2027, 2, 1, 2, 0, 0, 0, time.UTC)
		stopAt(t, st, clock, userID, followID, now.Add(-31*24*time.Hour))
		stopAt(t, st, clock, userID, otherFollowID, now.Add(-29*24*time.Hour))
		if n := purge(t, st, now); n != 1 {
			t.Errorf("PurgeFollows = %d, want 1", n)
		}
		if got := storetest.Follows(t, path, userID); !maps.Equal(got, map[string]int{otherFollowID: 1}) {
			t.Errorf("follows %v, want the one stopped 29 days ago, with its step", got)
		}
		if _, err := st.Follow(t.Context(), userID, followID); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("the follow stopped 31 days ago: %v, want not found", err)
		}
	})

	t.Run("an active follow is never deleted, however old", func(t *testing.T) {
		st, path, userID, _ := purgeStore(t)
		if n := purge(t, st, time.Date(2028, 1, 1, 0, 0, 0, 0, time.UTC)); n != 0 {
			t.Errorf("PurgeFollows = %d, want 0", n)
		}
		if got := storetest.Follows(t, path, userID); len(got) != 2 {
			t.Errorf("follows %v, want both", got)
		}
	})

	t.Run("A follow waits for the editions that hold its steps", func(t *testing.T) {
		st, path, userID, clock := purgeStore(t)
		now := time.Date(2027, 2, 1, 2, 0, 0, 0, time.UTC)
		stopAt(t, st, clock, userID, followID, now.Add(-31*24*time.Hour))
		// An edition made 30 days ago by a clock that was wrong, whose event continues the follow.
		later := now.Add(-30 * 24 * time.Hour)
		storetest.AddEdition(t, st, userID, writtenOf("2027-01-02", later))
		storetest.LinkStep(t, path, userID, "2027-01-02", store.SectionGeneral, 1, followID)
		if _, err := st.PurgeEditions(t.Context(), now.Add(-store.EditionRetention)); err != nil {
			t.Fatal(err)
		}
		if n := purge(t, st, now); n != 0 {
			t.Errorf("PurgeFollows = %d, want 0: the follow waits for its edition", n)
		}
		if got := storetest.Follows(t, path, userID); got[followID] != 1 {
			t.Errorf("follows %v, want the stopped one still there", got)
		}
		if editions := storetest.Editions(t, path, userID); len(editions) != 1 || editions[0].Date != "2027-01-02" {
			t.Errorf("editions %+v, want the one of 2 January still there", editions)
		}
		// Once its edition is gone, the follow goes.
		if _, err := st.PurgeEditions(t.Context(), later.Add(time.Minute)); err != nil {
			t.Fatal(err)
		}
		if n := purge(t, st, now); n != 1 {
			t.Errorf("PurgeFollows = %d, want 1 once its edition is gone", n)
		}
	})
}

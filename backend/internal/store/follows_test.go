package store_test

import (
	"errors"
	"maps"
	"reflect"
	"strings"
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
	t.Parallel()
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
	t.Parallel()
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

func TestActiveFollows(t *testing.T) {
	t.Parallel()
	t.Run("gives the active follows of the user, each with its last step, and never the shown title of a step", func(t *testing.T) {
		st, path, userID, otherID := readingStore(t)
		edition := writtenOf("2026-12-16", editionTime)
		edition.Stories[1].Title = "" // a text without title: shown by its first article
		for _, id := range []string{userID, otherID} {
			storetest.AddEdition(t, st, id, edition)
		}
		origin := func(section string, position int) store.FollowOrigin {
			return store.FollowOrigin{Date: "2026-12-16", MadeAt: editionTime, Section: section, Position: position}
		}
		follow(t, st, userID, followID, origin(store.SectionGeneral, 1))
		follow(t, st, userID, otherFollowID, origin(store.SectionTech, 1))
		follow(t, st, userID, "01JFQ0F0110W00000000000003", origin(store.SectionTech, 2))
		follow(t, st, otherID, followID, origin(store.SectionGeneral, 1))
		if _, err := st.ChangeFollow(t.Context(), userID, "01JFQ0F0110W00000000000003", true); err != nil {
			t.Fatal(err)
		}
		next := edition.Stories[0]
		next.Title = "Valdorme remplit son barrage"
		storetest.AddStep(t, st, path, userID, followID, "2026-12-17", next)
		got, err := st.ActiveFollows(t.Context(), userID)
		if err != nil {
			t.Fatal(err)
		}
		if len(got) != 2 || got[0].Last.Title != "Valdorme remplit son barrage" || got[1].Last.Title != "" ||
			len(got[1].Last.Sentences) != 1 || got[0].Seq == got[1].Seq {
			t.Errorf("active follows %+v, want the two active ones of the user, with their last step as written", got)
		}
	})
}

func TestActiveFollowsLinkOnly(t *testing.T) {
	t.Parallel()
	t.Run("an article of a step without text is link-only when its host is the one of a link-only source", func(t *testing.T) {
		st, _, userID, otherID := readingStore(t)
		storetest.StartNews(t, st, userID, marais, phare)
		storetest.StartNews(t, st, otherID, marais)
		edition := editionOf("2026-12-16", editionTime)
		edition.Stories[1].Articles[0].URL = "https://WWW.Le-Phare.example.com/une-page" // phare's feed is at le-phare.example.com
		for _, id := range []string{userID, otherID} {
			storetest.AddEdition(t, st, id, edition)
			follow(t, st, id, followID, store.FollowOrigin{Date: "2026-12-16", MadeAt: editionTime, Section: store.SectionTech, Position: 1})
		}
		for id, want := range map[string]bool{userID: true, otherID: false} {
			got, err := st.ActiveFollows(t.Context(), id)
			if err != nil || len(got) != 1 || got[0].Last.Articles[0].LinkOnly != want {
				t.Errorf("active follows %+v, %v; want the article link-only: %t", got, err, want)
			}
		}
	})
}

func TestSaveEditionSteps(t *testing.T) {
	t.Parallel()
	// stepsStore is a store whose owner follows the event of the general news of 16 December 2026.
	stepsStore := func(t *testing.T) (st *store.Store, path, userID, otherID string, seq int64) {
		t.Helper()
		st, path, userID, otherID = readingStore(t)
		for _, id := range []string{userID, otherID} {
			storetest.AddEdition(t, st, id, writtenOf("2026-12-16", editionTime))
		}
		follow(t, st, userID, followID, store.FollowOrigin{Date: "2026-12-16", MadeAt: editionTime, Section: store.SectionGeneral, Position: 1})
		return st, path, userID, otherID, storetest.FollowSeq(t, path, userID, followID)
	}

	t.Run("a next step is saved after the other events of its section, and read with what it continues", func(t *testing.T) {
		st, path, userID, _, seq := stepsStore(t)
		next := writtenOf("2026-12-17", editionTime.Add(24*time.Hour))
		step := next.Stories[0]
		step.Follow, step.Title = seq, "Valdorme remplit son barrage"
		step.Sentences = append(step.Sentences, store.EditionSentence{Text: "Le Marais dit 3 mois, Le Phare 6.", Kind: store.SentenceDisagreement, Sources: []int{1, 2}})
		next.Stories = append([]store.EditionStory{step}, next.Stories...)
		next.Followed, next.Looked = []int64{seq}, true
		saved, err := st.SaveEdition(t.Context(), userID, next)
		if err != nil || saved != (store.SavedEdition{Steps: 1}) {
			t.Fatalf("SaveEdition = %+v, %v; want one step", saved, err)
		}
		got := kept(t, st, userID, "2026-12-17")
		if len(got.Stories) != 4 || got.Stories[1].Follow != seq || got.Stories[0].Follow != 0 || got.Stories[1].Continues == nil {
			t.Fatalf("stories %+v, want the step second, after the other general event", got.Stories)
		}
		want := store.StoryFollow{ID: followID, Since: "2026-12-16", Previous: &store.PreviousStep{Date: "2026-12-16", Title: "Valdorme vide son barrage"}}
		if !reflect.DeepEqual(*got.Stories[1].Continues, want) || got.FollowedQuiet == nil || *got.FollowedQuiet != 0 {
			t.Errorf("step continues %+v with %v quiet, want %+v and 0", got.Stories[1].Continues, got.FollowedQuiet, want)
		}
		if kinds := got.Stories[1].Sentences; len(kinds) != 3 || kinds[2].Kind != store.SentenceDisagreement {
			t.Errorf("sentences %+v, want the disagreement kept as such", kinds)
		}
		if steps := storetest.Follows(t, path, userID)[followID]; steps != 2 {
			t.Errorf("%d steps, want 2", steps)
		}
	})

	t.Run("a next step of another user's follow is refused, and nothing is saved", func(t *testing.T) {
		st, path, _, otherID, seq := stepsStore(t)
		next := writtenOf("2026-12-17", editionTime.Add(24*time.Hour))
		next.Stories[0].Follow = seq
		if _, err := st.SaveEdition(t.Context(), otherID, next); err == nil || strings.Contains(err.Error(), "Valdorme") {
			t.Errorf("SaveEdition = %v, want a refusal that holds no content", err)
		}
		if editions := storetest.Editions(t, path, otherID); len(editions) != 1 {
			t.Errorf("editions %+v, want the one of 16 December alone", editions)
		}
	})

	t.Run("followed_quiet is null when the follows were not all looked for, 0 without any", func(t *testing.T) {
		st, _, userID, otherID, seq := stepsStore(t)
		for _, c := range []struct {
			userID   string
			followed []int64
			want     *int
		}{{userID, []int64{seq}, nil}, {otherID, nil, new(int)}} {
			storetest.AddEdition(t, st, c.userID, store.Edition{Date: "2026-12-17", MadeAt: editionTime.Add(24 * time.Hour), Followed: c.followed})
			if got := kept(t, st, c.userID, "2026-12-17").FollowedQuiet; !reflect.DeepEqual(got, c.want) {
				t.Errorf("followed_quiet %v, want %v", got, c.want)
			}
		}
	})
}

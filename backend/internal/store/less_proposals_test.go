package store_test

import (
	"reflect"
	"sync/atomic"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The weight of a followed topic and the proposals of less room, for the store (RG-141,
// dismiss-learns design D5, D7). The same scenarios through the API are in internal/httpapi.

// javaName is the name of storetest.JavaTopic.
var javaName = storetest.JavaTopic.Name

// weightStore is a store whose two users follow JavaTopic, on a clock the test sets.
func weightStore(t *testing.T) (st *store.Store, path, userID, otherID string, now *atomic.Pointer[time.Time]) {
	t.Helper()
	now = &atomic.Pointer[time.Time]{}
	start := editionTime
	now.Store(&start)
	st, path = storetest.OpenWithClock(t, func() time.Time { return *now.Load() })
	userID, otherID = newUser(t, st, "owner"), newUser(t, st, "other")
	for _, id := range []string{userID, otherID} {
		storetest.StartNews(t, st, id, marais, octet)
	}
	return st, path, userID, otherID, now
}

// topicWeight reads the weight of the topic named name of userID.
func topicWeight(t *testing.T, st *store.Store, userID, name string) string {
	t.Helper()
	topics, err := st.Topics(t.Context(), userID)
	if err != nil {
		t.Fatal(err)
	}
	for _, topic := range topics {
		if topic.Name == name {
			return topic.Weight
		}
	}
	t.Fatalf("no topic %q", name)
	return ""
}

// proposals reads the proposals of userID for the 7 days to to, a refusal counting when made at
// declinedBefore or later.
func proposals(t *testing.T, st *store.Store, userID, to string, declinedBefore time.Time) []store.LessProposal {
	t.Helper()
	day, err := time.Parse(time.DateOnly, to)
	if err != nil {
		t.Fatal(err)
	}
	got, err := st.LessProposals(t.Context(), userID, day.AddDate(0, 0, -6).Format(time.DateOnly), to, declinedBefore)
	if err != nil {
		t.Fatalf("LessProposals: %v", err)
	}
	return got
}

// dismissedTech saves, for userID, the editions of dates, each with tech events of topicID, and
// dismisses the first of each.
func dismissedTech(t *testing.T, st *store.Store, userID string, topicID int64, dates ...string) {
	t.Helper()
	for _, date := range dates {
		storetest.AddEdition(t, st, userID, topicEdition(t, date, topicID, 2))
		dismiss(t, st, userID, date, true, 1)
	}
}

func TestTopicWeight(t *testing.T) {
	t.Parallel()
	t.Run("A topic starts at Normal", func(t *testing.T) {
		st, _, userID, _, _ := weightStore(t)
		storetest.AddTopic(t, st, userID, "Vélo à Lille", "Les pistes cyclables.")
		for _, name := range []string{javaName, "Vélo à Lille"} {
			if got := topicWeight(t, st, userID, name); got != store.WeightNormal {
				t.Errorf("%s at %q, want normal", name, got)
			}
		}
	})

	t.Run("A topic followed again starts at Normal", func(t *testing.T) {
		st, _, userID, _, _ := weightStore(t)
		id := storetest.TopicID(t, st, userID, javaName)
		less := store.WeightLess
		if got, err := st.UpdateTopic(t.Context(), userID, id, store.TopicEdit{Weight: &less}); err != nil || got.Weight != store.WeightLess {
			t.Fatalf("UpdateTopic = %+v, %v; want the weight less", got, err)
		}
		if err := st.UnfollowTopic(t.Context(), userID, id); err != nil {
			t.Fatal(err)
		}
		if _, err := st.FollowTopic(t.Context(), userID, store.NewTopic{Key: "java", Name: javaName, Text: "Un texte fictif."}, storetest.NewsRules); err != nil {
			t.Fatal(err)
		}
		if got := topicWeight(t, st, userID, javaName); got != store.WeightNormal {
			t.Errorf("weight %q, want normal", got)
		}
	})

	t.Run("an unknown weight is refused by the database, and nothing changed", func(t *testing.T) {
		st, _, userID, _, _ := weightStore(t)
		id := storetest.TopicID(t, st, userID, javaName)
		double, name := "double", "Un autre nom"
		if _, err := st.UpdateTopic(t.Context(), userID, id, store.TopicEdit{Name: &name, Weight: &double}); err == nil {
			t.Error("UpdateTopic accepted the weight double")
		}
		if got := topicWeight(t, st, userID, javaName); got != store.WeightNormal {
			t.Errorf("weight %q, want normal", got)
		}
	})

	t.Run("the weight of another user's topic is out of reach", func(t *testing.T) {
		st, _, userID, otherID, _ := weightStore(t)
		theirs := storetest.TopicID(t, st, otherID, javaName)
		less := store.WeightLess
		for _, edit := range []store.TopicEdit{{Weight: &less}, {DeclineLess: true}} {
			if _, err := st.UpdateTopic(t.Context(), userID, theirs, edit); err == nil {
				t.Errorf("UpdateTopic(%+v) of another user's topic succeeded", edit)
			}
		}
		if got := topicWeight(t, st, otherID, javaName); got != store.WeightNormal {
			t.Errorf("weight %q, want normal", got)
		}
	})
}

func TestLessProposals(t *testing.T) {
	t.Parallel()
	never := time.Time{}

	t.Run("Three dismissals of a topic propose less room", func(t *testing.T) {
		st, _, userID, _, _ := weightStore(t)
		java := storetest.TopicID(t, st, userID, javaName)
		dismissedTech(t, st, userID, java, "2026-12-15", "2026-12-16", "2026-12-17")
		want := []store.LessProposal{{TopicID: java, Name: javaName, Dismissed: 3}}
		if got := proposals(t, st, userID, "2026-12-17", never); !reflect.DeepEqual(got, want) {
			t.Errorf("proposals %+v, want %+v", got, want)
		}
	})

	t.Run("Two dismissals propose nothing", func(t *testing.T) {
		st, _, userID, _, _ := weightStore(t)
		java := storetest.TopicID(t, st, userID, javaName)
		dismissedTech(t, st, userID, java, "2026-12-15", "2026-12-16", "2026-12-17")
		dismiss(t, st, userID, "2026-12-16", false, 1)
		if got := proposals(t, st, userID, "2026-12-17", never); len(got) != 0 {
			t.Errorf("proposals %+v, want none", got)
		}
	})

	t.Run("A topic at Moins is not proposed", func(t *testing.T) {
		st, _, userID, _, _ := weightStore(t)
		java := storetest.TopicID(t, st, userID, javaName)
		less := store.WeightLess
		if _, err := st.UpdateTopic(t.Context(), userID, java, store.TopicEdit{Weight: &less}); err != nil {
			t.Fatal(err)
		}
		dismissedTech(t, st, userID, java, "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17")
		if got := proposals(t, st, userID, "2026-12-17", never); len(got) != 0 {
			t.Errorf("proposals %+v, want none", got)
		}
	})

	t.Run("A declined proposal comes back after thirty days", func(t *testing.T) {
		st, _, userID, _, now := weightStore(t)
		java := storetest.TopicID(t, st, userID, javaName)
		declined := time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC)
		now.Store(&declined)
		if got, err := st.UpdateTopic(t.Context(), userID, java, store.TopicEdit{DeclineLess: true}); err != nil || got.Weight != store.WeightNormal {
			t.Fatalf("UpdateTopic = %+v, %v; want the weight unchanged", got, err)
		}
		dismissedTech(t, st, userID, java, "2026-12-26", "2026-12-27", "2026-12-28")
		// The start of the day, in Paris, 29 days before the list: a refusal of that day or later counts.
		dec30, dec31 := time.Date(2026, 11, 30, 23, 0, 0, 0, time.UTC), time.Date(2026, 12, 1, 23, 0, 0, 0, time.UTC)
		if got := proposals(t, st, userID, "2026-12-30", dec30); len(got) != 0 {
			t.Errorf("proposals of 30 December %+v, want none", got)
		}
		if got := proposals(t, st, userID, "2026-12-31", dec31); len(got) != 1 {
			t.Errorf("proposals of 31 December %+v, want the topic", got)
		}
	})

	t.Run("Dismissals older than the seven days are not counted", func(t *testing.T) {
		st, _, userID, _, _ := weightStore(t)
		java := storetest.TopicID(t, st, userID, javaName)
		dismissedTech(t, st, userID, java, "2026-12-10", "2026-12-17")
		dismiss(t, st, userID, "2026-12-17", true, 2)
		if got := proposals(t, st, userID, "2026-12-17", never); len(got) != 0 {
			t.Errorf("proposals %+v, want none", got)
		}
	})

	t.Run("Followed events and general events are not counted", func(t *testing.T) {
		st, _, userID, _, _ := weightStore(t)
		java := storetest.TopicID(t, st, userID, javaName)
		dismissedTech(t, st, userID, java, "2026-12-15", "2026-12-16", "2026-12-17")
		follow(t, st, userID, followID, store.FollowOrigin{Date: "2026-12-17", MadeAt: madeOn(t, "2026-12-17"), Section: store.SectionTech, Position: 1})
		for _, date := range []string{"2026-12-15", "2026-12-16", "2026-12-17"} {
			dismiss(t, st, userID, date, true, 0)
		}
		if got := proposals(t, st, userID, "2026-12-17", never); len(got) != 0 {
			t.Errorf("proposals %+v, want none", got)
		}
	})

	t.Run("Another user's dismissals propose nothing", func(t *testing.T) {
		st, _, userID, otherID, _ := weightStore(t)
		dismissedTech(t, st, userID, storetest.TopicID(t, st, userID, javaName), "2026-12-15", "2026-12-16", "2026-12-17")
		if got := proposals(t, st, otherID, "2026-12-17", never); len(got) != 0 {
			t.Errorf("proposals of the other user %+v, want none", got)
		}
		if got := proposals(t, st, userID, "2026-12-17", never); len(got) != 1 {
			t.Errorf("proposals %+v, want one", got)
		}
	})

	t.Run("the most dismissed first, then by name", func(t *testing.T) {
		st, _, userID, _, _ := weightStore(t)
		storetest.AddTopic(t, st, userID, "Bases fictives", "Un texte fictif.")
		storetest.AddTopic(t, st, userID, "Agents fictifs", "Un texte fictif.")
		java := storetest.TopicID(t, st, userID, javaName)
		bases, agents := storetest.TopicID(t, st, userID, "Bases fictives"), storetest.TopicID(t, st, userID, "Agents fictifs")
		for _, day := range []struct {
			date   string
			topic  int64
			places []int
		}{
			{"2026-12-11", java, []int{1, 2}},
			{"2026-12-12", java, []int{1}},
			{"2026-12-13", bases, []int{1, 2}},
			{"2026-12-14", bases, []int{1, 2}},
			{"2026-12-15", agents, []int{1, 2}},
			{"2026-12-16", agents, []int{2}},
		} {
			storetest.AddEdition(t, st, userID, topicEdition(t, day.date, day.topic, 2))
			dismiss(t, st, userID, day.date, true, day.places...)
		}
		got := proposals(t, st, userID, "2026-12-17", never)
		want := []store.LessProposal{
			{TopicID: bases, Name: "Bases fictives", Dismissed: 4},
			{TopicID: agents, Name: "Agents fictifs", Dismissed: 3},
			{TopicID: java, Name: javaName, Dismissed: 3},
		}
		if !reflect.DeepEqual(got, want) {
			t.Errorf("proposals %+v, want %+v", got, want)
		}
	})
}

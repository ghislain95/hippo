package store_test

import (
	"cmp"
	"errors"
	"fmt"
	"reflect"
	"slices"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// readingStore is newsStore on a clock that gives a minute more at each call, from editionTime.
func readingStore(t *testing.T) (st *store.Store, path, userID, otherID string) {
	t.Helper()
	var calls atomic.Int64
	st, path = storetest.OpenWithClock(t, func() time.Time {
		return editionTime.Add(time.Duration(calls.Add(1)) * time.Minute)
	})
	return st, path, newUser(t, st, "owner"), newUser(t, st, "other")
}

// kept reads the edition of date of userID, which must exist.
func kept(t *testing.T, st *store.Store, userID, date string) store.KeptEdition {
	t.Helper()
	got, err := st.KeptEdition(t.Context(), userID, date)
	if err != nil {
		t.Fatalf("KeptEdition: %v", err)
	}
	return got
}

// mark marks the edition of date of userID, which must exist, and returns its reading date.
func mark(t *testing.T, st *store.Store, userID, date string) time.Time {
	t.Helper()
	head, err := st.MarkEditionRead(t.Context(), userID, date)
	if err != nil || head.Date != date || head.ReadAt == nil {
		t.Fatalf("MarkEditionRead = %+v, %v; want the edition of %s, read", head, err, date)
	}
	return *head.ReadAt
}

// factsOf is edition as it is read, a sentence saved without a kind a fact (news-follow design D8).
func factsOf(edition store.Edition) store.Edition {
	stories := slices.Clone(edition.Stories)
	for i := range stories {
		stories[i].Sentences = slices.Clone(stories[i].Sentences)
		for j := range stories[i].Sentences {
			stories[i].Sentences[j].Kind = cmp.Or(stories[i].Sentences[j].Kind, store.SentenceFact)
		}
	}
	edition.Stories = stories
	return edition
}

func TestEditionHeads(t *testing.T) {
	t.Parallel()
	t.Run("gives the editions of the user between two dates, both included, the latest first", func(t *testing.T) {
		st, _, userID, otherID := readingStore(t)
		for _, date := range []string{"2026-12-14", "2026-12-12", "2026-12-16", "2026-12-13", "2026-12-17"} {
			storetest.AddEdition(t, st, userID, editionOf(date, editionTime))
		}
		storetest.AddEdition(t, st, otherID, editionOf("2026-12-15", editionTime))
		storetest.AddEdition(t, st, otherID, editionOf("2026-12-16", editionTime))
		mark(t, st, otherID, "2026-12-16")
		readAt := mark(t, st, userID, "2026-12-14")
		got, err := st.EditionHeads(t.Context(), userID, "2026-12-13", "2026-12-16")
		// Each with the states of its three events, those of the edition finished read (edition-redesign).
		states := func(date string, read bool) []store.StoryState {
			var want []store.StoryState
			for _, s := range kept(t, st, userID, date).States {
				want = append(want, store.StoryState{ID: s.ID, Read: read})
			}
			return want
		}
		want := []store.EditionHead{
			{Date: "2026-12-16", MadeAt: editionTime, States: states("2026-12-16", false)},
			{Date: "2026-12-14", MadeAt: editionTime, ReadAt: &readAt, States: states("2026-12-14", true)},
			{Date: "2026-12-13", MadeAt: editionTime, States: states("2026-12-13", false)},
		}
		if err != nil || !reflect.DeepEqual(got, want) {
			t.Errorf("EditionHeads = %+v, %v; want %+v", got, err, want)
		}
		for _, head := range want {
			if len(head.States) != 3 {
				t.Errorf("the edition of %s has %d states, want 3: the test would prove less", head.Date, len(head.States))
			}
		}
	})
}

func TestKeptEdition(t *testing.T) {
	t.Parallel()
	t.Run("gives the events, articles and sentences in their order, with the sources of each sentence", func(t *testing.T) {
		st, _, userID, otherID := readingStore(t)
		written, others := writtenOf("2026-12-16", editionTime), editionOf("2026-12-16", editionTime)
		// More than nine of each: a position is a number, not a text.
		story := &written.Stories[1]
		for i := 2; i <= 12; i++ {
			a := story.Articles[0]
			a.Title = fmt.Sprintf("Titre %d", i)
			story.Articles = append(story.Articles, a)
			story.Sentences = append(story.Sentences, store.EditionSentence{Text: fmt.Sprintf("Phrase %d.", i), Sources: []int{1, i}})
			written.Stories = append(written.Stories, store.EditionStory{Section: store.SectionTech, Title: fmt.Sprintf("Suite %d", i), Articles: []store.EditionArticle{a}})
		}
		storetest.AddEdition(t, st, otherID, others)
		storetest.AddEdition(t, st, userID, written)
		storetest.AddEdition(t, st, userID, editionOf("2026-12-15", editionTime))
		for id, want := range map[string]store.Edition{userID: written, otherID: others} {
			if got := kept(t, st, id, "2026-12-16"); got.ReadAt != nil || !reflect.DeepEqual(got.Edition, factsOf(want)) {
				t.Errorf("edition\n%+v, want, not read,\n%+v", got, want)
			}
		}
	})

	t.Run("gives an empty edition, and whether its sources were read", func(t *testing.T) {
		st, _, userID, _ := readingStore(t)
		for date, unread := range map[string]bool{"2026-12-15": false, "2026-12-16": true} {
			storetest.AddEdition(t, st, userID, store.Edition{Date: date, MadeAt: editionTime, Unread: unread})
			if got := kept(t, st, userID, date); got.Unread != unread || len(got.Stories) != 0 {
				t.Errorf("edition %+v, want an empty one, unread %v", got, unread)
			}
		}
	})

	t.Run("finds neither a day without edition nor the one of another user", func(t *testing.T) {
		st, _, userID, otherID := readingStore(t)
		storetest.AddEdition(t, st, otherID, writtenOf("2026-12-16", editionTime))
		for _, date := range []string{"2026-12-15", "2026-12-16"} {
			if got, err := st.KeptEdition(t.Context(), userID, date); !errors.Is(err, store.ErrNotFound) || !reflect.DeepEqual(got, store.KeptEdition{}) {
				t.Errorf("KeptEdition of %s = %+v, %v; want ErrNotFound", date, got, err)
			}
		}
	})
}

func TestMarkEditionRead(t *testing.T) {
	t.Parallel()
	t.Run("two marks at once keep the first date", func(t *testing.T) {
		st, path, userID, _ := readingStore(t)
		edition := writtenOf("2026-12-16", editionTime)
		storetest.AddEdition(t, st, userID, edition)
		heads := make([]store.EditionHead, 8)
		errs := make([]error, len(heads))
		var wg sync.WaitGroup
		for i := range heads {
			wg.Go(func() { heads[i], errs[i] = st.MarkEditionRead(t.Context(), userID, edition.Date) })
		}
		wg.Wait()
		stored := kept(t, st, userID, edition.Date).ReadAt
		if stored == nil {
			t.Fatal("the edition is not read")
		}
		for i, head := range heads {
			if errs[i] != nil || !sameDate(head.ReadAt, *stored) || !head.MadeAt.Equal(editionTime) {
				t.Errorf("mark %d = %+v, %v; want the date kept, %v", i, head, errs[i], stored)
			}
		}
		if again := mark(t, st, userID, edition.Date); !again.Equal(*stored) {
			t.Errorf("a later mark answers %v, want %v", again, stored)
		}
		wantEditions(t, path, userID, edition) // nothing else changed
	})

	t.Run("marks neither the edition of another user of the same day nor one that does not exist", func(t *testing.T) {
		st, path, userID, otherID := readingStore(t)
		storetest.AddEdition(t, st, userID, editionOf("2026-12-16", editionTime))
		for _, date := range []string{"2026-12-15", "2026-12-16"} {
			storetest.AddEdition(t, st, otherID, editionOf(date, editionTime))
		}
		mark(t, st, userID, "2026-12-16")
		for _, date := range []string{"2026-12-14", "2026-12-15"} {
			if got, err := st.MarkEditionRead(t.Context(), userID, date); !errors.Is(err, store.ErrNotFound) || !reflect.DeepEqual(got, store.EditionHead{}) {
				t.Errorf("MarkEditionRead of %s = %+v, %v; want ErrNotFound", date, got, err)
			}
		}
		for _, date := range []string{"2026-12-15", "2026-12-16"} {
			if got := kept(t, st, otherID, date); got.ReadAt != nil {
				t.Errorf("the other user's edition of %s is read at %v", date, got.ReadAt)
			}
		}
		wantEditions(t, path, userID, editionOf("2026-12-16", editionTime))
	})
}

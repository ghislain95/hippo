package store_test

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// editionTime is when the editions of the tests are made, at 05:00 in Paris.
var editionTime = time.Date(2026, 12, 16, 4, 0, 0, 0, time.UTC)

// editionOf is an edition of date made at at: one group of two articles in general news, two of
// one article in the tech watch.
func editionOf(date string, at time.Time) store.Edition {
	told := func(name, source string) store.EditionArticle {
		return store.EditionArticle{
			Source: source, Media: "Groupe " + source, Title: "Titre " + name, URL: "https://example.com/" + name, NormalizedURL: "https://example.com/" + name,
			PublishedAt: at.Add(-time.Hour),
		}
	}
	return store.Edition{Date: date, MadeAt: at, Stories: []store.EditionStory{
		{Section: store.SectionGeneral, Articles: []store.EditionArticle{told("a", "Le Marais"), told("b", "Le Phare")}},
		{Section: store.SectionTech, Articles: []store.EditionArticle{told("c", "Octet")}},
		{Section: store.SectionTech, Articles: []store.EditionArticle{told("d", "Octet")}},
	}}
}

// wantEditions checks the editions of userID, whole.
func wantEditions(t *testing.T, path, userID string, want ...store.Edition) {
	t.Helper()
	if got := storetest.Editions(t, path, userID); !reflect.DeepEqual(got, want) {
		t.Errorf("editions\n%+v, want\n%+v", got, want)
	}
}

func TestEditionFacts(t *testing.T) {
	facts := func(t *testing.T, st *store.Store, userID string) store.EditionFacts {
		t.Helper()
		got, err := st.EditionFacts(t.Context(), userID, "2026-12-16", editionTime)
		if err != nil {
			t.Fatal(err)
		}
		return got
	}

	t.Run("a user without edition nor reading has none", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		for _, id := range []string{userID, otherID} {
			syncFeeds(t, st, id, store.FeedSync{Added: 1}, marais)
		}
		save(t, st, path, otherID, "le-marais", store.FeedReading{At: editionTime}, store.SavedReading{})
		storetest.AddEdition(t, st, otherID, editionOf("2026-12-16", editionTime))
		if got := facts(t, st, userID); got != (store.EditionFacts{}) {
			t.Errorf("facts %+v, want none of the other user's", got)
		}
		if got := facts(t, st, otherID); !got.Exists || !sameDate(got.Previous, editionTime) ||
			!sameDate(got.LastAttempt, editionTime) || !sameDate(got.LastSuccess, editionTime) {
			t.Errorf("facts of the other user %+v, want an edition and a reading", got)
		}
	})

	t.Run("the last edition is the one made last, the one of the day aside from it", func(t *testing.T) {
		st, _, userID, _ := newsStore(t)
		for _, days := range []int{-1, -4} {
			at := editionTime.AddDate(0, 0, days)
			storetest.AddEdition(t, st, userID, editionOf(at.Format(time.DateOnly), at))
		}
		if got := facts(t, st, userID); got.Exists || !sameDate(got.Previous, editionTime.AddDate(0, 0, -1)) {
			t.Errorf("facts %+v, want no edition of the day and the one of the day before", got)
		}
	})

	t.Run("only an active source counts for the last attempt, any source for the last success", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		syncFeeds(t, st, userID, store.FeedSync{Added: 3}, marais, octet, phare)
		save(t, st, path, userID, "le-marais", store.FeedReading{At: editionTime.Add(-3 * time.Hour)}, store.SavedReading{})
		if err := st.SaveReadingFailure(t.Context(), userID, storetest.Feeds(t, path, userID)["octet"].ID, editionTime.Add(-2*time.Hour), "status"); err != nil {
			t.Fatal(err)
		}
		save(t, st, path, userID, "le-phare", store.FeedReading{At: editionTime.Add(-time.Hour), NotModified: true}, store.SavedReading{})
		storetest.SetFeedActive(t, path, userID, "le-phare", false)
		if got := facts(t, st, userID); !sameDate(got.LastAttempt, editionTime.Add(-2*time.Hour)) || !sameDate(got.LastSuccess, editionTime.Add(-time.Hour)) {
			t.Errorf("facts %+v, want the failed attempt of octet and the success of le-phare", got)
		}
	})

	t.Run("what a clock that was wrong dated later than now is ignored", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		syncFeeds(t, st, userID, store.FeedSync{Added: 2}, marais, octet)
		later := editionTime.AddDate(0, 3, 0)
		save(t, st, path, userID, "le-marais", store.FeedReading{At: later}, store.SavedReading{})
		storetest.AddEdition(t, st, userID, editionOf(later.Format(time.DateOnly), later))
		if got := facts(t, st, userID); got != (store.EditionFacts{}) {
			t.Errorf("facts %+v, want none", got)
		}
		before := editionTime.Add(-time.Hour)
		save(t, st, path, userID, "octet", store.FeedReading{At: before}, store.SavedReading{})
		storetest.AddEdition(t, st, userID, editionOf("2026-12-15", before))
		if got := facts(t, st, userID); !sameDate(got.Previous, before) || !sameDate(got.LastAttempt, before) || !sameDate(got.LastSuccess, before) {
			t.Errorf("facts %+v, want those dated %v", got, before)
		}
	})
}

func TestEditionCandidates(t *testing.T) {
	oldest := editionTime.Add(-48 * time.Hour)
	// collect has the source key of userID announce, at at, one article published at published.
	collect := func(t *testing.T, st *store.Store, path, userID, key, name string, at, published time.Time) {
		t.Helper()
		e := article(name, "Un résumé.")
		if key == "le-phare" {
			e.Summary = "" // link-only
		}
		e.PublishedAt = published
		save(t, st, path, userID, key, store.FeedReading{At: at, Entries: []store.FeedEntry{e}}, store.SavedReading{Added: 1})
	}
	// titles are the articles of w, those that are new marked by a star.
	titles := func(t *testing.T, st *store.Store, userID string, w store.EditionWindow) string {
		t.Helper()
		got, err := st.EditionCandidates(t.Context(), userID, w)
		if err != nil {
			t.Fatal(err)
		}
		names := make([]string, 0, len(got))
		for _, c := range got {
			name := strings.TrimPrefix(c.Title, "Titre ")
			if c.New {
				name += "*"
			}
			names = append(names, name)
		}
		return fmt.Sprint(names)
	}

	t.Run("answers the articles of the user, with their source and media", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		bought := phare
		bought.Media = "Groupe des marais"
		syncFeeds(t, st, userID, store.FeedSync{Added: 2}, octet, bought)
		syncFeeds(t, st, otherID, store.FeedSync{Added: 1}, octet)
		at := editionTime.Add(-time.Hour)
		collect(t, st, path, userID, "octet", "a", at, at)
		collect(t, st, path, otherID, "octet", "b", at, at)
		collect(t, st, path, userID, "le-phare", "c", at, at.Add(-time.Minute))
		storetest.SetFeedActive(t, path, userID, "octet", false)
		got, err := st.EditionCandidates(t.Context(), userID, store.EditionWindow{Oldest: oldest, Now: editionTime})
		if err != nil || len(got) != 2 || got[0].ID == 0 || got[0].ID >= got[1].ID {
			t.Fatalf("EditionCandidates = %+v, %v; want two articles in the order of their ids", got, err)
		}
		for i, want := range []store.EditionCandidate{
			{Section: "tech", New: true, EditionArticle: store.EditionArticle{
				NormalizedURL: "https://example.com/a",
				Source:        "Octet", Media: "Octet", Title: "Titre a", URL: "https://example.com/a", PublishedAt: at,
			}},
			{Section: "general", New: true, EditionArticle: store.EditionArticle{
				NormalizedURL: "https://example.com/c",
				Source:        "Le Phare", Media: "Groupe des marais", Title: "Titre c", URL: "https://example.com/c", PublishedAt: at.Add(-time.Minute),
			}},
		} {
			want.ID = got[i].ID
			if got[i] != want {
				t.Errorf("article %+v, want %+v", got[i], want)
			}
		}
	})

	t.Run("the window starts 48 hours ago and ends now, the articles collected since the previous edition being new", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		syncFeeds(t, st, userID, store.FeedSync{Added: 1}, marais)
		previous := editionTime.Add(-24 * time.Hour)
		for _, a := range []struct {
			name                 string
			collected, published time.Time
		}{
			{"trop-ancien", oldest.Add(-time.Millisecond), oldest},
			{"au-debut", oldest, oldest},
			{"publie-avant", previous.Add(time.Hour), oldest.Add(-time.Millisecond)},
			{"dans-la-precedente", previous, previous},
			{"depuis", previous.Add(time.Millisecond), previous},
			{"maintenant", editionTime, editionTime},
			{"demain", editionTime.Add(time.Hour), editionTime.Add(time.Hour)},
		} {
			collect(t, st, path, userID, "le-marais", a.name, a.collected, a.published)
		}
		older := oldest.Add(-72 * time.Hour)
		for _, c := range []struct {
			previous *time.Time
			want     string
		}{
			{nil, "[au-debut* dans-la-precedente* depuis* maintenant*]"},
			{&older, "[au-debut* dans-la-precedente* depuis* maintenant*]"},
			{&previous, "[au-debut dans-la-precedente depuis* maintenant*]"},
		} {
			if got := titles(t, st, userID, store.EditionWindow{Previous: c.previous, Oldest: oldest, Now: editionTime}); got != c.want {
				t.Errorf("previous edition %v: articles %s, want %s", c.previous, got, c.want)
			}
		}
	})
}

func TestEditionCandidatesGiven(t *testing.T) {
	t.Run("a page an edition of the user gave is left out, whatever its source and the date of that edition", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		at := editionTime.Add(-time.Hour)
		for _, id := range []string{userID, otherID} {
			syncFeeds(t, st, id, store.FeedSync{Added: 2}, marais, octet)
			for _, key := range []string{"le-marais", "octet"} {
				entries := []store.FeedEntry{article("donne", ""), article("autre-"+key, "")}
				save(t, st, path, id, key, store.FeedReading{At: at, Entries: entries}, store.SavedReading{Added: 2})
			}
		}
		given := editionOf("2026-12-20", editionTime.AddDate(0, 0, 4)) // by a clock that was ahead
		given.Stories[0].Articles[0].NormalizedURL = article("donne", "").NormalizedURL
		storetest.AddEdition(t, st, userID, given)
		for id, want := range map[string]int{userID: 2, otherID: 4} {
			got, err := st.EditionCandidates(t.Context(), id, store.EditionWindow{Oldest: editionTime.Add(-48 * time.Hour), Now: editionTime})
			if err != nil || len(got) != want {
				t.Errorf("EditionCandidates = %+v, %v; want %d articles", got, err, want)
			}
		}
	})
}

func TestSaveEdition(t *testing.T) {
	t.Run("keeps the edition with its groups and articles in order, one a day for each user", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		edition, others := editionOf("2026-12-16", editionTime), editionOf("2026-12-16", editionTime)
		others.Unread, others.Stories = true, nil
		storetest.AddEdition(t, st, userID, edition)
		storetest.AddEdition(t, st, otherID, others)
		err := st.SaveEdition(t.Context(), userID, editionOf("2026-12-16", editionTime.Add(time.Hour)))
		if err == nil || strings.Contains(err.Error(), "Titre") || strings.Contains(err.Error(), "2026") {
			t.Errorf("a second edition of the day: %v, want a refusal that holds no value", err)
		}
		wantEditions(t, path, userID, edition)
		wantEditions(t, path, otherID, others)
	})

	t.Run("an edition is saved whole or not at all", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		edition := editionOf("2026-12-16", editionTime)
		allow := storetest.RefuseEditionWrites(t, path)
		if err := st.SaveEdition(t.Context(), userID, edition); err == nil {
			t.Error("SaveEdition succeeded, want the refusal")
		}
		wantEditions(t, path, userID)
		allow()
		ctx, cancel := context.WithCancel(t.Context())
		cancel()
		if err := st.SaveEdition(ctx, userID, edition); !errors.Is(err, context.Canceled) {
			t.Errorf("SaveEdition = %v, want the cancellation", err)
		}
		wantEditions(t, path, userID)
		storetest.AddEdition(t, st, userID, edition)
		wantEditions(t, path, userID, edition)
	})
}

func TestPurgeEditions(t *testing.T) {
	t.Run("deletes the editions made before the cutoff, of every user, with all they hold", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		cutoff := editionTime
		kept := editionOf("2026-12-16", cutoff)
		for _, id := range []string{userID, otherID} {
			storetest.AddEdition(t, st, id, editionOf("2026-12-15", cutoff.Add(-time.Millisecond)))
			storetest.AddEdition(t, st, id, kept)
		}
		for _, want := range []int{2, 0} {
			if n, err := st.PurgeEditions(t.Context(), cutoff); err != nil || n != want {
				t.Errorf("PurgeEditions = %d, %v; want %d", n, err, want)
			}
		}
		wantEditions(t, path, userID, kept)
		wantEditions(t, path, otherID, kept)
		// The cascade of the driver of go.mod (design D6): no group nor article is left behind.
		db := rawDB(t, path)
		for table, want := range map[string]int{"edition_stories": 6, "edition_articles": 8} {
			if got := len(tableRows(t, db, table)); got != want {
				t.Errorf("%d rows in %s, want the %d of the two editions kept", got, table, want)
			}
		}
	})
}

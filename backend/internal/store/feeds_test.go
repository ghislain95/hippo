package store_test

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The sources of the tests, fictional.
var (
	marais = store.FeedSource{Key: "le-marais", Name: "Le Marais", Media: "Le Marais", Section: "general", URL: "https://le-marais.example.com/feed"}
	octet  = store.FeedSource{Key: "octet", Name: "Octet", Media: "Octet", Section: "tech", URL: "https://octet.example.com/feed"}
	phare  = store.FeedSource{Key: "le-phare", Name: "Le Phare", Media: "Le Phare", Section: "general", URL: "https://le-phare.example.com/feed", LinkOnly: true}
)

// feedTime is the time of the first reading of the tests.
var feedTime = time.Date(2026, 12, 15, 6, 0, 0, 0, time.UTC)

// newsStore is a new database with its two users.
func newsStore(t *testing.T) (st *store.Store, path, userID, otherID string) {
	t.Helper()
	st, path = storetest.OpenWithPath(t)
	return st, path, newUser(t, st, "owner"), newUser(t, st, "other")
}

// article is an entry of a feed named name, published an hour before feedTime.
func article(name, summary string) store.FeedEntry {
	url := "https://example.com/" + name
	return store.FeedEntry{URL: url, NormalizedURL: url, Title: "Titre " + name, Summary: summary, PublishedAt: feedTime.Add(-time.Hour)}
}

// save saves reading of the source key of userID, and checks what the store counted.
func save(t *testing.T, st *store.Store, path, userID, key string, reading store.FeedReading, want store.SavedReading) {
	t.Helper()
	got, err := st.SaveReading(t.Context(), userID, storetest.Feeds(t, path, userID)[key].ID, reading)
	if err != nil || got != want {
		t.Fatalf("SaveReading(%s) = %+v, %v; want %+v", key, got, err, want)
	}
}

func sameDate(got *time.Time, want time.Time) bool { return got != nil && got.Equal(want) }

func TestActiveFeeds(t *testing.T) {
	t.Parallel()
	t.Run("a source that is not general is read while a topic of its user uses it", func(t *testing.T) {
		st, _, userID, otherID := newsStore(t)
		storetest.StartNews(t, st, userID, marais, octet)
		storetest.StartNews(t, st, otherID, marais, octet)
		read := func(id string) (keys []string) {
			t.Helper()
			feeds, err := st.ActiveFeeds(t.Context(), id)
			if err != nil {
				t.Fatal(err)
			}
			for _, f := range feeds {
				keys = append(keys, f.Key)
			}
			return keys
		}
		if got := read(userID); !slices.Equal(got, []string{"le-marais", "octet"}) {
			t.Errorf("sources to read %v, want both", got)
		}
		storetest.StopTopic(t, st, userID, "Java et JVM")
		if got := read(userID); !slices.Equal(got, []string{"le-marais"}) {
			t.Errorf("sources to read %v, want the general one alone", got)
		}
		if got := read(otherID); !slices.Equal(got, []string{"le-marais", "octet"}) {
			t.Errorf("sources of the other user to read %v, want both", got)
		}
	})

	t.Run("answers the active sources of the user, with what a reading needs", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		storetest.StartNews(t, st, userID, marais, octet, phare)
		storetest.StartNews(t, st, otherID, octet)
		storetest.SetFeedActive(t, st, userID, "octet", false)
		save(t, st, path, userID, "le-phare", store.FeedReading{At: feedTime, ETag: `"v1"`, LastModified: "hier"}, store.SavedReading{})
		failed := feedTime.Add(2 * time.Hour)
		if err := st.SaveReadingFailure(t.Context(), userID, storetest.Feeds(t, path, userID)["le-phare"].ID, store.ReadingFailure{At: failed, Reason: "timeout"}); err != nil {
			t.Fatal(err)
		}
		feeds, err := st.ActiveFeeds(t.Context(), userID)
		if err != nil || len(feeds) != 2 || feeds[0].Key != "le-marais" || feeds[1].Key != "le-phare" {
			t.Fatalf("ActiveFeeds = %+v, %v; want le-marais and le-phare", feeds, err)
		}
		if f := feeds[0]; f.URL != marais.URL || f.LinkOnly || f.ETag != "" || f.LastAttemptAt != nil || f.FailingSince != nil {
			t.Errorf("source %+v, want le-marais never read", f)
		}
		if f := feeds[1]; !f.LinkOnly || f.ETag != `"v1"` || f.LastModified != "hier" || !sameDate(f.LastAttemptAt, failed) ||
			!sameDate(f.FailingSince, failed) || f.FailureReason != "timeout" {
			t.Errorf("source %+v, want the facts of le-phare", f)
		}
	})
}

func TestSaveReading(t *testing.T) {
	t.Parallel()
	// one is a user with the source le-marais.
	one := func(t *testing.T) (st *store.Store, path, userID string) {
		st, path, userID, _ = newsStore(t)
		storetest.StartNews(t, st, userID, marais)
		return st, path, userID
	}

	t.Run("updates a title or a summary where it differs, never the link nor the dates", func(t *testing.T) {
		st, path, userID := one(t)
		save(t, st, path, userID, "le-marais", store.FeedReading{At: feedTime, Entries: []store.FeedEntry{
			article("a", "Un résumé."), article("b", ""), article("c", "Inchangé."), article("d", "Retiré."),
		}}, store.SavedReading{Added: 4})

		later := func(e store.FeedEntry) store.FeedEntry {
			e.URL += "?utm_source=fil"
			e.PublishedAt = e.PublishedAt.Add(time.Hour)
			return e
		}
		retitled := later(article("a", "Un résumé."))
		retitled.Title = "Un autre titre"
		save(t, st, path, userID, "le-marais", store.FeedReading{At: feedTime.Add(2 * time.Hour), Entries: []store.FeedEntry{
			retitled, later(article("b", "Ajouté.")), later(article("c", "Inchangé.")), later(article("d", "")), article("e", ""),
		}}, store.SavedReading{Added: 1, Updated: 3})

		entries := storetest.FeedEntries(t, path, userID)
		if len(entries) != 5 {
			t.Fatalf("%d articles, want 5", len(entries))
		}
		for i, want := range []struct{ title, summary string }{
			{"Un autre titre", "Un résumé."}, {"Titre b", "Ajouté."}, {"Titre c", "Inchangé."}, {"Titre d", ""},
		} {
			e := entries[i]
			if e.Title != want.title || e.Summary != want.summary {
				t.Errorf("article %d is %q, %q; want %q, %q", i, e.Title, e.Summary, want.title, want.summary)
			}
			if e.URL != e.NormalizedURL || !e.Published.Equal(feedTime.Add(-time.Hour)) || !e.Collected.Equal(feedTime) {
				t.Errorf("article %+v, want its first link and dates", e)
			}
		}
		if !entries[4].Collected.Equal(feedTime.Add(2 * time.Hour)) {
			t.Errorf("the new article is collected at %v", entries[4].Collected)
		}
	})

	t.Run("stores the validators, leaves them on an unchanged reading, clears them without any", func(t *testing.T) {
		st, path, userID := one(t)
		const date = "Tue, 15 Dec 2026 05:00:00 GMT"
		facts := func() storetest.FeedRow { return storetest.Feeds(t, path, userID)["le-marais"] }

		save(t, st, path, userID, "le-marais", store.FeedReading{At: feedTime, ETag: `"v1"`, LastModified: date}, store.SavedReading{})
		if f := facts(); f.ETag != `"v1"` || f.LastModified != date || !sameDate(f.LastAttempt, feedTime) || !sameDate(f.LastSuccess, feedTime) {
			t.Errorf("after a complete reading: %+v", f)
		}
		second := feedTime.Add(2 * time.Hour)
		save(t, st, path, userID, "le-marais", store.FeedReading{At: second, NotModified: true}, store.SavedReading{})
		if f := facts(); f.ETag != `"v1"` || f.LastModified != date || !sameDate(f.LastSuccess, second) {
			t.Errorf("after an unchanged reading: %+v", f)
		}
		third := second.Add(2 * time.Hour)
		save(t, st, path, userID, "le-marais", store.FeedReading{At: third}, store.SavedReading{})
		if f := facts(); f.ETag != "" || f.LastModified != "" || !sameDate(f.LastSuccess, third) {
			t.Errorf("after a reading without validator: %+v", f)
		}
	})

	t.Run("the latest article is the latest one ever announced, a date to come by a wrong clock aside", func(t *testing.T) {
		st, path, userID := one(t)
		want := func(what string, date time.Time) {
			t.Helper()
			f := storetest.Feeds(t, path, userID)["le-marais"]
			if date.IsZero() != (f.LatestArticle == nil) || !date.IsZero() && !sameDate(f.LatestArticle, date) {
				t.Errorf("%s: latest article %v, want %v", what, f.LatestArticle, date)
			}
		}
		read := func(at, latest time.Time, unchanged bool) {
			t.Helper()
			save(t, st, path, userID, "le-marais", store.FeedReading{At: at, LatestArticle: latest, NotModified: unchanged}, store.SavedReading{})
		}
		read(feedTime, time.Time{}, false)
		want("a feed without any entry", time.Time{})
		old := feedTime.AddDate(0, 0, -99)
		read(feedTime.Add(time.Hour), old, false)
		want("an entry too old to be kept", old)
		read(feedTime.Add(2*time.Hour), old.AddDate(0, 0, -1), false)
		want("an older one", old)
		read(feedTime.Add(3*time.Hour), time.Time{}, true)
		want("an unchanged feed", old)
		read(feedTime.AddDate(0, 3, 0), feedTime.AddDate(0, 2, 0), false)
		read(feedTime.Add(4*time.Hour), old, false)
		want("after a clock ahead", old)
	})

	t.Run("a failure keeps its first date, the last class and the validators, and a success clears it", func(t *testing.T) {
		st, path, userID := one(t)
		save(t, st, path, userID, "le-marais", store.FeedReading{At: feedTime, ETag: `"v1"`}, store.SavedReading{})
		id := storetest.Feeds(t, path, userID)["le-marais"].ID
		first, second := feedTime.Add(2*time.Hour), feedTime.Add(4*time.Hour)
		for _, failure := range []struct {
			at     time.Time
			reason string
		}{{first, "status"}, {second, "timeout"}} {
			if err := st.SaveReadingFailure(t.Context(), userID, id, store.ReadingFailure{At: failure.at, Reason: failure.reason}); err != nil {
				t.Fatal(err)
			}
		}
		f := storetest.Feeds(t, path, userID)["le-marais"]
		if !sameDate(f.FailingSince, first) || f.FailureReason != "timeout" || !sameDate(f.LastAttempt, second) ||
			!sameDate(f.LastSuccess, feedTime) || f.ETag != `"v1"` {
			t.Errorf("failing source %+v", f)
		}
		save(t, st, path, userID, "le-marais", store.FeedReading{At: second.Add(2 * time.Hour), NotModified: true}, store.SavedReading{})
		if f := storetest.Feeds(t, path, userID)["le-marais"]; f.FailingSince != nil || f.FailureReason != "" {
			t.Errorf("source %+v, want no longer failing", f)
		}
	})

	t.Run("a failure dated after this one, by a clock that was wrong, takes its date", func(t *testing.T) {
		st, path, userID := one(t)
		id := storetest.Feeds(t, path, userID)["le-marais"].ID
		for _, at := range []time.Time{feedTime.AddDate(0, 3, 0), feedTime} {
			if err := st.SaveReadingFailure(t.Context(), userID, id, store.ReadingFailure{At: at, Reason: "status"}); err != nil {
				t.Fatal(err)
			}
		}
		if f := storetest.Feeds(t, path, userID)["le-marais"]; !sameDate(f.FailingSince, feedTime) {
			t.Errorf("failing since %v, want %v", f.FailingSince, feedTime)
		}
	})

	t.Run("a failure after a reading dated in the future clears the validators", func(t *testing.T) {
		st, path, userID := one(t)
		save(t, st, path, userID, "le-marais", store.FeedReading{At: feedTime.AddDate(0, 3, 0), ETag: `"v1"`, LastModified: "hier"}, store.SavedReading{})
		if err := st.SaveReadingFailure(t.Context(), userID, storetest.Feeds(t, path, userID)["le-marais"].ID, store.ReadingFailure{At: feedTime, Reason: "status"}); err != nil {
			t.Fatal(err)
		}
		if f := storetest.Feeds(t, path, userID)["le-marais"]; f.ETag != "" || f.LastModified != "" || !sameDate(f.LastAttempt, feedTime) {
			t.Errorf("source %+v, want its validators cleared and its last attempt dated right", f)
		}
	})

	t.Run("articles and facts are saved together or not at all", func(t *testing.T) {
		st, path, userID := one(t)
		id := storetest.Feeds(t, path, userID)["le-marais"].ID
		refused := article("b", strings.Repeat("a", 1001)) // beyond the limit of the table
		_, err := st.SaveReading(t.Context(), userID, id, store.FeedReading{At: feedTime, ETag: `"v1"`, Entries: []store.FeedEntry{article("a", ""), refused}})
		if err == nil || strings.Contains(err.Error(), "Titre") {
			t.Errorf("SaveReading = %v, want a refusal that holds no content", err)
		}
		if entries := storetest.FeedEntries(t, path, userID); len(entries) != 0 {
			t.Errorf("articles %+v, want none", entries)
		}
		if f := storetest.Feeds(t, path, userID)["le-marais"]; f.ETag != "" || f.LastAttempt != nil || f.LastSuccess != nil {
			t.Errorf("source %+v, want never read", f)
		}
	})

	t.Run("a context done saves nothing", func(t *testing.T) {
		st, path, userID := one(t)
		ctx, cancel := context.WithCancel(t.Context())
		cancel()
		id := storetest.Feeds(t, path, userID)["le-marais"].ID
		if _, err := st.SaveReading(ctx, userID, id, store.FeedReading{At: feedTime}); !errors.Is(err, context.Canceled) {
			t.Errorf("SaveReading = %v, want the cancellation", err)
		}
		if f := storetest.Feeds(t, path, userID)["le-marais"]; f.LastAttempt != nil {
			t.Errorf("source %+v, want never read", f)
		}
	})

	t.Run("another user's source is refused", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		storetest.StartNews(t, st, otherID, marais)
		id := storetest.Feeds(t, path, otherID)["le-marais"].ID
		if _, err := st.SaveReading(t.Context(), userID, id, store.FeedReading{At: feedTime, Entries: []store.FeedEntry{article("a", "")}}); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("SaveReading = %v, want ErrNotFound", err)
		}
		if err := st.SaveReadingFailure(t.Context(), userID, id, store.ReadingFailure{At: feedTime, Reason: "status"}); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("SaveReadingFailure = %v, want ErrNotFound", err)
		}
		if f := storetest.Feeds(t, path, otherID)["le-marais"]; f.LastAttempt != nil || f.FailingSince != nil {
			t.Errorf("source of the other user %+v, want untouched", f)
		}
		if n := len(storetest.FeedEntries(t, path, userID)) + len(storetest.FeedEntries(t, path, otherID)); n != 0 {
			t.Errorf("%d articles, want none", n)
		}
	})
}

func TestPurgeFeedEntries(t *testing.T) {
	t.Parallel()
	t.Run("clears the validators of the sources not asked for a week, the sign of a wrong clock", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		storetest.StartNews(t, st, userID, marais, octet)
		now := feedTime.AddDate(0, 0, 25)
		save(t, st, path, userID, "le-marais", store.FeedReading{At: now.Add(-7*24*time.Hour - time.Second), ETag: `"v1"`, LastModified: "hier"}, store.SavedReading{})
		save(t, st, path, userID, "octet", store.FeedReading{At: now.Add(-7 * 24 * time.Hour), ETag: `"v1"`, LastModified: "hier"}, store.SavedReading{})
		if _, err := st.PurgeFeedEntries(t.Context(), now.Add(-store.FeedEntryRetention)); err != nil {
			t.Fatal(err)
		}
		feeds := storetest.Feeds(t, path, userID)
		if f := feeds["le-marais"]; f.ETag != "" || f.LastModified != "" || f.LastAttempt == nil || f.LastSuccess == nil {
			t.Errorf("source %+v, want its validators cleared, and them only", f)
		}
		if f := feeds["octet"]; f.ETag != `"v1"` || f.LastModified != "hier" {
			t.Errorf("source %+v, want its validators kept", f)
		}
	})

	t.Run("deletes the articles collected before the cutoff, of every user, and nothing else", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		for _, id := range []string{userID, otherID} {
			storetest.StartNews(t, st, id, marais)
			save(t, st, path, id, "le-marais", store.FeedReading{At: feedTime, Entries: []store.FeedEntry{article("ancien", "")}}, store.SavedReading{Added: 1})
			// Published long before, collected at the cutoff: the collection counts.
			save(t, st, path, id, "le-marais", store.FeedReading{At: feedTime.Add(time.Hour), Entries: []store.FeedEntry{article("recent", "")}}, store.SavedReading{Added: 1})
		}
		for _, want := range []int{2, 0} {
			if n, err := st.PurgeFeedEntries(t.Context(), feedTime.Add(time.Hour)); err != nil || n != want {
				t.Errorf("PurgeFeedEntries = %d, %v; want %d", n, err, want)
			}
		}
		for _, id := range []string{userID, otherID} {
			if entries := storetest.FeedEntries(t, path, id); len(entries) != 1 || entries[0].Title != "Titre recent" {
				t.Errorf("articles %+v, want the recent one", entries)
			}
			if f := storetest.Feeds(t, path, id)["le-marais"]; !f.Active || f.LastSuccess == nil {
				t.Errorf("source %+v, want untouched", f)
			}
		}
	})
}

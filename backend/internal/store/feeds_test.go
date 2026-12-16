package store_test

import (
	"context"
	"errors"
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

// syncFeeds gives userID the sources, and checks what the store counted.
func syncFeeds(t *testing.T, st *store.Store, userID string, want store.FeedSync, sources ...store.FeedSource) {
	t.Helper()
	got, err := st.SyncFeeds(t.Context(), userID, sources)
	if err != nil || got != want {
		t.Fatalf("SyncFeeds = %+v, %v; want %+v", got, err, want)
	}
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

func TestSyncFeeds(t *testing.T) {
	// failingMarais is a user whose source le-marais was read with validators, then failed.
	failingMarais := func(t *testing.T) (st *store.Store, path, userID string) {
		st, path, userID, _ = newsStore(t)
		syncFeeds(t, st, userID, store.FeedSync{Added: 2}, marais, octet)
		save(t, st, path, userID, "le-marais", store.FeedReading{
			At: feedTime, ETag: `"v1"`, LastModified: "Tue, 15 Dec 2026 05:00:00 GMT", Entries: []store.FeedEntry{article("a", "Un résumé.")},
		}, store.SavedReading{Added: 1})
		if err := st.SaveReadingFailure(t.Context(), userID, storetest.Feeds(t, path, userID)["le-marais"].ID, feedTime.Add(2*time.Hour), "status"); err != nil {
			t.Fatal(err)
		}
		return st, path, userID
	}
	// wantReset checks that the source is to read at once and in full, its last success kept.
	wantReset := func(t *testing.T, f storetest.FeedRow) {
		t.Helper()
		if f.ETag != "" || f.LastModified != "" || f.LastAttempt != nil || f.FailingSince != nil || f.FailureReason != "" {
			t.Errorf("source %+v, want its validators, last attempt and failure cleared", f)
		}
		if !sameDate(f.LastSuccess, feedTime) {
			t.Errorf("last success %v, want %v kept", f.LastSuccess, feedTime)
		}
	}

	t.Run("inserts the unknown sources, active, then changes nothing", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		syncFeeds(t, st, userID, store.FeedSync{Added: 3}, marais, octet, phare)
		syncFeeds(t, st, userID, store.FeedSync{}, marais, octet, phare)
		feeds := storetest.Feeds(t, path, userID)
		if len(feeds) != 3 {
			t.Fatalf("%d sources, want 3", len(feeds))
		}
		for _, want := range []store.FeedSource{marais, octet, phare} {
			f := feeds[want.Key]
			got := store.FeedSource{Key: f.Key, Name: f.Name, Media: f.Media, Section: f.Section, URL: f.URL, LinkOnly: f.LinkOnly}
			if got != want || !f.Active || f.LastAttempt != nil {
				t.Errorf("source %+v, want %+v active and never read", f, want)
			}
		}
	})

	t.Run("a new name or section keeps the facts of the readings", func(t *testing.T) {
		st, path, userID := failingMarais(t)
		before := storetest.Feeds(t, path, userID)["le-marais"]
		renamed := marais
		renamed.Name, renamed.Section = "Le Grand Marais", "tech"
		syncFeeds(t, st, userID, store.FeedSync{Changed: 1}, renamed, octet)
		after := storetest.Feeds(t, path, userID)["le-marais"]
		if after.Name != "Le Grand Marais" || after.Section != "tech" {
			t.Errorf("source %+v, want its new name and section", after)
		}
		if after.ETag != before.ETag || after.FailureReason != "status" || !sameDate(after.LastAttempt, *before.LastAttempt) ||
			!sameDate(after.FailingSince, *before.FailingSince) {
			t.Errorf("source %+v, want the facts of %+v", after, before)
		}
	})

	t.Run("a new media alone rewrites the source and keeps its validators", func(t *testing.T) {
		st, path, userID := failingMarais(t)
		before := storetest.Feeds(t, path, userID)["le-marais"]
		bought := marais
		bought.Media = "Groupe des marais"
		syncFeeds(t, st, userID, store.FeedSync{Changed: 1}, bought, octet)
		after := storetest.Feeds(t, path, userID)["le-marais"]
		if after.Media != "Groupe des marais" || after.ETag != `"v1"` || after.LastModified != before.LastModified ||
			!sameDate(after.LastAttempt, *before.LastAttempt) || !sameDate(after.FailingSince, *before.FailingSince) {
			t.Errorf("source %+v, want its new media and the facts of %+v", after, before)
		}
		syncFeeds(t, st, userID, store.FeedSync{}, bought, octet)
	})

	t.Run("a new address has the source read at once and in full, its articles kept", func(t *testing.T) {
		st, path, userID := failingMarais(t)
		moved := marais
		moved.URL = "https://le-marais.example.com/nouveau"
		syncFeeds(t, st, userID, store.FeedSync{Changed: 1}, moved, octet)
		f := storetest.Feeds(t, path, userID)["le-marais"]
		wantReset(t, f)
		if f.URL != moved.URL {
			t.Errorf("address %q, want %q", f.URL, moved.URL)
		}
		if entries := storetest.FeedEntries(t, path, userID); len(entries) != 1 || entries[0].Summary != "Un résumé." {
			t.Errorf("articles %+v, want the one kept with its summary", entries)
		}
	})

	t.Run("a change to link-only erases the summaries, and back has the source read in full", func(t *testing.T) {
		st, path, userID := failingMarais(t)
		save(t, st, path, userID, "octet", store.FeedReading{At: feedTime, Entries: []store.FeedEntry{article("b", "Un autre.")}}, store.SavedReading{Added: 1})
		links := marais
		links.LinkOnly = true
		syncFeeds(t, st, userID, store.FeedSync{Changed: 1}, links, octet)
		wantReset(t, storetest.Feeds(t, path, userID)["le-marais"])
		entries := storetest.FeedEntries(t, path, userID)
		if len(entries) != 2 || entries[0].Summary != "" || !entries[0].LinkOnly || entries[1].Summary != "Un autre." {
			t.Fatalf("articles %+v, want the first without summary, the other source's untouched", entries)
		}

		syncFeeds(t, st, userID, store.FeedSync{Changed: 1}, marais, octet)
		wantReset(t, storetest.Feeds(t, path, userID)["le-marais"])
		save(t, st, path, userID, "le-marais", store.FeedReading{At: feedTime, Entries: []store.FeedEntry{article("a", "Un résumé.")}}, store.SavedReading{Updated: 1})
		if entries := storetest.FeedEntries(t, path, userID); entries[0].Summary != "Un résumé." || entries[0].LinkOnly {
			t.Errorf("article %+v, want its summary back", entries[0])
		}
	})

	t.Run("a key gone is turned off once, its articles kept, and active is left alone", func(t *testing.T) {
		st, path, userID := failingMarais(t)
		syncFeeds(t, st, userID, store.FeedSync{Deactivated: 1}, octet)
		syncFeeds(t, st, userID, store.FeedSync{}, octet)
		if f := storetest.Feeds(t, path, userID)["le-marais"]; f.Active {
			t.Errorf("source %+v, want inactive", f)
		}
		if entries := storetest.FeedEntries(t, path, userID); len(entries) != 1 {
			t.Errorf("%d articles, want 1 kept", len(entries))
		}
		syncFeeds(t, st, userID, store.FeedSync{}, marais, octet)
		if f := storetest.Feeds(t, path, userID)["le-marais"]; f.Active {
			t.Errorf("source %+v, want still inactive: active is the user's", f)
		}
	})

	t.Run("a second user is left untouched", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		syncFeeds(t, st, userID, store.FeedSync{Added: 1}, marais)
		syncFeeds(t, st, otherID, store.FeedSync{Added: 1}, marais)
		save(t, st, path, otherID, "le-marais", store.FeedReading{At: feedTime, ETag: `"v1"`, Entries: []store.FeedEntry{article("a", "Un résumé.")}}, store.SavedReading{Added: 1})
		links := marais
		links.LinkOnly, links.URL = true, "https://le-marais.example.com/nouveau"
		syncFeeds(t, st, userID, store.FeedSync{Changed: 1}, links)
		syncFeeds(t, st, userID, store.FeedSync{Deactivated: 1})
		f := storetest.Feeds(t, path, otherID)["le-marais"]
		if f.URL != marais.URL || f.LinkOnly || !f.Active || f.ETag != `"v1"` {
			t.Errorf("source of the other user %+v, want unchanged", f)
		}
		if entries := storetest.FeedEntries(t, path, otherID); len(entries) != 1 || entries[0].Summary != "Un résumé." {
			t.Errorf("articles of the other user %+v, want unchanged", entries)
		}
	})
}

func TestActiveFeeds(t *testing.T) {
	t.Run("answers the active sources of the user, with what a reading needs", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		syncFeeds(t, st, userID, store.FeedSync{Added: 3}, marais, octet, phare)
		syncFeeds(t, st, otherID, store.FeedSync{Added: 1}, octet)
		storetest.SetFeedActive(t, path, userID, "octet", false)
		save(t, st, path, userID, "le-phare", store.FeedReading{At: feedTime, ETag: `"v1"`, LastModified: "hier"}, store.SavedReading{})
		failed := feedTime.Add(2 * time.Hour)
		if err := st.SaveReadingFailure(t.Context(), userID, storetest.Feeds(t, path, userID)["le-phare"].ID, failed, "timeout"); err != nil {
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
	// one is a user with the source le-marais.
	one := func(t *testing.T) (st *store.Store, path, userID string) {
		st, path, userID, _ = newsStore(t)
		syncFeeds(t, st, userID, store.FeedSync{Added: 1}, marais)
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

	t.Run("a failure keeps its first date, the last class and the validators, and a success clears it", func(t *testing.T) {
		st, path, userID := one(t)
		save(t, st, path, userID, "le-marais", store.FeedReading{At: feedTime, ETag: `"v1"`}, store.SavedReading{})
		id := storetest.Feeds(t, path, userID)["le-marais"].ID
		first, second := feedTime.Add(2*time.Hour), feedTime.Add(4*time.Hour)
		for _, failure := range []struct {
			at     time.Time
			reason string
		}{{first, "status"}, {second, "timeout"}} {
			if err := st.SaveReadingFailure(t.Context(), userID, id, failure.at, failure.reason); err != nil {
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
			if err := st.SaveReadingFailure(t.Context(), userID, id, at, "status"); err != nil {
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
		if err := st.SaveReadingFailure(t.Context(), userID, storetest.Feeds(t, path, userID)["le-marais"].ID, feedTime, "status"); err != nil {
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
		syncFeeds(t, st, otherID, store.FeedSync{Added: 1}, marais)
		id := storetest.Feeds(t, path, otherID)["le-marais"].ID
		if _, err := st.SaveReading(t.Context(), userID, id, store.FeedReading{At: feedTime, Entries: []store.FeedEntry{article("a", "")}}); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("SaveReading = %v, want ErrNotFound", err)
		}
		if err := st.SaveReadingFailure(t.Context(), userID, id, feedTime, "status"); !errors.Is(err, store.ErrNotFound) {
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
	t.Run("clears the validators of the sources not asked for a week, the sign of a wrong clock", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		syncFeeds(t, st, userID, store.FeedSync{Added: 2}, marais, octet)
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
			syncFeeds(t, st, id, store.FeedSync{Added: 1}, marais)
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

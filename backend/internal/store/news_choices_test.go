package store_test

import (
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// What the catalogue gives and corrects (news-sources design D1). The scenarios of
// openspec/specs/news-collection/spec.md run through the service (internal/news).

// apply applies catalogue to userID, and checks what the store counted.
func apply(t *testing.T, st *store.Store, userID string, catalogue store.FeedCatalogue, want store.AppliedCatalogue) {
	t.Helper()
	got, err := st.ApplyCatalogue(t.Context(), userID, catalogue)
	if err != nil || got != want {
		t.Fatalf("ApplyCatalogue = %+v, %v; want %+v", got, err, want)
	}
}

func TestApplyCatalogue(t *testing.T) {
	correct := func(sources ...store.FeedSource) store.FeedCatalogue { return storetest.CatalogueOf(nil, sources...) }
	// readThenFail has the source le-marais read with validators, then fail.
	readThenFail := func(t *testing.T, st *store.Store, path, userID string, added int) {
		t.Helper()
		save(t, st, path, userID, "le-marais", store.FeedReading{
			At: feedTime, ETag: `"v1"`, LastModified: "Tue, 15 Dec 2026 05:00:00 GMT", Entries: []store.FeedEntry{article("a", "Un résumé.")},
		}, store.SavedReading{Added: added})
		if err := st.SaveReadingFailure(t.Context(), userID, storetest.Feeds(t, path, userID)["le-marais"].ID, store.ReadingFailure{At: feedTime.Add(2 * time.Hour), Reason: "status"}); err != nil {
			t.Fatal(err)
		}
	}
	// failingMarais is a user whose source le-marais was read with validators, then failed.
	failingMarais := func(t *testing.T) (st *store.Store, path, userID string) {
		t.Helper()
		st, path, userID, _ = newsStore(t)
		storetest.StartNews(t, st, userID, marais, octet)
		readThenFail(t, st, path, userID, 1)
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

	t.Run("gives the starting sources, active, and topics with their links, then changes nothing", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		described := octet
		described.Site, described.Language = "octet.example.com", "fr"
		proposed := store.FeedSource{Key: "pixel", Name: "Pixel", Media: "Pixel", Section: "tech", URL: "https://pixel.example.com/feed"}
		catalogue := store.FeedCatalogue{
			Known: []store.FeedSource{marais, described, phare, proposed}, Starting: []string{"le-marais", "octet", "le-phare"},
			Topics: []store.StartingTopic{
				{Key: "java", Name: "Java et JVM", Text: "Un texte.", Feeds: []string{"octet"}},
				{Key: "ai", Name: "IA pour le dev", Text: "Un autre.", Feeds: []string{"octet"}},
			},
		}
		apply(t, st, userID, catalogue, store.AppliedCatalogue{Started: true, Topics: 2, Added: 3, Links: 2})
		apply(t, st, userID, catalogue, store.AppliedCatalogue{})
		feeds := storetest.Feeds(t, path, userID)
		if len(feeds) != 3 {
			t.Fatalf("%d sources, want 3", len(feeds))
		}
		for _, want := range []store.FeedSource{marais, described, phare} {
			f := feeds[want.Key]
			got := store.FeedSource{Key: f.Key, Name: f.Name, Media: f.Media, Section: f.Section, URL: f.URL, Site: f.Site, Language: f.Language, LinkOnly: f.LinkOnly}
			if got != want || !f.Active || f.LastAttempt != nil || f.OwnAddress {
				t.Errorf("source %+v, want %+v active and never read", f, want)
			}
		}
		topics, err := st.Topics(t.Context(), userID)
		if err != nil || len(topics) != 2 || topics[0].ID == 0 {
			t.Fatalf("Topics = %+v, %v; want two", topics, err)
		}
		for i, want := range []store.Topic{{Key: "java", Name: "Java et JVM", Text: "Un texte."}, {Key: "ai", Name: "IA pour le dev", Text: "Un autre."}} {
			want.ID = topics[i].ID
			if topics[i] != want {
				t.Errorf("topic %+v, want %+v", topics[i], want)
			}
		}
		if links, want := storetest.FeedTopics(t, path, userID), map[string][]string{"octet": {"java", "ai"}}; !reflect.DeepEqual(links, want) {
			t.Errorf("links %v, want %v", links, want)
		}
		if topics, err := st.Topics(t.Context(), otherID); err != nil || len(topics) != 0 || len(storetest.Feeds(t, path, otherID)) != 0 {
			t.Errorf("topics of the other user %+v, %v; want none, nor any source", topics, err)
		}
	})

	t.Run("a new name, media or site keeps the facts of the readings, and the section is never written", func(t *testing.T) {
		st, path, userID := failingMarais(t)
		before := storetest.Feeds(t, path, userID)["le-marais"]
		renamed := marais
		renamed.Name, renamed.Media, renamed.Site, renamed.Language, renamed.Section = "Le Grand Marais", "Groupe des marais", "marais.example.com", "fr", "tech"
		apply(t, st, userID, correct(renamed, octet), store.AppliedCatalogue{Changed: 1})
		after := storetest.Feeds(t, path, userID)["le-marais"]
		if after.Name != renamed.Name || after.Media != renamed.Media || after.Site != renamed.Site || after.Language != "fr" || after.Section != "general" {
			t.Errorf("source %+v, want the facts of the catalogue and its own section", after)
		}
		if after.ETag != before.ETag || after.LastModified != before.LastModified || after.FailureReason != "status" ||
			!sameDate(after.LastAttempt, *before.LastAttempt) || !sameDate(after.FailingSince, *before.FailingSince) {
			t.Errorf("source %+v, want the facts of %+v", after, before)
		}
		apply(t, st, userID, correct(renamed, octet), store.AppliedCatalogue{})
	})

	t.Run("a new address has the source read at once and in full, its articles kept", func(t *testing.T) {
		st, path, userID := failingMarais(t)
		moved := marais
		moved.URL = "https://le-marais.example.com/nouveau"
		apply(t, st, userID, correct(moved, octet), store.AppliedCatalogue{Changed: 1})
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
		apply(t, st, userID, correct(links, octet), store.AppliedCatalogue{Changed: 1})
		wantReset(t, storetest.Feeds(t, path, userID)["le-marais"])
		entries := storetest.FeedEntries(t, path, userID)
		if len(entries) != 2 || entries[0].Summary != "" || !entries[0].LinkOnly || entries[1].Summary != "Un autre." {
			t.Fatalf("articles %+v, want the first without summary, the other source's untouched", entries)
		}

		apply(t, st, userID, correct(marais, octet), store.AppliedCatalogue{Changed: 1})
		wantReset(t, storetest.Feeds(t, path, userID)["le-marais"])
		save(t, st, path, userID, "le-marais", store.FeedReading{At: feedTime, Entries: []store.FeedEntry{article("a", "Un résumé.")}}, store.SavedReading{Updated: 1})
		if entries := storetest.FeedEntries(t, path, userID); entries[0].Summary != "Un résumé." || entries[0].LinkOnly {
			t.Errorf("article %+v, want its summary back", entries[0])
		}
	})

	t.Run("an address of the user keeps its link-only value too, until the catalogue gives the same", func(t *testing.T) {
		st, path, userID := failingMarais(t)
		const own = "https://marais.example.org/flux"
		storetest.SetOwnAddress(t, st, userID, "le-marais", own)
		readThenFail(t, st, path, userID, 0)
		moved := marais
		moved.URL, moved.LinkOnly, moved.Name = "https://le-marais.example.com/nouveau", true, "Le Grand Marais"
		apply(t, st, userID, correct(moved, octet), store.AppliedCatalogue{Changed: 1})
		f := storetest.Feeds(t, path, userID)["le-marais"]
		if f.URL != own || !f.OwnAddress || f.LinkOnly || f.Name != "Le Grand Marais" || f.ETag != `"v1"` || f.FailureReason != "status" {
			t.Errorf("source %+v, want its new name alone", f)
		}
		if entries := storetest.FeedEntries(t, path, userID); len(entries) != 1 || entries[0].Summary != "Un résumé." {
			t.Errorf("articles %+v, want the one kept with its summary", entries)
		}

		same := marais
		same.URL, same.Name = own, "Le Grand Marais"
		apply(t, st, userID, correct(same, octet), store.AppliedCatalogue{Changed: 1})
		if f := storetest.Feeds(t, path, userID)["le-marais"]; f.URL != own || f.OwnAddress || f.ETag != `"v1"` {
			t.Errorf("source %+v, want the same address, no longer the user's own, and its validators", f)
		}
		apply(t, st, userID, correct(moved, octet), store.AppliedCatalogue{Changed: 1})
		if f := storetest.Feeds(t, path, userID)["le-marais"]; f.URL != moved.URL || !f.LinkOnly {
			t.Errorf("source %+v, want to follow the catalogue again", f)
		}
	})

	t.Run("an address another source of the user has is not taken until it is free", func(t *testing.T) {
		st, path, userID := failingMarais(t)
		added := store.FeedSource{Key: "own-abcdefgh1234", Name: "Ma source", Media: "Ma source", Section: "general", URL: "https://Marais.example.org/flux/?utm_source=a"}
		storetest.AddOwnFeed(t, st, userID, added)
		storetest.SetFeedActive(t, st, userID, added.Key, false) // it may be turned on again
		moved := marais
		moved.URL, moved.LinkOnly, moved.Name = "https://marais.example.org/flux", true, "Le Grand Marais"
		apply(t, st, userID, correct(moved, octet), store.AppliedCatalogue{Changed: 1})
		f := storetest.Feeds(t, path, userID)["le-marais"]
		if f.URL != marais.URL || f.LinkOnly || f.OwnAddress || f.Name != "Le Grand Marais" || f.ETag != `"v1"` || f.FailureReason != "status" {
			t.Errorf("source %+v, want its new name alone", f)
		}
		apply(t, st, userID, correct(moved, octet), store.AppliedCatalogue{})

		storetest.SetOwnAddress(t, st, userID, added.Key, "https://ailleurs.example.org/flux")
		apply(t, st, userID, correct(moved, octet), store.AppliedCatalogue{Changed: 1})
		if f := storetest.Feeds(t, path, userID)["le-marais"]; f.URL != moved.URL || !f.LinkOnly {
			t.Errorf("source %+v, want the address of the catalogue", f)
		}
	})

	t.Run("an address of the user stays theirs when another source has the one of the catalogue", func(t *testing.T) {
		st, path, userID := failingMarais(t)
		const own = "https://marais.example.org/flux"
		storetest.SetOwnAddress(t, st, userID, "le-marais", own)
		moved := marais
		moved.URL = octet.URL
		apply(t, st, userID, correct(moved, octet), store.AppliedCatalogue{})
		if f := storetest.Feeds(t, path, userID)["le-marais"]; f.URL != own || !f.OwnAddress {
			t.Errorf("source %+v, want the address of the user, still theirs", f)
		}
	})

	t.Run("of two sources the catalogue moves to one address, one takes it", func(t *testing.T) {
		st, path, userID := failingMarais(t)
		first, second := marais, octet
		first.URL, second.URL = "https://commun.example.com/feed", "https://commun.example.com/feed/"
		apply(t, st, userID, correct(first, second), store.AppliedCatalogue{Changed: 1})
		if feeds := storetest.Feeds(t, path, userID); feeds["le-marais"].URL != first.URL || feeds["octet"].URL != octet.URL {
			t.Errorf("sources %+v, want the first moved alone", feeds)
		}
	})

	t.Run("a general source is tied to no topic, even one the catalogue names", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		topic := storetest.JavaTopic
		topic.Feeds = []string{"le-marais", "octet"}
		catalogue := store.FeedCatalogue{Known: []store.FeedSource{marais, octet}, Starting: []string{"le-marais", "octet"}, Topics: []store.StartingTopic{topic}}
		apply(t, st, userID, catalogue, store.AppliedCatalogue{Started: true, Topics: 1, Added: 2, Links: 1})
		if links, want := storetest.FeedTopics(t, path, userID), map[string][]string{"octet": {"java"}}; !reflect.DeepEqual(links, want) {
			t.Errorf("links %v, want %v", links, want)
		}
	})

	t.Run("the topic of that key is the one tied, not the one of that name", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		storetest.AddTopic(t, st, userID, "java et jvm", "Mes mots.")
		storetest.AddTopic(t, st, userID, "mon java", "Nouveautés.") // the proposal, followed then renamed
		if n := storetest.ExecWithoutSequence(t, path, `UPDATE topics SET key = 'java' WHERE user_id = ? AND name = 'mon java'`, userID); n != 1 {
			t.Fatalf("%d topics changed, want 1", n)
		}
		apply(t, st, userID, correct(octet), store.AppliedCatalogue{Started: true, Added: 1, Links: 1})
		if links, want := storetest.FeedTopics(t, path, userID), map[string][]string{"octet": {"java"}}; !reflect.DeepEqual(links, want) {
			t.Errorf("links %v, want %v", links, want)
		}
	})

	t.Run("a key gone, one the user added and what they chose are left alone", func(t *testing.T) {
		st, path, userID := failingMarais(t)
		storetest.AddOwnFeed(t, st, userID, store.FeedSource{
			Key: "own-abcdefgh1234", Name: "Ma source", Media: "Ma source", Section: "tech", URL: "https://ma-source.example.com/feed",
		})
		storetest.SetTopicWords(t, st, userID, "Java et JVM", "Mon Java", "Mes mots.")
		storetest.SetFeedActive(t, st, userID, "octet", false)
		storetest.UnlinkFeed(t, st, userID, "octet", "Mon Java")
		before := storetest.Feeds(t, path, userID)
		apply(t, st, userID, correct(octet, phare), store.AppliedCatalogue{})
		if after := storetest.Feeds(t, path, userID); !reflect.DeepEqual(after, before) {
			t.Errorf("sources %+v, want %+v", after, before)
		}
		if links := storetest.FeedTopics(t, path, userID); len(links) != 0 {
			t.Errorf("links %v, want none", links)
		}
		if topics, err := st.Topics(t.Context(), userID); err != nil || len(topics) != 1 || topics[0].Name != "Mon Java" || topics[0].Text != "Mes mots." {
			t.Errorf("topics %+v, %v; want the words of the user", topics, err)
		}
	})

	t.Run("a topic of that name and a source held before the start keep what the user chose of them", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		// The reading was off: the user followed a topic and cut a source before any start.
		storetest.AddTopic(t, st, userID, "java et jvm", "Mes mots.")
		storetest.AddOwnFeed(t, st, userID, octet)
		storetest.SetFeedActive(t, st, userID, "octet", false)
		pixel := store.FeedSource{Key: "pixel", Name: "Pixel", Media: "Pixel", Section: "tech", URL: "https://pixel.example.com/feed"}
		topics := []store.StartingTopic{storetest.JavaTopic, {Key: "ai", Name: "IA pour le dev", Text: "Un texte."}}
		apply(t, st, userID, storetest.CatalogueOf(topics, octet, pixel), store.AppliedCatalogue{Started: true, Topics: 1, Added: 1, Links: 3})
		got, err := st.Topics(t.Context(), userID)
		if err != nil || len(got) != 2 || got[0].Name != "java et jvm" || got[0].Text != "Mes mots." || got[1].Key != "ai" {
			t.Errorf("topics %+v, %v; want the one of the user as it was, then the other", got, err)
		}
		if storetest.Feeds(t, path, userID)["octet"].Active {
			t.Error("the source the user cut is active again")
		}
		want := map[string][]string{"octet": {"ai"}, "pixel": {"java et jvm", "ai"}}
		if links := storetest.FeedTopics(t, path, userID); !reflect.DeepEqual(links, want) {
			t.Errorf("links %v, want %v: none added between what the user had", links, want)
		}
	})

	t.Run("all is given or nothing", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		topics := []store.StartingTopic{storetest.JavaTopic, {Key: "ai", Name: "IA pour le dev"}} // without text: refused
		applied, err := st.ApplyCatalogue(t.Context(), userID, storetest.CatalogueOf(topics, marais, octet))
		if err == nil || applied != (store.AppliedCatalogue{}) || strings.Contains(err.Error(), "IA pour") || strings.Contains(err.Error(), "example") {
			t.Errorf("ApplyCatalogue = %+v, %v; want a refusal that holds no value", applied, err)
		}
		if topics, err := st.Topics(t.Context(), userID); err != nil || len(topics) != 0 || len(storetest.Feeds(t, path, userID)) != 0 {
			t.Errorf("topics %+v, %v; want none, nor any source", topics, err)
		}
		storetest.StartNews(t, st, userID, marais, octet)
	})

	t.Run("a second user is left untouched", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		for _, id := range []string{userID, otherID} {
			storetest.StartNews(t, st, id, marais, octet)
			save(t, st, path, id, "le-marais", store.FeedReading{At: feedTime, ETag: `"v1"`, Entries: []store.FeedEntry{article("a", "Un résumé.")}}, store.SavedReading{Added: 1})
		}
		before, entries := storetest.Feeds(t, path, otherID), storetest.FeedEntries(t, path, otherID)
		links := marais
		links.LinkOnly, links.URL = true, "https://le-marais.example.com/nouveau"
		apply(t, st, userID, correct(links, octet), store.AppliedCatalogue{Changed: 1})
		if after := storetest.Feeds(t, path, otherID); !reflect.DeepEqual(after, before) {
			t.Errorf("sources of the other user %+v, want %+v", after, before)
		}
		if after := storetest.FeedEntries(t, path, otherID); !reflect.DeepEqual(after, entries) {
			t.Errorf("articles of the other user %+v, want %+v", after, entries)
		}
	})
}

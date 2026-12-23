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
	refusing := told("b", "Le Phare")
	refusing.LinkOnly = true
	return store.Edition{Date: date, MadeAt: at, Stories: []store.EditionStory{
		{Section: store.SectionGeneral, Articles: []store.EditionArticle{told("a", "Le Marais"), refusing}},
		{Section: store.SectionTech, Articles: []store.EditionArticle{told("c", "Octet")}},
		{Section: store.SectionTech, Articles: []store.EditionArticle{told("d", "Octet")}},
	}}
}

// writtenOf is editionOf with what the AI wrote: the event of the general news and the first one of
// the tech watch have a text, the second one its topic alone.
func writtenOf(date string, at time.Time) store.Edition {
	edition := editionOf(date, at)
	general, tech := &edition.Stories[0], &edition.Stories[1]
	general.Title, general.Importance = "Valdorme vide son barrage", store.ImportanceMajor
	general.Sentences = []store.EditionSentence{
		{Text: "Le barrage de Valdorme est vide.", Sources: []int{1, 2}},
		{Text: "Les travaux durent 3 mois.", Sources: []int{2}},
	}
	tech.Topic = "java"
	tech.Sentences = []store.EditionSentence{{Text: "Le compilateur ne s'arrête plus.", Sources: []int{1}}}
	edition.Stories[2].Topic = "infra"
	return edition
}

// wantEditions checks the editions of userID, whole.
func wantEditions(t *testing.T, path, userID string, want ...store.Edition) {
	t.Helper()
	if got := storetest.Editions(t, path, userID); !reflect.DeepEqual(got, want) {
		t.Errorf("editions\n%+v, want\n%+v", got, want)
	}
}

func TestEditionFacts(t *testing.T) {
	t.Parallel()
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
			storetest.StartNews(t, st, id, marais)
		}
		save(t, st, path, otherID, "le-marais", store.FeedReading{At: editionTime}, store.SavedReading{})
		storetest.AddEdition(t, st, otherID, editionOf("2026-12-16", editionTime))
		if got := facts(t, st, userID); got != (store.EditionFacts{HasSources: true}) {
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
		storetest.StartNews(t, st, userID, marais, octet, phare)
		save(t, st, path, userID, "le-marais", store.FeedReading{At: editionTime.Add(-3 * time.Hour)}, store.SavedReading{})
		if err := st.SaveReadingFailure(t.Context(), userID, storetest.Feeds(t, path, userID)["octet"].ID, store.ReadingFailure{At: editionTime.Add(-2 * time.Hour), Reason: "status"}); err != nil {
			t.Fatal(err)
		}
		save(t, st, path, userID, "le-phare", store.FeedReading{At: editionTime.Add(-time.Hour), NotModified: true}, store.SavedReading{})
		storetest.SetFeedActive(t, st, userID, "le-phare", false)
		if got := facts(t, st, userID); !sameDate(got.LastAttempt, editionTime.Add(-2*time.Hour)) || !sameDate(got.LastSuccess, editionTime.Add(-time.Hour)) {
			t.Errorf("facts %+v, want the failed attempt of octet and the success of le-phare", got)
		}
	})

	t.Run("a source cut or without topic counts for no attempt, and a user with no other has none to read", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		storetest.StartNews(t, st, userID, marais, octet)
		storetest.StartNews(t, st, otherID, marais)
		save(t, st, path, userID, "octet", store.FeedReading{At: editionTime.Add(-time.Hour)}, store.SavedReading{})
		storetest.UnlinkFeed(t, st, userID, "octet", "Java et JVM")
		if got := facts(t, st, userID); !got.HasSources || got.LastAttempt != nil || !sameDate(got.LastSuccess, editionTime.Add(-time.Hour)) {
			t.Errorf("facts %+v, want le-marais to read, and the attempt of octet left out", got)
		}
		storetest.SetFeedActive(t, st, userID, "le-marais", false)
		if got := facts(t, st, userID); got.HasSources {
			t.Errorf("facts %+v, want no source to read", got)
		}
	})

	t.Run("what a clock that was wrong dated later than now is ignored", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		storetest.StartNews(t, st, userID, marais, octet)
		later := editionTime.AddDate(0, 3, 0)
		save(t, st, path, userID, "le-marais", store.FeedReading{At: later}, store.SavedReading{})
		storetest.AddEdition(t, st, userID, editionOf(later.Format(time.DateOnly), later))
		if got := facts(t, st, userID); got != (store.EditionFacts{HasSources: true}) {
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
	t.Parallel()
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
		storetest.StartNews(t, st, userID, octet, bought)
		storetest.StartNews(t, st, otherID, octet)
		at := editionTime.Add(-time.Hour)
		collect(t, st, path, userID, "octet", "a", at, at)
		collect(t, st, path, otherID, "octet", "b", at, at)
		collect(t, st, path, userID, "le-phare", "c", at, at.Add(-time.Minute))
		got, err := st.EditionCandidates(t.Context(), userID, store.EditionWindow{Oldest: oldest, Now: editionTime})
		if err != nil || len(got) != 2 || got[0].ID == 0 || got[0].ID >= got[1].ID {
			t.Fatalf("EditionCandidates = %+v, %v; want two articles in the order of their ids", got, err)
		}
		for i, want := range []store.EditionCandidate{
			{Section: "tech", New: true, Summary: "Un résumé.", EditionArticle: store.EditionArticle{
				NormalizedURL: "https://example.com/a",
				Source:        "Octet", Media: "Octet", Title: "Titre a", URL: "https://example.com/a", PublishedAt: at,
			}},
			{Section: "general", New: true, EditionArticle: store.EditionArticle{
				NormalizedURL: "https://example.com/c",
				Source:        "Le Phare", Media: "Groupe des marais", Title: "Titre c", URL: "https://example.com/c", PublishedAt: at.Add(-time.Minute), LinkOnly: true,
			}},
		} {
			want.ID = got[i].ID
			if got[i] != want {
				t.Errorf("article %+v, want %+v", got[i], want)
			}
		}
	})

	t.Run("an article counts while its source is to read, whenever it was collected", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		for _, id := range []string{userID, otherID} {
			storetest.StartNews(t, st, id, marais, octet)
			collect(t, st, path, id, "le-marais", "a", editionTime, editionTime)
			collect(t, st, path, id, "octet", "b", editionTime, editionTime)
		}
		window := store.EditionWindow{Oldest: oldest, Now: editionTime}
		want := func(what, want string) {
			t.Helper()
			if got := titles(t, st, userID, window); got != want {
				t.Errorf("%s: articles %s, want %s", what, got, want)
			}
		}
		want("both sources read", "[a* b*]")
		storetest.SetFeedActive(t, st, userID, "le-marais", false)
		want("the general source cut", "[b*]")
		storetest.UnlinkFeed(t, st, userID, "octet", "Java et JVM")
		want("the other without a topic", "[]")
		storetest.AddTopic(t, st, userID, "Vélo à Lille", "Les pistes.")
		storetest.LinkFeed(t, st, userID, "octet", "Vélo à Lille")
		want("tied to another topic", "[b*]")
		storetest.SetFeedActive(t, st, userID, "octet", false)
		want("cut with a topic", "[]")
		storetest.SetFeedActive(t, st, userID, "le-marais", true)
		want("the general source turned on again", "[a*]")
		if got := titles(t, st, otherID, window); got != "[a* b*]" {
			t.Errorf("articles of the other user %s, want both", got)
		}
	})

	t.Run("the window starts 48 hours ago and ends now, the articles collected since the previous edition being new", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		storetest.StartNews(t, st, userID, marais)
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

// TestEditionCandidatesLinkOnly checks that a page a link-only source announced is kept from the AI
// wherever it comes from, whenever that was (RG-112).
func TestEditionCandidatesLinkOnly(t *testing.T) {
	t.Parallel()
	st, path, userID, otherID := newsStore(t)
	for _, id := range []string{userID, otherID} {
		storetest.StartNews(t, st, id, octet, phare)
	}
	long := editionTime.Add(-20 * 24 * time.Hour) // far before the window
	at := editionTime.Add(-time.Hour)
	collect := func(id, key, name, summary string, when time.Time) {
		t.Helper()
		e := article(name, summary)
		e.PublishedAt = when
		save(t, st, path, id, key, store.FeedReading{At: when, Entries: []store.FeedEntry{e}}, store.SavedReading{Added: 1})
	}
	collect(userID, "le-phare", "gardee", "", long)
	collect(otherID, "le-phare", "libre", "", long)
	collect(userID, "octet", "gardee", "Un résumé.", at)
	collect(userID, "octet", "libre", "Un autre.", at)
	storetest.SetFeedActive(t, st, userID, "le-phare", false) // cut, its pages stay refused
	got, err := st.EditionCandidates(t.Context(), userID, store.EditionWindow{Oldest: editionTime.Add(-48 * time.Hour), Now: editionTime})
	if err != nil || len(got) != 2 {
		t.Fatalf("EditionCandidates = %+v, %v; want the two articles of Octet", got, err)
	}
	for i, want := range []struct {
		title, summary string
		linkOnly       bool
	}{{"Titre gardee", "", true}, {"Titre libre", "Un autre.", false}} {
		if c := got[i]; c.Title != want.title || c.Summary != want.summary || c.LinkOnly != want.linkOnly {
			t.Errorf("article %+v, want %+v", c, want)
		}
	}
}

func TestEditionCandidatesGiven(t *testing.T) {
	t.Parallel()
	t.Run("a page an edition of the user gave is left out, whatever its source and the date of that edition", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		at := editionTime.Add(-time.Hour)
		for _, id := range []string{userID, otherID} {
			storetest.StartNews(t, st, id, marais, octet)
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
	t.Parallel()
	t.Run("keeps the edition with its groups and articles in order, one a day for each user", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		edition, others := editionOf("2026-12-16", editionTime), editionOf("2026-12-16", editionTime)
		others.Unread, others.Stories = true, nil
		storetest.AddEdition(t, st, userID, edition)
		storetest.AddEdition(t, st, otherID, others)
		_, err := st.SaveEdition(t.Context(), userID, editionOf("2026-12-16", editionTime.Add(time.Hour)))
		if err == nil || strings.Contains(err.Error(), "Titre") || strings.Contains(err.Error(), "2026") {
			t.Errorf("a second edition of the day: %v, want a refusal that holds no value", err)
		}
		wantEditions(t, path, userID, edition)
		wantEditions(t, path, otherID, others)
	})

	t.Run("keeps what the AI wrote, each sentence with its articles", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		written, plain := writtenOf("2026-12-16", editionTime), editionOf("2026-12-16", editionTime)
		storetest.AddEdition(t, st, userID, written)
		storetest.AddEdition(t, st, otherID, plain)
		wantEditions(t, path, userID, written)
		wantEditions(t, path, otherID, plain)
	})

	t.Run("a source of another event is refused, and nothing is saved", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		edition := writtenOf("2026-12-16", editionTime)
		edition.Stories[1].Sentences[0].Sources = []int{2} // the event has one article
		_, err := st.SaveEdition(t.Context(), userID, edition)
		if err == nil || !strings.Contains(err.Error(), "FOREIGN KEY") || strings.Contains(err.Error(), "compilateur") {
			t.Errorf("SaveEdition = %v, want the refusal of the key, without any content", err)
		}
		wantEditions(t, path, userID)
	})

	t.Run("an edition is saved whole or not at all", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		edition := editionOf("2026-12-16", editionTime)
		allow := storetest.RefuseEditionWrites(t, path)
		if _, err := st.SaveEdition(t.Context(), userID, edition); err == nil {
			t.Error("SaveEdition succeeded, want the refusal")
		}
		wantEditions(t, path, userID)
		allow()
		ctx, cancel := context.WithCancel(t.Context())
		cancel()
		if _, err := st.SaveEdition(ctx, userID, edition); !errors.Is(err, context.Canceled) {
			t.Errorf("SaveEdition = %v, want the cancellation", err)
		}
		wantEditions(t, path, userID)
		storetest.AddEdition(t, st, userID, edition)
		wantEditions(t, path, userID, edition)
	})
}

func TestPurgeEditions(t *testing.T) {
	t.Parallel()
	t.Run("deletes the editions made before the cutoff, of every user, with all they hold", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		cutoff := editionTime
		kept := writtenOf("2026-12-16", cutoff)
		for _, id := range []string{userID, otherID} {
			storetest.AddEdition(t, st, id, writtenOf("2026-12-15", cutoff.Add(-time.Millisecond)))
			storetest.AddEdition(t, st, id, kept)
		}
		for _, want := range []int{2, 0} {
			if n, err := st.PurgeEditions(t.Context(), cutoff); err != nil || n != want {
				t.Errorf("PurgeEditions = %d, %v; want %d", n, err, want)
			}
		}
		wantEditions(t, path, userID, kept)
		wantEditions(t, path, otherID, kept)
		// The cascade of the driver of go.mod (design D6, news-writing design D11): no group,
		// article, sentence nor source is left behind.
		db := rawDB(t, path)
		for table, want := range map[string]int{
			"edition_stories": 6, "edition_articles": 8, "edition_sentences": 6, "edition_sentence_sources": 8,
		} {
			if got := len(tableRows(t, db, table)); got != want {
				t.Errorf("%d rows in %s, want the %d of the two editions kept", got, table, want)
			}
		}
	})
}

func TestToldStories(t *testing.T) {
	t.Parallel()
	told := func(t *testing.T, st *store.Store, userID, from, to string) []store.ToldStory {
		t.Helper()
		got, err := st.ToldStories(t.Context(), userID, from, to)
		if err != nil {
			t.Fatal(err)
		}
		return got
	}

	t.Run("gives the events with a text of the editions of these dates, in order, whenever they were made", func(t *testing.T) {
		st, _, userID, _ := newsStore(t)
		since := editionTime.Add(-48 * time.Hour)
		older, today := writtenOf("2026-12-13", since), writtenOf("2026-12-16", since)
		older.Stories[0].Title, today.Stories[0].Title = "Trop ancien", "Trop récent"
		first, last := writtenOf("2026-12-14", since.Add(-time.Hour)), writtenOf("2026-12-15", since.Add(24*time.Hour))
		first.Stories = first.Stories[:1]
		first.Stories[0].Title = "Le barrage fuit"
		for _, edition := range []store.Edition{today, last, older, first, editionOf("2026-12-12", since.Add(time.Hour))} {
			storetest.AddEdition(t, st, userID, edition)
		}
		sentences := []string{"Le barrage de Valdorme est vide.", "Les travaux durent 3 mois."}
		want := []store.ToldStory{
			{Title: "Le barrage fuit", Sentences: sentences},
			{Title: "Valdorme vide son barrage", Sentences: sentences},
			{Sentences: []string{"Le compilateur ne s'arrête plus."}}, // its title was removed
		}
		if got := told(t, st, userID, "2026-12-14", "2026-12-16"); !reflect.DeepEqual(got, want) {
			t.Errorf("told %+v, want %+v", got, want)
		}
	})

	t.Run("gives nothing of another user", func(t *testing.T) {
		st, _, userID, otherID := newsStore(t)
		storetest.AddEdition(t, st, otherID, writtenOf("2026-12-16", editionTime))
		if got := told(t, st, userID, "2026-12-16", "2026-12-17"); len(got) != 0 {
			t.Errorf("told %+v, want nothing", got)
		}
		if got := told(t, st, otherID, "2026-12-16", "2026-12-17"); len(got) != 2 {
			t.Errorf("told %+v, want the two events of the other user", got)
		}
	})
}

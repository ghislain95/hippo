package store_test

import (
	"database/sql"
	"fmt"
	"reflect"
	"slices"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/changes/dismiss-learns/specs for the store (design D1, D4,
// D5, D7): the dismissed events that weigh, the close events, the weight of a topic and the
// proposals of less room. The scenarios through the API are in internal/httpapi.

// madeOn is when the edition of date (YYYY-MM-DD) is made in the tests: 05:00 in Paris, in winter.
func madeOn(t *testing.T, date string) time.Time {
	t.Helper()
	day, err := time.Parse(time.DateOnly, date)
	if err != nil {
		t.Fatal(err)
	}
	return day.Add(4 * time.Hour)
}

// topicEdition is an edition of date: one general event of two media, then tech events of the topic
// topicID (0: none), each with an article of its own, the first with a title written by the AI.
func topicEdition(t *testing.T, date string, topicID int64, tech int) store.Edition {
	t.Helper()
	at := madeOn(t, date)
	told := func(name string) store.EditionArticle {
		url := "https://example.com/" + date + "/" + name
		return store.EditionArticle{Source: "Octet", Media: "Octet", Title: "Titre " + name, URL: url, NormalizedURL: url, PublishedAt: at.Add(-time.Hour)}
	}
	edition := store.Edition{Date: date, MadeAt: at, Stories: []store.EditionStory{
		{Section: store.SectionGeneral, Title: "Un fait du " + date, Articles: []store.EditionArticle{told("g1"), told("g2")}},
	}}
	for i := range tech {
		story := store.EditionStory{Section: store.SectionTech, Articles: []store.EditionArticle{told(fmt.Sprintf("t%d", i+1))}, TopicID: topicID}
		if topicID != 0 {
			story.Topic = "java"
		}
		if i == 0 {
			story.Title = "Une sortie du " + date
		}
		edition.Stories = append(edition.Stories, story)
	}
	return edition
}

// dismiss dismisses, or puts back, the events of the edition of date of userID at the places given,
// in the order of KeptEdition (the general news, then the tech watch), from 0.
func dismiss(t *testing.T, st *store.Store, userID, date string, dismissed bool, places ...int) {
	t.Helper()
	k := kept(t, st, userID, date)
	for _, place := range places {
		if _, err := st.MarkEditionStory(t.Context(), userID, date, k.States[place].ID,
			store.StoryChange{MadeAt: k.MadeAt, Dismissed: boolOf(dismissed)}); err != nil {
			t.Fatalf("MarkEditionStory: %v", err)
		}
	}
}

// weighing reads the dismissed events that weigh on an edition of userID, from from to to.
func weighing(t *testing.T, st *store.Store, userID, from, to string) []store.WeighingDismissal {
	t.Helper()
	got, err := st.WeighingDismissals(t.Context(), userID, from, to)
	if err != nil {
		t.Fatalf("WeighingDismissals: %v", err)
	}
	return got
}

// titlesOf are the titles each dismissed event weighs by: its own, or those of its articles.
func titlesOf(dismissals []store.WeighingDismissal) (titles []string) {
	for _, d := range dismissals {
		if d.Title != "" {
			titles = append(titles, d.Title)
			continue
		}
		for _, a := range d.Articles {
			titles = append(titles, a.Title)
		}
	}
	return titles
}

func TestWeighingDismissals(t *testing.T) {
	t.Parallel()
	t.Run("A dismissal weighs seven days", func(t *testing.T) {
		st, _, userID, _ := readingStore(t)
		for _, date := range []string{"2026-12-09", "2026-12-10", "2026-12-16", "2026-12-17"} {
			storetest.AddEdition(t, st, userID, topicEdition(t, date, 0, 0))
			dismiss(t, st, userID, date, true, 0)
		}
		// The edition of 17 December weighs with those of 10 to 16 December, by dates.
		got := titlesOf(weighing(t, st, userID, "2026-12-10", "2026-12-16"))
		if want := []string{"Un fait du 2026-12-16", "Un fait du 2026-12-10"}; !slices.Equal(got, want) {
			t.Errorf("the edition of 17 December weighs with %q, want %q", got, want)
		}
		got = titlesOf(weighing(t, st, userID, "2026-12-11", "2026-12-17"))
		if want := []string{"Un fait du 2026-12-17", "Un fait du 2026-12-16"}; !slices.Equal(got, want) {
			t.Errorf("the edition of 18 December weighs with %q, want %q", got, want)
		}
	})

	t.Run("An event put back no longer weighs", func(t *testing.T) {
		st, _, userID, _ := readingStore(t)
		storetest.AddEdition(t, st, userID, topicEdition(t, "2026-12-16", 0, 0))
		dismiss(t, st, userID, "2026-12-16", true, 0)
		dismiss(t, st, userID, "2026-12-16", false, 0)
		if got := weighing(t, st, userID, "2026-12-10", "2026-12-16"); len(got) != 0 {
			t.Errorf("weighing %+v, want none", got)
		}
	})

	t.Run("A followed event does not weigh", func(t *testing.T) {
		st, path, userID, _ := readingStore(t)
		storetest.AddEdition(t, st, userID, topicEdition(t, "2026-12-15", 0, 2))
		origin := store.FollowOrigin{Date: "2026-12-15", MadeAt: madeOn(t, "2026-12-15"), Section: store.SectionGeneral, Position: 1}
		follow(t, st, userID, followID, origin)
		stopped := store.FollowOrigin{Date: "2026-12-15", MadeAt: madeOn(t, "2026-12-15"), Section: store.SectionTech, Position: 2}
		follow(t, st, userID, otherFollowID, stopped)
		if _, err := st.ChangeFollow(t.Context(), userID, otherFollowID, true); err != nil {
			t.Fatal(err)
		}
		// The next step of the follow, saved after the other general event of 16 December.
		next := topicEdition(t, "2026-12-16", 0, 0)
		step := next.Stories[0]
		step.Title, step.Follow = "La suite du 2026-12-16", storetest.FollowSeq(t, path, userID, followID)
		next.Stories = append(next.Stories, step)
		storetest.AddEdition(t, st, userID, next)
		dismiss(t, st, userID, "2026-12-15", true, 0, 2) // the origin of the active follow, the one stopped
		dismiss(t, st, userID, "2026-12-16", true, 1)    // the next step of the active follow
		got := titlesOf(weighing(t, st, userID, "2026-12-10", "2026-12-16"))
		if want := []string{"Titre t2"}; !slices.Equal(got, want) {
			t.Errorf("weighing %q, want the event whose follow was stopped alone", got)
		}
		// An event of the same place on another day weighs: the origin is a day, a making and a place.
		dismiss(t, st, userID, "2026-12-16", true, 0)
		got = titlesOf(weighing(t, st, userID, "2026-12-10", "2026-12-16"))
		if want := []string{"Un fait du 2026-12-16", "Titre t2"}; !slices.Equal(got, want) {
			t.Errorf("weighing %q, want %q", got, want)
		}
	})

	t.Run("the latest edition first, then in the order of the edition, each with what it may weigh by", func(t *testing.T) {
		st, _, userID, _ := readingStore(t)
		storetest.AddEdition(t, st, userID, topicEdition(t, "2026-12-15", 0, 1))
		storetest.AddEdition(t, st, userID, topicEdition(t, "2026-12-16", 7, 2))
		dismiss(t, st, userID, "2026-12-15", true, 0)
		dismiss(t, st, userID, "2026-12-16", true, 2, 0, 1)
		got := weighing(t, st, userID, "2026-12-10", "2026-12-16")
		if titles := titlesOf(got); !slices.Equal(titles, []string{"Un fait du 2026-12-16", "Une sortie du 2026-12-16", "Titre t2", "Un fait du 2026-12-15"}) {
			t.Fatalf("weighing %q, want the latest edition first, in its order", titles)
		}
		k := kept(t, st, userID, "2026-12-16")
		if got[0].ID != k.States[0].ID || got[0].Section != store.SectionGeneral || got[0].TopicID != 0 {
			t.Errorf("first %+v, want the general event of 16 December, without topic", got[0])
		}
		if got[2].Section != store.SectionTech || got[2].TopicID != 7 || len(got[2].Articles) != 1 || got[2].Articles[0].URL != "https://example.com/2026-12-16/t2" {
			t.Errorf("third %+v, want the second tech event with its topic and its article", got[2])
		}
	})

	t.Run("an article of a site a link-only source keeps from the AI is link-only", func(t *testing.T) {
		st, _, userID, _ := readingStore(t)
		storetest.StartNews(t, st, userID, linkOnlyMarais())
		edition := topicEdition(t, "2026-12-16", 0, 2)
		edition.Stories[2].Articles[0].URL = "https://le-marais.example.com/une-page"
		storetest.AddEdition(t, st, userID, edition)
		dismiss(t, st, userID, "2026-12-16", true, 2)
		got := weighing(t, st, userID, "2026-12-10", "2026-12-16")
		if len(got) != 1 || !got[0].Articles[0].LinkOnly {
			t.Errorf("weighing %+v, want its article link-only", got)
		}
	})

	t.Run("The dismissed events of another user are never read", func(t *testing.T) {
		st, _, userID, otherID := readingStore(t)
		for _, id := range []string{userID, otherID} {
			storetest.AddEdition(t, st, id, topicEdition(t, "2026-12-16", 0, 1))
		}
		dismiss(t, st, userID, "2026-12-16", true, 0, 1)
		if got := weighing(t, st, otherID, "2026-12-10", "2026-12-16"); len(got) != 0 {
			t.Errorf("weighing of the other user %+v, want none", got)
		}
		if got := weighing(t, st, userID, "2026-12-10", "2026-12-16"); len(got) != 2 {
			t.Errorf("weighing %+v, want the two of the user", got)
		}
	})
}

// linkOnlyMarais is a general source of a site that refuses the AI.
func linkOnlyMarais() store.FeedSource {
	s := marais
	s.LinkOnly = true
	return s
}

// closeOf is a close event of section of two articles, which resembles the event dismissedID.
func closeOf(section, name string, dismissedID int64, at time.Time) store.CloseStory {
	article := func(n int) store.EditionArticle {
		url := fmt.Sprintf("https://example.com/%s-%d", name, n)
		return store.EditionArticle{Source: "Octet", Media: fmt.Sprintf("Media %d", n), Title: fmt.Sprintf("Proche %s %d", name, n), URL: url, NormalizedURL: url, PublishedAt: at.Add(-time.Hour)}
	}
	return store.CloseStory{Section: section, Articles: []store.EditionArticle{article(1), article(2)}, DismissedID: dismissedID}
}

func TestCloseStories(t *testing.T) {
	t.Parallel()
	t.Run("Close events are kept apart from the events", func(t *testing.T) {
		st, _, userID, _ := readingStore(t)
		storetest.AddEdition(t, st, userID, topicEdition(t, "2026-12-15", 0, 1))
		dismissed := kept(t, st, userID, "2026-12-15").States[0].ID
		edition := topicEdition(t, "2026-12-16", 0, 1)
		edition.Close = []store.CloseStory{
			closeOf(store.SectionGeneral, "a", dismissed, edition.MadeAt), closeOf(store.SectionTech, "b", 0, edition.MadeAt),
		}
		edition.Close[0].Articles[1].LinkOnly = true
		storetest.AddEdition(t, st, userID, edition)
		got := kept(t, st, userID, "2026-12-16")
		if len(got.Stories) != 2 || len(got.States) != 2 {
			t.Errorf("%d events and %d states, want the two events alone", len(got.Stories), len(got.States))
		}
		want := slices.Clone(edition.Close)
		want[0].Dismissed = &store.DismissedRef{Date: "2026-12-15", MadeAt: madeOn(t, "2026-12-15"), StoryID: dismissed, Title: "Un fait du 2026-12-15"}
		if !reflect.DeepEqual(got.Close, want) {
			t.Errorf("close events\n%+v, want\n%+v", got.Close, want)
		}
	})

	t.Run("the title of a dismissed event without its own is the one of its first article", func(t *testing.T) {
		st, _, userID, _ := readingStore(t)
		storetest.AddEdition(t, st, userID, topicEdition(t, "2026-12-15", 0, 2))
		dismissed := kept(t, st, userID, "2026-12-15").States[2].ID
		edition := topicEdition(t, "2026-12-16", 0, 0)
		edition.Close = []store.CloseStory{closeOf(store.SectionTech, "a", dismissed, edition.MadeAt)}
		storetest.AddEdition(t, st, userID, edition)
		if got := kept(t, st, userID, "2026-12-16").Close[0].Dismissed; got == nil || got.Title != "Titre t2" {
			t.Errorf("dismissed %+v, want the title of its first article", got)
		}
	})

	t.Run("A section keeps ten close events at most", func(t *testing.T) {
		st, _, userID, _ := readingStore(t)
		edition := topicEdition(t, "2026-12-16", 0, 0)
		for i := range store.MaxCloseStories + 1 {
			edition.Close = append(edition.Close, closeOf(store.SectionTech, fmt.Sprint(i), 0, edition.MadeAt))
		}
		if _, err := st.SaveEdition(t.Context(), userID, edition); err == nil {
			t.Error("SaveEdition of eleven close events succeeded, want the refusal of the database")
		}
		edition.Close = edition.Close[:store.MaxCloseStories]
		storetest.AddEdition(t, st, userID, edition)
		if got := kept(t, st, userID, "2026-12-16").Close; len(got) != store.MaxCloseStories || got[9].Articles[0].Title != "Proche 9 1" {
			t.Errorf("close events %+v, want the first ten in their order", got)
		}
	})

	t.Run("The close events of a user are the user's own", func(t *testing.T) {
		st, _, userID, otherID := readingStore(t)
		storetest.AddEdition(t, st, otherID, topicEdition(t, "2026-12-15", 0, 0))
		theirs := kept(t, st, otherID, "2026-12-15").States[0].ID
		edition := topicEdition(t, "2026-12-16", 0, 0)
		edition.Close = []store.CloseStory{closeOf(store.SectionGeneral, "a", theirs, edition.MadeAt)}
		storetest.AddEdition(t, st, userID, edition)
		if got := kept(t, st, userID, "2026-12-16").Close; len(got) != 1 || got[0].Dismissed != nil || got[0].DismissedID != 0 {
			t.Errorf("close events %+v, want one without the event of the other user", got)
		}
		storetest.AddEdition(t, st, otherID, topicEdition(t, "2026-12-16", 0, 0))
		if got := kept(t, st, otherID, "2026-12-16").Close; len(got) != 0 {
			t.Errorf("close events of the other user %+v, want none", got)
		}
	})

	t.Run("Close events are deleted with their edition", func(t *testing.T) {
		st, path, userID, _ := readingStore(t)
		old := topicEdition(t, "2026-11-16", 0, 0)
		old.Close = []store.CloseStory{closeOf(store.SectionGeneral, "a", 0, old.MadeAt)}
		storetest.AddEdition(t, st, userID, old)
		if _, err := st.PurgeEditions(t.Context(), madeOn(t, "2026-11-17")); err != nil {
			t.Fatal(err)
		}
		db := rawDB(t, path)
		for _, table := range []string{"edition_close_stories", "edition_close_articles"} {
			if rows := tableRows(t, db, table); len(rows) != 0 {
				t.Errorf("%s holds %v, want nothing", table, rows)
			}
		}
		if places := storetest.Holding(t, path, "Proche a"); len(places) != 0 {
			t.Errorf("the titles of the close event are left in %v", places)
		}
	})

	t.Run("A close event whose dismissed event is deleted shows no resemblance", func(t *testing.T) {
		st, path, userID, _ := readingStore(t)
		storetest.AddEdition(t, st, userID, topicEdition(t, "2026-11-14", 0, 0))
		dismissed := kept(t, st, userID, "2026-11-14").States[0].ID
		edition := topicEdition(t, "2026-11-20", 0, 0)
		edition.Close = []store.CloseStory{closeOf(store.SectionGeneral, "a", dismissed, edition.MadeAt)}
		storetest.AddEdition(t, st, userID, edition)
		if got := kept(t, st, userID, "2026-11-20").Close[0].Dismissed; got == nil || got.Date != "2026-11-14" {
			t.Fatalf("dismissed %+v, want the event of 14 November", got)
		}
		if _, err := st.PurgeEditions(t.Context(), madeOn(t, "2026-11-15")); err != nil {
			t.Fatal(err)
		}
		got := kept(t, st, userID, "2026-11-20").Close
		if len(got) != 1 || got[0].Dismissed != nil || len(got[0].Articles) != 2 {
			t.Errorf("close events %+v, want one with its articles and no dismissed event", got)
		}
		if places := storetest.Holding(t, path, "Un fait du 2026-11-14"); len(places) != 0 {
			t.Errorf("the event of 14 November is left in %v", places)
		}
	})

	t.Run("An edition that cannot be saved keeps no close event", func(t *testing.T) {
		st, path, userID, _ := readingStore(t)
		edition := topicEdition(t, "2026-12-16", 0, 1)
		edition.Close = []store.CloseStory{closeOf(store.SectionGeneral, "a", 0, edition.MadeAt)}
		allow := storetest.RefuseCloseArticleWrites(t, path)
		if _, err := st.SaveEdition(t.Context(), userID, edition); err == nil {
			t.Error("SaveEdition succeeded, want the refusal")
		}
		wantEditions(t, path, userID)
		db := rawDB(t, path)
		if rows := tableRows(t, db, "edition_close_stories"); len(rows) != 0 {
			t.Errorf("edition_close_stories holds %v, want nothing", rows)
		}
		allow()
	})

	t.Run("each event is saved with the id of its topic", func(t *testing.T) {
		st, path, userID, _ := readingStore(t)
		storetest.AddEdition(t, st, userID, topicEdition(t, "2026-12-16", 7, 1))
		rows, err := rawDB(t, path).QueryContext(t.Context(), `SELECT section, topic_id FROM edition_stories ORDER BY section`)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = rows.Close() }() // read only
		var got []string
		for rows.Next() {
			var (
				section string
				topic   sql.Null[int64]
			)
			if err := rows.Scan(&section, &topic); err != nil {
				t.Fatal(err)
			}
			got = append(got, fmt.Sprintf("%s %v", section, topic))
		}
		if err := rows.Err(); err != nil {
			t.Fatal(err)
		}
		if want := []string{"general {0 false}", "tech {7 true}"}; !slices.Equal(got, want) {
			t.Errorf("events %q, want %q", got, want)
		}
	})
}

func TestEditionCandidatesClose(t *testing.T) {
	t.Parallel()
	t.Run("A page close to a dismissal does not come back", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		at := editionTime.Add(-time.Hour)
		for _, id := range []string{userID, otherID} {
			storetest.StartNews(t, st, id, marais, octet)
			entries := []store.FeedEntry{article("proche-1", ""), article("proche-2", ""), article("autre", "")}
			save(t, st, path, id, "octet", store.FeedReading{At: at, Entries: entries}, store.SavedReading{Added: 3})
		}
		storetest.AddEdition(t, st, userID, topicEdition(t, "2026-12-15", 0, 0))
		dismissed := kept(t, st, userID, "2026-12-15").States[0].ID
		edition := store.Edition{Date: "2026-12-16", MadeAt: editionTime, Close: []store.CloseStory{{
			Section: store.SectionTech, DismissedID: dismissed, Articles: []store.EditionArticle{
				{Source: "Octet", Media: "Octet", Title: "Titre proche-1", URL: article("proche-1", "").URL, NormalizedURL: article("proche-1", "").NormalizedURL, PublishedAt: at},
				{Source: "Octet", Media: "Octet", Title: "Titre proche-2", URL: article("proche-2", "").URL, NormalizedURL: article("proche-2", "").NormalizedURL, PublishedAt: at},
			},
		}}}
		storetest.AddEdition(t, st, userID, edition)
		dismiss(t, st, userID, "2026-12-15", false, 0) // put back: its close pages stay given
		window := store.EditionWindow{Oldest: editionTime.Add(-48 * time.Hour), Now: editionTime.Add(24 * time.Hour)}
		for id, want := range map[string][]string{userID: {"Titre autre"}, otherID: {"Titre proche-1", "Titre proche-2", "Titre autre"}} {
			got, err := st.EditionCandidates(t.Context(), id, window)
			if err != nil {
				t.Fatal(err)
			}
			var titles []string
			for _, c := range got {
				titles = append(titles, c.Title)
			}
			if !slices.Equal(titles, want) {
				t.Errorf("candidates %q, want %q", titles, want)
			}
		}
	})
}

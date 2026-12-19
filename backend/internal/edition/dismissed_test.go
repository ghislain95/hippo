package edition_test

import (
	"context"
	"encoding/json"
	"fmt"
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/changes/dismiss-learns/specs/news-writing/spec.md and
// news-edition/spec.md that the making of the edition answers, with a fake AI (dismiss-learns design
// D1 to D5, D11): what the sorting is told of the dismissed events, what an answer sets aside as close
// to them, and the places of a topic by its weight.

// past is an event of an edition kept: of section, with the title the AI wrote ("" none), of the
// followed topic named topic ("" none), of articles titled titles, each with a page of its own.
func (e *env) past(section, title, topic string, titles ...string) store.EditionStory {
	e.t.Helper()
	story := store.EditionStory{Section: section, Title: title}
	if topic != "" {
		topics, err := e.st.Topics(context.Background(), e.userID)
		if err != nil {
			e.t.Fatal(err)
		}
		i := slices.IndexFunc(topics, func(t store.Topic) bool { return t.Name == topic })
		if i < 0 {
			e.t.Fatalf("no topic %q", topic)
		}
		story.Topic, story.TopicName, story.TopicID = topics[i].Key, topics[i].Name, topics[i].ID
	}
	for _, title := range titles {
		e.links++
		url := fmt.Sprintf("https://passe.example.org/%d", e.links)
		story.Articles = append(story.Articles, store.EditionArticle{
			Source: "le-marais", Media: "Le Marais", Title: title, URL: url, NormalizedURL: url, PublishedAt: e.paris("2026-12-01 04:00"),
		})
	}
	return story
}

// told gives story a sentence written by the AI.
func told(story store.EditionStory) store.EditionStory {
	story.Sentences = []store.EditionSentence{{Text: "Une phrase rédigée.", Sources: []int{1}}}
	return story
}

// keptFor saves for userID the edition of date (YYYY-MM-DD), made at 05:00 in Paris, of stories (the
// general news first), and returns the id of each event, in their order.
func (e *env) keptFor(userID, date string, stories ...store.EditionStory) []int64 {
	e.t.Helper()
	storetest.AddEdition(e.t, e.st, userID, store.Edition{Date: date, MadeAt: e.paris(date + " 05:00"), Stories: stories})
	kept, err := e.st.KeptEdition(context.Background(), userID, date)
	if err != nil {
		e.t.Fatal(err)
	}
	var ids []int64
	for _, s := range kept.States {
		ids = append(ids, s.ID)
	}
	return ids
}

// dismissFor dismisses, or puts back, the events ids of the edition of date of userID.
func (e *env) dismissFor(userID, date string, dismissed bool, ids ...int64) {
	e.t.Helper()
	for _, id := range ids {
		if _, err := e.st.MarkEditionStory(context.Background(), userID, date, id,
			store.StoryChange{MadeAt: e.paris(date + " 05:00"), Dismissed: &dismissed}); err != nil {
			e.t.Fatalf("MarkEditionStory: %v", err)
		}
	}
}

// morning has the sources of the owner announce, at at in Paris, an event of two media in the general
// news (marais and dune), eventTitle(general), and one tech article (octet), eventTitle(tech).
func (e *env) morning(at string, general, tech int) {
	e.t.Helper()
	published := strings.Replace(at, "05:00", "04:00", 1)
	for _, s := range []store.FeedSource{marais, dune} {
		e.announce(s, at, e.entry(eventTitle(general), published))
	}
	e.announce(octet, at, e.entry(eventTitle(tech), published))
}

// dismissedSent are the dismissed events of every sorting request sent from the request from on.
func (e *env) dismissedSent(from int) (sent [][]edition.Dismissed) {
	for _, req := range e.writer.sorts[from:] {
		sent = append(sent, req.Dismissed)
	}
	return sent
}

// closeOf is what the edition of date of the owner keeps as close to a dismissal.
func (e *env) closeOf(date string) []store.CloseStory {
	e.t.Helper()
	kept, err := e.st.KeptEdition(context.Background(), e.userID, date)
	if err != nil {
		e.t.Fatalf("KeptEdition: %v; logs:\n%s", err, e.logs)
	}
	return kept.Close
}

// closeTitles are the titles of the first article of each close event.
func closeTitles(stories []store.CloseStory) (titles []string) {
	for _, c := range stories {
		titles = append(titles, c.Articles[0].Title)
	}
	return titles
}

// TestDismissedSent follows « The sorting is told the events dismissed in the seven days before ».
func TestDismissedSent(t *testing.T) {
	t.Parallel()

	t.Run("A dismissal of yesterday is sent to both sortings", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		ids := e.keptFor(e.userID, "2026-12-15",
			e.past(store.SectionGeneral, "Un écart des actualités", "", "Un article général"),
			e.past(store.SectionTech, "Un écart de la veille", "Java et JVM", "Un article de Java"))
		e.dismissFor(e.userID, "2026-12-15", true, ids...)
		e.morning(fiveAM, 1, 2)
		e.today()
		want := []edition.Dismissed{{ID: 1, Title: "Un écart des actualités"}, {ID: 2, Title: "Un écart de la veille", Topic: "java"}}
		if got := e.dismissedSent(0); len(got) != 2 || !reflect.DeepEqual(got[0], want) || !reflect.DeepEqual(got[1], want) {
			t.Errorf("dismissed %+v, want %+v in both sortings", got, want)
		}
	})

	t.Run("A dismissal weighs seven days", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		ids := e.keptFor(e.userID, "2026-12-09", e.past(store.SectionGeneral, "Un écart ancien", "", "Un article"))
		e.dismissFor(e.userID, "2026-12-09", true, ids...)
		e.morning(fiveAM, 1, 2)
		e.today()
		if got := e.dismissedSent(0); len(got) != 2 || len(got[0]) != 1 || len(got[1]) != 1 {
			t.Errorf("dismissed of 16 December %+v, want the event of 9 December in both", got)
		}
		from := len(e.writer.sorts)
		e.clock.Set(e.paris(fiveAMNext))
		e.morning(fiveAMNext, 3, 4)
		e.today()
		if got := e.dismissedSent(from); len(got) != 2 || got[0] != nil || got[1] != nil {
			t.Errorf("dismissed of 17 December %+v, want none", got)
		}
	})

	t.Run("An event put back no longer weighs", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		ids := e.keptFor(e.userID, "2026-12-15", e.past(store.SectionGeneral, "Un écart remis", "", "Un article"))
		e.dismissFor(e.userID, "2026-12-15", true, ids...)
		e.dismissFor(e.userID, "2026-12-15", false, ids...)
		e.morning(fiveAM, 1, 2)
		e.today()
		if got := e.dismissedSent(0); len(got) != 2 || got[0] != nil || got[1] != nil {
			t.Errorf("dismissed %+v, want none", got)
		}
	})

	t.Run("A dismissal that arrives after the try started counts from the next edition", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		ids := e.keptFor(e.userID, "2026-12-15", e.past(store.SectionGeneral, "Un écart tardif", "", "Un article"))
		e.writer.sort[store.SectionGeneral] = func(context.Context, edition.SortRequest) (edition.Sorting, error) {
			e.dismissFor(e.userID, "2026-12-15", true, ids...) // reaches the server while the try runs
			return edition.Sorting{}, nil
		}
		e.morning(fiveAM, 1, 2)
		e.today()
		if got := e.dismissedSent(0); len(got) != 2 || got[0] != nil || got[1] != nil {
			t.Errorf("dismissed of 16 December %+v, want none", got)
		}
		delete(e.writer.sort, store.SectionGeneral)
		from := len(e.writer.sorts)
		e.clock.Set(e.paris(fiveAMNext))
		e.morning(fiveAMNext, 3, 4)
		e.today()
		if got := e.dismissedSent(from); len(got) != 2 || len(got[0]) != 1 || got[0][0].Title != "Un écart tardif" {
			t.Errorf("dismissed of 17 December %+v, want the event", got)
		}
	})

	t.Run("A followed event does not weigh", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		ids := e.keptFor(e.userID, "2026-12-14",
			e.past(store.SectionGeneral, "Un écart suivi", "", "Un article suivi"),
			e.past(store.SectionGeneral, "Un écart dont le suivi est arrêté", "", "Un article arrêté"))
		e.followAt(followA, "2026-12-14", e.paris("2026-12-14 05:00"), 1)
		e.followAt(followB, "2026-12-14", e.paris("2026-12-14 05:00"), 2)
		if _, err := e.st.ChangeFollow(context.Background(), e.userID, followB, true); err != nil {
			t.Fatal(err)
		}
		step := told(e.past(store.SectionGeneral, "Une suite suivie", "", "Un article de la suite"))
		step.Follow = storetest.FollowSeq(t, e.path, e.userID, followA)
		steps := e.keptFor(e.userID, "2026-12-15", step)
		e.dismissFor(e.userID, "2026-12-14", true, ids...)
		e.dismissFor(e.userID, "2026-12-15", true, steps...)
		e.morning(fiveAM, 1, 2)
		e.today()
		want := []edition.Dismissed{{ID: 1, Title: "Un écart dont le suivi est arrêté"}}
		if got := e.dismissedSent(0); len(got) != 2 || !reflect.DeepEqual(got[0], want) {
			t.Errorf("dismissed %+v, want %+v", got, want)
		}
	})

	t.Run("Forty dismissed events at most, the latest first", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		for day := 9; day <= 15; day++ {
			date := fmt.Sprintf("2026-12-%02d", day)
			var stories []store.EditionStory
			for n := range 7 {
				stories = append(stories, e.past(store.SectionGeneral, fmt.Sprintf("Écart du %d, %d", day, n+1), "", "Un article"))
			}
			ids := e.keptFor(e.userID, date, stories...)
			if day == 9 {
				ids = ids[:3]
			}
			e.dismissFor(e.userID, date, true, ids...)
		}
		e.morning(fiveAM, 1, 2)
		e.today()
		got := e.writer.sorts[0].Dismissed
		if len(got) != 40 || got[0].Title != "Écart du 15, 1" || got[39].Title != "Écart du 10, 5" || got[39].ID != 40 {
			t.Errorf("%d dismissed events, from %+v to %+v; want 40, from the 15th to the fifth of the 10th", len(got), got[0], got[len(got)-1])
		}
	})

	t.Run("A topic no longer followed is not named", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		ids := e.keptFor(e.userID, "2026-12-15", e.past(store.SectionTech, "Un écart de bases", "Bases de données", "Un article"))
		e.dismissFor(e.userID, "2026-12-15", true, ids...)
		storetest.StopTopic(t, e.st, e.userID, "Bases de données")
		e.morning(fiveAM, 1, 2)
		e.today()
		if want := []edition.Dismissed{{ID: 1, Title: "Un écart de bases"}}; !reflect.DeepEqual(e.writer.sorts[1].Dismissed, want) {
			t.Errorf("dismissed %+v, want %+v", e.writer.sorts[1].Dismissed, want)
		}
	})

	t.Run("A topic renamed keeps its dismissed events", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		e.follow("Vélo à Lille", "Les pistes.")
		e.follow("Voile", "Les régates.")
		ids := e.keptFor(e.userID, "2026-12-15", e.past(store.SectionTech, "Un écart de voile", "Voile", "Un article"))
		e.dismissFor(e.userID, "2026-12-15", true, ids...)
		storetest.SetTopicWords(t, e.st, e.userID, "Voile", "Voile légère", "Les dériveurs.")
		storetest.StopTopic(t, e.st, e.userID, "Vélo à Lille")
		e.morning(fiveAM, 1, 2)
		e.today()
		tech := e.writer.sorts[1]
		if want := []edition.Dismissed{{ID: 1, Title: "Un écart de voile", Topic: "theme-1"}}; !reflect.DeepEqual(tech.Dismissed, want) {
			t.Errorf("dismissed %+v, want %+v", tech.Dismissed, want)
		}
		if i := slices.IndexFunc(tech.Topics, func(t edition.Topic) bool { return t.Key == "theme-1" }); i < 0 || tech.Topics[i].Name != "Voile légère" {
			t.Errorf("topics %+v, want « Voile légère » as theme-1", tech.Topics)
		}
	})

	t.Run("The dismissed events of another user are never sent", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		otherID := e.user("other")
		ids := e.keptFor(e.userID, "2026-12-15", e.past(store.SectionGeneral, "Un écart du premier", "", "Un article"))
		e.keptFor(otherID, "2026-12-15", e.past(store.SectionGeneral, "Un événement du second", "", "Un article"))
		e.dismissFor(e.userID, "2026-12-15", true, ids...)
		for _, user := range []string{e.userID, otherID} {
			for _, s := range []store.FeedSource{marais, dune} {
				e.announceTo(user, s, fiveAM, e.entry(eventTitle(1), four))
			}
			e.announceTo(user, octet, fiveAM, e.entry(eventTitle(2), four))
		}
		e.today()
		sent := 0
		for _, r := range e.writer.requests {
			if r.sort == nil {
				continue
			}
			if r.userID == otherID && r.sort.Dismissed != nil {
				t.Errorf("a request of the second user holds %+v", r.sort.Dismissed)
			}
			if r.userID == e.userID && len(r.sort.Dismissed) == 1 {
				sent++
			}
		}
		if sent != 2 {
			t.Errorf("%d requests of the first user hold the dismissal, want 2", sent)
		}
	})
}

// TestDismissedTitles follows « A dismissed event is sent by its title, or by titles the AI may read »
// and « The dismissed events take a bounded share of the request ».
func TestDismissedTitles(t *testing.T) {
	t.Parallel()

	t.Run("The title written by the AI is sent", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		ids := e.keptFor(e.userID, "2026-12-15", told(e.past(store.SectionGeneral, "Un titre rédigé", "", "Un article", "Un autre")))
		e.dismissFor(e.userID, "2026-12-15", true, ids...)
		e.morning(fiveAM, 1, 2)
		e.today()
		if want := []edition.Dismissed{{ID: 1, Title: "Un titre rédigé"}}; !reflect.DeepEqual(e.writer.sorts[0].Dismissed, want) {
			t.Errorf("dismissed %+v, want %+v", e.writer.sorts[0].Dismissed, want)
		}
	})

	t.Run("An event with sentences but no title sends the titles of its articles", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		ids := e.keptFor(e.userID, "2026-12-15", told(e.past(store.SectionGeneral, "", "", "Un article", "Un autre")))
		e.dismissFor(e.userID, "2026-12-15", true, ids...)
		e.morning(fiveAM, 1, 2)
		e.today()
		if want := []edition.Dismissed{{ID: 1, Titles: []string{"Un article", "Un autre"}}}; !reflect.DeepEqual(e.writer.sorts[0].Dismissed, want) {
			t.Errorf("dismissed %+v, want %+v", e.writer.sorts[0].Dismissed, want)
		}
	})

	t.Run("Without a title, only the titles the AI may read are sent", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		story := e.past(store.SectionGeneral, "", "", "Un mot lié", "Un mot refusé", "Un mot premier", "Un mot deuxième", "Un mot troisième", "Un mot quatrième")
		story.Articles[0].LinkOnly = true
		e.sites.refused[story.Articles[1].URL] = true
		ids := e.keptFor(e.userID, "2026-12-15", story)
		e.dismissFor(e.userID, "2026-12-15", true, ids...)
		e.morning(fiveAM, 1, 2)
		e.today()
		want := []edition.Dismissed{{ID: 1, Titles: []string{"Un mot premier", "Un mot deuxième", "Un mot troisième"}}}
		for _, req := range e.writer.sorts {
			if !reflect.DeepEqual(req.Dismissed, want) {
				t.Errorf("dismissed %+v, want %+v", req.Dismissed, want)
			}
		}
		if slices.Contains(e.sites.asked, story.Articles[0].URL) {
			t.Error("the site of a link-only article was asked")
		}
	})

	t.Run("An event with nothing the AI may read does not weigh", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		story := e.past(store.SectionGeneral, "", "", "Un article lié", "Un autre lié")
		story.Articles[0].LinkOnly, story.Articles[1].LinkOnly = true, true
		ids := e.keptFor(e.userID, "2026-12-15", story)
		e.dismissFor(e.userID, "2026-12-15", true, ids...)
		e.morning(fiveAM, 1, 2)
		e.sorted(store.SectionGeneral, answer{events: []named{likeOf("notable", 1, edition.LikeContinues, eventTitle(1))}})
		made := e.today()
		if got := e.dismissedSent(0); len(got) != 2 || got[0] != nil || got[1] != nil {
			t.Errorf("dismissed %+v, want none", got)
		}
		wantStories(t, made, store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
		if c := e.closeOf("2026-12-16"); len(c) != 0 {
			t.Errorf("close events %+v, want none", c)
		}
	})

	t.Run("Long titles leave out the oldest dismissed events", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		var all []string
		for day := 15; day >= 11; day-- {
			date := fmt.Sprintf("2026-12-%02d", day)
			var stories []store.EditionStory
			for n := range 8 {
				title := fmt.Sprintf("Écart %d-%d ", day, n) + strings.Repeat("é", 108)
				all = append(all, title)
				stories = append(stories, e.past(store.SectionGeneral, title, "", "Un article"))
			}
			e.dismissFor(e.userID, date, true, e.keptFor(e.userID, date, stories...)...)
		}
		if total := len(strings.Join(all, "")); total < 9_000 {
			t.Fatalf("titles of %d bytes, want 9,000 at least", total)
		}
		e.morning(fiveAM, 1, 2)
		e.today()
		got := e.writer.sorts[0].Dismissed
		type shaped struct {
			ID     int      `json:"id"`
			Title  string   `json:"title,omitempty"`
			Titles []string `json:"titles,omitempty"`
			Topic  string   `json:"topic,omitempty"`
		}
		var sent []shaped
		var titles []string
		for _, d := range got {
			sent, titles = append(sent, shaped(d)), append(titles, d.Title)
		}
		raw, err := json.Marshal(sent)
		if err != nil {
			t.Fatal(err)
		}
		if len(raw) > 6_000 || len(got) == 0 || len(got) == 40 {
			t.Errorf("dismissed of %d bytes, %d events; want 6,000 at most, some left out", len(raw), len(got))
		}
		if !slices.Equal(titles, all[:len(titles)]) {
			t.Errorf("dismissed %q, want the latest first, the oldest left out", titles)
		}
	})
}

// TestDismissedLike follows « The next step of a dismissed event is set aside », « An event close to a
// dismissal of Ta veille is set aside for its topic only », « A followed event wins over a dismissal »
// and « Without the AI no dismissal weighs ».
func TestDismissedLike(t *testing.T) {
	t.Parallel()

	// dismissedEnv is an env of fiveAM whose owner dismissed, in the edition of 15 December, a general
	// event, then a tech event of the topic named topic ("" none): 1 and 2 in the requests.
	dismissedEnv := func(t *testing.T, topic string, sources ...store.FeedSource) (*env, []int64) {
		t.Helper()
		e := newToldEnv(t, fiveAM, sources...)
		ids := e.keptFor(e.userID, "2026-12-15",
			e.past(store.SectionGeneral, "Un écart des actualités", "", "Un article général"),
			e.past(store.SectionTech, "Un écart de la veille", topic, "Un article tech"))
		e.dismissFor(e.userID, "2026-12-15", true, ids...)
		return e, ids
	}
	// threeMedia has marais, dune and crique announce the events n.
	threeMedia := func(e *env, n ...int) {
		for _, s := range []store.FeedSource{marais, dune, crique} {
			for _, event := range n {
				e.announce(s, fiveAM, e.entry(eventTitle(event), four))
			}
		}
	}
	// techArticles has octet announce the events n, one article each.
	techArticles := func(e *env, n ...int) {
		for _, event := range n {
			e.announce(octet, fiveAM, e.entry(eventTitle(event), four))
		}
	}

	t.Run("The next step of a dismissal leaves the general news", func(t *testing.T) {
		e, ids := dismissedEnv(t, "", marais, dune, crique)
		threeMedia(e, 1, 2)
		e.sorted(store.SectionGeneral, answer{events: []named{likeOf("notable", 1, edition.LikeContinues, eventTitle(1)), event("notable", eventTitle(2))}})
		made := e.today()
		wantStories(t, made, store.SectionGeneral, []string{eventTitle(2), eventTitle(2), eventTitle(2)})
		c := e.closeOf("2026-12-16")
		if len(c) != 1 || c[0].Section != store.SectionGeneral || len(c[0].Articles) != 3 || c[0].Dismissed == nil || c[0].Dismissed.StoryID != ids[0] {
			t.Errorf("close events %+v, want the event, close to the general dismissal", c)
		}
	})

	t.Run("An important next step of a dismissal enters the general news", func(t *testing.T) {
		e, _ := dismissedEnv(t, "", marais, dune)
		e.twoMedia(1)
		e.sorted(store.SectionGeneral, answer{events: []named{likeOf("important", 1, edition.LikeContinues, eventTitle(1))}})
		wantStories(t, e.today(), store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
		if c := e.closeOf("2026-12-16"); len(c) != 0 {
			t.Errorf("close events %+v, want none", c)
		}
	})

	t.Run("The next step of a general dismissal leaves the tech watch", func(t *testing.T) {
		e, ids := dismissedEnv(t, "", octet)
		techArticles(e, 1, 2)
		e.sorted(store.SectionTech, answer{events: []named{likeOf("java", 1, edition.LikeContinues, eventTitle(1)), event("java", eventTitle(2))}})
		wantStories(t, e.today(), store.SectionTech, []string{eventTitle(2)})
		c := e.closeOf("2026-12-16")
		if len(c) != 1 || c[0].Section != store.SectionTech || c[0].Dismissed == nil || c[0].Dismissed.StoryID != ids[0] {
			t.Errorf("close events %+v, want the event, close to the general dismissal", c)
		}
	})

	t.Run("An event that would not have entered is not kept as close", func(t *testing.T) {
		e, _ := dismissedEnv(t, "", marais, dune)
		e.announce(marais, fiveAM, e.entry(eventTitle(1), four))
		e.sorted(store.SectionGeneral, answer{events: []named{likeOf("info", 1, edition.LikeContinues, eventTitle(1))}})
		wantStories(t, e.today(), store.SectionGeneral)
		if c := e.closeOf("2026-12-16"); len(c) != 0 {
			t.Errorf("close events %+v, want none", c)
		}
	})

	t.Run("An unknown dismissed event is ignored", func(t *testing.T) {
		e, _ := dismissedEnv(t, "", marais, dune, octet)
		e.twoMedia(1)
		techArticles(e, 2)
		e.sorted(store.SectionGeneral, answer{events: []named{likeOf("notable", 9, edition.LikeContinues, eventTitle(1))}})
		e.sorted(store.SectionTech, answer{events: []named{likeOf("java", 1, "suite", eventTitle(2))}})
		made := e.today()
		wantStories(t, made, store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
		wantStories(t, made, store.SectionTech, []string{eventTitle(2)})
		if c := e.closeOf("2026-12-16"); len(c) != 0 {
			t.Errorf("close events %+v, want none", c)
		}
	})

	t.Run("A close event leaves its place to the next one", func(t *testing.T) {
		e, _ := dismissedEnv(t, "", octet)
		techArticles(e, 1, 2, 3)
		e.sorted(store.SectionTech, answer{events: []named{
			likeOf("java", 1, edition.LikeContinues, eventTitle(1)), event("java", eventTitle(2)), event("java", eventTitle(3)),
		}})
		wantStories(t, e.today(), store.SectionTech, []string{eventTitle(2)}, []string{eventTitle(3)})
	})

	t.Run("A close event of the same topic leaves the tech watch", func(t *testing.T) {
		e, ids := dismissedEnv(t, "Java et JVM", octet)
		techArticles(e, 1, 2)
		e.sorted(store.SectionTech, answer{events: []named{likeOf("java", 2, edition.LikeClose, eventTitle(1)), event("java", eventTitle(2))}})
		wantStories(t, e.today(), store.SectionTech, []string{eventTitle(2)})
		if c := e.closeOf("2026-12-16"); len(c) != 1 || c[0].Dismissed == nil || c[0].Dismissed.StoryID != ids[1] {
			t.Errorf("close events %+v, want the event, close to the tech dismissal", c)
		}
	})

	t.Run("A close event of another topic stays", func(t *testing.T) {
		e, _ := dismissedEnv(t, "Java et JVM", octet)
		techArticles(e, 1)
		e.sorted(store.SectionTech, answer{events: []named{likeOf("databases", 2, edition.LikeClose, eventTitle(1))}})
		wantStories(t, e.today(), store.SectionTech, []string{eventTitle(1)})
		if c := e.closeOf("2026-12-16"); len(c) != 0 {
			t.Errorf("close events %+v, want none", c)
		}
	})

	t.Run("A close event of the general news stays", func(t *testing.T) {
		e, _ := dismissedEnv(t, "", marais, dune)
		e.twoMedia(1)
		e.sorted(store.SectionGeneral, answer{events: []named{likeOf("notable", 1, edition.LikeClose, eventTitle(1))}})
		wantStories(t, e.today(), store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
		if c := e.closeOf("2026-12-16"); len(c) != 0 {
			t.Errorf("close events %+v, want none", c)
		}
	})

	t.Run("A dismissal of a topic no longer followed sets nothing aside as close", func(t *testing.T) {
		e, _ := dismissedEnv(t, "Bases de données", octet)
		storetest.StopTopic(t, e.st, e.userID, "Bases de données")
		techArticles(e, 1)
		e.sorted(store.SectionTech, answer{events: []named{likeOf("java", 2, edition.LikeClose, eventTitle(1))}})
		wantStories(t, e.today(), store.SectionTech, []string{eventTitle(1)})
		if c := e.closeOf("2026-12-16"); len(c) != 0 {
			t.Errorf("close events %+v, want none", c)
		}
	})

	t.Run("A next step marked as continuing a dismissal stays a next step", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		e.following(followA)
		ids := e.keptFor(e.userID, "2026-12-14", e.past(store.SectionGeneral, "Un écart", "", "Un article"))
		e.dismissFor(e.userID, "2026-12-14", true, ids...)
		e.twoMedia(1)
		step := stepOf("notable", 1, eventTitle(1))
		step.like = edition.DismissedLike{ID: 1, How: edition.LikeContinues}
		e.sorted(store.SectionGeneral, answer{events: []named{step}})
		e.today()
		if steps := titlesOf(e.reading().Followed); !slices.Equal(steps, []string{eventTitle(1)}) {
			t.Errorf("next steps %q, want the event", steps)
		}
		if c := e.closeOf("2026-12-16"); len(c) != 0 {
			t.Errorf("close events %+v, want none", c)
		}
	})

	t.Run("An edition made of titles ignores the dismissals", func(t *testing.T) {
		const seven = "2026-12-16 07:00" // the AI is no longer waited for
		e := newToldEnv(t, seven, marais, dune, octet)
		otherID := e.user("other")
		ids := e.keptFor(e.userID, "2026-12-15", e.past(store.SectionGeneral, "Un écart", "", "Un article"))
		e.dismissFor(e.userID, "2026-12-15", true, ids...)
		for _, user := range []string{e.userID, otherID} {
			for _, s := range []store.FeedSource{marais, dune} {
				e.announceTo(user, s, seven, e.entry(eventTitle(1), four))
			}
			e.announceTo(user, octet, seven, e.entry(eventTitle(2), four))
		}
		e.failing("sort", store.SectionGeneral, edition.ErrSilent)
		e.failing("sort", store.SectionTech, edition.ErrSilent)
		e.today()
		mine, others := storetest.Editions(t, e.path, e.userID), storetest.Editions(t, e.path, otherID)
		// Each user's pages have addresses of their own: the events are compared by their titles.
		last := func(editions []store.Edition) (events []string) {
			for _, s := range editions[len(editions)-1].Stories {
				events = append(events, fmt.Sprintf("%s %q %q", s.Section, s.Title, s.Articles[0].Title))
			}
			return events
		}
		if len(last(mine)) == 0 || !slices.Equal(last(mine), last(others)) {
			t.Errorf("events %+v, want those of the user without dismissal %+v", last(mine), last(others))
		}
		if c := e.closeOf("2026-12-16"); len(c) != 0 {
			t.Errorf("close events %+v, want none", c)
		}
	})
}

// TestCloseKept follows « The events close to a dismissal are kept with their edition ».
func TestCloseKept(t *testing.T) {
	t.Parallel()

	t.Run("Close events are kept apart from the events", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		ids := e.keptFor(e.userID, "2026-12-15", e.past(store.SectionGeneral, "Un écart du 15", "", "Un article"))
		e.dismissFor(e.userID, "2026-12-15", true, ids...)
		e.twoMedia(1, 2)
		e.sorted(store.SectionGeneral, answer{events: []named{event("notable", eventTitle(1)), likeOf("notable", 1, edition.LikeContinues, eventTitle(2))}})
		made := e.today()
		wantStories(t, made, store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
		c := e.closeOf("2026-12-16")
		want := store.DismissedRef{Date: "2026-12-15", MadeAt: e.paris("2026-12-15 05:00"), StoryID: ids[0], Title: "Un écart du 15"}
		if len(c) != 1 || len(c[0].Articles) != 2 || c[0].Articles[0].Title != eventTitle(2) || c[0].Dismissed == nil || *c[0].Dismissed != want {
			t.Errorf("close events %+v, want one with its articles and %+v", c, want)
		}
	})

	t.Run("A section keeps ten close events at most", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, octet)
		ids := e.keptFor(e.userID, "2026-12-15", e.past(store.SectionTech, "Un écart", "Java et JVM", "Un article"))
		e.dismissFor(e.userID, "2026-12-15", true, ids...)
		var a answer
		for n := range 12 {
			e.announce(octet, fiveAM, e.entry(eventTitle(n), four))
			a.events = append(a.events, likeOf("java", 1, edition.LikeContinues, eventTitle(n)))
		}
		e.sorted(store.SectionTech, a)
		wantStories(t, e.today(), store.SectionTech)
		want := make([]string, 0, 10)
		for n := range 10 {
			want = append(want, eventTitle(n))
		}
		if got := closeTitles(e.closeOf("2026-12-16")); !slices.Equal(got, want) {
			t.Errorf("close events %q, want the first ten", got)
		}
	})

	t.Run("An edition that cannot be saved keeps no close event", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		ids := e.keptFor(e.userID, "2026-12-15", e.past(store.SectionGeneral, "Un écart", "", "Un article"))
		e.dismissFor(e.userID, "2026-12-15", true, ids...)
		e.twoMedia(1, 2)
		e.sorted(store.SectionGeneral, answer{events: []named{event("notable", eventTitle(1)), likeOf("notable", 1, edition.LikeContinues, eventTitle(2))}})
		allow := storetest.RefuseCloseArticleWrites(t, e.path)
		e.maker.Make(t.Context())
		if editions := e.editions(); len(editions) != 1 {
			t.Errorf("editions %+v, want the one of 15 December alone", editions)
		}
		allow()
	})

	t.Run("The close events of a user are the user's own", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		otherID := e.user("other")
		ids := e.keptFor(e.userID, "2026-12-15", e.past(store.SectionGeneral, "Un écart", "", "Un article"))
		e.keptFor(otherID, "2026-12-15", e.past(store.SectionGeneral, "Un événement", "", "Un article"))
		e.dismissFor(e.userID, "2026-12-15", true, ids...)
		for _, user := range []string{e.userID, otherID} {
			for _, s := range []store.FeedSource{marais, dune} {
				e.announceTo(user, s, fiveAM, e.entry(eventTitle(1), four), e.entry(eventTitle(2), four))
			}
		}
		e.sorted(store.SectionGeneral, answer{events: []named{event("notable", eventTitle(1)), likeOf("notable", 1, edition.LikeContinues, eventTitle(2))}})
		e.today()
		if c := e.closeOf("2026-12-16"); len(c) != 1 {
			t.Errorf("close events of the first user %+v, want one", c)
		}
		kept, err := e.st.KeptEdition(t.Context(), otherID, "2026-12-16")
		if err != nil || len(kept.Close) != 0 || len(kept.Stories) != 2 {
			t.Errorf("edition of the second user %+v, %v; want both events and no close event", kept, err)
		}
	})

	t.Run("the log of the edition counts the close events of each section", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		ids := e.keptFor(e.userID, "2026-12-15", e.past(store.SectionGeneral, "Un écart secret", "", "Un article"))
		e.dismissFor(e.userID, "2026-12-15", true, ids...)
		e.twoMedia(1)
		e.announce(octet, fiveAM, e.entry(eventTitle(2), four), e.entry(eventTitle(3), four))
		e.sorted(store.SectionGeneral, answer{events: []named{likeOf("notable", 1, edition.LikeContinues, eventTitle(1))}})
		e.sorted(store.SectionTech, answer{events: []named{likeOf("java", 1, edition.LikeContinues, eventTitle(2)), likeOf("ai", 1, edition.LikeContinues, eventTitle(3))}})
		e.today()
		lines := e.logLines("news edition made")
		if len(lines) != 1 || lines[0]["close_general"] != 1.0 || lines[0]["close_tech"] != 2.0 {
			t.Errorf("lines %v, want close_general 1 and close_tech 2", lines)
		}
		for _, secret := range []string{"Un écart secret", eventTitle(1), eventTitle(2), "java", "Java et JVM"} {
			if strings.Contains(e.logs.String(), secret) {
				t.Errorf("the logs hold %q", secret)
			}
		}
	})
}

// TestTopicWeights follows « The tech watch holds what is relevant to a followed topic » for the
// weight of a topic (RG-141).
func TestTopicWeights(t *testing.T) {
	t.Parallel()

	weigh := func(e *env, name, weight string) {
		e.t.Helper()
		if _, err := e.st.UpdateTopic(context.Background(), e.userID, storetest.TopicID(e.t, e.st, e.userID, name), store.TopicEdit{Weight: &weight}); err != nil {
			e.t.Fatal(err)
		}
	}

	t.Run("The weight of a topic gives its places", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, octet)
		weigh(e, "Java et JVM", store.WeightMore)
		weigh(e, "Bases de données", store.WeightLess)
		var a answer
		n := 0
		for _, topic := range []string{"java", "infra", "databases"} {
			for range 4 {
				e.announce(octet, fiveAM, e.entry(eventTitle(n), four))
				a.events = append(a.events, event(topic, eventTitle(n)))
				n++
			}
		}
		e.sorted(store.SectionTech, a)
		wantStories(t, e.today(), store.SectionTech, []string{eventTitle(0)}, []string{eventTitle(1)}, []string{eventTitle(2)},
			[]string{eventTitle(4)}, []string{eventTitle(5)}, []string{eventTitle(8)})
	})

	t.Run("The section holds ten events at most", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, octet)
		e.follow("Vélo à Lille", "Les pistes.")
		e.follow("Voile", "Les régates.")
		topics, err := e.st.Topics(t.Context(), e.userID)
		if err != nil || len(topics) != 7 {
			t.Fatalf("topics %+v, %v; want seven", topics, err)
		}
		var a answer
		n := 0
		for i, topic := range topics {
			weigh(e, topic.Name, store.WeightMore)
			key := topic.Key
			if key == "" {
				key = fmt.Sprintf("theme-%d", i-4)
			}
			for range 3 {
				e.announce(octet, fiveAM, e.entry(eventTitle(n), four))
				a.events = append(a.events, event(key, eventTitle(n)))
				n++
			}
		}
		e.sorted(store.SectionTech, a)
		var want [][]string
		for i := range 10 {
			want = append(want, []string{eventTitle(i)})
		}
		wantStories(t, e.today(), store.SectionTech, want...)
	})
}

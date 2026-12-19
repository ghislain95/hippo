package newswriting_test

import (
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/changes/dismiss-learns/specs/news-writing/spec.md that the requests, the
// answers and the logs answer (dismiss-learns design D2, D3, D5, D9, D11), with the real writer.

// pastStory is an event of the general news of an edition kept, with the title the AI wrote ("" none)
// and an article titled each of titles, at a page of its own.
func (e *env) pastStory(title string, titles ...string) store.EditionStory {
	e.t.Helper()
	story := store.EditionStory{Section: store.SectionGeneral, Title: title}
	if title != "" {
		story.Sentences = []store.EditionSentence{{Text: "Une phrase rédigée.", Sources: []int{1}}}
	}
	for _, t := range titles {
		e.links++
		url := fmt.Sprintf("http://passe%d.example.com/article", e.links)
		story.Articles = append(story.Articles, store.EditionArticle{
			Source: "le-marais", Media: "Le Marais", Title: t, URL: url, NormalizedURL: url, PublishedAt: e.paris("2026-12-10 04:00"),
		})
	}
	return story
}

// dismissedFor saves for userID the edition of date (YYYY-MM-DD) of stories and dismisses them all.
func (e *env) dismissedFor(userID, date string, stories ...store.EditionStory) {
	e.t.Helper()
	madeAt := e.paris(date + " 05:00")
	storetest.AddEdition(e.t, e.st, userID, store.Edition{Date: date, MadeAt: madeAt, Stories: stories})
	kept, err := e.st.KeptEdition(e.t.Context(), userID, date)
	if err != nil {
		e.t.Fatal(err)
	}
	dismissed := true
	for _, state := range kept.States {
		if _, err := e.st.MarkEditionStory(e.t.Context(), userID, date, state.ID, store.StoryChange{MadeAt: madeAt, Dismissed: &dismissed}); err != nil {
			e.t.Fatal(err)
		}
	}
}

// TestDismissedRequests follows the scenarios of the requests with dismissed events.
func TestDismissedRequests(t *testing.T) {
	t.Parallel()

	t.Run("dismissed is sent as data to both sortings, and absent without any", func(t *testing.T) {
		e := aDay(t, fiveAM)
		e.dismissedFor(e.userID, "2026-12-15", e.pastStory("Un écart rédigé", "Un article"), e.pastStory("", "Un titre lu", "Un autre lu"))
		e.today()
		for _, r := range e.ai.requests("") {
			switch {
			case strings.HasPrefix(r.step(), "sort"):
				if len(r.Dismissed) != 2 || r.Dismissed[0].ID != 1 || r.Dismissed[0].Title != "Un écart rédigé" ||
					r.Dismissed[1].ID != 2 || strings.Join(r.Dismissed[1].Titles, "|") != "Un titre lu|Un autre lu" {
					t.Errorf("%s: dismissed %+v, want both events", r.step(), r.Dismissed)
				}
			case strings.Contains(r.user, `"dismissed"`) || strings.Contains(r.user, "Un titre lu"):
				t.Errorf("%s holds the dismissed events: %.300s", r.step(), r.user)
			}
		}
		other := aDay(t, fiveAM)
		other.today()
		for _, r := range other.ai.requests("") {
			if strings.Contains(r.user, `"dismissed"`) {
				t.Errorf("%s holds dismissed without any dismissal: %.300s", r.step(), r.user)
			}
		}
	})

	t.Run("The request keeps its limit with the dismissed events", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune, crique)
		var dismissed []store.EditionStory
		for n := range 40 {
			dismissed = append(dismissed, e.pastStory(fmt.Sprintf("Un écart numéro %02d du port de Lorme, sur sa digue et ses grues", n), "Un article"))
		}
		e.dismissedFor(e.userID, "2026-12-15", dismissed...)
		const lone = 700
		title := func(n int) string { return fmt.Sprintf("Cerf%03d et brume%03d", n, n) }
		var entries []store.FeedEntry
		for n := range lone {
			entry := e.entry(title(n), strings.Repeat("a ", 100), four)
			entry.PublishedAt = e.paris("2026-12-15 06:00").Add(time.Duration(n) * time.Minute)
			entries = append(entries, entry)
		}
		e.announce(marais, append(entries, e.entry(barrage, "", "2026-12-14 06:00"))...)
		e.announce(dune, e.entry(barrage, "", "2026-12-14 06:00"))
		e.announce(crique, e.entry(barrage, "", "2026-12-14 06:00"))
		e.today()
		for _, r := range e.ai.requests("") {
			if len(r.raw) > 180_000 {
				t.Errorf("%s: a body of %d bytes, want 180,000 at most", r.step(), len(r.raw))
			}
		}
		r := e.ai.requests("sort general")[0]
		if len(r.Dismissed) != 40 {
			t.Errorf("%d dismissed events, want 40", len(r.Dismissed))
		}
		kept := len(r.Articles) - 3
		if l := e.lines("news edition call")[0]; kept < 100 || l["left_out"] != float64(lone-kept) || l["dismissed"] != 40.0 {
			t.Errorf("log line %v, want %d left out and 40 dismissed", l, lone-kept)
		}
	})

	t.Run("Two weights send the same requests", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune, octet)
		otherID := e.user("other")
		for user, weight := range map[string]string{e.userID: store.WeightMore, otherID: store.WeightLess} {
			java := storetest.TopicID(t, e.st, user, "Java et JVM")
			if _, err := e.st.UpdateTopic(t.Context(), user, java, store.TopicEdit{Weight: &weight}); err != nil {
				t.Fatal(err)
			}
			e.announceTo(user, marais, e.entry(barrage, "La paroi se fissure.", four))
			e.announceTo(user, dune, e.entry(barrageToo, "Une visite du mur.", four))
			e.announceTo(user, octet, e.entry(compilateur, "Il ne s'arrête plus.", four), e.entry(noyau, "Il démarre.", four))
		}
		e.today()
		sorts := append(e.ai.requests("sort general"), e.ai.requests("sort tech")...)
		if len(sorts) != 4 {
			t.Fatalf("%d sortings, want two for each user", len(sorts))
		}
		for i := range 2 {
			first, second := sorts[2*i], sorts[2*i+1]
			if first.user != second.user {
				t.Errorf("%s: the requests of the two users differ:\n%s\n%s", first.step(), first.user, second.user)
			}
			for _, word := range []string{store.WeightMore, store.WeightLess, "weight", "places"} {
				if strings.Contains(first.user, `"`+word+`"`) {
					t.Errorf("%s holds %q", first.step(), word)
				}
			}
		}
	})
}

// TestDismissedAnswers follows « An unknown dismissed event is ignored » and « The log counts the
// dismissals ».
func TestDismissedAnswers(t *testing.T) {
	t.Parallel()

	t.Run("An unknown dismissed event is ignored", func(t *testing.T) {
		marks := map[string]any{
			"an unknown number": object{"id": 9, "how": "continues"},
			"an unknown way":    object{"id": 1, "how": "pareil"},
			"close in the news": object{"id": 1, "how": "close"},
			"no way":            object{"id": 1},
			"a number in words": object{"id": "1", "how": "continues"},
			"no object":         "continues",
			"null":              nil,
		}
		for what, mark := range marks {
			e := aDay(t, fiveAM)
			e.dismissedFor(e.userID, "2026-12-15", e.pastStory("Un écart rédigé", "Un article"))
			e.ai.on("sort general", sorting(func(r request) []object {
				event := judged("notable", r.ids(barrage, barrageToo))
				event["dismissed_like"] = mark
				return []object{event}
			}))
			made := e.today()
			if got := titles(made, store.SectionGeneral); len(got) != 1 {
				t.Errorf("%s: general news %q, want the event judged as any other", what, got)
			}
			kept, err := e.st.KeptEdition(t.Context(), e.userID, "2026-12-16")
			if err != nil || len(kept.Close) != 0 {
				t.Errorf("%s: close events %+v, %v; want none", what, kept.Close, err)
			}
			if l := e.lines("news edition call")[0]; l["close"] != 0.0 || l["outcome"] != "ok" {
				t.Errorf("%s: log line %v, want the answer used and no mark", what, l)
			}
		}
	})

	t.Run("The log counts the dismissals", func(t *testing.T) {
		e := aDay(t, fiveAM)
		e.dismissedFor(e.userID, "2026-12-15", e.pastStory("Un premier écart secret", "Un article secret"), e.pastStory("", "Un second écart secret"))
		e.ai.on("sort general", sorting(func(r request) []object {
			event := judged("notable", r.ids(barrage, barrageToo))
			event["dismissed_like"] = object{"id": 1, "how": "continues"}
			return []object{event}
		}))
		e.today()
		sorted := e.lines("news edition call")[0]
		if sorted["kind"] != "sort" || sorted["section"] != "general" || sorted["dismissed"] != 2.0 || sorted["close"] != 1.0 {
			t.Errorf("log line %v, want 2 dismissed and 1 close", sorted)
		}
		if made := e.lines("news edition made"); len(made) != 1 || made[0]["close_general"] != 1.0 {
			t.Errorf("log line of the edition %v, want one close event", made)
		}
		for _, leak := range []string{"écart", "secret", "Valdorme", "barrage"} {
			if strings.Contains(e.logs.String(), leak) {
				t.Errorf("the logs hold %q", leak)
			}
		}
	})
}

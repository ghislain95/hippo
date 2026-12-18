package newswriting_test

import (
	"fmt"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/changes/news-follow/specs/news-writing/spec.md that the requests, the
// answers and the checks of the writer answer (news-follow design D6 to D8), with whole editions.
// Every title, medium and link is fictional (ADR-0027).

// followID is a fictional identifier of a follow, as an app chooses it.
const followID = "01JFQ0F0110W00000000000001"

// lorme is the last step of a follow: an event of two articles told by « Le Marais » and « La Dune »,
// with title and sentences, none when title is "".
func lorme(title string, sentences ...string) store.EditionStory {
	story := store.EditionStory{Section: store.SectionGeneral, Title: title, Importance: store.ImportanceNotable}
	for i, media := range []string{"Le Marais", "La Dune"} {
		url := fmt.Sprintf("http://suivi.example.com/lorme-%d", i+1)
		story.Articles = append(story.Articles, store.EditionArticle{
			Source: "le-marais", Media: media, Title: fmt.Sprintf("Lorme, article %d", i+1), URL: url, NormalizedURL: url,
			PublishedAt: time.Date(2026, 12, 14, 3, 0, 0, 0, time.UTC),
		})
	}
	for _, text := range sentences {
		story.Sentences = append(story.Sentences, store.EditionSentence{Text: text, Sources: []int{1, 2}})
	}
	return story
}

// followed has the owner follow, as followID, the event last of an edition of 15 December 2026.
func (e *env) followed(last store.EditionStory) {
	e.t.Helper()
	madeAt := e.paris("2026-12-15 05:00")
	storetest.AddEdition(e.t, e.st, e.userID, store.Edition{Date: "2026-12-15", MadeAt: madeAt, Stories: []store.EditionStory{last}})
	origin := store.FollowOrigin{Date: "2026-12-15", MadeAt: madeAt, Section: store.SectionGeneral, Position: 1}
	if _, made, err := e.st.FollowEvent(e.t.Context(), e.userID, followID, origin); err != nil || !made {
		e.t.Fatalf("FollowEvent = %t, %v; want a new follow", made, err)
	}
}

// continuing has the AI name the articles of titles, as one notable event of the general news, the
// next step of the first follow of its request.
func continuing(titles ...string) reply {
	return sorting(func(r request) []object {
		return []object{{"articles": r.ids(titles...), "importance": "notable", "follows": 1}}
	})
}

// disagreement is a sentence marked as a disagreement.
func disagreement(text string, sources ...int) object {
	s := sentence(text, sources...)
	s["disagreement"] = true
	return s
}

// step is the event of the edition of the day that continues the follow, and the others.
func (e *env) step() (step store.EditionStory, others []store.EditionStory) {
	e.t.Helper()
	for _, s := range e.today().Stories {
		if s.Follow != 0 {
			step = s
			continue
		}
		others = append(others, s)
	}
	if step.Follow == 0 {
		e.t.Fatalf("no next step; logs:\n%s", e.logs)
	}
	return step, others
}

// kinds are the sentences of s with their kind, a fact being left empty.
func kinds(s store.EditionStory) (got []string) {
	for _, sentence := range s.Sentences {
		got = append(got, strings.TrimSpace(sentence.Text+" "+sentence.Kind))
	}
	return got
}

// TestFollowedRequests follows « The sorting is told the last step of each followed event » for what
// leaves.
func TestFollowedRequests(t *testing.T) {
	t.Parallel()

	t.Run("both sortings hold the last step by a number of the request, and nothing that names the follow", func(t *testing.T) {
		e := aDay(t, fiveAM)
		e.followed(lorme("Les dockers de Lorme bloquent le port", "Les dockers bloquent le port de Lorme."))
		e.today()
		want := []followedStep{{ID: 1, Title: "Les dockers de Lorme bloquent le port", Sentences: []string{"Les dockers bloquent le port de Lorme."}}}
		for _, step := range []string{"sort general", "sort tech"} {
			r := e.ai.requests(step)[0]
			if !reflect.DeepEqual(r.Followed, want) {
				t.Errorf("%s: followed %+v, want %+v", step, r.Followed, want)
			}
			for _, leak := range []string{followID, "Lorme, article", "suivi.example"} {
				if strings.Contains(string(r.raw), leak) {
					t.Errorf("%s holds %q", step, leak)
				}
			}
		}
	})

	t.Run("a step without text sends its titles, and a user who follows nothing sends no followed", func(t *testing.T) {
		e := aDay(t, fiveAM)
		e.ai.on("sort general", sorting(func(r request) []object { return []object{} }))
		e.today()
		if r := e.ai.requests("sort general")[0]; strings.Contains(r.user, "followed") {
			t.Errorf("a request of a user who follows nothing holds followed: %.300s", r.user)
		}

		e = aDay(t, fiveAM)
		e.followed(lorme(""))
		e.today()
		want := []followedStep{{ID: 1, Titles: []string{"Lorme, article 1", "Lorme, article 2"}}}
		if r := e.ai.requests("sort general")[0]; !reflect.DeepEqual(r.Followed, want) || strings.Contains(r.user, `"title":"Lorme`) {
			t.Errorf("followed %+v, want the titles of its articles alone", r.Followed)
		}
		if !slices.Contains(e.web.requests(), "suivi.example.com/robots.txt") {
			t.Errorf("sites asked %v, want the one of the step", e.web.requests())
		}
	})
}

// TestFollowedAnswers checks what is read of follows in a sorting (news-follow design D6, D7).
func TestFollowedAnswers(t *testing.T) {
	t.Parallel()

	for what, follows := range map[string]any{"null": nil, "a text": "1", "zero": 0, "a number the request does not hold": 2} {
		t.Run("follows "+what+" costs its entry alone", func(t *testing.T) {
			e := aDay(t, fiveAM)
			e.followed(lorme("Les dockers de Lorme bloquent le port", "Les dockers bloquent le port."))
			e.ai.on("sort general", sorting(func(r request) []object {
				return []object{{"articles": r.ids(barrage, barrageToo), "importance": "notable", "follows": follows}}
			}))
			made := e.today()
			if len(made.Stories) != 2 || made.Stories[0].Follow != 0 || made.Stories[0].Importance != "notable" {
				t.Errorf("edition %+v, want the event judged as any other", made.Stories)
			}
		})
	}
}

// TestStepWriting follows « The writing of a next step is told its previous step » and « A
// disagreement is told for a next step, from two media ».
func TestStepWriting(t *testing.T) {
	t.Parallel()

	// lormeDay is aDay whose general event tells the next step of a follow: « Le Marais » counts 11
	// terminals reopened, « La Dune » 7.
	lormeDay := func(t *testing.T) *env {
		t.Helper()
		e := newEnv(t, fiveAM, marais, dune, octet)
		e.announce(marais, e.entry(barrage, "11 terminaux ont rouvert.", four))
		e.announce(dune, e.entry(barrageToo, "7 terminaux ont rouvert.", four))
		e.announce(octet, e.entry(compilateur, "Il ne s'arrête plus.", four))
		e.followed(lorme("Les dockers de Lorme bloquent le port", "Les dockers bloquent 9 terminaux sur 12."))
		e.ai.on("sort general", continuing(barrage, barrageToo))
		return e
	}

	t.Run("The previous step is sent, and is no source", func(t *testing.T) {
		e := lormeDay(t)
		e.ai.on("write general", writing(func(r request) []object {
			ids := r.ids(barrage, barrageToo)
			return []object{told(1, "Lorme rouvre", sentence("Des terminaux ont rouvert.", ids...), sentence("Les dockers tiennent 9 terminaux.", ids...))}
		}))
		step, _ := e.step()
		wantStrings(t, "sentences", kinds(step), "Des terminaux ont rouvert.")
		r := e.ai.requests("write general")[0]
		want := &followedStep{Title: "Les dockers de Lorme bloquent le port", Sentences: []string{"Les dockers bloquent 9 terminaux sur 12."}}
		if len(r.Events) != 1 || !reflect.DeepEqual(r.Events[0].Previous, want) {
			t.Errorf("events written %+v, want the next step with its previous step", r.Events)
		}
		if l := e.lines("news edition call")[2]; l["removed_figure"] != 1.0 {
			t.Errorf("log line %v, want a sentence removed for its figure", l)
		}
	})

	t.Run("A disagreement of two media is kept", func(t *testing.T) {
		e := lormeDay(t)
		e.ai.on("write general", writing(func(r request) []object {
			ids := r.ids(barrage, barrageToo)
			return []object{told(1, "Lorme rouvre ses terminaux",
				disagreement("Le Marais compte 11 terminaux rouverts, La Dune 7.", ids...), sentence("Des terminaux ont rouvert.", ids...))}
		}))
		step, _ := e.step()
		wantStrings(t, "sentences", kinds(step), "Des terminaux ont rouvert.", "Le Marais compte 11 terminaux rouverts, La Dune 7. disagreement")
	})

	t.Run("A disagreement of one medium is removed", func(t *testing.T) {
		e := lormeDay(t)
		e.announce(dune, e.entry(ferry, "Les terminaux rouvrent.", four))
		e.ai.on("sort general", continuing(barrage, barrageToo, ferry))
		e.ai.on("write general", writing(func(r request) []object {
			ids := r.ids(barrageToo, ferry)
			return []object{told(1, "Lorme rouvre", sentence("Des terminaux ont rouvert.", ids...), disagreement("La Dune hésite entre deux bilans.", ids...))}
		}))
		step, _ := e.step()
		wantStrings(t, "sentences", kinds(step), "Des terminaux ont rouvert.")
		if l := e.lines("news edition call")[2]; l["removed_disagreement"] != 1.0 {
			t.Errorf("log line %v, want a disagreement removed", l)
		}
	})

	t.Run("A disagreement of an ordinary event is told as a fact", func(t *testing.T) {
		e := lormeDay(t)
		e.ai.on("sort general", sorting(func(r request) []object { return []object{judged("notable", r.ids(barrage, barrageToo))} }))
		e.ai.on("write general", writing(func(r request) []object {
			return []object{told(1, "Lorme rouvre", disagreement("Le Marais compte 11 terminaux rouverts, La Dune 7.", r.ids(barrage, barrageToo)...))}
		}))
		made := e.today()
		if made.Stories[0].Follow != 0 {
			t.Fatalf("event %+v, want no next step", made.Stories[0])
		}
		wantStrings(t, "sentences", kinds(made.Stories[0]), "Le Marais compte 11 terminaux rouverts, La Dune 7.")
		if r := e.ai.requests("write general")[0]; r.Events[0].Previous != nil || strings.Contains(r.user, "previous") {
			t.Errorf("the writing of an ordinary event holds a previous step: %.300s", r.user)
		}
	})

	t.Run("A disagreement with an unknown figure is removed", func(t *testing.T) {
		e := lormeDay(t)
		e.ai.on("write general", writing(func(r request) []object {
			ids := r.ids(barrage, barrageToo)
			return []object{told(1, "Lorme rouvre", sentence("Des terminaux ont rouvert.", ids...),
				disagreement("Le Marais compte 42 terminaux rouverts, La Dune 7.", ids...))}
		}))
		step, _ := e.step()
		wantStrings(t, "sentences", kinds(step), "Des terminaux ont rouvert.")
	})
}

// TestFullRequestFollowed follows « A request stays under its size limit » for the follows.
func TestFullRequestFollowed(t *testing.T) {
	t.Parallel()

	t.Run("The likely next step of a follow is kept in a full request", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune)
		e.followed(lorme("Les dockers de Lorme bloquent le port", "Les dockers bloquent le port."))
		const lone, likely = 700, "Port de Lorme : les dockers lèvent le blocage"
		title := func(n int) string { return fmt.Sprintf("Cerf%03d et brume%03d", n, n) }
		var entries []store.FeedEntry
		for n := range lone {
			entry := e.entry(title(n), strings.Repeat("a ", 100), four)
			entry.PublishedAt = e.paris("2026-12-15 06:00").Add(time.Duration(n) * time.Minute)
			entries = append(entries, entry)
		}
		e.announce(marais, entries...)
		e.announce(dune, e.entry(likely, "", "2026-12-14 06:00")) // the oldest, of one medium
		e.today()
		r := e.ai.requests("sort general")[0]
		if len(r.raw) > 180_000 || len(r.ids(likely)) != 1 {
			t.Errorf("a body of %d bytes holding %d times the likely article, want it under 180,000 and once", len(r.raw), len(r.ids(likely)))
		}
		if kept := len(r.Articles) - 1; kept >= lone || len(r.ids(title(0))) != 0 || len(r.ids(title(lone-1))) != 1 {
			t.Errorf("%d lone articles kept, want the latest ones and not all", kept)
		}
	})
}

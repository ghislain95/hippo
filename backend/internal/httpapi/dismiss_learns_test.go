package httpapi_test

import (
	"fmt"
	"net/http"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/changes/dismiss-learns/specs/news-choices/spec.md and
// edition-reading/spec.md (dismiss-learns design D4, D5, D7): the weight of a topic, the proposals of
// less room, and the events close to a dismissal of an edition. One subtest per scenario, named
// after it, grouped by requirement.

// topicPatch sends body to the topic id of the user of token.
func (f newsFixture) topicPatch(t *testing.T, token string, id int64, body string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPatch, numbered("/api/news/topics/{}", id), token, "application/json", body)
}

// lessProposal is a proposal of the list as the client reads it.
type lessProposal struct {
	TopicID   int64  `json:"topic_id"`
	Name      string `json:"name"`
	Dismissed int    `json:"dismissed"`
}

// proposalsOf reads the proposals of the list of the user of token.
func (f fixture) proposalsOf(t *testing.T, token string) []lessProposal {
	t.Helper()
	body, _ := wantBody[struct {
		LessProposals []lessProposal `json:"less_proposals"`
	}](t, f.get(t, "/api/editions", token), "EditionList")
	return body.LessProposals
}

// madeOn is when an edition of date (YYYY-MM-DD) of the tests is made: 05:05 in Paris, in winter.
func madeOn(t *testing.T, date string) time.Time {
	t.Helper()
	day, err := time.Parse(time.DateOnly, date)
	if err != nil {
		t.Fatal(err)
	}
	return day.Add(4*time.Hour + 5*time.Minute)
}

// techOf saves for userID an edition of date with a general event, then tech events of the topic
// topicID, and dismisses through the store the tech events of the places given (from 0).
func (f fixture) techOf(t *testing.T, userID, date string, topicID int64, events int, dismissed ...int) {
	t.Helper()
	edition := store.Edition{Date: date, MadeAt: madeOn(t, date), Stories: []store.EditionStory{
		{Section: store.SectionGeneral, Articles: []store.EditionArticle{editionArticleOf("Le Marais", date+"-g")}},
	}}
	for n := range events {
		edition.Stories = append(edition.Stories, store.EditionStory{
			Section: store.SectionTech, Topic: "java", TopicID: topicID,
			Articles: []store.EditionArticle{editionArticleOf("Octet", fmt.Sprintf("%s-t%d", date, n))},
		})
	}
	storetest.AddEdition(t, f.store, userID, edition)
	kept, err := f.store.KeptEdition(t.Context(), userID, date)
	if err != nil {
		t.Fatal(err)
	}
	yes := true
	for _, place := range dismissed {
		if _, err := f.store.MarkEditionStory(t.Context(), userID, date, kept.States[1+place].ID,
			store.StoryChange{MadeAt: edition.MadeAt, Dismissed: &yes}); err != nil {
			t.Fatal(err)
		}
	}
}

func TestTopicWeight(t *testing.T) {
	t.Parallel()

	t.Run("A followed topic has a weight", func(t *testing.T) {
		t.Run("A topic starts at Normal", func(t *testing.T) {
			f := startedNews(t)
			garden := f.followed(t, members{"key": "garden", "name": "Plantes et jardin", "text": "Les semis."})
			velo := f.followed(t, members{"name": "Vélo à Lille", "text": "Les pistes."})
			if garden.Weight != "normal" || velo.Weight != "normal" {
				t.Errorf("weights %q and %q, want normal", garden.Weight, velo.Weight)
			}
			b := f.choices(t)
			for _, name := range []string{"Plantes et jardin", "Vélo à Lille"} {
				if w := b.topic(t, name).Weight; w != "normal" {
					t.Errorf("%s at %q in the choices, want normal", name, w)
				}
			}
		})

		t.Run("A topic followed again starts at Normal", func(t *testing.T) {
			f := startedNews(t)
			java := f.choices(t).topic(t, "Java et JVM")
			wantBody[topicBody](t, f.topicPatch(t, testToken, java.ID, `{"weight": "less"}`), "NewsTopic")
			wantStatus(t, f.write(t, http.MethodDelete, numbered("/api/news/topics/{}", java.ID), nil), http.StatusNoContent)
			f.followed(t, members{"key": "java", "name": "Java et JVM", "text": "Les sorties."})
			if w := f.choices(t).topic(t, "Java et JVM").Weight; w != "normal" {
				t.Errorf("weight %q, want normal", w)
			}
		})
	})

	t.Run("The weight of a topic is changed by the user only", func(t *testing.T) {
		t.Run("The weight is changed", func(t *testing.T) {
			f := startedNews(t)
			java := f.choices(t).topic(t, "Java et JVM")
			got, _ := wantBody[topicBody](t, f.topicPatch(t, testToken, java.ID, `{"weight": "more"}`), "NewsTopic")
			if got.Weight != "more" || got.Name != java.Name || got.Text != java.Text || !reflect.DeepEqual(got.FeedIDs, java.FeedIDs) {
				t.Errorf("topic %+v, want %+v at more", got, java)
			}
			if w := f.choices(t).topic(t, "Java et JVM").Weight; w != "more" {
				t.Errorf("weight %q in the choices, want more", w)
			}
		})

		t.Run("An unknown weight is refused", func(t *testing.T) {
			f := startedNews(t)
			java := f.choices(t).topic(t, "Java et JVM")
			f.unchangedBy(t, func() {
				for _, body := range []string{
					`{"weight": "double"}`, `{"weight": "Normal"}`, `{"weight": null}`, `{"name": "Autre", "weight": "double"}`,
					`{"name": "Autre", "weight": null}`, `{"text": "Autres mots.", "weight": null}`,
				} {
					assertProblemType(t, f.topicPatch(t, testToken, java.ID, body), http.StatusBadRequest, blankType)
				}
			})
		})

		t.Run("Dismissals change no weight", func(t *testing.T) {
			f := startedNews(t)
			java := f.choices(t).topic(t, "Java et JVM")
			for _, date := range []string{"2026-12-14", "2026-12-15"} {
				f.techOf(t, f.userID, date, java.ID, 3, 0, 1, 2)
			}
			f.unchangedBy(t, func() { f.makeEdition(t, f.store, "2026-12-16 05:00") })
		})
	})

	t.Run("A proposal of less room is declined for thirty days", func(t *testing.T) {
		t.Run("A proposal is declined", func(t *testing.T) {
			f := startedNews(t)
			f.clock.Set(inParis(t, "2026-12-17 08:00"))
			java := f.choices(t).topic(t, "Java et JVM")
			f.techOf(t, f.userID, "2026-12-17", java.ID, 3, 0, 1, 2)
			if got := f.proposalsOf(t, testToken); len(got) != 1 {
				t.Fatalf("proposals %+v, want the topic", got)
			}
			got, _ := wantBody[topicBody](t, f.topicPatch(t, testToken, java.ID, `{"decline_less": true}`), "NewsTopic")
			if got.Weight != "normal" || got.Text != java.Text {
				t.Errorf("topic %+v, want it unchanged", got)
			}
			if got := f.proposalsOf(t, testToken); len(got) != 0 {
				t.Errorf("proposals %+v, want none", got)
			}
		})

		t.Run("A false refusal is refused", func(t *testing.T) {
			f := startedNews(t)
			java := f.choices(t).topic(t, "Java et JVM")
			f.unchangedBy(t, func() {
				for _, body := range []string{
					`{"decline_less": false}`, `{"decline_less": "true"}`, `{"decline_less": null}`,
					`{"name": "Autre", "decline_less": null}`, `{"weight": "more", "decline_less": null}`,
				} {
					assertProblemType(t, f.topicPatch(t, testToken, java.ID, body), http.StatusBadRequest, blankType)
				}
			})
		})

		t.Run("A topic followed again forgets its refusal", func(t *testing.T) {
			f := startedNews(t)
			f.clock.Set(inParis(t, "2026-12-17 08:00"))
			java := f.choices(t).topic(t, "Java et JVM")
			f.techOf(t, f.userID, "2026-12-15", java.ID, 3, 0, 1, 2)
			wantBody[topicBody](t, f.topicPatch(t, testToken, java.ID, `{"decline_less": true}`), "NewsTopic")
			wantStatus(t, f.write(t, http.MethodDelete, numbered("/api/news/topics/{}", java.ID), nil), http.StatusNoContent)
			again := f.followed(t, members{"key": "java", "name": "Java et JVM", "text": "Les sorties."})
			f.techOf(t, f.userID, "2026-12-16", again.ID, 3, 0, 1, 2)
			want := []lessProposal{{TopicID: again.ID, Name: "Java et JVM", Dismissed: 3}}
			if got := f.proposalsOf(t, testToken); !reflect.DeepEqual(got, want) {
				t.Errorf("proposals %+v, want %+v", got, want)
			}
		})
	})

	t.Run("The weight and the refusal of another user are out of reach", func(t *testing.T) {
		t.Run("Another user's topic is unknown", func(t *testing.T) {
			f := startedNews(t)
			f.start(t, f.otherID)
			theirs := f.choicesOf(t, otherToken).topic(t, "Java et JVM")
			_, before := wantBody[choicesBody](t, f.get(t, "/api/news", otherToken), "NewsChoices")
			for _, body := range []string{`{"weight": "less"}`, `{"decline_less": true}`} {
				assertProblemType(t, f.topicPatch(t, testToken, theirs.ID, body), http.StatusNotFound, blankType)
			}
			if _, after := wantBody[choicesBody](t, f.get(t, "/api/news", otherToken), "NewsChoices"); string(after) != string(before) {
				t.Errorf("the choices of the other user changed:\n%s\n%s", before, after)
			}
		})

		t.Run("The weight needs the token", func(t *testing.T) {
			f := newNewsFixtureWith(t, func(*analysis.PassConfig) {})
			f.start(t, f.userID)
			java := f.choices(t).topic(t, "Java et JVM")
			f.unchangedBy(t, func() {
				for _, token := range []string{"", "wrong-" + testToken} {
					for _, body := range []string{`{"weight": "less"}`, `{"decline_less": true}`} {
						wantStatus(t, f.topicPatch(t, token, java.ID, body), http.StatusUnauthorized)
					}
				}
			})
			if bodies, batches := f.ai.MessageBodies(), f.ai.Bodies(); len(bodies) != 0 || len(batches) != 0 {
				t.Errorf("%d calls and %d batches sent to the AI, want none", len(bodies), len(batches))
			}
		})
	})
}

func TestLessProposals(t *testing.T) {
	t.Parallel()

	// javaOf is a started fixture on 17 December 2026 and the id of its topic « Java et JVM ».
	javaOf := func(t *testing.T) (newsFixture, int64) {
		t.Helper()
		f := startedNews(t)
		f.clock.Set(inParis(t, "2026-12-17 08:00"))
		return f, f.choices(t).topic(t, "Java et JVM").ID
	}

	t.Run("Three dismissals of a topic propose less room", func(t *testing.T) {
		f, java := javaOf(t)
		for _, date := range []string{"2026-12-15", "2026-12-16", "2026-12-17"} {
			f.techOf(t, f.userID, date, java, 2, 0)
		}
		want := []lessProposal{{TopicID: java, Name: "Java et JVM", Dismissed: 3}}
		if got := f.proposalsOf(t, testToken); !reflect.DeepEqual(got, want) {
			t.Errorf("proposals %+v, want %+v", got, want)
		}
	})

	t.Run("Two dismissals propose nothing", func(t *testing.T) {
		f, java := javaOf(t)
		f.techOf(t, f.userID, "2026-12-16", java, 3, 0, 1, 2)
		kept, err := f.store.KeptEdition(t.Context(), f.userID, "2026-12-16")
		if err != nil {
			t.Fatal(err)
		}
		f.markStory(t, "2026-12-16", kept.MadeAt, kept.States[1].ID, `"dismissed": false`)
		if got := f.proposalsOf(t, testToken); len(got) != 0 {
			t.Errorf("proposals %+v, want none", got)
		}
	})

	t.Run("A topic at Moins is not proposed", func(t *testing.T) {
		f, java := javaOf(t)
		wantBody[topicBody](t, f.topicPatch(t, testToken, java, `{"weight": "less"}`), "NewsTopic")
		f.techOf(t, f.userID, "2026-12-16", java, 4, 0, 1, 2, 3)
		if got := f.proposalsOf(t, testToken); len(got) != 0 {
			t.Errorf("proposals %+v, want none", got)
		}
	})

	t.Run("A declined proposal comes back after thirty days", func(t *testing.T) {
		f, java := javaOf(t)
		f.clock.Set(inParis(t, "2026-12-01 10:00"))
		wantBody[topicBody](t, f.topicPatch(t, testToken, java, `{"decline_less": true}`), "NewsTopic")
		f.techOf(t, f.userID, "2026-12-26", java, 3, 0, 1, 2)
		f.clock.Set(inParis(t, "2026-12-30 08:00"))
		if got := f.proposalsOf(t, testToken); len(got) != 0 {
			t.Errorf("proposals of 30 December %+v, want none", got)
		}
		f.clock.Set(inParis(t, "2026-12-31 08:00"))
		if got := f.proposalsOf(t, testToken); len(got) != 1 {
			t.Errorf("proposals of 31 December %+v, want the topic", got)
		}
	})

	t.Run("Dismissals older than the seven days are not counted", func(t *testing.T) {
		f, java := javaOf(t)
		f.techOf(t, f.userID, "2026-12-17", java, 2, 0, 1)
		f.techOf(t, f.userID, "2026-12-10", java, 1, 0)
		if got := f.proposalsOf(t, testToken); len(got) != 0 {
			t.Errorf("proposals %+v, want none", got)
		}
	})

	t.Run("Followed events and general events are not counted", func(t *testing.T) {
		f, java := javaOf(t)
		f.techOf(t, f.userID, "2026-12-16", java, 3, 0, 1, 2)
		origin := store.FollowOrigin{Date: "2026-12-16", MadeAt: madeOn(t, "2026-12-16"), Section: store.SectionTech, Position: 3}
		if _, made, err := f.store.FollowEvent(t.Context(), f.userID, "01JFQ0F0110W00000000000009", origin); err != nil || !made {
			t.Fatalf("FollowEvent = %t, %v", made, err)
		}
		yes := true
		for _, date := range []string{"2026-12-14", "2026-12-15", "2026-12-17"} {
			f.techOf(t, f.userID, date, java, 0)
			kept, err := f.store.KeptEdition(t.Context(), f.userID, date)
			if err != nil {
				t.Fatal(err)
			}
			if _, err := f.store.MarkEditionStory(t.Context(), f.userID, date, kept.States[0].ID, store.StoryChange{MadeAt: kept.MadeAt, Dismissed: &yes}); err != nil {
				t.Fatal(err)
			}
		}
		if got := f.proposalsOf(t, testToken); len(got) != 0 {
			t.Errorf("proposals %+v, want none", got)
		}
	})

	t.Run("Another user's dismissals propose nothing", func(t *testing.T) {
		f, java := javaOf(t)
		f.start(t, f.otherID)
		f.techOf(t, f.userID, "2026-12-16", java, 3, 0, 1, 2)
		if got := f.proposalsOf(t, otherToken); len(got) != 0 {
			t.Errorf("proposals of the other user %+v, want none", got)
		}
	})
}

// closeBody is an edition read whole with its close events, as the client reads it.
type closeBody struct {
	ReadingMinutes *int         `json:"reading_minutes"`
	StoryStates    []storyState `json:"story_states"`
	General        []idStory    `json:"general"`
	Tech           []idStory    `json:"tech"`
	GeneralClose   []closeStory `json:"general_close"`
	TechClose      []closeStory `json:"tech_close"`
}

type closeStory struct {
	Articles  []editionArticle `json:"articles"`
	Dismissed *struct {
		Date    string    `json:"date"`
		MadeAt  time.Time `json:"made_at"`
		StoryID int64     `json:"story_id"`
		Title   string    `json:"title"`
	} `json:"dismissed"`
}

// closeOf is a close event of section, of two articles named name, that resembles the event
// dismissedID.
func closeOf(section, name string, dismissedID int64) store.CloseStory {
	return store.CloseStory{Section: section, DismissedID: dismissedID, Articles: []store.EditionArticle{
		editionArticleOf("Le Marais", name+"-1"), editionArticleOf("La Dune", name+"-2"),
	}}
}

func TestEditionClose(t *testing.T) {
	t.Parallel()

	// withClose is a fixture whose owner has an edition of 16 December with a written event, and one of
	// 17 December with two general events and a close event of the general news that resembles it.
	withClose := func(t *testing.T) (fixture, int64, time.Time) {
		t.Helper()
		f := newFixture(t)
		f.madeEdition(t, "2026-12-16", store.EditionStory{
			Section: store.SectionGeneral, Title: "Un événement écarté", Articles: []store.EditionArticle{editionArticleOf("Le Marais", "ecart")},
		})
		kept, err := f.store.KeptEdition(t.Context(), f.userID, "2026-12-16")
		if err != nil {
			t.Fatal(err)
		}
		dismissed := kept.States[0].ID
		storetest.AddEdition(t, f.store, f.userID, store.Edition{
			Date: "2026-12-17", MadeAt: madeOn(t, "2026-12-17"),
			Stories: []store.EditionStory{
				{Section: store.SectionGeneral, Articles: []store.EditionArticle{editionArticleOf("Le Marais", "un")}},
				{Section: store.SectionGeneral, Articles: []store.EditionArticle{editionArticleOf("Le Marais", "deux")}},
			},
			Close: []store.CloseStory{closeOf(store.SectionGeneral, "proche", dismissed)},
		})
		f.markStory(t, "2026-12-16", kept.MadeAt, dismissed, `"dismissed": true`)
		return f, dismissed, kept.MadeAt
	}

	t.Run("An edition answers its events close to a dismissal apart", func(t *testing.T) {
		t.Run("A close event is answered apart", func(t *testing.T) {
			f, dismissed, madeAt := withClose(t)
			body, _ := wantBody[closeBody](t, f.get(t, editionPath("2026-12-17"), testToken), "Edition")
			if len(body.General) != 2 || len(body.StoryStates) != 2 || len(body.TechClose) != 0 || len(body.GeneralClose) != 1 {
				t.Fatalf("edition %+v, want two general events and one close event apart", body)
			}
			c := body.GeneralClose[0]
			if len(c.Articles) != 2 || c.Articles[0].Title != "Titre proche-1" || c.Articles[1].Media != "La Dune" {
				t.Errorf("articles %+v, want the two of the close event", c.Articles)
			}
			if d := c.Dismissed; d == nil || d.Date != "2026-12-16" || !d.MadeAt.Equal(madeAt) || d.StoryID != dismissed || d.Title != "Un événement écarté" {
				t.Errorf("dismissed %+v, want the event %d of 16 December", d, dismissed)
			}
		})

		t.Run("Close events take no reading time", func(t *testing.T) {
			f := newFixture(t)
			story := store.EditionStory{Section: store.SectionGeneral, Title: "Un titre de cinq mots", Articles: []store.EditionArticle{editionArticleOf("Le Marais", "un")}}
			f.madeEdition(t, "2026-12-16", story)
			storetest.AddEdition(t, f.store, f.userID, store.Edition{
				Date: "2026-12-17", MadeAt: madeOn(t, "2026-12-17"), Stories: []store.EditionStory{story},
				Close: []store.CloseStory{closeOf(store.SectionGeneral, "a", 0), closeOf(store.SectionTech, "b", 0), closeOf(store.SectionTech, "c", 0)},
			})
			first, _ := wantBody[closeBody](t, f.get(t, editionPath("2026-12-16"), testToken), "Edition")
			second, _ := wantBody[closeBody](t, f.get(t, editionPath("2026-12-17"), testToken), "Edition")
			if first.ReadingMinutes == nil || second.ReadingMinutes == nil || *first.ReadingMinutes != *second.ReadingMinutes || len(second.TechClose) != 2 {
				t.Errorf("reading times %v and %v, want the same", first.ReadingMinutes, second.ReadingMinutes)
			}
		})

		t.Run("An edition without close events answers empty arrays", func(t *testing.T) {
			f := newFixture(t)
			f.decemberEditions(t, 16, 16)
			_, raw := wantBody[closeBody](t, f.get(t, editionPath("2026-12-16"), testToken), "Edition")
			if !strings.Contains(string(raw), `"general_close":[]`) || !strings.Contains(string(raw), `"tech_close":[]`) {
				t.Errorf("edition %s, want both arrays empty", raw)
			}
		})

		t.Run("A dismissed event is put back from its close event", func(t *testing.T) {
			f, dismissed, madeAt := withClose(t)
			before, _ := wantBody[closeBody](t, f.get(t, editionPath("2026-12-17"), testToken), "Edition")
			if state := f.markStory(t, "2026-12-16", madeAt, dismissed, `"dismissed": false`); state.Dismissed {
				t.Errorf("state %+v, want the event put back", state)
			}
			after, _ := wantBody[closeBody](t, f.get(t, editionPath("2026-12-17"), testToken), "Edition")
			if !reflect.DeepEqual(before.GeneralClose, after.GeneralClose) {
				t.Errorf("close events %+v, want %+v unchanged", after.GeneralClose, before.GeneralClose)
			}
		})

		t.Run("A close event whose dismissed event is deleted shows no resemblance", func(t *testing.T) {
			f, _, _ := withClose(t)
			if _, err := f.store.PurgeEditions(t.Context(), madeOn(t, "2026-12-17")); err != nil {
				t.Fatal(err)
			}
			body, raw := wantBody[closeBody](t, f.get(t, editionPath("2026-12-17"), testToken), "Edition")
			if len(body.GeneralClose) != 1 || body.GeneralClose[0].Dismissed != nil || len(body.GeneralClose[0].Articles) != 2 {
				t.Errorf("close events %s, want one with its articles and dismissed null", raw)
			}
			if strings.Contains(string(raw), "écarté") {
				t.Errorf("the edition holds the title of the deleted event: %s", raw)
			}
		})

		t.Run("the close events of another user's edition are out of reach", func(t *testing.T) {
			f, _, _ := withClose(t)
			assertProblemType(t, f.get(t, editionPath("2026-12-17"), otherToken), http.StatusNotFound, blankType)
		})
	})
}

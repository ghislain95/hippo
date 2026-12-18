package httpapi_test

import (
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/changes/news-follow/specs/edition-reading/spec.md: one
// subtest per scenario, named after it, grouped by requirement. How many follows were quiet is
// counted by the edition (internal/edition, TestFollowedQuiet); here, how it is answered.

// followedEditionBody is the answer of GET /api/editions/{date} with its next steps, as the client
// reads it.
type followedEditionBody struct {
	General       []followedStory `json:"general"`
	Tech          []followedStory `json:"tech"`
	Followed      []followedStory `json:"followed"`
	FollowedQuiet *int            `json:"followed_quiet"`
}

type followedStory struct {
	Title  string `json:"title"`
	Follow *struct {
		ID       string `json:"id"`
		Since    string `json:"since"`
		Previous *struct {
			Date  string `json:"date"`
			Title string `json:"title"`
		} `json:"previous"`
	} `json:"follow"`
	Sentences []struct {
		Text string `json:"text"`
		Kind string `json:"kind"`
	} `json:"sentences"`
}

// followedEdition reads the owner's edition of date, with its next steps.
func (f fixture) followedEdition(t *testing.T, date string) followedEditionBody {
	t.Helper()
	body, _ := wantBody[followedEditionBody](t, f.get(t, editionPath(date), testToken), "Edition")
	return body
}

// lormeFollow has the owner follow, as followIDOf(1), the event lormeEvent of an edition of 15
// December 2026, then gives it a step of 16 December, and returns its seq.
func (f fixture) lormeFollow(t *testing.T) int64 {
	t.Helper()
	madeAt := f.madeEdition(t, december(15), lormeEvent())
	f.followed(t, testToken, newFollow(followIDOf(1), december(15), madeAt, "general", 1), http.StatusCreated)
	step := lormeEvent()
	step.Title = "À Lorme, les dockers bloquent neuf terminaux"
	storetest.AddStep(t, f.store, f.dbPath, f.userID, followIDOf(1), december(16), step)
	return storetest.FollowSeq(t, f.dbPath, f.userID, followIDOf(1))
}

// stepEdition adds to the owner an edition of date with two general events and the next step of the
// follow seq, which the edition looked for.
func (f fixture) stepEdition(t *testing.T, date string, seq int64, step store.EditionStory) {
	t.Helper()
	day, err := time.Parse(time.DateOnly, date)
	if err != nil {
		t.Fatal(err)
	}
	step.Follow = seq
	storetest.AddEdition(t, f.store, f.userID, store.Edition{
		Date: date, MadeAt: day.Add(4*time.Hour + 5*time.Minute), Followed: []int64{seq}, Looked: true,
		Stories: []store.EditionStory{plainEvent(store.SectionGeneral, date+"-a"), step, plainEvent(store.SectionGeneral, date+"-b")},
	})
}

func TestEditionFollowed(t *testing.T) {
	t.Parallel()

	t.Run("The next steps of the followed events are answered apart", func(t *testing.T) {
		t.Run("A next step is answered apart, with what came before", func(t *testing.T) {
			f := newFixture(t)
			seq := f.lormeFollow(t)
			f.stepEdition(t, december(17), seq, lormeEvent())
			body := f.followedEdition(t, december(17))
			if len(body.General) != 2 || body.General[0].Follow != nil || body.General[1].Follow != nil || len(body.Tech) != 0 {
				t.Errorf("general news %+v, want the two events without follow", body.General)
			}
			if len(body.Followed) != 1 {
				t.Fatalf("next steps %+v, want one", body.Followed)
			}
			follow := body.Followed[0].Follow
			if follow == nil || follow.ID != followIDOf(1) || follow.Since != december(15) || follow.Previous == nil ||
				follow.Previous.Date != december(16) || follow.Previous.Title != "À Lorme, les dockers bloquent neuf terminaux" {
				t.Errorf("follow %+v, want the follow since 15 December, after its step of 16 December", follow)
			}
			if body.FollowedQuiet == nil || *body.FollowedQuiet != 0 {
				t.Errorf("followed_quiet %v, want 0", body.FollowedQuiet)
			}
		})

		t.Run("A next step stays what it was", func(t *testing.T) {
			f := newFixture(t)
			seq := f.lormeFollow(t)
			f.stepEdition(t, december(17), seq, lormeEvent())
			later := lormeEvent()
			later.Title = "Lorme : les terminaux rouvrent"
			storetest.AddStep(t, f.store, f.dbPath, f.userID, followIDOf(1), december(18), later)
			if previous := f.followedEdition(t, december(17)).Followed[0].Follow.Previous; previous == nil || previous.Date != december(16) {
				t.Errorf("previous step %+v, want the one of 16 December", previous)
			}
		})

		t.Run("An edition without follows has no next step", func(t *testing.T) {
			f := newFixture(t)
			f.madeEdition(t, december(17), plainEvent(store.SectionGeneral, "a"), plainEvent(store.SectionTech, "b"))
			body, raw := wantBody[followedEditionBody](t, f.get(t, editionPath(december(17)), testToken), "Edition")
			if body.Followed == nil || len(body.Followed) != 0 || !strings.Contains(string(raw), `"followed":[]`) {
				t.Errorf("next steps %s, want an empty array", raw)
			}
			for _, s := range slices.Concat(body.General, body.Tech) {
				if s.Follow != nil || !strings.Contains(string(raw), `"follow":null`) {
					t.Errorf("event %+v, want a null follow", s)
				}
			}
			if body.FollowedQuiet == nil || *body.FollowedQuiet != 0 {
				t.Errorf("followed_quiet %v, want 0", body.FollowedQuiet)
			}
		})
	})

	t.Run("A sentence tells whether it is a disagreement", func(t *testing.T) {
		t.Run("A disagreement is answered as such", func(t *testing.T) {
			f := newFixture(t)
			seq := f.lormeFollow(t)
			step := lormeEvent()
			step.Sentences = append(step.Sentences, store.EditionSentence{
				Text: "Selon la direction, 11 terminaux ont rouvert ; les dockers en comptent 7.", Kind: store.SentenceDisagreement, Sources: []int{1, 2},
			})
			f.stepEdition(t, december(17), seq, step)
			var kinds []string
			for _, s := range f.followedEdition(t, december(17)).Followed[0].Sentences {
				kinds = append(kinds, s.Kind)
			}
			if !slices.Equal(kinds, []string{"fact", "fact", "disagreement"}) {
				t.Errorf("kinds %v, want two facts and a disagreement", kinds)
			}
		})
	})

	t.Run("an edition whose follows could not all be looked for answers a null count", func(t *testing.T) {
		f := newFixture(t)
		seq := f.lormeFollow(t)
		storetest.AddEdition(t, f.store, f.userID, store.Edition{Date: december(18), MadeAt: time.Date(2026, 12, 18, 4, 5, 0, 0, time.UTC), Followed: []int64{seq}})
		_, raw := wantBody[followedEditionBody](t, f.get(t, editionPath(december(18)), testToken), "Edition")
		if !strings.Contains(string(raw), `"followed_quiet":null`) {
			t.Errorf("edition %s, want a null followed_quiet", raw)
		}
	})
}

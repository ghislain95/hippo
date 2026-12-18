package httpapi_test

import (
	"bytes"
	"fmt"
	"net/http"
	"reflect"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/changes/edition-redesign/specs/edition-reading/spec.md, for
// the state of the events: one subtest per scenario, named after it, grouped by requirement. The
// scenarios it modifies of the editions as a whole are in editions_test.go.

// storyState is the state of an event as the client reads it.
type storyState struct {
	ID        int64 `json:"id"`
	Read      bool  `json:"read"`
	Dismissed bool  `json:"dismissed"`
}

// statedHead is an edition of the list, or the answer of its finish, with the states of its events.
type statedHead struct {
	Date        string       `json:"date"`
	ReadAt      *time.Time   `json:"read_at"`
	StoryStates []storyState `json:"story_states"`
}

// statedEdition is an edition read whole, with the ids and the states of its events.
type statedEdition struct {
	statedHead
	Followed []idStory `json:"followed"`
	General  []idStory `json:"general"`
	Tech     []idStory `json:"tech"`
}

type idStory struct {
	ID    int64  `json:"id"`
	Title string `json:"title"`
}

// ids are the ids of the events of e, in the order of the edition.
func (e statedEdition) ids() []int64 {
	var ids []int64
	for _, section := range [][]idStory{e.Followed, e.General, e.Tech} {
		for _, s := range section {
			ids = append(ids, s.ID)
		}
	}
	return ids
}

// statedEditionOf reads the owner's edition of date.
func (f fixture) statedEditionOf(t *testing.T, date string) statedEdition {
	t.Helper()
	body, _ := wantBody[statedEdition](t, f.get(t, editionPath(date), testToken), "Edition")
	return body
}

// listedStates lists the owner's editions and returns the states of the one of date.
func (f fixture) listedStates(t *testing.T, date string) []storyState {
	t.Helper()
	body, _ := wantBody[struct {
		Editions []statedHead `json:"editions"`
	}](t, f.get(t, "/api/editions", testToken), "EditionList")
	for _, head := range body.Editions {
		if head.Date == date {
			return head.StoryStates
		}
	}
	t.Fatalf("the list holds no edition of %s", date)
	return nil
}

// stateOf is the state of the event id in states.
func stateOf(t *testing.T, states []storyState, id int64) storyState {
	t.Helper()
	for _, s := range states {
		if s.ID == id {
			return s
		}
	}
	t.Fatalf("no state of the event %d in %+v", id, states)
	return storyState{}
}

func storyPath(date string, id any) string {
	return fmt.Sprintf("%s/stories/%v", editionPath(date), id)
}

// markBody is a mark of an event of the edition made at madeAt; fields is the rest of the JSON object.
func markBody(madeAt time.Time, fields string) string {
	body := `{"made_at":"` + madeAt.UTC().Format(time.RFC3339Nano) + `"`
	if fields != "" {
		body += "," + fields
	}
	return body + "}"
}

// patchStory sends a mark of the event id of the edition of date, as the owner of token.
func (f fixture) patchStory(t *testing.T, token, date string, id any, body string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPatch, storyPath(date, id), token, "application/json", body)
}

// markStory is patchStory as the owner, for a mark answered 200, and returns the state answered.
func (f fixture) markStory(t *testing.T, date string, madeAt time.Time, id int64, fields string) storyState {
	t.Helper()
	resp := f.patchStory(t, testToken, date, id, markBody(madeAt, fields))
	if got := resp.Header.Get("Cache-Control"); got != "no-store" {
		t.Errorf("Cache-Control %q, want no-store", got)
	}
	state, _ := wantBody[storyState](t, resp, "EditionStoryState")
	if state.ID != id {
		t.Errorf("the mark answers the event %d, want %d", state.ID, id)
	}
	return state
}

// threeEvents adds to the owner an edition of date with two general events and one tech event, and
// returns when it was made and the ids of its events in its order.
func (f fixture) threeEvents(t *testing.T, date string) (time.Time, []int64) {
	t.Helper()
	madeAt := f.madeEdition(t, date, plainEvent(store.SectionGeneral, date+"-a"), plainEvent(store.SectionGeneral, date+"-b"),
		plainEvent(store.SectionTech, date+"-c"))
	return madeAt, f.statedEditionOf(t, date).ids()
}

func TestEditionStoryStates(t *testing.T) {
	t.Parallel()
	t.Run("Each event of an edition is named and tells its state", func(t *testing.T) {
		t.Run("A new edition has every event unread and shown", func(t *testing.T) {
			f := newFixture(t)
			seq := f.lormeFollow(t)
			day, err := time.Parse(time.DateOnly, december(17))
			if err != nil {
				t.Fatal(err)
			}
			step := lormeEvent()
			step.Follow = seq
			storetest.AddEdition(t, f.store, f.userID, store.Edition{
				Date: december(17), MadeAt: day.Add(4*time.Hour + 5*time.Minute), Followed: []int64{seq}, Looked: true,
				Stories: []store.EditionStory{
					plainEvent(store.SectionGeneral, "a"), plainEvent(store.SectionTech, "c"), step, plainEvent(store.SectionGeneral, "b"),
				},
			})
			f.clock.Set(dec16(7, 0).AddDate(0, 0, 1))
			listed := f.listedStates(t, december(17))
			edition := f.statedEditionOf(t, december(17))
			if len(edition.Followed) != 1 || len(edition.General) != 2 || len(edition.Tech) != 1 {
				t.Fatalf("edition %+v, want one next step, two general events and one tech event", edition)
			}
			var want []storyState
			for _, id := range edition.ids() {
				if id < 1 {
					t.Errorf("an event has the id %d", id)
				}
				want = append(want, storyState{ID: id})
			}
			if !reflect.DeepEqual(listed, want) || !reflect.DeepEqual(edition.StoryStates, want) {
				t.Errorf("states listed %+v and read %+v, want the next step first, every event unread and shown: %+v", listed, edition.StoryStates, want)
			}
		})

		t.Run("The list tells the state without what the events tell", func(t *testing.T) {
			f := newFixture(t)
			madeAt, ids := f.threeEvents(t, december(16))
			f.markStory(t, december(16), madeAt, ids[1], `"read":true,"dismissed":true`)
			f.clock.Set(dec16(7, 0))
			body, raw := wantBody[struct {
				Editions []statedHead `json:"editions"`
			}](t, f.get(t, "/api/editions", testToken), "EditionList")
			if got := stateOf(t, body.Editions[0].StoryStates, ids[1]); !got.Read || !got.Dismissed {
				t.Errorf("the second general event is %+v, want read and dismissed", got)
			}
			for _, leak := range []string{"Titre", "Octet", "example.com", "sentences"} {
				if bytes.Contains(raw, []byte(leak)) {
					t.Errorf("the list holds %q: %s", leak, raw)
				}
			}
		})
	})

	t.Run("An event is marked read, unread, dismissed or put back", func(t *testing.T) {
		t.Run("An event is marked read then unread", func(t *testing.T) {
			f := newFixture(t)
			madeAt, ids := f.threeEvents(t, december(16))
			if got := f.markStory(t, december(16), madeAt, ids[0], `"read":true`); !got.Read || got.Dismissed {
				t.Errorf("the first mark answers %+v, want read", got)
			}
			if got := f.markStory(t, december(16), madeAt, ids[0], `"read":false`); got.Read || got.Dismissed {
				t.Errorf("the second mark answers %+v, want unread", got)
			}
			f.clock.Set(dec16(7, 0))
			if got := stateOf(t, f.listedStates(t, december(16)), ids[0]); got.Read {
				t.Errorf("the list gives the event %+v, want unread", got)
			}
		})

		t.Run("A field not sent is left as it is", func(t *testing.T) {
			f := newFixture(t)
			madeAt, ids := f.threeEvents(t, december(16))
			f.markStory(t, december(16), madeAt, ids[0], `"dismissed":true`)
			if got := f.markStory(t, december(16), madeAt, ids[0], `"read":false`); got.Read || !got.Dismissed {
				t.Errorf("the mark answers %+v, want unread and still dismissed", got)
			}
		})

		t.Run("A mark sent twice is applied once", func(t *testing.T) {
			f := newFixture(t)
			madeAt, ids := f.threeEvents(t, december(16))
			for i := range 2 {
				if got := f.markStory(t, december(16), madeAt, ids[0], `"dismissed":true`); !got.Read || !got.Dismissed {
					t.Errorf("mark %d answers %+v, want read and dismissed", i+1, got)
				}
			}
		})

		t.Run("An event is put back", func(t *testing.T) {
			f := newFixture(t)
			madeAt, ids := f.threeEvents(t, december(16))
			f.markStory(t, december(16), madeAt, ids[0], `"dismissed":true`)
			if got := f.markStory(t, december(16), madeAt, ids[0], `"dismissed":false`); !got.Read || got.Dismissed {
				t.Errorf("the mark answers %+v, want read and no longer dismissed", got)
			}
		})

		t.Run("The last mark received wins", func(t *testing.T) {
			f := newFixture(t)
			madeAt, ids := f.threeEvents(t, december(16))
			f.markStory(t, december(16), madeAt, ids[0], `"dismissed":true`)
			f.markStory(t, december(16), madeAt, ids[0], `"read":false`)
			f.markStory(t, december(16), madeAt, ids[0], `"dismissed":false,"read":true`)
			f.clock.Set(dec16(7, 0))
			if got := stateOf(t, f.listedStates(t, december(16)), ids[0]); !got.Read || got.Dismissed {
				t.Errorf("the event is %+v, want read and not dismissed", got)
			}
		})

		t.Run("A next step is marked like any event", func(t *testing.T) {
			f := newFixture(t)
			seq := f.lormeFollow(t)
			step := lormeEvent()
			step.Title = "À Lorme, le port rouvre"
			f.stepEdition(t, december(17), seq, step)
			edition := f.statedEditionOf(t, december(17))
			if len(edition.Followed) != 1 {
				t.Fatalf("edition %+v, want one next step", edition)
			}
			next := edition.Followed[0].ID
			madeAt, err := time.Parse(time.RFC3339, december(17)+"T04:05:00Z")
			if err != nil {
				t.Fatal(err)
			}
			if got := f.markStory(t, december(17), madeAt, next, `"dismissed":true`); !got.Dismissed {
				t.Errorf("the mark answers %+v, want dismissed", got)
			}
			if after := f.statedEditionOf(t, december(17)); len(after.Followed) != 1 || after.Followed[0].ID != next {
				t.Errorf("edition %+v, want the next step still in followed", after)
			}
			follow, _ := wantBody[followHead](t, f.get(t, "/api/follows/"+followIDOf(1), testToken), "Follow")
			if follow.StoppedAt != nil {
				t.Errorf("the follow is stopped at %v, want it still active", follow.StoppedAt)
			}
		})
	})

	t.Run("Dismissing an event marks it read", func(t *testing.T) {
		t.Run("A dismissed event is read", func(t *testing.T) {
			f := newFixture(t)
			madeAt, ids := f.threeEvents(t, december(16))
			if got := f.markStory(t, december(16), madeAt, ids[2], `"dismissed":true`); !got.Read || !got.Dismissed {
				t.Errorf("the mark answers %+v, want read and dismissed", got)
			}
		})

		t.Run("A dismissal cannot leave the event unread", func(t *testing.T) {
			f := newFixture(t)
			madeAt, ids := f.threeEvents(t, december(16))
			resp := f.patchStory(t, testToken, december(16), ids[0], markBody(madeAt, `"dismissed":true,"read":false`))
			if problem := assertProblem(t, resp, http.StatusBadRequest); problem.Type != "about:blank" {
				t.Errorf("problem %+v, want about:blank", problem)
			}
			f.clock.Set(dec16(7, 0))
			if got := stateOf(t, f.listedStates(t, december(16)), ids[0]); got.Read || got.Dismissed {
				t.Errorf("the event is %+v, want neither read nor dismissed", got)
			}
		})
	})

	t.Run("A mark that breaks the contract is refused", func(t *testing.T) {
		t.Run("A mark without a field is refused", func(t *testing.T) {
			f := newFixture(t)
			madeAt, ids := f.threeEvents(t, december(16))
			for what, call := range map[string]struct {
				id   any
				body string
			}{
				"made_at alone":          {ids[0], markBody(madeAt, "")},
				"a value not a boolean":  {ids[0], markBody(madeAt, `"read":"yes"`)},
				"an undeclared member":   {ids[0], markBody(madeAt, `"read":true,"pinned":true`)},
				"an event abc":           {"abc", markBody(madeAt, `"read":true`)},
				"no made_at":             {ids[0], `{"read":true}`},
				"a null field":           {ids[0], markBody(madeAt, `"read":null`)},
				"an event 0":             {0, markBody(madeAt, `"read":true`)},
				"a null body":            {ids[0], `null`},
				"a field given twice":    {ids[0], markBody(madeAt, `"read":true,"read":false`)},
				"a member of other case": {ids[0], markBody(madeAt, `"Read":true`)},
			} {
				if problem := assertProblem(t, f.patchStory(t, testToken, december(16), call.id, call.body), http.StatusBadRequest); problem.Type != "about:blank" {
					t.Errorf("%s: problem %+v, want about:blank", what, problem)
				}
			}
			f.clock.Set(dec16(7, 0))
			for _, got := range f.listedStates(t, december(16)) {
				if got.Read || got.Dismissed {
					t.Errorf("the event %+v changed", got)
				}
			}
		})
	})

	t.Run("A mark names an event of the edition as it was made", func(t *testing.T) {
		t.Run("A mark for an edition made again is not applied", func(t *testing.T) {
			f := newFixture(t)
			former, formerIDs := f.threeEvents(t, december(16))
			// A backup put back: the edition of the day is made again, after one of another day took
			// the ids its events had.
			storetest.ExecWithoutSequence(t, f.dbPath, `DELETE FROM editions WHERE user_id = ? AND date = ?`, f.userID, december(16))
			f.threeEvents(t, december(15))
			made := dec16(5, 30)
			storetest.AddEdition(t, f.store, f.userID, store.Edition{Date: december(16), MadeAt: made, Stories: []store.EditionStory{
				plainEvent(store.SectionGeneral, "x"), plainEvent(store.SectionTech, "y"),
			}})
			for what, body := range map[string]string{
				"the former made_at":                      markBody(former, `"dismissed":true`),
				"an event of the former, the new made_at": markBody(made, `"dismissed":true`),
			} {
				if problem := assertProblem(t, f.patchStory(t, testToken, december(16), formerIDs[0], body), http.StatusNotFound); problem.Type != "about:blank" {
					t.Errorf("%s: problem %+v, want about:blank", what, problem)
				}
			}
			f.clock.Set(dec16(7, 0))
			for _, day := range []string{december(15), december(16)} {
				for _, got := range f.listedStates(t, day) {
					if got.Read || got.Dismissed {
						t.Errorf("the event %+v of %s changed", got, day)
					}
				}
			}
		})

		t.Run("An event of another day is not found", func(t *testing.T) {
			f := newFixture(t)
			_, ids17 := f.threeEvents(t, december(17))
			made18, _ := f.threeEvents(t, december(18))
			if problem := assertProblem(t, f.patchStory(t, testToken, december(18), ids17[0], markBody(made18, `"read":true`)), http.StatusNotFound); problem.Type != "about:blank" {
				t.Errorf("problem %+v, want about:blank", problem)
			}
			f.clock.Set(time.Date(2026, 12, 18, 7, 0, 0, 0, time.UTC))
			if got := stateOf(t, f.listedStates(t, december(17)), ids17[0]); got.Read {
				t.Errorf("the event of the 17th is %+v, want it unchanged", got)
			}
		})
	})

	t.Run("The events of another user are out of reach", func(t *testing.T) {
		t.Run("An event of another user cannot be marked", func(t *testing.T) {
			f := newFixture(t)
			// The second user's first: their event has the id the owner's would have.
			madeAt := dec16(5, 5)
			storetest.AddEdition(t, f.store, f.otherID, store.Edition{Date: december(16), MadeAt: madeAt, Stories: []store.EditionStory{
				plainEvent(store.SectionGeneral, "theirs"),
			}})
			storetest.AddEdition(t, f.store, f.userID, store.Edition{Date: december(16), MadeAt: madeAt, Stories: []store.EditionStory{
				plainEvent(store.SectionGeneral, "own"),
			}})
			theirs, _ := wantBody[statedEdition](t, f.get(t, editionPath(december(16)), otherToken), "Edition")
			id := theirs.ids()[0]
			if problem := assertProblem(t, f.patchStory(t, testToken, december(16), id, markBody(madeAt, `"dismissed":true`)), http.StatusNotFound); problem.Type != "about:blank" {
				t.Errorf("problem %+v, want about:blank", problem)
			}
			after, _ := wantBody[statedEdition](t, f.get(t, editionPath(december(16)), otherToken), "Edition")
			if got := stateOf(t, after.StoryStates, id); got.Read || got.Dismissed {
				t.Errorf("the second user's event is %+v, want neither read nor dismissed", got)
			}
		})
	})
}

func TestEditionFinishReadsEvents(t *testing.T) {
	t.Parallel()
	t.Run("An edition is marked read once", func(t *testing.T) {
		t.Run("Finishing an edition reads its unread events", func(t *testing.T) {
			f := newFixture(t)
			madeAt, ids := f.threeEvents(t, december(16))
			f.markStory(t, december(16), madeAt, ids[1], `"read":true`)
			f.markStory(t, december(16), madeAt, ids[2], `"dismissed":true`)
			f.markStory(t, december(16), madeAt, ids[2], `"read":false`)
			f.clock.Set(dec16(7, 12))
			head, _ := wantBody[statedHead](t, f.putRead(t, december(16)), "EditionHead")
			want := []storyState{{ID: ids[0], Read: true}, {ID: ids[1], Read: true}, {ID: ids[2], Read: true, Dismissed: true}}
			if !reflect.DeepEqual(head.StoryStates, want) {
				t.Errorf("the finish answers %+v, want %+v", head.StoryStates, want)
			}
		})

		t.Run("An event made unread after the finish stays unread", func(t *testing.T) {
			f := newFixture(t)
			madeAt, ids := f.threeEvents(t, december(16))
			f.clock.Set(dec16(7, 12))
			f.markRead(t, december(16))
			f.markStory(t, december(16), madeAt, ids[0], `"read":false`)
			f.clock.Set(dec16(19, 40))
			head, _ := wantBody[statedHead](t, f.putRead(t, december(16)), "EditionHead")
			if got := stateOf(t, head.StoryStates, ids[0]); got.Read {
				t.Errorf("the first event is %+v after the second finish, want unread", got)
			}
			if got := stateOf(t, f.listedStates(t, december(16)), ids[0]); got.Read {
				t.Errorf("the list gives the first event %+v, want unread", got)
			}
		})
	})

	t.Run("a mark changes neither the reading date of the edition nor its other events", func(t *testing.T) {
		f := newFixture(t)
		madeAt, ids := f.threeEvents(t, december(16))
		f.clock.Set(dec16(7, 12))
		before := f.statedEditionOf(t, december(16))
		f.markStory(t, december(16), madeAt, ids[1], `"dismissed":true`)
		after := f.statedEditionOf(t, december(16))
		if after.ReadAt != nil || !reflect.DeepEqual(after.General, before.General) || !reflect.DeepEqual(after.Tech, before.Tech) {
			t.Errorf("edition %+v, want %+v but for the state of its second event", after, before)
		}
		for _, got := range after.StoryStates {
			if (got.ID == ids[1]) != (got.Read && got.Dismissed) || (got.ID != ids[1] && (got.Read || got.Dismissed)) {
				t.Errorf("state %+v, want the second event alone read and dismissed", got)
			}
		}
	})
}

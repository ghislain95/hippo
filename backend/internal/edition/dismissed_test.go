package edition_test

import (
	"reflect"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenario « The next edition is made as if nothing were dismissed » of
// openspec/changes/edition-redesign/specs/edition-reading/spec.md, with a fake AI (edition-redesign
// design D6): the making of an edition never reads which events were read or dismissed (RG-133).
func TestDismissedEvents(t *testing.T) {
	t.Parallel()
	t.Run("A dismissal changes nothing of the next editions", func(t *testing.T) {
		t.Run("The next edition is made as if nothing were dismissed", func(t *testing.T) {
			e := newToldEnv(t, fiveAM, marais, dune)
			otherID := e.user("other")
			users := []string{e.userID, otherID}
			// announce has each source of both users announce the same articles, a page of its own for
			// each title: an event of the general news needs two media (RG-115).
			announce := func(at, published string, titles ...string) {
				t.Helper()
				for _, s := range e.sources {
					var entries []store.FeedEntry
					for _, title := range titles {
						entries = append(entries, e.entry(title, published))
					}
					for _, user := range users {
						e.announceTo(user, s, at, entries...)
					}
				}
			}
			announce(fiveAM, four, eventTitle(1), eventTitle(2))
			e.sorted(store.SectionGeneral, answer{events: []named{event("notable", eventTitle(1)), event("info", eventTitle(2))}})
			e.today()

			// The first user dismisses the first general event of 16 December, which marks it read.
			kept, err := e.st.KeptEdition(t.Context(), e.userID, "2026-12-16")
			if err != nil || len(kept.States) != 2 {
				t.Fatalf("KeptEdition = %+v, %v; want two events", kept, err)
			}
			dismissed := true
			state, err := e.st.MarkEditionStory(t.Context(), e.userID, "2026-12-16", kept.States[0].ID,
				store.StoryChange{MadeAt: kept.MadeAt, Dismissed: &dismissed})
			if err != nil || !state.Dismissed || !state.Read {
				t.Fatalf("MarkEditionStory = %+v, %v; want the event read and dismissed", state, err)
			}

			// The next morning, the same articles for both, one of which tells the dismissed event again.
			e.clock.Set(e.paris(fiveAMNext))
			from := len(e.writer.requests)
			announce(fiveAMNext, fourNext, eventTitle(1), eventTitle(3))
			e.sorted(store.SectionGeneral, answer{events: []named{event("notable", eventTitle(1)), event("info", eventTitle(3))}})
			e.today()

			asked := map[string][]writerRequest{}
			for _, r := range e.writer.requests[from:] {
				user := r.userID
				r.userID = ""
				asked[user] = append(asked[user], r)
			}
			if len(asked[e.userID]) == 0 {
				t.Fatal("no request was sent for the first user: the test would prove nothing")
			}
			if !reflect.DeepEqual(asked[e.userID], asked[otherID]) {
				t.Errorf("requests of the user who dismissed\n%+v\nwant those of the other\n%+v", asked[e.userID], asked[otherID])
			}
			mine, others := storetest.Editions(t, e.path, e.userID), storetest.Editions(t, e.path, otherID)
			if len(mine) != 2 || len(others) != 2 || len(mine[1].Stories) == 0 {
				t.Fatalf("editions %+v and %+v, want two each, the second with events", mine, others)
			}
			if !reflect.DeepEqual(mine[1].Stories, others[1].Stories) {
				t.Errorf("the edition of 17 December of the user who dismissed\n%+v\nwant the other's\n%+v", mine[1].Stories, others[1].Stories)
			}
		})
	})
}

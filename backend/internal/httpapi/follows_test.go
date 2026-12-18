package httpapi_test

import (
	"bytes"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/changes/news-follow/specs/news-following/spec.md: one
// subtest per scenario, named after it, grouped by requirement. Every title, medium and link is
// fictional (ADR-0027).

// followHead is a FollowHead as the client reads it.
type followHead struct {
	ID            string     `json:"id"`
	Title         string     `json:"title"`
	StartedOn     string     `json:"started_on"`
	LastStepOn    string     `json:"last_step_on"`
	Steps         int        `json:"steps"`
	QuietMornings int        `json:"quiet_mornings"`
	StoppedAt     *time.Time `json:"stopped_at"`
	StoppedBy     *string    `json:"stopped_by"`
	Origin        struct {
		Date     string    `json:"date"`
		MadeAt   time.Time `json:"made_at"`
		Section  string    `json:"section"`
		Position int       `json:"position"`
	} `json:"origin"`
}

// followBody is a Follow as the client reads it.
type followBody struct {
	followHead
	Thread []followStep `json:"thread"`
}

type followStep struct {
	Date      string `json:"date"`
	Title     string `json:"title"`
	Sentences []struct {
		Text    string `json:"text"`
		Kind    string `json:"kind"`
		Sources []int  `json:"sources"`
	} `json:"sentences"`
	Articles []editionArticle `json:"articles"`
}

// followIDOf is a fictional identifier of a follow, as an app chooses it.
func followIDOf(n int) string { return fmt.Sprintf("01JFQ0F0110W%014d", n) }

// newFollow is the body of a creation of the follow id of the event at position in section of the
// edition of date made at madeAt.
func newFollow(id, date string, madeAt time.Time, section string, position int) members {
	return members{"id": id, "date": date, "made_at": madeAt.UTC().Format(time.RFC3339Nano), "section": section, "position": position}
}

// postFollow sends a creation as the owner of token.
func (f fixture) postFollow(t *testing.T, token string, body members) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPost, "/api/follows", token, "application/json", body.json(t))
}

// followed sends a creation as the owner of token, wants status, and returns the follow answered.
func (f fixture) followed(t *testing.T, token string, body members, status int) followHead {
	t.Helper()
	head, _ := wantAnswer[followHead](t, f.postFollow(t, token, body), status, "FollowHead")
	return head
}

// patchFollow stops the follow id, or takes it up again, as the owner of token.
func (f fixture) patchFollow(t *testing.T, token, id string, stopped bool) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPatch, "/api/follows/"+id, token, "application/json", fmt.Sprintf(`{"stopped": %t}`, stopped))
}

// changedFollow is patchFollow for a gesture answered 200.
func (f fixture) changedFollow(t *testing.T, token, id string, stopped bool) followHead {
	t.Helper()
	head, _ := wantBody[followHead](t, f.patchFollow(t, token, id, stopped), "FollowHead")
	return head
}

// followList lists the follows of the owner of token.
func (f fixture) followList(t *testing.T, token string) (heads []followHead, raw []byte) {
	t.Helper()
	body, raw := wantBody[struct {
		Follows []followHead `json:"follows"`
	}](t, f.get(t, "/api/follows", token), "FollowList")
	return body.Follows, raw
}

// thread reads the follow id of the owner of token, with its thread.
func (f fixture) thread(t *testing.T, token, id string) followBody {
	t.Helper()
	body, _ := wantBody[followBody](t, f.get(t, "/api/follows/"+id, token), "Follow")
	return body
}

// counted is how many follows of heads are active and stopped.
func counted(heads []followHead) (active, stopped int) {
	for _, h := range heads {
		if h.StoppedAt == nil {
			active++
		} else {
			stopped++
		}
	}
	return active, stopped
}

// articlesOf are n fictional articles of media named after name.
func articlesOf(name string, n int, media ...string) []store.EditionArticle {
	articles := make([]store.EditionArticle, 0, n)
	for i := range n {
		a := editionArticleOf(media[i%len(media)], fmt.Sprintf("%s-%d", name, i+1))
		articles = append(articles, a)
	}
	return articles
}

// lormeEvent is the event « Port de Lorme : un accord met fin au blocage », of three articles and
// two sentences.
func lormeEvent() store.EditionStory {
	return store.EditionStory{
		Section: store.SectionGeneral, Title: "Port de Lorme : un accord met fin au blocage", Importance: store.ImportanceNotable,
		Articles: articlesOf("lorme", 3, "Le Marais", "Le Phare", "La Vigie"),
		Sentences: []store.EditionSentence{
			{Text: "Les dockers de Lorme ont signé un accord.", Sources: []int{1, 2}},
			{Text: "Les neuf terminaux rouvrent lundi.", Sources: []int{3}},
		},
	}
}

// plainEvent is an event of section with one article of its own and no text.
func plainEvent(section, name string) store.EditionStory {
	return store.EditionStory{Section: section, Articles: []store.EditionArticle{editionArticleOf("Octet", name)}}
}

// fullEdition adds to the owner an edition of date with 10 events in each section, and returns when
// it was made.
func (f fixture) fullEdition(t *testing.T, date string) time.Time {
	t.Helper()
	var stories []store.EditionStory
	for _, section := range []string{store.SectionGeneral, store.SectionTech} {
		for i := 1; i <= 10; i++ {
			stories = append(stories, plainEvent(section, fmt.Sprintf("%s-%s-%d", date, section, i)))
		}
	}
	return f.madeEdition(t, date, stories...)
}

func TestFollowEvent(t *testing.T) {
	t.Parallel()

	t.Run("An event of an edition is followed by its place", func(t *testing.T) {
		t.Run("An event of the day is followed", func(t *testing.T) {
			f := newFixture(t)
			madeAt := f.madeEdition(t, december(17), plainEvent(store.SectionGeneral, "valdorme"), lormeEvent())
			id := followIDOf(1)
			head := f.followed(t, testToken, newFollow(id, december(17), madeAt, "general", 2), http.StatusCreated)
			if head.ID != id || head.Title != "Port de Lorme : un accord met fin au blocage" || head.StartedOn != december(17) ||
				head.LastStepOn != december(17) || head.Steps != 1 || head.QuietMornings != 0 || head.StoppedAt != nil || head.StoppedBy != nil {
				t.Errorf("follow %+v, want the event of 17 December, one step, active", head)
			}
			if o := head.Origin; o.Date != december(17) || !o.MadeAt.Equal(madeAt) || o.Section != "general" || o.Position != 2 {
				t.Errorf("origin %+v, want the four values sent", o)
			}
			thread := f.thread(t, testToken, id).Thread
			if len(thread) != 1 || thread[0].Date != december(17) || thread[0].Title != head.Title {
				t.Fatalf("thread %+v, want one step of 17 December", thread)
			}
			step, want := thread[0], lormeEvent()
			if len(step.Sentences) != 2 || len(step.Articles) != 3 {
				t.Fatalf("step %+v, want two sentences and three articles", step)
			}
			for i, s := range step.Sentences {
				if s.Text != want.Sentences[i].Text || s.Kind != "fact" || !slices.Equal(s.Sources, want.Sentences[i].Sources) {
					t.Errorf("sentence %d %+v, want %+v, a fact", i+1, s, want.Sentences[i])
				}
			}
			for i, a := range step.Articles {
				if w := want.Articles[i]; a.Media != w.Media || a.Title != w.Title || a.URL != w.URL || a.LinkOnly {
					t.Errorf("article %d %+v, want %+v", i+1, a, w)
				}
			}
		})

		t.Run("An event of a previous morning is followed", func(t *testing.T) {
			f := newFixture(t)
			older := f.madeEdition(t, december(14), plainEvent(store.SectionGeneral, "a"), plainEvent(store.SectionTech, "faille"))
			f.madeEdition(t, december(17), lormeEvent())
			f.clock.Set(time.Date(2026, 12, 17, 7, 0, 0, 0, time.UTC))
			_, before := wantBody[editionBody](t, f.get(t, editionPath(december(17)), testToken), "Edition")
			id := followIDOf(1)
			head := f.followed(t, testToken, newFollow(id, december(14), older, "tech", 1), http.StatusCreated)
			if head.Title != "Titre faille" || head.StartedOn != december(14) {
				t.Errorf("follow %+v, want the tech event of 14 December", head)
			}
			if thread := f.thread(t, testToken, id).Thread; len(thread) != 1 || thread[0].Date != december(14) {
				t.Errorf("thread %+v, want one step dated 14 December", thread)
			}
			if _, after := wantBody[editionBody](t, f.get(t, editionPath(december(17)), testToken), "Edition"); !bytes.Equal(after, before) {
				t.Errorf("the edition of 17 December changed:\n%s\n%s", before, after)
			}
		})

		t.Run("An event without text is followed by its titles", func(t *testing.T) {
			f := newFixture(t)
			event := store.EditionStory{Section: store.SectionGeneral, Articles: articlesOf("sans-ia", 2, "Le Marais", "Le Phare")}
			madeAt := f.madeEdition(t, december(17), event)
			id := followIDOf(1)
			head := f.followed(t, testToken, newFollow(id, december(17), madeAt, "general", 1), http.StatusCreated)
			if head.Title != "Titre sans-ia-1" {
				t.Errorf("title %q, want the one of its first article", head.Title)
			}
			thread := f.thread(t, testToken, id).Thread
			if len(thread) != 1 || len(thread[0].Sentences) != 0 || len(thread[0].Articles) != 2 || thread[0].Title != "Titre sans-ia-1" {
				t.Errorf("thread %+v, want one step without sentence, with both articles", thread)
			}
		})
	})

	t.Run("Following is applied once", func(t *testing.T) {
		t.Run("A creation sent twice makes one follow", func(t *testing.T) {
			f := newFixture(t)
			madeAt := f.madeEdition(t, december(17), plainEvent(store.SectionGeneral, "a"), plainEvent(store.SectionGeneral, "b"))
			id := followIDOf(1)
			first := f.followed(t, testToken, newFollow(id, december(17), madeAt, "general", 1), http.StatusCreated)
			again := f.followed(t, testToken, newFollow(id, december(17), madeAt, "general", 1), http.StatusOK)
			other := f.followed(t, testToken, newFollow(id, december(17), madeAt, "general", 2), http.StatusOK)
			if !reflect.DeepEqual(again, first) || !reflect.DeepEqual(other, first) {
				t.Errorf("answers %+v and %+v, want the first follow %+v", again, other, first)
			}
			if heads, _ := f.followList(t, testToken); len(heads) != 1 {
				t.Errorf("follows %+v, want one", heads)
			}
		})

		t.Run("A creation sent again after a stop does not undo it", func(t *testing.T) {
			f := newFixture(t)
			madeAt := f.madeEdition(t, december(17), plainEvent(store.SectionGeneral, "a"))
			id, body := followIDOf(1), newFollow(followIDOf(1), december(17), madeAt, "general", 1)
			f.followed(t, testToken, body, http.StatusCreated)
			stopped := f.changedFollow(t, testToken, id, true)
			if again := f.followed(t, testToken, body, http.StatusOK); again.StoppedAt == nil || !reflect.DeepEqual(again, stopped) {
				t.Errorf("answer %+v, want the follow still stopped %+v", again, stopped)
			}
		})

		t.Run("The same event followed from two iPhones is one follow", func(t *testing.T) {
			f := newFixture(t)
			madeAt := f.madeEdition(t, december(17), plainEvent(store.SectionGeneral, "a"))
			first, second := followIDOf(1), followIDOf(2)
			f.followed(t, testToken, newFollow(first, december(17), madeAt, "general", 1), http.StatusCreated)
			f.changedFollow(t, testToken, first, true)
			head := f.followed(t, testToken, newFollow(second, december(17), madeAt, "general", 1), http.StatusOK)
			if head.ID != first || head.StoppedAt != nil || head.StoppedBy != nil {
				t.Errorf("answer %+v, want the first follow, active", head)
			}
			if heads, _ := f.followList(t, testToken); len(heads) != 1 || heads[0].ID != first {
				t.Errorf("follows %+v, want the first one alone", heads)
			}
		})
	})

	t.Run("An event that no medium lets the AI read cannot be followed", func(t *testing.T) {
		refusing := func(linkOnly ...bool) store.EditionStory {
			event := store.EditionStory{Section: store.SectionGeneral, Articles: articlesOf("refus", len(linkOnly), "Le Marais", "Le Phare")}
			for i, refused := range linkOnly {
				event.Articles[i].LinkOnly = refused
			}
			return event
		}

		t.Run("An event of media that refuse the AI is refused", func(t *testing.T) {
			f := newFixture(t)
			madeAt := f.madeEdition(t, december(17), refusing(true, true))
			assertProblemType(t, f.postFollow(t, testToken, newFollow(followIDOf(1), december(17), madeAt, "general", 1)),
				http.StatusConflict, "urn:hippo:problem:ai-refused")
			if heads, _ := f.followList(t, testToken); len(heads) != 0 {
				t.Errorf("follows %+v, want none", heads)
			}
		})

		t.Run("One medium that accepts the AI is enough", func(t *testing.T) {
			f := newFixture(t)
			madeAt := f.madeEdition(t, december(17), refusing(true, false))
			f.followed(t, testToken, newFollow(followIDOf(1), december(17), madeAt, "general", 1), http.StatusCreated)
		})
	})

	t.Run("Ten events are followed at most", func(t *testing.T) {
		t.Run("An eleventh follow is refused", func(t *testing.T) {
			f := newFixture(t)
			madeAt := f.fullEdition(t, december(17))
			for i := 1; i <= 10; i++ {
				f.followed(t, testToken, newFollow(followIDOf(i), december(17), madeAt, "general", i), http.StatusCreated)
			}
			for i := 1; i <= 3; i++ {
				f.changedFollow(t, testToken, followIDOf(i), true)
				f.followed(t, testToken, newFollow(followIDOf(10+i), december(17), madeAt, "tech", i), http.StatusCreated)
			}
			assertProblemType(t, f.postFollow(t, testToken, newFollow(followIDOf(14), december(17), madeAt, "tech", 4)),
				http.StatusConflict, "urn:hippo:problem:news-limit")
			assertProblemType(t, f.patchFollow(t, testToken, followIDOf(1), false), http.StatusConflict, "urn:hippo:problem:news-limit")
			heads, _ := f.followList(t, testToken)
			if active, stopped := counted(heads); active != 10 || stopped != 3 {
				t.Errorf("%d active and %d stopped, want 10 and 3", active, stopped)
			}
		})

		t.Run("A follow stopped makes room", func(t *testing.T) {
			f := newFixture(t)
			madeAt := f.fullEdition(t, december(17))
			for i := 1; i <= 10; i++ {
				f.followed(t, testToken, newFollow(followIDOf(i), december(17), madeAt, "general", i), http.StatusCreated)
			}
			f.changedFollow(t, testToken, followIDOf(4), true)
			f.followed(t, testToken, newFollow(followIDOf(11), december(17), madeAt, "tech", 1), http.StatusCreated)
		})
	})

	t.Run("An event that is not there is not found", func(t *testing.T) {
		t.Run("An edition made again does not take a gesture of the former one", func(t *testing.T) {
			f := newFixture(t)
			madeAt := f.madeEdition(t, december(17), plainEvent(store.SectionGeneral, "a")) // made at 05:05
			for _, other := range []time.Time{madeAt.Add(5 * time.Minute), madeAt.Add(-5 * time.Minute)} {
				assertProblemType(t, f.postFollow(t, testToken, newFollow(followIDOf(1), december(17), other, "general", 1)),
					http.StatusNotFound, "about:blank")
			}
			if heads, _ := f.followList(t, testToken); len(heads) != 0 {
				t.Errorf("follows %+v, want none", heads)
			}
		})

		t.Run("An event beyond its section is not found", func(t *testing.T) {
			f := newFixture(t)
			older := f.madeEdition(t, december(16), plainEvent(store.SectionGeneral, "origine"))
			f.followed(t, testToken, newFollow(followIDOf(1), december(16), older, "general", 1), http.StatusCreated)
			// Three general events, then two next steps of the follow, written after them.
			var stories []store.EditionStory
			for _, name := range []string{"a", "b", "c", "suite-1", "suite-2"} {
				stories = append(stories, plainEvent(store.SectionGeneral, name))
			}
			madeAt := f.madeEdition(t, december(17), stories...)
			storetest.LinkStep(t, f.dbPath, f.userID, december(17), store.SectionGeneral, 4, followIDOf(1))
			storetest.LinkStep(t, f.dbPath, f.userID, december(17), store.SectionGeneral, 5, followIDOf(1))
			assertProblemType(t, f.postFollow(t, testToken, newFollow(followIDOf(2), december(17), madeAt, "general", 4)),
				http.StatusNotFound, "about:blank")
			assertProblemType(t, f.postFollow(t, testToken, newFollow(followIDOf(2), december(15), madeAt, "general", 1)),
				http.StatusNotFound, "about:blank")
			// The third is there.
			f.followed(t, testToken, newFollow(followIDOf(2), december(17), madeAt, "general", 3), http.StatusCreated)
		})

		t.Run("A body that breaks the contract is refused", func(t *testing.T) {
			f := newFixture(t)
			madeAt := f.madeEdition(t, december(17), plainEvent(store.SectionGeneral, "a"))
			valid := func() members { return newFollow(followIDOf(1), december(17), madeAt, "general", 1) }
			with := func(name string, value any) members {
				body := valid()
				body[name] = value
				return body
			}
			without := func(name string) members {
				body := valid()
				delete(body, name)
				return body
			}
			for what, body := range map[string]members{
				"the identifier abc": with("id", "abc"), "the section followed": with("section", "followed"),
				"the position 0": with("position", 0), "a member title": with("title", "Un titre"),
				"no identifier": without("id"), "no date": without("date"), "no made_at": without("made_at"),
				"no section": without("section"), "no position": without("position"), "a null position": with("position", nil),
				"a lower-case identifier": with("id", strings.ToLower(followIDOf(1))), "a date that is no date": with("date", "17/12/2026"),
			} {
				if problem := assertProblem(t, f.postFollow(t, testToken, body), http.StatusBadRequest); problem.Type != "about:blank" {
					t.Errorf("%s: type %q, want about:blank", what, problem.Type)
				}
			}
			f.followed(t, testToken, valid(), http.StatusCreated)
			for what, body := range map[string]string{
				"no body": "", "null": "null", "no stopped": `{}`, "a stopped null": `{"stopped": null}`, "a stopped text": `{"stopped": "oui"}`,
			} {
				resp := f.do(t, http.MethodPatch, "/api/follows/"+followIDOf(1), testToken, "application/json", body)
				if problem := assertProblem(t, resp, http.StatusBadRequest); problem.Type != "about:blank" {
					t.Errorf("a change with %s: type %q, want about:blank", what, problem.Type)
				}
			}
			if heads, _ := f.followList(t, testToken); len(heads) != 1 || heads[0].StoppedAt != nil {
				t.Errorf("follows %+v, want the valid one alone, active", heads)
			}
		})
	})
}

func TestChangeFollow(t *testing.T) {
	t.Parallel()

	t.Run("A follow is stopped and taken up again", func(t *testing.T) {
		t.Run("A follow is stopped by the user", func(t *testing.T) {
			f := newFixture(t)
			madeAt := f.madeEdition(t, december(17), plainEvent(store.SectionGeneral, "a"))
			id := followIDOf(1)
			f.followed(t, testToken, newFollow(id, december(17), madeAt, "general", 1), http.StatusCreated)
			storetest.SetQuietMornings(t, f.dbPath, f.userID, id, 5)
			at := time.Date(2026, 12, 17, 6, 12, 0, 0, time.UTC) // 07:12 in Paris
			f.clock.Set(at)
			head := f.changedFollow(t, testToken, id, true)
			if head.StoppedAt == nil || !head.StoppedAt.Equal(at) || head.StoppedBy == nil || *head.StoppedBy != "user" {
				t.Errorf("follow %+v, want stopped at 07:12 by the user", head)
			}
			if heads, _ := f.followList(t, testToken); len(heads) != 1 || !reflect.DeepEqual(heads[0], head) {
				t.Errorf("list %+v, want it stopped", heads)
			}
		})

		t.Run("A follow taken up again starts its quiet mornings again", func(t *testing.T) {
			f := newFixture(t)
			madeAt := f.madeEdition(t, december(17), lormeEvent())
			id := followIDOf(1)
			f.followed(t, testToken, newFollow(id, december(17), madeAt, "general", 1), http.StatusCreated)
			storetest.StopQuietly(t, f.dbPath, f.userID, id, time.Date(2026, 12, 31, 4, 5, 0, 0, time.UTC))
			before := f.thread(t, testToken, id)
			if before.StoppedBy == nil || *before.StoppedBy != "quiet" || before.QuietMornings != 14 {
				t.Fatalf("follow %+v, want it stopped by itself", before.followHead)
			}
			head := f.changedFollow(t, testToken, id, false)
			if head.StoppedAt != nil || head.StoppedBy != nil || head.QuietMornings != 0 {
				t.Errorf("follow %+v, want it active with no quiet morning", head)
			}
			if after := f.thread(t, testToken, id); !reflect.DeepEqual(after.Thread, before.Thread) {
				t.Errorf("thread %+v, want it unchanged %+v", after.Thread, before.Thread)
			}
		})

		t.Run("A stop sent twice keeps its first date", func(t *testing.T) {
			f := newFixture(t)
			madeAt := f.madeEdition(t, december(17), plainEvent(store.SectionGeneral, "a"))
			id := followIDOf(1)
			f.followed(t, testToken, newFollow(id, december(17), madeAt, "general", 1), http.StatusCreated)
			first := time.Date(2026, 12, 17, 6, 12, 0, 0, time.UTC)
			f.clock.Set(first)
			f.changedFollow(t, testToken, id, true)
			f.clock.Set(time.Date(2026, 12, 17, 8, 0, 0, 0, time.UTC))
			if head := f.changedFollow(t, testToken, id, true); head.StoppedAt == nil || !head.StoppedAt.Equal(first) {
				t.Errorf("follow %+v, want stopped at 07:12", head)
			}
			// Taken up again twice, it is active once.
			f.changedFollow(t, testToken, id, false)
			if head := f.changedFollow(t, testToken, id, false); head.StoppedAt != nil {
				t.Errorf("follow %+v, want it active", head)
			}
		})

		t.Run("an unknown follow is not found", func(t *testing.T) {
			f := newFixture(t)
			for _, id := range []string{followIDOf(9), "abc"} {
				if problem := assertProblem(t, f.patchFollow(t, testToken, id, true), http.StatusNotFound); problem.Type != "about:blank" {
					t.Errorf("%s: type %q, want about:blank", id, problem.Type)
				}
			}
		})
	})
}

func TestReadFollows(t *testing.T) {
	t.Parallel()

	t.Run("The follows and their threads are read", func(t *testing.T) {
		t.Run("The list holds the heads only", func(t *testing.T) {
			f := newFixture(t)
			madeAt := f.madeEdition(t, december(15), lormeEvent(), plainEvent(store.SectionGeneral, "b"), plainEvent(store.SectionGeneral, "c"))
			f.followed(t, testToken, newFollow(followIDOf(1), december(15), madeAt, "general", 1), http.StatusCreated)
			f.followed(t, testToken, newFollow(followIDOf(2), december(15), madeAt, "general", 2), http.StatusCreated)
			f.followed(t, testToken, newFollow(followIDOf(3), december(15), madeAt, "general", 3), http.StatusCreated)
			f.changedFollow(t, testToken, followIDOf(3), true)
			storetest.AddStep(t, f.store, f.dbPath, f.userID, followIDOf(1), december(16), lormeEvent())
			storetest.AddStep(t, f.store, f.dbPath, f.userID, followIDOf(1), december(17), lormeEvent())
			resp := f.get(t, "/api/follows", testToken)
			if got := resp.Header.Get("Cache-Control"); got != "no-store" {
				t.Errorf("Cache-Control %q, want no-store", got)
			}
			body, raw := wantBody[struct {
				Follows []followHead `json:"follows"`
			}](t, resp, "FollowList")
			steps := map[string]int{}
			for _, h := range body.Follows {
				steps[h.ID] = h.Steps
			}
			if len(body.Follows) != 3 || steps[followIDOf(1)] != 3 || steps[followIDOf(2)] != 1 {
				t.Errorf("follows %+v, want three, the first of three steps", body.Follows)
			}
			if active, stopped := counted(body.Follows); active != 2 || stopped != 1 {
				t.Errorf("%d active and %d stopped, want 2 and 1", active, stopped)
			}
			for _, text := range []string{"dockers", "Le Marais", "https://", "thread", "sentences"} {
				if bytes.Contains(raw, []byte(text)) {
					t.Errorf("the list holds %q: %s", text, raw)
				}
			}
		})

		t.Run("A thread is read the latest first", func(t *testing.T) {
			f := newFixture(t)
			madeAt := f.madeEdition(t, december(15), lormeEvent())
			id := followIDOf(1)
			f.followed(t, testToken, newFollow(id, december(15), madeAt, "general", 1), http.StatusCreated)
			for _, s := range []struct {
				day   int
				title string
			}{{16, "À Lorme, les dockers bloquent neuf terminaux"}, {17, "Lorme : les terminaux rouvrent"}} {
				step := lormeEvent()
				step.Title = s.title
				storetest.AddStep(t, f.store, f.dbPath, f.userID, id, december(s.day), step)
			}
			resp := f.get(t, "/api/follows/"+id, testToken)
			if got := resp.Header.Get("Cache-Control"); got != "no-store" {
				t.Errorf("Cache-Control %q, want no-store", got)
			}
			body, _ := wantBody[followBody](t, resp, "Follow")
			var days, titles []string
			for _, step := range body.Thread {
				days, titles = append(days, step.Date), append(titles, step.Title)
				if len(step.Sentences) != 2 || len(step.Articles) != 3 {
					t.Errorf("step of %s %+v, want its sentences and articles", step.Date, step)
				}
			}
			if !slices.Equal(days, []string{december(17), december(16), december(15)}) ||
				!slices.Equal(titles, []string{"Lorme : les terminaux rouvrent", "À Lorme, les dockers bloquent neuf terminaux", "Port de Lorme : un accord met fin au blocage"}) {
				t.Errorf("steps of %v titled %v, want 17, 16 and 15 December", days, titles)
			}
			if body.Title != "Lorme : les terminaux rouvrent" || body.StartedOn != december(15) || body.LastStepOn != december(17) || body.Steps != 3 {
				t.Errorf("head %+v, want the title and the day of the last step", body.followHead)
			}
		})

		t.Run("A user without follows gets an empty list", func(t *testing.T) {
			f := newFixture(t)
			if _, raw := f.followList(t, testToken); strings.TrimSpace(string(raw)) != `{"follows":[]}` {
				t.Errorf("list %s, want an empty one", raw)
			}
		})

		t.Run("an unknown follow is not found", func(t *testing.T) {
			f := newFixture(t)
			for _, id := range []string{followIDOf(9), "abc"} {
				if problem := assertProblem(t, f.get(t, "/api/follows/"+id, testToken), http.StatusNotFound); problem.Type != "about:blank" {
					t.Errorf("%s: type %q, want about:blank", id, problem.Type)
				}
			}
		})
	})
}

func TestFollowsIsolateUsers(t *testing.T) {
	t.Parallel()

	t.Run("The follows of another user are out of reach", func(t *testing.T) {
		t.Run("Another user's follow is not found", func(t *testing.T) {
			f := newFixture(t)
			madeAt := time.Date(2026, 12, 17, 4, 5, 0, 0, time.UTC)
			storetest.AddEdition(t, f.store, f.otherID, store.Edition{Date: december(17), MadeAt: madeAt, Stories: []store.EditionStory{lormeEvent()}})
			id := followIDOf(1)
			theirs := f.followed(t, otherToken, newFollow(id, december(17), madeAt, "general", 1), http.StatusCreated)
			if heads, _ := f.followList(t, testToken); len(heads) != 0 {
				t.Errorf("follows %+v, want none", heads)
			}
			assertProblemType(t, f.get(t, "/api/follows/"+id, testToken), http.StatusNotFound, "about:blank")
			assertProblemType(t, f.patchFollow(t, testToken, id, true), http.StatusNotFound, "about:blank")
			assertProblemType(t, f.postFollow(t, testToken, newFollow(followIDOf(2), december(17), madeAt, "general", 1)),
				http.StatusNotFound, "about:blank")
			if after := f.thread(t, otherToken, id); !reflect.DeepEqual(after.followHead, theirs) || len(after.Thread) != 1 {
				t.Errorf("their follow %+v, want it unchanged %+v, active", after.followHead, theirs)
			}
		})

		t.Run("The same identifier for two users is two follows", func(t *testing.T) {
			f := newFixture(t)
			madeAt := time.Date(2026, 12, 17, 4, 5, 0, 0, time.UTC)
			for _, userID := range []string{f.userID, f.otherID} {
				storetest.AddEdition(t, f.store, userID, store.Edition{Date: december(17), MadeAt: madeAt, Stories: []store.EditionStory{lormeEvent()}})
			}
			id := followIDOf(1)
			f.followed(t, otherToken, newFollow(id, december(17), madeAt, "general", 1), http.StatusCreated)
			f.followed(t, testToken, newFollow(id, december(17), madeAt, "general", 1), http.StatusCreated)
			for _, token := range []string{testToken, otherToken} {
				if heads, _ := f.followList(t, token); len(heads) != 1 || heads[0].ID != id {
					t.Errorf("follows of %s: %+v, want one", token[:4], heads)
				}
			}
			f.changedFollow(t, testToken, id, true)
			if theirs := f.thread(t, otherToken, id); theirs.StoppedAt != nil {
				t.Errorf("their follow %+v, want it still active", theirs.followHead)
			}
		})
	})
}

// TestFollowIsNotAnItem follows « A follow is never among the items » of news-following (RG-91,
// RG-113, RG-128).
func TestFollowIsNotAnItem(t *testing.T) {
	t.Parallel()
	t.Run("The routes of the items answer nothing of a follow", func(t *testing.T) {
		const word = "zibeline"
		f := newAnalysisFixture(t)
		f.clock.Set(exportNow)
		id := f.extracted(t, "ordinaire")
		_, before := f.fullSync(t)
		madeAt := f.madeEdition(t, december(17), storyHolding(word))
		f.followed(t, testToken, newFollow(followIDOf(1), december(17), madeAt, "tech", 1), http.StatusCreated)
		if thread := f.thread(t, testToken, followIDOf(1)); !strings.Contains(fmt.Sprint(thread), word) {
			t.Fatalf("the thread does not hold the word: %+v", thread)
		}
		wantItemAlone(t, f, id, word, before)
		if !f.nightCarries(t, id) {
			t.Fatal("the nightly batch does not carry the item")
		}
		for _, b := range f.ai.Bodies() {
			if bytes.Contains(b.Raw, []byte(word)) || !slices.Equal(b.IDs(), []string{id}) {
				t.Errorf("a batch holds %v and the word %t, want the item alone", b.IDs(), bytes.Contains(b.Raw, []byte(word)))
			}
		}
	})
}

func TestFollowsLogNothing(t *testing.T) {
	t.Parallel()
	t.Run("The follows log no content", func(t *testing.T) {
		t.Run("Following and reading log no content", func(t *testing.T) {
			const word = "zibeline"
			f := newFixture(t)
			f.logLevel.Set(slog.LevelDebug)
			madeAt := f.madeEdition(t, december(17), storyHolding(word))
			id := followIDOf(1)
			f.followed(t, testToken, newFollow(id, december(17), madeAt, "tech", 1), http.StatusCreated)
			f.followed(t, testToken, newFollow(id, december(17), madeAt, "tech", 1), http.StatusOK)
			f.followList(t, testToken)
			if raw, _ := io.ReadAll(f.get(t, "/api/follows/"+id, testToken).Body); bytes.Count(raw, []byte(word)) < 4 {
				t.Fatalf("the thread does not hold the word in its title, sentence, media and link: %s", raw)
			}
			f.changedFollow(t, testToken, id, true)
			f.changedFollow(t, testToken, id, false)
			assertProblem(t, f.postFollow(t, testToken, members{"id": "abc"}), http.StatusBadRequest)
			if _, err := f.store.PurgeFollows(t.Context(), time.Now()); err != nil {
				t.Fatal(err)
			}
			logs := f.logs.String()
			for _, text := range []string{word, id} {
				if strings.Contains(logs, text) {
					t.Errorf("the logs hold %q:\n%s", text, logs)
				}
			}
			if !strings.Contains(logs, `"follow event"`) || !strings.Contains(logs, `"change follow"`) {
				t.Errorf("the logs lack the lines of the gestures:\n%s", logs)
			}
		})
	})
}

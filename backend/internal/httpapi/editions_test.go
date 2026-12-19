package httpapi_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/santhosh-tekuri/jsonschema/v6"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/specs/edition-reading/spec.md: one
// subtest per scenario, named after it, grouped by requirement.

// dec16 is a time of 16 December 2026 in Paris, the day of most editions of the tests.
func dec16(hour, minute int) time.Time {
	return time.Date(2026, 12, 16, hour-1, minute, 0, 0, time.UTC)
}

// editionHead is an edition of GET /api/editions as the client reads it.
type editionHead struct {
	Date   string     `json:"date"`
	MadeAt time.Time  `json:"made_at"`
	ReadAt *time.Time `json:"read_at"`
}

// editionBody is the answer of GET /api/editions/{date} as the client reads it.
type editionBody struct {
	editionHead
	SourcesFailed  bool           `json:"sources_failed"`
	ReadingMinutes *int           `json:"reading_minutes"`
	General        []editionStory `json:"general"`
	Tech           []editionStory `json:"tech"`
}

type editionStory struct {
	Title      string  `json:"title"`
	Importance *string `json:"importance"`
	Topic      *string `json:"topic"`
	Sentences  []struct {
		Text    string `json:"text"`
		Sources []int  `json:"sources"`
	} `json:"sentences"`
	Articles []editionArticle `json:"articles"`
}

type editionArticle struct {
	Media    string `json:"media"`
	Title    string `json:"title"`
	URL      string `json:"url"`
	LinkOnly bool   `json:"link_only"`
}

func editionPath(date string) string { return "/api/editions/" + date }

// wantBody reads the 200 of resp, checks it against the schema of the contract and decodes it.
func wantBody[T any](t *testing.T, resp *http.Response, schema string) (body T, raw []byte) {
	t.Helper()
	return wantAnswer[T](t, resp, http.StatusOK, schema)
}

// wantAnswer is wantBody for an answer of status.
func wantAnswer[T any](t *testing.T, resp *http.Response, status int, schema string) (body T, raw []byte) {
	t.Helper()
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read body: %v", err)
	}
	if resp.StatusCode != status {
		t.Fatalf("status = %d, want %d; body %s", resp.StatusCode, status, raw)
	}
	instance, err := jsonschema.UnmarshalJSON(bytes.NewReader(raw))
	if err != nil {
		t.Fatalf("parse body: %v", err)
	}
	if err := componentSchema(t, schema).Validate(instance); err != nil {
		t.Errorf("body does not match the %s schema: %v\n%s", schema, err, raw)
	}
	if err := json.Unmarshal(raw, &body); err != nil {
		t.Fatalf("decode %s: %v", schema, err)
	}
	return body, raw
}

// editions lists the editions of the owner.
func (f fixture) editions(t *testing.T) (heads []editionHead, raw []byte) {
	t.Helper()
	body, raw := wantBody[struct {
		Editions []editionHead `json:"editions"`
	}](t, f.get(t, "/api/editions", testToken), "EditionList")
	return body.Editions, raw
}

// edition reads the owner's edition of date.
func (f fixture) edition(t *testing.T, date string) editionBody {
	t.Helper()
	body, _ := wantBody[editionBody](t, f.get(t, editionPath(date), testToken), "Edition")
	return body
}

// putRead marks the owner's edition of date read.
func (f fixture) putRead(t *testing.T, date string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPut, editionPath(date)+"/read", testToken, "", "")
}

// markRead is putRead for an edition that exists, and returns it as answered.
func (f fixture) markRead(t *testing.T, date string) editionHead {
	t.Helper()
	body, _ := wantBody[editionHead](t, f.putRead(t, date), "EditionHead")
	if body.Date != date {
		t.Errorf("the mark answers the edition of %s, want %s", body.Date, date)
	}
	return body
}

// editionArticleOf is a fictional article named name.
func editionArticleOf(media, name string) store.EditionArticle {
	url := "https://example.com/" + name
	return store.EditionArticle{Source: "Source " + media, Media: media, Title: "Titre " + name, URL: url, NormalizedURL: url, PublishedAt: dec16(4, 0)}
}

// madeEdition adds to the owner an edition of date, made that day at 05:05 in Paris, with stories.
func (f fixture) madeEdition(t *testing.T, date string, stories ...store.EditionStory) time.Time {
	t.Helper()
	day, err := time.Parse(time.DateOnly, date)
	if err != nil {
		t.Fatal(err)
	}
	madeAt := day.Add(4*time.Hour + 5*time.Minute)
	storetest.AddEdition(t, f.store, f.userID, store.Edition{Date: date, MadeAt: madeAt, Stories: stories})
	return madeAt
}

// decemberEditions adds to the owner an edition of one event for each day of December 2026 from
// first to last.
func (f fixture) decemberEditions(t *testing.T, first, last int) {
	t.Helper()
	for day := first; day <= last; day++ {
		f.madeEdition(t, december(day), store.EditionStory{
			Section: store.SectionTech, Articles: []store.EditionArticle{editionArticleOf("Octet", fmt.Sprint(day))},
		})
	}
}

// storyHolding is an event with word in every text it holds: its title, its topic, its sentence, and
// the source, media, title and link of its article.
func storyHolding(word string) store.EditionStory {
	article := editionArticleOf("Le "+word, word)
	return store.EditionStory{
		Section: store.SectionTech, Title: "Un évènement " + word, Topic: word, Articles: []store.EditionArticle{article},
		Sentences: []store.EditionSentence{{Text: "Une phrase " + word + ".", Sources: []int{1}}},
	}
}

func december(day int) string { return fmt.Sprintf("2026-12-%02d", day) }

// wantDays checks the days of heads.
func wantDays(t *testing.T, heads []editionHead, days ...int) {
	t.Helper()
	got, want := []string{}, []string{}
	for _, head := range heads {
		got = append(got, head.Date)
	}
	for _, day := range days {
		want = append(want, december(day))
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("editions of %v, want %v", got, want)
	}
}

func TestListEditions(t *testing.T) {
	t.Parallel()
	t.Run("The editions of the last seven days are listed", func(t *testing.T) {
		t.Run("The list holds seven days at most, the latest first", func(t *testing.T) {
			f := newFixture(t)
			f.decemberEditions(t, 8, 16)
			f.clock.Set(dec16(7, 0))
			f.markRead(t, december(15))
			heads, raw := f.editions(t)
			wantDays(t, heads, 16, 15, 14, 13, 12, 11, 10)
			for _, head := range heads {
				if (head.ReadAt != nil) != (head.Date == december(15)) {
					t.Errorf("the edition of %s was read at %v, want the one of the 15th read alone", head.Date, head.ReadAt)
				}
				if got := head.MadeAt.Format(time.RFC3339); got != head.Date+"T04:05:00Z" {
					t.Errorf("the edition of %s was made at %s, want that day at 04:05 UTC", head.Date, got)
				}
			}
			if bytes.Contains(raw, []byte("Titre")) {
				t.Errorf("the list holds a title: %s", raw)
			}
		})

		t.Run("The seven days follow the date in Paris", func(t *testing.T) {
			f := newFixture(t)
			f.decemberEditions(t, 9, 16)
			f.clock.Set(time.Date(2026, 12, 16, 22, 59, 0, 0, time.UTC))
			heads, _ := f.editions(t)
			wantDays(t, heads, 16, 15, 14, 13, 12, 11, 10)
			f.clock.Set(time.Date(2026, 12, 16, 23, 1, 0, 0, time.UTC))
			heads, _ = f.editions(t)
			wantDays(t, heads, 16, 15, 14, 13, 12, 11)
		})

		t.Run("A day without edition is not filled", func(t *testing.T) {
			f := newFixture(t)
			for _, day := range []int{2, 13, 16} {
				f.decemberEditions(t, day, day)
			}
			f.clock.Set(dec16(7, 0))
			heads, _ := f.editions(t)
			wantDays(t, heads, 16, 13)
		})

		t.Run("A user without edition gets an empty list", func(t *testing.T) {
			// No watch runs beside the server of a fixture; cmd/hippo proves the service itself.
			f := newFixture(t)
			f.clock.Set(dec16(7, 0))
			heads, raw := f.editions(t)
			if strings.TrimSpace(string(raw)) != `{"editions":[],"less_proposals":[]}` {
				t.Errorf("editions %+v, want none: %s", heads, raw)
			}
		})
	})

	t.Run("No cache and no log keeps an edition", func(t *testing.T) {
		t.Run("The answers forbid storing", func(t *testing.T) {
			f := newFixture(t)
			f.decemberEditions(t, 16, 16)
			f.clock.Set(dec16(7, 0))
			for what, resp := range map[string]*http.Response{
				"the list": f.get(t, "/api/editions", testToken), "the edition": f.get(t, editionPath(december(16)), testToken),
				"the mark": f.putRead(t, december(16)),
				"the mark of an event": f.patchStory(t, testToken, december(16), f.statedEditionOf(t, december(16)).ids()[0],
					markBody(time.Date(2026, 12, 16, 4, 5, 0, 0, time.UTC), `"read":true`)),
			} {
				if got := resp.Header.Get("Cache-Control"); resp.StatusCode != http.StatusOK || got != "no-store" {
					t.Errorf("%s: status %d, Cache-Control %q; want 200 and no-store", what, resp.StatusCode, got)
				}
			}
		})

		t.Run("Reading the editions logs no content", func(t *testing.T) {
			const word = "zibeline"
			f := newFixture(t)
			f.logLevel.Set(slog.LevelDebug)
			madeAt := f.madeEdition(t, december(13), storyHolding(word))
			f.clock.Set(dec16(7, 0))
			f.editions(t)
			if _, raw := wantBody[editionBody](t, f.get(t, editionPath(december(13)), testToken), "Edition"); bytes.Count(raw, []byte(word)) != 5 {
				t.Fatalf("the edition does not hold the word in its title, its sentence and its article: %s", raw)
			}
			f.markRead(t, december(13))
			f.markStory(t, december(13), madeAt, f.statedEditionOf(t, december(13)).ids()[0], `"dismissed":true`)
			assertProblem(t, f.get(t, editionPath(december(14)), testToken), http.StatusNotFound)

			logs := f.logs.String()
			// The address of an edition is its day: the logs name the route alone (design D9).
			for _, leak := range []string{word, editionPath(december(13)), editionPath(december(14))} {
				if strings.Contains(logs, leak) {
					t.Errorf("the logs hold %q:\n%s", leak, logs)
				}
			}
			for route, want := range map[string]int{
				"GET /api/editions": 1, "GET /api/editions/{date}": 3, "PUT /api/editions/{date}/read": 1,
				"PATCH /api/editions/{date}/stories/{story_id}": 1,
			} {
				if got := strings.Count(logs, `"route":"`+route+`"`); got != want {
					t.Errorf("%d log lines of %s, want %d: the test would prove less\n%s", got, route, want, logs)
				}
			}
		})
	})
}

func TestGetEdition(t *testing.T) {
	t.Parallel()
	t.Run("An edition is read whole", func(t *testing.T) {
		t.Run("A written edition is answered whole", func(t *testing.T) {
			f := newFixture(t)
			refusing := editionArticleOf("La Dune", "b")
			refusing.LinkOnly = true
			madeAt := f.madeEdition(t, december(16), store.EditionStory{
				Section: store.SectionGeneral, Title: "Valdorme vide son barrage", Importance: store.ImportanceImportant,
				Articles: []store.EditionArticle{editionArticleOf("Le Marais", "a"), refusing},
				Sentences: []store.EditionSentence{
					{Text: "Le barrage de Valdorme est vide.", Sources: []int{1, 2}}, {Text: "Les travaux durent 3 mois.", Sources: []int{2}},
				},
			}, store.EditionStory{
				Section: store.SectionTech, Title: "Brumal 5 est sorti", Topic: "java", TopicName: "Java et JVM",
				Articles:  []store.EditionArticle{editionArticleOf("Octet", "c")},
				Sentences: []store.EditionSentence{{Text: "Brumal 5 demande moins de mémoire.", Sources: []int{1}}},
			})
			_, raw := wantBody[editionBody](t, f.get(t, editionPath(december(16)), testToken), "Edition")
			var got, want any
			if err := json.Unmarshal(raw, &got); err != nil {
				t.Fatal(err)
			}
			if err := json.Unmarshal([]byte(`{
				"date": "2026-12-16", "made_at": "`+madeAt.Format(time.RFC3339)+`", "read_at": null, "sources_failed": false, "reading_minutes": 1,
				"story_states": [{"id": 1, "read": false, "dismissed": false}, {"id": 2, "read": false, "dismissed": false}],
				"followed": [], "followed_quiet": 0,
				"general": [{
					"id": 1, "title": "Valdorme vide son barrage", "importance": "important", "topic": null, "follow": null,
					"sentences": [
						{"text": "Le barrage de Valdorme est vide.", "kind": "fact", "sources": [1, 2]},
						{"text": "Les travaux durent 3 mois.", "kind": "fact", "sources": [2]}
					],
					"articles": [
						{"media": "Le Marais", "title": "Titre a", "url": "https://example.com/a", "link_only": false},
						{"media": "La Dune", "title": "Titre b", "url": "https://example.com/b", "link_only": true}
					]
				}],
				"tech": [{
					"id": 2, "title": "Brumal 5 est sorti", "importance": null, "topic": "Java et JVM", "follow": null,
					"sentences": [{"text": "Brumal 5 demande moins de mémoire.", "kind": "fact", "sources": [1]}],
					"articles": [{"media": "Octet", "title": "Titre c", "url": "https://example.com/c", "link_only": false}]
				}],
				"general_close": [], "tech_close": []
			}`), &want); err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(got, want) {
				t.Errorf("edition\n%v, want\n%v", got, want)
			}
		})

		t.Run("An event without a title of its own takes the one of its first article", func(t *testing.T) {
			f := newFixture(t)
			f.madeEdition(t, december(16), store.EditionStory{Section: store.SectionGeneral, Articles: []store.EditionArticle{
				editionArticleOf("Le Marais", "a"), editionArticleOf("La Dune", "b"), editionArticleOf("Le Phare", "c"),
			}})
			got := f.edition(t, december(16))
			if len(got.General) != 1 || len(got.Tech) != 0 {
				t.Fatalf("edition %+v, want one event of the general news", got)
			}
			event := got.General[0]
			if event.Title != "Titre a" || event.Importance != nil || event.Topic != nil || len(event.Sentences) != 0 {
				t.Errorf("event %+v, want the title of the first article and nothing else written", event)
			}
			want := []editionArticle{
				{Media: "Le Marais", Title: "Titre a", URL: "https://example.com/a"},
				{Media: "La Dune", Title: "Titre b", URL: "https://example.com/b"},
				{Media: "Le Phare", Title: "Titre c", URL: "https://example.com/c"},
			}
			if !reflect.DeepEqual(event.Articles, want) {
				t.Errorf("articles %+v, want %+v", event.Articles, want)
			}
		})

		t.Run("An edition keeps the name of a topic renamed or stopped", func(t *testing.T) {
			f := newFixture(t)
			storetest.StartNews(t, f.store, f.userID)
			storetest.AddTopic(t, f.store, f.userID, "Vélo à Lille", "Les pistes.")
			f.madeEdition(t, december(16), store.EditionStory{
				Section: store.SectionTech, Topic: "java", TopicName: "Java et JVM", Articles: []store.EditionArticle{editionArticleOf("Octet", "a")},
			}, store.EditionStory{
				Section: store.SectionTech, Topic: "theme-1", TopicName: "Vélo à Lille", Articles: []store.EditionArticle{editionArticleOf("Octet", "b")},
			})
			storetest.SetTopicWords(t, f.store, f.userID, "Java et JVM", "Mon Java", "Mes mots.")
			storetest.StopTopic(t, f.store, f.userID, "Vélo à Lille")
			got := f.edition(t, december(16))
			if len(got.Tech) != 2 || got.Tech[0].Topic == nil || *got.Tech[0].Topic != "Java et JVM" || got.Tech[1].Topic == nil || *got.Tech[1].Topic != "Vélo à Lille" {
				t.Errorf("edition %+v, want the names the topics had", got)
			}
		})

		// The migration leaves such an event without a name (internal/store, same scenario).
		t.Run("A topic the service no longer knows is not named", func(t *testing.T) {
			f := newFixture(t)
			f.madeEdition(t, december(16), store.EditionStory{
				Section: store.SectionTech, Topic: "gardening", Articles: []store.EditionArticle{editionArticleOf("Octet", "a")},
			})
			if got := f.edition(t, december(16)); len(got.Tech) != 1 || got.Tech[0].Topic != nil {
				t.Errorf("edition %+v, want one event without topic", got)
			}
		})

		t.Run("The reading time follows the words shown", func(t *testing.T) {
			f := newFixture(t)
			// 11 words in the title of the event and 4 times 55 in its sentences; the titles of its
			// articles are not shown.
			sentence := store.EditionSentence{Text: strings.TrimSpace(strings.Repeat("mot ", 55)), Sources: []int{1}}
			f.madeEdition(t, december(15), store.EditionStory{
				Section: store.SectionTech, Title: strings.TrimSpace(strings.Repeat("mot ", 11)),
				Articles:  []store.EditionArticle{editionArticleOf("Octet", "a b c d e f")},
				Sentences: []store.EditionSentence{sentence, sentence, sentence, sentence},
			})
			f.madeEdition(t, december(16), store.EditionStory{
				Section: store.SectionTech, Articles: []store.EditionArticle{editionArticleOf("Octet", "b")},
			})
			for day, want := range map[int]int{15: 2, 16: 1} {
				if got := f.edition(t, december(day)).ReadingMinutes; got == nil || *got != want {
					t.Errorf("reading time of the %dth = %v, want %d minutes", day, got, want)
				}
			}
		})

		t.Run("An empty edition says why", func(t *testing.T) {
			f := newFixture(t)
			for day, unread := range map[int]bool{15: false, 16: true} {
				storetest.AddEdition(t, f.store, f.userID, store.Edition{Date: december(day), MadeAt: dec16(5, 5), Unread: unread})
				got := f.edition(t, december(day))
				if len(got.General) != 0 || len(got.Tech) != 0 || got.ReadingMinutes != nil || got.SourcesFailed != unread {
					t.Errorf("edition of the %dth %+v, want an empty one, sources_failed %v", day, got, unread)
				}
			}
		})
	})

	t.Run("an edition deleted while it is read is answered whole, then not found", func(t *testing.T) {
		f := newFixture(t)
		f.madeEdition(t, december(1), storyHolding("zibeline"), storyHolding("marais"))
		f.clock.Set(dec16(7, 0).AddDate(0, 0, 16)) // 32 days later
		_, whole := wantBody[editionBody](t, f.get(t, editionPath(december(1)), testToken), "Edition")

		deleted := 0
		storetest.OnEditionRead(t, f.dbPath, func() {
			var err error
			if deleted, err = f.store.PurgeEditions(t.Context(), f.clock.Now().Add(-store.EditionRetention)); err != nil {
				t.Errorf("PurgeEditions: %v", err)
			}
		})
		_, during := wantBody[editionBody](t, f.get(t, editionPath(december(1)), testToken), "Edition")
		if deleted != 1 {
			t.Fatalf("%d editions deleted during the reading, want 1: the test would prove nothing", deleted)
		}
		if !bytes.Equal(during, whole) {
			t.Errorf("the edition deleted while it is read is answered\n%s\nwant it whole:\n%s", during, whole)
		}
		assertProblem(t, f.get(t, editionPath(december(1)), testToken), http.StatusNotFound)
	})

	t.Run("An unknown edition is not found", func(t *testing.T) {
		t.Run("A day without edition answers 404", func(t *testing.T) {
			f := newFixture(t)
			f.clock.Set(dec16(7, 0))
			path := editionPath(december(14))
			for _, resp := range []*http.Response{
				f.get(t, path, testToken), f.putRead(t, december(14)),
				f.patchStory(t, testToken, december(14), 1, markBody(dec16(5, 5), `"read":true`)),
			} {
				if problem := assertProblem(t, resp, http.StatusNotFound); problem.Type != "about:blank" {
					t.Errorf("problem = %+v, want about:blank", problem)
				}
			}
			if editions := storetest.Editions(t, f.dbPath, f.userID); len(editions) != 0 {
				t.Errorf("editions %+v, want none", editions)
			}
		})

		t.Run("A day that is not a date answers 400", func(t *testing.T) {
			f := newFixture(t)
			for _, day := range []string{"hier", "2026-02-30"} {
				for _, resp := range []*http.Response{
					f.get(t, editionPath(day), testToken), f.putRead(t, day), f.patchStory(t, testToken, day, 1, markBody(dec16(5, 5), `"read":true`)),
				} {
					if problem := assertProblem(t, resp, http.StatusBadRequest); problem.Type != "about:blank" {
						t.Errorf("%s: problem = %+v, want about:blank", day, problem)
					}
				}
			}
		})
	})
}

func TestMarkEditionRead(t *testing.T) {
	t.Parallel()
	t.Run("An edition is marked read once", func(t *testing.T) {
		t.Run("An edition marked read is read everywhere", func(t *testing.T) {
			f := newFixture(t)
			f.decemberEditions(t, 16, 16)
			at := dec16(7, 12)
			f.clock.Set(at)
			if before := f.edition(t, december(16)); before.ReadAt != nil {
				t.Fatalf("the edition is read at %v before its mark", before.ReadAt)
			}
			wantDate(t, "the mark", f.markRead(t, december(16)).ReadAt, &at)
			heads, _ := f.editions(t)
			wantDays(t, heads, 16)
			wantDate(t, "the list", heads[0].ReadAt, &at)
			wantDate(t, "the edition", f.edition(t, december(16)).ReadAt, &at)
		})

		t.Run("A second mark changes nothing", func(t *testing.T) {
			f := newFixture(t)
			f.decemberEditions(t, 16, 16)
			at := dec16(7, 12)
			f.clock.Set(at)
			first := f.markRead(t, december(16))
			f.clock.Set(dec16(19, 40))
			second := f.markRead(t, december(16))
			wantDate(t, "the second mark", second.ReadAt, &at)
			if !second.MadeAt.Equal(first.MadeAt) {
				t.Errorf("made at %v, then %v", first.MadeAt, second.MadeAt)
			}
			wantDate(t, "the edition", f.edition(t, december(16)).ReadAt, &at)
		})

		t.Run("An edition no longer listed can still be marked", func(t *testing.T) {
			f := newFixture(t)
			f.decemberEditions(t, 6, 6)
			at := dec16(7, 12)
			f.clock.Set(at)
			wantDate(t, "the mark", f.markRead(t, december(6)).ReadAt, &at)
			heads, _ := f.editions(t)
			wantDays(t, heads)
		})

		t.Run("Marking an edition leaves the review as it was", func(t *testing.T) {
			f := newFixture(t)
			f.analysedNowAt(t, dec16(2, 0))
			f.completed(t, doneBody(*f.review(t, testToken).ReviewedUntil))
			id := f.analysedNowAt(t, dec16(3, 0))
			f.decemberEditions(t, 16, 16)
			f.clock.Set(dec16(7, 12))
			before := f.review(t, testToken)
			f.markRead(t, december(16))
			after := f.review(t, testToken)
			wantIDs(t, "items to review", keys(after.Items), id)
			if !bytes.Equal(before.raw, after.raw) || after.LastReviewAt == nil {
				t.Errorf("the review changed:\n%s\n%s", before.raw, after.raw)
			}
		})
	})
}

// otherEdition adds to the second user an edition of date, made at 05:05 in Paris on 16 December
// 2026, whose every text holds word.
func (f fixture) otherEdition(t *testing.T, date, word string) {
	t.Helper()
	storetest.AddEdition(t, f.store, f.otherID, store.Edition{Date: date, MadeAt: dec16(5, 5), Stories: []store.EditionStory{storyHolding(word)}})
}

// wantOtherUnread checks that the second user still reads their edition of date, with word, not
// marked read.
func (f fixture) wantOtherUnread(t *testing.T, date, word string) {
	t.Helper()
	body, raw := wantBody[editionBody](t, f.get(t, editionPath(date), otherToken), "Edition")
	if body.ReadAt != nil || !bytes.Contains(raw, []byte(word)) {
		t.Errorf("the second user reads %s, want their edition with %q, not read", raw, word)
	}
}

func TestEditionsOfAnotherUser(t *testing.T) {
	t.Parallel()
	t.Run("The editions of another user are out of reach", func(t *testing.T) {
		t.Run("Two users have their own edition of the same day", func(t *testing.T) {
			const own, others = "zibeline", "belette"
			day := december(16)
			f := newFixture(t)
			// The second user's first: a query by the date alone would find it before the owner's.
			f.otherEdition(t, day, others)
			f.madeEdition(t, day, storyHolding(own))
			f.clock.Set(dec16(7, 12))

			heads, list := f.editions(t)
			wantDays(t, heads, 16)
			_, read := wantBody[editionBody](t, f.get(t, editionPath(day), testToken), "Edition")
			_, marked := wantBody[editionHead](t, f.putRead(t, day), "EditionHead")
			for what, raw := range map[string][]byte{"the list": list, "the edition": read, "the mark": marked} {
				if bytes.Contains(raw, []byte(others)) {
					t.Errorf("%s holds the word of the second user: %s", what, raw)
				}
			}
			if !bytes.Contains(read, []byte(own)) {
				t.Errorf("the edition does not hold the word of its owner: %s", read)
			}
			f.wantOtherUnread(t, day, others)
		})

		t.Run("A day that only another user has answers 404", func(t *testing.T) {
			const others = "belette"
			day := december(16)
			f := newFixture(t)
			f.otherEdition(t, day, others)
			f.clock.Set(dec16(7, 12))
			for what, resp := range map[string]*http.Response{"the edition": f.get(t, editionPath(day), testToken), "the mark": f.putRead(t, day)} {
				if problem := assertProblem(t, resp, http.StatusNotFound); problem.Type != "about:blank" {
					t.Errorf("%s: problem = %+v, want about:blank", what, problem)
				}
			}
			heads, _ := f.editions(t)
			wantDays(t, heads)
			f.wantOtherUnread(t, day, others)
		})
	})
}

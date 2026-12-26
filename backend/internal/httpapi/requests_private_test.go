package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"maps"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// What leaves the NAS for the requests of a capture note, and the mandatory tests of RG-12 for them
// (capture-note design D14, D18, D20): from the capture to an AI service that keeps every byte, the
// extraction worker, the pass and SQLite being real. One subtest per scenario of
// openspec/changes/capture-note/specs/note-requests, named after it. Every name, text and address is invented.

// requesting is a fixture whose follow-up answers the requests of the notes, compares the fiches and
// searches the web for them alone: a question of a content would search too.
type requesting struct{ *searching }

const (
	foundPrice = "Une réponse trouvée, wombatphrase."
	// tableCost is the cost of an answer of sets, at 1 and 5 dollars per million.
	tableCost = 0.0035
)

func newRequesting(t *testing.T, configure ...func(*analysis.PassConfig)) *requesting {
	t.Helper()
	asked, err := prompt.LoadAsked()
	if err != nil {
		t.Fatal(err)
	}
	compare, err := prompt.LoadCompare()
	if err != nil {
		t.Fatal(err)
	}
	f := &requesting{newSearching(t, append([]func(*analysis.PassConfig){func(cfg *analysis.PassConfig) {
		cfg.Asked, cfg.Compare, cfg.Web = &asked, &compare, nil
	}}, configure...)...)}
	f.finds(foundPrice)
	f.sets(t, [3]string{"Usage", "Une astuce", "Une astuce"})
	return f
}

// sets makes the service answer rows to every requested comparison, for 3,000 input and 100 output tokens.
func (f *requesting) sets(t *testing.T, rows ...[3]string) {
	t.Helper()
	input, err := json.Marshal(map[string]any{"comparable": len(rows) > 0, "rows": storetest.Compared("", rows...).Rows})
	if err != nil {
		t.Fatal(err)
	}
	f.tables.ScriptMessages(analysistest.Answered(analysis.Result{
		StopReason: "tool_use", ToolCalls: []analysis.ToolCall{{Name: prompt.CompareFiches, Input: input}}, Usage: analysis.Usage{Input: 3000, Output: 100},
	}))
}

// priceOf is the search that the analysis of c draws from its note.
func priceOf(c content) string { return "Quel est le prix de " + c.word + "demande ?" }

// noteOf is a note whose words are those of c, « note » apart, and that asks ask.
func noteOf(c content, ask string) string { return "Pour plus tard, " + c.word + "note. " + ask }

const asksBoth = "Cherche le prix. Compare avec Parlotte."

// asksAs captures c, gives it a note that asks ask, and analyses it.
func (f *requesting) asksAs(t *testing.T, c content, ask string) string {
	t.Helper()
	id := f.captured(t, c)[0]
	f.patchOK(t, id, members{"user_note": noteOf(c, ask)}.json(t))
	f.askedAgain(t, id, c)
	return id
}

// askedAgain analyses id, the service answering c and what its note asks, and annotates it.
func (f *requesting) askedAgain(t *testing.T, id string, c content) {
	t.Helper()
	f.clock.Advance(time.Minute)
	answer := f.answerOf(t, c)
	var input map[string]any
	if err := json.Unmarshal(answer.ToolCalls[0].Input, &input); err != nil {
		t.Fatal(err)
	}
	note := strings.ToLower(*f.storedItem(t, f.userID, id).UserNote)
	if strings.Contains(note, "cherche") {
		input["note_search"] = priceOf(c)
	}
	if strings.Contains(note, "compare") {
		input["note_compare"] = "Parlotte"
	}
	raw, err := json.Marshal(input)
	if err != nil {
		t.Fatal(err)
	}
	answer.ToolCalls[0].Input = raw
	f.service.analysis = answer
	if _, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK); item["title"] != "Un essai, "+c.word+"titre" {
		t.Fatalf("analysis of %s: %v, %v\n%s", id, item["status"], item["title"], f.logs)
	}
	f.patchOK(t, id, members{"annotations": "En marge, " + c.word + "marge"}.json(t))
}

// requested runs a follow-up and checks how many requested searches and comparisons left since the start.
func (f *requesting) requested(t *testing.T, searches, tables int) {
	t.Helper()
	f.clock.Advance(time.Minute)
	if err := f.pass.Follow(t.Context()); err != nil {
		t.Fatalf("Follow: %v", err)
	}
	if got := [2]int{f.searches.Messages(), f.tables.Messages()}; got != [2]int{searches, tables} {
		t.Fatalf("%d searches and %d comparisons left, want %d and %d\n%s", got[0], got[1], searches, tables, f.logs)
	}
}

// wantStates checks the requests of the item id, each as « kind state », with the item that a comparison
// holds.
func (f *requesting) wantStates(t *testing.T, id string, want ...string) {
	t.Helper()
	var got []string
	for _, r := range f.storedItem(t, f.userID, id).Requests {
		state := r.Kind + " " + r.State
		if r.Answer != nil {
			for _, fiche := range r.Answer.Compared {
				state += " " + fiche.ItemID
			}
		}
		got = append(got, state)
	}
	if !slices.Equal(got, want) {
		t.Errorf("requests of %s = %q, want %q", id, got, want)
	}
}

// wantTableCosts checks what each requested comparison that left cost.
func (f *requesting) wantTableCosts(t *testing.T, want ...float64) {
	t.Helper()
	var got []float64
	for _, call := range storetest.ComparisonCalls(t, f.dbPath, f.userID) {
		if call.Asked {
			got = append(got, call.CostUSD)
		}
	}
	if !slices.Equal(got, want) {
		t.Errorf("costs of the requested comparisons = %v, want %v", got, want)
	}
}

// wantNothingOf checks that no answer of the database holds a word that the fake service answered.
func (f *requesting) wantNothingOf(t *testing.T, id string) {
	t.Helper()
	for _, r := range storetest.Requests(t, f.dbPath, f.userID, id) {
		if !r.AnsweredAt.IsZero() || len(r.Sentences) > 0 || len(r.Compared) > 0 {
			t.Errorf("request %+v, want no answer", r)
		}
	}
	if got := storetest.Web(t, f.dbPath, f.userID, id); got.Text != "" {
		t.Errorf("web_text %q, want nothing of the answer", got.Text)
	}
}

var (
	asker    = content{"albatros", []string{}}
	parlotte = content{"belette", []string{"Parlotte"}}
)

func TestPrivateItemIsNeverSearchedOnRequest(t *testing.T) {
	t.Parallel()

	t.Run("a public item is searched, or this test proves nothing", func(t *testing.T) {
		f := newRequesting(t)
		id := f.asksAs(t, asker, "Cherche le prix.")
		f.requested(t, 1, 0)
		for _, word := range []string{"albatrostitre", "albatrosfiche", "albatrosdemande"} {
			if !bytes.Contains(f.searches.MessageBodies()[0], []byte(word)) {
				t.Errorf("the requested search does not hold %q", word)
			}
		}
		f.wantStates(t, id, "web answered")
		f.wantCosts(t, foundCost)
	})

	t.Run("A private item asks nothing", func(t *testing.T) {
		f := newRequesting(t)
		f.analysedAll(t, parlotte)
		id := f.captured(t, asker)[0]
		f.patchOK(t, id, members{"user_note": noteOf(asker, asksBoth), "is_private": true}.json(t))
		before := len(f.received())
		if f.nightCarries(t, id) {
			t.Fatal("the nightly batch carries a private item")
		}
		f.requested(t, 0, 0)
		if resp := f.analyzeNow(t, testToken, id); resp.StatusCode != http.StatusConflict {
			t.Errorf("« Analyser maintenant » of a private item: status %d, want 409", resp.StatusCode)
		}
		f.requested(t, 0, 0)
		if after := len(f.received()); after != before {
			t.Errorf("%d bodies received since, want none", after-before)
		}
		wantNoWord(t, f.received(), append(asker.words(), "albatrosdemande")...)
	})

	t.Run("An item made private before the follow-up asks nothing", func(t *testing.T) {
		for name, private := range map[string]func(t *testing.T, f *requesting, id string){
			"by a correction": func(t *testing.T, f *requesting, id string) { f.turnPrivate(t, id) },
			"by a second capture": func(t *testing.T, f *requesting, id string) {
				_, item := capturedItem(t, f.capture(t, testToken, members{"url": asker.url(), "is_private": true}.json(t)), http.StatusOK)
				assertMembers(t, item, map[string]any{"id": id, "is_private": true})
			},
		} {
			t.Run(name, func(t *testing.T) {
				f := newRequesting(t)
				f.analysedAll(t, parlotte)
				id := f.asksAs(t, asker, asksBoth)
				private(t, f, id)
				f.requested(t, 0, 0)
				f.wantStates(t, id)
			})
		}
	})

	// Two items ask: both are read, the oldest is searched first, and the other changes while this one is
	// answered. Its search was read and has not left.
	atTheLastMoment := func(t *testing.T, change func(t *testing.T, f *requesting, id string)) (f *requesting, id string) {
		t.Helper()
		f = newRequesting(t)
		first := f.asksAs(t, parlotte, "Cherche le prix.")
		id = f.asksAs(t, asker, "Cherche le prix.")
		f.searches.OnMessage(func(_ context.Context, n int) {
			if n == 0 {
				change(t, f, id)
			}
		})
		f.requested(t, 1, 0)
		wantNoWord(t, f.searches.MessageBodies(), append(asker.words(), "albatrosdemande")...)
		f.wantStates(t, first, "web answered")
		f.wantCosts(t, foundCost)
		return f, id
	}

	t.Run("An item made private at the last moment asks nothing", func(t *testing.T) {
		f, id := atTheLastMoment(t, func(t *testing.T, f *requesting, id string) { f.turnPrivate(t, id) })
		f.wantStates(t, id)
		f.patchOK(t, id, `{"is_private": false}`)
		f.requested(t, 1, 0)
	})

	t.Run("an item deleted at the last moment asks nothing", func(t *testing.T) {
		atTheLastMoment(t, func(t *testing.T, f *requesting, id string) { f.deleted(t, id) })
	})

	t.Run("A note changed at the last moment stops the requested search", func(t *testing.T) {
		f, id := atTheLastMoment(t, func(t *testing.T, f *requesting, id string) {
			f.patchOK(t, id, members{"user_note": "Pour albatrosfiche et zorglub. Cherche le prix."}.json(t))
		})
		f.wantStates(t, id, "web waiting")
		f.requested(t, 2, 0)
		wantNoWord(t, f.searches.MessageBodies()[1:], "zorglub", "albatrosfiche")
		f.wantStates(t, id, "web answered")

		f, id = atTheLastMoment(t, func(t *testing.T, f *requesting, id string) {
			f.patchOK(t, id, members{"user_note": "Pour plus tard."}.json(t))
		})
		f.wantStates(t, id)
		f.requested(t, 1, 0)
	})

	t.Run("An item made private while the AI service answers gets nothing", func(t *testing.T) {
		for name, back := range map[string]bool{"private": false, "private, then public again": true} {
			t.Run(name, func(t *testing.T) {
				f := newRequesting(t)
				id := f.asksAs(t, asker, "Cherche le prix.")
				f.searches.OnMessage(func(context.Context, int) {
					f.turnPrivate(t, id)
					if back {
						f.patchOK(t, id, `{"is_private": false}`)
					}
				})
				f.requested(t, 1, 0)
				f.wantStates(t, id)
				f.wantNothingOf(t, id)
				f.wantCosts(t, foundCost)
				f.requested(t, 1, 0)
			})
		}
	})
}

func TestPrivateItemIsNeverComparedOnRequest(t *testing.T) {
	t.Parallel()

	t.Run("two public items are compared, or this test proves nothing", func(t *testing.T) {
		f := newRequesting(t)
		other := f.analysedAll(t, parlotte)[0]
		id := f.asksAs(t, asker, "Compare avec Parlotte.")
		f.requested(t, 0, 1)
		for _, word := range slices.Concat(asker.words()[:2], parlotte.words()[:2]) {
			if !bytes.Contains(f.tables.MessageBodies()[0], []byte(word)) {
				t.Errorf("the requested comparison does not hold %q", word)
			}
		}
		f.wantStates(t, id, "compare answered "+other)
	})

	t.Run("A private fiche is never compared", func(t *testing.T) {
		f := newRequesting(t)
		other := f.analysedAll(t, parlotte)[0]
		id := f.asksAs(t, asker, "Compare avec Parlotte.")
		f.turnPrivate(t, other)
		before := len(f.received())
		f.requested(t, 0, 0)
		f.wantStates(t, id, "compare no_fiche")
		wantNoWord(t, f.received()[before:], parlotte.words()...)
	})

	// Three fiches of two items are read at once: the first comparison is answered while another item changes.
	// The second one was read and has not left.
	t.Run("either item made private once its comparison is built stops it", func(t *testing.T) {
		last := content{"civette", []string{"Parlotte"}} // captured last, compared first
		for name, tt := range map[string]struct {
			private int // 0, the fiche of the second comparison; 1, the item that asks
			want    []string
		}{
			"An item made private at the last moment asks nothing": {1, nil},
			"the other item": {0, []string{"compare answered"}},
		} {
			t.Run(name, func(t *testing.T) {
				f := newRequesting(t)
				others := f.analysedAll(t, parlotte, last)
				id := f.asksAs(t, asker, "Compare avec Parlotte.")
				f.tables.OnMessage(func(context.Context, int) { f.turnPrivate(t, []string{others[0], id}[tt.private]) })
				f.requested(t, 0, 1)
				wantNoWord(t, f.tables.MessageBodies(), parlotte.words()...)
				if len(tt.want) > 0 {
					tt.want[0] += " " + others[1]
				}
				f.wantStates(t, id, tt.want...)
				f.wantTableCosts(t, tableCost)
			})
		}
	})

	t.Run("An item made private while the AI service answers gets nothing", func(t *testing.T) {
		for name, tt := range map[string]struct {
			other, back bool
			want        []string
		}{
			"the item that asks":                    {false, false, nil},
			"the item that asks, then public again": {false, true, nil},
			"the other one":                         {true, false, []string{"compare waiting"}},
			"the other one, then public again":      {true, true, []string{"compare waiting"}},
		} {
			t.Run(name, func(t *testing.T) {
				f := newRequesting(t)
				f.sets(t, [3]string{"Usage", "Une astuce, albatrosfiche", "Une astuce, belettefiche"})
				other := f.analysedAll(t, parlotte)[0]
				id := f.asksAs(t, asker, "Compare avec Parlotte.")
				f.tables.OnMessage(func(_ context.Context, n int) {
					private := id
					if tt.other {
						private = other
					}
					if n == 0 {
						f.turnPrivate(t, private)
						if tt.back {
							f.patchOK(t, private, `{"is_private": false}`)
						}
					}
				})
				f.requested(t, 0, 1)
				f.wantStates(t, id, tt.want...)
				f.wantNothingOf(t, id)
				f.wantTableCosts(t, tableCost)
				if tt.other && !tt.back {
					f.requested(t, 0, 1)
					f.wantStates(t, id, "compare no_fiche")
				}
			})
		}
	})

	t.Run("Making an item private cancels what waits and keeps what was answered", func(t *testing.T) {
		f := newRequesting(t)
		id := f.asksAs(t, asker, "Cherche le prix.")
		f.requested(t, 1, 0)
		f.analysedAll(t, parlotte)
		f.patchOK(t, id, members{"user_note": noteOf(asker, asksBoth)}.json(t))
		f.askedAgain(t, id, asker)
		f.wantStates(t, id, "web answered", "compare waiting")
		f.turnPrivate(t, id)
		f.patchOK(t, id, `{"is_private": false}`)
		f.requested(t, 1, 0)
		f.wantStates(t, id, "web answered")
	})
}

func TestOnlyTheRequestLeaves(t *testing.T) {
	t.Parallel()

	t.Run("The rest of the note stays home", func(t *testing.T) {
		f := newRequesting(t)
		c := content{"nino", []string{}} // its title and a line of its fiche hold « nino… »
		id := f.captured(t, c)[0]
		f.patchOK(t, id, members{"user_note": "Pour l'anniversaire de ninofiche, cherche s'il y a mieux en 2026"}.json(t))
		f.askedAgain(t, id, c)
		f.requested(t, 1, 0)
		sent := f.searches.MessageBodies()
		wantNoWord(t, sent, "ninofiche", "anniversaire")
		if !bytes.Contains(sent[0], []byte(priceOf(c))) || !bytes.Contains(sent[0], []byte("puis lire.")) {
			t.Errorf("the search lacks its question, or the other line of the fiche:\n%s", sent[0])
		}
		f.wantStates(t, id, "web answered")
	})

	t.Run("Nothing else of the item leaves for a requested search", func(t *testing.T) {
		asked, err := prompt.LoadAsked()
		if err != nil {
			t.Fatal(err)
		}
		f := newRequesting(t)
		other := f.analysedAll(t, parlotte)[0]
		id := f.asksAs(t, asker, asksBoth)
		storetest.SetNoteTexts(t, f.dbPath, f.userID, id, "le zanzibar", "Tu as vu le pangolin.")
		f.requested(t, 1, 1)
		sent := f.searches.MessageBodies()
		wantNoWord(t, sent, slices.Concat(asker.words()[2:], parlotte.words(), []string{
			"Parlotte", "zanzibar", "pangolin", "plus tard", "Cherche le prix", id, other, f.userID, "blog.example.com", "Dev",
		})...)
		var body struct {
			System   []struct{ Text string }
			Messages []struct{ Content []struct{ Text string } }
		}
		if err := json.Unmarshal(sent[0], &body); err != nil || len(body.System) != 1 || len(body.Messages) != 1 || len(body.Messages[0].Content) != 1 {
			t.Fatalf("body %s, %v; want one message of one text", sent[0], err)
		}
		object, final, _ := strings.Cut(body.Messages[0].Content[0].Text, "\n\n")
		var members map[string]string
		if err := json.Unmarshal([]byte(object), &members); err != nil {
			t.Fatal(err)
		}
		if got := slices.Sorted(maps.Keys(members)); !slices.Equal(got, []string{"date", "fiche", "question", "titre"}) {
			t.Errorf("members %q", got)
		}
		if final != asked.Final || body.System[0].Text != asked.Fixed {
			t.Errorf("the text around the item is not the one of the prompt:\n%s", sent[0])
		}
	})

	t.Run("The note and the rest of the two items do not leave", func(t *testing.T) {
		compare, err := prompt.LoadCompare()
		if err != nil {
			t.Fatal(err)
		}
		f := newRequesting(t)
		other := f.analysedAll(t, parlotte)[0]
		id := f.asksAs(t, asker, asksBoth)
		storetest.SetNoteTexts(t, f.dbPath, f.userID, id, "le zanzibar", "Tu as vu le pangolin.")
		storetest.SetNoteTexts(t, f.dbPath, f.userID, other, "le quokka", "Tu as vu le kangourou.")
		f.requested(t, 1, 1)
		sent := f.tables.MessageBodies()
		// « Parlotte » is the subject of the other item: only its own fiche could say it.
		wantNoWord(t, sent, slices.Concat(asker.words()[2:], parlotte.words()[2:], []string{
			"Parlotte", "zanzibar", "pangolin", "quokka", "kangourou", "plus tard", "albatrosdemande", id, other, f.userID, "example.com", "Dev", "2026",
		})...)
		var body struct {
			System     []struct{ Text string }
			Tools      []struct{ Name string }
			ToolChoice struct{ Type, Name string } `json:"tool_choice"`
			Messages   []struct{ Content []struct{ Text string } }
		}
		if err := json.Unmarshal(sent[0], &body); err != nil || len(body.System) != 1 || len(body.Messages) != 1 || len(body.Messages[0].Content) != 1 {
			t.Fatalf("body %s, %v; want one message of one text", sent[0], err)
		}
		if len(body.Tools) != 1 || body.Tools[0].Name != prompt.CompareFiches || body.ToolChoice.Type != "tool" || body.ToolChoice.Name != prompt.CompareFiches {
			t.Errorf("tools %+v, choice %+v; want the one of the answer, forced", body.Tools, body.ToolChoice)
		}
		var fiches map[string]map[string]string
		if err := json.Unmarshal([]byte(body.Messages[0].Content[0].Text), &fiches); err != nil {
			t.Fatalf("the message is not two fiches alone: %v", err)
		}
		if len(fiches) != 2 || len(fiches["ici"]) != 2 || len(fiches["autre"]) != 2 ||
			!strings.Contains(fiches["ici"]["titre"], "albatrostitre") || !strings.Contains(fiches["autre"]["texte"], "belettefiche") || body.System[0].Text != compare.Fixed {
			t.Errorf("fiches %v, want « ici » the item that asks and « autre » the other, with the prompt alone", fiches)
		}
	})

	t.Run("nothing leaves for another user's request, nor with another user's fiche", func(t *testing.T) {
		f := newRequesting(t)
		theirs := f.fixture
		theirs.userID = f.otherID
		theirItem := theirs.analysedLink(t, "leur-parlotte", "parlotte")
		id := f.asksAs(t, asker, "Compare avec Parlotte.")
		f.requested(t, 0, 0)
		f.wantStates(t, id, "compare no_fiche")
		if requests := storetest.Requests(t, f.dbPath, f.otherID, theirItem); len(requests) != 0 {
			t.Errorf("requests of the other user %+v, want none", requests)
		}
	})
}

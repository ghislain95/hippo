package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"maps"
	"math"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// What leaves the NAS to search the web about an item, and the mandatory test of RG-12 for it
// (web-supplement design D5, D6): from the capture to an AI service that keeps every byte, the extraction
// worker, the pass and SQLite being real. One subtest per scenario of
// openspec/changes/web-supplement/specs/web-supplement, named after it. Every name, text and address is
// invented.

// searching is a fixture whose follow-up compares the fiches and searches the web.
type searching struct{ *comparing }

// foundCost is the cost of an answer of finds, at 1 and 5 dollars per million.
const foundCost = 0.031

func newSearching(t *testing.T, configure ...func(*analysis.PassConfig)) *searching {
	t.Helper()
	f := &searching{newComparing(t, append([]func(*analysis.PassConfig){func(cfg *analysis.PassConfig) {
		web, err := prompt.LoadWeb()
		if err != nil {
			t.Fatal(err)
		}
		cfg.Web, cfg.BudgetUSD = &web, 7
	}}, configure...)...)}
	f.finds(foundSentence)
	return f
}

// finds makes the service answer sentence, which cites a page.
func (f *searching) finds(sentence string) {
	f.searches.ScriptMessages(analysistest.Answered(analysis.Result{
		StopReason: "end_turn", Usage: analysis.Usage{Input: 15_000, Output: 1_200, WebSearches: 1},
		Blocks: []analysis.TextBlock{{Text: sentence, Citations: []analysis.Citation{
			{URL: "https://tatoupage.example/reponse", PageTitle: "tatoutitre", CitedText: "tatoupassage"},
		}}},
	}))
}

// asks is the question that the analysis of c leaves.
func asks(c content) string { return "Quelle est la licence de " + c.word + "question ?" }

// leaving are the words of c that a web search holds.
func leaving(c content) []string {
	return []string{c.word + "titre", c.word + "fiche", c.word + "question"}
}

// analysedAs analyses id now, the service answering c and its question, and annotates it.
func (f *searching) analysedAs(t *testing.T, id string, c content) {
	t.Helper()
	f.clock.Advance(time.Minute)
	answer := f.answerOf(t, c)
	var input map[string]any
	if err := json.Unmarshal(answer.ToolCalls[0].Input, &input); err != nil {
		t.Fatal(err)
	}
	input["web_question"] = asks(c)
	raw, err := json.Marshal(input)
	if err != nil {
		t.Fatal(err)
	}
	answer.ToolCalls[0].Input = raw
	f.service.analysis = answer
	_, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
	if got := storetest.WebQuestion(t, f.dbPath, f.userID, id); item["title"] != "Un essai, "+c.word+"titre" || got == nil || *got != asks(c) {
		t.Fatalf("analysis of %s: %v, %v, question %v\n%s", id, item["status"], item["title"], got, f.logs)
	}
	f.patchOK(t, id, members{"annotations": "En marge, " + c.word + "marge"}.json(t))
}

// analysedAll captures and analyses contents, in order.
func (f *searching) analysedAll(t *testing.T, contents ...content) []string {
	t.Helper()
	ids := f.captured(t, contents...)
	for i, id := range ids {
		f.analysedAs(t, id, contents[i])
	}
	return ids
}

// searched runs a follow-up and checks the number of web searches that have left since the start.
func (f *searching) searched(t *testing.T, searches int) {
	t.Helper()
	f.clock.Advance(time.Minute)
	if err := f.pass.Follow(t.Context()); err != nil {
		t.Fatalf("Follow: %v", err)
	}
	if got := f.searches.Messages(); got != searches {
		t.Fatalf("%d web searches left, want %d\n%s", got, searches, f.logs)
	}
}

func (f *searching) wantSupplement(t *testing.T, id string, sentences ...string) {
	t.Helper()
	if got := f.supplementOf(t, testToken, id).texts(); !slices.Equal(got, sentences) {
		t.Errorf("supplement of %s = %q, want %q", id, got, sentences)
	}
}

// wantCosts checks what each web search of the owner is counted for.
func (f *searching) wantCosts(t *testing.T, costs ...float64) {
	t.Helper()
	var got []float64
	for _, call := range storetest.WebCalls(t, f.dbPath, f.userID) {
		got = append(got, call.CostUSD)
	}
	if !slices.EqualFunc(got, costs, func(a, b float64) bool { return math.Abs(a-b) < 1e-9 }) {
		t.Errorf("web searches cost %v, want %v", got, costs)
	}
}

const foundSentence = "Une réponse trouvée, pangolinphrase."

// unread is a link of the owner at address, extracted as ex, made to hold an analysis and a question in the
// database.
func (f *searching) unread(t *testing.T, address string, ex store.Extraction) {
	t.Helper()
	item, _, err := f.store.CaptureItem(t.Context(), f.userID, linkTo(address), nil)
	if err != nil {
		t.Fatal(err)
	}
	if written, err := f.store.WriteExtraction(t.Context(), f.userID, item.ID, ex); err != nil || !written {
		t.Fatalf("WriteExtraction = %t, %v", written, err)
	}
	if !ex.LinkOnly { // the table keeps a link alone from ever being analysed
		now := f.clock.Now()
		storetest.SetAnalysisState(t, f.dbPath, f.userID, item.ID, "analyzed", &now, 0)
	}
	storetest.SetWebQuestion(t, f.dbPath, f.userID, item.ID, "Quelle est la licence d'Orane ?")
}

func TestPrivateItemIsNeverSearched(t *testing.T) {
	t.Parallel()
	first, second := content{"albatros", []string{}}, content{"belette", []string{}}

	t.Run("a public item is searched, or this test proves nothing", func(t *testing.T) {
		f := newSearching(t)
		ids := f.analysedAll(t, first)
		f.searched(t, 1)
		for _, word := range leaving(first) {
			if !bytes.Contains(f.searches.MessageBodies()[0], []byte(word)) {
				t.Errorf("the web search does not hold %q", word)
			}
		}
		f.wantSupplement(t, ids[0], foundSentence)
		f.wantCosts(t, foundCost)
	})

	t.Run("A private item with a question is not searched", func(t *testing.T) {
		for name, private := range map[string]func(t *testing.T, f *searching, id string){
			"by a correction": func(t *testing.T, f *searching, id string) { f.turnPrivate(t, id) },
			"by a second capture": func(t *testing.T, f *searching, id string) {
				_, item := capturedItem(t, f.capture(t, testToken, members{"url": first.url(), "is_private": true}.json(t)), http.StatusOK)
				assertMembers(t, item, map[string]any{"id": id, "is_private": true})
			},
		} {
			t.Run(name, func(t *testing.T) {
				f := newSearching(t)
				ids := f.analysedAll(t, first)
				private(t, f, ids[0])
				f.searched(t, 0)
				wantNoWord(t, f.searches.MessageBodies(), first.words()...)
				f.wantSupplement(t, ids[0])
				f.wantCosts(t)
			})
		}
	})

	// Two items wait: both are read, the one analysed last is searched first, and the other changes while
	// this one is answered. Its search was prepared and has not left.
	atTheLastMoment := func(t *testing.T, change func(t *testing.T, f *searching, id string)) (f *searching, id string) {
		t.Helper()
		f = newSearching(t)
		ids := f.analysedAll(t, first, second)
		f.searches.OnMessage(func(_ context.Context, n int) {
			if n == 0 {
				change(t, f, ids[0])
			}
		})
		f.searched(t, 1)
		wantNoWord(t, f.searches.MessageBodies(), first.words()...)
		f.wantSupplement(t, ids[1], foundSentence)
		f.wantCosts(t, foundCost)
		return f, ids[0]
	}

	t.Run("An item made private at the last moment is not searched", func(t *testing.T) {
		f, id := atTheLastMoment(t, func(t *testing.T, f *searching, id string) { f.turnPrivate(t, id) })
		f.wantSupplement(t, id)
	})

	t.Run("an item deleted at the last moment is not searched", func(t *testing.T) {
		atTheLastMoment(t, func(t *testing.T, f *searching, id string) { f.deleted(t, id) })
	})

	t.Run("A note changed at the last moment stops the search", func(t *testing.T) {
		// The note is written by SQL: a correction of it takes the question away too (RG-34).
		f, id := atTheLastMoment(t, func(t *testing.T, f *searching, id string) {
			storetest.SetCaptureNote(t, f.dbPath, f.userID, id, "Pour albatrosfiche et zorglub")
		})
		f.searched(t, 2)
		wantNoWord(t, f.searches.MessageBodies()[1:], "zorglub", "albatrosfiche")
		if !bytes.Contains(f.searches.MessageBodies()[1], []byte(asks(first))) {
			t.Error("the item was not prepared again with its new note")
		}
		f.wantSupplement(t, id, foundSentence)
	})

	t.Run("a note corrected at the last moment takes the question away", func(t *testing.T) {
		f, id := atTheLastMoment(t, func(t *testing.T, f *searching, id string) {
			f.patchOK(t, id, members{"user_note": "Pour zorglub"}.json(t))
		})
		f.searched(t, 1)
		f.wantSupplement(t, id)
	})

	t.Run("An item made private during its search gets nothing", func(t *testing.T) {
		f := newSearching(t)
		ids := f.analysedAll(t, first)
		f.searches.OnMessage(func(context.Context, int) { f.turnPrivate(t, ids[0]) })
		f.searched(t, 1)
		f.wantSupplement(t, ids[0])
		if got := storetest.Web(t, f.dbPath, f.userID, ids[0]); got.Supplement != "" || got.Text != "" || got.Model != "" {
			t.Errorf("columns %+v, want nothing of the answer", got)
		}
		f.wantCosts(t, foundCost)
		f.searched(t, 1)
	})

	t.Run("An item public again is searched", func(t *testing.T) {
		f := newSearching(t)
		ids := f.analysedAll(t, first)
		f.turnPrivate(t, ids[0])
		f.searched(t, 0)
		f.patchOK(t, ids[0], `{"is_private": false}`)
		f.searched(t, 1)
		f.wantSupplement(t, ids[0], foundSentence)
	})

	t.Run("An item that becomes private keeps the supplement it has", func(t *testing.T) {
		f := newSearching(t)
		ids := f.analysedAll(t, first)
		f.searched(t, 1)
		f.turnPrivate(t, ids[0])
		f.searched(t, 1)
		f.wantSupplement(t, ids[0], foundSentence)
	})

	t.Run("A note, an image and a link kept alone are not searched", func(t *testing.T) {
		for _, kind := range []string{"note", "image"} {
			t.Run("of kind "+kind, func(t *testing.T) {
				f := newSearching(t)
				storetest.SetKind(t, f.dbPath, f.userID, f.analysedAll(t, first)[0], kind)
				f.searched(t, 0)
			})
		}
		t.Run("a link kept alone", func(t *testing.T) {
			f := newSearching(t)
			f.unread(t, "https://blog.example.com/seul", store.Extraction{Mode: "fallback", LinkOnly: true, Title: ptrTo("Orane")})
			f.searched(t, 0)
		})
	})

	t.Run("A link whose content could not be read is not searched", func(t *testing.T) {
		f := newSearching(t)
		f.unread(t, "http://192.168.1.10/orane", store.Extraction{Mode: "none"})
		f.searched(t, 0)
	})
}

func TestOnlyTheQuestionAndTheFicheLeave(t *testing.T) {
	t.Parallel()
	first, second := content{"albatros", []string{"Orane"}}, content{"belette", []string{"Orane"}}

	t.Run("The rest of the item does not leave", func(t *testing.T) {
		f := newSearching(t)
		ids := f.analysedAll(t, first)
		f.searched(t, 1)
		sent := f.searches.MessageBodies()
		wantNoWord(t, sent, first.words()[2:]...)
		wantNoWord(t, sent, ids[0], f.userID, "blog.example.com", "Dev")
	})

	t.Run("the message is the date, the title, the question, the fiche, then the constant text of the prompt", func(t *testing.T) {
		web, err := prompt.LoadWeb()
		if err != nil {
			t.Fatal(err)
		}
		f := newSearching(t)
		f.analysedAll(t, first, second)
		f.searched(t, 2)
		for _, raw := range f.searches.MessageBodies() {
			var body struct {
				System   []struct{ Text string }
				Messages []struct{ Content []struct{ Text string } }
			}
			if err := json.Unmarshal(raw, &body); err != nil || len(body.System) != 1 || len(body.Messages) != 1 || len(body.Messages[0].Content) != 1 {
				t.Fatalf("body %s, %v; want one message of one text", raw, err)
			}
			object, final, _ := strings.Cut(body.Messages[0].Content[0].Text, "\n\n")
			var asked map[string]string
			if err := json.Unmarshal([]byte(object), &asked); err != nil {
				t.Fatal(err)
			}
			if got := slices.Sorted(maps.Keys(asked)); !slices.Equal(got, []string{"date", "fiche", "question", "titre"}) {
				t.Errorf("members %q", got)
			}
			if final != web.Final || body.System[0].Text != web.Fixed {
				t.Errorf("the text around the item is not the one of the prompt:\n%s", raw)
			}
		}
	})

	t.Run("A supplement never leaves", func(t *testing.T) {
		f := newSearching(t)
		f.links(t, addsNothingCited)
		id := f.analysedAll(t, first)[0]
		f.searched(t, 1)
		f.wantSupplement(t, id, foundSentence)

		f.clock.Advance(31 * 24 * time.Hour)
		again := content{"albatrosbis", first.subjects}
		f.analysedAs(t, id, again)
		f.analysedAll(t, second)
		f.searched(t, 3)
		if f.comparisons.Messages() != 1 {
			t.Fatalf("%d comparisons, want one: the test proves nothing", f.comparisons.Messages())
		}
		f.wantSupplement(t, id, foundSentence)
		wantNoWord(t, f.received(), "pangolin", "tatou")
	})

	t.Run("A line of the fiche that repeats the note stays home", func(t *testing.T) {
		f := newSearching(t)
		id := f.captured(t, first)[0]
		storetest.SetCaptureNote(t, f.dbPath, f.userID, id, "Pour albatrosfiche")
		f.analysedAs(t, id, first)
		f.searched(t, 1)
		sent := f.searches.MessageBodies()
		wantNoWord(t, sent, "albatrosfiche")
		if !bytes.Contains(sent[0], []byte("puis lire.")) || !bytes.Contains(sent[0], []byte("albatrostitre")) {
			t.Errorf("the web search lacks the other line of the fiche, or its title:\n%s", sent[0])
		}
	})

	// openspec/changes/capture-note/specs/web-supplement.
	t.Run("The two texts of the note do not leave for the web", func(t *testing.T) {
		f := newSearching(t)
		id := f.analysedAll(t, first)[0]
		storetest.SetNoteTexts(t, f.dbPath, f.userID, id, "le zanzibar", "Tu as vu le pangolin.")
		f.searched(t, 1)
		sent := f.searches.MessageBodies()
		if !bytes.Contains(sent[0], []byte("albatrosquestion")) {
			t.Errorf("the search does not hold the question: the test proves nothing\n%s", sent[0])
		}
		wantNoWord(t, sent, "zanzibar", "pangolin")
	})

	t.Run("the search of one user holds nothing of another's", func(t *testing.T) {
		f := newSearching(t)
		f.analysedAll(t, first)
		theirs := f.extractedItem(t, f.otherID, linkTo("https://blog.example.com/ragondinurl"))
		storetest.SetWebQuestion(t, f.dbPath, f.otherID, theirs, "ragondinquestion ?")
		f.searched(t, 1)
		wantNoWord(t, f.received(), "ragondin")
		if calls := storetest.WebCalls(t, f.dbPath, f.otherID); len(calls) != 0 {
			t.Errorf("calls of the other user %+v, want none", calls)
		}
	})
}

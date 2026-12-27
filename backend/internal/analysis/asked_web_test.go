package analysis_test

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The requested searches of the follow-up (capture-note tasks 12.1, 12.3 and 12.5), one subtest per scenario
// of note-requests, named after it. What may leave of a private item is TestPrivateItemIsNeverSearchedOnRequest
// (internal/httpapi). Every name, figure, page and text is invented.

// askedPrompt has another fixed part than webPrompt: a body tells which search it is.
var askedPrompt = prompt.Web{Version: 5, Fixed: "Cherche ce que la note demande.", Final: webPrompt.Final}

// askingEnv is an env whose follow-ups answer the requests of the capture notes, with one pass, as between
// two restarts.
type askingEnv struct{ *webEnv }

func newAskingEnv(t *testing.T, configure ...func(*analysis.PassConfig)) *askingEnv {
	t.Helper()
	compare, err := prompt.LoadCompare()
	if err != nil {
		t.Fatal(err)
	}
	return &askingEnv{newWebEnv(t, append([]func(*analysis.PassConfig){func(cfg *analysis.PassConfig) {
		cfg.Asked, cfg.Compare = &askedPrompt, &compare
	}}, configure...)...)}
}

// analysed analyses the item id at once, by a service of its own whose answer is in: only the calls of the
// follow-ups are those of e.ai.
func (e *askingEnv) analysed(t *testing.T, id string, in input) {
	t.Helper()
	e.clock.Advance(time.Minute)
	cfg := e.cfg
	ai := analysistest.New(e.clock.Now)
	ai.ScriptMessages(analysistest.Answered(valid(t, id, in)))
	cfg.Analyzer = ai
	if item, err := newFollowPass(t, cfg).Analyze(t.Context(), e.userID, id); err != nil || item.Status != "analyzed" {
		t.Fatalf("Analyze = %s, %v; want the item analysed", item.Status, err)
	}
}

// tip is an answer whose fiche says text, on one line.
func (e *askingEnv) tip(t *testing.T, title, text string) input {
	t.Helper()
	return tipInput(e.categoryID(t, e.userID, "Dev")).with("title", title).
		with("fiche", map[string]any{"template": "tip", "tip": text, "steps": []any{}, "materials": []any{}, "warnings": []any{}})
}

// setNote gives the item id the capture note note, as the user does: a request asked in the same words stays.
func (e *askingEnv) setNote(ctx context.Context, t *testing.T, id, note string) {
	t.Helper()
	if _, err := e.st.EditItem(ctx, e.userID, id, store.ItemEdit{
		UserNote: store.Change[string]{Set: true, Value: &note}, StillAsks: factcheck.StillAsks,
	}); err != nil {
		t.Errorf("EditItem: %v", err)
	}
}

// noted captures a link whose note is note, a minute later: it waits for its analysis.
func (e *askingEnv) noted(t *testing.T, note string) string {
	t.Helper()
	e.clock.Advance(time.Minute)
	return e.link(t, e.userID, fmt.Sprintf("https://example.com/%d", e.clock.Now().UnixNano()), &note, source(fictorPage))
}

// asks is a link on Fictor whose note asks to search search.
func (e *askingEnv) asks(t *testing.T, note, search string) string {
	t.Helper()
	id := e.noted(t, note)
	e.analysed(t, id, e.tip(t, "Fictor en bref", "Fictor compile.").requesting(search, ""))
	return id
}

// wantRequest checks the state of the request of kind of the item id, and the sentences or the fiches of its
// answer, each fiche as « title: aspect | here | other; … », and returns it.
func (e *askingEnv) wantRequest(t *testing.T, id, kind, state string, answer ...string) store.NoteRequest {
	t.Helper()
	for _, r := range e.item(t, e.userID, id).Requests {
		if r.Kind != kind {
			continue
		}
		var got []string
		if r.Answer != nil {
			for _, sentence := range r.Answer.Sentences {
				got = append(got, sentence.Text)
			}
			for _, fiche := range r.Answer.Compared {
				rows := make([]string, len(fiche.Rows))
				for i, row := range fiche.Rows {
					rows[i] = row.Aspect + " | " + row.Here + " | " + row.Other
				}
				got = append(got, fiche.Title+": "+strings.Join(rows, "; "))
			}
		}
		if r.State != state || !slices.Equal(got, answer) {
			t.Errorf("the request %s is %s with %q, want %s with %q", kind, r.State, got, state, answer)
		}
		return r
	}
	t.Errorf("no request %s, want one %s", kind, state)
	return store.NoteRequest{}
}

func (e *askingEnv) wantNoRequest(t *testing.T, id string) {
	t.Helper()
	if requests := e.item(t, e.userID, id).Requests; len(requests) != 0 {
		t.Errorf("requests %+v, want none", requests)
	}
}

// searchedFor are the questions of the calls of the follow-ups, « ? » before that of a content.
func (e *askingEnv) searchedFor(t *testing.T) []string {
	t.Helper()
	var questions []string
	for _, body := range e.ai.MessageBodies() {
		sent, message := asked(t, analysis.WebRequest{Body: body})
		question := message["question"]
		if sent.System[0].Text != askedPrompt.Fixed {
			question = "? " + question
		}
		questions = append(questions, question)
	}
	return questions
}

func TestRequestedSearchFollowsTheAnalysis(t *testing.T) {
	t.Parallel()

	t.Run("The requests of a link and of an image are answered", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(answered("Fictor est gratuit."), answered("Fictor est libre."))
		link := e.asks(t, "Cherche le prix", searchPrice)
		image, _ := e.image(t, e.userID, imagetest.PNG(8, 8), "image/png", ptr("Cherche la licence"))
		e.analysed(t, image, e.tip(t, "Fictor", "Fictor compile.").requesting("Quelle est la licence de Fictor ?", ""))
		e.followed(t, time.Minute, 2)
		for id, want := range map[string][2]string{link: {searchPrice, "Fictor est gratuit."}, image: {"Quelle est la licence de Fictor ?", "Fictor est libre."}} {
			r := e.wantRequest(t, id, store.RequestWeb, store.RequestAnswered, want[1])
			if r.Answer == nil || r.Answer.Asked != want[0] || !r.Answer.AnsweredAt.Equal(e.clock.Now()) ||
				!slices.Equal(r.Answer.Sentences[0].Sources, []store.WebSource{{Site: "orane.example", URL: licencePage}}) {
				t.Errorf("answer %+v, want its question, its page and its date", r.Answer)
			}
		}
		e.wantSupplement(t, link)
		e.wantCosts(t, 0.0121, 0.0121)
		e.followed(t, time.Hour, 2)
	})

	t.Run("The search of a post of Reddit holds what its preview says", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(answered("Fictor est gratuit."))
		const question = "Quel est le prix du Fictor 4200 ?"
		id := e.post(t, e.userID, 1, ptr("Cherche le prix, c'est pour Nino"), imagetest.PNG(8, 8))
		e.analysed(t, id, e.tip(t, "Fictor 4200", "Fictor 4200 compile.\nNino compile aussi.").requesting(question, ""))
		e.followed(t, time.Minute, 1)
		e.wantRequest(t, id, store.RequestWeb, store.RequestAnswered, "Fictor est gratuit.")
		body := string(e.ai.MessageBodies()[0])
		if !strings.Contains(body, question) || strings.Contains(body, "Nino") {
			t.Errorf("the search sent %s, want its question, and nothing of the rest of the note", body)
		}
	})

	t.Run("A post of Reddit made private asks nothing, its preview included", func(t *testing.T) {
		e := newAskingEnv(t)
		e.analysedFiche(t, "Parlotte", "Parlotte discute.")
		id := e.post(t, e.userID, 1, ptr("Cherche le prix. Compare avec Parlotte."), imagetest.PNG(8, 8))
		e.analysed(t, id, e.tip(t, "Fictor", "Fictor compile.").requesting(searchPrice, "Parlotte"))
		e.wantRequest(t, id, store.RequestWeb, store.RequestWaiting)
		e.wantRequest(t, id, store.RequestCompare, store.RequestWaiting)
		if _, err := e.st.SetPrivate(t.Context(), e.userID, id, true); err != nil {
			t.Fatal(err)
		}
		e.followed(t, time.Minute, 0)
	})

	t.Run("a night and a model are kept with the answer", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(answered("Fictor est gratuit."))
		id := e.noted(t, "Cherche le prix")
		e.nightly(t, id, searchPrice, "")
		e.followed(t, time.Minute, 1)
		e.wantRequest(t, id, store.RequestWeb, store.RequestAnswered, "Fictor est gratuit.")
		if sent, _ := asked(t, analysis.WebRequest{Body: e.ai.MessageBodies()[0]}); sent.System[0].Text != askedPrompt.Fixed {
			t.Errorf("the search has the prompt %q, want its own", sent.System[0].Text)
		}
	})

	t.Run("A link that could not be read is not searched", func(t *testing.T) {
		e := newAskingEnv(t)
		e.analysedFiche(t, "Parlotte", "Parlotte discute.")
		note := noteAsks
		id := e.link(t, e.userID, "https://example.com/illisible", &note, store.Extraction{Mode: "none"})
		e.analysed(t, id, e.tip(t, "Fictor", "Fictor compile.").requesting(searchBetter, "Parlotte"))
		e.followed(t, time.Minute, 0)
		e.wantRequest(t, id, store.RequestWeb, store.RequestNotSent)
		e.wantRequest(t, id, store.RequestCompare, store.RequestNotSent)
	})

	t.Run("A question out of its form is not sent", func(t *testing.T) {
		e := newAskingEnv(t)
		var ids []string
		for _, question := range []string{strings.Repeat("prix ", 40) + "x", "Quel est le prix sur https://fictor.example ?", "Quel est le prix en 2027 ?"} {
			ids = append(ids, e.asks(t, "Cherche le prix", question))
		}
		e.followed(t, time.Minute, 0)
		for _, id := range ids {
			e.wantRequest(t, id, store.RequestWeb, store.RequestNotSent)
		}
	})

	t.Run("A request goes before the question of another item", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(answered("Fictor est gratuit."))
		older := e.noted(t, "Cherche le prix")
		content := e.asking(t, 1)[0]
		e.analysed(t, older, e.tip(t, "Fictor", "Fictor compile.").requesting(searchPrice, ""))
		e.ai.OnMessage(func(context.Context, int) { e.clock.Advance(31 * time.Second) }) // the time of one
		e.followed(t, time.Minute, 1)
		if got := e.searchedFor(t); !slices.Equal(got, []string{searchPrice}) {
			t.Errorf("searched %q, want the request", got)
		}
		e.wantRequest(t, older, store.RequestWeb, store.RequestAnswered, "Fictor est gratuit.")
		e.wantSupplement(t, content)
		e.followed(t, time.Minute, 2)
		if got := e.searchedFor(t)[1]; got != "? "+licenceQuestion {
			t.Errorf("then searched %q, want the question of the content", got)
		}
	})

	t.Run("the requests leave the oldest first", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(silent())
		e.asks(t, "Cherche le prix", searchPrice)
		e.asks(t, "Cherche la licence", "Quelle est la licence de Fictor ?")
		e.followed(t, time.Minute, 2)
		if got := e.searchedFor(t); !slices.Equal(got, []string{searchPrice, "Quelle est la licence de Fictor ?"}) {
			t.Errorf("searched %q", got)
		}
	})

	t.Run("Two lost answers end a request", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(analysistest.Answer{NoAnswer: true})
		id := e.asks(t, "Cherche le prix", searchPrice)
		for _, calls := range []int{1, 2, 2} {
			e.wantRequest(t, id, store.RequestWeb, store.RequestWaiting)
			e.followed(t, 6*time.Hour, calls)
		}
		e.wantRequest(t, id, store.RequestWeb, store.RequestNotSent)
		e.wantCosts(t, 0.033, 0.033)
	})

	t.Run("An outage leaves a request waiting", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(analysistest.Answered(analysis.Result{
			Kind: analysis.ResultSucceeded, StopReason: "end_turn", SearchErrors: []string{"unavailable"}, Usage: analysis.Usage{Input: 3_000, Output: 100},
		}), answered("Fictor est gratuit."), answered("Fictor est gratuit."), answered("Orane est libre."))
		ids := []string{e.asks(t, "Cherche le prix", searchPrice), e.asks(t, "Cherche le prix", searchPrice)}
		content := e.asking(t, 1)[0]
		e.followed(t, time.Minute, 1)
		e.followed(t, 6*time.Hour-time.Second, 1)
		for _, id := range ids {
			e.wantRequest(t, id, store.RequestWeb, store.RequestWaiting)
		}
		e.followed(t, time.Second, 4)
		for _, id := range ids {
			e.wantRequest(t, id, store.RequestWeb, store.RequestAnswered, "Fictor est gratuit.")
		}
		e.wantSupplement(t, content, "Orane est libre.")
	})

	t.Run("a note whose rest took a word of the question since does not send it", func(t *testing.T) {
		e := newAskingEnv(t)
		id := e.asks(t, "Cherche le prix.", "Quel est le prix de Fictor à Vessil ?")
		e.setNote(t.Context(), t, id, "On ira à Vessil avec Maud. Cherche le prix.")
		e.wantRequest(t, id, store.RequestWeb, store.RequestWaiting)
		e.followed(t, time.Minute, 0)
		e.wantRequest(t, id, store.RequestWeb, store.RequestNotSent)
	})

	t.Run("a stop during a search leaves its request waiting", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(answered("Fictor est gratuit."))
		started, release := e.ai.HoldMessages()
		id := e.asks(t, "Cherche le prix", searchPrice)
		ctx, stop := context.WithCancel(t.Context())
		done := make(chan error, 1)
		go func() { done <- e.pass.Follow(ctx) }()
		<-started
		stop()
		if err := <-done; !errors.Is(err, context.Canceled) {
			t.Fatalf("Follow = %v, want it stopped", err)
		}
		e.wantRequest(t, id, store.RequestWeb, store.RequestWaiting)
		release()
		e.followed(t, time.Minute, 2)
		e.wantRequest(t, id, store.RequestWeb, store.RequestAnswered, "Fictor est gratuit.")
	})

	t.Run("an answer that came is written although the backend stops", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(answered("Fictor est gratuit."))
		id := e.asks(t, "Cherche le prix", searchPrice)
		e.ai.OnMessage(func(context.Context, int) { e.pass.Abort() })
		e.followed(t, time.Minute, 1)
		e.wantRequest(t, id, store.RequestWeb, store.RequestAnswered, "Fictor est gratuit.")
	})

	t.Run("without its prompt no request is answered, and the contents are searched all the same", func(t *testing.T) {
		e := newAskingEnv(t, func(cfg *analysis.PassConfig) { cfg.Asked, cfg.Compare = nil, nil })
		e.ai.ScriptMessages(silent())
		id := e.asks(t, "Cherche le prix", searchPrice)
		e.asking(t, 1)
		e.followed(t, time.Minute, 1)
		e.wantRequest(t, id, store.RequestWeb, store.RequestWaiting)
	})

	t.Run("a prompt without version is refused at the start", func(t *testing.T) {
		e := newAskingEnv(t)
		for name, configure := range map[string]func(*analysis.PassConfig){
			"the search":     func(cfg *analysis.PassConfig) { cfg.Asked = &prompt.Web{Fixed: "x"} },
			"the comparison": func(cfg *analysis.PassConfig) { cfg.Compare = &prompt.Compare{Fixed: "x"} },
		} {
			cfg := e.cfg
			configure(&cfg)
			if _, err := analysis.NewPass(cfg); err == nil {
				t.Errorf("NewPass accepts an empty prompt of %s", name)
			}
		}
	})
}

func TestLimitsOfTheRequests(t *testing.T) {
	t.Parallel()

	t.Run("Ten searches of the day do not stop a request", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(answered("Fictor est gratuit."))
		id, content := e.asks(t, "Cherche le prix", searchPrice), e.asking(t, 1)[0]
		for range store.MaxWebSearchesPerDay {
			storetest.InsertWebCall(t, e.path, e.userID, "01JD0000000000000000000000", e.clock.Now().Add(-time.Hour), 0.01)
		}
		e.followed(t, time.Minute, 1)
		e.wantRequest(t, id, store.RequestWeb, store.RequestAnswered, "Fictor est gratuit.")
		e.wantSupplement(t, content)
	})

	t.Run("A request does not use the searches of the day", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(silent(), answered("Orane est libre."))
		e.asks(t, "Cherche le prix", searchPrice)
		e.followed(t, time.Minute, 1)
		content := e.asking(t, 1)[0]
		for range store.MaxWebSearchesPerDay - 1 {
			storetest.InsertWebCall(t, e.path, e.userID, "01JD0000000000000000000000", e.clock.Now().Add(-time.Hour), 0.01)
		}
		e.followed(t, time.Minute, 2)
		e.wantSupplement(t, content, "Orane est libre.")
	})

	t.Run("The cap of the web postpones a request", func(t *testing.T) {
		e := newAskingEnv(t)
		e.clock.Set(time.Date(2027, 1, 20, 9, 0, 0, 0, e.cfg.Location))
		e.analysedFiche(t, "Parlotte", "Parlotte discute.")
		id := e.noted(t, "Cherche le prix. Compare avec Parlotte.")
		e.analysed(t, id, e.tip(t, "Fictor", "Fictor compile.").requesting(searchPrice, "Parlotte"))
		storetest.InsertWebCall(t, e.path, e.userID, "01JD0000000000000000000000", e.clock.Now(), 2.99)
		e.ai.ScriptMessages(tableOf(t, [3]string{"Usage", "compile", "discute"}), answered("Fictor est gratuit."))
		e.followed(t, time.Minute, 1)
		e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Parlotte: Usage | compile | discute")
		postponed := e.wantRequest(t, id, store.RequestWeb, store.RequestPostponed)

		e.clock.Set(time.Date(2027, 1, 31, 23, 58, 0, 0, e.cfg.Location))
		seq := e.item(t, e.userID, id).ChangeSeq
		e.logs.Reset()
		e.followed(t, time.Minute, 1)
		if again := e.wantRequest(t, id, store.RequestWeb, store.RequestPostponed); !again.StateAt.Equal(postponed.StateAt) || e.item(t, e.userID, id).ChangeSeq != seq {
			t.Error("a postponed request was written twice in its month")
		}
		if strings.Contains(e.logs.String(), "web supplement") {
			t.Errorf("a request already postponed is logged again:\n%s", e.logs)
		}
		e.followed(t, time.Minute, 2) // 1 February in Paris, still January in UTC
		e.wantRequest(t, id, store.RequestWeb, store.RequestAnswered, "Fictor est gratuit.")
	})

	t.Run("the end of the budget postpones every request to search, and says it again the next month", func(t *testing.T) {
		e := newAskingEnv(t)
		ids := []string{e.asks(t, "Cherche le prix", searchPrice), e.asks(t, "Cherche le prix", searchPrice)}
		spend := func() {
			storetest.InsertComparisonCall(t, e.path, e.userID, e.clock.Now(), e.cfg.BudgetUSD-1.01)
		}
		spend()
		e.followed(t, time.Minute, 0)
		first := e.wantRequest(t, ids[0], store.RequestWeb, store.RequestPostponed)
		e.wantRequest(t, ids[1], store.RequestWeb, store.RequestPostponed)
		e.clock.Advance(31 * 24 * time.Hour)
		spend()
		e.followed(t, time.Minute, 0)
		if next := e.wantRequest(t, ids[0], store.RequestWeb, store.RequestPostponed); !next.StateAt.After(first.StateAt) {
			t.Error("the state of the request does not say the new month")
		}
	})
}

func TestRequestedSearchKeepsOnlyWhatCitesItsPage(t *testing.T) {
	t.Parallel()
	const page = "https://trivio.example/tarifs"

	t.Run("A sentence on another product is kept", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(analysistest.Answered(found(citing("Trivio est gratuit depuis mai 2026.", "Trivio devient gratuit en mai 2026", page))))
		id := e.asks(t, "Cherche s'il y a mieux en 2026.", searchBetter)
		e.followed(t, time.Minute, 1)
		r := e.wantRequest(t, id, store.RequestWeb, store.RequestAnswered, "Trivio est gratuit depuis mai 2026.")
		if r.Answer == nil || !slices.Equal(r.Answer.Sentences[0].Sources, []store.WebSource{{Site: "trivio.example", URL: page}}) {
			t.Errorf("answer %+v, want its page", r.Answer)
		}
	})

	t.Run("A requested sentence that its page does not prove is left out", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(analysistest.Answered(found(citing("Trivio coûte 9 € par mois.", "Trivio est un outil payant", page))))
		id := e.asks(t, "Cherche s'il y a mieux en 2026.", searchBetter)
		e.logs.Reset()
		e.followed(t, time.Minute, 1)
		e.wantRequest(t, id, store.RequestWeb, store.RequestNothing)
		wantMembers(t, e.webLine(t), map[string]any{"level": "INFO", "calls": 1.0, "requests_calls": 1.0, "requests_nothing": 1.0, analysis.WebInvented: 1.0, "requests_answered": nil})
	})

	t.Run("an answer that did not end by itself gives nothing", func(t *testing.T) {
		e := newAskingEnv(t)
		cut := found(citing("Fictor est gratuit.", "Fictor est gratuit", page))
		cut.StopReason = "max_tokens"
		e.ai.ScriptMessages(analysistest.Answered(cut))
		id := e.asks(t, "Cherche le prix", searchPrice)
		e.followed(t, time.Minute, 1)
		e.wantRequest(t, id, store.RequestWeb, store.RequestNothing)
		e.followed(t, 7*time.Hour, 1)
	})
}

func TestNewAnalysisAsksAgainWhatChanged(t *testing.T) {
	t.Parallel()
	const day = 24 * time.Hour
	free, dollars := "Fictor est gratuit.", "Fictor est payant."

	// answeredSearch is a link whose requested search was answered age ago.
	answeredSearch := func(t *testing.T, e *askingEnv, age time.Duration) (string, store.NoteRequest) {
		t.Helper()
		id := e.asks(t, "Cherche le prix", searchPrice)
		e.followed(t, time.Minute, 1)
		r := e.wantRequest(t, id, store.RequestWeb, store.RequestAnswered, free)
		e.clock.Advance(age)
		return id, r
	}
	again := func(t *testing.T, e *askingEnv, id, search string) {
		t.Helper()
		e.analysed(t, id, e.tip(t, "Fictor en bref", "Fictor compile.").requesting(search, ""))
	}

	t.Run("The same search is not paid twice in a month", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(answered(free), answered(dollars))
		id, before := answeredSearch(t, e, 3*day)
		again(t, e, id, "Combien coûte Fictor ?")
		e.followed(t, time.Minute, 1)
		if after := e.wantRequest(t, id, store.RequestWeb, store.RequestAnswered, free); after.Answer == nil || !after.Answer.AnsweredAt.Equal(before.Answer.AnsweredAt) {
			t.Errorf("answer %+v, want the one of 3 days ago", after.Answer)
		}
	})

	t.Run("A search is asked again after 30 days, a comparison at each analysis", func(t *testing.T) {
		e := newAskingEnv(t)
		e.analysedFiche(t, "Parlotte", "Parlotte discute avec Fictor.")
		id := e.noted(t, "Cherche le prix. Compare avec Parlotte.")
		in := e.tip(t, "Fictor", "Fictor compile.").requesting(searchPrice, "Parlotte")
		e.analysed(t, id, in)
		table, other := tableOf(t, [3]string{"Usage", "compile", "discute"}), tableOf(t, [3]string{"Rôle", "compile", "discute"})
		e.ai.ScriptMessages(table, answered(free), other, answered(dollars), table)
		e.followed(t, time.Minute, 2)
		e.clock.Advance(31 * day)
		e.analysed(t, id, in)
		e.followed(t, time.Minute, 4)
		for kind, want := range map[string]string{store.RequestWeb: dollars, store.RequestCompare: "Parlotte: Rôle | compile | discute"} {
			if r := e.wantRequest(t, id, kind, store.RequestAnswered, want); r.Answer == nil || !r.Answer.AnsweredAt.Equal(e.clock.Now()) {
				t.Errorf("answer %+v, want it of now", r.Answer)
			}
		}
		e.analysed(t, id, in)
		e.followed(t, time.Minute, 5)
		e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Parlotte: Usage | compile | discute")
	})

	t.Run("Another passage replaces the answer", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(answered(free), answered("Fictor est libre."))
		id, _ := answeredSearch(t, e, day)
		e.setNote(t.Context(), t, id, "Cherche la licence")
		again(t, e, id, "Quelle est la licence de Fictor ?")
		e.wantRequest(t, id, store.RequestWeb, store.RequestWaiting, free)
		e.followed(t, time.Minute, 2)
		if r := e.wantRequest(t, id, store.RequestWeb, store.RequestAnswered, "Fictor est libre."); r.Answer == nil || r.Answer.Asked != "Quelle est la licence de Fictor ?" {
			t.Errorf("answer %+v, want that of the licence", r.Answer)
		}
	})

	t.Run("An answer stays when nothing new is found", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(answered(free), silent())
		id, before := answeredSearch(t, e, day)
		e.setNote(t.Context(), t, id, "Cherche la licence")
		again(t, e, id, "Quelle est la licence de Fictor ?")
		e.followed(t, time.Minute, 2)
		r := e.wantRequest(t, id, store.RequestWeb, store.RequestNothing, free)
		if ptrString(r.Asked) != "Quelle est la licence de Fictor ?" || r.Answer == nil || r.Answer.Asked != searchPrice || !r.Answer.AnsweredAt.Equal(before.Answer.AnsweredAt) {
			t.Errorf("request %+v beside %+v, want the new question, and the former answer with its own", r, r.Answer)
		}
	})

	t.Run("A waiting request erased from the note is cancelled", func(t *testing.T) {
		e := newAskingEnv(t)
		id := e.asks(t, "sans le bootcamp. Cherche le prix.", searchPrice)
		e.setNote(t.Context(), t, id, "sans le bootcamp.")
		e.followed(t, time.Minute, 0)
		e.wantNoRequest(t, id)
	})

	t.Run("A request erased during its search gets nothing", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(answered(free))
		id := e.asks(t, "sans le bootcamp. Cherche le prix.", searchPrice)
		e.ai.OnMessage(func(ctx context.Context, _ int) { e.setNote(ctx, t, id, "sans le bootcamp.") })
		e.logs.Reset()
		e.followed(t, time.Minute, 1)
		e.wantNoRequest(t, id)
		e.wantCosts(t, 0.0121)
		wantMembers(t, e.webLine(t), map[string]any{"requests_withdrawn": 1.0, "requests_answered": nil})
	})
}

func TestRequestsRewriteNothingOfTheirItem(t *testing.T) {
	t.Parallel()

	t.Run("A note that asks leaves no question", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(answered("Orane est libre."), answered("Fictor est gratuit."))
		id := e.asking(t, 1)[0]
		e.followed(t, time.Minute, 1)
		before := e.wantSupplement(t, id, "Orane est libre.")
		e.clock.Advance(31 * 24 * time.Hour) // a question would be searched again
		e.setNote(t.Context(), t, id, "cherche le prix")
		// Without a name: a name of the title alone would empty the question by itself.
		e.analysed(t, id, e.tip(t, "Fictor", "Fictor compile.").requesting(searchPrice, "").asking("Quelle est sa licence ?"))
		e.wantQuestion(t, id, "")
		e.followed(t, time.Minute, 2)
		e.followed(t, time.Hour, 2)
		if got := e.searchedFor(t); !slices.Equal(got, []string{"? " + licenceQuestion, searchPrice}) {
			t.Errorf("searched %q, want the request alone after the first question", got)
		}
		e.wantRequest(t, id, store.RequestWeb, store.RequestAnswered, "Fictor est gratuit.")
		if after := e.wantSupplement(t, id, "Orane est libre."); !reflect.DeepEqual(after, before) {
			t.Errorf("supplement %+v, want %+v", after, before)
		}
	})

	t.Run("A removed supplement does not stop a request", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(answered("Orane est libre."), answered("Fictor est gratuit."))
		id := e.asking(t, 1)[0]
		e.followed(t, time.Minute, 1)
		if err := e.st.RemoveWebSupplement(t.Context(), e.userID, id); err != nil {
			t.Fatal(err)
		}
		e.setNote(t.Context(), t, id, "Cherche le prix")
		e.analysed(t, id, e.tip(t, "Fictor", "Fictor compile.").requesting(searchPrice, "").with("web_question", licenceQuestion))
		e.followed(t, time.Minute, 2)
		e.wantRequest(t, id, store.RequestWeb, store.RequestAnswered, "Fictor est gratuit.")
		e.wantSupplement(t, id)
		e.followed(t, time.Hour, 2) // the question of the content gave way to the request
	})
}

func TestRequestsKeepContentOutOfTheLogs(t *testing.T) {
	t.Parallel()
	const word = "zanzibar"

	t.Run("The requests are logged in figures only", func(t *testing.T) {
		e := newAskingEnv(t, func(cfg *analysis.PassConfig) { cfg.BudgetUSD = 50 })
		e.cfg.Logger = slog.New(slog.NewJSONHandler(e.logs, &slog.HandlerOptions{Level: slog.LevelDebug}))
		e.restart(t)
		text := "Le " + word + " compile."
		e.analysedFiche(t, "Parlotte "+word, "Le "+word+" discute.")
		id := e.noted(t, "Cherche le prix du "+word+". Compare avec Parlotte "+word+".")
		in := e.tip(t, "Fictor "+word, text)
		e.analysed(t, id, in.requesting("Quel est le prix du "+word+" ?", "Parlotte "+word))
		refused := e.noted(t, "Avec Maud. Cherche le prix du "+word+".")
		e.analysed(t, refused, in.requesting("Quel est le prix du "+word+" pour Maud ?", ""))
		e.ai.ScriptMessages(
			tableOf(t, [3]string{"Usage", "Le " + word + " compile", "Le " + word + " discute"}, [3]string{"Prix", "9 € pour " + word, ""}),
			analysistest.Answered(found(citing("Le "+word+" est gratuit.\n", "le "+word+" est gratuit", "https://"+word+".example/prix"), citing("Le "+word+" coûte 9 €.", word, "https://"+word+".example/prix"))))
		e.followed(t, time.Minute, 2)
		e.wantRequest(t, id, store.RequestWeb, store.RequestAnswered, "Le "+word+" est gratuit.")
		e.wantRequest(t, refused, store.RequestWeb, store.RequestNotSent)
		wantMembers(t, e.webLine(t), map[string]any{
			"level": "INFO", "calls": 1.0, "requests_calls": 1.0, "requests_answered": 1.0, "supplements": 0.0, analysis.WebInvented: 1.0, "cost_usd": 0.0121,
		})
		line := e.relatedLine(t)
		wantMembers(t, line, map[string]any{
			"level": "INFO", "comparisons": 1.0, "links": 0.0, "requests_calls": 1.0, "requests_answered": 1.0, "requests_row_" + analysis.CompareInvented: 1.0,
		})
		if cost, _ := line["cost_usd"].(float64); cost < 0.00034 || cost > 0.00036 {
			t.Errorf("cost %v, want that of the comparison", line["cost_usd"])
		}
		if strings.Contains(strings.ToLower(e.logs.String()), word) {
			t.Errorf("the logs hold a word of the requests:\n%s", e.logs)
		}
	})
}

package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"slices"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/analysis/envelopetest"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// What leaves the NAS to link two fiches, and the mandatory test of RG-12 for it (related-items design
// D6): from the capture to an AI service that keeps every byte, the extraction worker, the pass and
// SQLite being real. Every name, text and address is invented.

// comparer is the AI service of a comparing fixture: the comparisons of two fiches, those that a note asks for
// and the web searches go to a fake of their own each, the analyses and the batches to that of the fixture,
// which keeps their bodies; analysis is what an analysis answers.
type comparer struct {
	*analysistest.Analyzer
	comparisons, tables, searches *analysistest.Analyzer
	analysis                      analysis.Result
}

func (c *comparer) Message(ctx context.Context, body io.ReadSeeker, size int64) (analysis.Result, error) {
	raw, err := io.ReadAll(body)
	if err != nil {
		return analysis.Result{}, err
	}
	if bytes.Contains(raw, []byte(`"name":"`+prompt.RelateFiches+`"`)) {
		return c.comparisons.Message(ctx, bytes.NewReader(raw), size)
	}
	if bytes.Contains(raw, []byte(`"name":"`+prompt.CompareFiches+`"`)) {
		return c.tables.Message(ctx, bytes.NewReader(raw), size)
	}
	if bytes.Contains(raw, []byte(`"name":"web_search"`)) {
		return c.searches.Message(ctx, bytes.NewReader(raw), size)
	}
	if _, err := c.Analyzer.Message(ctx, bytes.NewReader(raw), size); !errors.Is(err, analysistest.ErrLost) {
		return analysis.Result{}, err // no script: the body is recorded, its answer is ours
	}
	return c.analysis, nil
}

// comparing is a fixture whose follow-up compares the fiches.
type comparing struct {
	fixture
	service                       *comparer
	comparisons, tables, searches *analysistest.Analyzer
	pages                         *http.ServeMux
}

func newComparing(t *testing.T, configure ...func(*analysis.PassConfig)) *comparing {
	t.Helper()
	f := &comparing{pages: http.NewServeMux()}
	f.fixture = newAnalysisFixture(t, func(cfg *analysis.PassConfig) {
		related, err := prompt.LoadRelated()
		if err != nil {
			t.Fatal(err)
		}
		cfg.Related, f.comparisons, f.searches, f.tables = &related, analysistest.New(cfg.Now), analysistest.New(cfg.Now), analysistest.New(cfg.Now)
		f.service = &comparer{Analyzer: cfg.Analyzer.(*analysistest.Analyzer), comparisons: f.comparisons, searches: f.searches, tables: f.tables}
		cfg.Analyzer = f.service
		for _, c := range configure {
			c(cfg)
		}
	})
	return f
}

// content is an item to capture: every member of it holds the word that names it.
type content struct {
	word     string
	subjects []string
}

// words are the words that only this item holds, the first two in what a comparison may send.
func (c content) words() []string {
	return []string{c.word + "titre", c.word + "fiche", c.word + "page", c.word + "note", c.word + "marge", c.word + "tag", c.word + "url"}
}

func (c content) url() string { return "https://blog.example.com/" + c.word + "url" }

// captured captures contents, one minute apart, by the API, with a note, and extracts their pages by the
// real worker.
func (f *comparing) captured(t *testing.T, contents ...content) []string {
	t.Helper()
	var ids []string
	for _, c := range contents {
		f.pages.HandleFunc("blog.example.com/"+c.word+"url", func(rw http.ResponseWriter, _ *http.Request) {
			rw.Header().Set("Content-Type", "text/html; charset=utf-8")
			_, _ = rw.Write(pagestest.Article("Une page", string(bytes.Repeat([]byte("Le texte de la source, "+c.word+"page. "), 20))))
		})
		f.clock.Advance(time.Minute)
		_, item := capturedItem(t, f.capture(t, testToken, members{"url": c.url(), "user_note": "Pour plus tard, " + c.word + "note"}.json(t)), http.StatusCreated)
		ids = append(ids, key(item))
	}
	f.extractAll(t, f.pages, "blog.example.com")
	return ids
}

// answerOf is the analysis of c: its fiche holds an address, which must not leave.
func (f *comparing) answerOf(t *testing.T, c content) analysis.Result {
	t.Helper()
	input, err := json.Marshal(envelopetest.Filled(map[string]any{
		"type": map[string]any{"key": "tip"}, "category": map[string]any{"id": f.categoryID(t, "Dev")},
		"tags": []any{c.word + "tag", "essai"}, "title": "Un essai, " + c.word + "titre", "subjects": c.subjects,
		"fiche": map[string]any{
			"template": "tip", "tip": "Une astuce, " + c.word + "fiche.", "steps": []any{"Ouvrir " + c.url() + " puis lire."},
			"materials": []any{}, "warnings": []any{},
		},
		"language": "fr", "freshness": "timeless", "content_ok": true, "content_issue": nil,
	}))
	if err != nil {
		t.Fatal(err)
	}
	return analysis.Result{
		Kind: analysis.ResultSucceeded, StopReason: "tool_use", Usage: analysis.Usage{Input: 1000, Output: 200},
		ToolCalls: []analysis.ToolCall{{Name: "classify_item", Input: input}},
	}
}

// analysedAs analyses id now, the service answering c, and annotates it.
func (f *comparing) analysedAs(t *testing.T, id string, c content) {
	t.Helper()
	f.clock.Advance(time.Minute)
	f.service.analysis = f.answerOf(t, c)
	_, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
	if item["title"] != "Un essai, "+c.word+"titre" {
		t.Fatalf("analysis of %s: %v, %v\n%s", id, item["status"], item["title"], f.logs)
	}
	f.patchOK(t, id, members{"annotations": "En marge, " + c.word + "marge"}.json(t))
}

// analysedAll captures and analyses contents, in order.
func (f *comparing) analysedAll(t *testing.T, contents ...content) []string {
	t.Helper()
	ids := f.captured(t, contents...)
	for i, id := range ids {
		f.analysedAs(t, id, contents[i])
	}
	return ids
}

// links makes the service link every pair by adds, for 3,000 input and 100 output tokens.
func (f *comparing) links(t *testing.T, adds string) {
	t.Helper()
	input, err := json.Marshal(map[string]any{
		"same_subject": true, "compared": []map[string]string{{"fact": "un ajout", "older": "", "status": "absent"}}, "adds": adds,
	})
	if err != nil {
		t.Fatal(err)
	}
	f.comparisons.ScriptMessages(analysistest.Answered(analysis.Result{
		StopReason: "tool_use", ToolCalls: []analysis.ToolCall{{Name: prompt.RelateFiches, Input: input}}, Usage: analysis.Usage{Input: 3000, Output: 100},
	}))
}

// settled runs a follow-up and checks the number of comparisons that have left since the start.
func (f *comparing) settled(t *testing.T, comparisons int) {
	t.Helper()
	f.clock.Advance(time.Minute)
	if err := f.pass.Follow(t.Context()); err != nil {
		t.Fatalf("Follow: %v", err)
	}
	if got := f.comparisons.Messages(); got != comparisons {
		t.Fatalf("%d comparisons left, want %d", got, comparisons)
	}
}

// received are the bodies the service got, of every kind.
func (f *comparing) received() [][]byte {
	bodies := slices.Concat(f.ai.MessageBodies(), f.comparisons.MessageBodies(), f.tables.MessageBodies(), f.searches.MessageBodies())
	for _, body := range f.ai.Bodies() {
		bodies = append(bodies, body.Raw)
	}
	return bodies
}

func wantNoWord(t *testing.T, bodies [][]byte, words ...string) {
	t.Helper()
	for _, body := range bodies {
		for _, word := range words {
			if bytes.Contains(body, []byte(word)) {
				t.Errorf("the AI service received %q:\n%.400s", word, body)
			}
		}
	}
}

func (f *comparing) turnPrivate(t *testing.T, id string) {
	t.Helper()
	assertMembers(t, f.patchOK(t, id, `{"is_private": true}`), map[string]any{"is_private": true})
}

const addsNothingCited = "Donne la commande de sauvegarde."

func TestPrivateItemIsNeverCompared(t *testing.T) {
	t.Parallel()
	first, second := content{"albatros", []string{"Orane"}}, content{"belette", []string{"Orane"}}

	t.Run("two public items are compared, or this test proves nothing", func(t *testing.T) {
		f := newComparing(t)
		f.links(t, addsNothingCited)
		ids := f.analysedAll(t, first, second)
		f.settled(t, 1)
		for _, word := range slices.Concat(first.words()[:2], second.words()[:2]) {
			if !bytes.Contains(f.comparisons.MessageBodies()[0], []byte(word)) {
				t.Errorf("the comparison does not hold %q", word)
			}
		}
		f.wantLinks(t, ids[0], linkBody{ids[1], "completed_by", addsNothingCited})
	})

	t.Run("A private older item is not compared", func(t *testing.T) {
		f := newComparing(t)
		f.links(t, addsNothingCited)
		ids := f.captured(t, first, second)
		f.analysedAs(t, ids[0], first)
		f.turnPrivate(t, ids[0])
		before := len(f.received())
		f.analysedAs(t, ids[1], second)
		f.settled(t, 0)
		if len(f.received()) == before {
			t.Fatal("the analysis of the public item did not leave: the test proves nothing")
		}
		wantNoWord(t, f.ai.MessageBodies()[1:], first.words()...)
		f.wantLinks(t, ids[0])
		f.wantLinks(t, ids[1])
	})

	t.Run("A newer item made private before the comparison is not compared", func(t *testing.T) {
		for name, private := range map[string]func(t *testing.T, f *comparing, id string){
			"by a correction": func(t *testing.T, f *comparing, id string) { f.turnPrivate(t, id) },
			"by a second capture": func(t *testing.T, f *comparing, id string) {
				_, item := capturedItem(t, f.capture(t, testToken, members{"url": second.url(), "is_private": true}.json(t)), http.StatusOK)
				assertMembers(t, item, map[string]any{"id": id, "is_private": true})
			},
		} {
			t.Run(name, func(t *testing.T) {
				f := newComparing(t)
				f.links(t, addsNothingCited)
				ids := f.analysedAll(t, first, second)
				private(t, f, ids[1])
				f.settled(t, 0)
				f.wantLinks(t, ids[0])
				f.wantLinks(t, ids[1])
			})
		}
	})

	// The item analysed last shares a subject with each of two others, which share none: its fiche and
	// those of its two candidates are read at once, then one is made private while the first comparison is
	// answered. The second one was read and has not left.
	t.Run("Either item made private at the last moment stops the comparison", func(t *testing.T) {
		one, other := content{"albatros", []string{"Orane"}}, content{"belette", []string{"Tyl"}}
		both := content{"civette", []string{"Orane", "Tyl"}}
		for name, c := range map[string]struct {
			contents []content // in the order of their capture
			last     int       // the item analysed last
			private  int
			links    int // of the first comparison
		}{
			"the older one":                       {[]content{one, other, both}, 2, 0, 1},
			"the newer one":                       {[]content{one, both, other}, 1, 0, 1},
			"the item compared, the newer one":    {[]content{one, other, both}, 2, 2, 0},
			"the item compared, the older of two": {[]content{both, one, other}, 0, 0, 0},
		} {
			t.Run(name, func(t *testing.T) {
				f := newComparing(t)
				f.links(t, addsNothingCited)
				ids := f.captured(t, c.contents...)
				for i, id := range ids {
					if i != c.last {
						f.analysedAs(t, id, c.contents[i])
					}
				}
				f.settled(t, 0)
				f.analysedAs(t, ids[c.last], c.contents[c.last])
				f.comparisons.OnMessage(func(context.Context, int) { f.turnPrivate(t, ids[c.private]) })
				f.settled(t, 1)
				if c.private != c.last {
					wantNoWord(t, f.comparisons.MessageBodies(), c.contents[c.private].words()...)
				}
				if calls := storetest.ComparisonCalls(t, f.dbPath, f.userID); len(calls) != 1 {
					t.Errorf("%d comparisons counted, want the one that left", len(calls))
				}
				f.wantLinks(t, ids[c.private])
				if got := len(f.linksOf(t, testToken, ids[c.last])); got != c.links {
					t.Errorf("%d links of the item compared, want %d", got, c.links)
				}
			})
		}
	})

	t.Run("An item made private while the AI service answers gets no link", func(t *testing.T) {
		for name, private := range map[string]int{"the older one": 0, "the newer one": 1} {
			t.Run(name, func(t *testing.T) {
				f := newComparing(t)
				f.links(t, "Donne la commande, pangolinphrase.")
				ids := f.analysedAll(t, first, second)
				f.comparisons.OnMessage(func(context.Context, int) { f.turnPrivate(t, ids[private]) })
				f.settled(t, 1)
				f.wantLinks(t, ids[0])
				f.wantLinks(t, ids[1])
				for _, pair := range storetest.Relations(t, f.dbPath, f.userID) {
					if pair.State != store.RelationNone || pair.Adds != "" {
						t.Errorf("pair %+v, want nothing of the answer", pair)
					}
				}
				// 3,000 input and 100 output tokens at 1 and 5 dollars per million.
				if calls := storetest.ComparisonCalls(t, f.dbPath, f.userID); len(calls) != 1 || calls[0].CostUSD != 0.0035 {
					t.Errorf("comparisons %+v, want one at its real cost", calls)
				}
				f.settled(t, 1)
			})
		}
	})

	t.Run("An item kept as a link alone is not compared", func(t *testing.T) {
		f := newComparing(t)
		f.links(t, addsNothingCited)
		alone, _, err := f.store.CaptureItem(t.Context(), f.userID, linkTo("https://blog.example.com/seul"), nil)
		if err != nil {
			t.Fatal(err)
		}
		if written, err := f.store.WriteExtraction(t.Context(), f.userID, alone.ID,
			store.Extraction{Mode: "fallback", LinkOnly: true, Title: ptrTo("Orane, dugongtitre")}); err != nil || !written {
			t.Fatalf("WriteExtraction = %t, %v", written, err)
		}
		if item := f.storedItem(t, f.userID, alone.ID); !item.LinkOnly || item.Title != "Orane, dugongtitre" {
			t.Fatalf("set-up: %+v, want a link alone whose title holds the subject", item)
		}
		f.analysedAll(t, second)
		f.settled(t, 0)
		wantNoWord(t, f.received(), "dugong")
	})

	t.Run("a link leaves nothing of an item made private to the next comparisons", func(t *testing.T) {
		for name, private := range map[string]int{"the older one": 0, "the newer one": 1} {
			t.Run(name, func(t *testing.T) {
				f := newComparing(t)
				f.links(t, "Donne la commande, pangolinphrase.")
				contents := []content{first, second}
				ids := f.analysedAll(t, contents...)
				f.settled(t, 1)
				f.wantLinks(t, ids[1], linkBody{ids[0], "completes", "Donne la commande, pangolinphrase."})
				f.turnPrivate(t, ids[private])
				before := f.ai.Messages()
				again := contents[1-private]
				again.word += "bis"
				f.analysedAs(t, ids[1-private], again)
				f.settled(t, 1)
				wantNoWord(t, f.ai.MessageBodies()[before:], append(contents[private].words(), "pangolin")...)
				f.wantLinks(t, ids[0])
				f.wantLinks(t, ids[1])
			})
		}
	})
}

func TestOnlyTheTwoFichesLeave(t *testing.T) {
	t.Parallel()
	t.Run("The notes and the address of the items do not leave", func(t *testing.T) {
		f := newComparing(t)
		f.links(t, addsNothingCited)
		contents := []content{{"albatros", []string{"Orane"}}, {"belette", []string{"Orane"}}}
		ids := f.analysedAll(t, contents...)
		f.settled(t, 1)
		sent := f.comparisons.MessageBodies()
		// The identifiers, the user, the category, the date of the captures and of the analyses.
		wantNoWord(t, sent, ids[0], ids[1], f.userID, "example.com", "Dev", "2026")
		for _, c := range contents {
			wantNoWord(t, sent, c.words()[2:]...)
		}
	})

	// openspec/changes/capture-note/specs/related-items.
	t.Run("The two texts of the note do not leave for a comparison", func(t *testing.T) {
		f := newComparing(t)
		f.links(t, addsNothingCited)
		ids := f.analysedAll(t, content{"albatros", []string{"Orane"}}, content{"belette", []string{"Orane"}})
		storetest.SetNoteTexts(t, f.dbPath, f.userID, ids[0], "le zanzibar", "Tu as vu le pangolin.")
		storetest.SetNoteTexts(t, f.dbPath, f.userID, ids[1], "le wombat", "Tu as vu le kangourou.")
		f.settled(t, 1)
		wantNoWord(t, f.comparisons.MessageBodies(), "zanzibar", "pangolin", "wombat", "kangourou")
	})

	t.Run("The sentence of a link never leaves", func(t *testing.T) {
		f := newComparing(t)
		f.links(t, "Donne la commande, pangolinphrase.")
		contents := []content{{"albatros", []string{"Orane"}}, {"belette", []string{"Orane"}}, {"civette", []string{"Orane"}}}
		ids := f.captured(t, contents...)
		f.analysedAs(t, ids[0], contents[0])
		f.analysedAs(t, ids[1], contents[1])
		f.settled(t, 1)
		f.wantLinks(t, ids[0], linkBody{ids[1], "completed_by", "Donne la commande, pangolinphrase."})

		// One at once, the other by the batch of the night, with the third one.
		again := content{"belettebis", []string{"Orane"}}
		f.analysedAs(t, ids[1], again)
		capturedItem(t, f.retry(t, testToken, ids[0]), http.StatusOK)
		if !f.nightCarries(t, ids[0]) {
			t.Fatal("the nightly batch does not carry the item")
		}
		batches, err := f.store.Batches(t.Context(), f.userID)
		if err != nil || len(batches) != 1 {
			t.Fatalf("Batches = %v, %v", batches, err)
		}
		var lines []analysis.Result
		for i, c := range map[int]content{0: {"albatrosbis", []string{"Orane"}}, 2: contents[2]} {
			line := f.answerOf(t, c)
			line.CustomID = ids[i]
			lines = append(lines, line)
		}
		f.ai.ScriptStates(*batches[0].AnthropicBatchID, analysistest.Ended(f.clock.Now()))
		f.ai.ScriptResults(*batches[0].AnthropicBatchID, analysistest.Download{Lines: analysistest.Lines(lines...)})
		f.settled(t, 3)
		if got := f.linksOf(t, testToken, ids[2]); len(got) != 2 {
			t.Errorf("links of the third item %+v, want the two others", got)
		}
		wantNoWord(t, f.received(), "pangolin")
		if !bytes.Contains(bytes.Join(f.comparisons.MessageBodies()[1:], nil), []byte("civettefiche")) {
			t.Error("the third item was not compared: the test proves nothing")
		}
	})
}

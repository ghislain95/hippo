package analysis_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// completionItem is an analysed link as ItemForCompletion reads it.
func completionItem() store.CompletionItem {
	return store.CompletionItem{
		AnalysisQueueItem: store.AnalysisQueueItem{
			ID: "01JB8Z6Q4M1X2Y3Z4A5B6C7DF0", Kind: "link", URL: ptr("https://me:secret@example.com/jobs"), SiteName: ptr("Example"),
			Title: "Une file\nde jobs", ExtractionMode: ptr("full"), UserNote: ptr("Pour <le projet> X"), Status: "analyzed",
		},
		Content: ptr("Batch size 1: 640 jobs\nBatch size 20: 7900 jobs & more"), TypeKey: "tech_article", CategoryID: ptr(int64(5)),
		Tags: []string{"job-queue", "postgresql"}, FicheJSON: json.RawMessage(`{"template":"tech_article","tldr":"a < b"}`), ContentOK: true,
	}
}

// completionCall is the second request of item, parsed.
func completionCall(t *testing.T, e *env, userID string, item store.CompletionItem, passages []string) request {
	t.Helper()
	var buf bytes.Buffer
	size, err := e.requests(t, userID, 0).WriteCompletion(&buf, item, passages)
	if err != nil {
		t.Fatalf("WriteCompletion: %v", err)
	}
	if size != int64(buf.Len()) {
		t.Errorf("WriteCompletion = %d bytes, wrote %d", size, buf.Len())
	}
	return directRequest(t, buf.Bytes())
}

// The message of a second pass follows docs/prompt/system-prompt.md, « Message utilisateur : la
// seconde passe », byte for byte.
func TestCompletionRequest(t *testing.T) {
	t.Parallel()
	const element = "<element>\nforme: link\nurl: https://example.com/jobs\nsite: Example\ntitre_original: Une file de jobs\n" +
		"extraction: complète\ncontenu_tronqué: non\nnote_de_capture: Pour <le projet> X\n</element>\n" +
		"<contenu>\nBatch size 1: 640 jobs\nBatch size 20: 7900 jobs & more\n</contenu>\n"

	t.Run("the four blocks of a link", func(t *testing.T) {
		e := newEnv(t)
		r := completionCall(t, e, e.user(t, "owner"), completionItem(), []string{"Batch size 1: 640 jobs", " Batch\r\nsize 20:\n7900 jobs & more "})
		content := r.content(t)
		want := element + "<fiche_actuelle>\ntype: tech_article\ncatégorie: 5\ntags: job-queue, postgresql\ntitre: Une file de jobs\n" +
			`fiche: {"template":"tech_article","tldr":"a < b"}` + "\n</fiche_actuelle>\n" +
			"<passages_manquants>\n- Batch size 1: 640 jobs\n- Batch size 20: 7900 jobs & more\n</passages_manquants>"
		if len(content) != 1 || content[0].Type != "text" || content[0].Text != want {
			t.Errorf("message:\n%+v\nwant:\n%s", content, want)
		}
		if got := r.Params.parsed.MaxTokens; got != 18000 {
			t.Errorf("output cap %d, want 18000", got)
		}
	})

	t.Run("a note without category and with one tag leaves both lines out", func(t *testing.T) {
		e := newEnv(t)
		item := completionItem()
		item.Kind, item.URL, item.SiteName, item.ExtractionMode, item.Content = "note", nil, nil, ptr("none"), nil
		item.UserNote, item.CategoryID, item.Tags = ptr("Le pool passe à 35"), nil, []string{"go"}
		want := "<element>\nforme: note\nextraction: aucune\nnote_de_capture: aucune\n</element>\n<contenu>\nLe pool passe à 35\n</contenu>\n" +
			"<fiche_actuelle>\ntype: tech_article\ntitre: Une file de jobs\n" + `fiche: {"template":"tech_article","tldr":"a < b"}` +
			"\n</fiche_actuelle>\n<passages_manquants>\n- Le pool passe à 35\n</passages_manquants>"
		if got := completionCall(t, e, e.user(t, "owner"), item, []string{"Le pool passe à 35"}).content(t)[0].Text; got != want {
			t.Errorf("message:\n%s\nwant:\n%s", got, want)
		}
	})

	t.Run("the rest of the request is that of the item's message", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		id := e.link(t, userID, "https://example.com/page", nil, full)
		queue, err := e.st.AnalysisQueue(context.Background(), userID, 200)
		if err != nil {
			t.Fatal(err)
		}
		reqs := e.requests(t, userID, 0)
		if added, err := reqs.Add(context.Background(), queue[0]); err != nil || !added {
			t.Fatalf("Add = %v, %v", added, err)
		}
		var first, second bytes.Buffer
		if _, err := reqs.WriteParams(&first, id); err != nil {
			t.Fatal(err)
		}
		if _, err := reqs.WriteCompletion(&second, completionItem(), []string{"x"}); err != nil {
			t.Fatal(err)
		}
		head := func(raw []byte) string {
			s, _, ok := strings.Cut(string(raw), `,"messages":`)
			if !ok {
				t.Fatalf("no messages in %s", raw)
			}
			return strings.Replace(s, `"max_tokens":12000`, `"max_tokens":18000`, 1)
		}
		if head(first.Bytes()) != head(second.Bytes()) {
			t.Error("the model, the tool or the system differ between the two requests")
		}
	})

	t.Run("a link-only item is refused by both builders, before anything is read", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		cfg := e.config(t, userID)
		cfg.Contents = failingContents{t: t}
		reqs := e.open(t, cfg)
		item := completionItem()
		item.LinkOnly = true
		if added, err := reqs.Add(t.Context(), item.AnalysisQueueItem); added || !errors.Is(err, analysis.ErrLinkOnlyItem) {
			t.Errorf("Add = %t, %v; want ErrLinkOnlyItem", added, err)
		}
		if size, err := analysis.SegmentFileSize(reqs); err != nil || size != 0 {
			t.Errorf("segment file of %d bytes (%v), want empty", size, err)
		}
		var buf bytes.Buffer
		if _, err := reqs.WriteCompletion(&buf, item, []string{"x"}); !errors.Is(err, analysis.ErrLinkOnlyItem) || buf.Len() != 0 {
			t.Errorf("WriteCompletion wrote %d bytes, %v; want ErrLinkOnlyItem and nothing", buf.Len(), err)
		}
	})

	t.Run("a private item, an image and an empty list are refused", func(t *testing.T) {
		e := newEnv(t)
		reqs := e.requests(t, e.user(t, "owner"), 0)
		private, image := completionItem(), completionItem()
		private.IsPrivate, image.Kind = true, "image"
		var buf bytes.Buffer
		if _, err := reqs.WriteCompletion(&buf, private, []string{"x"}); !errors.Is(err, analysis.ErrPrivateItem) {
			t.Errorf("private item: %v, want ErrPrivateItem", err)
		}
		if _, err := reqs.WriteCompletion(&buf, image, []string{"x"}); err == nil {
			t.Error("an image was written")
		}
		if _, err := reqs.WriteCompletion(&buf, completionItem(), nil); err == nil {
			t.Error("a request without passage was written")
		}
		if buf.Len() != 0 {
			t.Errorf("%d bytes written", buf.Len())
		}
	})
}

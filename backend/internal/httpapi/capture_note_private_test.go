package httpapi_test

import (
	"bytes"
	"net/http"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
)

// The mandatory test of RG-12 for a capture note, which now commands the analysis (openspec/changes/
// capture-note, « The capture note of a private item never leaves »): from the capture to an AI service
// that keeps every byte. The second pass is in internal/analysis, « The texts of an item made private do
// not leave ».
func TestCaptureNoteOfAPrivateItem(t *testing.T) {
	t.Parallel()
	const first, again = "Pour plus tard, kangourou", "sans le zanzibar"

	// played captures a link twice, the second time with a note, runs the night and its follow-up, and
	// returns the fixture and the id of the link.
	played := func(t *testing.T, private bool) (*comparing, string) {
		t.Helper()
		f := newComparing(t)
		f.service.analysis = analysis.Result{StopReason: "end_turn"}
		f.pages.HandleFunc("blog.example.com/article", func(rw http.ResponseWriter, _ *http.Request) {
			rw.Header().Set("Content-Type", "text/html; charset=utf-8")
			_, _ = rw.Write(pagestest.Article("Une page", strings.Repeat("Le texte de la source. ", 20)))
		})
		_, item := capturedItem(t, f.capture(t, testToken,
			members{"url": "https://blog.example.com/article", "user_note": first, "is_private": private}.json(t)), http.StatusCreated)
		id := key(item)
		f.extractAll(t, f.pages, "blog.example.com")
		_, item = capturedItem(t, f.capture(t, testToken,
			members{"url": "https://blog.example.com/article", "user_note": again}.json(t)), http.StatusOK)
		assertMembers(t, item, map[string]any{"id": id, "is_private": private, "status": "extracted"})
		if err := f.pass.Run(t.Context()); err != nil {
			t.Fatalf("Run: %v", err)
		}
		if err := f.pass.Follow(t.Context()); err != nil {
			t.Fatalf("Follow: %v", err)
		}
		return f, id
	}

	t.Run("the note of a public item leaves, or this test proves nothing", func(t *testing.T) {
		f, _ := played(t, false)
		bodies := f.received()
		if len(bodies) == 0 {
			t.Fatal("nothing left")
		}
		for _, word := range []string{"kangourou", "zanzibar"} {
			if !bytes.Contains(bytes.Join(bodies, nil), []byte(word)) {
				t.Errorf("the AI service did not receive %q", word)
			}
		}
	})

	t.Run("A note added to a private item by sharing again does not leave", func(t *testing.T) {
		f, id := played(t, true)
		assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemPrivateItem)
		wantNoWord(t, f.received(), "kangourou", "zanzibar", id)
		if note := f.storedItem(t, f.userID, id).UserNote; note == nil {
			t.Error("the note is lost")
		}
	})

	t.Run("a note changed on a private item does not leave either", func(t *testing.T) {
		f, id := played(t, true)
		f.patchOK(t, id, members{"user_note": "sans le wombat"}.json(t))
		if err := f.pass.Run(t.Context()); err != nil {
			t.Fatalf("Run: %v", err)
		}
		assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemPrivateItem)
		wantNoWord(t, f.received(), "wombat", id)
	})
}

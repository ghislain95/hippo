package analysis_test

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"sync"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
)

// messageOf is r as the Messages API writes it.
func messageOf(t *testing.T, r analysis.Result) []byte {
	t.Helper()
	content := make([]map[string]any, len(r.ToolCalls))
	for i, call := range r.ToolCalls {
		content[i] = map[string]any{"type": "tool_use", "id": "toolu_1", "name": call.Name, "input": call.Input}
	}
	raw, err := json.Marshal(map[string]any{
		"id": "msg_1", "type": "message", "role": "assistant", "model": testModel, "content": content, "stop_reason": r.StopReason,
		"usage": map[string]any{"input_tokens": 1000, "output_tokens": 200},
	})
	if err != nil {
		t.Fatal(err)
	}
	return raw
}

// An address read on screen that the AI puts in a link is removed from it, then comes back as a text
// by the second pass, never as a link (RG-37, RG-39, RG-107; reel-images design D9): the real pass and
// the real client, against a local server that plays Anthropic.
func TestScreenAddress(t *testing.T) {
	t.Parallel()
	t.Run("An address read on screen comes back as a text", func(t *testing.T) {
		t.Parallel()
		const bare = "depot.example/grivelle"
		for _, tc := range []struct {
			name, screen, passage string
			second                string // the fiche of the second answer
			want                  string // the fiche kept
		}{
			{
				"with its scheme", "https://" + bare, "https://" + bare,
				linked("Le dépôt : https://" + bare), linked("Le dépôt : https://" + bare),
			},
			{
				"with www., written back without it", "www." + bare, "www." + bare,
				linked("Le dépôt : " + bare), linked("Le dépôt : " + bare),
			},
			{
				"in a text and again in a link", "https://" + bare, "https://" + bare,
				linked("Le dépôt : https://"+bare, "https://"+bare), linked("Le dépôt : https://" + bare),
			},
			{
				"again in a link alone", "https://" + bare, "https://" + bare,
				linked("Le dépôt du projet.", "https://"+bare), linked("Le dépôt du projet."),
			},
		} {
			t.Run(tc.name, func(t *testing.T) {
				t.Parallel()
				var (
					mu              sync.Mutex
					answers, bodies [][]byte
				)
				e := newClientEnv(t, 0, func(w http.ResponseWriter, r *http.Request) {
					body, _ := io.ReadAll(r.Body)
					mu.Lock()
					defer mu.Unlock()
					bodies = append(bodies, body)
					if len(bodies) > len(answers) {
						w.WriteHeader(http.StatusInternalServerError)
						return
					}
					_, _ = w.Write(answers[len(bodies)-1])
				})
				first := linked("Le dépôt du projet.", "https://"+bare)
				answers = [][]byte{messageOf(t, e.techAnswer(t, first)), messageOf(t, e.techAnswer(t, tc.second))}
				id := seenReel(t, e.immediateEnv, "Un projet à découvrir", "", tc.screen, "")

				item := e.mustAnalyze(t, id)
				mu.Lock()
				defer mu.Unlock()
				if len(bodies) != 2 {
					t.Fatalf("%d calls, want the analysis and its second pass\n%s", len(bodies), e.logs)
				}
				if got := passages(t, bodies[1]); len(got) != 1 || got[0] != tc.passage {
					t.Errorf("missing passages %q, want %q", got, tc.passage)
				}
				if strings.Contains(directRequest(t, bodies[1]).content(t)[0].Text, `"url"`) {
					t.Error("the fiche sent to the second pass still has the link")
				}
				if string(item.FicheJSON) != tc.want {
					t.Errorf("fiche %s\nwant %s\n%s", item.FicheJSON, tc.want, e.logs)
				}
			})
		}
	})
}

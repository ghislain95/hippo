package promptev_test

import (
	"encoding/json"
	"os"
	"path/filepath"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/promptev"
)

// TestRequestWithoutDescriptions proves that the measures of the eval set hold without a paid run
// (content-type-create, design D6): a case plays the starting types, none described, and what
// changes from one request to another, its référentiel and its message, is byte for byte what was
// recorded on 22 December 2026 before a type could have a description (main, 43c92b1). The rest,
// the fixed text and the tool, is that of prompt_version.
func TestRequestWithoutDescriptions(t *testing.T) {
	t.Parallel()
	const name = "01-java-release-notes"
	cases := load(t, filepath.Join("..", "..", "testdata", "eval"))
	i := slices.IndexFunc(cases, func(c promptev.Case) bool { return c.Name == name })
	if i < 0 {
		t.Fatalf("no case %s", name)
	}
	service := analysistest.New(nil)
	service.ScriptMessages(analysistest.Rejected(400, "invalid_request_error")) // one request is enough
	play(t, service, cases[i:i+1], nil)

	var sent struct {
		System []struct {
			Text string `json:"text"`
		} `json:"system"`
		Messages []struct {
			Content []struct {
				Text string `json:"text"`
			} `json:"content"`
		} `json:"messages"`
	}
	bodies := service.MessageBodies()
	if len(bodies) != 1 {
		t.Fatalf("%d requests, want 1", len(bodies))
	}
	if err := json.Unmarshal(bodies[0], &sent); err != nil {
		t.Fatal(err)
	}
	if len(sent.System) != 2 || len(sent.Messages) != 1 || len(sent.Messages[0].Content) != 1 {
		t.Fatalf("%d system blocks, %d messages; want the fixed text and the référentiel, one message of one block",
			len(sent.System), len(sent.Messages))
	}
	want, err := os.ReadFile(filepath.Join("testdata", name+".request.txt"))
	if err != nil {
		t.Fatal(err)
	}
	if got := sent.System[1].Text + "\n" + sent.Messages[0].Content[0].Text + "\n"; got != string(want) {
		t.Errorf("référentiel and message =\n%s\nwant the recorded ones\n%s", got, want)
	}
}

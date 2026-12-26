package main

import (
	"fmt"
	"io/fs"
	"os"
	"strings"
)

const (
	webPromptFile = "prompt.md"
	// webNothing is the answer of the web search that found nothing, which the backend reads (webNothing
	// of internal/analysis).
	webNothing = "RIEN"
	// finalPartHeading is the heading of the section whose single ```text fence ends the user message.
	finalPartHeading = "## Partie finale"
)

// webCopy is the generated copy of the prompt of the web search. Its keys keep this order.
type webCopy struct {
	PromptVersion int    `json:"prompt_version"`
	Fixed         string `json:"fixed"`
	Final         string `json:"final"`
}

// WebCopy returns the generated copy of the prompt of dir (docs/prompt/web, web-supplement design D15):
// its two texts and its version. The search is a tool of the AI service, which has no schema of ours. That of
// the search that a capture note asks for has the same form (docs/prompt/asked, RG-158).
func WebCopy(dir string) ([]byte, error) {
	source, err := fs.ReadFile(os.DirFS(dir), webPromptFile)
	if err != nil {
		return nil, fmt.Errorf("read the prompt of the web search: %w", err)
	}
	prompt, err := readPrompt(source)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", webPromptFile, err)
	}
	if !strings.Contains(prompt.Fixed, webNothing) {
		return nil, fmt.Errorf("%s: no word %q, the answer that found nothing", webPromptFile, webNothing)
	}
	final, err := partOf(string(source), finalPartHeading)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", webPromptFile, err)
	}
	raw, err := encodeGenerated(webCopy{PromptVersion: prompt.PromptVersion, Fixed: prompt.Fixed, Final: final})
	if err != nil {
		return nil, fmt.Errorf("encode the prompt of the web search: %w", err)
	}
	return raw, nil
}

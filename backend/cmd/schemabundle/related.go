package main

import (
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
)

const (
	relatedPromptFile = "prompt.md"
	relatedToolFile   = "relate.schema.json"
	// relatedTool is the tool of the comparisons, the title of its schema.
	relatedTool = "relate_fiches"
)

// relatedCopy is the generated copy of what the analysis model receives to compare two fiches
// (docs/prompt/related, related-items design D13): the prompt, its version, which is the one of the
// tool too, and the schema of the tool as written. Its keys keep this order.
type relatedCopy struct {
	PromptVersion int             `json:"prompt_version"`
	Fixed         string          `json:"fixed"`
	Tool          json.RawMessage `json:"tool"`
}

// RelatedCopy returns the generated copy of the prompt and the tool of dir (docs/prompt/related),
// which the backend embeds as it does those of the captures.
func RelatedCopy(dir string) ([]byte, error) {
	files := os.DirFS(dir)
	source, err := fs.ReadFile(files, relatedPromptFile)
	if err != nil {
		return nil, fmt.Errorf("read the comparison prompt: %w", err)
	}
	prompt, err := readPrompt(source)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", relatedPromptFile, err)
	}
	tool, err := fs.ReadFile(files, relatedToolFile)
	if err != nil {
		return nil, fmt.Errorf("read the comparison tool: %w", err)
	}
	if err := checkTool(tool, relatedTool); err != nil {
		return nil, fmt.Errorf("%s: %w", relatedToolFile, err)
	}
	raw, err := encodeGenerated(relatedCopy{PromptVersion: prompt.PromptVersion, Fixed: prompt.Fixed, Tool: tool})
	if err != nil {
		return nil, fmt.Errorf("encode the comparison prompt: %w", err)
	}
	return raw, nil
}

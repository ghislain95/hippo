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
	relatedTool     = "relate_fiches"
	compareToolFile = "compare.schema.json"
	// compareTool is the tool of the comparisons that a capture note asks for.
	compareTool = "compare_fiches"
)

// relatedCopy is the generated copy of what the analysis model receives to compare two fiches
// (docs/prompt/related, related-items design D13; docs/prompt/compare): the prompt, its version, which is the one of the
// tool too, and the schema of the tool as written. Its keys keep this order.
type relatedCopy struct {
	PromptVersion int             `json:"prompt_version"`
	Fixed         string          `json:"fixed"`
	Tool          json.RawMessage `json:"tool"`
}

// RelatedCopy returns the generated copy of the prompt and the tool of dir (docs/prompt/related),
// which the backend embeds as it does those of the captures.
func RelatedCopy(dir string) ([]byte, error) {
	return toolCopy(dir, relatedToolFile, relatedTool)
}

// CompareCopy returns the generated copy of the prompt and the tool of dir (docs/prompt/compare, RG-158,
// capture-note design D20), as RelatedCopy.
func CompareCopy(dir string) ([]byte, error) {
	return toolCopy(dir, compareToolFile, compareTool)
}

// toolCopy is the copy of the prompt of dir and of its tool name, whose schema is in toolFile.
func toolCopy(dir, toolFile, name string) ([]byte, error) {
	files := os.DirFS(dir)
	source, err := fs.ReadFile(files, relatedPromptFile)
	if err != nil {
		return nil, fmt.Errorf("read the comparison prompt: %w", err)
	}
	prompt, err := readPrompt(source)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", relatedPromptFile, err)
	}
	tool, err := fs.ReadFile(files, toolFile)
	if err != nil {
		return nil, fmt.Errorf("read the comparison tool: %w", err)
	}
	if err := checkTool(tool, name); err != nil {
		return nil, fmt.Errorf("%s: %w", toolFile, err)
	}
	raw, err := encodeGenerated(relatedCopy{PromptVersion: prompt.PromptVersion, Fixed: prompt.Fixed, Tool: tool})
	if err != nil {
		return nil, fmt.Errorf("encode the comparison prompt: %w", err)
	}
	return raw, nil
}

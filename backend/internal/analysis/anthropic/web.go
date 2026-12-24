package anthropic

import (
	"bytes"
	"encoding/json"

	"github.com/ghislain95/hippo/backend/internal/analysis"
)

// This file reads what the web search adds to the answer of a direct call (web-supplement design D8,
// D16), in the shape of its documentation
// (https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool, read on 2026-12-23).

const (
	blockText          = "text"
	blockSearchResult  = "web_search_tool_result"
	citationWebSearch  = "web_search_result_location"
	unknownSearchError = "other"
)

// textBlocks are the text blocks of m, in order, with the pages they cite. A citation that is not of a
// web page, or that cannot be read, is left out: its block then cites less, never more.
func (m *messageBody) textBlocks() []analysis.TextBlock {
	var (
		blocks []analysis.TextBlock
		apart  bool
	)
	for _, block := range m.Content {
		if block.Type != blockText {
			apart = len(blocks) > 0
			continue
		}
		var (
			cited []json.RawMessage
			kept  []analysis.Citation
		)
		if json.Unmarshal(block.Citations, &cited) != nil {
			cited = nil
		}
		for _, raw := range cited {
			var c struct {
				Type      string `json:"type"`
				URL       string `json:"url"`
				Title     string `json:"title"`
				CitedText string `json:"cited_text"`
			}
			if json.Unmarshal(raw, &c) == nil && c.Type == citationWebSearch {
				kept = append(kept, analysis.Citation{URL: c.URL, PageTitle: c.Title, CitedText: c.CitedText})
			}
		}
		blocks = append(blocks, analysis.TextBlock{Text: block.Text, Apart: apart, Citations: kept})
		apart = false
	}
	return blocks
}

// searchErrors are the codes of the searches of m when none of them answered with a list of results: a
// failure comes as one object instead of the list. The code is classed as an error type is, since it
// comes from the answer of the service.
func (m *messageBody) searchErrors() []string {
	var codes []string
	for _, block := range m.Content {
		if block.Type != blockSearchResult {
			continue
		}
		if bytes.HasPrefix(bytes.TrimSpace(block.Content), []byte("[")) {
			return nil
		}
		var failure struct {
			ErrorCode string `json:"error_code"`
		}
		code := unknownSearchError
		if json.Unmarshal(block.Content, &failure) == nil && failure.ErrorCode != "" {
			code = ErrorTypeClass(failure.ErrorCode)
		}
		codes = append(codes, code)
	}
	return codes
}

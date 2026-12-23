package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
)

// maxAnswer bounds what is read of an answer to find its blocks.
const maxAnswer = 4 << 20

// block is a text of an answer, or a search it made.
type block struct {
	search bool
	text   string // the words of a search, "" when they could not be read
	// citations is how many the text came with, those that the service would not read included.
	citations int
}

// answerBlocks is an HTTP transport that keeps the blocks of the last answer, in order. The service of Hippo
// neither keeps nor logs the words of a search: only this command, whose cases are public, reads them.
type answerBlocks struct {
	next   http.RoundTripper
	blocks []block
}

func (a *answerBlocks) last() []block { return a.blocks }

// RoundTrip implements http.RoundTripper.
func (a *answerBlocks) RoundTrip(req *http.Request) (*http.Response, error) {
	a.blocks = nil
	res, err := a.next.RoundTrip(req)
	if err != nil || res.StatusCode != http.StatusOK {
		return res, err
	}
	// A body that breaks is not an error here: the caller reads the same one and says so.
	head, _ := io.ReadAll(io.LimitReader(res.Body, maxAnswer))
	rest := res.Body
	res.Body = struct {
		io.Reader
		io.Closer
	}{io.MultiReader(bytes.NewReader(head), rest), rest}
	var answer struct {
		Content []struct {
			Type      string            `json:"type"`
			Text      string            `json:"text"`
			Citations []json.RawMessage `json:"citations"`
			Name      string            `json:"name"`
			Input     struct {
				Query string `json:"query"`
			} `json:"input"`
		} `json:"content"`
	}
	_ = json.Unmarshal(head, &answer) // what is read is for a report: nothing is no failure
	for _, b := range answer.Content {
		switch {
		case b.Type == "text":
			a.blocks = append(a.blocks, block{text: b.Text, citations: len(b.Citations)})
		case b.Type == "server_tool_use" && b.Name == "web_search":
			a.blocks = append(a.blocks, block{search: true, text: b.Input.Query})
		}
	}
	return res, nil
}

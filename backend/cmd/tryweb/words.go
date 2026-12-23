package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
)

// maxAnswer bounds what is read of an answer to find the words of its searches.
const maxAnswer = 4 << 20

// searchWords is an HTTP transport that keeps the words of the searches of the last answer, which the
// service of Hippo neither keeps nor logs: only this command, whose cases are public, reads them.
type searchWords struct {
	next  http.RoundTripper
	words []string
}

func (s *searchWords) last() []string { return s.words }

// RoundTrip implements http.RoundTripper.
func (s *searchWords) RoundTrip(req *http.Request) (*http.Response, error) {
	s.words = nil
	res, err := s.next.RoundTrip(req)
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
			Type  string `json:"type"`
			Name  string `json:"name"`
			Input struct {
				Query string `json:"query"`
			} `json:"input"`
		} `json:"content"`
	}
	_ = json.Unmarshal(head, &answer) // the words read are for a report: none is no failure
	for _, block := range answer.Content {
		if block.Type == "server_tool_use" && block.Name == "web_search" && block.Input.Query != "" {
			s.words = append(s.words, block.Input.Query)
		}
	}
	return res, nil
}

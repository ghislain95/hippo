package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"
)

// refusalMessageBytes bounds what is read of the answer to a refused request.
const refusalMessageBytes = 64 << 10

// refusalPrinter prints the message of each request the AI service refuses (4xx), which the
// service of Hippo never keeps since it may quote the request. Here it goes to the terminal of the
// person who runs the eval set, never to a report nor a log: without it, a schema the API refuses
// cannot be understood.
type refusalPrinter struct {
	next http.RoundTripper
	out  io.Writer
}

func (p refusalPrinter) RoundTrip(req *http.Request) (*http.Response, error) {
	res, err := p.next.RoundTrip(req)
	if err != nil || res.StatusCode < 400 || res.StatusCode >= 500 {
		return res, err
	}
	head, err := io.ReadAll(io.LimitReader(res.Body, refusalMessageBytes))
	if err != nil {
		return res, nil //nolint:nilerr // the caller reads the same broken body and says so
	}
	rest := res.Body
	res.Body = struct {
		io.Reader
		io.Closer
	}{io.MultiReader(bytes.NewReader(head), rest), rest}
	var answer struct {
		Error struct {
			Message string `json:"message"`
		} `json:"error"`
	}
	if json.Unmarshal(head, &answer) == nil && answer.Error.Message != "" {
		_, _ = fmt.Fprintf(p.out, "the AI service refuses (%d): %.1000s\n", res.StatusCode, answer.Error.Message)
	}
	return res, nil
}

// newHTTPClient is the client of the paid runs: bounded like the service's, its refusals printed.
func newHTTPClient(out io.Writer) *http.Client {
	return &http.Client{Transport: refusalPrinter{
		next: &http.Transport{
			TLSHandshakeTimeout: 15 * time.Second, ResponseHeaderTimeout: 5 * time.Minute, ForceAttemptHTTP2: true,
		},
		out: out,
	}}
}

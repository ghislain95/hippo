package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// What the likely cost of a call is made of: the input as the trial of the linked fiches measured it, within
// 2 %, and an estimate of the answer.
const (
	bytesPerToken = 2.38
	toolTokens    = 325
	likelyAnswer  = 350
)

func likelyUSD(body []byte) float64 {
	return analysis.CallCost(analysis.Usage{Input: int64(float64(len(body))/bytesPerToken) + toolTokens, Output: likelyAnswer}, prices)
}

// request is the request of the service for p, checked: it holds the two fiches of p and nothing else.
func (t *trial) request(p pair) (r analysis.CompareRequest, err error) {
	here, hereErr := p.Here.fiche()
	other, otherErr := p.Other.fiche()
	if err := errors.Join(hereErr, otherErr); err != nil {
		return r, err
	}
	r, ok, err := analysis.NewCompareRequest(model, t.compare, here, other)
	if err != nil {
		return r, err
	}
	if !ok {
		return r, errors.New("a fiche is too long to be compared")
	}
	return r, p.holdsAlone(r.Body)
}

// holdsAlone is an error when the message of body is not the two fiches of p, each on its side.
func (p pair) holdsAlone(body []byte) error {
	var request struct {
		Messages []struct {
			Content []struct {
				Text string `json:"text"`
			} `json:"content"`
		} `json:"messages"`
	}
	if err := json.Unmarshal(body, &request); err != nil {
		return err
	}
	if len(request.Messages) != 1 || len(request.Messages[0].Content) != 1 {
		return errors.New("the request has not one message of one text")
	}
	type fiche struct {
		Title string `json:"titre"`
		Text  string `json:"texte"`
	}
	type fiches struct {
		Here  fiche `json:"ici"`
		Other fiche `json:"autre"`
	}
	var sent fiches
	decoder := json.NewDecoder(bytes.NewReader([]byte(request.Messages[0].Content[0].Text)))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&sent); err != nil {
		return err
	}
	if want := (fiches{fiche{p.Here.Title, p.Here.text()}, fiche{p.Other.Title, p.Other.text()}}); sent != want || decoder.More() {
		return errors.New("the request holds something else than the two fiches")
	}
	return nil
}

// expectations checks that the service would keep each expected row of p, and returns those that it would
// keep too with their columns swapped: a small figure or a word that both fiches say. Only the reader of the
// report sees such a swap.
func (p pair) expectations(r analysis.CompareRequest) (blind []expectedRow, err error) {
	keeps := func(here, other string) (bool, error) {
		input, err := json.Marshal(map[string]any{"comparable": true, "rows": []map[string]string{{"aspect": "Point", "here": here, "other": other}}})
		if err != nil {
			return false, err
		}
		reading := r.Read(analysis.Result{StopReason: "tool_use", ToolCalls: []analysis.ToolCall{{Name: prompt.CompareFiches, Input: input}}})
		return len(reading.Rows) == 1, nil
	}
	for _, row := range p.Expected.Rows {
		kept, err := keeps(row.Here, row.Other)
		if err != nil {
			return nil, err
		}
		if !kept {
			return nil, fmt.Errorf("the service would refuse the expected row %q, %q", row.Here, row.Other)
		}
		swapped, err := keeps(row.Other, row.Here)
		if err != nil {
			return nil, err
		}
		if swapped {
			blind = append(blind, row)
		}
	}
	return blind, nil
}

// reply is what the AI service answered, read for the report only: what counts is what the service keeps.
type reply struct {
	comparable *bool // nil when it does not say
	rows       []store.ComparedRow
	stop       string // stop_reason
	raw        string // the inputs of the calls of the tool, and the text beside them
}

func replyOf(answer analysis.Result) reply {
	said := reply{stop: answer.StopReason}
	var raw bytes.Buffer
	for _, call := range answer.ToolCalls {
		raw.Write(call.Input)
		raw.WriteByte('\n')
	}
	raw.WriteString(answer.Text)
	said.raw = string(bytes.TrimSpace(raw.Bytes()))
	if len(answer.ToolCalls) > 0 {
		var input struct {
			Comparable *bool `json:"comparable"`
			Rows       []struct {
				Aspect string `json:"aspect"`
				Here   string `json:"here"`
				Other  string `json:"other"`
			} `json:"rows"`
		}
		if json.Unmarshal(answer.ToolCalls[0].Input, &input) == nil {
			said.comparable = input.Comparable
			for _, row := range input.Rows {
				said.rows = append(said.rows, store.ComparedRow{Aspect: row.Aspect, Here: row.Here, Other: row.Other})
			}
		}
	}
	return said
}

// ask plays p once, as the service does. An error means that no call left; the result holds what was spent,
// and why there is no answer.
func (t *trial) ask(ctx context.Context, p pair) (result, error) {
	r := result{pair: p}
	request, err := t.request(p)
	if err != nil {
		return r, err
	}
	r.bytes, r.reservedUSD = len(request.Body), request.HighestCost(prices)
	// The margin is for the sum of floats.
	if t.spent+r.reservedUSD > t.maxUSD+1e-9 {
		return r, errCap
	}
	if err := ctx.Err(); err != nil {
		return r, err
	}
	calling, cancel := context.WithTimeout(ctx, analysis.RelateTimeout)
	defer cancel()
	start := time.Now()
	answer, err := t.analyzer.Message(calling, bytes.NewReader(request.Body), int64(len(request.Body)))
	r.took = time.Since(start)
	if err != nil {
		var rejected *analysis.RejectedError
		if r.err = err; !errors.As(err, &rejected) {
			r.costUSD = r.reservedUSD // it may have been billed
		}
		return r, nil
	}
	r.usage, r.costUSD = answer.Usage, analysis.CallCost(answer.Usage, prices)
	r.reply, r.reading = replyOf(answer), request.Read(answer)
	return r, nil
}

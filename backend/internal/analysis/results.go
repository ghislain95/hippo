package analysis

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/analysis/schema"
	"github.com/ghislain95/hippo/backend/internal/fiche"
	"github.com/ghislain95/hippo/backend/internal/naming"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file reads and applies the results of one batch of a user (apply-batch-results, design
// D2 to D8): its state is asked, its results file read one line at a time, each line settled in
// its own transaction, and the batch closed with its tokens and cost once every line was read.
// It builds no request and never calls CreateBatch (RG-12). Pass.Follow (design D1) runs it for
// every batch to follow, under the pass mutex.

const (
	// DefaultQueryTimeout bounds the state query of a batch, the SDK's retries included
	// (design D1).
	DefaultQueryTimeout = time.Minute
	// DefaultReadTimeout bounds the read and the application of a batch's results (design D1).
	DefaultReadTimeout = 10 * time.Minute
)

// Outcomes of a followed batch, logged in the field outcome of the follow-up line (design D14).
const (
	followInProgress    = "in_progress"
	followEnded         = "ended"
	followUnavailable   = "results_unavailable"
	followPollFailed    = "poll_failed"
	followReadFailed    = "read_failed"
	followNotInProgress = "not_in_progress"
)

// Outcomes of one item's result (design D4, D14), and the reason classes of an invalid response
// (design D5; the database steps answer store.Reject*). Classes only: never a value of the
// response nor a message of the validator.
const (
	itemAnalyzed = "analyzed"
	itemInvalid  = "invalid"
	itemCut      = "cut"
	itemTooLong  = "too_long"
	itemErrored  = "errored"
	itemRequeued = "requeued"
	itemDeleted  = "deleted"
	itemUnknown  = "unknown"

	reasonStopReason = "stop_reason"
	reasonToolCalls  = "tool_calls"
	reasonTooFewTags = "too_few_tags"
	reasonSchema     = "schema"
	reasonEnvelope   = "envelope_version"

	// errorTypeStore is the error type of a write of the store that failed (design D8, As built
	// tranche C).
	errorTypeStore = "store"
)

// minTags is the number of distinct tags a response holds at least, once normalised (RG-58).
const minTags = 2

// followReport is what following one batch did: the fields of its log line (design D14).
type followReport struct {
	BatchID, AnthropicBatchID string
	Outcome                   string
	Counts                    followCounts
	// Tokens are the sums over the succeeded lines read (all of them once the batch is ended;
	// those of the most complete cut read for a batch closed as unavailable).
	Tokens  Usage
	CostUSD float64
	// Status and ErrorType are those of a failed query (poll_failed, read_failed).
	Status    int
	ErrorType string
	// Err is an error of the store or of the read, logged by its class; never a message of the
	// AI service.
	Err error
	// RecordErr is the error of the store when the tokens of a cut read could not be recorded:
	// logged on its own, with the error type store, never joined to the read's error.
	RecordErr error
	// Items are the outcomes of the lines applied, in order, for the debug lines.
	Items []itemReport
}

// followCounts are the counts by outcome of a followed batch.
type followCounts struct {
	Analyzed, Invalid, Cut, TooLong, Errored, Requeued, Failed, Deleted, Unknown int
	UnreadableLines, WithoutResult                                               int
	// RemovedMembers counts the unknown members removed from the responses, empty or repeating their
	// fiche (RG-35, haiku-5-5 design D5, free-sections design D11); their names are never logged.
	RemovedMembers int
	// MovedMembers counts the unknown members that became free sections of their fiche (RG-103,
	// free-sections design D15); their names are never logged.
	MovedMembers int
	// FichesAsText counts the fiches written as a text and read all the same (RG-35, free-sections
	// design D11).
	FichesAsText int
	// RemovedLinks counts the links removed from the fiches (RG-37, haiku-5-5 design D12).
	RemovedLinks int
	// LeftOutCategories counts the other categories of the responses left out (RG-50,
	// analysis-prompt-13 design D5); their ids are never logged.
	LeftOutCategories int
	// EmptiedLeftOut and EmptiedAdded count the texts of the capture notes that the responses gave and
	// that were not kept (RG-155, capture-note design D2); they are never logged.
	EmptiedLeftOut, EmptiedAdded int
	// EmptiedSearch and EmptiedCompare count the requests of the capture notes that the responses gave and
	// that were not kept (RG-158); they are never logged either.
	EmptiedSearch, EmptiedCompare int
}

// itemReport is the outcome of one line: the item id, the outcome class, and the reason class
// of an invalid response or the API error type of an errored request. Err is the error of a
// valid response the store could not write, settled with store.OutcomeStorageFailed instead
// (logged as the invalid class with ErrorType store, design.md D8); it names ids and columns
// at most. RemovedMembers is the number of unknown members removed from the response, MovedMembers that of
// those that became free sections, FicheAsText tells that its fiche was written as a text,
// RemovedLinks that of the links removed from its fiche, LeftOutCategories that of its other
// categories left out, Emptied which texts and requests of the capture note were not kept. Rejected tells a response
// to ask again at once (RG-35, haiku-5-5 design D11): rejected, not a refusal of the model, its item not
// failed.
type itemReport struct {
	ItemID, Outcome, Reason, ErrorType string
	RemovedMembers, RemovedLinks       int
	MovedMembers, LeftOutCategories    int
	Emptied                            emptiedTexts
	FicheAsText                        bool
	Rejected                           bool
	Err                                error
}

// followBatch follows the batch b of userID once (design D1, D8): a batch still processing is
// left as it is; an ended one is read and applied, then closed with its tokens and cost; one
// whose results the service no longer serves is closed with the tokens already read. A failed
// query changes nothing. The caller holds the pass mutex and has an Analyzer.
func (p *Pass) followBatch(ctx context.Context, userID string, b store.Batch) followReport {
	report := followReport{BatchID: b.ID}
	if b.AnthropicBatchID == nil {
		// No writer leaves an accepted batch without its Anthropic id; such a row cannot be
		// asked for, and would block the user for good (design D1, As built tranche B).
		p.closeUnavailable(ctx, userID, b, &report)
		return report
	}
	report.AnthropicBatchID = *b.AnthropicBatchID

	qctx, cancel := context.WithTimeout(ctx, p.cfg.QueryTimeout)
	state, err := p.cfg.Analyzer.GetBatch(qctx, *b.AnthropicBatchID)
	cancel()
	switch {
	case errors.Is(err, ErrResultsUnavailable):
		p.closeUnavailable(ctx, userID, b, &report)
		return report
	case err != nil:
		report.Outcome = followPollFailed
		queryFailure(&report, err)
		return report
	case state.Processing != ProcessingEnded:
		report.Outcome = followInProgress
		return report
	}

	rctx, cancel := context.WithTimeout(ctx, p.cfg.ReadTimeout)
	defer cancel()
	results, err := p.cfg.Analyzer.Results(rctx, *b.AnthropicBatchID)
	switch {
	case errors.Is(err, ErrResultsUnavailable):
		p.closeUnavailable(ctx, userID, b, &report)
		return report
	case err != nil:
		report.Outcome = followReadFailed
		queryFailure(&report, err)
		return report
	}
	defer func() { _ = results.Close() }() // read only: what was read is applied already

	lines, err := p.applyResults(rctx, userID, b, results, &report)
	if err != nil {
		// A cut read: the tokens read so far are kept when this read went further than the
		// recorded one; the next occasion reads again from the start (design D8).
		report.Outcome = followReadFailed
		switch {
		case report.Err == nil:
			report.Err = err
			queryFailure(&report, err)
		case errors.Is(report.Err, context.DeadlineExceeded):
			report.ErrorType = "timeout" // a write cut by the bound of the read
		case errors.Is(report.Err, context.Canceled):
			report.ErrorType = "stopped"
		default:
			report.ErrorType = errorTypeStore // a write failed: report.Err is its error
		}
		wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
		defer cancel()
		if _, rerr := p.cfg.Store.RecordCutRead(wctx, userID, b.ID, batchTokens(report.Tokens), lines); rerr != nil {
			report.RecordErr = rerr
		}
		return report
	}

	wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	closed, err := p.cfg.Store.CloseBatch(wctx, userID, b.ID, batchTokens(report.Tokens), BatchCost(report.Tokens, p.cfg.Prices), state.EndedAt)
	switch {
	case errors.Is(err, store.ErrNotFound):
		report.Outcome = followNotInProgress
	case err != nil:
		report.Outcome, report.Err, report.ErrorType = followReadFailed, err, errorTypeStore
	default:
		report.Outcome, report.CostUSD, report.Counts.WithoutResult = followEnded, closed.CostUSD, closed.Requeued
	}
	return report
}

// closeUnavailable closes the batch b of userID whose results are no longer served, with the
// tokens of the most complete cut read (decision 1, design D8).
func (p *Pass) closeUnavailable(ctx context.Context, userID string, b store.Batch, report *followReport) {
	wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	// The batch row keeps the sum of both cache-write durations: priced as 5-minute writes, the
	// only duration the requests set (design D8, As built tranche A).
	closed, err := p.cfg.Store.CloseBatchUnavailable(wctx, userID, b.ID, func(t store.BatchTokens) float64 {
		return BatchCost(usageOf(t), p.cfg.Prices)
	})
	switch {
	case errors.Is(err, store.ErrNotFound):
		report.Outcome = followNotInProgress
	case err != nil:
		report.Outcome, report.Err, report.ErrorType = followReadFailed, err, errorTypeStore
	default:
		report.Outcome, report.CostUSD = followUnavailable, closed.CostUSD
		report.Tokens, report.Counts.WithoutResult = usageOf(closed.Tokens), closed.Requeued
	}
}

// queryFailure records in report the status and the error type of a failed query, never its
// message.
func queryFailure(report *followReport, err error) {
	var query *QueryError
	switch {
	case errors.As(err, &query):
		report.Status, report.ErrorType = query.Status, query.Type
	case errors.Is(err, context.DeadlineExceeded):
		report.ErrorType = "timeout"
	case errors.Is(err, context.Canceled):
		report.ErrorType = "stopped"
	default:
		report.ErrorType = "transport"
	}
}

// applyResults reads every line of results and settles each item (design D4). It returns the
// number of lines read, and an error when the read was cut or a write failed: the batch then
// stays open. The tokens of every succeeded line are summed, whatever its outcome.
func (p *Pass) applyResults(ctx context.Context, userID string, b store.Batch, results ResultReader, report *followReport) (int, error) {
	sameEnvelope := b.EnvelopeVersion == p.cfg.Prompt.EnvelopeVersion
	lines := 0
	for {
		result, err := results.Next()
		switch {
		case errors.Is(err, io.EOF):
			return lines, nil
		case errors.Is(err, ErrUnreadableLine):
			lines++
			report.Counts.UnreadableLines++
			continue
		case err != nil:
			return lines, fmt.Errorf("read results: %w", err)
		}
		lines++
		var costUSD float64
		switch result.Kind {
		case ResultSucceeded:
			report.Tokens = report.Tokens.Add(result.Usage)
			costUSD = BatchCost(result.Usage, p.cfg.Prices)
		case ResultErrored, ResultExpired, ResultCanceled:
		default:
			// The reader refuses any other kind; a line of another kind is unreadable all the
			// same, its item settled by the closing.
			report.Counts.UnreadableLines++
			continue
		}
		item, err := p.applyResult(ctx, userID, batchTarget(b.ID, costUSD), sameEnvelope, result)
		if err != nil {
			err = cutByContext(ctx, err)
			report.Err = err
			return lines, err
		}
		report.count(item)
		report.Items = append(report.Items, item.itemReport)
	}
}

// cutByContext returns err, a write that failed under ctx, joined to the error of ctx when ctx
// is done: such a write was cut by the bound of the read or by the stop, whatever the store
// answered. database/sql rolls a transaction back once its context ends, and the next statement
// answers sql.ErrTxDone, not the context's error.
func cutByContext(ctx context.Context, err error) error {
	if cerr := ctx.Err(); cerr != nil && !errors.Is(err, cerr) {
		return fmt.Errorf("%w: %w", err, cerr)
	}
	return err
}

// appliedItem is the outcome of one line and whether its item ended failed.
type appliedItem struct {
	itemReport
	failed bool
}

// count adds item to the counts of report.
func (r *followReport) count(item appliedItem) {
	c := &r.Counts
	switch item.Outcome {
	case itemAnalyzed:
		c.Analyzed++
	case itemInvalid:
		c.Invalid++
	case itemCut:
		c.Cut++
	case itemTooLong:
		c.TooLong++
	case itemErrored:
		c.Errored++
	case itemRequeued:
		c.Requeued++
	case itemDeleted:
		c.Deleted++
	default:
		c.Unknown++
	}
	if item.failed {
		c.Failed++
	}
	c.RemovedMembers += item.RemovedMembers
	c.MovedMembers += item.MovedMembers
	if item.FicheAsText {
		c.FichesAsText++
	}
	c.RemovedLinks += item.RemovedLinks
	c.LeftOutCategories += item.LeftOutCategories
	if item.Emptied.leftOut {
		c.EmptiedLeftOut++
	}
	if item.Emptied.added {
		c.EmptiedAdded++
	}
	if item.Emptied.search {
		c.EmptiedSearch++
	}
	if item.Emptied.compare {
		c.EmptiedCompare++
	}
}

// resultTarget is where a result comes from: a line of the batch batchID, or the answer of a
// direct call (call set: the versions its request was built with, note, the capture note it held, nil for
// none, and images, the number of images its item had then), analyze-and-retry design D3.
// costUSD is what a line was billed, for its item (RG-105); recordCall gives that of a call.
type resultTarget struct {
	batchID string
	costUSD float64
	call    *store.Provenance
	note    *string
	images  int
}

// batchTarget is the target of a line of the batch batchID billed costUSD.
func batchTarget(batchID string, costUSD float64) resultTarget {
	return resultTarget{batchID: batchID, costUSD: costUSD}
}

// callTarget is the target of the answer of a direct call built with prov, whose request was written from
// item, as it was read then.
func callTarget(prov store.Provenance, item store.AnalysisQueueItem) resultTarget {
	return resultTarget{call: &prov, note: item.UserNote, images: len(item.Assets)}
}

// settle writes outcome on the item of userID for the target.
func (p *Pass) settle(ctx context.Context, userID, itemID string, target resultTarget, outcome store.Outcome) (store.Settlement, error) {
	if target.call != nil {
		return p.cfg.Store.SettleCall(ctx, userID, itemID, outcome)
	}
	return p.cfg.Store.SettleItem(ctx, userID, target.batchID, itemID, outcome, target.costUSD)
}

// write writes the valid response a on the item of userID for the target.
func (p *Pass) write(ctx context.Context, userID, itemID string, target resultTarget, a store.Analysis) (store.AnalysisWrite, error) {
	if target.call != nil {
		a.SentNote, a.SentImages = target.note, target.images
		return p.cfg.Store.WriteCallAnalysis(ctx, userID, itemID, *target.call, a)
	}
	return p.cfg.Store.WriteAnalysis(ctx, userID, target.batchID, itemID, target.costUSD, a)
}

// applyResult decides the outcome of one result and writes it in one store transaction (design
// D4): for a line of a batch, only while the item of userID is still submitted in that batch
// and not deleted; for a direct call, while the item is extracted, analyzed or failed and not
// deleted (analyze-and-retry design D3). The same code serves both: no copy of the validation
// nor of the writes.
func (p *Pass) applyResult(ctx context.Context, userID string, target resultTarget, sameEnvelope bool, r Result) (appliedItem, error) {
	item := appliedItem{itemReport: itemReport{ItemID: r.CustomID}}
	settle := func(outcome store.Outcome, class string) (appliedItem, error) {
		settled, err := p.settle(ctx, userID, r.CustomID, target, outcome)
		if err != nil {
			return appliedItem{}, err
		}
		item.Outcome, item.failed = settledClass(settled, class), settled == store.SettledFailed
		if outcome == store.OutcomeCut && settled == store.SettledFailed {
			item.Outcome = itemTooLong
		}
		return item, nil
	}

	switch r.Kind {
	case ResultErrored:
		item.ErrorType = r.ErrorType
		return settle(store.OutcomeErrored, itemErrored)
	case ResultExpired, ResultCanceled:
		return settle(store.OutcomeRequeue, itemRequeued)
	case ResultSucceeded:
	default:
		return appliedItem{}, fmt.Errorf("result of item %s: unknown kind", r.CustomID) // applyResults never passes one
	}
	if !sameEnvelope {
		// Validated against another envelope than the one it was asked with: sent again
		// without an attempt counted (design D4).
		item.Reason = reasonEnvelope
		return settle(store.OutcomeRequeue, itemRequeued)
	}
	if r.StopReason == "max_tokens" {
		return settle(store.OutcomeCut, itemCut)
	}
	a, repaired, reason := p.validate(r)
	item.RemovedMembers, item.MovedMembers, item.FicheAsText = repaired.Removed, repaired.Moved, repaired.FicheAsText
	if reason != "" {
		item.Reason = reason
		settled, err := settle(store.OutcomeInvalid, itemInvalid)
		settled.Rejected = settled.Outcome == itemInvalid && !settled.failed && r.StopReason != "refusal"
		return settled, err
	}
	var written store.AnalysisWrite
	allowed, links, err := p.withItsItem(ctx, userID, r.CustomID, a)
	if err == nil {
		written, err = p.write(ctx, userID, r.CustomID, target, allowed)
	}
	if err != nil {
		if ctx.Err() != nil || errors.Is(err, context.Canceled) || errors.Is(err, context.DeadlineExceeded) {
			return appliedItem{}, err // a cut read: read again at the next occasion
		}
		// A write that fails for another reason may fail again at every read, which would
		// leave the batch open and block the next nights for good: the item is settled once
		// with one attempt and storage_failed, so that it fails after its third attempt and the
		// batch closes. When that write fails too (the store is down), the read is cut (design
		// D8, As built tranche C).
		settled, serr := settle(store.OutcomeStorageFailed, itemInvalid)
		if serr != nil {
			return appliedItem{}, errors.Join(err, serr)
		}
		settled.ErrorType, settled.Err = errorTypeStore, err
		return settled, nil
	}
	item.Reason, item.failed = written.Reason, written.Settlement == store.SettledFailed
	item.Outcome = settledClass(written.Settlement, itemAnalyzed)
	if written.Reason != "" {
		item.Outcome = settledClass(written.Settlement, itemInvalid)
		item.Rejected = item.Outcome == itemInvalid && !item.failed
		return item, nil
	}
	if written.Settlement == store.SettledAnalyzed {
		item.RemovedLinks, item.LeftOutCategories, item.Emptied = links, written.LeftOutCategories, emptiedBy(a, written)
	}
	return item, nil
}

// settledClass is the outcome class of a settlement: unknown or deleted when nothing was
// written, class otherwise.
func settledClass(settled store.Settlement, class string) string {
	switch settled {
	case store.SettledNotSubmitted:
		return itemUnknown
	case store.SettledDeleted:
		return itemDeleted
	}
	return class
}

// validate runs the steps of the validation that need no database (design D5), in order, and
// returns the analysis to write or the reason class of the first failure, with what was repaired in
// the response. The input of the tool call is never logged nor
// stored when it fails, nor is the validator's message.
func (p *Pass) validate(r Result) (a store.Analysis, repaired schema.Repaired, reason string) {
	// 1. The stop reason of a tool call: the model may answer with text only.
	if r.StopReason != "tool_use" {
		return store.Analysis{}, repaired, reasonStopReason
	}
	// 2. Exactly one call, to classify_item, whatever the text blocks.
	if len(r.ToolCalls) != 1 || r.ToolCalls[0].Name != toolName {
		return store.Analysis{}, repaired, reasonToolCalls
	}
	// The tags of the message are put back in its texts first: the message showed them with another sign
	// (capture-note design D5).
	input := restoredAnswer(r.ToolCalls[0].Input)
	// 3. A JSON object without a repeated member: it would be validated once, by its last value,
	// while the stored fiche keeps both.
	if _, ok := decodeObject(input); !ok || schema.HasRepeatedMember(input) {
		return store.Analysis{}, repaired, reasonSchema
	}
	// Then a fiche written as a text read, its unknown members that are empty, or that repeat its fiche,
	// removed, as the empty other form of the type or of the category, and the empty strings that stand
	// for null replaced (RG-35, haiku-5-5 design D5, D13, free-sections design D11, analysis-prompt-13
	// design D12), after the check above so that a removal never hides a repeated member.
	repaired, err := p.validator.Repair(input, factcheck.Repeats)
	if err != nil {
		return store.Analysis{}, schema.Repaired{}, reasonSchema
	}
	input = repaired.Answer
	answer, ok := decodeObject(input)
	if !ok {
		return store.Analysis{}, repaired, reasonSchema
	}
	// 4. Its tags normalised before the schema (RG-58, decision 2).
	tags, isStrings := normaliseTags(answer["tags"])
	if isStrings {
		if len(tags) < minTags {
			return store.Analysis{}, repaired, reasonTooFewTags
		}
		list := make([]any, len(tags))
		for i, tag := range tags {
			list[i] = tag
		}
		answer["tags"] = list
	}
	// 5. The bundled schema, compiled once.
	if err := p.validator.Validate(answer); err != nil {
		return store.Analysis{}, repaired, reasonSchema
	}
	// 6. The typed fields, the fiche version and the search text.
	a, ok = p.typed(input, tags)
	if !ok {
		return store.Analysis{}, repaired, reasonSchema
	}
	return a, repaired, ""
}

// decodeObject decodes raw as one JSON object, numbers kept as json.Number for the schema.
func decodeObject(raw json.RawMessage) (map[string]any, bool) {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	var v any
	if err := dec.Decode(&v); err != nil {
		return nil, false
	}
	if _, err := dec.Token(); !errors.Is(err, io.EOF) {
		return nil, false // data after the value
	}
	object, ok := v.(map[string]any)
	return object, ok
}

// normaliseTags normalises the tags of an answer when they are an array of strings: each by
// naming.Tag, empty results dropped, duplicates dropped keeping the first (RG-58). Any other
// shape is left to the schema (isStrings false).
func normaliseTags(value any) (tags []string, isStrings bool) {
	list, ok := value.([]any)
	if !ok {
		return nil, false
	}
	seen := map[string]bool{}
	for _, v := range list {
		s, ok := v.(string)
		if !ok {
			return nil, false
		}
		tag := naming.Tag(s)
		if tag == "" || seen[tag] {
			continue
		}
		seen[tag] = true
		tags = append(tags, tag)
	}
	return tags, true
}

// answer is the classify_item input once it passed the schema.
type answer struct {
	Type struct {
		Key      *string `json:"key"`
		Proposed *struct {
			Key    string `json:"key"`
			Name   string `json:"name"`
			Reason string `json:"reason"`
		} `json:"proposed"`
	} `json:"type"`
	Category struct {
		ID       *int64 `json:"id"`
		Proposed *struct {
			Name        string `json:"name"`
			ParentID    *int64 `json:"parent_id"`
			Description string `json:"description"`
			Reason      string `json:"reason"`
		} `json:"proposed"`
	} `json:"category"`
	// Numbers rather than integers: one that fits no id is no category, not a rejection.
	SecondaryCategoryIDs []json.Number   `json:"secondary_category_ids"`
	Subjects             []string        `json:"subjects"`
	WebQuestion          *string         `json:"web_question"`
	NoteLeftOut          *string         `json:"note_left_out"`
	NoteAdded            *string         `json:"note_added"`
	NoteSearch           *string         `json:"note_search"`
	NoteCompare          *string         `json:"note_compare"`
	Title                string          `json:"title"`
	Fiche                json.RawMessage `json:"fiche"`
	Language             string          `json:"language"`
	Freshness            string          `json:"freshness"`
	ContentOK            bool            `json:"content_ok"`
	ContentIssue         *string         `json:"content_issue"`
}

// typed decodes the fields of an input that passed the schema (design D5 step 5). The fiche is
// kept as the model wrote it, compacted, so that its search text follows its order.
func (p *Pass) typed(input json.RawMessage, tags []string) (store.Analysis, bool) {
	var in answer
	if err := json.Unmarshal(input, &in); err != nil {
		return store.Analysis{}, false
	}
	var compact bytes.Buffer
	if err := json.Compact(&compact, in.Fiche); err != nil {
		return store.Analysis{}, false
	}
	var head struct {
		Template string `json:"template"`
	}
	if err := json.Unmarshal(compact.Bytes(), &head); err != nil {
		return store.Analysis{}, false
	}
	version, ok := p.validator.FicheVersion(head.Template)
	if !ok {
		return store.Analysis{}, false
	}
	text, err := fiche.SearchText(compact.Bytes())
	if err != nil {
		return store.Analysis{}, false
	}
	a := store.Analysis{
		Template: head.Template, Tags: tags, Title: in.Title, FicheJSON: compact.Bytes(), SearchText: text,
		Language: in.Language, Freshness: in.Freshness, ContentOK: in.ContentOK, ContentIssue: in.ContentIssue,
		SchemaVersion: version, Subjects: subjects(in.Subjects), WebQuestion: in.WebQuestion,
		NoteLeftOut: written(in.NoteLeftOut), NoteAdded: written(in.NoteAdded), Asks: asksOf(in.NoteSearch, in.NoteCompare),
	}
	for _, id := range in.SecondaryCategoryIDs {
		n, err := id.Int64()
		if err != nil {
			n = 0 // the id of no category: left out and counted like any unknown one
		}
		a.SecondaryCategoryIDs = append(a.SecondaryCategoryIDs, n)
	}
	switch {
	case in.Type.Proposed != nil:
		a.Type.Proposed = &store.ProposedType{Key: in.Type.Proposed.Key, Name: in.Type.Proposed.Name, Reason: in.Type.Proposed.Reason}
	case in.Type.Key != nil:
		a.Type.Key = *in.Type.Key
	default:
		return store.Analysis{}, false
	}
	switch c := in.Category; {
	case c.Proposed != nil:
		a.Category.Proposed = &store.ProposedCategory{
			Name: c.Proposed.Name, ParentID: c.Proposed.ParentID, Description: c.Proposed.Description, Reason: c.Proposed.Reason,
		}
	case c.ID != nil:
		a.Category.ID = *c.ID
	default:
		return store.Analysis{}, false
	}
	return a, true
}

// batchTokens are the token sums of u as a batch row records them: both cache-write durations
// summed (design D12).
func batchTokens(u Usage) store.BatchTokens {
	return store.BatchTokens{Input: u.Input, Output: u.Output, CacheCreation: u.CacheWrite5m + u.CacheWrite1h, CacheRead: u.CacheRead}
}

// usageOf reads the token sums of a batch row, its cache writes as 5-minute ones.
func usageOf(t store.BatchTokens) Usage {
	return Usage{Input: t.Input, Output: t.Output, CacheWrite5m: t.CacheCreation, CacheRead: t.CacheRead}
}

// newValidator compiles the bundled schema once, for the pass.
func newValidator() (*schema.Validator, error) {
	v, err := schema.Compile()
	if err != nil {
		return nil, fmt.Errorf("analysis pass: %w", err)
	}
	return v, nil
}

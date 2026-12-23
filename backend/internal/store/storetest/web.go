package storetest

import (
	"context"
	"database/sql"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// WebModel is the model of the web searches these helpers write.
const WebModel = "claude-web-test"

// Cited is a sentence of a supplement that cites the pages at urls, each named by its host.
func Cited(t testing.TB, text string, urls ...string) store.WebSentence {
	t.Helper()
	sentence := store.WebSentence{Text: text}
	for _, address := range urls {
		u, err := url.Parse(address)
		if err != nil {
			t.Fatalf("address of a page: %v", err)
		}
		sentence.Sources = append(sentence.Sources, store.WebSource{Site: strings.TrimPrefix(u.Hostname(), "www."), URL: address})
	}
	return sentence
}

// Supplement writes, through the store, what a web search about the analysed public link itemID of userID
// found.
func Supplement(t testing.TB, st *store.Store, userID, itemID string, sentences ...store.WebSentence) {
	t.Helper()
	ctx := context.Background()
	item, err := st.Item(ctx, userID, itemID)
	if err != nil {
		t.Fatalf("read item %s: %v", itemID, err)
	}
	if item.AnalyzedAt == nil {
		t.Fatalf("item %s has no analysis: it cannot be searched", itemID)
	}
	written, err := st.WriteWebSupplement(ctx, userID, store.WebResult{
		ItemID: itemID, AnalyzedAt: *item.AnalyzedAt, Sentences: sentences, Model: WebModel, PromptVersion: 1,
	})
	if err != nil || !written {
		t.Fatalf("WriteWebSupplement = %t, %v; want the supplement written", written, err)
	}
}

// WebColumns are the columns of an item about the web that no function of the store gives back.
type WebColumns struct {
	Supplement, Text, Model, SearchText string
	PromptVersion                       int64
	// AnalyzedAt is the analysis whose search is over, as stored, "" before any.
	AnalyzedAt string
	Removed    bool
}

// Web reads, read-only, the columns of the item itemID of userID about the web, NULL as empty.
func Web(t testing.TB, path, userID, itemID string) WebColumns {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	var c WebColumns
	if err := db.QueryRowContext(context.Background(),
		`SELECT COALESCE(web_supplement, ''), web_text, COALESCE(web_model, ''), search_text, COALESCE(web_prompt_version, 0),
		        COALESCE(web_analyzed_at, ''), web_removed FROM items WHERE user_id = ? AND id = ?`, userID, itemID).
		Scan(&c.Supplement, &c.Text, &c.Model, &c.SearchText, &c.PromptVersion, &c.AnalyzedAt, &c.Removed); err != nil {
		t.Fatalf("read the web columns of item %s: %v", itemID, err)
	}
	return c
}

// SetWebQuestion gives, by SQL, the item itemID of userID the question to search question: an analysis
// gives one to a link only (RG-34), and no route answers it, so that its revision does not move.
func SetWebQuestion(t testing.TB, path, userID, itemID, question string) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the statement below is committed when Exec returns
	result, err := db.ExecContext(context.Background(),
		`UPDATE items SET web_question = ? WHERE user_id = ? AND id = ?`, question, userID, itemID)
	if err != nil {
		t.Fatalf("give a question: %v", err)
	}
	if n, err := result.RowsAffected(); err != nil || n != 1 {
		t.Fatalf("item %s: %d rows written, %v; want one", itemID, n, err)
	}
}

// WebCall is a row of web_calls: one web search about an item (RG-143).
type WebCall struct {
	ItemID, Model string
	// AnalyzedAt is the analysis of the item that the search follows.
	AnalyzedAt time.Time
	// Searches, InputTokens and OutputTokens are nil until the call is settled.
	Searches, InputTokens, OutputTokens *int64
	CostUSD                             float64
	CreatedAt                           time.Time
}

// WebCalls reads, read-only, every web search of userID in the order they were reserved: no function of
// the store reads them but their sum.
func WebCalls(t testing.TB, path, userID string) []WebCall {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(context.Background(),
		`SELECT item_id, model, analyzed_at, searches, input_tokens, output_tokens, cost_usd, created_at
		   FROM web_calls WHERE user_id = ? ORDER BY id`, userID)
	if err != nil {
		t.Fatalf("read web calls: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var calls []WebCall
	for rows.Next() {
		var (
			c                 WebCall
			analysed, created sql.Null[string]
		)
		if err := rows.Scan(&c.ItemID, &c.Model, &analysed, &c.Searches, &c.InputTokens, &c.OutputTokens, &c.CostUSD, &created); err != nil {
			t.Fatalf("read web calls: %v", err)
		}
		c.AnalyzedAt, c.CreatedAt = *storedDate(t, analysed), *storedDate(t, created)
		calls = append(calls, c)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read web calls: %v", err)
	}
	return calls
}

// InsertWebCall records, by SQL, a settled web search of userID about itemID, which may not exist, sent
// at sentAt and that cost costUSD: its cost counts in the month all the same.
func InsertWebCall(t testing.TB, path, userID, itemID string, sentAt time.Time, costUSD float64) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the statement below is committed when Exec returns
	date := sentAt.UTC().Format(store.TimeLayout)
	if _, err := db.ExecContext(context.Background(),
		`INSERT INTO web_calls (user_id, item_id, analyzed_at, model, searches, input_tokens, output_tokens, cost_usd, created_at)
		 VALUES (?, ?, ?, ?, 1, 15000, 1200, ?, ?)`, userID, itemID, date, WebModel, costUSD, date); err != nil {
		t.Fatalf("insert a web call: %v", err)
	}
}

// SetWebColumns gives, by SQL, the item itemID of userID every column about the web: a supplement of one
// sentence, text, the analysis of at searched, and the mark of a removal. No function of the store writes
// both the supplement and that mark, nor any of them on an item without analysis.
func SetWebColumns(t testing.TB, path, userID, itemID string, at time.Time, text string) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the statement below is committed when Exec returns
	date := at.UTC().Format(store.TimeLayout)
	if _, err := db.ExecContext(context.Background(),
		`UPDATE items SET web_supplement = json_object('sentences', json_array(json_object('text', ?1, 'sources',
		          json_array(json_object('site', 'orane.example', 'url', 'https://orane.example/'))))),
		        web_text = ?1, web_searched_at = ?2, web_model = ?3, web_prompt_version = 1, web_analyzed_at = ?2, web_removed = 1
		 WHERE user_id = ?4 AND id = ?5`, text, date, WebModel, userID, itemID); err != nil {
		t.Fatalf("give the columns of the web: %v", err)
	}
}

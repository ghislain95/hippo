package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

// This file keeps what the AI finds on the web about a public link, apart from its fiche (E9-12, RG-143,
// web-supplement design D6, D9, D10): the web_* columns of items. Nothing else of the item moves but its
// revision, so that the sync brings it again.

// Bounds of a supplement (RG-143).
const (
	MaxWebSentences = 6
	MaxWebSentence  = 300 // characters of a sentence
	MaxWebSources   = 3   // pages of a sentence
	MaxWebURL       = 2000
	maxWebSite      = 253 // characters of a host name
)

var (
	// ErrWebRemoved: the user removed the supplement of the item, which is never searched again (RG-143).
	ErrWebRemoved = errors.New("web supplement removed by the user")
	// ErrNotALink: a note or an image is never searched.
	ErrNotALink = errors.New("item that is no link")
)

// WebSupplement is what the AI found on the web about an item (Item.web_supplement).
type WebSupplement struct {
	SearchedAt time.Time
	Sentences  []WebSentence
}

// WebSentence is a sentence of a supplement, with the pages it cites. Its members are those stored.
type WebSentence struct {
	Text    string      `json:"text"`
	Sources []WebSource `json:"sources"`
}

// WebSource is a page cited by a sentence: its host without « www. », and its address.
type WebSource struct {
	Site string `json:"site"`
	URL  string `json:"url"`
}

// WebResult is what a web search about an item found.
type WebResult struct {
	ItemID     string
	AnalyzedAt time.Time // the analysis whose question was searched
	// Sentences are empty when nothing was found.
	Sentences     []WebSentence
	Model         string
	PromptVersion int
}

func (r WebResult) valid() error {
	switch {
	case r.ItemID == "" || r.AnalyzedAt.IsZero():
		return errors.New("the item and its analysis are required")
	case len(r.Sentences) == 0:
		return nil
	case r.Model == "" || r.PromptVersion < 1:
		return errors.New("the model and the prompt version are required")
	case len(r.Sentences) > MaxWebSentences:
		return errors.New("too many sentences")
	}
	for _, sentence := range r.Sentences {
		if err := sentence.valid(); err != nil {
			return err
		}
	}
	return nil
}

func (s WebSentence) valid() error {
	switch {
	case !utf8.ValidString(s.Text) || strings.TrimSpace(s.Text) != s.Text || strings.ContainsFunc(s.Text, breaksLine):
		return errors.New("a sentence that is not one line of text")
	case s.Text == "" || utf8.RuneCountInString(s.Text) > MaxWebSentence:
		return errors.New("a sentence out of its bounds")
	case len(s.Sources) == 0 || len(s.Sources) > MaxWebSources:
		return errors.New("a sentence without a page, or with too many")
	}
	for _, page := range s.Sources {
		host, ok := PublicHost(page.URL)
		switch {
		case !ok:
			return errors.New("the address of a page is no public web address") // never the address: it is content
		case page.Site != strings.TrimPrefix(host, "www."):
			return errors.New("the name of a site is not the host of its page") // it is what the user trusts (RG-145)
		}
	}
	return nil
}

// breaksLine tells a character that ends a line or is not text.
func breaksLine(r rune) bool {
	return unicode.IsControl(r) || unicode.In(r, unicode.Zl, unicode.Zp)
}

// localNames end the names of a local network, which nobody else can open.
var localNames = []string{".local", ".localhost", ".localdomain", ".internal", ".lan", ".home", ".home.arpa"}

// PublicHost is the host of an http or https address that anyone may open, which a supplement may cite: a
// name with a dot in its ASCII form (« xn--… »), so that one that imitates another shows, without
// credentials nor port, that is no name of a local network. The address has MaxWebURL characters at most.
func PublicHost(address string) (host string, ok bool) {
	u, err := url.Parse(address)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.User != nil || len(address) > MaxWebURL {
		return "", false
	}
	labels := strings.Split(u.Host, ".")
	if len(labels) < 2 || slices.Contains(labels, "") || len(u.Host) > maxWebSite || strings.ContainsFunc(u.Host, func(r rune) bool {
		return (r < 'a' || r > 'z') && (r < '0' || r > '9') && r != '-' && r != '.'
	}) {
		return "", false
	}
	// A last label that starts with a digit ends an IP address, short or coded ones included (« 127.1 »,
	// « 0x7f.1 »): no public name has one.
	if last := labels[len(labels)-1]; last[0] >= '0' && last[0] <= '9' {
		return "", false
	}
	return u.Host, !slices.ContainsFunc(localNames, func(end string) bool { return strings.HasSuffix(u.Host, end) })
}

// storedSupplement is the JSON of items.web_supplement, and of item_requests.sentences.
type storedSupplement struct {
	Sentences []WebSentence `json:"sentences"`
}

// storedSentences are the sentences of a storedSupplement stored as raw, nil without any.
func storedSentences(raw sql.Null[string]) ([]WebSentence, error) {
	if !raw.Valid {
		return nil, nil
	}
	var stored storedSupplement
	if err := json.Unmarshal([]byte(raw.V), &stored); err != nil {
		return nil, err
	}
	return stored.Sentences, nil
}

// readSupplement is the supplement stored as raw and searchedAt, nil without any.
func readSupplement(raw, searchedAt sql.Null[string]) (*WebSupplement, error) {
	if !raw.Valid {
		return nil, nil
	}
	sentences, err := storedSentences(raw)
	if err != nil {
		return nil, fmt.Errorf("web_supplement: %w", err)
	}
	searched, err := parseTime(searchedAt.V)
	if err != nil {
		return nil, fmt.Errorf("web_searched_at: %w", err)
	}
	return &WebSupplement{SearchedAt: searched, Sentences: sentences}, nil
}

// WriteWebSupplement writes what a web search about an item of userID found, dated by the clock of the
// store, in place of an older supplement; without a sentence it leaves the older one as it is. Either way
// the search of this analysis is over. It reads the item again first: one now private, deleted, analysed
// again, kept alone or whose supplement the user removed gets nothing, and written is false (RG-12,
// RG-79, RG-143). A capture note changed meanwhile stops nothing: the search has left without it. Nothing
// else of the item moves, neither fiche, analysis date, reading nor corrections (RG-37, RG-70); a
// supplement brings it in the next sync, the end of a search that found nothing does not.
func (s *Store) WriteWebSupplement(ctx context.Context, userID string, r WebResult) (written bool, err error) {
	if err := r.valid(); err != nil {
		return false, fmt.Errorf("write web supplement: %w", err)
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return false, fmt.Errorf("write web supplement: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	if _, err := readSearched(ctx, tx, userID, r.ItemID, r.AnalyzedAt); SearchWithdrawn(err) {
		return false, nil
	} else if err != nil {
		return false, fmt.Errorf("write web supplement: %w", err)
	}
	if err := s.writeSearched(ctx, tx, userID, r); err != nil {
		return false, fmt.Errorf("write web supplement of item %s: %w", r.ItemID, err)
	}
	if err := tx.Commit(); err != nil {
		return false, fmt.Errorf("write web supplement: %w", err)
	}
	return true, nil
}

// writeSearched ends the search of an analysis inside tx, with its supplement when it found one.
func (s *Store) writeSearched(ctx context.Context, tx *sql.Tx, userID string, r WebResult) error {
	if len(r.Sentences) == 0 {
		_, err := tx.ExecContext(ctx, `UPDATE items SET web_analyzed_at = analyzed_at WHERE user_id = ? AND id = ?`, userID, r.ItemID)
		return err
	}
	stored, err := json.Marshal(storedSupplement{r.Sentences})
	if err != nil {
		return err
	}
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return err
	}
	date := s.now().UTC().Format(TimeLayout)
	if _, err := tx.ExecContext(ctx,
		`UPDATE items SET web_supplement = ?, web_searched_at = ?, web_model = ?, web_prompt_version = ?,
		        web_analyzed_at = analyzed_at, updated_at = ?, change_seq = ?
		 WHERE user_id = ? AND id = ?`,
		string(stored), date, r.Model, r.PromptVersion, date, seq, userID, r.ItemID); err != nil {
		return err
	}
	return writeWebText(ctx, tx, userID, r.ItemID)
}

// asked is what an analysed link asks the web, as stored.
type asked struct{ question, note *string }

// readSearched reads the item itemID of userID again inside tx, and returns its question and its capture
// note. Its error says what keeps it from being searched, or from getting what a search found
// (SearchWithdrawn): an item unknown, deleted or another user's (ErrNotFound), private (ErrPrivate,
// RG-12), a note or an image (ErrNotALink), a link kept alone (ErrLinkOnly, RG-125), one whose supplement
// the user removed (ErrWebRemoved), or analysed again since analyzedAt (ErrAnalyzedAgain).
func readSearched(ctx context.Context, tx *sql.Tx, userID, itemID string, analyzedAt time.Time) (asked, error) {
	var (
		kind                       string
		private, linkOnly, removed bool
		analysed, question, note   sql.Null[string]
	)
	err := tx.QueryRowContext(ctx,
		`SELECT kind, is_private, link_only, web_removed, analyzed_at, web_question, user_note FROM items
		 WHERE user_id = ? AND id = ? AND deleted_at IS NULL`, userID, itemID).
		Scan(&kind, &private, &linkOnly, &removed, &analysed, &question, &note)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return asked{}, ErrNotFound
	case err != nil:
		return asked{}, fmt.Errorf("read an item searched: %w", err)
	case private:
		return asked{}, ErrPrivate
	case kind != "link":
		return asked{}, ErrNotALink
	case linkOnly:
		return asked{}, ErrLinkOnly
	case removed:
		return asked{}, ErrWebRemoved
	case !analysed.Valid || analysed.V != analyzedAt.UTC().Format(TimeLayout):
		return asked{}, ErrAnalyzedAgain
	}
	return asked{question: ptr(question), note: ptr(note)}, nil
}

// SearchWithdrawn tells whether err says that an item may not be searched on the web any more, having
// changed since it was read, rather than a failure of the database.
func SearchWithdrawn(err error) bool {
	return slices.ContainsFunc([]error{ErrNotFound, ErrPrivate, ErrNotALink, ErrLinkOnly, ErrWebRemoved, ErrAnalyzedAgain, ErrWebAsksOther},
		func(refusal error) bool { return errors.Is(err, refusal) })
}

// RemoveWebSupplement removes for good the supplement of the item itemID of userID, private or not: it is
// erased, and the item is never searched again (RG-143). The item comes in the next sync. A supplement
// removed already writes nothing. An item without any, like one unknown, deleted or another user's, is
// ErrNotFound (RG-90).
func (s *Store) RemoveWebSupplement(ctx context.Context, userID, itemID string) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("remove web supplement: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	var present, removed bool
	err = tx.QueryRowContext(ctx,
		`SELECT web_supplement IS NOT NULL, web_removed FROM items WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
		userID, itemID).Scan(&present, &removed)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return ErrNotFound
	case err != nil:
		return fmt.Errorf("remove web supplement: %w", err)
	case removed:
		return nil
	case !present:
		return ErrNotFound
	}
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return fmt.Errorf("remove web supplement: %w", err)
	}
	if _, err := tx.ExecContext(ctx,
		`UPDATE items SET web_supplement = NULL, web_searched_at = NULL, web_model = NULL, web_prompt_version = NULL,
		        web_removed = 1, updated_at = ?, change_seq = ?
		 WHERE user_id = ? AND id = ?`,
		s.now().UTC().Format(TimeLayout), seq, userID, itemID); err != nil {
		return fmt.Errorf("remove web supplement of item %s: %w", itemID, err)
	}
	if err := writeWebText(ctx, tx, userID, itemID); err != nil {
		return fmt.Errorf("remove web supplement: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("remove web supplement: %w", err)
	}
	return nil
}

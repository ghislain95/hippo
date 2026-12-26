package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

// This file keeps the pairs of items whose fiches were compared, and the links between them (E9-11,
// RG-144, RG-145, related-items design D3, D7, D9). A pair is one row of related_items, the item
// captured first on one side and the other on the other: the ids are ULIDs drawn at the capture. A link
// changes nothing of its items but what they answer: their revision advances, so that the sync brings
// them again, and no other column moves.

// States of a pair (related_items.state).
const (
	RelationLinked  = "linked"
	RelationNone    = "none"    // compared, without link
	RelationRemoved = "removed" // a link the user removed, for good
)

// What the other item of a link is to the one that carries it.
const (
	CompletedBy = "completed_by" // captured after it
	Completes   = "completes"    // captured before it
)

// MaxAdds is the length of the sentence of a link, in characters.
const MaxAdds = 200

var (
	// ErrAnalyzedAgain: an item has another analysis than the one whose fiche was read.
	ErrAnalyzedAgain = errors.New("item analysed again since its fiche was read")
	// ErrLinkRemoved: the user removed the link of the two items, for good (RG-144).
	ErrLinkRemoved = errors.New("link removed by the user")
	// ErrPairWaits: the two items were compared, or one was private, since their last analyses: they wait
	// for the next one (RG-144).
	ErrPairWaits = errors.New("pair that waits for a new analysis")
)

// RelatedItem is a link of an item with another one of the same user.
type RelatedItem struct {
	ItemID   string // the other item
	Relation string // CompletedBy or Completes
	Adds     string // what the item captured last brings, in one sentence of the AI (RG-145)
}

// Compared is an item as a comparison read it: a new analysis makes it another fiche.
type Compared struct {
	ID         string
	AnalyzedAt time.Time
}

// Relation is what a comparison of two items answered.
type Relation struct {
	Older, Newer Compared // in the order of their capture
	// Adds is the sentence of the link, "" when the comparison makes none.
	Adds          string
	Model         string
	PromptVersion int
}

func (r Relation) valid() error {
	switch {
	case r.Older.ID == "" || r.Older.ID >= r.Newer.ID:
		return errors.New("two items are required, the one captured first first")
	case r.Model == "" || r.PromptVersion < 1:
		return errors.New("the model and the prompt version are required")
	case r.Adds == "":
		return nil
	case !utf8.ValidString(r.Adds) || strings.TrimSpace(r.Adds) != r.Adds || strings.ContainsAny(r.Adds, "\r\n"):
		return errors.New("a sentence that is not one line of text")
	case utf8.RuneCountInString(r.Adds) > MaxAdds:
		return errors.New("a sentence over its bound")
	}
	return nil
}

// WriteRelation writes what the comparison of two items of userID answered: a link, or a pair without
// link, in place of what an earlier comparison said. It reads both items again first: when one of them
// is now private, deleted, a link alone or analysed again, when one was private since, or when the user
// removed their link meanwhile, nothing is written and written is false (RG-12, RG-79, RG-144). A link made, replaced or
// undone brings both items in the next sync; a pair that has none, neither. Nothing else of the items
// moves: neither fiche, analysis date, reading nor corrections (RG-70).
func (s *Store) WriteRelation(ctx context.Context, userID string, r Relation) (written bool, err error) {
	if err := r.valid(); err != nil {
		return false, fmt.Errorf("write relation: %w", err)
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return false, fmt.Errorf("write relation: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	before, err := readPair(ctx, tx, userID, r.Older, r.Newer)
	if PairWithdrawn(err) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("write relation: %w", err)
	}
	now := s.now()
	// An analysis may be dated a little after the clock (nextAnalysisDate): the pair is dated after both,
	// so that comparing it with the date of an analysis tells whether it judged this one.
	decided := now
	for _, analysed := range []time.Time{r.Older.AnalyzedAt, r.Newer.AnalyzedAt} {
		if analysed.After(decided) {
			decided = analysed
		}
	}
	state := RelationNone
	if r.Adds != "" {
		state = RelationLinked
	}
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO related_items (user_id, older_id, newer_id, state, adds, prompt_version, model, decided_at)
		 VALUES (?, ?, ?, ?, NULLIF(?, ''), ?, ?, ?)
		 ON CONFLICT (older_id, newer_id) DO UPDATE SET state = excluded.state, adds = excluded.adds,
		   prompt_version = excluded.prompt_version, model = excluded.model, decided_at = excluded.decided_at`,
		userID, r.Older.ID, r.Newer.ID, state, r.Adds, r.PromptVersion, r.Model, decided.UTC().Format(TimeLayout)); err != nil {
		return false, fmt.Errorf("write relation: %w", err)
	}
	if state == RelationLinked || before == RelationLinked {
		if err := advanceItems(ctx, tx, userID, []string{r.Older.ID, r.Newer.ID}, now); err != nil {
			return false, fmt.Errorf("write relation: %w", err)
		}
	}
	if err := tx.Commit(); err != nil {
		return false, fmt.Errorf("write relation: %w", err)
	}
	return true, nil
}

// RemoveRelation removes for good the link between two items of userID, whichever is named first: its
// sentence is erased, and the pair stays as removed, so that it is never compared nor linked again
// (RG-144). Both items come in the next sync. A pair without link becomes removed too, and brings
// neither item: the app may still show a link that an analysis or a privacy undid since its last sync,
// and the next analysis would make it again. A link removed already writes nothing. Two items never
// compared, like an item unknown, deleted or another user's, are ErrNotFound (RG-90): the pairs of an
// item go with it, so that a pair found joins two live items.
func (s *Store) RemoveRelation(ctx context.Context, userID, itemID, otherID string) error {
	older, newer := min(itemID, otherID), max(itemID, otherID)
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("remove relation: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	state, _, err := relationState(ctx, tx, userID, older, newer)
	switch {
	case err != nil:
		return fmt.Errorf("remove relation: %w", err)
	case state == RelationRemoved:
		return nil
	case state == "":
		return ErrNotFound
	}
	now := s.now()
	if _, err := tx.ExecContext(ctx,
		`UPDATE related_items SET state = '`+RelationRemoved+`', adds = NULL, decided_at = ?
		 WHERE user_id = ? AND older_id = ? AND newer_id = ?`,
		now.UTC().Format(TimeLayout), userID, older, newer); err != nil {
		return fmt.Errorf("remove relation: %w", err)
	}
	if state == RelationLinked {
		if err := advanceItems(ctx, tx, userID, []string{older, newer}, now); err != nil {
			return fmt.Errorf("remove relation: %w", err)
		}
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("remove relation: %w", err)
	}
	return nil
}

// relationState returns the state of a pair of userID and its date as stored, "" for two items never
// compared.
func relationState(ctx context.Context, db querier, userID, olderID, newerID string) (state, decidedAt string, err error) {
	err = db.QueryRowContext(ctx, `SELECT state, decided_at FROM related_items WHERE user_id = ? AND older_id = ? AND newer_id = ?`,
		userID, olderID, newerID).Scan(&state, &decidedAt)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return "", "", fmt.Errorf("read a pair of items: %w", err)
	}
	return state, decidedAt, nil
}

// readPair reads two items of userID again inside tx, and returns the state of their pair. Its error
// says what keeps them from being compared or linked (PairWithdrawn): an item unknown, deleted or another
// user's (ErrNotFound), private (ErrPrivate, RG-12), a link alone (ErrLinkOnly, RG-125) or analysed
// again since its fiche was read (ErrAnalyzedAgain), a link the user removed (ErrLinkRemoved), or a pair
// without link since both analyses (ErrPairWaits): either was made private meanwhile, public again or
// not (madePrivate).
func readPair(ctx context.Context, tx *sql.Tx, userID string, older, newer Compared) (state string, err error) {
	var last string // the last of the two analyses
	for _, c := range []Compared{older, newer} {
		analysed, err := readCompared(ctx, tx, userID, c)
		if err != nil {
			return "", err
		}
		last = max(last, analysed)
	}
	state, decidedAt, err := relationState(ctx, tx, userID, older.ID, newer.ID)
	switch {
	case err != nil:
		return "", err
	case state == RelationRemoved:
		return "", ErrLinkRemoved
	case state == RelationNone && decidedAt >= last:
		return "", ErrPairWaits
	}
	return state, nil
}

// readCompared reads the item c of userID again inside tx, and returns the date of its analysis as stored. Its
// error says what keeps its fiche from leaving, or from giving anything to an answer: ErrNotFound,
// ErrPrivate, ErrLinkOnly or ErrAnalyzedAgain, as readPair tells them.
func readCompared(ctx context.Context, tx *sql.Tx, userID string, c Compared) (analysed string, err error) {
	var (
		private, linkOnly bool
		at                sql.Null[string]
	)
	err = tx.QueryRowContext(ctx,
		`SELECT is_private, link_only, analyzed_at FROM items
		 WHERE user_id = ? AND id = ? AND deleted_at IS NULL`, userID, c.ID).Scan(&private, &linkOnly, &at)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return "", ErrNotFound
	case err != nil:
		return "", fmt.Errorf("read an item compared: %w", err)
	case private:
		return "", ErrPrivate
	case linkOnly:
		return "", ErrLinkOnly
	case !at.Valid || at.V != c.AnalyzedAt.UTC().Format(TimeLayout):
		return "", ErrAnalyzedAgain
	}
	return at.V, nil
}

// PairWithdrawn tells whether err says that two items may not be compared any more, one of them having
// changed since they were read, rather than a failure of the database.
func PairWithdrawn(err error) bool {
	return slices.ContainsFunc([]error{ErrNotFound, ErrPrivate, ErrLinkOnly, ErrAnalyzedAgain, ErrLinkRemoved, ErrPairWaits},
		func(refusal error) bool { return errors.Is(err, refusal) })
}

// madePrivate applies to the item itemID of userID, just made private inside tx, what its privacy
// takes away: a queued reanalysis (RG-14), the requests of its note that wait (RG-158), its links, and what
// its fiche gave to the comparisons of other items, these items coming in the next sync (RG-144). The three
// writers of the privacy call it, so that no sentence drawn from a private item stays in the fiche of
// another one. Its pairs stay, without link: public again, the item is linked by a new analysis
// only, and the answer of a comparison that has left makes no link (readPair). The revision of the item
// itself is its caller's.
func madePrivate(ctx context.Context, tx *sql.Tx, userID, itemID string, now time.Time) error {
	if err := cancelQueuedReanalysis(ctx, tx, userID, []string{itemID}); err != nil {
		return err
	}
	linked, err := linkedWith(ctx, tx, userID, itemID)
	if err != nil {
		return err
	}
	if err := pairsLeft(ctx, tx, userID, itemID, now); err != nil {
		return err
	}
	if err := pairsWait(ctx, tx, userID, itemID, nil, now); err != nil {
		return err
	}
	if err := cancelWaitingRequests(ctx, tx, userID, itemID, now); err != nil {
		return err
	}
	compared, err := leaveComparisons(ctx, tx, userID, itemID, now)
	if err != nil {
		return err
	}
	again, err := askAgain(ctx, tx, userID, itemID, now)
	if err != nil {
		return err
	}
	return advanceItems(ctx, tx, userID, slices.Concat(linked, compared, again), now)
}

// dropRelations deletes every pair of the item itemID of userID, just deleted inside tx, and returns the
// other items that lose a link: their revision is its caller's.
func dropRelations(ctx context.Context, tx *sql.Tx, userID, itemID string) ([]string, error) {
	linked, err := linkedWith(ctx, tx, userID, itemID)
	if err != nil {
		return nil, err
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM related_items WHERE user_id = ? AND (older_id = ? OR newer_id = ?)`,
		userID, itemID, itemID); err != nil {
		return nil, fmt.Errorf("delete the links of item %s: %w", itemID, err)
	}
	return linked, nil
}

// advanceItems gives each item of ids of userID a revision of its own inside tx, one even when ids names it
// twice, for a change of what it answers that is no column of its row.
func advanceItems(ctx context.Context, tx *sql.Tx, userID string, ids []string, now time.Time) error {
	for _, id := range slices.Compact(slices.Sorted(slices.Values(ids))) {
		seq, err := nextChangeSeq(ctx, tx)
		if err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx,
			`UPDATE items SET updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
			now.UTC().Format(TimeLayout), seq, userID, id); err != nil {
			return fmt.Errorf("advance item %s: %w", id, err)
		}
	}
	return nil
}

// loadLinks reads the links of items in bulk and sets them on each item, the other item captured last
// first (RG-144).
func loadLinks(ctx context.Context, db querier, userID string, items []Item) error {
	return inChunks(userID, items, func(in string, args []any, index map[string]int) error {
		return bulkLinks(ctx, db, in, args, func(itemID string, link RelatedItem, _ string) {
			item := &items[index[itemID]]
			item.Related = append(item.Related, link)
		})
	})
}

// bulkLinks gives to add each link of the items of in, a list of placeholders bound to args after the
// user (RG-90), with the title of the other item; of an item, the other captured last first.
func bulkLinks(ctx context.Context, db querier, in string, args []any, add func(itemID string, link RelatedItem, title string)) error {
	rows, err := db.QueryContext(ctx,
		`SELECT r.older_id AS item_id, r.newer_id AS other_id, '`+CompletedBy+`', r.adds, i.title
		   FROM related_items r JOIN items i ON i.id = r.newer_id AND i.user_id = r.user_id AND i.deleted_at IS NULL
		  WHERE r.user_id = ? AND r.older_id IN `+in+` AND r.state = '`+RelationLinked+`'
		 UNION ALL
		 SELECT r.newer_id, r.older_id, '`+Completes+`', r.adds, i.title
		   FROM related_items r JOIN items i ON i.id = r.older_id AND i.user_id = r.user_id AND i.deleted_at IS NULL
		  WHERE r.user_id = ? AND r.newer_id IN `+in+` AND r.state = '`+RelationLinked+`'
		 ORDER BY item_id, other_id DESC`, slices.Concat(args, args)...)
	if err != nil {
		return fmt.Errorf("list links: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	for rows.Next() {
		var (
			itemID, title string
			link          RelatedItem
		)
		if err := rows.Scan(&itemID, &link.ItemID, &link.Relation, &link.Adds, &title); err != nil {
			return fmt.Errorf("list links: %w", err)
		}
		add(itemID, link, title)
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("list links: %w", err)
	}
	return nil
}

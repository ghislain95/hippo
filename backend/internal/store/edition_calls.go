package store

import (
	"context"
	"errors"
	"fmt"
	"math"
	"time"
)

// The calls to the AI that write the morning editions (RG-121, news-writing design D4).

// Steps of an edition: its four requests to the AI.
const (
	EditionSortGeneral  = "sort_general"
	EditionSortTech     = "sort_tech"
	EditionWriteGeneral = "write_general"
	EditionWriteTech    = "write_tech"
)

var (
	// ErrEditionSends: the request already left as many times that day as it may.
	ErrEditionSends = errors.New("the request of the edition was sent too many times today")
	// ErrEditionCap: the call could make the editions of the month cost more than their cap.
	ErrEditionCap = errors.New("monthly cap of the editions reached")
	// ErrEditionBudget: the call could make the month's spend, captures included, pass the budget
	// (RG-81).
	ErrEditionBudget = errors.New("monthly budget reached")
)

// NewEditionCall is a request of an edition about to leave.
type NewEditionCall struct {
	Date       string    // Paris date of the edition, YYYY-MM-DD
	Step       string    // EditionSortGeneral, EditionSortTech, EditionWriteGeneral or EditionWriteTech
	MaxCostUSD float64   // the highest it can cost
	SentAt     time.Time // within the month of the limits
}

// EditionLimits are what the calls of the editions may not pass. Their zero value refuses every
// call.
type EditionLimits struct {
	From, To  time.Time // the Paris calendar month of the call: [From, To)
	Sends     int       // of one step in one day
	CapUSD    float64   // the editions of the month
	BudgetUSD float64   // the whole spend of the month
}

// EditionTokens are the tokens of an answer.
type EditionTokens struct{ Input, Output int64 }

// ReserveEditionCall records call for userID with its highest cost, and returns its id: the call
// may then leave, once. It is the only guard of what the editions cost (RG-81, RG-121). In one
// write transaction (BEGIN IMMEDIATE), so that two reservations never pass a limit together, it
// refuses with
//   - ErrEditionSends when the step was sent limits.Sends times that day, the calls that cost
//     nothing aside;
//   - ErrEditionCap when the calls of the month and this one could cost more than limits.CapUSD;
//   - ErrEditionBudget when the spend of the month and this call could pass limits.BudgetUSD.
//
// A refusal, like any other error, writes nothing: the call must not leave.
func (s *Store) ReserveEditionCall(ctx context.Context, userID string, call NewEditionCall, limits EditionLimits) (id int64, err error) {
	if err := checkEditionCall(call, limits); err != nil {
		return 0, fmt.Errorf("reserve edition call: %w", err)
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, fmt.Errorf("reserve edition call: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	var (
		sent     int
		editions float64
	)
	if err := tx.QueryRowContext(ctx,
		`SELECT (SELECT COUNT(*) FROM edition_calls WHERE user_id = ?1 AND date = ?2 AND step = ?3 AND cost_usd > 0),
		   (SELECT COALESCE(SUM(cost_usd), 0) FROM edition_calls WHERE user_id = ?1 AND created_at >= ?4 AND created_at < ?5)`,
		userID, call.Date, call.Step, limits.From.UTC().Format(TimeLayout), limits.To.UTC().Format(TimeLayout)).Scan(&sent, &editions); err != nil {
		return 0, fmt.Errorf("reserve edition call: read calls: %w", err)
	}
	month, err := monthSpend(ctx, tx, userID, limits.From, limits.To)
	if err != nil {
		return 0, fmt.Errorf("reserve edition call: %w", err)
	}
	switch {
	case sent >= limits.Sends:
		return 0, fmt.Errorf("reserve edition call: %w", ErrEditionSends)
	case editions+call.MaxCostUSD > limits.CapUSD:
		return 0, fmt.Errorf("reserve edition call: %w", ErrEditionCap)
	case month+call.MaxCostUSD > limits.BudgetUSD:
		return 0, fmt.Errorf("reserve edition call: %w", ErrEditionBudget)
	}
	if err := tx.QueryRowContext(ctx,
		`INSERT INTO edition_calls (user_id, date, step, cost_usd, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id`,
		userID, call.Date, call.Step, call.MaxCostUSD, call.SentAt.UTC().Format(TimeLayout)).Scan(&id); err != nil {
		return 0, fmt.Errorf("reserve edition call: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return 0, fmt.Errorf("reserve edition call: %w", err)
	}
	return id, nil
}

// checkEditionCall refuses what the guards would misjudge: a cost that would not count, a number
// that compares with nothing, a day that no other call has, a call outside the month counted.
func checkEditionCall(call NewEditionCall, limits EditionLimits) error {
	switch {
	case !isCost(call.MaxCostUSD) || call.MaxCostUSD == 0:
		return errors.New("the highest cost must be a positive number")
	case math.IsNaN(limits.CapUSD) || math.IsNaN(limits.BudgetUSD):
		return errors.New("the cap and the budget must be numbers")
	case call.SentAt.Before(limits.From) || !call.SentAt.Before(limits.To):
		return errors.New("the call is sent outside the month of its limits")
	}
	if _, err := time.Parse(time.DateOnly, call.Date); err != nil {
		return fmt.Errorf("date of the edition: %w", err)
	}
	return nil
}

// isCost tells whether usd can be a cost: zero or more, and a finite number.
func isCost(usd float64) bool {
	return usd >= 0 && !math.IsInf(usd, 1)
}

// EditionSends returns how many times the step of the edition of date that left the most has left for
// userID, the calls that cost nothing aside, as ReserveEditionCall counts them: at the limit of a day,
// another try of that edition could not ask for everything again.
func (s *Store) EditionSends(ctx context.Context, userID, date string) (int, error) {
	var most int
	if err := s.db.QueryRowContext(ctx,
		`SELECT COALESCE(MAX(sent), 0) FROM
		   (SELECT COUNT(*) AS sent FROM edition_calls WHERE user_id = ? AND date = ? AND cost_usd > 0 GROUP BY step)`,
		userID, date).Scan(&most); err != nil {
		return 0, fmt.Errorf("count edition calls: %w", err)
	}
	return most, nil
}

// SettleEditionCall replaces the highest cost of the call id of userID by the real one, with its
// tokens: those of the answer, usable or not, or zero for both when the service refused the
// request. Nothing settles a call that may have been billed without an answer: its highest cost
// stays. A call is settled once; a second time, like another user's call, is ErrNotFound.
func (s *Store) SettleEditionCall(ctx context.Context, userID string, id int64, tokens EditionTokens, costUSD float64) error {
	if !isCost(costUSD) || tokens.Input < 0 || tokens.Output < 0 {
		return errors.New("settle edition call: the tokens and the cost must be zero or more")
	}
	result, err := s.db.ExecContext(ctx,
		`UPDATE edition_calls SET input_tokens = ?, output_tokens = ?, cost_usd = ?
		 WHERE id = ? AND user_id = ? AND input_tokens IS NULL`,
		tokens.Input, tokens.Output, costUSD, id, userID)
	if err != nil {
		return fmt.Errorf("settle edition call: %w", err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return fmt.Errorf("settle edition call: %w", err)
	}
	if n == 0 {
		return fmt.Errorf("settle edition call %d: %w", id, ErrNotFound)
	}
	return nil
}

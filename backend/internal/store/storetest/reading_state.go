package storetest

import (
	"context"
	"database/sql"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// SetReading writes, by SQL, the read status (to_read, in_progress, read) and the reading
// position, from 0 to 1, of the item itemID of userID, until E4-03/E5 write them: the tests of
// a reanalysis check that it resets the position only (RG-62). The pin and the annotations come
// from the helpers of read-api (SetPinned, SetAnnotations). The write advances the sequence, as
// a store write of a synced row does.
func SetReading(t testing.TB, path, userID, itemID, status string, progress float64) {
	t.Helper()
	writeSynced(t, path, "set reading", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET read_status = ?, read_progress = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			status, progress, date, seq, userID, itemID)
	})
}

// SetReadProgressAt writes, by SQL, the date at of the last reading write of the item itemID of
// userID, nil for none, with no other reading column: store.UpdateReading writes it only with
// the store's clock and through the rules of RG-75. The tests of the reads of Item and of the
// list, and of a rule that clears it, start from a date of their own. The write advances the
// sequence, as a store write of a synced row does.
func SetReadProgressAt(t testing.TB, path, userID, itemID string, at *time.Time) {
	t.Helper()
	var value *string
	if at != nil {
		date := at.UTC().Format(store.TimeLayout)
		value = &date
	}
	writeSynced(t, path, "set read progress at", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET read_progress_at = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			value, date, seq, userID, itemID)
	})
}

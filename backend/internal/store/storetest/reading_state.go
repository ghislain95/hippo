package storetest

import (
	"context"
	"database/sql"
	"testing"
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

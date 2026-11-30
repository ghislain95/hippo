package storetest

import (
	"context"
	"database/sql"
	"testing"
)

// The helpers of this file write, by SQL, what the user sets on an item while reading it,
// until E4 and E5 write it (reading position and read status: E4-03 and E5; pin and
// annotations: E4 and E5). The tests of a reanalysis check that it keeps them (RG-61) and
// resets the reading position only (RG-62). Each write advances the sequence, as a store write
// of a synced row does.

// SetReading writes the read status (to_read, in_progress, read) and the reading position, from
// 0 to 1, of the item itemID of userID, until E4/E5 writes it.
func SetReading(t testing.TB, path, userID, itemID, status string, progress float64) {
	t.Helper()
	writeSynced(t, path, "set reading", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET read_status = ?, read_progress = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			status, progress, date, seq, userID, itemID)
	})
}

// SetPinned writes the pin of the item itemID of userID, until E4/E5 writes it.
func SetPinned(t testing.TB, path, userID, itemID string, pinned bool) {
	t.Helper()
	value := 0
	if pinned {
		value = 1
	}
	writeSynced(t, path, "set pinned", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET is_pinned = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			value, date, seq, userID, itemID)
	})
}

// SetAnnotations writes the annotations of the item itemID of userID, until E4/E5 writes them.
func SetAnnotations(t testing.TB, path, userID, itemID, annotations string) {
	t.Helper()
	writeSynced(t, path, "set annotations", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET annotations = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			annotations, date, seq, userID, itemID)
	})
}

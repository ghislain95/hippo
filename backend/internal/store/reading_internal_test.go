package store

import (
	"errors"
	"path/filepath"
	"strings"
	"testing"

	"modernc.org/sqlite"
)

func TestMatchExpression(t *testing.T) {
	t.Parallel()
	t.Run("each word is a quoted prefix string, quotes doubled", func(t *testing.T) {
		got := matchExpression([]string{`mo"derne`, "c++", "OR"})
		if want := `"mo""derne"* "c++"* "OR"*`; got != want {
			t.Errorf("matchExpression = %s, want %s", got, want)
		}
	})
}

func TestSearchError(t *testing.T) {
	t.Parallel()
	t.Run("a driver error whose message holds the query loses it", func(t *testing.T) {
		st, err := Open(t.Context(), filepath.Join(t.TempDir(), "hippo.db"))
		if err != nil {
			t.Fatalf("Open: %v", err)
		}
		t.Cleanup(func() { _ = st.Close() })
		_, driverErr := st.db.ExecContext(t.Context(), `SELECT rowid FROM items_fts WHERE items_fts MATCH 'tatin:pomme'`)
		if driverErr == nil || !strings.Contains(driverErr.Error(), "tatin") {
			t.Fatalf("driver error = %v, want a message that quotes the expression", driverErr)
		}
		err = searchError(driverErr)
		var sqliteErr *sqlite.Error
		if strings.Contains(err.Error(), "tatin") || !strings.Contains(err.Error(), "sqlite error 1") || !errors.As(err, &sqliteErr) {
			t.Errorf("searchError = %q, want the SQLite code only, still unwrapping to the driver's error", err)
		}
	})
}

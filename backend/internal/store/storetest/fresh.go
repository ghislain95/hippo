package storetest

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"sync"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// migrated is the image of a new database with every migration applied, built once per test
// binary: replaying the migrations for each test cost most of a test's time under -race
// (docs/dev/testing.md).
var migrated struct {
	once  sync.Once
	image []byte
	err   error
}

// writeFresh writes at path a new database, as store.Open leaves a new file: the migrated image,
// then a new random epoch, so that two new databases are two lives of a database, as two files
// migrated apart are (read-api design D14). store.Open then finds nothing to migrate.
func writeFresh(t testing.TB, path string) {
	t.Helper()
	migrated.once.Do(func() { migrated.image, migrated.err = migratedImage() })
	if migrated.err != nil {
		t.Fatalf("migrated test database: %v", migrated.err)
	}
	if err := os.WriteFile(path, migrated.image, 0o600); err != nil {
		t.Fatalf("write test database: %v", err)
	}
	db := openForWrite(t, path)
	result, err := db.ExecContext(context.Background(),
		`UPDATE database_epoch SET value = lower(hex(randomblob(16))) WHERE id = 1`)
	if err != nil {
		_ = db.Close()
		t.Fatalf("stamp test database epoch: %v", err)
	}
	if n, err := result.RowsAffected(); err != nil || n != 1 {
		_ = db.Close()
		t.Fatalf("stamp test database epoch: %d rows changed (%v), want 1", n, err)
	}
	if err := db.Close(); err != nil {
		t.Fatalf("stamp test database epoch: %v", err)
	}
}

// migratedImage migrates a new database in a directory of its own with store.Open, the
// service's own path, folds its write-ahead log into the file and returns the file's bytes.
func migratedImage() (image []byte, err error) {
	dir, err := os.MkdirTemp("", "hippo-storetest-")
	if err != nil {
		return nil, err
	}
	defer func() { err = errors.Join(err, os.RemoveAll(dir)) }()
	path := filepath.Join(dir, "hippo.db")
	st, err := store.Open(context.Background(), path)
	if err != nil {
		return nil, err
	}
	if err := st.Close(); err != nil {
		return nil, err
	}
	if err := checkpoint(path); err != nil {
		return nil, err
	}
	if info, err := os.Stat(path + "-wal"); err == nil && info.Size() > 0 {
		return nil, fmt.Errorf("write-ahead log of %d bytes left after the checkpoint", info.Size())
	}
	return os.ReadFile(path) //nolint:gosec // the database this function created in its own folder
}

// checkpoint writes every page of the write-ahead log of the database at path into the file
// and empties the log.
func checkpoint(path string) error {
	uri := url.URL{Scheme: "file", OmitHost: true, Path: path}
	db, err := sql.Open("sqlite", uri.String())
	if err != nil {
		return err
	}
	if _, err := db.ExecContext(context.Background(), `PRAGMA wal_checkpoint(TRUNCATE)`); err != nil {
		return errors.Join(err, db.Close())
	}
	return db.Close()
}

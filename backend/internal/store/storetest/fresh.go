package storetest

import (
	"bytes"
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// Image is a database file held in memory, built once per test binary and copied into each new
// database that starts from it: building it again for each test cost most of a test's time under
// -race (docs/dev/testing.md). It records where its epoch lies, which each copy replaces.
type Image struct {
	file    []byte
	epochAt int
}

// migrated is the image of a new database with every migration applied.
var migrated = sync.OnceValues(func() (Image, error) { return NewImage(nil, nil) })

// NewImage migrates a new database in a directory of its own with store.Open, the service's own
// path, reading the time from now (time.Now when nil), runs prepare on its store (when not nil),
// closes it, folds its write-ahead log into the file and returns the file. A test package that
// starts every test from the same prepared database (users, categories) builds it once with
// NewImage, in a sync.OnceValues, and opens copies with OpenImage.
func NewImage(now func() time.Time, prepare func(context.Context, *store.Store) error) (img Image, err error) {
	dir, err := os.MkdirTemp("", "hippo-storetest-")
	if err != nil {
		return Image{}, err
	}
	defer func() { err = errors.Join(err, os.RemoveAll(dir)) }()
	path := filepath.Join(dir, "hippo.db")
	var opts []store.Option
	if now != nil {
		opts = append(opts, store.WithClock(now))
	}
	st, err := store.Open(context.Background(), path, opts...)
	if err != nil {
		return Image{}, err
	}
	if prepare != nil {
		if err := prepare(context.Background(), st); err != nil {
			return Image{}, errors.Join(err, st.Close())
		}
	}
	if err := st.Close(); err != nil {
		return Image{}, err
	}
	epoch, err := checkpoint(path)
	if err != nil {
		return Image{}, err
	}
	if info, err := os.Stat(path + "-wal"); err == nil && info.Size() > 0 {
		return Image{}, fmt.Errorf("write-ahead log of %d bytes left after the checkpoint", info.Size())
	}
	file, err := os.ReadFile(path) //nolint:gosec // the database this function created in its own folder
	if err != nil {
		return Image{}, err
	}
	if len(epoch) != hex.EncodedLen(epochBytes) {
		return Image{}, fmt.Errorf("epoch %q, want %d hex digits", epoch, hex.EncodedLen(epochBytes))
	}
	if n := bytes.Count(file, []byte(epoch)); n != 1 {
		return Image{}, fmt.Errorf("epoch found %d times in the database file, want once", n)
	}
	return Image{file: file, epochAt: bytes.Index(file, []byte(epoch))}, nil
}

// OpenImage returns a store, closed when the test ends, on a new database in t.TempDir() that is
// a copy of img with an epoch of its own, reading the time from now, and the path of the file.
func OpenImage(t testing.TB, img Image, now func() time.Time) (*store.Store, string) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "hippo.db")
	writeImage(t, path, img)
	return openAt(t, path, store.WithClock(now)), path
}

// writeFresh writes at path a new database, as store.Open leaves a new file: the migrated image,
// with a new random epoch. store.Open then finds nothing to migrate.
func writeFresh(t testing.TB, path string) {
	t.Helper()
	img, err := migrated()
	if err != nil {
		t.Fatalf("migrated test database: %v", err)
	}
	writeImage(t, path, img)
}

// writeImage writes at path a copy of img with a new random epoch, so that two new databases are
// two lives of a database, as two files migrated apart are (read-api design D14).
//
// The epoch is written into the copy's bytes, in place of the image's: 32 hex digits for 32 hex
// digits, the record keeps its length and SQLite keeps no checksum of a page. An UPDATE would
// open a connection, which reads the whole schema again, about 15 ms under -race for each new
// database (docs/dev/testing.md). TestNewDatabases proves the result is the database an UPDATE
// gives: the integrity check passes and each new database reads an epoch of its own.
func writeImage(t testing.TB, path string, img Image) {
	t.Helper()
	random := make([]byte, epochBytes)
	if _, err := rand.Read(random); err != nil {
		t.Fatalf("new test database epoch: %v", err)
	}
	file := bytes.Clone(img.file)
	hex.Encode(file[img.epochAt:img.epochAt+hex.EncodedLen(epochBytes)], random)
	if err := os.WriteFile(path, file, 0o600); err != nil {
		t.Fatalf("write test database: %v", err)
	}
}

// epochBytes is the number of random bytes of an epoch: lower(hex(randomblob(16))) in
// migration 00008.
const epochBytes = 16

// checkpoint writes every page of the write-ahead log of the database at path into the file,
// empties the log and returns the database's epoch.
func checkpoint(path string) (epoch string, err error) {
	uri := url.URL{Scheme: "file", OmitHost: true, Path: path}
	db, err := sql.Open("sqlite", uri.String())
	if err != nil {
		return "", err
	}
	ctx := context.Background()
	if _, err := db.ExecContext(ctx, `PRAGMA wal_checkpoint(TRUNCATE)`); err != nil {
		return "", errors.Join(err, db.Close())
	}
	if err := db.QueryRowContext(ctx, `SELECT value FROM database_epoch WHERE id = 1`).Scan(&epoch); err != nil {
		return "", errors.Join(err, db.Close())
	}
	return epoch, db.Close()
}

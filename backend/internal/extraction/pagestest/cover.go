package pagestest

import (
	"context"
	"errors"
	"io"
	"os"
	"path/filepath"
	"sync/atomic"
)

// CoverFolder keeps the files of the covers under Path, as the assets folder does.
type CoverFolder struct {
	Path string
	Full atomic.Bool // no file can be written, as on a full disk
}

// Keep writes r to <userID>/<id>.jpg under Path and returns that name.
func (f *CoverFolder) Keep(_ context.Context, userID, id string, r io.Reader) (string, error) {
	if f.Full.Load() {
		return "", errors.New("no space left on device")
	}
	rel := userID + "/" + id + ".jpg"
	if err := os.MkdirAll(filepath.Join(f.Path, userID), 0o750); err != nil {
		return "", err
	}
	data, err := io.ReadAll(r)
	if err != nil {
		return "", err
	}
	return rel, os.WriteFile(filepath.Join(f.Path, filepath.FromSlash(rel)), data, 0o600)
}

// Open opens the file rel, of a captured image as of a cover. Its error names no file.
func (f *CoverFolder) Open(rel string) (*os.File, error) {
	file, err := os.Open(filepath.Join(f.Path, filepath.FromSlash(rel)))
	if err != nil {
		return nil, errors.New("no such file or directory")
	}
	return file, nil
}

// Remove removes the file that Keep named rel.
func (f *CoverFolder) Remove(rel string) error {
	return os.Remove(filepath.Join(f.Path, filepath.FromSlash(rel)))
}

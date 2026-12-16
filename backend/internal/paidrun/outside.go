// Package paidrun holds what the development commands that cost real money share (cmd/evalprompt,
// cmd/tryedition): personal content kept outside any repository, and a client of the AI service that
// says why a request was refused. The service of Hippo does not use it.
package paidrun

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

// OutsideRepository returns path, absolute and without links, « ~/ » being the home of the user. It
// refuses a path inside a git repository: the one of Hippo is public, and neither personal content
// nor a report about it may reach it (ADR-0027). The path may not exist yet: its closest existing
// parent is then the one looked at.
func OutsideRepository(path string) (string, error) {
	if path == "" {
		return "", errors.New("an empty path")
	}
	if rest, ok := strings.CutPrefix(path, "~/"); ok {
		home, err := os.UserHomeDir()
		if err != nil {
			return "", fmt.Errorf("the home folder: %w", err)
		}
		path = filepath.Join(home, rest)
	}
	abs, err := filepath.Abs(path)
	if err != nil {
		return "", fmt.Errorf("the path %s: %w", path, err)
	}
	existing, missing := abs, ""
	for {
		resolved, err := filepath.EvalSymlinks(existing)
		if err == nil {
			existing = resolved
			break
		}
		if !errors.Is(err, fs.ErrNotExist) || existing == filepath.Dir(existing) {
			return "", fmt.Errorf("the path %s: %w", path, err)
		}
		existing, missing = filepath.Dir(existing), filepath.Join(filepath.Base(existing), missing)
	}
	info, err := os.Stat(existing)
	if err != nil {
		return "", fmt.Errorf("the path %s: %w", path, err)
	}
	folder := existing
	if !info.IsDir() {
		folder = filepath.Dir(existing)
	}
	for parent := folder; ; parent = filepath.Dir(parent) {
		_, err := os.Lstat(filepath.Join(parent, ".git"))
		if err == nil {
			return "", fmt.Errorf("the path %s is inside the git repository %s: personal content stays outside (ADR-0027)", path, parent)
		}
		if !errors.Is(err, fs.ErrNotExist) {
			return "", fmt.Errorf("the path %s: %w", path, err)
		}
		if parent == filepath.Dir(parent) {
			return filepath.Join(existing, missing), nil
		}
	}
}

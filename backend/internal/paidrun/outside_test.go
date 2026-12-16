package paidrun_test

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/paidrun"
)

func TestOutsideRepository(t *testing.T) {
	write := func(t *testing.T, path string) {
		t.Helper()
		if err := os.MkdirAll(filepath.Dir(path), 0o750); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte("x"), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	// Without links: on a Mac, the temporary folder is one.
	root, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	repository, folder := filepath.Join(root, "repository"), filepath.Join(root, "folder")
	write(t, filepath.Join(repository, ".git")) // a worktree has a file
	write(t, filepath.Join(repository, "deep", "articles.db"))
	write(t, filepath.Join(folder, "articles.db"))
	for link, target := range map[string]string{"to-repository": repository, "to-folder": folder, "to-file": filepath.Join(repository, "deep", "articles.db")} {
		if err := os.Symlink(target, filepath.Join(root, link)); err != nil {
			t.Fatal(err)
		}
	}

	for _, path := range []string{
		"repository", "repository/deep", "repository/deep/articles.db", "repository/to/come", "to-repository", "to-repository/to-come",
		"to-file", "folder/../repository",
	} {
		if got, err := paidrun.OutsideRepository(filepath.Join(root, path)); err == nil || !strings.Contains(err.Error(), "inside the git repository") {
			t.Errorf("%s: %q, %v; want a refusal", path, got, err)
		}
	}
	for path, want := range map[string]string{
		"folder": "folder", "folder/articles.db": "folder/articles.db", "folder/to/come": "folder/to/come", "to-folder/to-come": "folder/to-come",
	} {
		if got, err := paidrun.OutsideRepository(filepath.Join(root, path)); err != nil || got != filepath.Join(root, want) {
			t.Errorf("%s: %q, %v; want %s", path, got, err, want)
		}
	}
	if _, err := paidrun.OutsideRepository(""); err == nil {
		t.Error("an empty path is accepted")
	}
	t.Setenv("HOME", folder)
	if got, err := paidrun.OutsideRepository("~/articles.db"); err != nil || got != filepath.Join(folder, "articles.db") {
		t.Errorf("home: %q, %v", got, err)
	}
}

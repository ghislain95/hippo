package paidrun

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"time"
)

// CreateReport creates the report of a run in dir/reports, named after its day, kind and the version of
// its prompt; a run never overwrites a report. It is created before the first call: what is paid must not
// be lost for a folder not writable.
func CreateReport(dir string, day time.Time, kind string, version int) (*os.File, error) {
	folder := filepath.Join(dir, "reports")
	if err := os.MkdirAll(folder, 0o750); err != nil {
		return nil, fmt.Errorf("create the folder of the reports: %w", err)
	}
	name := fmt.Sprintf("%s-%s-v%d", day.Format(time.DateOnly), kind, version)
	for n := 1; ; n++ {
		path := filepath.Join(folder, name+".md")
		if n > 1 {
			path = filepath.Join(folder, fmt.Sprintf("%s-%d.md", name, n))
		}
		file, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600) //nolint:gosec // G304: a folder of the command line
		if !errors.Is(err, fs.ErrExist) {
			return file, err
		}
	}
}

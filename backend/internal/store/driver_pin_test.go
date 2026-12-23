package store_test

import (
	"encoding/json"
	"os/exec"
	"strings"
	"testing"
)

// TestLibcMatchesTheSQLiteDriver: modernc.org/sqlite is C code translated to Go, built against
// one version of modernc.org/libc, the one its own go.mod requires; its authors ask every program
// to pin that same version (https://gitlab.com/cznic/sqlite/-/issues/177). Go selects the highest
// version any module requires, so an unrelated update can move libc ahead of the driver while
// everything still builds: this test fails then.
func TestLibcMatchesTheSQLiteDriver(t *testing.T) {
	t.Parallel()
	const driver, libc = "modernc.org/sqlite", "modernc.org/libc"

	selected := goOutput(t, "list", "-m", "-f", "{{.Version}}", libc)
	driverGoMod := goOutput(t, "list", "-m", "-f", "{{.GoMod}}", driver)

	var goMod struct {
		Require []struct{ Path, Version string }
	}
	if err := json.Unmarshal([]byte(goOutput(t, "mod", "edit", "-json", driverGoMod)), &goMod); err != nil {
		t.Fatalf("decode the go.mod of %s: %v", driver, err)
	}
	for _, r := range goMod.Require {
		if r.Path != libc {
			continue
		}
		if r.Version != selected {
			t.Fatalf("%s %s is selected, %s requires %s: hold back the module that raises it, "+
				"or move the driver to a release that requires it", libc, selected, driver, r.Version)
		}
		return
	}
	t.Fatalf("the go.mod of %s no longer requires %s", driver, libc)
}

// goOutput runs the go command in the package directory and returns its trimmed output.
func goOutput(t *testing.T, args ...string) string {
	t.Helper()
	out, err := exec.CommandContext(t.Context(), "go", args...).Output()
	if err != nil {
		t.Fatalf("go %s: %v", strings.Join(args, " "), err)
	}
	return strings.TrimSpace(string(out))
}

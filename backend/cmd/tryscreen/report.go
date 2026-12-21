package main

import (
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// createReport creates the report of a run in dir/reports; a run never overwrites a report.
func createReport(dir string, day time.Time, version int) (*os.File, error) {
	folder := filepath.Join(dir, "reports")
	if err := os.MkdirAll(folder, 0o750); err != nil {
		return nil, fmt.Errorf("create the folder of the reports: %w", err)
	}
	name := fmt.Sprintf("%s-screen-v%d", day.Format(time.DateOnly), version)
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

// write writes the report, in French: the videos are fictional, so their texts may be in the
// repository.
func (t *trial) write(w io.Writer, failures []string, stopped error) error {
	var b strings.Builder
	line := func(format string, args ...any) { fmt.Fprintf(&b, format+"\n", args...) }
	line("# Essai de la lecture de l'écran, consignes version %d\n", t.screen.Prompts.Version)
	line("Modèle `%s`, %d essais demandés par vidéo, dépense %.4f $ sur %.2f $. Vidéos fictives de `backend/testdata/screen/`.\n", t.screen.Model, t.runs, t.spent, t.maxUSD)
	if stopped != nil {
		line("**Passage arrêté** : %s. %d lectures jouées sur %d.\n", stopped, len(t.results), t.runs*len(t.videos))
	}
	line("## Échecs bloquants\n")
	if len(failures) == 0 {
		line("Aucun, sur les lectures qui ont une réponse.")
	}
	for _, f := range failures {
		line("- %s", f)
	}
	line("\n## Appels\n\n| Vidéo | Essai | Images | Lues (secondes) | Appel | Entrée | Sortie | Coût | Durée |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- |")
	for _, r := range t.results {
		for _, c := range r.reading.Calls {
			cut := map[bool]string{true: " (coupé)"}[c.Cut]
			line("| %s | %d | %d | %s | %s%s | %d | %d | %.4f $ | %.1f s |", r.video.name, r.run, r.reading.Frames,
				strings.Trim(fmt.Sprint(r.reading.Chosen), "[]"), c.Step, cut, c.Usage.Input, c.Usage.Output, c.CostUSD, c.Duration.Seconds())
		}
	}
	line("\n## Textes lus\n")
	for _, v := range t.videos {
		line("### %s\n\nÀ regarder : %s.\n", v.name, v.look)
		for _, r := range t.results {
			if r.video.name != v.name {
				continue
			}
			if r.err != nil {
				line("**Essai %d** : sans réponse (%s).\n", r.run, r.err)
				continue
			}
			// Four backticks: a text that holds three does not end the block.
			line("**Essai %d**\n\n````text\nÉCRIT\n%s\n\nMONTRÉ\n%s\n````\n", r.run, r.reading.Written, r.reading.Shown)
		}
	}
	_, err := io.WriteString(w, strings.TrimRight(b.String(), "\n")+"\n")
	return err
}

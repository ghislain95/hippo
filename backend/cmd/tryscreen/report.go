package main

import (
	"fmt"
	"io"
	"strings"
)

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

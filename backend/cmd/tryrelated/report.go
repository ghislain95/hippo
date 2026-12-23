package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
)

// createReport creates the report of a run in dir/reports; a run never overwrites a report.
func createReport(dir string, day time.Time, version int) (*os.File, error) {
	folder := filepath.Join(dir, "reports")
	if err := os.MkdirAll(folder, 0o750); err != nil {
		return nil, fmt.Errorf("create the folder of the reports: %w", err)
	}
	name := fmt.Sprintf("%s-prompt-v%d", day.Format(time.DateOnly), version)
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

// write writes the report, in French, for the public repository: the pairs and the answers about them are
// invented, and an error of the network, which may name this machine, stays in the terminal.
func (t *trial) write(w io.Writer, s tally, stopped error) error {
	var b strings.Builder
	line := func(format string, args ...any) { fmt.Fprintf(&b, format+"\n", args...) }
	line("# Essai de la comparaison de deux fiches, consigne version %d\n", t.related.Version)
	line("Modèle `%s`, paires fictives de `backend/testdata/related/`, %s, %s.\n", model, plural(len(t.pairs), "paire", "paires"), plural(t.runs, "essai chacune", "essais chacune"))
	line("| Liens justes | Liens manqués | Liens en trop | Textes interdits | Réponses refusées par les contrôles | Réponses reçues | Coût total |\n| --- | --- | --- | --- | --- | --- | --- |")
	line("| %d sur %d | %d | %d | %d | %d | %d sur %d | %.4f $, plafond %v $ |\n", s.right, s.expected, s.missed, s.excess, s.forbidden, s.refused, s.answered, t.plays(), t.spent, t.maxUSD)
	switch measured, faults := t.gate(s); {
	case measured && len(faults) == 0:
		line("**Seuil de D13 : atteint**, si aucune phrase ci-dessous ne dit quelque chose de faux.\n")
	case measured:
		line("**Seuil de D13 : non atteint**. %s.\n", strings.Join(faults, " ; "))
	default:
		line("**Seuil de D13 : non mesuré**, il l'est sur toutes les paires jouées %d fois, sans réponse perdue.%s\n", gateRuns, map[bool]string{true: " Échec quand même : " + strings.Join(faults, " ; ") + "."}[len(faults) > 0])
	}
	if lowest := t.lowestBytesPerToken(); lowest > 0 {
		line("Octets par token d'entrée : %.1f au plus bas ; la réserve en compte %v. Sous ce nombre, un appel coûte plus que sa réserve.\n", lowest, reservedBytesPerToken)
	}
	if stopped != nil {
		line("**Passage arrêté** : %s. %d réponses sur %d.\n", publicReason(stopped), s.answered, t.plays())
	}

	line("## Réponses\n\n| Paire | Essai | Attendu | Réponse | Résultat | Classe | `stop_reason` | Entrée | Sortie | Octets par token | Coût | Réservé | Durée |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
	for _, r := range t.results {
		line("| %s | %d | %s | %s | %s | %s | %s | %d | %d | %.1f | %.5f $ | %.5f $ | %.1f s |", r.pair.name, r.run, expected(r.pair), r.answer(), r.verdict().french,
			orDash(r.class), orDash(r.reply.stop), r.usage.Input, r.usage.Output, r.bytesPerToken(), r.costUSD, r.reservedUSD, r.took.Seconds())
	}

	line("\n## Phrases")
	for _, p := range t.pairs {
		line("\n### %s\n\n%s Attendu : %s.%s%s À regarder : %s", p.name, p.What, expected(p), codeSpans(" Un de ces textes : ", p.Expected.Any), codeSpans(" Aucun de ceux-ci : ", p.Expected.Never), p.Expected.Look)
		for _, r := range t.results {
			if r.pair.name != p.name {
				continue
			}
			note := r.outcome().french
			if r.refused() {
				note += " ; refusée par le contrôle " + r.check()
			}
			if words := r.forbidden(); len(words) > 0 {
				note += codeSpans(" ; texte interdit : ", words)
			}
			if r.err != nil {
				note += " (" + publicReason(r.err) + ")"
			}
			line("\n**Essai %d** : %s.", r.run, strings.TrimSuffix(note, "."))
			said := r.reply.text()
			if r.class == classUnreadable {
				said = r.reply.raw
			}
			if said != "" {
				fence := "```"
				for strings.Contains(said, fence) {
					fence += "`"
				}
				line("\n%stext\n%s\n%s", fence, said, fence)
			}
		}
	}
	_, err := io.WriteString(w, strings.TrimRight(b.String(), "\n")+"\n")
	return err
}

// text is what the answer says: a line for each fact it compares, then its sentence.
func (r reply) text() string {
	var b strings.Builder
	for _, f := range r.compared {
		fmt.Fprintf(&b, "%s : %s", f.Status, f.Fact)
		if f.Older != "" {
			fmt.Fprintf(&b, " / ancienne : %s", f.Older)
		}
		b.WriteString("\n")
	}
	if r.adds != "" {
		fmt.Fprintf(&b, "\n%s", r.adds)
	}
	return strings.Trim(b.String(), "\n")
}

func (t *trial) lowestBytesPerToken() (lowest float64) {
	for _, r := range t.results {
		if got := r.bytesPerToken(); got > 0 && (lowest == 0 || got < lowest) {
			lowest = got
		}
	}
	return lowest
}

func orDash(word string) string {
	if word == "" {
		return "—"
	}
	return codeSpan(word)
}

func expected(p pair) string {
	if p.Expected.Link {
		return "lien"
	}
	return "pas de lien"
}

// answer is what the AI service said, in a few words.
func (r result) answer() string {
	switch {
	case r.err != nil:
		return "—"
	case r.reply.same == nil:
		return "illisible"
	case !*r.reply.same:
		return "pas la même chose"
	case r.reply.adds == "":
		return "même chose, rien de plus"
	}
	return "même chose"
}

// publicReason is err for the report: its class and its status, never its message.
func publicReason(err error) string {
	var (
		rejected *analysis.RejectedError
		server   *analysis.ServerError
	)
	switch {
	case errors.Is(err, context.Canceled):
		return "commande interrompue"
	case errors.Is(err, errCap):
		return "l'appel suivant pouvait dépasser le plafond"
	case errors.Is(err, errReserve):
		return "un appel a coûté plus que ce qui était réservé"
	case errors.Is(err, errSilent):
		return "deux appels de suite sans réponse"
	case errors.As(err, &rejected):
		return fmt.Sprintf("refus du service, statut %d", rejected.Status)
	case errors.As(err, &server):
		return fmt.Sprintf("erreur du service, statut %d", server.Status)
	}
	return "aucune réponse, ou une erreur affichée dans le terminal"
}

func codeSpans(before string, texts []string) string {
	if len(texts) == 0 {
		return ""
	}
	spans := make([]string, len(texts))
	for i, text := range texts {
		spans[i] = codeSpan(text)
	}
	after := ""
	if strings.HasPrefix(before, " Un ") || strings.HasPrefix(before, " Aucun ") {
		after = "."
	}
	return before + strings.Join(spans, ", ") + after
}

// codeSpan is text as a code span, one that holds a backquote included.
func codeSpan(text string) string {
	if strings.Contains(text, "`") {
		return "`` " + text + " ``"
	}
	return "`" + text + "`"
}

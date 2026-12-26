package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"strings"

	"github.com/ghislain95/hippo/backend/internal/analysis"
)

// write writes the report, in French, for the public repository: the pairs and the answers about them are
// invented, and an error of the network, which may name this machine, stays in the terminal.
func (t *trial) write(w io.Writer, s tally, stopped error) error {
	var b strings.Builder
	line := func(format string, args ...any) { fmt.Fprintf(&b, format+"\n", args...) }
	line("# Essai de la comparaison demandée par la note, consigne version %d\n", t.compare.Version)
	line("Modèle `%s`, paires fictives de `backend/testdata/compare/`, %s, %s. Il en part le titre et le texte des deux fiches, rien d'autre.\n",
		model, plural(len(t.pairs), "paire", "paires"), plural(t.runs, "essai chacune", "essais chacune"))
	line("| Lignes attendues | Rien à comparer, resté vide | Mauvaise colonne | Textes interdits | Lignes refusées par les contrôles | Réponses reçues | Coût total |\n| --- | --- | --- | --- | --- | --- | --- |")
	line("| %d sur %d | %d sur %d | %d | %d | %d sur %d | %d sur %d | %.4f $, plafond %v $ |\n", s.right, s.expected, s.empty, s.apart, s.misplaced, s.forbidden,
		s.refused, s.received, s.answered, t.plays(), t.spent, t.maxUSD)
	switch measured, faults := t.gate(s); {
	case measured && len(faults) == 0:
		line("**Seuil : atteint**, si la lecture ne trouve rien : aucune valeur fausse ou dans la mauvaise colonne, aucun verdict, trois colonnes vides à tort au plus.\n")
	case measured:
		line("**Seuil : non atteint**. %s.\n", strings.Join(faults, " ; "))
	default:
		line("**Seuil : non mesuré**, il l'est sur toutes les paires jouées %d fois, sans réponse perdue.%s\n", gateRuns, map[bool]string{true: " Échec quand même : " + strings.Join(faults, " ; ") + "."}[len(faults) > 0])
	}
	if s.silent > 0 {
		line("Paire 4 : une colonne vide dans %s sur %d.\n", plural(s.emptyColumn, "réponse", "réponses"), s.silent)
	}
	if lowest := t.lowestBytesPerToken(); lowest > 0 {
		line("Octets par token d'entrée : %.1f au plus bas ; la réserve en compte %v. Sous ce nombre, un appel coûte plus que sa réserve.\n", lowest, reservedBytesPerToken)
	}
	if stopped != nil {
		line("**Passage arrêté** : %s. %d réponses sur %d.\n", publicReason(stopped), s.answered, t.plays())
	}

	line("## Réponses\n\n| Paire | Essai | Réponse | Résultat | Reçues | Gardées | Refusées | `stop_reason` | Entrée | Sortie | Octets par token | Coût | Réservé | Durée |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
	for _, r := range t.results {
		line("| %s | %d | %s | %s | %d | %d | %d | %s | %d | %d | %.1f | %.5f $ | %.5f $ | %.1f s |", r.pair.name, r.run, r.answer(), r.verdict(), len(r.reply.rows), len(r.reading.Rows), len(r.reading.Dropped),
			orDash(r.reply.stop), r.usage.Input, r.usage.Output, r.bytesPerToken(), r.costUSD, r.reservedUSD, r.took.Seconds())
	}

	line("\n## Lignes\n\nChaque ligne telle que reçue : ce qu'elle est devenue, son point, la valeur d'ici, puis celle de l'autre fiche.")
	for _, p := range t.pairs {
		t.writePair(line, p)
	}
	_, err := io.WriteString(w, strings.TrimRight(b.String(), "\n")+"\n")
	return err
}

func (t *trial) writePair(line func(format string, args ...any), p pair) {
	line("\n### %s\n\n%s\n\n- À regarder : %s", p.name, p.What, p.Expected.Look)
	if len(p.Expected.Rows) == 0 {
		line("- Attendu : rien à comparer")
	}
	for _, row := range p.Expected.Rows {
		line("- Attendue : %s en face de %s", codeSpan(row.Here), codeSpan(row.Other))
	}
	for _, row := range t.blind[p.name] {
		line("- **À lire** : aucun contrôle ne verrait %s et %s échangés", codeSpan(row.Here), codeSpan(row.Other))
	}
	for _, never := range []struct {
		where string
		texts []string
	}{{"Jamais ici", p.Expected.NeverHere}, {"Jamais dans l'autre", p.Expected.NeverOther}, {"Jamais nulle part", p.Expected.Never}} {
		if len(never.texts) > 0 {
			line("- %s : %s", never.where, codeSpans(never.texts))
		}
	}
	for _, r := range t.results {
		if r.pair.name != p.name {
			continue
		}
		note := r.verdict()
		if texts := append(r.misplaced(), r.forbidden()...); len(texts) > 0 {
			note += " : " + codeSpans(texts)
		}
		if r.err != nil {
			note += " (" + publicReason(r.err) + ")"
		}
		line("\n**Essai %d** : %s.", r.run, note)
		var said []string
		for _, row := range r.rows() {
			said = append(said, row.String())
		}
		if r.reading.Unreadable {
			said = []string{r.reply.raw}
		}
		if text := strings.Join(said, "\n"); text != "" {
			fence := "```"
			for strings.Contains(text, fence) {
				fence += "`"
			}
			line("\n%stext\n%s\n%s", fence, text, fence)
		}
	}
}

// String is a row on one line, for the report and the terminal.
func (j judgedRow) String() string {
	orEmpty := func(text string) string {
		if text == "" {
			return "(vide)"
		}
		return strings.ReplaceAll(text, "\n", " ⏎ ")
	}
	return fmt.Sprintf("[%s] %s : %s | %s", j.fate, orEmpty(j.Aspect), orEmpty(j.Here), orEmpty(j.Other))
}

func (t *trial) lowestBytesPerToken() (lowest float64) {
	for _, r := range t.results {
		if got := r.bytesPerToken(); got > 0 && (lowest == 0 || got < lowest) {
			lowest = got
		}
	}
	return lowest
}

// answer is what the AI service said, in a few words.
func (r result) answer() string {
	switch {
	case r.err != nil:
		return "—"
	case r.reply.comparable == nil:
		return "illisible"
	case !*r.reply.comparable:
		return "rien à comparer"
	}
	return "se comparent"
}

func orDash(word string) string {
	if word == "" {
		return "—"
	}
	return codeSpan(word)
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

func codeSpans(texts []string) string {
	spans := make([]string, len(texts))
	for i, text := range texts {
		spans[i] = codeSpan(text)
	}
	return strings.Join(spans, ", ")
}

// codeSpan is text as a code span, one that holds a backquote included.
func codeSpan(text string) string {
	if strings.Contains(text, "`") {
		return "`` " + text + " ``"
	}
	return "`" + text + "`"
}

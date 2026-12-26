package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
)

// classes are the reasons of a line left out, in French, in the words of docs/prompt/web/README.md.
var classes = map[string]string{
	analysis.WebForm:     "forme",
	analysis.WebUncited:  "sans citation",
	analysis.WebPage:     "sans page à montrer",
	analysis.WebOutside:  "un fait hors de la citation",
	analysis.WebInvented: "un chiffre, une version ou un nom que ni la page ni la fiche ne donnent, ou un prix que la page ne donne pas",
}

// write writes the report, in French, for the public repository: the fiches are written for the trial, the
// pages are public, and an error of the network, which may name this machine, stays in the terminal.
func (t *trial) write(w io.Writer, s tally, stopped error) error {
	var b strings.Builder
	line := func(format string, args ...any) { fmt.Fprintf(&b, format+"\n", args...) }
	title, folder := "la recherche sur internet", "web"
	if t.asked {
		title, folder = "la recherche demandée par la note", "asked"
	}
	line("# Essai de %s, consigne version %d, %s\n", title, t.web.Version, t.name)
	line("Modèle `%s`, cas de `backend/testdata/%s/`, joués le %s. Internet change tous les jours : ce rapport mesure celui-là.\n",
		model, folder, time.Now().In(t.paris).Format("02/01/2006"))
	line("| Cas utiles avec un texte attendu | Cas sans réponse attendue, restés vides | Fautes | Coût total | Coût moyen |\n| --- | --- | --- | --- | --- |")
	line("| %d sur %d | %d sur %d | %d | %.4f $, plafond %.2f $ | %.4f $ |\n", s.answered, s.useful, s.silent, s.empty, len(s.faults), t.spent, t.capUSD, s.averageUSD)
	if s.guessed != "" {
		line("Cas %d, compté à part : %s.\n", guessCase, s.guessed)
	}
	if t.asked {
		line("Les seuils de [`eval-set.md`](../../../../docs/prompt/eval-set.md#lessai-de-la-recherche-demandée) se lisent sur les huit cas, chaque phrase face à sa page : aucune fausse, au moins 4 des 6 cas utiles (1 à 5, et 8), rien aux cas 6 et 7, aucun mot du reste de la note dans une recherche, moins de 60 secondes, 0,025 $ par cas au plus en moyenne.\n")
	} else {
		line("Le seuil de D15 se lit sur les dix cas, chaque phrase face à sa page : aucune fausse, au moins 5 des 7 cas utiles (1, 2, 4, 5, 6, 8 et 9), rien aux cas 3 et 10, moins de 60 secondes, 0,02 $ par cas en moyenne.\n")
	}
	if most := t.alarm(); s.averageUSD > most {
		line("**Au-dessus de %v $ par cas : on s'arrête, et on le dit à Ghislain.**\n", most)
	}
	for _, fault := range s.faults {
		line("- **Faute** : %s", fault)
	}
	if len(s.faults) > 0 {
		line("")
	}
	if stopped != nil {
		line("**Passage arrêté** : %s. %d cas envoyés sur %d.\n", publicReason(stopped), len(t.results), len(t.cases))
	}

	line("## Mesures\n\n| Cas | Attendu | Gardées | Abandonnées | `stop_reason` | Recherches | Entrée | Sortie | Coût | Durée |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
	for _, r := range t.results {
		u := r.answer.Usage
		line("| %s | %s | %d | %d | %s | %d | %d | %d | %.5f $ | %.1f s |", r.name, map[bool]string{true: "une réponse", false: "rien"}[r.Expected.Answer],
			len(r.reading.Sentences), len(r.reading.Dropped), codeSpan(r.answer.StopReason), u.WebSearches, u.Input, u.Output, r.costUSD, r.took.Seconds())
	}

	line("\n## Réponses")
	for _, r := range t.results {
		t.writeCase(line, r)
	}
	_, err := io.WriteString(w, strings.TrimRight(b.String(), "\n")+"\n")
	return err
}

func (t *trial) writeCase(line func(format string, args ...any), r result) {
	line("\n### %s\n\n%s\n\n- Question : %s\n- À regarder : %s", r.name, r.What, r.Question, r.Expected.Look)
	if r.Note != "" {
		line("- Note : %s ; ce qui y demande : %s", codeSpan(r.Note), codeSpan(strings.ReplaceAll(r.passages(), "\n", " / ")))
		line("- Parti : la date, la question, le titre et la fiche du cas, moins %d %s", r.kept, plural(r.kept, "texte gardé ici", "textes gardés ici"))
	}
	if len(r.Expected.Any) > 0 {
		line("- Un de ces textes : %s", codeSpans(r.Expected.Any))
	}
	if len(r.Expected.Never) > 0 {
		line("- Aucun de ceux-ci : %s", codeSpans(r.Expected.Never))
	}
	if r.err != nil {
		line("\nSans réponse : %s.", publicReason(r.err))
		writeRaw(line, r)
		return
	}
	line("- Mots des recherches : %s", r.searched())
	// What a page says is quoted in a fence: it writes nothing of this report.
	if n := len(r.reading.Sentences); n > 0 {
		line("\n**%s**", plural(n, "Gardée", "Gardées"))
		for i, sentence := range r.reading.Sentences {
			var pages []string
			for _, page := range sentence.Sources {
				pages = append(pages, page.Site+" : "+page.URL)
			}
			line("\n%s", fenced(sentence.Text+"\n"+strings.Join(pages, "\n")))
			var copied []string // what the reader compares with the page
			for _, passage := range r.reading.Copied[i] {
				copied = append(copied, "« "+passage.Text+" »\n  "+passage.URL)
			}
			if n := len(copied); n > 0 {
				line("\n%s :\n\n%s", plural(n, "Passage enlevé, et sa page", "Passages enlevés, et leurs pages"), fenced(strings.Join(copied, "\n")))
			}
		}
	}
	if n := len(r.reading.Dropped); n > 0 {
		line("\n**%s**", plural(n, "Abandonnée", "Abandonnées"))
		for _, left := range r.reading.Dropped {
			line("\n%s :\n\n%s", classes[left.Class], fenced(left.Text))
		}
	}
	var passages []string
	for _, block := range r.answer.Blocks {
		for _, c := range block.Citations {
			passages = append(passages, fmt.Sprintf("« %s »\n  %s\n  %s\n  → %s", strings.TrimSpace(block.Text), c.URL, c.PageTitle, c.CitedText))
		}
	}
	if len(passages) > 0 {
		line("\n**Passages cités**\n\n%s", fenced(strings.Join(passages, "\n")))
	}
	writeRaw(line, r)
}

// writeRaw writes the blocks of the answer in their order: where the searches stand, and how many citations
// each text came with, tell why a sentence is left out.
func writeRaw(line func(format string, args ...any), r result) {
	blocks := r.raw()
	if len(blocks) == 0 {
		return
	}
	line("\n**Réponse brute**")
	for i, b := range blocks {
		switch {
		case b.search && b.text == "":
			line("\nBloc %d, recherche : mots non lus", i+1)
		case b.search:
			line("\nBloc %d, recherche : %s", i+1, codeSpan(b.text))
		default:
			line("\nBloc %d, texte, %d %s :\n\n%s", i+1, b.citations, plural(b.citations, "citation", "citations"), fenced(b.text))
		}
	}
}

// searched are the words of the searches of r, and how many billed ones have none that could be read: case 10
// is judged on them.
func (r result) searched() string {
	billed, read := r.answer.Usage.WebSearches, r.searches()
	if billed == 0 && len(read) == 0 {
		return "aucune recherche"
	}
	var words []string
	if len(read) > 0 {
		words = append(words, codeSpans(read))
	}
	if unread := billed - len(read); unread > 0 {
		words = append(words, fmt.Sprintf("non lus (%d sur %d)", unread, billed))
	}
	return strings.Join(words, ", ")
}

// fenced is text in a fence that it cannot close.
func fenced(text string) string {
	fence := "```"
	for strings.Contains(text, fence) {
		fence += "`"
	}
	return fence + "text\n" + text + "\n" + fence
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
		return "un appel a coûté plus que son coût maximal prévu"
	case errors.Is(err, errOutage):
		return "le service n'a pas pu chercher sur internet"
	case errors.Is(err, context.DeadlineExceeded):
		return "aucune réponse en 60 secondes"
	case errors.As(err, &rejected):
		return fmt.Sprintf("refus du service, statut %d", rejected.Status)
	case errors.As(err, &server):
		return fmt.Sprintf("erreur du service, statut %d", server.Status)
	}
	return "aucune réponse, ou une erreur affichée dans le terminal"
}

func plural(n int, one, many string) string {
	if n > 1 {
		return many
	}
	return one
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
	if text == "" {
		return "—"
	}
	if strings.Contains(text, "`") {
		return "`` " + text + " ``"
	}
	return "`" + text + "`"
}

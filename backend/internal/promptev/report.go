package promptev

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/export"
)

// CreateReport creates the file of a report, beside the cases of folder:
// reports/<date>-prompt-v<n>.md, « -no-thinking » after the version when the models do not think
// before they answer, as the service lets them, with a counter when the name is taken, since a report is never overwritten. It is created before the first call, so that a folder that cannot be written
// stops a run before anything is paid.
func CreateReport(folder string, day time.Time, promptVersion int, withoutThinking bool) (*os.File, error) {
	dir := filepath.Join(folder, reportsFolder)
	if err := os.MkdirAll(dir, 0o750); err != nil {
		return nil, fmt.Errorf("create the reports folder: %w", err)
	}
	base := fmt.Sprintf("%s-prompt-v%d", day.Format(time.DateOnly), promptVersion)
	if withoutThinking {
		base += "-no-thinking"
	}
	for n := 1; ; n++ {
		name := base + ".md"
		if n > 1 {
			name = fmt.Sprintf("%s-%d.md", base, n)
		}
		file, err := os.OpenFile(filepath.Join(dir, name), os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600) //nolint:gosec // G304: in the folder of cases the user gives
		if errors.Is(err, fs.ErrExist) {
			continue
		}
		if err != nil {
			return nil, fmt.Errorf("create the report: %w", err)
		}
		return file, nil
	}
}

// Totals are the figures of one model over the results of every run. Cases are the ones judged: a
// case without an answer, to one call or the other, is in NotJudged only.
type Totals struct {
	Cases, Blocking, Other, NotJudged int
	InputTokens, OutputTokens         int64
	CostUSD                           float64
}

// Totals sums the results of model on the cases of folder; an empty folder is all of them.
func (r Run) Totals(model, folder string) Totals {
	var t Totals
	for _, result := range r.Results {
		if result.Model != model || (folder != "" && result.Case.Folder != folder) {
			continue
		}
		if !result.judged() {
			t.NotJudged++
		} else {
			t.Cases++
		}
		blocking, other := result.failures()
		t.Blocking += blocking
		t.Other += other
		t.InputTokens += result.inputTokens()
		t.OutputTokens += result.Usage.Output
		t.CostUSD += result.CostUSD
	}
	return t
}

// Comparison are the figures of one model by which two reports compare: the rejected answers, those
// whose fiche was written as a text, then,
// over the Valid results, the facts missing from the fiches, and the types and categories that are not
// the expected ones.
type Comparison struct {
	Plays, Valid                          int
	RejectedAnswers, FichesAsText         int
	MissingBefore, MissingAfter           int // before the second pass, then in the fiche kept
	UnexpectedTypes, UnexpectedCategories int
	SecondPasses, Completed               int
	Calls                                 int
	Duration, Longest                     time.Duration // of every call, and of the longest one
	CostUSD                               float64
}

// Comparison sums the results of model on the cases of folder in the run of rank n, every run when n
// is zero.
func (r Run) Comparison(model string, n int, folder string) Comparison {
	var c Comparison
	for _, result := range r.Results {
		if result.Model != model || result.Case.Folder != folder || (n != 0 && result.Run != n) {
			continue
		}
		c.Plays++
		c.RejectedAnswers += result.RejectedAnswers
		c.FichesAsText += result.FichesAsText
		c.CostUSD += result.CostUSD
		for _, d := range result.Durations {
			c.Calls++
			c.Duration += d
			c.Longest = max(c.Longest, d)
		}
		if result.Second.Outcome != "" {
			c.SecondPasses++
		}
		if result.Outcome != OutcomeValid {
			continue
		}
		c.Valid++
		if result.Second.Outcome == secondCompleted {
			c.Completed++
		}
		c.MissingBefore += result.Second.Before.Facts
		c.MissingAfter += result.Second.After.Facts
		for _, f := range result.Failures {
			switch f.Check {
			case checkType:
				c.UnexpectedTypes++
			case checkCategory:
				c.UnexpectedCategories++
			}
		}
	}
	return c
}

func (r Result) failures() (blocking, other int) {
	for _, f := range r.Failures {
		if f.Blocking {
			blocking++
		} else {
			other++
		}
	}
	return blocking, other
}

// inputTokens are all the tokens of the prompt, the cached ones included.
func (r Result) inputTokens() int64 {
	u := r.Usage
	return u.Input + u.CacheWrite5m + u.CacheWrite1h + u.CacheRead
}

// judged tells whether the checks say something of the prompt.
func (r Result) judged() bool { return r.Outcome != OutcomeNoAnswer && r.Outcome != OutcomeNotJudged }

// playedOn names the model of a play and, when the cases are played several times, its run.
func (r Run) playedOn(model string, n int) string {
	if r.Runs > 1 {
		return fmt.Sprintf("%s, essai %d", model, n)
	}
	return model
}

func (r Run) title(result Result) string {
	return result.Case.Name + " — " + r.playedOn(result.Model, result.Run)
}

// WriteReport writes the report, in French, of the cases of folder (design D6 of prompt-eval):
// the summary per model, the figures to compare with another report, those of what the answers give beside their fiches and draw from the capture notes, the table of the cases, the detail of the failures, the rejected answers
// asked again, the removed links, the missing passages of each fiche and its second pass, and the fiches for the human reading. Only the cases of folder are
// named: the report of the public cases says nothing of the personal ones.
func (r Run) WriteReport(w io.Writer, folder string, day time.Time) error {
	var b strings.Builder
	line := func(format string, args ...any) { fmt.Fprintf(&b, format+"\n", args...) }

	line("# Jeu de test du prompt — %s, prompt v%d\n", day.Format(time.DateOnly), r.PromptVersion)
	line("Plafond de dépense du passage : %s. Essais par cas : %d.", dollars(r.MaxUSD), r.Runs)
	thinking := "oui, comme en production (sauf un modèle qui ne l'accepte pas, comme Haiku 4.5)"
	if r.WithoutThinking {
		thinking = "non, l'appel de l'outil est forcé"
	}
	line("\nRéflexion avant la réponse : %s.", thinking)
	if r.Stopped != nil {
		line("\n**Passage arrêté avant la fin** : %s.", stopReason(r.Stopped))
		var left []string
		for _, p := range r.NotPlayed {
			if p.Case.Folder == folder {
				left = append(left, p.Case.Name+" ("+r.playedOn(p.Model, p.Run)+")")
			}
		}
		if len(left) > 0 {
			line("\nCas non joués : %s.", strings.Join(left, ", "))
		}
	}

	var results []Result
	for _, result := range r.Results {
		if result.Case.Folder == folder {
			results = append(results, result)
		}
	}
	var unanswered []string
	for _, result := range results {
		if !result.judged() {
			unanswered = append(unanswered, result.Case.Name+" ("+r.playedOn(result.Model, result.Run)+")")
		}
	}
	if len(unanswered) > 0 {
		line("\n**%d cas sans réponse, non jugés** : %s. À rejouer : ce passage ne vaut pas un feu vert.",
			len(unanswered), strings.Join(unanswered, ", "))
	}

	line("\n## Résumé\n")
	line("| Modèle | Cas jugés | Échecs bloquants | Autres échecs | Non jugés | Tokens d'entrée | Tokens de sortie | Coût |")
	line("| --- | --- | --- | --- | --- | --- | --- | --- |")
	for _, model := range r.Models {
		t := r.Totals(model.Name, folder)
		line("| %s | %d | %d | %d | %d | %d | %d | %s |", model.Name, t.Cases, t.Blocking, t.Other, t.NotJudged,
			t.InputTokens, t.OutputTokens, dollars(t.CostUSD))
	}

	line("\n## Comparaison\n")
	line("Les chiffres à comparer d'un rapport à l'autre. Faits manquants : ceux des fiches valides, avant → après la seconde passe. Fiches écrites en texte : toutes les réponses dont la fiche est arrivée comme un texte, relues par Hippo ou rejetées ; leur hausse dit que le schéma est trop lourd pour le modèle.\n")
	line("| Modèle | Essai | Fiches valides | Réponses rejetées | Fiches écrites en texte | Faits manquants | Types inattendus | Catégories inattendues | Secondes passes | Durée des appels | Appel le plus long | Coût |")
	line("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
	for _, model := range r.Models {
		compared := func(name string, n int) {
			c := r.Comparison(model.Name, n, folder)
			line("| %s | %s | %d sur %d | %d | %d | %d → %d | %d | %d | %d, dont %d complétée%s | %s | %s | %s |", model.Name, name, c.Valid, c.Plays,
				c.RejectedAnswers, c.FichesAsText, c.MissingBefore, c.MissingAfter, c.UnexpectedTypes, c.UnexpectedCategories,
				c.SecondPasses, c.Completed, plural(c.Completed), seconds(c.Duration), seconds(c.Longest), dollars(c.CostUSD))
		}
		if r.Runs > 1 {
			for n := range r.Runs {
				compared(strconv.Itoa(n+1), n+1)
			}
		}
		compared("tous", 0)
	}

	line("\n## Catégories secondaires, sujets et questions\n")
	line("Visé : une fiche sur cinq au plus avec une catégorie secondaire, un lien sur trois au plus avec une question, gardée ou écartée. Ces deux parts laissent de côté les cas où l'une ou l'autre est voulue (`also_in`, `web_question`). Les autres colonnes comptent toutes les fiches valides.\n")
	line("| Modèle | Fiches avec une secondaire | Liens avec une question | Secondaires ignorées | Fiches sans sujet | Questions écartées |")
	line("| --- | --- | --- | --- | --- | --- |")
	for _, model := range r.Models {
		b := r.Beside(model.Name, folder)
		line("| %s | %s | %s | %d | %d | %d |", model.Name, share(b.WithSecondary, b.Fiches), share(b.WithQuestion, b.Links), b.LeftOut, b.WithoutSubject, b.Dropped)
	}

	line("\n## Textes de la note\n")
	line("Ce que les réponses tirent de la note de capture, tel que Hippo le garde, sur les fiches valides des cas qui en ont une. Une seconde fiche refusée pour `left_out` ramenait le sujet écarté : la première est gardée.\n")
	line("| Modèle | Fiches avec une note | Sujet écarté | Ajout | Recherche | Comparaison | Vidés ou coupés par Hippo | Secondes fiches refusées pour `left_out` |")
	line("| --- | --- | --- | --- | --- | --- | --- | --- |")
	for _, model := range r.Models {
		n := r.NoteCounts(model.Name, folder)
		line("| %s | %d | %d | %d | %d | %d | %d | %d |", model.Name, n.Fiches, n.LeftOut, n.Added, n.Searched, n.Compared, n.Changed, n.RefusedSecond)
	}

	line("\n## Cas\n")
	line("| Cas | Essai | Modèle | Résultat | Type | Catégorie | Tokens d'entrée | Tokens de sortie | Coût | Durée des appels | Faits manquants | Seconde passe | Réponse redemandée | Liens retirés |")
	line("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |")
	for _, result := range results {
		cost := dollars(result.CostUSD)
		if !result.CostKnown {
			cost = "au plus " + cost
		}
		line("| %s | %d | %s | %s | %s | %s | %d | %d | %s | %s | %s | %s | %s | %d |", result.Case.Name, result.Run, result.Model, verdict(result),
			cell(result.Answer.TypeKey), cell(result.Answer.CategoryPath), result.inputTokens(), result.Usage.Output, cost,
			callDurations(result), missingFacts(result), secondVerdict(result), rejectedReason(result), len(result.RemovedLinks))
	}

	line("\n## Échecs")
	failed := false
	for _, result := range results {
		if len(result.Failures) == 0 && result.judged() {
			continue
		}
		failed = true
		line("\n### %s\n", r.title(result))
		switch result.Outcome {
		case OutcomeNoAnswer:
			line("- Pas de réponse exploitable : %s. À rejouer.", code(result.Reason))
		case OutcomeNotJudged:
			what := "La seconde passe"
			if result.Second.Outcome == "" {
				what = "La nouvelle demande"
			}
			line("- %s n'a pas pu aller au bout : %s. Cas non jugé, à rejouer.", what, code(result.Reason))
		}
		for _, f := range result.Failures {
			kind := "non bloquant"
			if f.Blocking {
				kind = "**bloquant**"
			}
			detail := ""
			if f.Text != "" {
				detail = " : " + code(f.Text)
			}
			line("- %s, %s%s", kind, f.Check, detail)
		}
		if result.Outcome != OutcomeValid && result.Outcome != OutcomeNotJudged && len(result.RawInput) > 0 {
			line("\nRéponse brute du modèle :\n\n```json\n%s\n```", indented(result.RawInput))
		}
	}
	if !failed {
		line("\nAucun.")
	}

	line("\n## Réponses rejetées puis redemandées")
	rejected := false
	for _, result := range results {
		if result.Rejected.Reason == "" {
			continue
		}
		rejected = true
		line("\n### %s\n", r.title(result))
		line("Motif : %s.", code(result.Rejected.Reason))
		if len(result.Rejected.RawInput) > 0 {
			line("\nRéponse rejetée :\n\n```json\n%s\n```", indented(result.Rejected.RawInput))
		}
	}
	if !rejected {
		line("\nAucune.")
	}

	line("\n## Liens retirés\n")
	removed := false
	for _, result := range results {
		for _, address := range result.RemovedLinks {
			removed = true
			line("- %s : %s", r.title(result), code(address))
		}
	}
	if !removed {
		line("Aucun.")
	}

	line("\n## Contrôle des fiches")
	lacking := false
	for _, result := range results {
		if result.Second.Before.Facts == 0 && result.Second.After.Facts == 0 {
			continue
		}
		lacking = true
		line("\n### %s\n", r.title(result))
		line("Seconde passe : %s.\n", secondVerdict(result))
		for _, passage := range result.Second.Before.Passages {
			line("- manquait : %s", code(passage))
		}
		for _, passage := range result.Second.After.Passages {
			line("- manque encore : %s", code(passage))
		}
	}
	if !lacking {
		line("\nAucun fait manquant.")
	}

	line("\n## Fiches\n")
	line("Notes de 1 à 5, à remplir à la relecture : fidélité, clarté, classement.")
	for _, result := range results {
		if result.Outcome != OutcomeValid {
			continue
		}
		a := result.Answer
		line("\n### Fiche %s\n", r.title(result))
		line("- Titre : %s", code(a.Title))
		line("- Type : %s, catégorie : %s", code(proposal(a.TypeKey, a.TypeProposed)), code(proposal(a.CategoryPath, a.CategoryProposed)))
		for _, text := range besideLines(a) {
			line("%s", text)
		}
		for _, text := range noteLines(result) {
			line("%s", text)
		}
		line("- Tags : %s", code(strings.Join(a.Tags, ", ")))
		line("- `content_ok` : %t, `freshness` : %s", a.ContentOK, code(a.Freshness))
		if a.ContentIssue != "" {
			line("- Problème signalé : %s", code(a.ContentIssue))
		}
		if result.Case.Input.Kind != capture.KindImage {
			line("- Chiffres et mots de code absents de la source, à vérifier : %s", codeList(result.UnknownFacts))
		}
		line("- Fidélité : … /5, clarté : … /5, classement : … /5\n")
		// Quoted, so that the headings of a fiche stay out of the outline of the report.
		for text := range strings.SplitSeq(strings.TrimSpace(export.RenderFiche(a.Fiche)), "\n") {
			line("%s", strings.TrimRight("> "+text, " "))
		}
	}
	if _, err := io.WriteString(w, b.String()); err != nil {
		return fmt.Errorf("write the report: %w", err)
	}
	return nil
}

// stopReason is why a run stopped, in French.
func stopReason(err error) string {
	switch {
	case errors.Is(err, ErrCap):
		return "l'appel suivant pouvait dépasser le plafond de dépense"
	case errors.Is(err, context.Canceled):
		return "interrompu"
	case errors.Is(err, ErrAccess):
		return "le service d'IA refuse la clé ou le compte"
	case errors.Is(err, ErrUnknownModel):
		return "le service d'IA ne connaît pas le modèle"
	}
	return "erreur du harnais, " + code(err.Error())
}

func verdict(r Result) string {
	blocking, other := r.failures()
	switch {
	case r.Outcome == OutcomeNoAnswer:
		return "**sans réponse**"
	case r.Outcome == OutcomeNotJudged:
		return "**non jugé**"
	case blocking > 0:
		return fmt.Sprintf("**bloquant** (%d)", len(r.Failures))
	case other > 0:
		return fmt.Sprintf("à revoir (%d)", other)
	}
	return "réussi"
}

// missingFacts are the numbers of facts the first fiche and the fiche judged lack.
func missingFacts(r Result) string {
	if r.Outcome != OutcomeValid {
		return "—"
	}
	return fmt.Sprintf("%d → %d", r.Second.Before.Facts, r.Second.After.Facts)
}

// rejectedReason is why the first answer was rejected and asked again.
func rejectedReason(r Result) string {
	if r.Rejected.Reason == "" {
		return "non"
	}
	return code(r.Rejected.Reason)
}

// secondVerdict tells what became of the second pass.
func secondVerdict(r Result) string {
	switch {
	case r.Second.Outcome == "":
		return "non"
	case r.Second.Outcome == secondCompleted:
		return "complétée"
	case r.Outcome == OutcomeNotJudged:
		return "sans suite : " + code(r.Second.Outcome)
	}
	return "gardée la première : " + code(r.Second.Outcome)
}

func proposal(name string, proposed bool) string {
	if proposed {
		return name + " (proposition)"
	}
	return name
}

func dollars(usd float64) string {
	return strings.Replace(fmt.Sprintf("%.4f $", usd), ".", ",", 1)
}

// seconds is d in seconds, in French.
func seconds(d time.Duration) string {
	return strings.Replace(fmt.Sprintf("%.1f s", d.Seconds()), ".", ",", 1)
}

// callDurations are the durations of the calls of r, in their order.
func callDurations(r Result) string {
	var each []string
	for _, d := range r.Durations {
		each = append(each, seconds(d))
	}
	return cell(strings.Join(each, " + "))
}

func plural(n int) string {
	if n > 1 {
		return "s"
	}
	return ""
}

// cell is a text in a cell of a table; the texts of an answer are on one line there.
func cell(s string) string {
	if s == "" {
		return "—"
	}
	return strings.NewReplacer("|", `\|`, "\n", " ").Replace(s)
}

// code is a text of a case or of an answer as inline code, so that none of it is read as
// Markdown: its delimiter is longer than any run of backticks in it.
func code(s string) string {
	s = strings.NewReplacer("\r", "", "\n", " ⏎ ").Replace(s)
	fence := "`"
	for strings.Contains(s, fence) {
		fence += "`"
	}
	if len(fence) == 1 && s != "" {
		return fence + s + fence
	}
	return fence + " " + s + " " + fence
}

// codeList is each of texts as inline code, « aucun » without any.
func codeList(texts []string) string {
	if len(texts) == 0 {
		return "aucun"
	}
	list := make([]string, len(texts))
	for i, text := range texts {
		list[i] = code(text)
	}
	return strings.Join(list, ", ")
}

// indented is raw on several lines, as it is when it is not valid JSON. No line of indented JSON
// starts with a backtick: it cannot close its fenced block.
func indented(raw json.RawMessage) string {
	var buf bytes.Buffer
	if err := json.Indent(&buf, raw, "", "  "); err != nil {
		return string(raw)
	}
	return buf.String()
}

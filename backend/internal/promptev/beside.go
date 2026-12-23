package promptev

import (
	"fmt"
	"slices"
	"strings"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/naming"
)

// This file checks and counts what an answer gives beside its fiche: the other categories, the
// subjects and the question to search on the internet (RG-34, RG-50, analysis-prompt-13 design D11).

// checkBeside applies the points 9 and 10 of the eval set to a. Only a word that the question must not
// hold blocks: the question would leave to an outside service.
func checkBeside(e Expected, a Answer) []Failure {
	var failures []Failure
	fail := func(blocking bool, check, text string) {
		failures = append(failures, Failure{Blocking: blocking, Check: check, Text: text})
	}
	filed := append([]string{a.CategoryPath}, a.SecondaryPaths...)
	for _, want := range e.AlsoIn {
		if !slices.ContainsFunc(filed, func(path string) bool { return path == want || strings.HasPrefix(path, want+pathSeparator) }) {
			fail(false, "catégorie manquante", want+", rangé dans : "+strings.Join(filed, " ; "))
		}
	}
	if e.MaxSecondary != nil && len(a.SecondaryPaths) > *e.MaxSecondary {
		fail(false, "trop de catégories secondaires", fmt.Sprintf("%d, attendu au plus %d : %s",
			len(a.SecondaryPaths), *e.MaxSecondary, strings.Join(a.SecondaryPaths, " ; ")))
	}
	for _, want := range e.Subjects {
		if !slices.ContainsFunc(a.Subjects, func(subject string) bool {
			return strings.Contains(naming.CategoryKey(subject), naming.CategoryKey(want))
		}) {
			fail(false, "sujet absent", want+", gardés : "+strings.Join(a.Subjects, " ; "))
		}
	}

	switch {
	case e.wantsQuestion() && a.WrittenQuestion == "":
		fail(false, "question pour le web absente", "")
	case e.wantsQuestion() && a.WebQuestion == "":
		fail(false, "question pour le web écartée", a.WrittenQuestion)
	case e.WebQuestion != nil && !*e.WebQuestion && a.WrittenQuestion != "":
		fail(false, "question pour le web inattendue", a.WrittenQuestion)
	}
	for _, want := range e.QuestionMustContain {
		if a.WebQuestion != "" && !strings.Contains(strings.ToLower(a.WebQuestion), strings.ToLower(want)) {
			fail(false, "texte absent de la question", want)
		}
	}
	for _, unwanted := range e.QuestionMustNotContain {
		if containsWords(strings.ToLower(a.WrittenQuestion), strings.ToLower(unwanted)) {
			fail(true, "texte interdit dans la question", unwanted)
		}
	}
	return failures
}

// Beside are the figures of one model on what its valid answers give beside the fiche. The shares leave
// out the cases that expect a second category, or a question: they say whether the AI gives one too
// readily (docs/prompt/eval-set.md, « Notation »).
type Beside struct {
	Fiches, WithSecondary int
	Links, WithQuestion   int // a question the AI wrote, kept or dropped
	// Of every valid answer: the other categories that did not suit, the fiches without subject, and the
	// questions that Hippo dropped.
	LeftOut, WithoutSubject, Dropped int
}

// Beside sums the valid results of model on the cases of folder.
func (r Run) Beside(model, folder string) Beside {
	var b Beside
	for _, result := range r.Results {
		if result.Model != model || result.Case.Folder != folder || result.Outcome != OutcomeValid {
			continue
		}
		a, e := result.Answer, result.Case.Expected
		if len(e.AlsoIn) < 2 { // two paths: one of them is another category
			b.Fiches++
			if len(a.SecondaryPaths) > 0 {
				b.WithSecondary++
			}
		}
		if result.Case.Input.Kind == capture.KindLink && !e.wantsQuestion() {
			b.Links++
			if a.WrittenQuestion != "" {
				b.WithQuestion++
			}
		}
		b.LeftOut += a.LeftOutCategories
		if len(a.Subjects) == 0 {
			b.WithoutSubject++
		}
		if a.droppedQuestion() {
			b.Dropped++
		}
	}
	return b
}

// droppedQuestion tells whether Hippo dropped the question the AI wrote.
func (a Answer) droppedQuestion() bool { return a.WrittenQuestion != "" && a.WebQuestion == "" }

// share is part of whole, in French, with its percentage.
func share(part, whole int) string {
	if whole == 0 {
		return "—"
	}
	return fmt.Sprintf("%d sur %d (%d %%)", part, whole, (100*part+whole/2)/whole)
}

// besideLines are the lines of the report on what a gives beside its fiche.
func besideLines(a Answer) []string {
	secondary, question := "aucune", "aucune"
	if len(a.SecondaryPaths) > 0 {
		secondary = codeList(a.SecondaryPaths)
	}
	if a.LeftOutCategories > 0 {
		secondary += fmt.Sprintf(" (%d ignorée%s)", a.LeftOutCategories, plural(a.LeftOutCategories))
	}
	if a.WrittenQuestion != "" {
		question = code(a.WrittenQuestion)
	}
	if a.droppedQuestion() {
		question += ", **écartée par Hippo**"
	}
	return []string{
		"- Catégories secondaires : " + secondary,
		"- Sujets : " + codeList(a.Subjects),
		"- Question pour le web : " + question,
	}
}

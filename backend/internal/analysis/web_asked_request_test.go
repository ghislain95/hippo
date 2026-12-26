package analysis_test

import (
	"bytes"
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// What leaves with a search that a capture note asks for (RG-12, RG-158, capture-note design D14). Every
// name, figure and text is invented.

// askingItem is an item on Orane whose note is note, whose AI asked question, and whose fiche says fiche.
func askingItem(note, question string, fiche ...string) store.WebItem {
	item := noted(note, "Orane sauvegarde un NAS la nuit. La version 4 pèse 30 Mo.")
	item.Question, item.Fiche = question, strings.Join(fiche, "\n")
	return item
}

func TestAskedWebRequest(t *testing.T) {
	t.Parallel()
	const (
		passage  = "cherche s'il y a mieux en 2026"
		note     = "Pour l'anniversaire de Nino, 12 ans, " + passage
		question = "Quelles alternatives à Orane existent en 2026 ?"
	)
	build := func(item store.WebItem, passages string) (analysis.WebRequest, error) {
		return analysis.NewAskedWebRequest(testModel, webPrompt, item, passages, webDay)
	}

	t.Run("no byte holds the rest of the note", func(t *testing.T) {
		item := askingItem(note, question, "Orane sauvegarde un NAS.", "Un cadeau pour Nino.", "Dès 12 ans.", "La version 4 pèse 30 Mo.", "Mieux que rien en 2026.")
		r, err := build(item, passage)
		if err != nil {
			t.Fatal(err)
		}
		for _, private := range []string{"Nino", "anniversaire", "12 ans", passage, item.URL, item.ID, *item.SiteName} {
			if bytes.Contains(bytes.ToLower(r.Body), []byte(strings.ToLower(private))) {
				t.Errorf("the request holds %q", private)
			}
		}
		_, message := asked(t, r)
		if message["question"] != question || message["titre"] != "Installer Orane" ||
			message["fiche"] != "Orane sauvegarde un NAS.\nLa version 4 pèse 30 Mo.\nMieux que rien en 2026." || r.KeptHome != 2 {
			t.Errorf("message %v, %d kept home; want the two lines on Nino left out", message, r.KeptHome)
		}
	})

	t.Run("a title that holds a word of the rest of the note stays home", func(t *testing.T) {
		item := askingItem(note, question, "Orane sauvegarde un NAS.")
		item.Title = "Orane, le cadeau de NINO"
		r, err := build(item, passage)
		if err != nil {
			t.Fatal(err)
		}
		if _, message := asked(t, r); message["titre"] != "" || r.KeptHome != 1 {
			t.Errorf("message %v, %d kept home; want no title", message, r.KeptHome)
		}
	})

	t.Run("a word of the passage may leave, where the supplement keeps it home", func(t *testing.T) {
		item := askingItem("cherche une version gauchère", "Orane existe-t-il en version gauchère ?", "Rien sur une version gauchère.")
		r, err := build(item, *item.Note)
		if err != nil || r.KeptHome != 0 {
			t.Errorf("%v, %d kept home; want the question and the line sent", err, r.KeptHome)
		}
		if _, err := analysis.NewWebRequest(testModel, webPrompt, item, webDay); !errors.Is(err, analysis.ErrQuestionRepeatsNote) {
			t.Errorf("the supplement asks it: %v", err)
		}
	})

	t.Run("the name to compare with stays home, with the lines that hold it", func(t *testing.T) {
		const both = "Compare avec Parlotte. Cherche le prix."
		if _, err := build(askingItem(both, "Quel est le prix d'Orane face à Parlotte ?"), "Cherche le prix."); !errors.Is(err, analysis.ErrRequestNotSent) {
			t.Errorf("NewAskedWebRequest = %v, want it refused", err)
		}
		r, err := build(askingItem(both, "Quel est le prix d'Orane ?", "Moins complet que Parlotte.", "L'article compare trois outils."), "Cherche le prix.")
		if err != nil {
			t.Fatal(err)
		}
		if _, message := asked(t, r); message["fiche"] != "L'article compare trois outils." {
			t.Errorf("fiche = %q", message["fiche"])
		}
	})

	t.Run("a question that may not leave is refused, whole", func(t *testing.T) {
		for name, refused := range map[string]string{
			"the rest of the note": "Quel cadeau pour Nino en 2026 ?", "too long": "Orane" + strings.Repeat(" ?", 98), "an address": "Orane sur https://fictor.example ?",
			"a year of nowhere": "Orane en 2027 ?", "two lines": "Orane ?\nEn 2026 ?", "nothing": " ",
		} {
			r, err := build(askingItem(note, refused, "Orane sauvegarde un NAS."), passage)
			if !errors.Is(err, analysis.ErrRequestNotSent) || r.Body != nil {
				t.Errorf("%s: NewAskedWebRequest = %v with %d bytes, want it refused", name, err, len(r.Body))
			}
			if err != nil && strings.Contains(err.Error(), "Nino") {
				t.Errorf("%s: the error tells the question", name)
			}
		}
	})

	t.Run("without a passage or a note nothing leaves", func(t *testing.T) {
		if _, err := build(askingItem(note, question), ""); !errors.Is(err, analysis.ErrRequestNotSent) {
			t.Errorf("without a passage: %v", err)
		}
		item := askingItem(note, question)
		item.Note = nil
		if _, err := build(item, passage); !errors.Is(err, analysis.ErrRequestNotSent) {
			t.Errorf("without a note: %v", err)
		}
	})

	t.Run("a note that no longer holds the passage keeps all its words home", func(t *testing.T) {
		if _, err := build(askingItem("pour Nino, gaucher", "Orane pour gaucher ?"), "cherche le prix"); !errors.Is(err, analysis.ErrRequestNotSent) {
			t.Errorf("NewAskedWebRequest = %v, want it refused", err)
		}
	})

	t.Run("the numbers of an image are those of its title and its fiche, its words are not", func(t *testing.T) {
		image := func(question string) store.WebItem {
			item := askingItem("Pour la lampe de Nino, trouve le prix", question, "Bras de 62 cm.")
			item.Title, item.Sources, item.SiteName, item.URL = "Orvalo 3 de Nino", store.ItemSources{}, nil, ""
			return item
		}
		for question, sent := range map[string]bool{
			"Quel est le prix du modèle Orvalo 3 ?": true, "Orvalo à bras de 62 cm : quel prix ?": true,
			"Quel est le prix du modèle Orvalo 4 ?": false, "Orvalo 3 de Nino : quel prix ?": false,
		} {
			if _, err := build(image(question), "trouve le prix"); (err == nil) != sent {
				t.Errorf("%q: %v, want it sent: %v", question, err, sent)
			}
		}
	})

	t.Run("a number that only the title or the fiche of a link gives does not leave", func(t *testing.T) {
		item := askingItem(note, "Orane 7 en 2026 ?", "Orane 7 est sorti.")
		item.Title = "Orane 7"
		if _, err := build(item, passage); !errors.Is(err, analysis.ErrRequestNotSent) {
			t.Errorf("NewAskedWebRequest = %v, want it refused", err)
		}
	})

	t.Run("its form is that of a supplement, addresses left out", func(t *testing.T) {
		item := askingItem(passage, question, "Voir https://fictor.example/a.", "Orane sauvegarde un NAS.")
		r, err := build(item, passage)
		if err != nil {
			t.Fatal(err)
		}
		item.Note = nil
		if same := webRequest(t, item); !slices.Equal(same.Body, r.Body) {
			t.Errorf("the request is\n%s\nwant\n%s", r.Body, same.Body)
		}
		if bytes.Contains(r.Body, []byte("fictor.example")) {
			t.Error("an address leaves")
		}
	})
}

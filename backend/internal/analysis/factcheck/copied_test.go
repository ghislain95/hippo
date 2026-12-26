package factcheck_test

import (
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
)

func TestOwnWords(t *testing.T) {
	t.Parallel()
	const page = "Nettoyer un canapé en velours\n\nLe velours marque vite.\n\nOubliez le savon noir : l'eau tiède suffit pour la plupart des taches. Tamponnez sans frotter, puis laissez sécher 4 heures. Franchement je l'ai testé pendant trois mois, une bonne idée de cadeau. Déjà vu. Lisez https://example.com/velours pour le mode d'emploi complet du canapé."
	const title = "Lasagnes de Nonna | Fictif"
	const copied = "Oubliez le savon noir : l'eau tiède suffit pour la plupart des taches."
	for _, tt := range []struct{ name, note, added, want string }{
		{"a sentence of the page is not theirs", copied, "Tu sais déjà que l'eau tiède suffit pour la plupart des taches, sans savon noir.", ""},
		{"whatever its case and its signs", "oubliez le savon noir, l’eau tiède suffit pour la plupart des taches", "Tu sais que l'eau tiède suffit.", ""},
		{"a part of a sentence of the page is not either", "l'eau tiède suffit pour la plupart des taches", "Tu sais que l'eau tiède suffit.", ""},
		{"their own sentence beside it stays", copied + " Déjà testé sur le fauteuil.", "Tu l'as déjà testé sur le fauteuil.", "Tu l'as déjà testé sur le fauteuil."},
		{"before it too", "Déjà testé sur le fauteuil. " + copied, "Tu l'as déjà testé sur le fauteuil.", "Tu l'as déjà testé sur le fauteuil."},
		{"on another line too", copied + "\n\n2026-12-26 — déjà testé sur le fauteuil", "Tu l'as déjà testé sur le fauteuil.", "Tu l'as déjà testé sur le fauteuil."},
		{"a sentence that says more than the page is theirs", "l'eau tiède suffit pour la plupart des taches de Nino", "L'eau tiède suffit pour les taches de Nino.", "L'eau tiède suffit pour les taches de Nino."},
		{"a few words that the page has by chance are theirs", "savon noir raté", "Tu as raté avec le savon noir.", "Tu as raté avec le savon noir."},
		{"a short note that the page happens to say is theirs", "je l'ai testé", "Tu l'as testé.", "Tu l'as testé."},
		{"five words too", "une bonne idée de cadeau", "Une bonne idée de cadeau.", "Une bonne idée de cadeau."},
		{"a short sentence of the page too", "Déjà vu.", "Déjà vu.", "Déjà vu."},
		{"six words of the page are not", "je l'ai testé pendant trois mois", "Tu l'as testé pendant trois mois.", ""},
		{"the title, however short, is not", "Lasagnes de Nonna", "Lasagnes de Nonna.", ""},
		{"nor with the name of its site", "Lasagnes de Nonna | Fictif", "Tu veux faire les lasagnes de Nonna.", ""},
		{"their own words after its site stay", "Lasagnes de Nonna | Fictif\ntrop salées", "Tu les as trouvées trop salées.", "Tu les as trouvées trop salées."},
		{"nor a sentence of the page around an address", "Lisez https://example.com/velours pour le mode d'emploi complet du canapé.", "Tu veux lire le mode d'emploi complet du canapé.", ""},
		{"their own words under the title stay", "Lasagnes de Nonna\ntrop salées", "Tu les as trouvées trop salées.", "Tu les as trouvées trop salées."},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			if got := factcheck.SaidPart(tt.added, factcheck.OwnWords(tt.note, title, page), ""); got != tt.want {
				t.Errorf("kept %q from the words %q, want %q", got, factcheck.OwnWords(tt.note, title, page), tt.want)
			}
		})
	}
	t.Run("a title stored without its site is told all the same", func(t *testing.T) {
		const title = "Nettoyer un canapé en velours sans l'abîmer"
		if got := factcheck.OwnWords(title+" | Fictif", title); got != "Fictif" {
			t.Errorf("OwnWords = %q, want the name of the site alone", got)
		}
	})
	t.Run("an address alone stays under a title that has a part without a word", func(t *testing.T) {
		const note = "trop cher\nhttps://shop.example/x"
		if got := factcheck.OwnWords(note, "Regardez ça ! 🎉"); got != note {
			t.Errorf("OwnWords = %q, want %q", got, note)
		}
	})
	t.Run("without a title nor a text of the page, the note is as it is", func(t *testing.T) {
		if got := factcheck.OwnWords(copied, ""); got != copied {
			t.Errorf("OwnWords = %q", got)
		}
	})
}

package factcheck

import "testing"

func TestStillAsks(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		name, kind, passage, former, note string
		want                              bool
	}{
		{"erased", RequestWeb, "Cherche le prix.", "sans le bootcamp. Cherche le prix.", "sans le bootcamp.", false},
		{"longer", RequestWeb, "Cherche le prix.", "sans le bootcamp. Cherche le prix.", "sans le bootcamp. Cherche le prix en dollars.", false},
		{"another word", RequestWeb, "Cherche le prix", "Cherche le prix", "Cherche la licence", false},
		{"the same note, longer", RequestWeb, "Cherche le prix.", "Cherche le prix.", "Cherche le prix.\n\n— 26 décembre 2026 : et compare avec Parlotte", true},
		{"another sentence changed", RequestWeb, "Cherche le prix.", "sans le bootcamp. Cherche le prix.", "avec le bootcamp. Cherche le prix.", true},
		{"another punctuation, another case", RequestWeb, "Cherche le prix.", "sans le bootcamp. Cherche le prix.", "sans le bootcamp, cherche le prix", true},
		{"a longer sentence whose end stays home", RequestWeb, "cherche un vélo", "cherche un vélo", "cherche un vélo pour Nino", true},
		{"a negation", RequestWeb, "chercher le prix ?", "Peux-tu chercher le prix ?", "Pas besoin de chercher le prix ?", false},
		{"a name of the passage", RequestWeb, "Cherche le prix du Fictor", "Cherche le prix du Fictor", "à lire, cherche le prix du Fictor", true},
		{"a name that only the page tells", RequestWeb, "ça sert à quoi ?", "Avec Fictor, ça sert à quoi ?", "Avec Fictor, ça sert à quoi ? Merci.", true},
		{"a name after « avec » that only the page tells", RequestWeb, "cherche un vélo avec Shimano", "cherche un vélo avec Shimano", "à lire, cherche un vélo avec Shimano", true},
		{"a question beside a new request", RequestWeb, "Ça sert à quoi ?", "Ça sert à quoi ?", "Ça sert à quoi ? Cherche le prix.", true},
		{"one passage of two erased", RequestWeb, "Cherche le prix\ncherche la licence", "Cherche le prix, cherche la licence", "Cherche le prix", false},
		{"both kept", RequestWeb, "Cherche le prix\ncherche la licence", "Cherche le prix, cherche la licence", "Vite. Cherche le prix, cherche la licence", true},
		{"a comparison", RequestCompare, "Compare avec Parlotte.", "Compare avec Parlotte.", "Compare avec Parlotte. Cherche le prix.", true},
		{"a comparison with another name", RequestCompare, "Compare avec Parlotte", "Compare avec Parlotte", "Compare avec Trivio", false},
		{"a comparison that names the web", RequestCompare, "compare avec Parlotte", "compare en ligne avec Parlotte", "à lire, compare en ligne avec Parlotte", true},
		{"a comparison heard in a search", RequestCompare, "Cherche mieux", "Cherche mieux", "Cherche mieux. Compare avec Parlotte.", true},
		{"a note that no longer asks", RequestWeb, "Cherche le prix", "Cherche le prix", "", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := StillAsks(tc.kind, tc.passage, tc.former, tc.note); got != tc.want {
				t.Errorf("StillAsks(%q, %q) = %t, want %t", tc.passage, tc.note, got, tc.want)
			}
		})
	}
}

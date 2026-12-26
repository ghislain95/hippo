package factcheck

import "testing"

func TestOfTheOther(t *testing.T) {
	t.Parallel()
	const (
		own   = "Hébergement en Suisse. Licence propriétaire. Elle coûte 12 € par mois."
		other = "Hébergements en Irlande. Licence libre, sans abonnement. Il ne chiffre pas les notes."
	)
	for _, tc := range []struct {
		name, side, own, other string
		want                   bool
	}{
		{"nothing", "", own, other, false},
		{"its own words", "hébergement en Suisse", own, other, false},
		{"the words of both", "hébergement", own, other, false},
		{"a word of the other", "hébergement en Irlande", own, other, true},
		{"in the plural, in capitals", "LIBRES", own, other, true},
		{"a word of neither", "hébergement souverain", own, other, false},
		{"a word that tells nothing", "les siennes, avec 12 €", own, other, false},
		{"a figure is for another check", "8 € par mois", own, "8 € par mois", false},
		{"a word hidden by a sign that does not show", "Ir\u00adlande", own, other, true},
		{"a denial that its own does not make", "ne coûte pas 12 €", own, other, true},
		{"a denial of the other in other words", "aucune licence", own, other, true},
		{"a denial that neither makes", "pas en Suisse", own, "Licence libre.", false},
		{"a denial of its own", "pas de licence", "Pas de licence. Il pèse 40 Mo.", other, false},
		{"« zéro » denies too", "sans publicité", "Gratuit et zéro publicité.", "Aucun compte. Publicité partout.", false},
		{"« plus » denies nothing", "plus de 12 €", own, "Plus de 8 €.", false},
		{"a denial that its own makes of something else", "ne coûte pas 12 €", own + " Pas de version Linux.", other, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			if got := OfTheOther(tc.side, tc.own, tc.other); got != tc.want {
				t.Errorf("OfTheOther(%q) = %t, want %t", tc.side, got, tc.want)
			}
		})
	}
}

package factcheck_test

import (
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
)

// The names, the versions and the amounts of money of a sentence found on the web, each as a page writes it
// (web-supplement design D8, points 6 and 7). Every name and figure is invented.

type written struct {
	name, text string
	sources    []string
	invents    bool
}

func checkWritten(t *testing.T, invents func(text string, sources ...string) bool, cases []written) {
	t.Helper()
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			t.Parallel()
			if got := invents(c.text, c.sources...); got != c.invents {
				t.Errorf("%q beside %q: invents = %t, want %t", c.text, c.sources, got, c.invents)
			}
		})
	}
}

func TestInventsName(t *testing.T) {
	t.Parallel()
	checkWritten(t, factcheck.InventsName, []written{
		{"a name that no source writes", "Orane est sous licence MIT.", []string{"Orane is under the Apache License"}, true},
		{"a name of a source", "Orane est sous licence MIT.", []string{"Orane", "the MIT License"}, false},
		{"the first word of the sentence is no name", "Dorvik est libre.", nil, false},
		{"nor is the first one after its opening sign", "« Dorvik » est libre.", nil, false},
		{"a figure is a first word", "3 Dorvik existent.", nil, true},
		{"nor is the first word of the next sentence", "Il est libre. Elle est gratuite ! Tout est dit.", nil, false},
		{"a second word is one, after a colon too", "Licence : Dorvik.", nil, true},
		{"an initial ends no sentence", "Il est écrit par J. Dorvik.", []string{"J"}, true},
		{"a word without capital is no name", "Il est libre et gratuit.", nil, false},
		{"a capital inside a word makes a name", "Il existe pour zorgOS.", nil, true},
		{"the case does not count", "Il sauvegarde un NAS sous ZorgOS.", []string{"a nas, zorgos"}, false},
		{"nor do the accents, composed or not", "La ville d'E\u0301lan et celle de Dorvík.", []string{"Elan, Dorvik"}, false},
		{"nor does an elision", "La licence d'Orane et celle qu’Orane garde.", []string{"Orane"}, false},
		{"nor does a sign without width", "La licence de Dor\u00advik.", []string{"Dorvik"}, false},
		{"a name joined to a version", "Il est sous licence Apache.", []string{"licensed under Apache-2.0"}, false},
		{"a piece of a word holds no name", "Il est écrit en Go.", []string{"it is good, in a gondola"}, true},
		{"a name goes with its figures", "Il lit le format ZP4.", []string{"it reads ZP3 and 4"}, true},
		{"the same with the right figure", "Il lit le format ZP4.", []string{"it reads zp4"}, false},
		{"the signs that end a name count", "Il est écrit en C++.", []string{"written in C"}, true},
		{"and a source that has them", "Il est écrit en C++, ou en C#.", []string{"C#, C++."}, false},
		{"a letter that its page glues to a figure", "Il consomme 75 W.", []string{"75W"}, false},
		{"a point inside a name ends no sentence", "Il utilise Tyl.JS.", []string{"Tyl"}, true},
		{"a name that its page writes in two words", "Il est sous GPLv3, avec ZorgUI.", []string{"licensed under GPL v3, Zorg UI"}, false},
		{"and the other way round", "Il est sous GPL v3, avec Zorg UI.", []string{"licensed under GPLv3, ZorgUI"}, false},
		{"the v of a version aside", "Il est sous GPLv3, puis sous GPL 3.", []string{"GPL-3.0"}, false},
		{"another version of the same", "Il est sous GPLv3.", []string{"GPL v2, 3"}, true},
		{"an acronym by its words", "Il est sous licence GPL.", []string{"under the GNU General Public License, Version 3"}, false},
		{"a longer one", "Il est sous licence AGPL.", []string{"the GNU Affero General\u00a0Public-License"}, false},
		{"one of two letters, with an accent", "Il est vendu aux EU.", []string{"États-Unis"}, false},
		{"its words have a capital", "Il est sous licence MIT.", []string{"make it today, Make it Today"}, true},
		{"they follow each other", "Il est sous licence MIT.", []string{"Mobile, Indexed, Tested", "Mobile\nIndex\nTool", "Mobile Index for Tests"}, true},
		{"all of them", "Il est sous licence AGPL.", []string{"the GNU General Public License"}, true},
		{"in one source", "Il est sous licence GPL.", []string{"General Public", "License"}, true},
		{"a word with small letters is no acronym", "Il est écrit par Gpl.", []string{"General Public License"}, true},
		{"seven capitals are none", "Il est fait par ABCDEFG.", []string{"Aa Bb Cc Dd Ee Ff Gg"}, true},
		{"the version of an acronym is to prove", "Il est sous GPLv3.", []string{"the GNU General Public License", "3 modules"}, true},
		{"by the figure that follows its words", "Il est sous GPLv3.", []string{"the GNU General Public License, Version 3"}, false},
		{"or that follows them at once", "Il est sous GPLv3.", []string{"the GNU General Public License v3.0"}, false},
		{"not by another one", "Il est sous GPLv3.", []string{"the GNU General Public License, Version 2, 3 modules"}, true},
		{"nor by the one of the next sentence", "Il est sous GPLv3.", []string{"the GNU General Public License. 3 modules", "the GNU General Public License. Version 3 of Tyl", "GPL. 3 modules", "GPL, 3 modules"}, true},
		{"the same acronym with its version in words", "Il est sous GPLv3.", []string{"under GPL, version 3"}, false},
		{"a version in words is that of the acronym", "Il est sous GPL version 3.", []string{"licensed GPLv3"}, false},
		{"whatever the version of the page", "Il est sous GPL version 3.", []string{"licensed GPLv2, with 3 modules"}, true},
		{"the same for its family", "Il est sous AGPL version 3.", []string{"licensed AGPLv2, with 3 modules"}, true},
		{"after an acronym in brackets", "Il est sous GPLv2.", []string{"the General Public License (GPL) version 2"}, false},
		{"another one after them", "Il est sous GPLv3.", []string{"the General Public License (GPL) version 2, with 3 modules"}, true},
		{"the acronym without its version", "Il est sous GPL.", []string{"licensed GPLv3"}, false},
		{"an acronym by the words of another", "Il est sous GPL.", []string{"the GNU Affero General Public License", "the Lesser General Public License"}, true},
		{"an article before its words", "Il est sous GPL.", []string{"The General Public License"}, false},
		{"another acronym before its words", "Il est sous GPL.", []string{"GNU General Public License"}, false},
		{"GNU before a licence of its family", "Il est sous GNU GPL version 3, puis sous GNU AGPL.", []string{"GPLv3, AGPL"}, false},
		{"GNU alone is to prove", "Il est fait par GNU.", nil, true},
		{"taxes and public holidays", "Il coûte 9 € TTC et ferme à Noël, à Pâques et à la Toussaint.", nil, false},
		{"a price without taxes needs its page", "Il coûte 9 € HT.", []string{"9 € TTC"}, true},
		{"a version is no name", "La branche V2 est stable.", nil, false},
		{"a unit after its number is none", "Il faut 8 Go, 512\u00a0Mo ou 2To, pour 3 M€.", nil, false},
		{"the same letters without a number are one", "Il est écrit en Go.", nil, true},
		{"a name after a number is one", "Le Tyl 18 Pro existe.", []string{"Tyl 18"}, true},
		{"nothing written", "", nil, false},
	})
}

func TestInventsVersion(t *testing.T) {
	t.Parallel()
	cited := func(text string, pages ...string) bool { return factcheck.InventsVersion(text, pages) }
	checkWritten(t, cited, []written{
		{"a version that no source writes", "Orane 3.0 est là.", []string{"Orane 2.0"}, true},
		{"its first figure proves nothing", "Orane 3.0 est là.", []string{"Trois façons, 3 modules"}, true},
		{"a longer version proves nothing", "Orane 3.2 est là.", []string{"Orane 3.2.1"}, true},
		{"a version of a source", "Orane 3.2.1 est là.", []string{"rien", "Orane 3.2.1."}, false},
		{"a leading v does not count", "Orane 0.23.1 est là.", []string{"v0.23.1"}, false},
		{"on either side", "Orane v0.23.1 est là.", []string{"0.23.1"}, false},
		{"a version joined to a name", "Sous licence Apache 2.0.", []string{"Apache-2.0"}, false},
		{"a whole number is no version", "Orane 3 est là.", nil, false},
		{"a price is no version", "Orane coûte 12.50 €.", nil, false},
		{"a figure cut in thousands is none", "Elle pèse 1.299,5 kg.", []string{"1299.5 kg"}, false},
		{"a comma separates decimals", "Elle mesure 8.5 cm.", []string{"8,5 cm"}, false},
		{"nothing written", "", nil, false},
	})
}

// One version at least comes from the pages: the one of the fiche is not the last one.
func TestInventsVersionOfTheRequest(t *testing.T) {
	t.Parallel()
	const asked = "Installer Orane 2.10"
	checkWritten(t, func(text string, pages ...string) bool { return factcheck.InventsVersion(text, pages, asked) }, []written{
		{"the version of the request alone", "Orane 2.10 est la dernière version.", []string{"Orane, the latest version"}, true},
		{"beside one of the page", "Orane 3.0 remplace Orane 2.10.", []string{"Orane 3.0"}, false},
		{"the same in the page", "Orane 2.10 est la dernière version.", []string{"Orane 2.10"}, false},
		{"beside one that nobody writes", "Orane 3.0 remplace Orane 2.9.", []string{"Orane 3.0"}, true},
	})
}

func TestSameSubject(t *testing.T) {
	t.Parallel()
	// Each of the French words below stands in the page too, with a capital.
	const page = "Tyl is an open source tool. On Tyl, depuis 2026. Le Vesta. Visual Studio Code. Désormais à 12 €. " +
		"Prix : 12 €. Deux offres. Version payante. Gratuit. Attention. Nouvelle offre. Tyl.js. Plan Pro. Offre Pro. Premium. Personne. Nul. Installer. Team. Essai Pro. Migrer. Standard Notes. dorvik"
	for _, tc := range []struct {
		name, sentence, other string
		want                  bool
	}{
		{"the same name", "Tyl garde ses copies", "Tyl est libre.", true},
		{"in another case", "TYL garde ses copies", "Tyl est libre.", true},
		{"another name", "Dorvik garde ses copies", "Tyl est libre.", false},
		{"a name that the page does not hold", "Orane garde ses copies", "Orane est libre.", false},
		{"the same article", "Le Vesta garde ses copies", "Le Vesta est libre.", false},
		{"a pronoun", "On garde ses copies", "On paie 12 €.", false},
		{"a word of time", "Depuis 2026, Tyl est payant", "Depuis 2026, il coûte 12 €.", false},
		{"in brackets", "Tyl garde ses copies", "(Tyl est libre.)", false},
		{"a name of several words", "Visual Studio Code a des modules", "Visual Studio Code est libre.", true},
		{"a name and its version", "Tyl garde ses copies", "Tyl 3.2 est libre.", true},
		{"a name with a point", "Tyl.js garde ses copies", "Tyl.js est libre.", true},
		{"another verb", "Tyl garde ses copies", "Tyl nécessite un serveur.", true},
		{"a verb denied", "Tyl garde ses copies", "Tyl n'est plus développé.", true},
		{"a verb with its pronoun", "Tyl garde ses copies", "Tyl se lance dans un onglet.", true},
		// A French noun has an article before a verb: a word without one, or without the verb, names nothing.
		{"an adverb before a pronoun", "Désormais Dorvik a un concurrent", "Désormais, il coûte 12 €.", false},
		{"a noun without its verb", "Prix en hausse chez Dorvik", "Prix de 12 € par mois.", false},
		{"a number", "Deux outils se ressemblent", "Deux offres existent, à 12 € et à 20 €.", false},
		{"a noun before a preposition written as a verb", "Version récente de Dorvik", "Version à 12 € par mois.", false},
		{"a noun written as a verb", "Nouvelle version de Dorvik", "Nouvelle offre à 12 € par mois.", false},
		{"an adjective", "Gratuit chez Dorvik", "Gratuit pour les associations.", false},
		{"what stands before a colon", "Attention à Dorvik", "Attention : 12 € par mois.", false},
		{"what goes on after a comma", "Tyl garde ses copies", "Tyl, est-il dit, coûte 12 €.", false},
		{"nobody", "Personne ne connaît Dorvik", "Personne ne paie 12 €.", false},
		{"a plan of an unknown thing", "Plan Pro de Dorvik", "Plan Pro coûte 12 € par mois.", false},
		{"an offer of an unknown thing", "Offre Pro de Dorvik", "Offre Pro coûte 12 € par mois.", false},
		{"a level alone", "Premium chez Dorvik", "Premium coûte 12 € par mois.", false},
		{"another level alone", "Team chez Dorvik", "Team coûte 12 € par mois.", false},
		{"a trial of an unknown thing", "Essai Pro de Dorvik", "Essai Pro est offert un mois.", false},
		{"another thing one does", "Migrer vers Dorvik demande du temps", "Migrer ne prend que dix minutes.", false},
		{"a name that starts by a level", "Standard Notes garde ses copies", "Standard Notes est un outil libre.", true},
		{"a version of an unknown thing", "Version 3.2 de Dorvik", "Version 3.2 est la plus récente.", false},
		{"nobody, in another word", "Nul ne connaît Dorvik", "Nul ne peut lire vos notes sans la clé.", false},
		{"what one does", "Installer Dorvik demande du temps", "Installer ne prend que dix minutes.", false},
		{"an adjective before a verb", "Gratuit chez Dorvik", "Gratuit ne veut pas dire libre.", false},
		{"a name that the page writes without its capital", "Dorvik garde ses copies", "Dorvik est libre.", false},
		{"nothing", "", "", false},
	} {
		if got := factcheck.SameSubject(tc.sentence, tc.other, page); got != tc.want {
			t.Errorf("%s: SameSubject = %t, want %t", tc.name, got, tc.want)
		}
	}
}

func TestShares(t *testing.T) {
	t.Parallel()
	differs := func(text string, others ...string) bool {
		return !factcheck.Shares(text, strings.Join(others, "\n"))
	}
	checkWritten(t, differs, []written{
		{"nothing in common", "Aucune page ne parle de cet outil.", []string{"Orane is free for everyone."}, true},
		{"a word of five letters", "Il garde des copies sur un disque local.", []string{"on a local disk"}, false},
		{"another form of the word", "Les filtres sont devenus non destructifs.", []string{"Non-destructive layer effects are now available"}, false},
		{"five first letters, not four", "Il est entièrement libre.", []string{"entry"}, true},
		{"its plural and its accents", "Les redirections générales sont suivies.", []string{"each redirection"}, false},
		{"a shorter word", "Il est libre pour tout le parc.", []string{"free, at the parc"}, true},
		{"a grammatical word", "Il est libre depuis longtemps, contre Tyl.", []string{"depuis, contre"}, true},
		{"a grammatical word that starts it", "Selon lui, il est vert.", []string{"selon Tyl"}, true},
		{"a short name", "Il remplace Tyl.", []string{"about tyl"}, false},
		{"a short name that starts it", "Tyl est libre.", []string{"Tyl is free"}, false},
		{"the pronoun that starts it", "Il est libre.", []string{"Il est tard"}, true},
		{"a number", "Il ouvre à 10 h 30.", []string{"10:30 am"}, false},
		{"a price written another way", "Il coûte 11,70 €.", []string{"€11.70"}, false},
		{"another number", "Il ouvre à 10 h.", []string{"at 11"}, true},
	})
}

func TestInventsPrice(t *testing.T) {
	t.Parallel()
	checkWritten(t, factcheck.InventsPrice, []written{
		{"the same figure of something else proves nothing", "Orane coûte 9 € par mois.", []string{"9 modules"}, true},
		{"a price of a source", "Orane coûte 9 € par mois.", []string{"9 modules", "€9 a month"}, false},
		{"another price", "Orane coûte 9 €.", []string{"19 €, 9,50 €"}, true},
		{"another currency", "Orane coûte 9 $.", []string{"9 €"}, true},
		{"a currency in letters", "Orane coûte 9 euros.", []string{"9 EUR"}, false},
		{"a dollar in letters", "Orane coûte 9 dollars.", []string{"$9.00"}, false},
		{"an amount in letters", "Orane coûte neuf euros.", []string{"9 modules"}, true},
		{"the same with its price", "Orane coûte deux euros.", []string{"2 €"}, false},
		{"decimals written another way", "Orane coûte 11,70 €.", []string{"11.70 €"}, false},
		{"thousands", "Orane coûte 1 299 €.", []string{"€1,299.00"}, false},
		{"a scale", "Orane a levé 2 M€.", []string{"€2 million"}, false},
		{"another scale", "Orane a levé 2 M€.", []string{"€2"}, true},
		{"any spaces before the currency", "Dès 6 €.", []string{"Dès 6\u00a0 €"}, false},
		{"a line break parts a figure from the next price", "Orane coûte 9 €.", []string{"9\n€12"}, true},
		{"two prices, one invented", "Orane coûte 9 € ou 90 €.", []string{"9 €"}, true},
		{"a price between two currencies", "Orane coûte 15 $.", []string{"12 € 15 $"}, false},
		{"a range whose first number is something else", "Orane coûte de 9 à 12 €.", []string{"9 modules, 12 €"}, true},
		{"a range of the page", "Orane coûte de 9 à 12 €.", []string{"€9 – €12"}, false},
		{"its cents after the sign", "Orane coûte 11€70.", []string{"11,70 €"}, false},
		{"a space after the sign makes two numbers", "Orane coûte 11 € 70 en ligne.", []string{"11.70 €"}, true},
		{"the same in the page", "Orane coûte 11,70 €.", []string{"11€70", "Orane"}, false},
		{"the same in the page, with a space after the sign", "Orane coûte 9,12 €.", []string{"Orane 9 € 12 modules"}, true},
		{"other cents", "Orane coûte 11€70.", []string{"11 €, 70 €"}, true},
		{"two prices in a row", "Dès 6 € 11,70 € 12 € 15 $", []string{"6 €, 11,70 €, 12 €, 15 $"}, false},
		{"two prices that follow each other", "Orane coûte 6 € ou 11,70 €.", []string{"Dès 6 € 11,70 €"}, false},
		{"no price", "Orane a 9 modules.", nil, false},
		{"nothing written", "", nil, false},
	})
}

// Invented reads the cents after the sign too, and the number before the sign as it is.
func TestInventedCents(t *testing.T) {
	t.Parallel()
	for _, c := range []struct {
		text, source string
		want         int
	}{
		{"Orane coûte 11€70.", "11,70 €", 0},
		{"Orane coûte 11,70 €.", "11€70", 0},
		{"Orane coûte 9 € 12 modules compris.", "9 €, 12 modules", 0},
		{"Orane coûte 9,12 €.", "9 € 12 modules", 1},
		{"Orane coûte 11 €, pour 70 postes.", "11€70", 0},
		{"Orane coûte 11€70.", "11 €", 1},
	} {
		if got := factcheck.Invented(c.text, c.source); got != c.want {
			t.Errorf("Invented(%q, %q) = %d, want %d", c.text, c.source, got, c.want)
		}
	}
}

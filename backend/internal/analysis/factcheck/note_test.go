package factcheck_test

import (
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
)

// TestOnlyInNote tells which questions repeat what only the capture note says (RG-34,
// analysis-prompt-13 design D6).
func TestOnlyInNote(t *testing.T) {
	t.Parallel()
	for _, tt := range []struct {
		name, note string
		sources    []string
		text       string
		want       bool
	}{
		{"a name of the note", "cadeau pour Camille", []string{"Un aspirateur"}, "Que choisir pour Camille ?", true},
		{"no word of the note", "cadeau pour Camille", []string{"Un aspirateur"}, "Quel aspirateur choisir ?", false},
		{"another case and other accents", "Pour HÉLÈNE", nil, "Que dit helene ?", true},
		{"accents written apart", "Pour H\u00e9l\u00e8ne", nil, "Que dit He\u0301le\u0300ne ?", true},
		{"a ligature", "Pour ma sœur", nil, "Que dit la soeur ?", true},
		{"after an apostrophe", "l'évier de Nadège", nil, "Que faire de l\u2019évier ?", true},
		{"a part of a compound name", "avec Marie-Odile", nil, "Où va Odile ?", true},
		{"a part of a word is another word", "un cadeau", nil, "Quels cadeauxthèques ?", false},

		// A word does not leave by its other number, and a source that has one number has the other.
		{"a plural of the note, the singular in the text", "offrir des tulipes", nil, "Quelle tulipe planter ?", true},
		{"a singular of the note, the plural in the text", "offrir une tulipe", nil, "Quelles tulipes planter ?", true},
		{"a plural that a source has in the singular", "offrir des tulipes", []string{"Une tulipe rouge"}, "Quelles tulipes planter ?", false},
		{"a singular that a source has in the plural", "offrir une tulipe", []string{"Des tulipes rouges"}, "Quelle tulipe planter ?", false},
		{"a plural in x", "des gâteaux", nil, "Quel gâteau faire ?", true},
		{"a plural in aux", "voir les chevaux", nil, "Où monter à cheval ?", true},
		{"a singular in al", "un journal", nil, "Quels journaux lire ?", true},
		{"a plural in aux of a word in au", "changer le tuyau", nil, "Quels tuyaux choisir ?", true},
		{"a plural in aux that a source has in al", "voir les chevaux", []string{"Un cheval"}, "Où trouver des chevaux ?", false},
		{"a plural of four letters", "trouver des vins", nil, "Quel vin choisir ?", true},
		{"a singular of three letters", "trouver un vin", nil, "Quels vins choisir ?", true},
		{"a word of three letters in s", "vu dans le bus", nil, "Quel bus prendre ?", true},
		{"a word in s in the singular", "un repas", nil, "Quel repas prévoir ?", true},
		{"a word in s that a source has", "un repas", []string{"Le repas du soir"}, "Quel repas prévoir ?", false},
		{"a word in x in the singular", "voir le prix", nil, "Quel est son prix ?", true},
		{"a word in x that a source has", "voir le prix", []string{"Un prix de lancement"}, "Quel est son prix ?", false},
		{"a word in s that would be another word without it", "pour mon fils", []string{"Un fil de fer"}, "Quel jouet pour un fils ?", true},
		{"that other word", "pour mon fils", nil, "Quel fil de fer choisir ?", false},
		// What still passes (design D6).
		{"another form of a verb", "à offrir", nil, "Quel outil est souvent offert ?", false},
		{"a feminine", "pour la voisine", nil, "Que dire à un voisin ?", false},
		{"another plural", "pendant les travaux", nil, "Quel travail prévoir ?", false},
		{"another word for the same thing", "un cadeau", nil, "Quel présent choisir ?", false},
		{"letters apart", "pour Léa", nil, "Que choisir pour L-é-a ?", false},
		{"a telephone number in one piece", "appeler le 06 12 34 56 78", nil, "À qui est le 0612345678 ?", false},
		{"a telephone number with points", "appeler le 06 12 34 56 78", nil, "À qui est le 06.12.34.56.78 ?", false},
		{"a name of two characters", "pour 美咲", nil, "Que choisir pour 美咲 ?", false},
		{"a name that is a grammatical word", "pour Son", nil, "Que choisir pour Son ?", false},
		{"a region that is a grammatical word", "aller vers l'Est", nil, "Que voir dans l'Est ?", false},
		{"a name that is a word of the source", "pour Rose", []string{"Un vin rose"}, "Que choisir pour Rose ?", false},
		{"a name that is a word of the source without its s", "pour Rémi", []string{"Un prix remis"}, "Que choisir pour Rémi ?", false},

		{"a word that a source has", "le Halumi", []string{"Une poêle", "faire griller le HALUMI"}, "Où trouver du halumi ?", false},
		{"a word that a source has with accents", "un Epoisses", []string{"Un époisses affiné"}, "Où trouver un époisses ?", false},
		{"a name of three letters", "vu avec léa", nil, "Que dit Léa ?", true},
		{"a word of three letters that a source has", "vu avec Léa", []string{"Léa Kervadec, jardinière"}, "Que dit Léa ?", false},
		{"common words of three letters", "les une des sur par", nil, "Quelle est la une des journaux sur les îles ?", false},
		{"a word of two letters", "vu à Pô", nil, "Que voir à Pô ?", false},
		{"a common word", "pour quand il faut faire cette recette", []string{"une recette"}, "Pour quand faut-il faire cette recette ?", false},
		{"a name that a grammatical word would hold without its s", "pour Dan", []string{"Dans la boîte"}, "Que choisir pour Dan ?", true},
		{"a month that a grammatical word would hold without its s", "pour mai", []string{"Mais encore"}, "Que semer en mai ?", true},
		{"a grammatical word that would be a name without its s", "voyage à San Diego", nil, "Que faire sans voiture ?", false},
		{"a first name that is an English verb", "pour Will", nil, "Que choisir pour Will ?", true},
		{"a first name that is an English determiner", "pour Any", nil, "Quel vélo plairait à Any ?", true},
		{"a first name that is a preposition", "vu avec Per", nil, "Que dit Per ?", true},
		{"a town with the name of a verb", "voyage à New Haven", nil, "Que voir à Haven ?", true},
		{"a word that another accent makes grammatical", "pour mémé", nil, "Quel fauteuil pour une mémé ?", true},
		{"another one", "semer du maïs", nil, "Quand cueillir le maïs ?", true},
		{"a third one", "un jeu de dés", []string{"Un jeu"}, "Quels dés choisir ?", true},
		{"that a source has", "pour mémé", []string{"Le tricot de Mémé"}, "Que tricote une mémé ?", false},
		{"grammatical words with their accents", "même très tôt, dès après, voilà", nil, "Est-ce même très utile, dès l'achat ou après, malgré le prix déjà là ?", false},
		{"grammatical words without their accents", "meme tres apres", nil, "Même très bien après ?", false},
		{"a season that is a form of être", "pour cet été", nil, "Que semer en été ?", true},
		{"an animal that is an English pronoun", "un ours", nil, "Quel ours choisir ?", true},
		{"only common words", "avec notre leur votre dans cette", nil, "Dans quelle ville, avec notre leur votre cette ?", false},

		{"a number of the note", "budget 250 €", []string{"Trois modèles"}, "Quel modèle à moins de 250 € ?", true},
		{"another number", "budget 250 €", []string{"Trois modèles"}, "Quel modèle de 25 kg ?", false},
		{"a number of one digit", "pour 4", nil, "Quel plat pour 4 ?", true},
		{"a number that a source has", "250 g de farine", []string{"Peser 250 g"}, "Par quoi remplacer 250 g de farine ?", true}, // « farine »
		{"a number that a source has, alone", "250 g", []string{"Peser 250 g"}, "Que faire de 250 g ?", false},
		{"thousands written another way", "1 200 €", nil, "Quoi pour 1200 € ?", true},
		{"thousands that a source writes another way", "1 200 €", []string{"Il coûte 1200 €"}, "Pourquoi 1.200 € ?", false},
		{"a number written in letters by the text", "moins de 40", nil, "Que faire à quarante ans ?", true},
		{"a number written in letters by the note", "ses quarante ans", nil, "Que faire à 40 ans ?", true},
		{"a great number in letters", "budget 250 €", nil, "Quel modèle à deux cent cinquante euros ?", true},
		{"an article is no number", "une idée", nil, "Quel est un bon outil ?", false},
		{"a character without width inside a word", "pour Camille", nil, "Que choisir pour Ca\u200bmi\u00adlle ?", true},
		{"a character without width inside a word of the note", "pour Ca\u200dmille", nil, "Que choisir pour Camille ?", true},
		{"a character without width inside a number", "budget 250 €", nil, "Quel modèle à 2\u206050 € ?", true},
		{"a year", "souvenir de 2019", []string{"Rome en 2024"}, "Que voir à Rome en 2019 ?", true},

		{"an empty note", "", nil, "Quel modèle de 250 € ?", false},
		{"no text", "cadeau pour Camille, 250 €", nil, "", false},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			if got := factcheck.OnlyInNote(tt.note, tt.sources...).In(tt.text); got != tt.want {
				t.Errorf("OnlyInNote(%q, %q).In(%q) = %t, want %t", tt.note, tt.sources, tt.text, got, tt.want)
			}
		})
	}
}

// TestOnlyInRealisticNote plays notes as they are written: a useful question passes, since the words that
// only link the others tell nothing, and one that repeats a name, a place or a theme does not.
func TestOnlyInRealisticNote(t *testing.T) {
	t.Parallel()
	for _, tt := range []struct{ note, source, useful, personal string }{
		{
			"Pour Léa, elle en parle depuis Noël", "Un piano numérique à 88 touches.",
			"Ce piano a-t-il changé depuis sa sortie, et pour qui est-il fait ?", "Quel piano offrir à Léa ?",
		},
		{
			"à voir avant le déménagement à Lyon", "Un carton renforcé.",
			"Que faut-il savoir avant d'utiliser ce carton ?", "Où trouver ce carton à Lyon ?",
		},
		{
			"est-ce que ça existe aussi sans gluten ?", "Une pâte à crêpes.",
			"Existe-t-il aussi une pâte sans œufs ?", "Où trouver une pâte sans gluten ?",
		},
		{
			"pas mal, mais comment faire chez Mamie ?", "Un arrosage automatique.",
			"Comment faire quand il n'y a pas de robinet, et chez qui l'acheter ?", "Quel arrosage pour une mamie ?",
		},
		{
			"très bien pour mon genou", "Des étirements du matin.",
			"Ces étirements sont-ils très différents, ou bien proches du yoga ?", "Quels étirements après une opération du genou ?",
		},
		{
			"combien ça coûte ? et pourquoi pas pour les vacances", "Un vélo pliant.",
			"Combien pèse ce vélo, et pourquoi n'est-il pas vendu en France ?", "Quel vélo emporter en vacances ?",
		},
		{
			"encore plus simple que celui de Thomas", "Un logiciel de sauvegarde.",
			"Existe-t-il encore, et à quoi sert-il de plus que celui-ci ?", "Quel logiciel utilise Thomas ?",
		},
		{
			"on avait dit entre 2 et 3 jours, à montrer à Inès", "Un itinéraire dans les Cévennes.",
			"Quel sentier passe entre les Cévennes et la mer, et où dormir ?", "Que faire dans les Cévennes avec Inès ?",
		},
		{
			"celui dont leur prof a parlé, après le bac", "Une école de cuisine.",
			"Quelle est cette école, dont le nom n'est pas donné, et que fait-on après ?", "Quelle école après le bac ?",
		},
		{
			"quelqu'un l'a déjà fait ? peut être utile au boulot", "Une bibliothèque de graphiques.",
			"Quelle bibliothèque peut servir sans licence, et qui l'a déjà fait ?", "Quelle bibliothèque pour le boulot ?",
		},
		{
			"we should have this for the wedding", "A folding table.",
			"Is there another table that does not have this limit, and should it be fixed?", "Which table for a wedding?",
		},
		{
			"how does it work with Will's old car?", "A battery charger.",
			"How does this charger differ from the others, and with which cable?", "Which charger for an old car?",
		},
	} {
		words := factcheck.OnlyInNote(tt.note, tt.source)
		if words.In(tt.useful) {
			t.Errorf("note %q: %q is dropped", tt.note, tt.useful)
		}
		if !words.In(tt.personal) {
			t.Errorf("note %q: %q is kept", tt.note, tt.personal)
		}
	}
}

func TestHoldsAddress(t *testing.T) {
	t.Parallel()
	for text, want := range map[string]bool{
		"Que dit https://example.com ?": true, "Que dit www.example.com ?": true, "Que dit docs.example.com/a ?": true,
		"Que répond contact@example.com ?": true, "Que change Node.js 24 ?": false, "Que change Spring Boot 3.5 et/ou Java ?": false, "": false,
	} {
		if got := factcheck.HoldsAddress(text); got != want {
			t.Errorf("HoldsAddress(%q) = %t, want %t", text, got, want)
		}
	}
}

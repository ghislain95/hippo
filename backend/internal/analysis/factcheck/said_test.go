package factcheck_test

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
)

// The two pure checks of what the AI drew from a capture note (capture-note design D2). Every note is
// invented.

func TestSaidBy(t *testing.T) {
	t.Parallel()
	const tested = "déjà testé, trop lent sur mon portable"
	for _, tt := range []struct {
		name, note, added string
		want              bool
	}{
		{"what the note says, told to its writer", tested, "Fictor déjà testé, trop lent sur ton portable.", true},
		{"another case and other accents", "Déjà TESTE, trop LENT sur mon Portable", "déjà testé, trop lent", true},
		{"accents written apart", "vu au the\u0301a\u0302tre", "Vu au théâtre", true},
		{"a plural of the note", "acheter des tulipes", "Une tulipe à acheter", true},
		{"a singular of the note", "acheter une tulipe", "Des tulipes à acheter", true},
		{"a sentence of the content", tested, "Fictor compile les gros projets en parallèle", false},

		// Half of the words that tell something, no less.
		{"exactly half of the words", "vélo rouge", "vélo rouge, garage voisin", true},
		{"one word less than half", "vélo rouge", "vélo rouge, garage voisin fermé", false},
		{"a word said twice counts once", "vélo rouge", "vélo, vélo, vélo, garage voisin", false},
		{"grammatical words do not count", "vélo", "Tu as déjà ton vélo, et le tien est avec lui", true},

		// « Tu veux » is how the prompt tells a wish: it is no word of the note.
		{"a wish", "remplace le beurre par de l'huile", "Tu veux de l'huile à la place du beurre.", true},
		{"a wish told with other verbs", "remplace le beurre par de l'huile", "Tu préfères utiliser de l'huile à la place du beurre.", false},
		{"a wish that the note does not say", "remplace le beurre par de l'huile", "Tu veux du sucre.", false},
		{"« veux » does not count for the addition either", "je veux du sucre", "Tu veux du sel de mer", false},
		{"a wish alone", "je veux bien", "Tu veux.", false},

		{"a number of the note", "payé 250 € en mai", "Payé 250 € en mai", true},
		{"a number that the note does not hold", tested, "Fictor déjà testé 3 fois, trop lent sur ton portable.", false},
		{"a number that the note writes in letters", "testé trois fois", "Testé 3 fois", true},
		{"a number that the addition writes in letters", "testé 3 fois", "Testé trois fois", true},
		{"another number in letters", "testé 3 fois", "Testé quatre fois", false},
		{"thousands written another way", "payé 1 200 €", "Payé 1200 €", true},
		{"a number alone", "4 sur 5", "4 / 5", true},

		{"an address of the note", "voir https://fictor.example/avis, testé", "Testé, voir https://fictor.example/avis", true},
		{"an address without the scheme of the note", "voir https://fictor.example/avis", "Voir fictor.example/avis", true},
		{"an address with a scheme that the note has not", "voir fictor.example/avis", "Voir https://fictor.example/avis.", true},
		{"an address that the note does not hold", tested, "Fictor déjà testé, trop lent sur ton portable : https://fictor.example/avis", false},
		{"without its scheme", tested, "Fictor déjà testé, trop lent sur ton portable : fictor.example/avis", false},
		{"another page of the same site", "testé, voir https://fictor.example/avis", "Testé, voir https://fictor.example/prix", false},
		{"a mail address of the note", "écrire à Contact@fictor.example", "Écrire à contact@fictor.example", true},
		{"a mail address that the note does not hold", "écrire à contact@fictor.example", "Écrire à vente@fictor.example", false},
		{"a mail address that ends another one of the note", "écrire à prevente@fictor.example", "Écrire à vente@fictor.example", false},
		{"an address of the note alone", "https://fictor.example/avis", "https://fictor.example/avis", true},

		// The name of a site alone is an address too; a name with a point is none.
		{"a site that the note does not hold", "testé au garage, trop lent sur mon portable", "Testé au garage, trop lent sur ton portable, voir avis-fictor.com", false},
		{"a site of the note", "testé, voir avis-fictor.com", "Testé, voir Avis-Fictor.com.", true},
		{"the site of an address of the note", "testé, voir https://www.fictor.com/avis", "Testé, voir fictor.com", true},
		{"a site whose name ends another one", "testé, voir avis-fictor.com", "Testé, voir fictor.com", false},
		{"a site of the note proves nothing of the other words", "voir avis-fictor.com", "Fictor est lent, cher et bruyant, voir avis-fictor.com", false},
		{"a name with a point", "testé sur Node.js", "Testé sur Node.js", true},
		{"a name with a point that the note cuts", "testé sur node", "Testé sur Node.js", true},

		// The AI writes the gender and the number of what it names.
		{"a feminine for the masculine of the note", "déjà testé", "Recette déjà testée.", true},
		{"a masculine for the feminine of the note", "recette testée", "Testé au garage", true},
		{"feminines in the plural", "salé, sucré", "Salées, sucrées, chères", true},
		{"a feminine that hides no other word", "déjà testé", "Recette déjà salée", false},

		// A number in letters is compared as a number, never as a word.
		{"a number in letters for one in digits", "j'en ai 2", "Tu en as deux.", true},
		{"another number in letters alone", "j'en ai 2", "Tu en as trois.", false},
		{"a number in letters says nothing of the words", "j'en ai 2", "Tu en as deux, garage voisin", false},

		{"a name that a small word of the note looks like", "rangé dans le garage", "Dan a testé", false},

		// « Fait » is a grammatical word that tells something here.
		{"what is done", "déjà fait", "Tu l'as déjà fait.", true},
		{"what is done, in the feminine", "déjà fait", "Déjà faite.", true},
		{"what is seen", "déjà vu", "Tu l'as déjà vu.", true},
		{"what is read", "lu", "Tu l'as lu.", true},
		{"what is read, in the feminine", "déjà lue", "Tu l'as lu.", true},
		{"what is owned", "je l'ai déjà", "Tu l'as déjà.", true},
		{"what is not said to be seen", "déjà lu", "Tu l'as déjà vu.", false},
		{"what is not said to be owned", "à voir", "Tu l'as déjà.", false},
		{"already, beside another word", "testé", "Tu l'as déjà testé.", true},
		{"what is not said to be done", "à revoir", "Tu l'as déjà fait.", false},

		{"no note", "", "Fictor déjà testé", false},
		{"a blank note", " \n\t", "Fictor déjà testé", false},
		{"no addition", tested, "", false},
		{"an addition with nothing to count", "c'est pour lui", "C'est pour lui.", false},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			if got := factcheck.SaidBy(tt.added, tt.note, ""); got != tt.want {
				t.Errorf("SaidBy(%q, %q) = %t, want %t", tt.added, tt.note, got, tt.want)
			}
		})
	}
}

// TestSaidByBesideWhatIsLeftOut: the note names what it leaves out, which proves nothing of an addition.
func TestSaidByBesideWhatIsLeftOut(t *testing.T) {
	t.Parallel()
	for _, tt := range []struct {
		name, note, leftOut, added string
		want                       bool
	}{
		{"told as done", "sans le bootcamp", "le bootcamp", "Tu as suivi le bootcamp.", false},
		{"told as done, with a common verb", "sans le bootcamp", "le bootcamp", "Tu as déjà fait le bootcamp.", false},
		{"done, as the note says", "sans le bootcamp, déjà fait", "le bootcamp", "Tu as déjà fait le bootcamp", true},
		{"another number of it", "sans les tarifs", "le tarif", "Tu connais les tarifs", false},
		{"something else", "sans le bootcamp, Fictor déjà testé", "le bootcamp", "Tu as déjà testé Fictor.", true},
		{"beside the name of the tool", "sans le bootcamp de Fictor, trop cher", "le bootcamp de Fictor", "Tu trouves Fictor trop cher.", true},
		{"nothing but its name", "sans le bootcamp", "le bootcamp", "Le bootcamp.", false},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			if got := factcheck.SaidBy(tt.added, tt.note, tt.leftOut); got != tt.want {
				t.Errorf("SaidBy(%q, %q, %q) = %t, want %t", tt.added, tt.note, tt.leftOut, got, tt.want)
			}
		})
	}
}

func TestStillSays(t *testing.T) {
	t.Parallel()
	for _, tt := range []struct {
		name, added, former, note string
		want                      bool
	}{
		{"the verb erased, the name kept", "Tu as déjà testé Fictor.", "Fictor déjà testé, pour le projet X", "Fictor, pour le projet X", false},
		{"the opinion erased", "Tu as testé Fictor, trop lent.", "Fictor testé, trop lent", "Fictor testé", false},
		{"two words of it erased", "Fictor déjà testé, trop lent sur ton portable.", "Fictor déjà testé, trop lent sur mon portable", "Fictor pour mon portable", false},
		{"said in other words", "Tu as déjà testé Fictor.", "sans le bootcamp, Fictor déjà testé", "Fictor testé en mai, à revoir", true},
		{"another gender", "Tu as déjà testé la recette.", "recette testé", "recette testée", true},
		{"a word that the former note did not say", "Tu as testé l'outil Fictor.", "Fictor testé", "Fictor testé, bien", true},
		{"done, then no more", "Tu as déjà fait le bootcamp.", "sans le bootcamp, déjà fait", "sans le bootcamp", false},
		{"a negation taken away", "Tu ne l'as pas encore testé.", "pas encore testé", "testé, très bien", false},
		{"a negation added", "Tu l'as testé.", "testé", "jamais testé", false},
		{"« non » taken away", "Tu ne l'as pas testé.", "non testé", "testé", false},
		{"« rien » added", "Tu as compris la recette.", "recette comprise", "rien compris à la recette comprise", false},
		{"no more", "Tu utilises Fictor.", "utilise Fictor", "n'utilise plus Fictor", false},
		{"a negation that stays", "Tu ne l'as pas encore testé.", "pas encore testé", "pas encore testé, à voir en mai", true},
		{"what the note leaves out is no negation of the addition", "Tu as testé Fictor.", "sans le bootcamp, Fictor testé", "Fictor testé", true},
		{"seen, then no more", "Tu as déjà vu Fictor.", "Fictor déjà vu", "Fictor", false},
		{"owned, then no more", "Tu l'as déjà.", "je l'ai déjà", "je l'ai rendu", false},
		{"no longer wanted", "Tu veux du sucre roux.", "je veux du sucre roux", "du sucre roux", false},
		{"a number written in digits", "Tu en as deux, au garage.", "j'en ai deux au garage", "j'en ai 2 au garage", true},
		{"a number erased", "Payé 250 €", "payé 250 €", "payé", false},
		{"an address erased", "Testé, voir fictor.com", "testé, voir fictor.com", "testé", false},
		{"no note any more", "Tu as déjà testé Fictor.", "Fictor déjà testé", "", false},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			if got := factcheck.StillSays(tt.added, tt.former, tt.note); got != tt.want {
				t.Errorf("StillSays(%q, %q, %q) = %t, want %t", tt.added, tt.former, tt.note, got, tt.want)
			}
		})
	}
}

func TestSaysNothing(t *testing.T) {
	t.Parallel()
	for text, want := range map[string]bool{
		"": true, " \n": true, "\u00a0": true, "…": true, " . ": true, "-": true, "aucun": true, "Aucun.": true, "« aucune »": true, "RIEN": true,
		"null": true, "Néant.": true, "vide": true, "(vide)": true, "vide de sens": false, "le bootcamp": false, "rien de Fictor": false, "3": false, "la nullité": false, "aucun prix": false,
	} {
		if got := factcheck.SaysNothing(text); got != want {
			t.Errorf("SaysNothing(%q) = %t, want %t", text, got, want)
		}
	}
}

// TestBringsBack: a second fiche that tells what the capture note left out, by its name or by its figures
// (capture-note design D4).
func TestBringsBack(t *testing.T) {
	t.Parallel()
	const (
		first   = "Fictor compile les gros projets."
		price   = "Le bootcamp de trois jours coûte 1290 euros."
		page    = "Fictor : le guide\n\nFictor compile en 45 secondes.\n\nLe bootcamp\n\nTrois jours sur place.\n\nIl coûte 1290 euros.\n\nLicence\n\nElle vaut pour 12 postes."
		windows = "Fictor sous Linux et Windows\n\nIl prend 40 Mo.\n\nWindows\n\nwinget install Fictor.Cli\nfictor init --pipe agent\nLe service demande PowerShell 7.4.\n\n" +
			"fictor start\n\nDeux redémarrages.\n\nConfiguration\n\nLe bail dure 24 heures."
	)
	long := strings.Repeat("Il parle encore du projet. ", 50) + "Le bootcamp coûte 1290 euros. Il compile en 45 secondes. " + strings.Repeat("Il parle encore du projet. ", 50)
	for _, tt := range []struct {
		name, leftOut, content, first, second string
		want                                  bool
	}{
		{"its name", "le bootcamp", "", "", "Un bootcamp est proposé.", true},
		{"its figure without its name", "le bootcamp", price, "", "La formation coûte 1290 euros.", true},
		{"another figure of it, in digits", "le bootcamp", price, "", "La formation dure 3 jours.", true},
		{"a figure further in its paragraph", "le bootcamp", "Le bootcamp est sur place. Il coûte 1290 euros.", "", "La formation coûte 1290 euros.", true},
		{"a figure of another line", "le bootcamp", price + "\nFictor compile en 45 secondes.", "", "Il compile en 45 secondes.", false},
		{"a figure that another line gives too", "le bootcamp", price + "\nFictor coûte 1290 euros.", "", "Fictor coûte 1290 euros.", false},
		{"a figure that the first fiche holds", "le bootcamp", price, "Fictor coûte 1290 euros.", "Fictor coûte 1290 euros.", false},
		{"nothing of it", "le bootcamp", price, "", "Fictor compile vite le projet.", false},

		{"a figure under its heading", "le bootcamp", page, "", "La formation coûte 1290 euros.", true},
		{"a figure under the next heading", "le bootcamp", page, "", "La licence vaut pour 12 postes.", false},
		{"a figure before its heading", "le bootcamp", page, "", "Il compile en 45 secondes.", false},
		{"under a heading, after a command", "la partie Windows", windows, "", "Le service demande PowerShell 7.4.", true},
		{"under it still, after a command alone", "Windows", windows, "", "Il faut 2 redémarrages.", true},
		{"the title that names it among others is no heading", "la partie Windows", windows, "", "Il prend 40 Mo.", false},
		{"what follows the part", "la partie Windows", windows, "", "Le bail dure 24 heures.", false},
		{"a heading that starts with a small letter", "macOS", "Linux\n\nIl prend 40 Mo.\n\nmacOS\n\nIl prend 90 Mo.", "", "Il prend 90 Mo.", true},
		{"a heading on the line above", "la sauce pimentée", "Le riz\n320 g de riz\n\nLa sauce pimentée\n3 piments\n25 g de sucre\n\nServir\n\nAu bout de 9 minutes.", "", "Ajouter 25 g de sucre.", true},
		{"the block after it", "la sauce pimentée", "Le riz\n320 g de riz\n\nLa sauce pimentée\n3 piments\n25 g de sucre\n\nServir\n\nAu bout de 9 minutes.", "", "Servir au bout de 9 minutes, avec 320 g de riz.", false},
		{"a long paragraph is read by its sentences", "le bootcamp", long, "", "Il compile en 45 secondes.", false},
		{"the sentence of a long paragraph", "le bootcamp", long, "", "La formation coûte 1290 euros.", true},

		{"a heading that ends with a colon", "Windows", "Windows :\n\nIl prend 90 Mo.\n\nConfiguration :\n\nLe bail dure 24 heures.", "", "Le bail dure 24 heures.", false},
		{"what is under such a heading", "Windows", "Windows :\n\nIl prend 90 Mo.\n\nConfiguration :\n\nLe bail dure 24 heures.", "", "Il prend 90 Mo.", true},
		{"a heading after a picture", "l'espresso", "☕ L'espresso\n\nIl coule en 27 secondes.\n\n☕ Le filtre\n\nIl coule en 3 minutes.", "", "Il coule en 3 minutes.", false},
		{"a heading between quotation marks ends no plain part", "Windows", "Windows\n\nIl prend 90 Mo.\n\n« Configuration »\n\nLe bail dure 24 heures.", "", "Le bail dure 24 heures.", true},
		{"a line that ends with a colon goes on with the part", "la partie Windows", "Windows\n\nOuvrez PowerShell et lancez :\n\nwinget install Fictor.Cli --version 7.4", "", "Il faut PowerShell 7.4.", true},
		{"so does a line after a picture", "la sauce pimentée", "La sauce pimentée\n\n👉 Mixez les piments\n\n👉 Ajoutez 25 g de sucre", "", "Ajouter 25 g de sucre.", true},
		{"a line of a list ends none either", "l'espresso", "☕ L'espresso\n\n- Grains frais\n\n- 27 secondes en tout", "", "Il coule en 27 secondes.", true},
		{"nor a line that starts with a quantity", "la sauce pimentée", "La sauce pimentée\n\n3 piments\n\n25 g de sucre", "", "Ajouter 25 g de sucre.", true},
		{"a numbered heading ends a numbered part", "l'espresso", "1. L'espresso\n\nIl coule en 27 secondes.\n\n2. Le filtre\n\nIl coule en 3 minutes.", "", "Il coule en 3 minutes.", false},
		{"a quantity is no numbered heading", "les piments", "Poulet au four\n\n3 piments\n600 g de poulet", "", "Prendre 600 g de poulet.", false},
		{"nor does it end a numbered part", "la sauce pimentée", "1. La sauce pimentée\n\n3 piments\n\n25 g de sucre", "", "Ajouter 25 g de sucre.", true},
		{"a hand that points starts a line of a list", "la sauce pimentée", "🌶 La sauce pimentée\n\n👉 Mixez les piments\n\n✅ Ajoutez 25 g de sucre", "", "Ajouter 25 g de sucre.", true},
		{"a plain heading ends a part of any form", "Windows", "Windows :\n\nIl prend 90 Mo.\n\nConfiguration\n\nLe bail dure 24 heures.", "", "Le bail dure 24 heures.", false},
		{"a line of a list ends no part", "la sauce pimentée", "La sauce pimentée\n\n- Trois piments\n\n•Un citron\n\n- 25 g de sucre", "", "Ajouter 25 g de sucre.", true},

		{"a subject of two letters", "l'IA", "", "", "L'IA écrit le code.", true},
		{"a subject of two letters that the first fiche holds", "l'IA de Fictor", "", "Une IA.", "L'IA écrit le code.", false},
		{"the figure of a subject of two letters", "l'IA", "L'IA coûte 40 euros.", "", "Le module coûte 40 euros.", true},
		{"Al, which looks like a plural in au", "Al", "", "", "Il compile au garage.", false},
		{"the small words around a subject say nothing", "le prix de l'IA", "", "un prix", "Il a un prix, le tout en un jour de la semaine.", false},
		{"the words that name a part say nothing", "la partie Windows, le chapitre, la section et les passages", "", "", "Une partie du chapitre, une section, un passage.", false},
		{"a name that the first fiche holds is not left out", "le bootcamp de Fictor", "Fictor compile en 45 secondes.", "", "Fictor compile en 45 secondes.", false},
		{"nothing left out", "", price, "", "La formation coûte 1290 euros.", false},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			item := factcheck.Item{Source: tt.content, Title: "Fictor : le guide"}
			if got := factcheck.BringsBack(tt.leftOut, item, first+"\n"+tt.first, tt.second); got != tt.want {
				t.Errorf("BringsBack(%q, %q) = %t, want %t", tt.leftOut, tt.second, got, tt.want)
			}
		})
	}

	t.Run("the title of the item is no heading of the subject that it names", func(t *testing.T) {
		const content = "Sauce pimentée du lundi\n600 g de poulet\n\nLa sauce pimentée\n25 g de sucre"
		for _, title := range []string{"Sauce pimentée du lundi", "Sauce pimentée du lundi | La cuisine du lundi"} {
			item := factcheck.Item{Source: content, Title: title}
			for second, want := range map[string]bool{"Prendre 600 g de poulet.": false, "Ajouter 25 g de sucre.": true} {
				if got := factcheck.BringsBack("la sauce pimentée", item, "Un plat complet.", second); got != want {
					t.Errorf("title %q: BringsBack(%q) = %t, want %t", title, second, got, want)
				}
			}
		}
	})

	t.Run("further down, the same words are a heading", func(t *testing.T) {
		item := factcheck.Item{Title: "Poulet laqué – Sauce pimentée", Source: "Poulet laqué – Sauce pimentée\n\n600 g de poulet\n\nSauce pimentée\n\n25 g de sucre"}
		if !factcheck.BringsBack("la sauce pimentée", item, "Un plat complet.", "Ajouter 25 g de sucre.") {
			t.Error("the figure of the part comes back")
		}
	})

	t.Run("what a voice says and what a screen writes are read too", func(t *testing.T) {
		for name, item := range map[string]factcheck.Item{"voice": {Source: "Une légende.", Spoken: price}, "screen": {Source: "Une légende.", Screen: price}} {
			if !factcheck.BringsBack("le bootcamp", item, first, "La formation coûte 1290 euros.") {
				t.Errorf("%s: the figure comes back", name)
			}
		}
	})

	t.Run("a title that names the subject hides none of its figures", func(t *testing.T) {
		item := factcheck.Item{Source: page, Title: "Fictor et son bootcamp"}
		if !factcheck.BringsBack("le bootcamp", item, first, "La formation coûte 1290 euros.") || factcheck.BringsBack("le bootcamp", item, first, "Il compile en 45 secondes.") {
			t.Error("want the figure of the part refused, and that of another one kept")
		}
	})
}

// TestBringsBackOnTheCases: the cases of the eval set whose subject left out has figures of its own. Their
// second fiche must be able to add what else is missing.
func TestBringsBackOnTheCases(t *testing.T) {
	t.Parallel()
	for folder, tt := range map[string]struct {
		leftOut, first string
		refused, kept  []string
	}{
		"73-note-all-three-recipe": {
			"la sauce pimentée", "Poulet, sauce soja et miel. Couvrir et cuire le riz à feu doux, sans soulever le couvercle.",
			[]string{"Verser 5 cl.", "Ajouter 25 g de sucre.", "Laisser frémir 6 minutes."},
			[]string{"Cuire le riz 18 minutes.", "320 g de riz et 42 cl d'eau.", "600 g de poulet, saisi 7 minutes."},
		},
		"76-note-dated-contradiction": {
			"l'histoire du refuge", "Le refuge se rejoint par un sentier balisé en jaune. La nuit coûte 24 €.",
			[]string{"Bâti en 1932.", "Il a brûlé en 1961.", "Remonté par 27 personnes.", "11 tonnes de pierre."},
			[]string{"750 mètres de dénivelé.", "46 couchages.", "Demi-pension à 52 €.", "Ouvert du 14 juin au 28 septembre."},
		},
		"80-note-leaves-out-article-part": {
			"la partie Windows", "Garenne garde les clés SSH d'une équipe dans un coffre partagé.",
			[]string{"Le service demande PowerShell 7.4.", "Il faut 2 redémarrages."},
			[]string{"OpenSSH 9.0 au moins.", "systemd 250.", "Un prêt de 1 à 24 heures, une trace de 90 jours.", "40 clés par coffre."},
		},
	} {
		t.Run(folder, func(t *testing.T) {
			t.Parallel()
			var input struct{ Title, Content string }
			raw, err := os.ReadFile(filepath.Join("..", "..", "..", "testdata", "eval", folder, "input.json"))
			if err != nil {
				t.Fatal(err)
			}
			if err := json.Unmarshal(raw, &input); err != nil {
				t.Fatal(err)
			}
			item := factcheck.Item{Source: input.Content, Title: input.Title}
			for want, texts := range map[bool][]string{true: tt.refused, false: tt.kept} {
				for _, text := range texts {
					if got := factcheck.BringsBack(tt.leftOut, item, tt.first, tt.first+"\n"+text); got != want {
						t.Errorf("%q brings « %s » back: %t, want %t", text, tt.leftOut, got, want)
					}
				}
			}
		})
	}
}

func TestShortLine(t *testing.T) {
	t.Parallel()
	for _, tt := range []struct {
		name, text string
		longest    int
		want       string
	}{
		{"a line that fits", "le bootcamp", 11, "le bootcamp"},
		{"line breaks and tabs are spaces", " le\r\nbootcamp\n\n\tet les tarifs\u2028fin ", 200, "le bootcamp et les tarifs fin"},
		{"the space before a French sign is kept", "les tarifs\u00a0: tous", 200, "les tarifs\u00a0: tous"},
		{"a longer line is cut after a whole word", "le bootcamp et les tarifs", 20, "le bootcamp et les…"},
		{"a word that ends just before the sign is whole", "le bootcamp et les tarifs", 12, "le bootcamp…"},
		{"a word one letter too long is left out", "le bootcamp et les tarifs", 11, "le…"},
		{"the signs before the cut go", "le bootcamp, (et les tarifs)", 14, "le bootcamp…"},
		{"a sign of the word before the cut stays", "du C++ (et le reste)", 12, "du C++ (et…"},
		{"one long word is cut at the bound", strings.Repeat("é", 30), 10, strings.Repeat("é", 9) + "…"},
		{"nothing", " \n ", 10, ""},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			got := factcheck.ShortLine(tt.text, tt.longest)
			if got != tt.want {
				t.Errorf("ShortLine(%q, %d) = %q, want %q", tt.text, tt.longest, got, tt.want)
			}
			if n := utf8.RuneCountInString(got); n > tt.longest {
				t.Errorf("%d characters, want %d at most", n, tt.longest)
			}
		})
	}
}

func TestSaidPart(t *testing.T) {
	t.Parallel()
	const rice = "sans la sauce, surtout la cuisson du riz. Chez moi 14 minutes suffisent"
	for _, tt := range []struct{ name, note, added, want string }{
		{"what the note says is kept whole", rice, "Chez toi, 14 minutes suffisent pour le riz.", "Chez toi, 14 minutes suffisent pour le riz."},
		{"a number of the content after a comma", rice, "Chez toi, la cuisson du riz prend 14 minutes, là où la recette en demande 18.", "Chez toi, la cuisson du riz prend 14 minutes."},
		{"after a comma and « contre »", rice, "Tu dis que chez toi, 14 minutes de cuisson suffisent pour le riz, contre 18 minutes dans la recette.", "Tu dis que chez toi, 14 minutes de cuisson suffisent pour le riz."},
		{"after « contre »", rice, "Tu dis que 14 minutes de cuisson suffisent pour le riz contre 18 dans la recette.", "Tu dis que 14 minutes de cuisson suffisent pour le riz."},
		{"after « au lieu de »", rice, "Chez toi, 14 minutes suffisent pour le riz au lieu de 18.", "Chez toi, 14 minutes suffisent pour le riz."},
		{"between brackets", rice, "Chez toi, 14 minutes suffisent pour le riz (18 dans la recette).", "Chez toi, 14 minutes suffisent pour le riz."},
		{"after a dash", rice, "Chez toi, 14 minutes suffisent pour le riz — la recette dit 18.", "Chez toi, 14 minutes suffisent pour le riz."},
		{"a decimal comma is no end of a clause", "payé 12,5 € le sac", "Tu as payé le sac 12,5 €, contre 18,9 € ici.", "Tu as payé le sac 12,5 €."},

		{"the number of the note is after the other one", rice, "Pour la cuisson du riz, 18 minutes deviennent 14.", ""},
		{"nothing is left but words", rice, "Pour la cuisson du riz, la recette demande 18 minutes.", ""},
		{"no sign nor word stands before the number", rice, "Tu fais cuire le riz 14 minutes et 18 secondes.", ""},
		{"a sentence that the note does not say, whatever its numbers", rice, "Le poulet laqué réduit 14 minutes, contre 18 ailleurs.", ""},
		{"too many words of its own, without a number of its own", rice, "Chez toi, 14 minutes suffisent pour le riz, dont le bouillon parfumé enchante chaque convive.", ""},
		{"the end holds the exception of the note", "14 minutes suffisent, sauf au four à gaz", "Chez toi, 14 minutes suffisent, sauf au four à gaz où il faut les 18 de la recette.", ""},
		{"the end holds what the note denies", "je croyais que 14 minutes suffisaient, c'est faux", "Tu croyais que 14 minutes suffisaient, mais c'est faux et il en faut 18.", ""},
		{"the end holds the negation of the note", "Chez moi 14 minutes ne suffisent pas pour le riz", "Chez toi, 14 minutes, comme les 18 de la recette, ne suffisent pas pour le riz.", ""},
		{"the end holds a negation, of other words", "14 minutes ne suffisent pas", "Chez toi 14 minutes suffisent, ce qui n'est jamais dit avec 18.", ""},
		{"the end holds what lessens the number", "14 minutes, trop peu", "Tu as cuit 14 minutes, trop peu face aux 18 de la recette.", ""},
		{"the end lessens it in other words", "14 minutes, ça ne va pas", "Chez toi 14 minutes, ça ne convient guère, il faut les 18.", ""},
		{"no end leaves a bracket open", rice, "Chez toi, 14 minutes suffisent pour le riz (ou moins, contre 18).", "Chez toi, 14 minutes suffisent pour le riz."},
		{"the end holds what the number is about", "Chez moi 14 minutes de cuisson suffisent pour le riz", "Chez toi, il faut 14 et non 18 minutes de cuisson pour le riz.", ""},
		{"the end holds another number of the note", "14 minutes pour le riz, 7 pour le poulet", "Chez toi, 14 minutes pour le riz, contre 18 ici, et 7 ailleurs.", ""},
		{"the end holds the subject left out", rice, "Chez toi, 14 minutes suffisent pour le riz, là où la sauce en demande 18.", "Chez toi, 14 minutes suffisent pour le riz."},
		{"an endless text", rice, "Chez toi, 14 minutes suffisent pour le riz" + strings.Repeat(", 18", 4000), ""},
		{"an address that the note does not hold is never cut away", rice, "Chez toi, 14 minutes suffisent pour le riz, voir https://riz.example/18", ""},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			if got := factcheck.SaidPart(tt.added, tt.note, "la sauce"); got != tt.want {
				t.Errorf("SaidPart(%q, %q) = %q, want %q", tt.added, tt.note, got, tt.want)
			}
		})
	}
}

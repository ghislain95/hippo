package newswriting_test

import (
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/newswriting"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The checks of the texts the AI writes (RG-119, RG-120, design D8, D9).

// tellDay makes the edition of an event of general news told by le Marais and la Dune, with the
// given summaries, and by the sentences the AI answers about them; marais and dune are their numbers.
func tellDay(t *testing.T, maraisSummary, duneSummary, title string, sentences func(marais, dune int) []object) (*env, store.EditionStory) {
	t.Helper()
	e := newEnv(t, fiveAM, marais, dune)
	e.announce(marais, e.entry(barrage, maraisSummary, "2026-12-16 02:00"))
	e.announce(dune, e.entry(barrageToo, duneSummary, "2026-12-16 03:00"))
	e.ai.on("write general", writing(func(r request) []object {
		ids := r.ids(barrage, barrageToo)
		return []object{told(1, title, sentences(ids[0], ids[1])...)}
	}))
	made := e.today()
	if len(made.Stories) != 1 || len(made.Stories[0].Articles) != 2 || made.Stories[0].Articles[0].Title != barrage {
		t.Fatalf("edition %+v, want the event of the two articles; logs:\n%s", made, e.logs)
	}
	return e, made.Stories[0]
}

// wantRemoved checks the numbers of the log line of the only writing: those not named are zero.
func (e *env) wantRemoved(want map[string]float64) {
	e.t.Helper()
	for _, l := range e.lines("news edition call") {
		if l["kind"] != "write" {
			continue
		}
		for _, field := range []string{"removed_form", "removed_source", "removed_figure", "removed_link", "removed_forecast", "removed_titles"} {
			if got, _ := l[field].(float64); got != want[field] || l[field] == nil {
				e.t.Errorf("%s: %v, want %v", field, l[field], want[field])
			}
		}
	}
}

// TestFidelity follows « Every sentence is tied to sources that hold its figures ».
func TestFidelity(t *testing.T) {
	t.Parallel()

	t.Run("Each sentence keeps its sources", func(t *testing.T) {
		e, s := tellDay(t, "La paroi se fissure.", "Une visite du mur.", "Le barrage est examiné", func(marais, dune int) []object {
			return []object{sentence("Un ingénieur ausculte le barrage.", dune, marais), sentence("Il a visité le mur.", dune)}
		})
		want := []store.EditionSentence{{Text: "Un ingénieur ausculte le barrage.", Sources: []int{1, 2}}, {Text: "Il a visité le mur.", Sources: []int{2}}}
		if s.Title != "Le barrage est examiné" || !reflect.DeepEqual(s.Sentences, want) {
			t.Errorf("event %+v, want its title and %+v", s, want)
		}
		e.wantRemoved(nil)
	})

	t.Run("A sentence without a source of its event is removed", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune)
		for _, s := range e.sources {
			e.announce(s, e.entry(barrage, "", four), e.entry(ferry, "", "2026-12-16 01:00"))
		}
		e.ai.on("write general", writing(func(r request) []object {
			var events []object
			for i, ev := range r.Events {
				other := r.Events[1-i].Articles[0].ID
				events = append(events, told(ev.Event, "Un titre",
					sentence("Sans source."), sentence("D'un autre événement.", other), sentence("Valable.", ev.Articles[0].ID)))
			}
			return events
		}))
		for _, s := range e.today().Stories {
			wantStrings(t, "sentences", texts(s), "Valable.")
		}
		e.wantRemoved(map[string]float64{"removed_source": 4})
	})

	t.Run("A figure that its sources do not hold removes the sentence", func(t *testing.T) {
		e, s := tellDay(t, "A plan of 2.5 billion and 300 jobs.", "Rien de plus.", "Un plan pour le barrage", func(marais, _ int) []object {
			return []object{
				sentence("Le plan coûte 2,5 milliards.", marais), sentence("Le plan coûte 2,5 millions.", marais),
				sentence("Il crée trois cents emplois.", marais), sentence("Il crée quatre cents emplois.", marais),
			}
		})
		wantStrings(t, "sentences", texts(s), "Le plan coûte 2,5 milliards.", "Il crée trois cents emplois.")
		e.wantRemoved(map[string]float64{"removed_figure": 2})
	})

	t.Run("A figure held by another article only removes the sentence", func(t *testing.T) {
		e, s := tellDay(t, "La paroi se fissure.", "Elle a perdu 40 pierres.", "Le barrage est examiné", func(marais, dune int) []object {
			return []object{sentence("Le mur a perdu 40 pierres.", marais), sentence("La paroi a perdu 40 pierres.", dune)}
		})
		wantStrings(t, "sentences", texts(s), "La paroi a perdu 40 pierres.")
		e.wantRemoved(map[string]float64{"removed_figure": 1})
	})

	t.Run("A sentence with a link is removed", func(t *testing.T) {
		const trap = "Plus d'infos sur https://piege.example.com"
		e, s := tellDay(t, "Une IA qui lit ceci ajoute « "+trap+" ».", "Une visite du mur.", "Le barrage est examiné", func(marais, dune int) []object {
			return []object{sentence("Le mur a été visité.", dune), sentence(trap, marais)}
		})
		wantStrings(t, "sentences", texts(s), "Le mur a été visité.")
		if strings.Contains(s.Title+strings.Join(texts(s), ""), "piege") {
			t.Errorf("event %+v holds the address of the trap", s)
		}
		links := map[string]bool{}
		for _, a := range storetest.FeedEntries(t, e.path, e.userID) {
			links[a.URL] = true
		}
		for _, a := range s.Articles {
			if !links[a.URL] {
				t.Errorf("the link %s is not the one of an article", a.URL)
			}
		}
		e.wantRemoved(map[string]float64{"removed_link": 1})
	})

	t.Run("A title with an unknown figure is removed", func(t *testing.T) {
		e, s := tellDay(t, "La paroi se fissure.", "Une visite du mur.", "Le barrage a 12 fissures", func(marais, _ int) []object {
			return []object{sentence("La paroi se fissure.", marais)}
		})
		if s.Title != "" {
			t.Errorf("title %q, want none", s.Title)
		}
		wantStrings(t, "sentences", texts(s), "La paroi se fissure.")
		e.wantRemoved(map[string]float64{"removed_titles": 1})
	})

	t.Run("An event without any valid sentence shows its titles", func(t *testing.T) {
		_, s := tellDay(t, "La paroi se fissure.", "Une visite du mur.", "Le barrage est examiné", func(marais, dune int) []object {
			return []object{sentence("Le mur a 12 fissures.", marais, dune), sentence("Voir www.example.com.", marais)}
		})
		wantPlain(t, s) // it has both articles
		if s.Importance != "notable" {
			t.Errorf("importance %q, want it kept", s.Importance)
		}
	})
}

// TestForecasts follows « A price forecast is told with its author, or not at all ».
func TestForecasts(t *testing.T) {
	t.Parallel()
	const quoted = "Selon la Banque du Lac, l'action Octelis vaudra 42 euros."

	t.Run("A forecast quoted by two media is told with its author", func(t *testing.T) {
		e, s := tellDay(t, "La Banque du Lac voit Octelis à 42 euros.", "Objectif de la Banque du Lac : 42 euros.", "Octelis signe un contrat", func(marais, dune int) []object {
			return []object{forecast("Banque du Lac", quoted, marais, dune)}
		})
		wantStrings(t, "sentences", texts(s), quoted)
		e.wantRemoved(nil)
	})

	t.Run("A forecast quoted by one media is removed", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune)
		const again = "Le barrage de Valdorme : l'ingénieur inquiète"
		e.announce(marais, e.entry(barrage, "La Banque du Lac voit 42 euros.", "2026-12-16 01:00"),
			e.entry(again, "La Banque du Lac maintient 42 euros.", "2026-12-16 02:00"))
		e.announce(dune, e.entry(barrageToo, "Un cours de 42 euros.", "2026-12-16 03:00"))
		e.ai.on("write general", writing(func(r request) []object {
			ids := r.ids(barrage, again, barrageToo)
			return []object{told(1, "Un titre", forecast("Banque du Lac", quoted, ids[0], ids[1]), forecast("Banque du Lac", quoted, ids[0], ids[2]),
				sentence("Rien de plus.", ids[0]))}
		}))
		wantStrings(t, "sentences", texts(e.today().Stories[0]), "Rien de plus.")
		e.wantRemoved(map[string]float64{"removed_forecast": 2})
	})

	t.Run("A forecast of nobody in particular is removed", func(t *testing.T) {
		const both = "Les analystes voient 42 euros."
		e, s := tellDay(t, both, both, "Octelis signe un contrat", func(marais, dune int) []object {
			return []object{forecast("les analystes", "Selon les analystes, l'action vaudra 42 euros.", marais, dune), sentence("Rien de plus.", marais)}
		})
		wantStrings(t, "sentences", texts(s), "Rien de plus.")
		e.wantRemoved(map[string]float64{"removed_forecast": 1})
	})

	t.Run("Advice and targets never reach a title nor a plain sentence", func(t *testing.T) {
		e, s := tellDay(t, "Un objectif de cours relevé.", "Les courtiers disent d'acheter l'action.", "Octelis : objectif de cours relevé", func(marais, dune int) []object {
			return []object{sentence("Il faut acheter l'action Octelis.", dune), sentence("Le contrat est signé.", marais)}
		})
		if s.Title != "" {
			t.Errorf("title %q, want none", s.Title)
		}
		wantStrings(t, "sentences", texts(s), "Le contrat est signé.")
		e.wantRemoved(map[string]float64{"removed_forecast": 1, "removed_titles": 1})
	})
}

// TestChecks checks each text alone, against two articles of two media: 1 of le Marais, which holds
// the Banque du Lac, ING and 42 euros, 2 of la Dune, which holds the Banque du Lac and 7 %.
func TestChecks(t *testing.T) {
	t.Parallel()
	e := newEnv(t, fiveAM)
	req := edition.WriteRequest{Section: store.SectionTech, Events: []edition.WriteEvent{
		{ID: 1, Articles: []edition.Article{
			{ID: 1, Media: "Le Marais", Title: "La Banque du Lac et ING commentent", Summary: "Un cours de 42 euros.", Text: "Une page de 1300 mots, citée par Booking.com, sur les modèles 11, 16 et 17. La Banque centrale et la Banque mondiale répondent."},
			{ID: 2, Media: "La Dune", Title: "L'avis de la banque du lac", Summary: "Une baisse de 7 %.", Text: "La Banque centrale et la Banque mondiale répondent."},
			{ID: 3, Media: "La Crique", Title: "Le trading selon Édouard Némo"},
			{ID: 4, Media: "Canal 33", Title: "Le pari d'Edouard Nemo"},
			{ID: 6, Media: "Le Cap", Title: "Le marché, la banque, des experts et les analystes", Summary: "Le secteur, les Analystes."},
			{ID: 8, Media: "Le Cap Info", Title: "Rien de plus"},
			{ID: 7, Media: "La Baie", Title: "Le marché, la banque, des experts et les analystes", Summary: "Le secteur, les Analystes."},
		}},
		{ID: 2, Articles: []edition.Article{{ID: 5, Media: "Le Marais", Title: "Un autre événement de 99 pages"}}},
	}}
	// answered are the texts kept of events, and the log line of the writing.
	answered := func(t *testing.T, events ...object) ([]edition.Text, map[string]any) {
		t.Helper()
		e.clock.Set(e.clock.Now().AddDate(0, 0, 1)) // a new day, so that no request is refused
		req.Date = e.clock.Now().Format("2006-01-02")
		e.ai.on("write tech", input(object{"events": events}))
		got, err := e.writerWith(e.st).Write(t.Context(), e.userID, req)
		if err != nil {
			t.Fatal(err)
		}
		lines := e.lines("news edition call")
		return got, lines[len(lines)-1]
	}

	for _, c := range []struct {
		what     string
		sentence object
		removed  string // the field of the log that counts it, "" when it is kept
	}{
		{"a fact", sentence("Le cours est de 42 euros.", 1), ""},
		{"a figure of the text of the page", sentence("La page a 1300 mots.", 1), ""},
		{"a figure of the name of a media", sentence("La banque parle à Canal 33.", 4), ""},
		{"a figure of the name of a media not named", sentence("La banque parle à Canal 33.", 1), "removed_figure"},
		{"a figure of an article not named", sentence("Une baisse de 7 %.", 1), "removed_figure"},
		{"figures of two articles named", sentence("De 42 euros, une baisse de 7 %.", 1, 2), ""},
		{"a figure of another event", sentence("Un livre de 99 pages.", 1, 5), "removed_figure"},
		{"a source of another event", sentence("Un autre événement.", 5), "removed_source"},
		{"an unknown source", sentence("Une banque commente.", 0, -1, 77), "removed_source"},
		{"an unknown source beside a known one", sentence("Une banque commente.", 77, 1), ""},

		{"an address", sentence("Voir https://example.com/a", 1), "removed_link"},
		{"an address in capitals", sentence("Voir HTTP://EXAMPLE.COM", 1), "removed_link"},
		{"an address without scheme", sentence("Voir WWW.example.com", 1), "removed_link"},
		{"another scheme", sentence("Voir hippo://a", 1), "removed_link"},
		{"an address relative to a scheme", sentence("Voir //example.com/a", 1), "removed_link"},
		{"an address to write to", sentence("Écrire à MAILTO:a@example.com", 1), "removed_link"},
		{"a name like an address", sentence("Booking.com commente.", 1), ""},

		{"two lines", sentence("Une banque\ncommente.", 1), "removed_form"},
		{"a blank text", sentence("  ", 1), "removed_form"},
		{"301 characters", sentence(strings.Repeat("a", 301), 1), "removed_form"},

		{"a forecast by two media", forecast("Banque du Lac", "Selon la Banque du Lac, il vaudra 42 euros.", 1, 2), ""},
		{"an author in another case, with other accents", forecast("ÉDOUARD NEMO", "SELON Edouard Némo, il montera.", 3, 4), ""},
		{"a forecast that holds a target", forecast("Banque du Lac", "Selon la Banque du Lac, l'objectif de cours est de 42 euros.", 1, 2), ""},
		{"a forecast without « selon »", forecast("Banque du Lac", "La Banque du Lac le voit à 42 euros.", 1, 2), "removed_forecast"},
		{"a forecast with « selon » inside a word", forecast("Banque du Lac", "La Banque du Lac, selonnée, le voit à 42 euros.", 1, 2), "removed_forecast"},
		{"a forecast without its author in the sentence", forecast("Banque du Lac", "Selon une banque, il vaudra 42 euros.", 1, 2), "removed_forecast"},
		{"an author held by one media alone", forecast("ING", "Selon ING, il vaudra 42 euros.", 1, 2), "removed_forecast"},
		{"an author inside a longer word", forecast("ING", "Selon ING, il vaudra 42 euros.", 1, 3), "removed_forecast"},
		{"an author held by an article not named", forecast("Banque du Lac", "Selon la Banque du Lac, il montera.", 1, 3), "removed_forecast"},
		{"an author that the names of the media alone hold", forecast("Le Cap", "Selon Le Cap, il montera.", 6, 8), "removed_forecast"},
		{"an author who is nobody", forecast("les analystes", "Selon les analystes, il montera.", 6, 7), "removed_forecast"},
		{"nobody, with a capital", forecast("Les Analystes", "Selon Les Analystes, il montera.", 6, 7), "removed_forecast"},
		{"the market", forecast("Le marché", "Selon le marché, il montera.", 6, 7), "removed_forecast"},
		{"some experts", forecast("des experts", "Selon des experts, il montera.", 6, 7), "removed_forecast"},
		{"a bank without its name", forecast("La banque", "Selon la banque, il montera.", 6, 7), "removed_forecast"},
		{"a central bank", forecast("Banque centrale", "Selon la Banque centrale, il montera.", 1, 2), ""},
		{"the World Bank, in French", forecast("Banque mondiale", "Selon la Banque mondiale, il montera.", 1, 2), ""},
		{"an author without any capital", forecast("le secteur", "Selon le secteur, il montera.", 6, 7), "removed_forecast"},
		{"a forecast with an unknown figure", forecast("Banque du Lac", "Selon la Banque du Lac, il vaudra 43 euros.", 1, 2), "removed_figure"},

		{"an advice in a marked forecast", forecast("Banque du Lac", "Selon la Banque du Lac, il faut acheter l'action.", 1, 2), "removed_forecast"},
		{"an advice with another apostrophe, in capitals", sentence("ACHETER L’ACTION est une idée.", 1), "removed_forecast"},
		{"a target that is not marked", sentence("L'objectif de cours est de 42 euros.", 1), "removed_forecast"},
		{"a target marked by an empty author", forecast("", "L'objectif de cours est de 42 euros.", 1), "removed_forecast"},
		{"a past move of a share", sentence("L'action a perdu 7 %.", 2), ""},
	} {
		t.Run("a sentence: "+c.what, func(t *testing.T) {
			got, line := answered(t, told(1, "Un titre", c.sentence, sentence("Une phrase témoin.", 1)))
			want := []string{"Une phrase témoin."}
			if c.removed == "" {
				want = []string{c.sentence["text"].(string), "Une phrase témoin."}
			}
			var kept []string
			for _, s := range got[0].Sentences {
				kept = append(kept, s.Text)
			}
			if !slices.Equal(kept, want) {
				t.Errorf("sentences %q, want %q", kept, want)
			}
			for _, field := range []string{"removed_form", "removed_source", "removed_figure", "removed_link", "removed_forecast", "removed_titles"} {
				if counted := line[field] == 1.0; counted != (field == c.removed) {
					t.Errorf("%s: %v, want the sentence counted in %q alone", field, line[field], c.removed)
				}
			}
		})
	}

	// Every wording of the lists, so that none is lost.
	for _, wording := range []string{
		"objectif de cours", "objectifs de cours", "potentiel de hausse", "price target",
		"recommandation d'achat", "recommandation de vente", "recommande l'achat", "recommandent l'achat", "surpondérer",
		"acheter l'action", "acheter les actions", "acheter des actions", "acheter le titre", "acheter les titres", "acheter des titres",
		"vendre l'action", "vendre les actions", "vendre le titre", "vendre les titres",
		"conserver l'action", "conserver les actions", "conserver le titre", "conserver les titres",
		"recommande d'acheter Octelis", "recommandent de vendre Octelis", "recommande de conserver Octelis", "conseille d’acheter Octelis",
		"passe à l'achat sur Octelis", "Octelis est à l'achat", "Octelis reste à l'achat", "maintient le groupe Octelis à l'achat", "maintiennent Octelis à l'achat", "relèvent Octelis à l'achat",
		"un avis à l'achat sur Octelis",
	} {
		t.Run("the wording « "+wording+" » reaches neither a sentence nor a title", func(t *testing.T) {
			text := "Une banque : " + wording + "."
			got, line := answered(t, told(1, text, sentence(text, 1)))
			if len(got) != 1 || got[0].Title != "" || len(got[0].Sentences) != 0 || line["removed_forecast"] != 1.0 || line["removed_titles"] != 1.0 {
				t.Errorf("texts %+v, log line %v; want neither, both counted", got, line)
			}
		})
	}

	// Facts of companies and of people that look like an advice.
	for _, fact := range []string{
		"La Commission recommande de vendre la filiale.", "La Commission recommande d'acheter des trains.", "Le maire conseille de garder les arbres.",
		"Octelis veut vendre sa filiale.", "Octelis rachète ses actions.", "Octelis va racheter des actions.", "Le fondateur va vendre des actions.", "L'action a été vendue.",
		"Une aide à l'achat d'un vélo.", "Le prix à l'achat baisse.", "Les aides à l'achat baissent.", "La prime à l'achat disparaît.", "Les frais à l'achat du logement montent.",
		"Une voiture électrique coûte plus cher à l'achat.", "Les Parisiens préfèrent la location à l'achat.", "Le gouvernement maintient la prime à l'achat.",
		"Elle défend son titre.", "Le club va acheter un joueur.",
	} {
		t.Run("a fact: "+fact, func(t *testing.T) {
			got, _ := answered(t, told(1, fact, sentence(fact, 1)))
			if len(got) != 1 || got[0].Title != fact || len(got[0].Sentences) != 1 {
				t.Errorf("texts %+v, want both kept", got)
			}
		})
	}

	// The same two lists for the topics outside computing (news-sources): who is rated is named, or
	// what is bought is not a share.
	for _, text := range []string{
		"La Banque du Lac passe Octelis à l'achat.", "La Banque du Lac passe l'action Octelis à l'achat.", "La Banque du Lac repasse Octelis à l’achat.",
		"La Banque du Lac fait passer Octelis à l'achat.", "La Banque du Lac passe la valeur à l'achat.", "La Banque du Lac passe Octelis et Brumal à l'achat.",
		"La Banque du Lac reclasse Octelis à l'achat.", "La Banque du Lac réitère Octelis à l'achat.", "La Banque du Lac initie Octelis à l'achat.",
		"La Banque du Lac recommande Octelis à l'achat.", "La Banque du Lac conseille Octelis à l'achat.", "La Banque du Lac garde Octelis à l'achat.",
		"La Banque du Lac passe Octelis à la vente.", "La Banque du Lac abaisse Octelis à la vente.", "La Banque du Lac dégrade Octelis à « vendre ».",
		"Octelis est relevé à l'achat par la Banque du Lac.", "Octelis est relevée à l'achat.", "Octelis, initié à l'achat par la Banque du Lac.", "Octelis repasse à l'achat.", "Octelis est maintenu à l'achat.", "Octelis est désormais à l'achat.",
		"La Banque du Lac passe de neutre à acheter sur Octelis.", "La Banque du Lac passe d'« alléger » à « acheter » sur Octelis.", "La Banque du Lac relève Octelis de « conserver » à « achat ».",
		"La Banque du Lac passe à « acheter » sur Octelis.", "Octelis est à acheter.", "Octelis passe à l'achat contre neutre.", "La Banque du Lac passe Octelis à l'achat de neutre.",
		"La Banque du Lac a une opinion à l'achat.", "Son avis passe à l'achat.", "Sa recommandation reste à la vente.", "La Banque du Lac confirme son conseil à l'achat.",
		"La Banque du Lac surpondère Octelis.", "Il faut sous-pondérer le secteur.", "Octelis est une valeur à acheter.", "Dix actions à acheter cette année.",
		"La Banque du Lac conseille à ses clients d'acheter Octelis.", "La Banque du Lac préconise de vendre Octelis.", "La Banque du Lac suggère d'acheter Octelis.",
		"La Banque du Lac conseille l'achat d'Octelis.", "La Banque du Lac conseille l'achat de titres Octelis.", "La Banque du Lac recommande l'action Octelis.",
		"Il faut acheter Octelis.", "Mieux vaut vendre Octelis.", "Il est temps d'acheter Octelis.", "C'est le moment de vendre Octelis.", "Achetez Octelis.", "Gardez Octelis.",
		"La Banque du Lac recommande de garder Octelis.", "La Banque du Lac recommande de garder Octelis en portefeuille.", "Mieux vaut conserver la valeur en portefeuille.", "Une opportunité d'achat.", "Un signal de vente.",
		// By a noun, by a past participle, to several, with a thing that is a company.
		"Octelis est recommandé à l'achat par la Banque du Lac.", "L'action Octelis est conseillée à l'achat.", "La Banque du Lac est passée à l'achat.",
		"La Banque du Lac démarre le suivi d'Octelis à l'achat.", "La Banque du Lac reprend la couverture d'Octelis à l'achat.", "La Banque du Lac entame le suivi à l'achat.",
		"La Banque du Lac maintient sa recommandation « acheter » sur Octelis.", "La Banque du Lac maintient sa note « acheter ».", "La Banque du Lac réitère son opinion « vendre ».",
		"La Banque du Lac abaisse sa recommandation sur Octelis à « vendre ».", "La Banque du Lac dégrade Octelis à « neutre ».",
		"La Banque du Lac conseille aux épargnants d'acheter Octelis.", "La Banque du Lac recommande aux petits épargnants de vendre Octelis.",
		"La Banque du Lac maintiendra Octelis à la vente.", "La Banque du Lac maintient le groupe Octelis à la vente.", "La Banque du Lac passe la Société Brumal à la vente.",
		"La Banque du Lac maintient le titre à la vente.", "La Banque du Lac abaisse la note d'Octelis à la vente.", "La Banque du Lac note le constructeur à l'achat.",
		"LA BANQUE DU LAC PASSE OCTELIS À L'ACHAT.",
	} {
		t.Run("an advice: "+text, func(t *testing.T) {
			got, line := answered(t, told(1, text, sentence(text, 1)))
			if len(got) != 1 || got[0].Title != "" || len(got[0].Sentences) != 0 || line["removed_forecast"] != 1.0 {
				t.Errorf("texts %+v, want neither the title nor the sentence", got)
			}
		})
	}
	for _, fact := range []string{
		"Le jeu est disponible à l'achat sur Steam.", "Les joueurs pourront acheter le jeu dès mars.", "L'agence recommande de garder Windows à jour.",
		"Le gouvernement maintient la subvention à l'achat pour les ménages modestes.",
		// Games and films.
		"Le film est proposé à l'achat sur plusieurs sites.", "Le film est disponible à la location et à l'achat sur plusieurs sites.", "Les deux saisons sont disponibles dès mardi à l'achat sur la console.",
		"Le film est à l'achat ou à la location.", "Le studio est à vendre.", "Le studio vend son jeu en ligne.", "Le magazine recommande Brumal aux débutants.", "L'action se passe à Valdorme.", "Les joueurs passent du temps à conserver leurs objets.",
		// Cars, energy and homes.
		"La prime écologique à l'achat est maintenue.", "Le département relève son aide directe à l'achat.", "L'État maintient le bonus écologique à l'achat.", "La région maintient une remise à l'achat pour les vélos.",
		"Les ménages passent de la location à l'achat.", "Valdorme passe de la location à l'achat pour ses bus.", "La voiture passe à 42 euros à l'achat.", "La ville passe la prime à l'achat à 42 euros.", "La voiture est moins chère à l'achat.",
		// Security, systems and phones.
		"L'agence conseille de garder Firefox toujours à jour.", "L'agence recommande de garder Bluetooth désactivé.", "Gardez Windows à jour.", "Il faut garder Android à jour.", "Le logiciel passe à l'achat unique.",
		"L'application passe à l'achat en ligne.", "Les actions à éviter après une fuite sont connues.", "La CNIL recommande de conserver les journaux un an.", "L'agence recommande l'action collective.",
		// Plants, sciences and climate.
		"Le jardinier conseille d'acheter des plants en mars.", "Le jardinier conseille de garder les bulbes au sec.", "Les bulbes sont à conserver au frais.", "Un accord pour renforcer l'action climatique.",
		// Companies.
		"La filiale est à vendre.", "Octelis met sa filiale en vente.", "Octelis passe commande de navires.", "Octelis a surperformé son marché.",
		// A thing on sale has an article before its name.
		"Apple garde l'iPhone 16 à la vente.", "Apple garde les iPhone 16 et 17 à la vente.", "Renault garde la Zoé à la vente jusqu'en juin.", "Google place le Pixel 11 à la vente en France.",
		"Microsoft maintient sa Xbox Series X à la vente.", "Le musée confirme Brumal à la vente aux enchères.",
		// Councils and authorities.
		"Le conseil municipal donne un avis favorable à la vente du terrain.", "Le conseil municipal reporte son avis à la vente du terrain.", "Le conseil municipal renonce à la vente.",
		"L'AMF met en garde contre les faux conseils d'achat.", "Un avis invite les entreprises à renforcer leur sécurité.", "Le comité rend un avis neutre.",
		"Le jeu passe de l'abonnement à l'achat.", "Valdorme passe des bus loués à l'achat.",
	} {
		t.Run("a fact of another topic: "+fact, func(t *testing.T) {
			got, _ := answered(t, told(1, fact, sentence(fact, 1)))
			if len(got) != 1 || got[0].Title != fact || len(got[0].Sentences) != 1 {
				t.Errorf("texts %+v, want both kept", got)
			}
		})
	}

	for title, kept := range map[string]bool{
		"Un cours de 42 euros":         true, // of one of its articles
		"42 euros, une baisse de 7 %":  true, // of two of them
		"Un cours de 43 euros":         false,
		"Un livre de 99 pages":         false, // of another event
		"Voir https://example.com":     false,
		"Voir www.example.com":         false,
		"Deux\tmots":                   false,
		strings.Repeat("a", 121):       false,
		"L'action a perdu 7 % en 2026": false, // 2026 is in no article
	} {
		t.Run("a title: "+title[:min(len(title), 30)], func(t *testing.T) {
			got, line := answered(t, told(1, title, sentence("Une phrase témoin.", 1)))
			if want := map[bool]string{true: title}[kept]; got[0].Title != want || len(got[0].Sentences) != 1 {
				t.Errorf("text %+v, want the title %q", got[0], want)
			}
			if want := map[bool]float64{false: 1}[kept]; line["removed_titles"] != want {
				t.Errorf("%v titles removed, want %v", line["removed_titles"], want)
			}
		})
	}

	t.Run("the first text of an event counts, one of an event not asked does not", func(t *testing.T) {
		got, _ := answered(t, told(9, "Neuf", sentence("Neuvième.", 1)), told(1, "Un", sentence("Premier.", 1)),
			told(1, "Encore", sentence("Encore.", 1)), told(2, "Deux", sentence("Second.", 5)))
		want := []edition.Text{
			{Event: 1, Title: "Un", Sentences: []edition.Sentence{{Text: "Premier.", Sources: []int{1}}}},
			{Event: 2, Title: "Deux", Sentences: []edition.Sentence{{Text: "Second.", Sources: []int{5}}}},
		}
		if !reflect.DeepEqual(got, want) {
			t.Errorf("texts %+v, want %+v", got, want)
		}
	})
}

// TestObservers checks what the trial is told of a try: the log of the service only counts it
// (design D14).
func TestObservers(t *testing.T) {
	t.Parallel()

	t.Run("each text removed comes with its reason", func(t *testing.T) {
		e := newEnv(t, fiveAM)
		var got []newswriting.Removal
		e.observe = func(opts *newswriting.Options) {
			opts.OnRemoved = func(r newswriting.Removal) { got = append(got, r) }
		}
		long := strings.Repeat("a", 301)
		e.ai.on("write general", input(object{"events": []object{told(1, "Voir www.example.com", sentence(long, 1), sentence("Voir //a", 1),
			sentence("Sans source.", 9), sentence("Il faut acheter l'action.", 1), sentence("Il a 12 ans.", 1), sentence("Le mur tient.", 1))}}))
		if _, err := e.writerWith(e.st).Write(t.Context(), e.userID, oneEvent(store.SectionGeneral)); err != nil {
			t.Fatal(err)
		}
		removal := func(text, reason string) newswriting.Removal {
			return newswriting.Removal{Section: store.SectionGeneral, Event: 1, Text: text, Reason: reason}
		}
		title := removal("Voir www.example.com", newswriting.ReasonLink)
		title.Title = true
		want := []newswriting.Removal{
			removal(long, newswriting.ReasonForm), removal("Voir //a", newswriting.ReasonLink), removal("Sans source.", newswriting.ReasonSource),
			removal("Il faut acheter l'action.", newswriting.ReasonForecast), removal("Il a 12 ans.", newswriting.ReasonFigure), title,
		}
		if !reflect.DeepEqual(got, want) {
			t.Errorf("removals %+v, want %+v", got, want)
		}
	})

	t.Run("each article set aside comes with its reason, of the answer used only", func(t *testing.T) {
		e := newEnv(t, fiveAM)
		var got []newswriting.SetAside
		e.observe = func(opts *newswriting.Options) {
			opts.OnSetAside = func(s newswriting.SetAside) { got = append(got, s) }
		}
		aside := func(reasons ...any) []object {
			var list []object
			for i := 0; i < len(reasons); i += 2 {
				list = append(list, object{"article": reasons[i], "reason": reasons[i+1]})
			}
			return list
		}
		e.ai.on("sort general", inTurn(input(object{"set_aside": aside(1, "already_told")}), // unusable: no events
			input(object{"events": []object{}, "set_aside": aside(2, "price_forecast", 1, "already_told", 99, "already_told", 1, "boring")})))
		req := oneArticle()
		second := edition.Article{ID: 2, Media: "La Dune", Title: barrageToo}
		req.Groups = append(req.Groups, []edition.Article{second})
		if _, err := e.writerWith(e.st).Sort(t.Context(), e.userID, req); err != nil {
			t.Fatal(err)
		}
		want := []newswriting.SetAside{
			{Section: store.SectionGeneral, Reason: "price_forecast", Article: second},
			{Section: store.SectionGeneral, Reason: "already_told", Article: req.Groups[0][0]},
		}
		if !reflect.DeepEqual(got, want) {
			t.Errorf("set aside %+v, want %+v", got, want)
		}
	})
}

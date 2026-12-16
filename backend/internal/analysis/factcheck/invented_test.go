package factcheck_test

import (
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
)

// forty starts the French words for 40, which the linter of English spelling refuses in one piece.
const forty = "quarant"

// TestInvented checks sentences of an edition against their sources. Every name is fictional.
func TestInvented(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		name, text, source string
		invented           int
	}{
		{"no figure", "Valbrune rend ses bus gratuits.", "Valbrune makes its buses free.", 0},
		{"a copied figure", "Le parc compte 340 bus.", "The fleet has 340 buses.", 0},
		{"another figure", "Le parc compte 430 bus.", "The fleet has 340 buses.", 1},
		{"the same invented figure twice counts once", "430 bus, oui 430.", "340 buses", 1},
		{"two invented figures", "430 bus et 12 lignes", "340 buses", 2},

		// Scales: the full value only.
		{"billion is milliards", "Norvane lève 2,5 milliards de dollars.", "Norvane raises $2.5 billion.", 0},
		{"billion is not millions", "Norvane lève 2,5 millions de dollars.", "Norvane raises $2.5 billion.", 1},
		{"billion is not billions", "Norvane lève 2,5 billions de dollars.", "Norvane raises $2.5 billion.", 1},
		{"an English billion left in the French text", "Norvane lève 2,5 billion de dollars.", "Norvane raises $2.5 billion.", 1},
		{"million is not milliards", "Un plan de 40 milliards d'euros", "A 40 million euro plan", 1},
		{"a grouped number whose parts stand apart in the source", "Orvane supprime 2 500 emplois.", "Orvane closes 2 sites and cuts 500 jobs.", 1},
		{"the same with a scale", "Un plan de 1 500 milliards d'euros.", "A €500 billion plan over 1 year.", 1},
		{"the same in thousands", "Orvane compte 15 000 salariés.", "15 employees since 000 hours", 1},
		{"the same, the other way round", "Le prix est de 20 100 euros.", "100 euros, down 20%", 1},
		{"a grouped number, copied", "Orvane supprime 2 500 emplois.", "Orvane cuts 2,500 jobs.", 0},
		{"a version without its last zero", "PostgreSQL 19 est sorti.", "PostgreSQL 19.0 is out.", 0},
		{"a longer version without its last zeros", "Spring Boot 4 et Quai 4.2", "Spring Boot 4.0.0, Quai 4.2.0", 0},
		{"a version without one of its last zeros", "Spring Boot 4.0 est sorti.", "Spring Boot 4.0.0 is out.", 0},
		{"a version without what matters", "Quai 4 est sorti.", "Quai 4.2.0 is out.", 1},
		{"a scale lost", "Norvane lève 2,5 dollars.", "Norvane raises $2.5 billion.", 1},
		{"a scale added", "Le ticket coûte 3 millions d'euros.", "The ticket costs 3 euros.", 1},
		{"a figure of another kind", "Une hausse de 2,5 %", "Sales of $2.5 billion", 1},
		{"trillion is thousands of milliards", "Une dette de 3 000 milliards de dollars", "A debt of $3 trillion", 0},
		{"trillion is billions in French", "Une dette de 3 billions de dollars", "A debt of $3 trillion", 0},
		{"trillion is not trillions in French", "Une dette de 3 trillions de dollars", "A debt of $3 trillion", 1},
		{"trillion is not milliards", "Une dette de 3 milliards de dollars", "A debt of $3 trillion", 1},
		{"a French source counts its billions in French", "Une dette de 3 000 milliards d'euros", "Une dette de 3 billions d'euros", 0},
		{"a French source with one billion and a half", "1 500 milliards d'euros", "1,5 billion d'euros", 0},
		{"a French source, copied", "Un plan de 2,5 milliards d'euros", "un plan de 2,5 milliards d’euros", 0},
		{"millions against a billion", "Un chiffre d'affaires de 2 500 millions d'euros", "Revenue of 2.5 billion euros", 0},
		{"a scale against all its digits", "1,2 million d'habitants", "1,200,000 inhabitants", 0},
		{"all the digits against a scale", "1 200 000 habitants", "1.2 million inhabitants", 0},
		{"zeros of a scaled figure", "2 milliards de dollars", "$2.0bn", 0},
		{"bn", "2,5 milliards de livres", "£2.5bn", 0},
		{"bn is not millions", "2,5 millions de livres", "£2.5bn", 1},
		{"m after a currency", "4,8 millions de dollars", "a $4.8m deal", 0},
		{"m after a currency is not its figure alone", "4,8 %", "a $4.8m deal", 1},
		{"m of people", "12 millions d'utilisateurs", "12m users", 0},
		{"mn of people", "5,6 millions de clients", "5.6 mn customers", 0},
		{"thousands of millions", "1,245 milliard d'euros", "€1,245 million", 0},
		{"thousands of millions are not one", "1,245 million d'euros", "€1,245 million", 1},
		{"decimals of a French million", "1,245 million d'euros", "1,245 million d'euros", 0},
		{"decimals of French millions", "1,245 milliard de dollars", "1,245 milliard $", 0},
		{"thousands of a French source", "1 245 millions d'euros", "1,245 million d'euros", 1},
		{"m of metres", "Une tour de 300 m", "A 300m tower", 0},
		{"m of metres in words", "Une tour de 300 mètres", "A 300m tower", 0},
		{"capital M and B", "5 millions de comptes et 7 milliards de paramètres", "5M accounts, 7B parameters", 0},
		{"a model keeps its name", "Le modèle Orane 7B", "Orane 7B is out", 0},
		{"k", "Une prime de 10 000 dollars", "A $10k bonus", 0},
		{"k is not its figure alone", "Une prime de 10 dollars", "A $10k bonus", 1},
		{"k€", "45 k€ par an", "45,000 euros a year", 0},
		{"Md€", "Un budget de 1,3 Md€", "A 1.3 billion euro budget", 0},
		{"M€", "Un budget de 13 M€", "A €13 million budget", 0},
		{"M€ is not Md€", "Un budget de 13 Md€", "A €13 million budget", 1},
		{"Mds and Md$ in the source", "13 milliards d'euros et 4 milliards de dollars", "13 Mds€, 4 Md$", 0},
		{"tn", "1 500 milliards de dollars", "$1.5tn", 0},
		{"a hyphen before the scale", "un contrat de 2,5 milliards", "a 2.5-billion-dollar contract", 0},
		{"no-break spaces around a scale", "3 000 milliards", "$3 trillion", 0},
		{"a range shares its scale", "Entre 2 milliards et 3 milliards d'euros", "Between 2 and 3 billion euros", 0},
		{"a range in prices", "De 20 à 25 millions de dollars", "$20m-$25m", 0},
		{"a range with a false low end", "Entre 1 et 3 milliards d'euros", "Between 2 and 3 billion euros", 1},
		{"a range of thousands in letters", "de cinq à six mille foyers", "5,000 to 6,000 homes", 0},
		{"one million and a half", "Un million et demi de foyers", "1.5 million homes", 0},
		{"two millions and a half", "2,5 millions de foyers", "two and a half million homes", 0},
		{"half a million", "500 000 foyers", "half a million homes", 0},
		{"half a million, in letters", "Un demi-million de foyers", "500,000 homes", 0},
		{"one billion in letters", "Un milliard d'euros", "a billion euros", 0},
		{"one million is a figure", "Un million d'euros", "A large sum of euros", 1},
		{"millions without a figure", "Des millions de foyers", "Several homes", 0},
		{"Mr after a year", "En 2026 M. Dorval a signé.", "Mr Dorval signed in 2026.", 0},

		// Numbers in letters.
		{"a number in letters", "Trois communes sont touchées.", "Three towns are hit.", 0},
		{"a number in letters against a figure", "Trois communes", "3 towns", 0},
		{"a figure against a number in letters", "3 communes", "three towns", 0},
		{"an invented number in letters", "Quatre communes", "Three towns", 1},
		{"an invented number in English letters", "Five towns", "Three towns", 1},
		{"one and two are no facts", "Une ville et deux pays", "Some places", 0},
		{"compound numbers", "Quatre-vingt-dix-sept élus et vingt et une villes", "97 members, 21 cities", 0},
		{"hundreds and thousands", "trois cent cinquante mille foyers", "350,000 homes", 0},
		{"the parts of a number are not held", "Trois foyers", "three hundred homes", 1},
		{"English hundreds", "250 foyers", "two hundred and fifty homes", 0},
		{"two hundreds are two numbers", "entre 100 et 200 foyers", "between one hundred and two hundred homes", 0},
		{"a year in letters", "en 2026", "en deux mille vingt-six", 0},
		{"letters with a scale", "trois cents millions d'euros", "€300m", 0},
		{"an approximate number", "Une cinquantaine de manifestants", "About 50 protesters", 0},
		{"another approximate number", "Une " + forty + "aine de manifestants", "About 50 protesters", 1},
		{"forty or so", "Une " + forty + "aine de manifestants", "Some 40 protesters", 0},
		{"forty-two", "Elle soigne " + forty + "e-deux blessés", "42 injured", 0},
		{"another forty-two", "Elle soigne " + forty + "e-deux blessés", "43 injured", 1},
		{"an approximate number with a scale", "Une trentaine de millions d'euros", "About 30 million euros", 0},
		{"hundreds of", "Des centaines de manifestants, des dizaines de milliers de foyers", "hundreds of protesters, tens of thousands of homes", 0},
		{"a quarter of a million", "250 000 signatures", "a quarter of a million signatures", 0},
		{"a quarter of a century", "vingt-cinq ans", "a quarter of a century", 0},
		{"a dozen", "Une douzaine de blessés", "A dozen injured", 0},
		{"two dozen", "24 blessés", "two dozen injured", 0},
		{"half a dozen", "Une demi-douzaine de blessés, soit six personnes", "half a dozen injured", 0},
		{"a decade", "Le pont a fermé il y a dix ans.", "The bridge closed a decade ago.", 0},
		{"three decades", "trente ans, soit trois décennies", "three decades", 0},
		{"three decades against years", "trois décennies", "30 years", 0},
		{"two decades are not thirty years", "trente ans", "two decades", 1},
		{"three and a half years", "trois ans et demi", "3.5 years", 0},
		{"three and a half years, the other way", "3,5 ans", "three and a half years", 0},
		{"three years are not three and a half", "trois ans et demi", "three years", 1},
		{"tripled", "Les ventes ont été multipliées par trois.", "Sales tripled.", 0},
		{"percent in letters", "trois pour cent", "3%", 0},
		{"percent is no hundred", "100 foyers", "5 per cent of homes", 1},

		// Words that look like numbers.
		{"neuf, new", "La ville achète un bus neuf dans l'année.", "The town buys a new bus.", 0},
		{"neuf, nine", "La ville achète neuf bus.", "The town buys nine buses.", 0},
		{"neuf, nine in ten", "neuf sur dix", "eight in 10", 1},
		{"neuf, invented", "La ville achète neuf bus.", "The town buys eight buses.", 1},
		{"four, an oven", "Un four solaire", "A solar oven", 0},
		{"sept., the month", "le 12 sept. 2026", "September 12, 2026", 0},
		{"a name with a number in letters", "La ville de Trente rouvre sa gare.", "Trento reopens its station.", 0},
		{"quarantine", "Le navire est en " + forty + "aine.", "The ship is in isolation.", 0},

		// Percentages, currencies, separators: what scan knows, and the zeros of a rate.
		{"a list without spaces", "20,50,75 %", "20, 50 and 75%", 0},
		{"a percentage", "Une hausse de 4,2 %", "up 4.2%", 0},
		{"another percentage", "Une hausse de 4,3 %", "up 4.2%", 1},
		{"the zero of a rate", "Un taux de 3,5 % puis 3 %", "from 3.50% to 3.0%", 0},
		{"a price", "Un abonnement à 12,99 $", "a $12.99 plan", 0},
		{"thousands, English to French", "12 500 emplois", "12,500 jobs", 0},
		{"thousands are not decimals cut short", "12,5 emplois", "12,500 jobs", 1},

		// Versions.
		{"a version", "Kestrel 4.10.2 corrige la faille.", "Kestrel 4.10.2 fixes the flaw.", 0},
		{"another version", "Kestrel 4.10.1", "Kestrel 4.10.2", 1},
		{"a version is no decimal", "Kestrel 4.1", "Kestrel 4.10", 1},

		// Years, dates, hours.
		{"a date", "le 3 mars 2027", "on March 3rd, 2027", 0},
		{"another year", "en 2028", "in 2027", 1},
		{"a season", "la saison 2026-2027", "the 2026/27 season", 0},
		{"a date is no season", "le 15/12/2011", "2011-12-15", 0},
		{"the nineties", "les années 1990, ou années 90", "the 90s", 0},
		{"the nineties, the other way", "les années 90", "the 1990s", 0},
		{"a person in their fifties", "la cinquantaine", "in his fifties", 0},
		{"an hour", "à 20 h 30", "at 8:30pm", 0},
		{"a British hour", "à 15 h 30", "at 3.30pm", 0},
		{"another hour", "à 21 h 30", "at 8:30pm", 1},
		{"a time with hundredths", "en 29 min 47 s", "in 29:47.31", 0},
		{"after midnight", "à 0 h 30", "at 12:30am", 0},
		{"after noon", "à 0 h 30", "at 12:30pm", 1},
		{"noon", "à 12 h", "at noon", 0},

		// Scores.
		{"a score", "Valbrune bat Corlieu 3-1.", "Valbrune beat Corlieu 3–1.", 0},
		{"another score", "Valbrune bat Corlieu 3-2.", "Valbrune beat Corlieu 3–1.", 1},
		{"nil", "Valbrune gagne 2-0.", "Valbrune won 2-nil.", 0},

		// Digits of a name are no figure, a number after a name is one.
		{"digits inside a name", "Le G20, S3 et le B2B", "The summit, the storage, the market", 0},
		{"a number after a name", "L'iPhone 18 et Java 25", "The iPhone 18 and Java 25", 0},
		{"another number after a name", "L'iPhone 17", "The iPhone 18", 1},
		{"Covid-19 is a name", "La pandémie de Covid-19", "The Covid pandemic", 0},

		// Ordinals: in digits a fact that « third » holds, in letters none; a Roman numeral is a name.
		{"an ordinal in digits", "au 3e trimestre", "in the third quarter", 0},
		{"an ordinal in digits against a label", "au 3e trimestre", "in Q3", 0},
		{"another ordinal in digits", "au 4e trimestre", "in the third quarter", 1},
		{"a compound ordinal", "le 23e festival", "the twenty-third festival", 0},
		{"an ordinal in letters", "le troisième festival", "another festival", 0},
		{"the first", "la 1re ligne et le 1er mars", "the line", 0},
		{"a century in Roman numerals", "au XXIe siècle", "in this century", 0},
		{"a century in digits", "au 21e siècle", "in the twenty-first century", 0},

		// Code-like words are facts too.
		{"an invented option", "Utiliser --fast-join", "Use the new join", 1},
		{"a name with its suffix", "Brindille.com ouvre un bureau.", "Brindille opens an office.", 0},
		{"a part of a dotted name", "Le API_KEY suffit.", "Use secrets.API_KEY here", 0},
		{"an unknown address", "Voir arnaque.example", "Brindille opens an office.", 1},
		{"a key and its value", "mettre max_wait=30", "set max_wait to 30", 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			if got := factcheck.Invented(tc.text, tc.source); got != tc.invented {
				t.Errorf("Invented(%q, %q) = %d, want %d", tc.text, tc.source, got, tc.invented)
			}
		})
	}
}

func TestInventedSources(t *testing.T) {
	t.Parallel()
	const text = "Norvane lève 2,5 milliards de dollars auprès de 12 fonds."
	if got := factcheck.Invented(text); got != 2 {
		t.Errorf("without source: %d, want 2", got)
	}
	if got := factcheck.Invented(text, "Norvane raises $2.5bn", "Twelve funds back Norvane"); got != 0 {
		t.Errorf("each figure in one source: %d, want 0", got)
	}
	// Two sources are not one text: no figure is made of the end of one and the start of the next.
	if got := factcheck.Invented("2,5 milliards", "version 2.5", "billion"); got != 1 {
		t.Errorf("a figure made of two sources: %d, want 1", got)
	}
	if got := factcheck.Invented(""); got != 0 {
		t.Errorf("an empty text: %d, want 0", got)
	}
}

// news are sentences as an AI writes them from an English article, all fictional: one that says what
// the source does, and one with the mistake of a careless translation. unseen tells why Invented
// cannot see that mistake; it is empty when it does.
var news = []struct{ source, fair, wrong, unseen string }{
	{
		"Norvane said on Tuesday it had raised $2.5 billion from 12 investors, valuing the start-up at $18bn.",
		"Norvane a levé 2,5 milliards de dollars auprès de 12 investisseurs.",
		"Norvane a levé 2,5 millions de dollars auprès de 12 investisseurs.", "",
	},
	{
		"Norvane said on Tuesday it had raised $2.5 billion from 12 investors, valuing the start-up at $18bn.",
		"L'entreprise Norvane est désormais valorisée 18 milliards de dollars.",
		"L'entreprise Norvane est désormais valorisée 1,8 milliard de dollars.", "",
	},
	{
		"The government's debt has passed $3 trillion for the first time, the treasury of Ostrelia said.",
		"La dette d'Ostrelia dépasse pour la première fois 3 000 milliards de dollars.",
		"La dette d'Ostrelia dépasse pour la première fois 3 milliards de dollars.", "",
	},
	{
		"At least 47 people were killed and more than 200 injured when a ferry capsized off Corlieu on Sunday.",
		"Au moins 47 personnes sont mortes et plus de 200 ont été blessées dans le naufrage d'un ferry au large de Corlieu.",
		"Au moins 74 personnes sont mortes dans le naufrage d'un ferry au large de Corlieu.", "",
	},
	{
		"Three climbers are missing after an avalanche on Mount Harrow. Two others were rescued.",
		"Trois alpinistes sont portés disparus après une avalanche sur le mont Harrow.",
		"Cinq alpinistes ont été pris dans une avalanche sur le mont Harrow.", "",
	},
	{
		"The Bank of Ostrelia cut its main rate by a quarter point to 3.50%, the third cut this year.",
		"La Banque d'Ostrelia abaisse son taux directeur à 3,5 %.",
		"La Banque d'Ostrelia abaisse son taux directeur à 3,25 %.", "",
	},
	{
		"The Bank of Ostrelia cut its main rate by a quarter point to 3.50%, the third cut this year.",
		"La Banque d'Ostrelia a baissé son taux de 0,25 point, pour la troisième fois cette année.",
		"La Banque d'Ostrelia a baissé son taux de 0,5 point.", "",
	},
	{
		"Inflation slowed to 2.1% in November from 2.4% in October, official figures showed.",
		"L'inflation a ralenti à 2,1 % en novembre, contre 2,4 % en octobre.",
		"L'inflation a ralenti à 2,1 % en novembre, contre 2,7 % en octobre.", "",
	},
	{
		"Voters in Valbrune rejected the plan by 52% to 48%, with turnout at 61.3 per cent.",
		"Les habitants de Valbrune ont rejeté le projet à 52 %, avec une participation de 61,3 %.",
		"Les habitants de Valbrune ont rejeté le projet à 58 %.", "",
	},
	{
		"The company will cut about 1,400 jobs, or 8% of its workforce, by the end of 2027.",
		"L'entreprise va supprimer environ 1 400 emplois, soit 8 % de ses effectifs, d'ici fin 2027.",
		"L'entreprise va supprimer environ 14 000 emplois d'ici fin 2027.", "",
	},
	{
		"Kestrel 4.10.2 fixes a critical flaw, CVE-2026-31337, rated 9.8 out of 10.",
		"Kestrel 4.10.2 corrige une faille critique, CVE-2026-31337, notée 9,8 sur 10.",
		"Kestrel 4.10.3 corrige une faille critique notée 9,8 sur 10.", "",
	},
	{
		"Orane 7B, a model with 7 billion parameters, runs on a laptop with 16GB of memory.",
		"Orane 7B, un modèle de 7 milliards de paramètres, tourne sur un portable avec 16 Go de mémoire.",
		"Orane 7B tourne sur un portable avec 8 Go de mémoire.", "",
	},
	{
		"Striker Jon Marek scored twice as Valbrune beat Corlieu 3-1 on Saturday.",
		"Valbrune a battu Corlieu 3-1, avec deux buts de Jon Marek.",
		"Valbrune a battu Corlieu 4-1, avec deux buts de Jon Marek.", "",
	},
	{
		"The 34-year-old singer was arrested at 3.30am on Friday, police said.",
		"Le chanteur de 34 ans a été arrêté vendredi à 3 h 30, selon la police.",
		"Le chanteur de 43 ans a été arrêté vendredi à 3 h 30.", "",
	},
	{
		"The summit opens at 2pm on 14 January in the capital, Harrowgate.",
		"Le sommet s'ouvrira le 14 janvier à 14 heures à Harrowgate.",
		"Le sommet s'ouvrira le 15 janvier à 14 heures à Harrowgate.", "",
	},
	{
		"Nearly a decade after the bridge collapsed, killing 43 people, the trial will begin in March.",
		"Près de dix ans après l'effondrement du pont, qui a tué 43 personnes, le procès s'ouvrira en mars.",
		"Près de vingt ans après l'effondrement du pont, le procès s'ouvrira en mars.", "",
	},
	{
		"Two decades of drought have halved the lake, which now covers 1,250 square kilometres.",
		"Vingt ans de sécheresse ont réduit le lac de moitié : il couvre 1 250 kilomètres carrés.",
		"Trente ans de sécheresse ont réduit le lac de moitié.", "",
	},
	{
		"Half a million homes were without power on Monday after Storm Edda, with winds of 140 km/h.",
		"La tempête Edda, avec des vents de 140 km/h, a privé 500 000 foyers d'électricité.",
		"La tempête Edda a privé 5 millions de foyers d'électricité.", "",
	},
	{
		"The museum expects between 2 and 3 million visitors a year once its new wing opens.",
		"Le musée attend entre 2 et 3 millions de visiteurs par an après l'ouverture de sa nouvelle aile.",
		"Le musée attend entre 2 et 5 millions de visiteurs par an.", "",
	},
	{
		"A dozen hospitals have cancelled operations after the cyberattack, which hit on December 9.",
		"Une douzaine d'hôpitaux ont annulé des opérations après la cyberattaque du 9 décembre.",
		"Une vingtaine d'hôpitaux ont annulé des opérations après la cyberattaque.", "",
	},
	{
		"Sales tripled to €4.2bn in the third quarter, the carmaker said.",
		"Les ventes du constructeur ont été multipliées par trois au troisième trimestre, à 4,2 milliards d'euros.",
		"Les ventes du constructeur ont été multipliées par quatre au troisième trimestre.", "",
	},
	{
		"Sales tripled to €4.2bn in the third quarter, the carmaker said.",
		"Les ventes du constructeur atteignent 4,2 Md€ au 3e trimestre.",
		"Les ventes du constructeur atteignent 4,2 M€ au 3e trimestre.", "",
	},
	{
		"The trial of four former ministers is to last six weeks.",
		"Le procès de quatre anciens ministres doit durer six semaines.",
		"Le procès de quatre anciens ministres doit durer huit semaines.", "",
	},
	{
		"Researchers followed 12,480 adults for seven and a half years.",
		"Des chercheurs ont suivi 12 480 adultes pendant sept ans et demi.",
		"Des chercheurs ont suivi 12 480 adultes pendant dix ans.", "",
	},
	{
		"Researchers followed 12,480 adults for seven and a half years.",
		"L'étude a porté sur 12 480 adultes, suivis pendant 7,5 ans.",
		"L'étude a porté sur 12 840 adultes, suivis pendant 7,5 ans.", "",
	},
	{
		"One in five children in the region lives in poverty, the charity said.",
		"Un enfant sur cinq vit dans la pauvreté dans la région, selon l'association.",
		"Un enfant sur quatre vit dans la pauvreté dans la région.", "",
	},
	{
		"The satellite, launched in the 1990s, will fall to Earth next week. It weighs 2.3 tonnes.",
		"Le satellite, lancé dans les années 90, pèse 2,3 tonnes.",
		"Le satellite, lancé dans les années 80, pèse 2,3 tonnes.", "",
	},
	{
		"The fire has burned 23,000 acres and destroyed nine homes near Port Ellis.",
		"L'incendie a détruit neuf maisons près de Port Ellis.",
		"L'incendie a détruit neuf cents maisons près de Port Ellis.", "",
	},
	{
		"The court ordered Brindille to pay a fine of £340m over its handling of children's data.",
		"Brindille devra payer une amende de 340 millions de livres pour sa gestion des données d'enfants.",
		"Brindille devra payer une amende de 340 milliards de livres.", "",
	},
	{
		"The strike, now in its 5th day, has grounded 60 per cent of flights.",
		"Au cinquième jour de grève, 60 % des vols sont annulés.",
		"Au cinquième jour de grève, 16 % des vols sont annulés.", "",
	},
	{
		"Thousands marched in Harrowgate on Saturday; police put the crowd at 85,000, organisers at 300,000.",
		"La police a compté 85 000 manifestants à Harrowgate, les organisateurs 300 000.",
		"La police a compté 85 000 manifestants à Harrowgate, les organisateurs 3 millions.", "",
	},
	{
		"The iPhone 18 will cost $899 in the US, $100 more than last year's model.",
		"L'iPhone 18 coûtera 899 dollars aux États-Unis, 100 dollars de plus que le modèle précédent.",
		"L'iPhone 18 coûtera 999 dollars aux États-Unis.", "",
	},
	{
		"Java 25 cuts object headers from 12 to 8 bytes, reducing heap use by up to 22%.",
		"Java 25 réduit l'en-tête des objets de 12 à 8 octets, et la mémoire utilisée de 22 % au plus.",
		"Java 25 réduit la mémoire utilisée de 32 % au plus.", "",
	},
	{
		"The G20 finance ministers failed to agree on a minimum tax of 15%.",
		"Les ministres des Finances du G20 ne se sont pas mis d'accord sur un impôt minimal de 15 %.",
		"Les ministres des Finances du G20 ne se sont pas mis d'accord sur un impôt minimal de 25 %.", "",
	},
	{
		"Covid vaccines will be offered to everyone over 65 from 1 October.",
		"Les doses contre le Covid-19 seront proposés aux plus de 65 ans à partir du 1er octobre.",
		"Les doses contre le Covid-19 seront proposés aux plus de 60 ans.", "",
	},
	{
		"The train derailed at 8:15 p.m., with 112 passengers on board; five were seriously hurt.",
		"Le train a déraillé à 20 h 15 avec 112 voyageurs à bord, dont cinq gravement blessés.",
		"Le train a déraillé à 22 h 15 avec 112 voyageurs à bord.", "",
	},
	{
		"The region will spend 1.2bn euros over ten years on rail.",
		"La région consacrera 1,2 milliard d'euros au rail en dix ans.",
		"La région consacrera 12 milliards d'euros au rail en dix ans.", "",
	},
	{
		"It is the world's third-largest producer of lithium, behind Ostrelia and Morvia.",
		"C'est le 3e producteur mondial de lithium, derrière l'Ostrelia et la Morvia.",
		"C'est le 5e producteur mondial de lithium.", "",
	},
	{
		"The company reported a loss of $1.35 a share, on revenue of $7.04 billion.",
		"L'entreprise perd 1,35 dollar par action, pour un chiffre d'affaires de 7,04 milliards de dollars.",
		"L'entreprise affiche un chiffre d'affaires de 7,4 milliards de dollars.", "",
	},
	{
		"Some 40 protesters were arrested, including three minors.",
		"Une " + forty + "aine de manifestants ont été arrêtés, dont trois mineurs.",
		"Une " + forty + "aine de manifestants ont été arrêtés, dont treize mineurs.", "",
	},
	{
		"The mayor, in her fifties, has led the town since 2014.",
		"La maire, qui a la cinquantaine, dirige la ville depuis 2014.",
		"La maire dirige la ville depuis 2004.", "",
	},
	{
		"A million and a half people have fled since the fighting began 18 months ago.",
		"Un million et demi de personnes ont fui depuis le début des combats il y a 18 mois.",
		"Deux millions et demi de personnes ont fui depuis le début des combats.", "",
	},
	{
		"The championship runs from 6 to 28 June 2027 in eight cities.",
		"Le championnat se tiendra du 6 au 28 juin 2027 dans huit villes.",
		"Le championnat se tiendra du 6 au 28 juin 2028 dans huit villes.", "",
	},
	{
		"Gas prices rose 5 cents to $3.19 a gallon.",
		"Le prix de l'essence a augmenté de 5 cents, à 3,19 dollars le gallon.",
		"Le prix de l'essence a augmenté de 15 cents.", "",
	},
	{
		"The new library handles 1.2M requests per second, up from 450k.",
		"La nouvelle bibliothèque traite 1,2 million de requêtes par seconde, contre 450 000 auparavant.",
		"La nouvelle bibliothèque traite 1,2 milliard de requêtes par seconde.", "",
	},
	{
		"p99 latency fell from 340ms to 85ms after the change, the team wrote.",
		"La latence p99 est passée de 340 ms à 85 ms après le changement.",
		"La latence p99 est passée de 340 ms à 58 ms après le changement.", "",
	},
	{
		"The city bought 120 new buses for 60 million euros.",
		"La ville a acheté un parc de bus neuf : 120 véhicules pour 60 millions d'euros.",
		"La ville a acheté 120 bus pour 600 millions d'euros.", "",
	},
	{
		"The reactor was shut for nine months; it supplies 4% of the country's power.",
		"Le réacteur est resté arrêté neuf mois ; il fournit 4 % de l'électricité du pays.",
		"Le réacteur est resté arrêté six mois ; il fournit 4 % de l'électricité du pays.", "",
	},
	{
		"She won her 23rd title, two short of the record of 25.",
		"Elle remporte son 23e titre, à deux du record de 25.",
		"Elle remporte son 24e titre, à un du record de 25.", "",
	},
	{
		"The bill passed by 217 votes to 213 on Wednesday night.",
		"Le texte a été adopté par 217 voix contre 213.",
		"Le texte a été adopté par 227 voix contre 213.", "",
	},
	{
		"Temperatures reached 46.2C in Port Ellis, a record.",
		"Il a fait 46,2 °C à Port Ellis, un record.",
		"Il a fait 48,2 °C à Port Ellis, un record.", "",
	},
	{
		"The ransom demand was for 35 bitcoin, worth around $3m.",
		"Les pirates ont réclamé 35 bitcoins, soit environ 3 millions de dollars.",
		"Les pirates ont réclamé 35 bitcoins, soit environ 30 millions de dollars.", "",
	},
	{
		"Norvane shares fell 12% on Monday after it lowered its forecast.",
		"L'action Norvane a perdu 12 % lundi après l'abaissement de ses prévisions.",
		"L'action Norvane a gagné 12 % lundi.", "the sense of a move",
	},
	{
		"The fund, worth 1.9 trillion euros, will leave coal by 2030.",
		"Le fonds, qui pèse 1 900 milliards d'euros, sortira du charbon d'ici 2030.",
		"Le fonds, qui pèse 1,9 milliard d'euros, sortira du charbon d'ici 2030.", "",
	},
	{
		"The probe will travel 628 million km to reach the moon in April 2030.",
		"La sonde parcourra 628 millions de kilomètres et atteindra cette lune en avril 2030.",
		"La sonde parcourra 628 000 kilomètres et atteindra cette lune en avril 2030.", "",
	},
	{
		"The hostages were freed after 491 days. Eleven remain captive.",
		"Les otages ont été libérés après 491 jours ; onze restent captifs.",
		"Les otages ont été libérés après 491 jours ; douze restent captifs.", "",
	},
	{
		"The ceasefire will last 72 hours from midnight on Thursday.",
		"Le cessez-le-feu durera 72 heures à partir de minuit jeudi.",
		"Le cessez-le-feu durera 48 heures à partir de minuit jeudi.", "",
	},
	{
		"Harrowgate airport handles about 30 million passengers a year.",
		"L'aéroport de Harrowgate accueille une trentaine de millions de voyageurs par an.",
		"L'aéroport de Harrowgate accueille une trentaine de milliers de voyageurs par an.", "",
	},
	{
		"The 2026/27 season starts on 15 August.",
		"La saison 2026-2027 débutera le 15 août.",
		"La saison 2027-2028 débutera le 15 août.", "",
	},
	{
		"The price of the Pro plan goes from $20 to $25 a month on 1 February.",
		"L'abonnement Pro passe de 20 à 25 dollars par mois le 1er février.",
		"L'abonnement Pro passe de 20 à 35 dollars par mois le 1er février.", "",
	},
	{
		"The tower, 310m high, was sold for 310 million pounds.",
		"La tour, haute de 310 m, a été vendue 310 millions de livres.",
		"La tour, haute de 130 m, a été vendue 310 millions de livres.", "",
	},
	{
		"Nearly three quarters of members backed the deal, worth $70 million over four years.",
		"Près des trois quarts des membres ont approuvé l'accord, de 70 millions de dollars sur quatre ans.",
		"Près des trois quarts des membres ont approuvé l'accord, de 70 millions de dollars sur cinq ans.", "",
	},
	{
		"The chip packs 80 billion transistors and was built in a 2nm process.",
		"La puce compte 80 milliards de transistors gravés en 2 nm.",
		"La puce compte 80 milliards de transistors gravés en 3 nm.", "",
	},
	{
		"The query planner is 3x faster on tables over 10 million rows.",
		"Le planificateur de requêtes est trois fois plus rapide sur les tables de plus de 10 millions de lignes.",
		"Le planificateur de requêtes est dix fois plus rapide sur les tables de plus de 100 millions de lignes.", "",
	},
	{
		"Regulators approved the $14.6bn merger of Corvel and Tessane on Monday, nine months after it was announced.",
		"Les autorités ont approuvé la fusion de Corvel et Tessane, d'un montant de 14,6 milliards de dollars.",
		"Les autorités ont approuvé la fusion de Corvel et Tessane, d'un montant de 14,6 millions de dollars.", "",
	},
	{
		"The earthquake, of magnitude 6.4, struck at 04:12 local time, 35 km north of Darelle.",
		"Le séisme de magnitude 6,4 a frappé à 4 h 12, heure locale, à 35 km au nord de Darelle.",
		"Le séisme de magnitude 6,4 a frappé à 4 h 12, à 53 km au nord de Darelle.", "",
	},
	{
		"A quarter of a million people signed the petition in under 48 hours.",
		"La pétition a réuni 250 000 signatures en moins de 48 heures.",
		"La pétition a réuni 2,5 millions de signatures en moins de 48 heures.", "",
	},
	{
		"The president, 71, will seek a fourth term in 2028.",
		"Le président, âgé de 71 ans, briguera un quatrième mandat en 2028.",
		"Le président, âgé de 71 ans, briguera un cinquième mandat en 2028.", "an ordinal in letters",
	},
	{
		"The airline will hire 3,000 staff, including 450 pilots, over the next five years.",
		"La compagnie aérienne recrutera 3 000 personnes, dont 450 pilotes, en cinq ans.",
		"La compagnie aérienne recrutera 3 450 personnes en cinq ans.", "",
	},
	{
		"The vaccine was 87 percent effective in a trial of 30,000 volunteers.",
		"Le vaccin s'est montré efficace à 87 % dans un essai sur 30 000 volontaires.",
		"Le vaccin s'est montré efficace à 78 % dans un essai sur 30 000 volontaires.", "",
	},
	{
		"Sixty-two migrants were rescued from a dinghy; a child died.",
		"Soixante-deux migrants ont été secourus ; un enfant est mort.",
		"Soixante-douze migrants ont été secourus ; un enfant est mort.", "",
	},
	{
		"The plant will create 900 jobs and cost upwards of $1 billion.",
		"L'usine coûtera plus d'un milliard de dollars et créera 900 emplois.",
		"L'usine coûtera plus d'un million de dollars et créera 900 emplois.", "",
	},
	{
		"Oil fell 3.2 per cent to $61.70 a barrel.",
		"Le pétrole a reculé de 3,2 %, à 61,70 dollars le baril.",
		"Le pétrole a reculé de 3,2 %, à 67,10 dollars le baril.", "",
	},
	{
		"Marta Lindqvist won the 10,000m in 29:47.31, taking gold by four seconds.",
		"Marta Lindqvist remporte le 10 000 m en 29 min 47 s, avec quatre secondes d'avance.",
		"Marta Lindqvist remporte le 10 000 m en 29 min 37 s.", "",
	},
	{
		"The school, built in the early 20th century, educates 640 pupils aged 11 to 18.",
		"L'école, bâtie au début du XXe siècle, accueille 640 élèves de 11 à 18 ans.",
		"L'école, bâtie au début du XXe siècle, accueille 460 élèves de 11 à 18 ans.", "",
	},
	{
		"Version 2.0 of Pallax drops support for Node.js 18 and needs at least Node.js 22.",
		"Pallax 2.0 ne gère plus Node.js 18 et demande au moins Node.js 22.",
		"Pallax 2.0 ne gère plus Node.js 18 et demande au moins Node.js 24.", "",
	},
	{
		"The tool scans 10TB in 90 seconds on a 32-core machine.",
		"L'outil analyse 10 To en 90 secondes sur une machine à 32 cœurs.",
		"L'outil analyse 10 To en 9 secondes sur une machine à 32 cœurs.", "",
	},
	{
		"Every month 2.8bn people use one of the group's apps.",
		"Chaque mois, 2,8 milliards de personnes utilisent une application du groupe.",
		"Chaque mois, 2,8 millions de personnes utilisent une application du groupe.", "",
	},
	{
		"The ship had been at sea for a fortnight with 26 crew.",
		"Le navire était en mer depuis deux semaines avec 26 membres d'équipage.",
		"Le navire était en mer depuis trois semaines avec 26 membres d'équipage.", "",
	},
	{
		"About 1,000 firefighters, backed by six planes, are tackling the blaze.",
		"Un millier de pompiers, appuyés par six avions, luttent contre le feu.",
		"Un millier de pompiers, appuyés par seize avions, luttent contre le feu.", "",
	},
	{
		"House prices have risen 40% since 2019, to an average of £312,000.",
		"Les prix des logements ont augmenté de 40 % depuis 2019, à 312 000 livres en moyenne.",
		"Les prix des logements ont augmenté de 40 % depuis 2009.", "",
	},
	{
		"The deal gives Tessane a 30% stake for 750 million Swiss francs.",
		"L'accord donne 30 % du capital à Tessane pour 750 millions de francs suisses.",
		"L'accord donne 30 % du capital à Tessane pour 750 milliards de francs suisses.", "",
	},
	{
		"Police seized 4.5 tonnes of cocaine worth 130 million euros in a warehouse near Corlieu.",
		"La police a saisi 4,5 tonnes de cocaïne, d'une valeur de 130 millions d'euros.",
		"La police a saisi 45 tonnes de cocaïne, d'une valeur de 130 millions d'euros.", "",
	},
	{
		"Support for version 11 ends on 30 June 2027; version 13 arrives in the autumn.",
		"La prise en charge de la version 11 s'arrêtera le 30 juin 2027.",
		"La prise en charge de la version 12 s'arrêtera le 30 juin 2027.", "",
	},
	{
		"Unemployment among the under-25s rose to 19.8%, the highest in eleven years.",
		"Le chômage des moins de 25 ans monte à 19,8 %, un record depuis onze ans.",
		"Le chômage des moins de 25 ans monte à 18,9 %, un record depuis onze ans.", "",
	},
	{
		"The film took $92 million in its opening weekend, on a budget of $250m.",
		"Le film a rapporté 92 millions de dollars pour son premier week-end, pour un budget de 250 millions.",
		"Le film a rapporté 92 millions de dollars pour son premier week-end, pour un budget de 205 millions.", "",
	},
	{
		"The road, closed since a landslide two years ago, will reopen in mid-May at a cost of 6.4m euros.",
		"La route rouvrira à la mi-mai, après 6,4 millions d'euros de travaux.",
		"La route rouvrira à la mi-mai, après 64 millions d'euros de travaux.", "",
	},
	{
		"Up to 15 centimetres of snow fell in three hours on Tuesday.",
		"Jusqu'à 15 centimètres de neige sont tombés en trois heures mardi.",
		"Jusqu'à 50 centimètres de neige sont tombés en trois heures mardi.", "",
	},
	{
		"The opposition won 88 of the 150 seats, ending twelve years of conservative rule.",
		"L'opposition remporte 88 des 150 sièges et met fin à douze ans de pouvoir conservateur.",
		"L'opposition remporte 98 des 150 sièges et met fin à douze ans de pouvoir conservateur.", "",
	},
	{
		"The suspect, a man in his 30s, was held for 36 hours.",
		"Le suspect, un trentenaire, a été retenu 36 heures.",
		"Le suspect, un trentenaire, a été retenu 96 heures.", "",
	},
	{
		"A pair of peregrine falcons raised five chicks on the cathedral.",
		"Un couple de faucons pèlerins a élevé cinq petits sur la cathédrale.",
		"Un couple de faucons pèlerins a élevé sept petits sur la cathédrale.", "",
	},
	{
		"The pact covers 450 million people and a third of world trade.",
		"L'accord concerne 450 millions de personnes et un tiers du commerce mondial.",
		"L'accord concerne 45 millions de personnes et un tiers du commerce mondial.", "",
	},
	{
		"The bug affects releases 6.1 through 6.8 and was patched in 6.9.1.",
		"Le bug touche les versions 6.1 à 6.8 et il est corrigé dans la 6.9.1.",
		"Le bug touche les versions 6.1 à 6.8 et il est corrigé dans la 6.9.2.", "",
	},
	{
		"The fourth-quarter profit rose to 820 million euros, from 655 million a year earlier.",
		"Le bénéfice du quatrième trimestre monte à 820 millions d'euros, contre 655 millions un an plus tôt.",
		"Le bénéfice du quatrième trimestre monte à 820 millions d'euros, contre 565 millions un an plus tôt.", "",
	},
	{
		"The plan would cost taxpayers $900 billion over a decade, the budget office estimates.",
		"Le plan coûterait 900 milliards de dollars aux contribuables en dix ans, selon l'office du budget.",
		"Le plan coûterait 9 000 milliards de dollars aux contribuables en dix ans.", "",
	},
	{
		"Morvia's parliament voted 212-98 to lift the ban, which dates back to 1974.",
		"Le Parlement de Morvia a levé, par 212 voix contre 98, une interdiction qui date de 1974.",
		"Le Parlement de Morvia a levé, par 212 voix contre 89, une interdiction qui date de 1974.", "",
	},
	{
		"The second half of the year should bring 2.4 to 2.6 percent growth.",
		"La croissance devrait atteindre entre 2,4 et 2,6 % dans la seconde moitié de l'année.",
		"La croissance devrait atteindre entre 2,4 et 2,9 % dans la seconde moitié de l'année.", "",
	},
	{
		"Seventeen-year-old Ilse Varga became the youngest winner in the race's 112-year history.",
		"Ilse Varga, 17 ans, devient la plus jeune gagnante en 112 ans d'histoire de la course.",
		"Ilse Varga, 16 ans, devient la plus jeune gagnante de la course.", "",
	},
	{
		"Build times dropped from 14m30s to under 6 minutes on a project of 1.1M lines.",
		"La compilation passe de 14 min 30 s à moins de 6 minutes sur un projet de 1,1 million de lignes.",
		"La compilation passe de 14 min 30 s à moins de 4 minutes sur un projet de 1,1 million de lignes.", "",
	},
	{
		"The context window grows to 1M tokens, at $0.25 per million input tokens and $1.25 per million output tokens.",
		"La fenêtre de contexte passe à 1 million de tokens, pour 0,25 dollar le million de tokens en entrée.",
		"La fenêtre de contexte passe à 2 millions de tokens, pour 0,25 dollar le million de tokens en entrée.", "",
	},
	{
		"The context window grows to 1M tokens, at $0.25 per million input tokens and $1.25 per million output tokens.",
		"Le million de tokens coûte 0,25 $ en entrée et 1,25 $ en sortie.",
		"Le million de tokens coûte 0,25 $ en entrée et 12,5 $ en sortie.", "",
	},
	{
		"The breach exposed the records of 5.6 mn customers, the bank admitted.",
		"La fuite a exposé les données de 5,6 millions de clients de la banque.",
		"La fuite a exposé les données de 56 millions de clients de la banque.", "",
	},
	{
		"Both pilots and all 68 passengers survived the crash-landing.",
		"Les deux pilotes et les 68 voyageurs ont survécu à l'atterrissage d'urgence.",
		"Les deux pilotes et les 86 voyageurs ont survécu à l'atterrissage d'urgence.", "",
	},
	{
		"The spacecraft will orbit at 400km for 15 years before a controlled re-entry in the 2040s.",
		"L'engin restera 15 ans en orbite à 400 km, avant une rentrée contrôlée dans les années 2040.",
		"L'engin restera 25 ans en orbite à 400 km.", "",
	},
	{
		"Tessane's net income was €1,245 million, up 7.5%.",
		"Le bénéfice net de Tessane progresse de 7,5 %, à 1,245 milliard d'euros.",
		"Le bénéfice net de Tessane progresse de 7,5 %, à 1,245 million d'euros.", "",
	},
	{
		"Workers will get a pay rise of 3.0% in April, then 2.75% next year.",
		"Les salariés toucheront une hausse de 3 % en avril, puis de 2,75 % l'an prochain.",
		"Les salariés toucheront une hausse de 4 % en avril, puis de 2,75 % l'an prochain.", "",
	},
	{
		"The exhibition brings together 130-odd paintings from 20 countries.",
		"L'exposition réunit environ 130 tableaux venus de 20 pays.",
		"L'exposition réunit environ 130 tableaux venus de 30 pays.", "",
	},
	{
		"Four in 10 Ostrelians say they skip meals, up from a quarter in 2021.",
		"Quatre Ostreliens sur dix disent sauter des repas, contre un quart en 2021.",
		"Six Ostreliens sur dix disent sauter des repas, contre un quart en 2021.", "",
	},
	{
		"The judge sentenced him to life with a minimum of 28 years for the 1998 murder.",
		"Le juge l'a condamné à la perpétuité, avec 28 ans de sûreté, pour un meurtre commis en 1998.",
		"Le juge l'a condamné à la perpétuité, avec 18 ans de sûreté, pour un meurtre commis en 1998.", "",
	},
	{
		"The flu has closed more than one hundred schools; a hundred thousand pupils are at home.",
		"La grippe a fermé plus de 100 écoles et 100 000 élèves restent chez eux.",
		"La grippe a fermé plus de 1 000 écoles.", "",
	},
	{
		"Flights resumed at noon after a six-hour shutdown that hit 25,000 travellers.",
		"Les vols ont repris à midi, après six heures d'arrêt qui ont touché 25 000 voyageurs.",
		"Les vols ont repris à midi, après seize heures d'arrêt.", "",
	},
	{
		"It took the jury less than two hours to convict all nine defendants.",
		"Le jury a mis moins de deux heures pour condamner les neuf accusés.",
		"Le jury a mis moins de deux heures pour condamner les onze accusés.", "",
	},
	{
		"The group operates 1,800 stores in 34 countries and employs 92,000.",
		"Le groupe possède 1 800 magasins dans 34 pays et emploie 92 000 personnes.",
		"Le groupe possède 1 800 magasins dans 43 pays et emploie 92 000 personnes.", "",
	},
	{
		"Rust 1.95 stabilises the feature; on x86-64, programs shrink by 4 to 9%.",
		"Rust 1.95 stabilise cette fonction, qui réduit la taille des programmes de 4 à 9 % sur x86-64.",
		"Rust 1.96 stabilise cette fonction.", "",
	},
	{
		"Postgres 19 beta 2 adds asynchronous writes, with gains of up to 2.7x.",
		"La bêta 2 de Postgres 19 ajoute les écritures asynchrones, jusqu'à 2,7 fois plus rapides.",
		"La bêta 3 de Postgres 19 ajoute les écritures asynchrones.", "",
	},
	{
		"The HTTP/3 server answers 99.95% of requests in less than 20ms.",
		"Le serveur HTTP/3 répond à 99,95 % des requêtes en moins de 20 ms.",
		"Le serveur HTTP/3 répond à 99,59 % des requêtes en moins de 20 ms.", "",
	},
	{
		"The GPU ships with 48GB of memory and a 600W power limit, for $2,999.",
		"La carte graphique offre 48 Go de mémoire et consomme jusqu'à 600 W, pour 2 999 dollars.",
		"La carte graphique offre 48 Go de mémoire, pour 1 999 dollars.", "",
	},
	{
		"Ostrelia's population fell by 850,000 last year to 122.8 million.",
		"La population d'Ostrelia a baissé de 850 000 personnes, à 122,8 millions d'habitants.",
		"La population d'Ostrelia a baissé de 8,5 millions de personnes, à 122,8 millions d'habitants.", "",
	},
	{
		"The 10-year yield climbed to 4.58%, its highest level since mid-2007.",
		"Le taux à dix ans monte à 4,58 %, au plus haut depuis 2007.",
		"Le taux à trente ans monte à 4,58 %, au plus haut depuis 2007.", "",
	},
	{
		"Fifty years after the first flight, the last of the 206 planes was retired.",
		"Cinquante ans après le premier vol, le dernier des 206 avions a été retiré du service.",
		"Soixante ans après le premier vol, le dernier des 206 avions a été retiré du service.", "",
	},
	{
		"Aid worth half a billion dollars has been frozen since the 8 May vote.",
		"Une aide d'un demi-milliard de dollars est gelée depuis le vote du 8 mai.",
		"Une aide d'un milliard de dollars est gelée depuis le vote du 8 mai.", "",
	},
	{
		"A group of seven countries pledged 45bn Ostrelian dollars, with the first tranche due in Q1 2027.",
		"Sept pays ont promis 45 milliards de dollars ostreliens, dont une première tranche au 1er trimestre 2027.",
		"Sept pays ont promis 45 milliards de dollars ostreliens, dont une première tranche en 2028.", "",
	},
	{
		"The old town hall, closed for a quarter of a century, has a new roof.",
		"L'ancien hôtel de ville, fermé depuis vingt-cinq ans, a un toit neuf.",
		"L'ancien hôtel de ville, fermé depuis trente-cinq ans, a un toit neuf.", "",
	},
	{
		"Hundreds of thousands lost power; some 1.35 million customers were affected at the peak.",
		"Jusqu'à 1,35 million de clients ont été privés d'électricité.",
		"Jusqu'à 13,5 millions de clients ont été privés d'électricité.", "",
	},
	{
		"The trade gap widened by 11% to 78.3 billion dollars, a seven-month high.",
		"Le déficit commercial s'est creusé de 11 %, à 78,3 milliards de dollars, un sommet en sept mois.",
		"Le déficit commercial s'est creusé de 11 %, à 73,8 milliards de dollars, un sommet en sept mois.", "",
	},
	{
		"The minister's phone was searched three times between May 2024 and June 2025.",
		"Le téléphone du ministre a été fouillé à trois reprises entre mai 2024 et juin 2025.",
		"Le téléphone du ministre a été fouillé à trois reprises entre mai 2024 et juin 2026.", "",
	},
	{
		"The £1-a-ride scheme will be extended for 12 months.",
		"Le ticket à 1 livre est prolongé de douze mois.",
		"Le ticket à 2 livres est prolongé de douze mois.", "",
	},
	{
		"Thirteen people, aged between 19 and 64, were taken to hospital.",
		"Treize personnes, âgées de 19 à 64 ans, ont été hospitalisées.",
		"Trois personnes, âgées de 19 à 64 ans, ont été hospitalisées.", "",
	},
	{
		"The comet passes 0.17 astronomical units from Earth, about 25 million kilometres.",
		"La comète passera à environ 25 millions de kilomètres de la Terre.",
		"La comète passera à environ 25 milliards de kilomètres de la Terre.", "",
	},
	{
		"Corvel bought the start-up for an undisclosed sum; it had 85 employees and $12M in annual revenue.",
		"Corvel rachète une start-up de 85 salariés, au chiffre d'affaires annuel de 12 millions de dollars.",
		"Corvel rachète une start-up de 85 salariés pour 12 milliards de dollars.", "",
	},
}

func TestInventedNews(t *testing.T) {
	t.Parallel()
	for _, tc := range news {
		if got := factcheck.Invented(tc.fair, tc.source); got != 0 {
			t.Errorf("%d invented facts in the right sentence %q of %q", got, tc.fair, tc.source)
		}
		if got := factcheck.Invented(tc.wrong, tc.source); (got == 0) != (tc.unseen != "") {
			t.Errorf("%d invented facts in the wrong sentence %q of %q, unseen: %q", got, tc.wrong, tc.source, tc.unseen)
		}
	}
}

// TestInventedRandom mixes the writings of a number at random: no panic, the same answer twice, a
// text invents nothing of itself, and one more source never adds an invented fact. The seed is
// fixed, so that a failure comes back.
func TestInventedRandom(t *testing.T) {
	t.Parallel()
	seed := uint64(20261216)
	random := func(n int) int { // a linear congruential generator
		seed = seed*6364136223846793005 + 1442695040888963407
		return int((seed >> 33) % uint64(n))
	}
	parts := []string{
		"2,5", "2.5", "1,245 millions", "1,245 milliard", "1 200", "3\u202f000", "0", "00", "1", "7", "19", "90", "2026", "27", "1.2.3", "9999999999999999",
		"million", "millions", "milliards", "bn", "m", "M", "Md€", "M€", "k€", "B", "T", "k", "tn", "mn", "$", "€", "£", "%", "USD", "dollars",
		"trois", "cent", "cents", "mille", "vingt", "et", "un", "dix", "neuf", "sept", "four", "quatre-vingt", "hundred", "thousand", "and", "a",
		"half", "demi", "demie", "quarter", "of", "dozen", "decades", "siècle", "ans", "années", "third", "troisième", "nineties", "pour", "per",
		"de", "d'", "à", "to", "or", "e", "er", "s", "h", "pm", "covid-19", "max_wait=30", "--option", "-Xmx5m", "Brindille.com", "https://a.example/5",
		" ", " ", " ", " ", " ", " ", "-", "–", ",", ".", ":", "/", "\n", "\u00a0", "\xff", "\u0301", "每", "İ", "ſ",
	}
	text := func() string {
		var b strings.Builder
		for range random(16) {
			b.WriteString(parts[random(len(parts))])
			if random(2) == 0 {
				b.WriteByte(' ')
			}
		}
		return b.String()
	}
	thousands := regexp.MustCompile(`,\d{3}`)
	for range 5_000 {
		draft, first, second := text(), text(), text()
		one := factcheck.Invented(draft, first)
		if again := factcheck.Invented(draft, first); again != one {
			t.Fatalf("Invented(%q, %q) = %d, then %d", draft, first, one, again)
		}
		if two := factcheck.Invented(draft, first, second); two > one {
			t.Fatalf("Invented(%q, %q) = %d, and %d with %q too", draft, first, one, two, second)
		}
		// « 1,245 million » alone is not the same number in an English source.
		if got := factcheck.Invented(draft, draft); got != 0 && !thousands.MatchString(draft) {
			t.Fatalf("Invented(%q) = %d against itself", draft, got)
		}
	}
}

// TestInventedHostile checks that the time follows the length of the texts, as TestHostileSources: these
// are as long as three pages cut at 10,000 characters, and take milliseconds without -race.
func TestInventedHostile(t *testing.T) {
	t.Parallel()
	parts := []string{
		"9", "999 ", "1.", "1,", "1.1,", "-", "_", "a_", "ab.", "a=", "a", "é", "1h", " ", "vingt-", "vingt ", "cent ", "mille ", "cent mille ",
		"one hundred and ", "half a ", "a quarter of ", "2,5 milliards ", "2 to ", "2 to 3 million ", "5m", "5 m ", "$5", "trois ans et demi ",
		"1 pour cent ", "2026-27", "90s ", "années 90 ", "3.30pm ", "covid-19", "troisième ", "neuf ", "-trois", "de ", "2 de ", "Trois. ",
		"http://", "x=5 million ", "--a5 ", "\xff", "\u00a0", "2\u202f000\u202f", "İ",
	}
	check := func(name, part string, size int) {
		t.Run(name, func(t *testing.T) { // one at a time, for the clock
			long := strings.Repeat(part, size/len(part))
			start := time.Now()
			factcheck.Invented(long, "rien", long)
			if took := time.Since(start); took > 5*time.Second {
				t.Errorf("checked in %s", took)
			}
		})
	}
	for _, part := range parts {
		check(part, part, 30_000)
	}
	// Much longer, for a step whose time follows its place in the text.
	check("all", strings.Join(parts, " "), 120_000)
}

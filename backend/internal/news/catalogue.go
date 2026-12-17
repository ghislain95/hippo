package news

import (
	"slices"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// Catalogue is what Hippo knows of the watch: the topics and the sources it proposes, some of which
// every user is given once (RG-110, RG-126, news-sources design D1). It proposes, the database
// decides: a user keeps what they have whatever becomes of it here.
type Catalogue struct {
	Topics  []CatalogueTopic
	Sources []CatalogueSource
}

// CatalogueTopic is a topic proposed, in the words of Hippo.
type CatalogueTopic struct {
	Key, Name, Text string
	Starting        bool // followed by every user from the start
}

// CatalogueSource is a source of the general news, or one proposed for topics.
type CatalogueSource struct {
	store.FeedSource
	Topics   []string // the keys of those it is proposed for; none for the general news
	PerWeek  int      // the articles it usually gives, 0 when not known
	Note     string   // a few words to show, "" without any
	Unticked bool     // not chosen at first when its topic is followed
	Starting bool     // given to every user, with the starting topics it is proposed for
}

// official is the note of a source that speaks of what it makes or decides.
const official = "Officiel"

// Feeds is what the store needs of c, to give each user what they start with and to correct the
// sources they have.
func (c Catalogue) Feeds() (feeds store.FeedCatalogue) {
	feeds.Normalize = capture.Normalize
	for _, s := range c.Sources {
		feeds.Known = append(feeds.Known, s.FeedSource)
		if s.Starting {
			feeds.Starting = append(feeds.Starting, s.Key)
		}
	}
	for _, t := range c.Topics {
		if !t.Starting {
			continue
		}
		topic := store.StartingTopic{Key: t.Key, Name: t.Name, Text: t.Text}
		for _, s := range c.Sources {
			if s.Starting && slices.Contains(s.Topics, t.Key) {
				topic.Feeds = append(topic.Feeds, s.Key)
			}
		}
		feeds.Topics = append(feeds.Topics, topic)
	}
	return feeds
}

// DefaultCatalogue is the catalogue of the service.
//
// A link-only source is one whose robots.txt refuses the on-demand agent of Anthropic (RG-112):
// checked by hand on 15, 16 and 17 December 2026, like every address. The media is the name of the
// source, unless another source has the same publisher (RG-115).
//
// A key is never reused nor renamed. Corrected here, the name, the media, the site and the language
// of a source reach those who have it, and so do its address and link-only value unless they changed
// the address. A link-only mark is given that way, never taken away. A source or a topic added here is
// proposed and given to nobody; a source that leaves stays with those who have it.
func DefaultCatalogue() Catalogue {
	c := Catalogue{Topics: catalogueTopics()}
	add := func(section string, starting bool, sources []CatalogueSource) {
		for _, s := range sources {
			s.Section, s.Starting = section, starting
			if s.Media == "" {
				s.Media = s.Name
			}
			c.Sources = append(c.Sources, s)
		}
	}
	add(store.SectionGeneral, true, generalSources())
	add(store.SectionTech, true, startingTechSources())
	add(store.SectionTech, false, otherSources())
	return c
}

// catalogueTopics are the topics in the words of docs/prompt/edition/README.md (« Les seize
// thèmes »), which are sent to the AI as they are: a test compares them.
func catalogueTopics() []CatalogueTopic {
	return []CatalogueTopic{
		{
			Key: "java", Name: "Java et JVM", Starting: true,
			Text: "Nouveautés de Java et de Spring, performance, pratiques de test ; pas de tutoriels pour débutants.",
		},
		{
			Key: "ai", Name: "IA pour le dev", Starting: true,
			Text: "Agents de code, nouveaux modèles, outils et retours d'expérience ; pas de levées de fonds.",
		},
		{
			Key: "infra", Name: "Infra et DevOps", Starting: true,
			Text: "Niveau débutant : conteneurs, Kubernetes, GitHub Actions, auto-hébergement sur un NAS ; expliquer les termes.",
		},
		{
			Key: "databases", Name: "Bases de données", Starting: true,
			Text: "PostgreSQL avant tout, aussi Kafka et Redis, modélisation et optimisation.",
		},
		{
			Key: "companies", Name: "Entreprises et innovations", Starting: true,
			Text: "Groupes industriels et entreprises technologiques, contrats, recherche devenue produit, informatique " +
				"quantique, énergie, puces, espace ; pas de conseils boursiers, pas de compte rendu quotidien des marchés.",
		},
		{
			Key: "finance", Name: "Bourse et investissement",
			Text: "Résultats publiés et contrats signés d'entreprises cotées, décisions des banques centrales et des régulateurs, " +
				"mouvements de marché marquants et leurs causes d'après les articles ; des faits sourcés, pas de conseil ni " +
				"d'avis d'analyste sur une action, pas de prévision de cours, pas de compte rendu quotidien des marchés.",
		},
		{
			Key: "security", Name: "Sécurité informatique",
			Text: "Failles et versions qui les corrigent, fuites de données, attaques et leurs méthodes, mesures de protection, " +
				"décisions de la CNIL ; pas de publicité pour un produit, pas de sondages d'éditeurs de logiciels.",
		},
		{
			Key: "linux", Name: "Linux et auto-hébergement",
			Text: "Distributions, noyau, logiciels libres à installer chez soi, sauvegarde et réseau domestique, ce que change " +
				"une nouvelle version ; pas de bons plans.",
		},
		{
			Key: "web", Name: "Développement web et mobile",
			Text: "React, React Native, Expo et TypeScript avant tout, aussi CSS, accessibilité et performance, nouvelles " +
				"versions et ruptures de compatibilité ; pas de tutoriels pour débutants.",
		},
		{
			Key: "apple", Name: "Produits Apple",
			Text: "Nouveaux appareils, versions d'iOS et de macOS et ce qu'elles changent à l'usage, règles de l'App Store ; pas " +
				"de rumeurs, pas de promotions.",
		},
		{
			Key: "space", Name: "Espace et sciences",
			Text: "Missions spatiales, astronomie, découvertes en physique, en biologie et en santé, avec la méthode et les " +
				"limites de l'étude si l'article les donne ; expliquer les termes ; pas de découverte annoncée sans étude.",
		},
		{
			Key: "energy", Name: "Énergie et climat",
			Text: "Production d'électricité, énergies renouvelables, nucléaire, réseaux électriques, températures et émissions " +
				"mesurées, lois votées et projets lancés ; expliquer les termes ; pas de tribunes d'opinion.",
		},
		{
			Key: "games", Name: "Jeux vidéo",
			Text: "Jeux et dates de sortie annoncés, studios, consoles, mises à jour importantes ; pas de rumeurs, pas de bons " +
				"plans, pas de solutions de jeu.",
		},
		{
			Key: "movies", Name: "Cinéma et séries",
			Text: "Sorties, projets confirmés, festivals, récompenses, fréquentation des salles ; pas de critiques, pas de vie " +
				"privée des acteurs, pas de révélation de l'intrigue.",
		},
		{
			Key: "cars", Name: "Automobile et mobilité",
			Text: "Voitures électriques, nouveaux modèles, recharge, transports en commun, trains et vélo, règles et aides " +
				"publiques ; pas d'essais sponsorisés, pas de sport automobile.",
		},
		{
			Key: "garden", Name: "Plantes et jardin",
			Text: "Travaux de saison et méthodes de culture, au jardin et pour les plantes d'intérieur, maladies et ravageurs, " +
				"variétés, économies d'eau ; pas de promotions.",
		},
	}
}

func generalSources() []CatalogueSource {
	return []CatalogueSource{
		{FeedSource: store.FeedSource{Key: "la-croix", Name: "La Croix", URL: "https://www.la-croix.com/RSS/UNIVERS", Site: "la-croix.com", Language: "fr"}},
		{FeedSource: store.FeedSource{Key: "euronews", Name: "Euronews", URL: "https://fr.euronews.com/rss", Site: "fr.euronews.com", Language: "fr"}},
		{FeedSource: store.FeedSource{Key: "vert", Name: "Vert", URL: "https://vert.eco/feed", Site: "vert.eco", Language: "fr"}},
		{FeedSource: store.FeedSource{Key: "public-senat", Name: "Public Sénat", URL: "https://www.publicsenat.fr/feed", Site: "publicsenat.fr", Language: "fr"}},
		{FeedSource: store.FeedSource{Key: "liberation", Name: "Libération", URL: "https://www.liberation.fr/arc/outboundfeeds/rss-all/?outputType=xml", Site: "liberation.fr", Language: "fr"}},
		{FeedSource: store.FeedSource{Key: "france-inter", Name: "France Inter", URL: "https://www.radiofrance.fr/franceinter/rss", Site: "radiofrance.fr", Language: "fr"}},
		{FeedSource: store.FeedSource{Key: "courrier-international", Name: "Courrier international", URL: "https://www.courrierinternational.com/feed/all/rss.xml", Site: "courrierinternational.com", Language: "fr"}},
		{FeedSource: store.FeedSource{Key: "the-conversation", Name: "The Conversation", URL: "https://theconversation.com/fr/articles.atom", Site: "theconversation.com", Language: "fr"}},
		{FeedSource: store.FeedSource{Key: "bbc-world", Name: "BBC World", Media: "BBC", URL: "https://feeds.bbci.co.uk/news/world/rss.xml", Site: "bbc.com", Language: "en"}},
		{FeedSource: store.FeedSource{Key: "deutsche-welle", Name: "Deutsche Welle", URL: "https://rss.dw.com/rdf/rss-en-all", Site: "dw.com", Language: "en"}},
		{FeedSource: store.FeedSource{Key: "al-jazeera", Name: "Al Jazeera", URL: "https://www.aljazeera.com/xml/rss/all.xml", Site: "aljazeera.com", Language: "en"}},
		{FeedSource: store.FeedSource{Key: "franceinfo", Name: "franceinfo", URL: "https://www.francetvinfo.fr/titres.rss", Site: "franceinfo.fr", Language: "fr", LinkOnly: true}},
		{FeedSource: store.FeedSource{Key: "le-monde", Name: "Le Monde", URL: "https://www.lemonde.fr/rss/une.xml", Site: "lemonde.fr", Language: "fr", LinkOnly: true}},
		{FeedSource: store.FeedSource{Key: "le-figaro", Name: "Le Figaro", URL: "https://www.lefigaro.fr/rss/figaro_actualites.xml", Site: "lefigaro.fr", Language: "fr", LinkOnly: true}},
		{FeedSource: store.FeedSource{Key: "rfi", Name: "RFI", URL: "https://www.rfi.fr/fr/rss", Site: "rfi.fr", Language: "fr", LinkOnly: true}},
		{FeedSource: store.FeedSource{Key: "france-24", Name: "France 24", URL: "https://www.france24.com/fr/rss", Site: "france24.com", Language: "fr", LinkOnly: true}},
	}
}

// startingTechSources each serve a starting topic at least: otherwise nobody would read them.
func startingTechSources() []CatalogueSource {
	return []CatalogueSource{
		{FeedSource: store.FeedSource{Key: "next", Name: "Next", URL: "https://next.ink/feed/free", Site: "next.ink", Language: "fr"}, Topics: []string{"ai", "companies"}},
		{FeedSource: store.FeedSource{Key: "numerama", Name: "Numerama", URL: "https://www.numerama.com/feed/", Site: "numerama.com", Language: "fr"}, Topics: []string{"ai", "companies"}},
		{FeedSource: store.FeedSource{Key: "le-monde-informatique", Name: "Le Monde Informatique", URL: "https://www.lemondeinformatique.fr/flux-rss/thematique/toutes-les-actualites/rss.xml", Site: "lemondeinformatique.fr", Language: "fr"}, Topics: []string{"infra", "databases", "companies"}},
		{FeedSource: store.FeedSource{Key: "developpez", Name: "Developpez", URL: "https://www.developpez.com/index/rss", Site: "developpez.com", Language: "fr"}, Topics: []string{"java", "ai", "databases"}},
		{FeedSource: store.FeedSource{Key: "linuxfr", Name: "LinuxFr", URL: "https://linuxfr.org/news.atom", Site: "linuxfr.org", Language: "fr"}, Topics: []string{"infra", "linux"}},
		{FeedSource: store.FeedSource{Key: "the-register", Name: "The Register", URL: "https://www.theregister.com/headlines.atom", Site: "theregister.com", Language: "en"}, Topics: []string{"infra", "companies"}},
		{FeedSource: store.FeedSource{Key: "infoq", Name: "InfoQ", URL: "https://feed.infoq.com/", Site: "infoq.com", Language: "en"}, Topics: []string{"java", "ai"}},
		{FeedSource: store.FeedSource{Key: "the-new-stack", Name: "The New Stack", URL: "https://thenewstack.io/feed/", Site: "thenewstack.io", Language: "en"}, Topics: []string{"ai", "infra"}},
		{FeedSource: store.FeedSource{Key: "hacker-news", Name: "Hacker News", URL: "https://hnrss.org/newest?points=200", Site: "news.ycombinator.com", Language: "en"}, Topics: []string{"java", "ai", "infra", "databases", "companies"}},
		{FeedSource: store.FeedSource{Key: "spring", Name: "Spring", URL: "https://spring.io/blog.atom", Site: "spring.io", Language: "en"}, Topics: []string{"java"}, Note: official},
		{FeedSource: store.FeedSource{Key: "inside-java", Name: "Inside Java", URL: "https://inside.java/feed.xml", Site: "inside.java", Language: "en"}, Topics: []string{"java"}, Note: official},
		{FeedSource: store.FeedSource{Key: "postgresql", Name: "PostgreSQL", URL: "https://www.postgresql.org/news.rss", Site: "postgresql.org", Language: "en"}, Topics: []string{"databases"}, Note: official},
		{FeedSource: store.FeedSource{Key: "kubernetes", Name: "Kubernetes", URL: "https://kubernetes.io/feed.xml", Site: "kubernetes.io", Language: "en"}, Topics: []string{"infra"}, Note: official},
		{FeedSource: store.FeedSource{Key: "cncf", Name: "CNCF", URL: "https://www.cncf.io/feed/", Site: "cncf.io", Language: "en"}, Topics: []string{"infra"}, Note: official},
		{FeedSource: store.FeedSource{Key: "docker", Name: "Docker", URL: "https://www.docker.com/blog/feed/", Site: "docker.com", Language: "en"}, Topics: []string{"infra"}, Note: official},
		{FeedSource: store.FeedSource{Key: "github-changelog", Name: "GitHub Changelog", URL: "https://github.blog/changelog/feed/", Site: "github.blog", Language: "en"}, Topics: []string{"ai", "infra"}, Note: official},
		{FeedSource: store.FeedSource{Key: "openai", Name: "OpenAI", URL: "https://openai.com/news/rss.xml", Site: "openai.com", Language: "en"}, Topics: []string{"ai"}, Note: official},
		{FeedSource: store.FeedSource{Key: "deepmind", Name: "Google DeepMind", URL: "https://deepmind.google/blog/rss.xml", Site: "deepmind.google", Language: "en"}, Topics: []string{"ai"}, Note: official},
		{FeedSource: store.FeedSource{Key: "hugging-face", Name: "Hugging Face", URL: "https://huggingface.co/blog/feed.xml", Site: "huggingface.co", Language: "en"}, Topics: []string{"ai"}, Note: official},
		{FeedSource: store.FeedSource{Key: "simon-willison", Name: "Simon Willison", URL: "https://simonwillison.net/atom/everything/", Site: "simonwillison.net", Language: "en"}, Topics: []string{"ai"}},
		{FeedSource: store.FeedSource{Key: "ars-technica", Name: "Ars Technica", URL: "https://feeds.arstechnica.com/arstechnica/index", Site: "arstechnica.com", Language: "en", LinkOnly: true}, Topics: []string{"companies"}},
		{FeedSource: store.FeedSource{Key: "bfm-entreprises", Name: "BFM Entreprises", Media: "BFM", URL: "https://www.bfmtv.com/rss/economie/entreprises/", Site: "bfmtv.com", Language: "fr"}, Topics: []string{"companies"}},
		{FeedSource: store.FeedSource{Key: "bbc-business", Name: "BBC Business", Media: "BBC", URL: "https://feeds.bbci.co.uk/news/business/rss.xml", Site: "bbc.com", Language: "en"}, Topics: []string{"companies"}},
		{FeedSource: store.FeedSource{Key: "the-quantum-insider", Name: "The Quantum Insider", URL: "https://thequantuminsider.com/feed/", Site: "thequantuminsider.com", Language: "en"}, Topics: []string{"companies"}},
		{FeedSource: store.FeedSource{Key: "maddyness", Name: "Maddyness", URL: "https://www.maddyness.com/feed/", Site: "maddyness.com", Language: "fr"}, Topics: []string{"companies"}},
		{FeedSource: store.FeedSource{Key: "mit-technology-review", Name: "MIT Technology Review", URL: "https://www.technologyreview.com/feed/", Site: "technologyreview.com", Language: "en"}, Topics: []string{"ai", "companies"}},
		{FeedSource: store.FeedSource{Key: "techcrunch", Name: "TechCrunch", URL: "https://techcrunch.com/feed/", Site: "techcrunch.com", Language: "en"}, Topics: []string{"ai", "companies"}},
		{FeedSource: store.FeedSource{Key: "la-tribune", Name: "La Tribune", URL: "https://www.latribune.fr/feed.xml", Site: "latribune.fr", Language: "fr", LinkOnly: true}, Topics: []string{"companies"}},
	}
}

// otherSources are proposed with their topic. A site that gives trading signals never enters (RG-120).
func otherSources() []CatalogueSource {
	return []CatalogueSource{
		{FeedSource: store.FeedSource{Key: "amf", Name: "AMF", URL: "https://www.amf-france.org/fr/flux-rss/display/21", Site: "amf-france.org", Language: "fr"}, Topics: []string{"finance"}, PerWeek: 7, Note: official},
		{FeedSource: store.FeedSource{Key: "bfm-economie", Name: "BFM Économie", Media: "BFM", URL: "https://www.bfmtv.com/rss/economie/", Site: "bfmtv.com", Language: "fr"}, Topics: []string{"finance"}, PerWeek: 175},
		{FeedSource: store.FeedSource{Key: "ft-markets", Name: "Financial Times, Markets", Media: "Financial Times", URL: "https://www.ft.com/markets?format=rss", Site: "ft.com", Language: "en"}, Topics: []string{"finance"}, PerWeek: 140},
		{FeedSource: store.FeedSource{Key: "bbc-economy", Name: "BBC Economy", Media: "BBC", URL: "https://feeds.bbci.co.uk/news/business/economy/rss.xml", Site: "bbc.com", Language: "en"}, Topics: []string{"finance"}, PerWeek: 7},
		{FeedSource: store.FeedSource{Key: "ecb", Name: "BCE", URL: "https://www.ecb.europa.eu/rss/press.html", Site: "ecb.europa.eu", Language: "en"}, Topics: []string{"finance"}, PerWeek: 7, Note: official},
		{FeedSource: store.FeedSource{Key: "le-revenu", Name: "Le Revenu", URL: "https://www.lerevenu.com/rss.xml", Site: "lerevenu.com", Language: "fr"}, Topics: []string{"finance"}, Note: "Vend aussi du conseil", Unticked: true},
		{FeedSource: store.FeedSource{Key: "cert-fr", Name: "CERT-FR", URL: "https://www.cert.ssi.gouv.fr/feed/", Site: "cert.ssi.gouv.fr", Language: "fr"}, Topics: []string{"security"}, PerWeek: 7, Note: official},
		{FeedSource: store.FeedSource{Key: "zataz", Name: "ZATAZ", URL: "https://www.zataz.com/feed/", Site: "zataz.com", Language: "fr"}, Topics: []string{"security"}, PerWeek: 28},
		{FeedSource: store.FeedSource{Key: "cnil", Name: "CNIL", URL: "https://www.cnil.fr/fr/rss.xml", Site: "cnil.fr", Language: "fr"}, Topics: []string{"security"}, PerWeek: 7, Note: official},
		{FeedSource: store.FeedSource{Key: "krebs-on-security", Name: "Krebs on Security", URL: "https://krebsonsecurity.com/feed/", Site: "krebsonsecurity.com", Language: "en"}, Topics: []string{"security"}},
		{FeedSource: store.FeedSource{Key: "schneier-on-security", Name: "Schneier on Security", URL: "https://www.schneier.com/feed/atom/", Site: "schneier.com", Language: "en"}, Topics: []string{"security"}, PerWeek: 7},
		{FeedSource: store.FeedSource{Key: "securityweek", Name: "SecurityWeek", URL: "https://www.securityweek.com/feed/", Site: "securityweek.com", Language: "en"}, Topics: []string{"security"}, PerWeek: 63},
		{FeedSource: store.FeedSource{Key: "korben", Name: "Korben", URL: "https://korben.info/feed", Site: "korben.info", Language: "fr"}, Topics: []string{"linux"}, PerWeek: 49},
		{FeedSource: store.FeedSource{Key: "journal-du-hacker", Name: "Journal du hacker", URL: "https://www.journalduhacker.net/rss", Site: "journalduhacker.net", Language: "fr"}, Topics: []string{"linux"}, PerWeek: 14},
		{FeedSource: store.FeedSource{Key: "lwn", Name: "LWN.net", URL: "https://lwn.net/headlines/rss", Site: "lwn.net", Language: "en"}, Topics: []string{"linux"}, PerWeek: 21},
		{FeedSource: store.FeedSource{Key: "its-foss", Name: "It's FOSS", URL: "https://itsfoss.com/feed/", Site: "itsfoss.com", Language: "en"}, Topics: []string{"linux"}, PerWeek: 14},
		{FeedSource: store.FeedSource{Key: "selfh-st", Name: "selfh.st", URL: "https://selfh.st/rss/", Site: "selfh.st", Language: "en"}, Topics: []string{"linux"}},
		{FeedSource: store.FeedSource{Key: "noted", Name: "Noted", URL: "https://noted.lol/rss/", Site: "noted.lol", Language: "en"}, Topics: []string{"linux"}, PerWeek: 7},
		{FeedSource: store.FeedSource{Key: "expo", Name: "Expo", URL: "https://expo.dev/changelog/rss.xml", Site: "expo.dev", Language: "en"}, Topics: []string{"web"}, Note: official},
		{FeedSource: store.FeedSource{Key: "react-native", Name: "React Native", URL: "https://reactnative.dev/blog/rss.xml", Site: "reactnative.dev", Language: "en"}, Topics: []string{"web"}, Note: official},
		{FeedSource: store.FeedSource{Key: "react", Name: "React", URL: "https://react.dev/rss.xml", Site: "react.dev", Language: "en"}, Topics: []string{"web"}, Note: official},
		{FeedSource: store.FeedSource{Key: "typescript", Name: "TypeScript", URL: "https://devblogs.microsoft.com/typescript/feed/", Site: "devblogs.microsoft.com", Language: "en"}, Topics: []string{"web"}, Note: official},
		{FeedSource: store.FeedSource{Key: "smashing-magazine", Name: "Smashing Magazine", URL: "https://www.smashingmagazine.com/feed/", Site: "smashingmagazine.com", Language: "en"}, Topics: []string{"web"}},
		{FeedSource: store.FeedSource{Key: "css-tricks", Name: "CSS-Tricks", URL: "https://css-tricks.com/feed/", Site: "css-tricks.com", Language: "en"}, Topics: []string{"web"}, PerWeek: 7},
		{FeedSource: store.FeedSource{Key: "grafikart", Name: "Grafikart", URL: "https://grafikart.fr/feed.rss", Site: "grafikart.fr", Language: "fr"}, Topics: []string{"web"}},
		{FeedSource: store.FeedSource{Key: "macg", Name: "MacG", URL: "https://rss.macg.co/", Site: "macg.co", Language: "fr"}, Topics: []string{"apple"}, PerWeek: 84},
		{FeedSource: store.FeedSource{Key: "apple-newsroom", Name: "Apple Newsroom", Media: "Apple", URL: "https://www.apple.com/newsroom/rss-feed.rss", Site: "apple.com", Language: "en"}, Topics: []string{"apple"}, Note: official},
		{FeedSource: store.FeedSource{Key: "apple-developer", Name: "Apple Developer", Media: "Apple", URL: "https://developer.apple.com/news/rss/news.rss", Site: "developer.apple.com", Language: "en"}, Topics: []string{"apple"}, Note: official},
		{FeedSource: store.FeedSource{Key: "macrumors", Name: "MacRumors", URL: "https://feeds.macrumors.com/MacRumors-All", Site: "macrumors.com", Language: "en"}, Topics: []string{"apple"}, PerWeek: 112},
		{FeedSource: store.FeedSource{Key: "six-colors", Name: "Six Colors", URL: "https://sixcolors.com/feed/", Site: "sixcolors.com", Language: "en"}, Topics: []string{"apple"}, PerWeek: 14},
		{FeedSource: store.FeedSource{Key: "futura", Name: "Futura", URL: "https://www.futura-sciences.com/rss/actualites.xml", Site: "futura-sciences.com", Language: "fr"}, Topics: []string{"space"}, PerWeek: 126},
		{FeedSource: store.FeedSource{Key: "sciences-et-avenir-espace", Name: "Sciences et Avenir, Espace", Media: "Sciences et Avenir", URL: "https://www.sciencesetavenir.fr/espace/rss.xml", Site: "sciencesetavenir.fr", Language: "fr"}, Topics: []string{"space"}},
		{FeedSource: store.FeedSource{Key: "cnrs-le-journal", Name: "CNRS Le journal", URL: "https://lejournal.cnrs.fr/rss", Site: "lejournal.cnrs.fr", Language: "fr"}, Topics: []string{"space"}},
		{FeedSource: store.FeedSource{Key: "pour-la-science", Name: "Pour la Science", URL: "https://www.pourlascience.fr/rss.xml", Site: "pourlascience.fr", Language: "fr"}, Topics: []string{"space"}, PerWeek: 14},
		{FeedSource: store.FeedSource{Key: "esa", Name: "ESA", URL: "https://www.esa.int/rssfeed/Our_Activities/Space_Science", Site: "esa.int", Language: "en"}, Topics: []string{"space"}, Note: official},
		{FeedSource: store.FeedSource{Key: "nasa", Name: "NASA", URL: "https://www.nasa.gov/feed/", Site: "nasa.gov", Language: "en"}, Topics: []string{"space"}, PerWeek: 63, Note: official},
		{FeedSource: store.FeedSource{Key: "reporterre", Name: "Reporterre", URL: "https://reporterre.net/spip.php?page=backend", Site: "reporterre.net", Language: "fr"}, Topics: []string{"energy"}, PerWeek: 56},
		{FeedSource: store.FeedSource{Key: "connaissance-des-energies", Name: "Connaissance des énergies", URL: "https://www.connaissancedesenergies.org/rss.xml", Site: "connaissancedesenergies.org", Language: "fr"}, Topics: []string{"energy"}, PerWeek: 7},
		{FeedSource: store.FeedSource{Key: "revolution-energetique", Name: "Révolution Énergétique", URL: "https://www.revolution-energetique.com/feed/", Site: "revolution-energetique.com", Language: "fr"}, Topics: []string{"energy"}, PerWeek: 7},
		{FeedSource: store.FeedSource{Key: "actu-environnement", Name: "Actu-Environnement", URL: "https://www.actu-environnement.com/ae/news/archives/rss.php4", Site: "actu-environnement.com", Language: "fr"}, Topics: []string{"energy"}, PerWeek: 42},
		{FeedSource: store.FeedSource{Key: "carbon-brief", Name: "Carbon Brief", URL: "https://www.carbonbrief.org/feed/", Site: "carbonbrief.org", Language: "en"}, Topics: []string{"energy"}, PerWeek: 7},
		{FeedSource: store.FeedSource{Key: "canary-media", Name: "Canary Media", URL: "https://www.canarymedia.com/rss.rss", Site: "canarymedia.com", Language: "en"}, Topics: []string{"energy"}, PerWeek: 14},
		{FeedSource: store.FeedSource{Key: "gamekult", Name: "Gamekult", URL: "https://www.gamekult.com/feed.xml", Site: "gamekult.com", Language: "fr"}, Topics: []string{"games"}, PerWeek: 119},
		{FeedSource: store.FeedSource{Key: "canard-pc", Name: "Canard PC", URL: "https://www.canardpc.com/feed", Site: "canardpc.com", Language: "fr"}, Topics: []string{"games"}, PerWeek: 21},
		{FeedSource: store.FeedSource{Key: "actugaming", Name: "ActuGaming", URL: "https://www.actugaming.net/feed/", Site: "actugaming.net", Language: "fr"}, Topics: []string{"games"}, PerWeek: 77},
		{FeedSource: store.FeedSource{Key: "gamergen", Name: "GamerGen", URL: "https://www.gamergen.com/rss", Site: "gamergen.com", Language: "fr"}, Topics: []string{"games"}, PerWeek: 7},
		{FeedSource: store.FeedSource{Key: "pc-gamer", Name: "PC Gamer", URL: "https://www.pcgamer.com/rss/", Site: "pcgamer.com", Language: "en"}, Topics: []string{"games"}, PerWeek: 133},
		{FeedSource: store.FeedSource{Key: "gematsu", Name: "Gematsu", URL: "https://www.gematsu.com/feed", Site: "gematsu.com", Language: "en"}, Topics: []string{"games"}, PerWeek: 140},
		{FeedSource: store.FeedSource{Key: "ecran-large", Name: "Écran Large", URL: "https://www.ecranlarge.com/rss", Site: "ecranlarge.com", Language: "fr"}, Topics: []string{"movies"}, PerWeek: 140},
		{FeedSource: store.FeedSource{Key: "telerama-cinema", Name: "Télérama, Cinéma", Media: "Télérama", URL: "https://www.telerama.fr/rss/cinema.xml", Site: "telerama.fr", Language: "fr"}, Topics: []string{"movies"}, PerWeek: 35},
		{FeedSource: store.FeedSource{Key: "critikat", Name: "Critikat", URL: "https://www.critikat.com/feed/", Site: "critikat.com", Language: "fr"}, Topics: []string{"movies"}, PerWeek: 7},
		{FeedSource: store.FeedSource{Key: "cineserie", Name: "CinéSérie", URL: "https://www.cineserie.com/feed/", Site: "cineserie.com", Language: "fr"}, Topics: []string{"movies"}, PerWeek: 7},
		{FeedSource: store.FeedSource{Key: "indiewire", Name: "IndieWire", URL: "https://www.indiewire.com/feed/", Site: "indiewire.com", Language: "en"}, Topics: []string{"movies"}, PerWeek: 140},
		{FeedSource: store.FeedSource{Key: "automobile-propre", Name: "Automobile Propre", URL: "https://www.automobile-propre.com/feed/", Site: "automobile-propre.com", Language: "fr"}, Topics: []string{"cars"}, PerWeek: 70},
		{FeedSource: store.FeedSource{Key: "caradisiac", Name: "Caradisiac", URL: "https://www.caradisiac.com/rss.xml", Site: "caradisiac.com", Language: "fr"}, Topics: []string{"cars"}, PerWeek: 63},
		{FeedSource: store.FeedSource{Key: "turbo", Name: "Turbo", URL: "https://www.turbo.fr/global.xml", Site: "turbo.fr", Language: "fr"}, Topics: []string{"cars"}, PerWeek: 56},
		{FeedSource: store.FeedSource{Key: "ville-rail-et-transports", Name: "Ville, Rail et Transports", URL: "https://www.ville-rail-transports.com/feed/", Site: "ville-rail-transports.com", Language: "fr"}, Topics: []string{"cars"}, PerWeek: 28},
		{FeedSource: store.FeedSource{Key: "jardiner-malin", Name: "Jardiner malin", URL: "https://www.jardiner-malin.fr/feed", Site: "jardiner-malin.fr", Language: "fr"}, Topics: []string{"garden"}, PerWeek: 14},
		{FeedSource: store.FeedSource{Key: "gerbeaud", Name: "Gerbeaud", URL: "https://www.gerbeaud.com/rss.xml", Site: "gerbeaud.com", Language: "fr"}, Topics: []string{"garden"}},
		{FeedSource: store.FeedSource{Key: "au-jardin", Name: "Au jardin", URL: "https://static.aujardin.info/cache/rss.xml", Site: "aujardin.info", Language: "fr"}, Topics: []string{"garden"}, PerWeek: 21},
		{FeedSource: store.FeedSource{Key: "gardening-know-how", Name: "Gardening Know How", URL: "https://www.gardeningknowhow.com/feed", Site: "gardeningknowhow.com", Language: "en"}, Topics: []string{"garden"}, PerWeek: 21},
	}
}

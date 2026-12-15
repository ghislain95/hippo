package news

import "github.com/ghislain95/hippo/backend/internal/store"

// The sections of the watch (RG-110).
const (
	sectionGeneral = "general"
	sectionTech    = "tech"
)

// StartingSources returns the sources every user starts with, written over theirs at each start
// of the service (design D3). A link-only source is one whose robots.txt refuses the on-demand
// agent of Anthropic (RG-112): checked by hand on 2026-12-15, like every address. A key is never
// reused nor renamed: an address or a name is corrected here, a source that leaves the list is
// turned off and keeps its articles. Put back in the list, it stays off: whether a source is
// active belongs to the user's data, and nothing tells a source the list turned off from one the
// user did.
func StartingSources() []store.FeedSource {
	return []store.FeedSource{
		{Key: "la-croix", Name: "La Croix", Section: sectionGeneral, URL: "https://www.la-croix.com/RSS/UNIVERS"},
		{Key: "euronews", Name: "Euronews", Section: sectionGeneral, URL: "https://fr.euronews.com/rss"},
		{Key: "vert", Name: "Vert", Section: sectionGeneral, URL: "https://vert.eco/feed"},
		{Key: "public-senat", Name: "Public Sénat", Section: sectionGeneral, URL: "https://www.publicsenat.fr/feed"},
		{Key: "liberation", Name: "Libération", Section: sectionGeneral, URL: "https://www.liberation.fr/arc/outboundfeeds/rss-all/?outputType=xml"},
		{Key: "france-inter", Name: "France Inter", Section: sectionGeneral, URL: "https://www.radiofrance.fr/franceinter/rss"},
		{Key: "courrier-international", Name: "Courrier international", Section: sectionGeneral, URL: "https://www.courrierinternational.com/feed/all/rss.xml"},
		{Key: "the-conversation", Name: "The Conversation", Section: sectionGeneral, URL: "https://theconversation.com/fr/articles.atom"},
		{Key: "bbc-world", Name: "BBC World", Section: sectionGeneral, URL: "https://feeds.bbci.co.uk/news/world/rss.xml"},
		{Key: "deutsche-welle", Name: "Deutsche Welle", Section: sectionGeneral, URL: "https://rss.dw.com/rdf/rss-en-all"},
		{Key: "al-jazeera", Name: "Al Jazeera", Section: sectionGeneral, URL: "https://www.aljazeera.com/xml/rss/all.xml"},
		{Key: "franceinfo", Name: "franceinfo", Section: sectionGeneral, URL: "https://www.francetvinfo.fr/titres.rss", LinkOnly: true},
		{Key: "le-monde", Name: "Le Monde", Section: sectionGeneral, URL: "https://www.lemonde.fr/rss/une.xml", LinkOnly: true},
		{Key: "le-figaro", Name: "Le Figaro", Section: sectionGeneral, URL: "https://www.lefigaro.fr/rss/figaro_actualites.xml", LinkOnly: true},
		{Key: "rfi", Name: "RFI", Section: sectionGeneral, URL: "https://www.rfi.fr/fr/rss", LinkOnly: true},
		{Key: "france-24", Name: "France 24", Section: sectionGeneral, URL: "https://www.france24.com/fr/rss", LinkOnly: true},
		{Key: "next", Name: "Next", Section: sectionTech, URL: "https://next.ink/feed/free"},
		{Key: "numerama", Name: "Numerama", Section: sectionTech, URL: "https://www.numerama.com/feed/"},
		{Key: "le-monde-informatique", Name: "Le Monde Informatique", Section: sectionTech, URL: "https://www.lemondeinformatique.fr/flux-rss/thematique/toutes-les-actualites/rss.xml"},
		{Key: "developpez", Name: "Developpez", Section: sectionTech, URL: "https://www.developpez.com/index/rss"},
		{Key: "linuxfr", Name: "LinuxFr", Section: sectionTech, URL: "https://linuxfr.org/news.atom"},
		{Key: "the-register", Name: "The Register", Section: sectionTech, URL: "https://www.theregister.com/headlines.atom"},
		{Key: "infoq", Name: "InfoQ", Section: sectionTech, URL: "https://feed.infoq.com/"},
		{Key: "the-new-stack", Name: "The New Stack", Section: sectionTech, URL: "https://thenewstack.io/feed/"},
		{Key: "hacker-news", Name: "Hacker News", Section: sectionTech, URL: "https://hnrss.org/newest?points=200"},
		{Key: "spring", Name: "Spring", Section: sectionTech, URL: "https://spring.io/blog.atom"},
		{Key: "inside-java", Name: "Inside Java", Section: sectionTech, URL: "https://inside.java/feed.xml"},
		{Key: "postgresql", Name: "PostgreSQL", Section: sectionTech, URL: "https://www.postgresql.org/news.rss"},
		{Key: "kubernetes", Name: "Kubernetes", Section: sectionTech, URL: "https://kubernetes.io/feed.xml"},
		{Key: "cncf", Name: "CNCF", Section: sectionTech, URL: "https://www.cncf.io/feed/"},
		{Key: "docker", Name: "Docker", Section: sectionTech, URL: "https://www.docker.com/blog/feed/"},
		{Key: "github-changelog", Name: "GitHub Changelog", Section: sectionTech, URL: "https://github.blog/changelog/feed/"},
		{Key: "openai", Name: "OpenAI", Section: sectionTech, URL: "https://openai.com/news/rss.xml"},
		{Key: "deepmind", Name: "Google DeepMind", Section: sectionTech, URL: "https://deepmind.google/blog/rss.xml"},
		{Key: "hugging-face", Name: "Hugging Face", Section: sectionTech, URL: "https://huggingface.co/blog/feed.xml"},
		{Key: "simon-willison", Name: "Simon Willison", Section: sectionTech, URL: "https://simonwillison.net/atom/everything/"},
		{Key: "ars-technica", Name: "Ars Technica", Section: sectionTech, URL: "https://feeds.arstechnica.com/arstechnica/index", LinkOnly: true},
	}
}

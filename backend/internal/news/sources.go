package news

import "github.com/ghislain95/hippo/backend/internal/store"

// StartingSources returns the sources every user starts with, written over theirs at each start
// of the service (design D3). A link-only source is one whose robots.txt refuses the on-demand
// agent of Anthropic (RG-112): checked by hand on 2026-12-15 and 2026-12-16, like every address.
// The media is the name of the source, unless another source has the same publisher (RG-115).
//
// A key is never reused nor renamed: an address or a name is corrected here, a source that leaves
// the list is turned off and keeps its articles. Put back in the list, it stays off: whether a
// source is active belongs to the user's data, and nothing tells a source the list turned off
// from one the user did.
func StartingSources() []store.FeedSource {
	sources := []store.FeedSource{
		{Key: "la-croix", Name: "La Croix", Section: store.SectionGeneral, URL: "https://www.la-croix.com/RSS/UNIVERS"},
		{Key: "euronews", Name: "Euronews", Section: store.SectionGeneral, URL: "https://fr.euronews.com/rss"},
		{Key: "vert", Name: "Vert", Section: store.SectionGeneral, URL: "https://vert.eco/feed"},
		{Key: "public-senat", Name: "Public Sénat", Section: store.SectionGeneral, URL: "https://www.publicsenat.fr/feed"},
		{Key: "liberation", Name: "Libération", Section: store.SectionGeneral, URL: "https://www.liberation.fr/arc/outboundfeeds/rss-all/?outputType=xml"},
		{Key: "france-inter", Name: "France Inter", Section: store.SectionGeneral, URL: "https://www.radiofrance.fr/franceinter/rss"},
		{Key: "courrier-international", Name: "Courrier international", Section: store.SectionGeneral, URL: "https://www.courrierinternational.com/feed/all/rss.xml"},
		{Key: "the-conversation", Name: "The Conversation", Section: store.SectionGeneral, URL: "https://theconversation.com/fr/articles.atom"},
		{Key: "bbc-world", Name: "BBC World", Media: "BBC", Section: store.SectionGeneral, URL: "https://feeds.bbci.co.uk/news/world/rss.xml"},
		{Key: "deutsche-welle", Name: "Deutsche Welle", Section: store.SectionGeneral, URL: "https://rss.dw.com/rdf/rss-en-all"},
		{Key: "al-jazeera", Name: "Al Jazeera", Section: store.SectionGeneral, URL: "https://www.aljazeera.com/xml/rss/all.xml"},
		{Key: "franceinfo", Name: "franceinfo", Section: store.SectionGeneral, URL: "https://www.francetvinfo.fr/titres.rss", LinkOnly: true},
		{Key: "le-monde", Name: "Le Monde", Section: store.SectionGeneral, URL: "https://www.lemonde.fr/rss/une.xml", LinkOnly: true},
		{Key: "le-figaro", Name: "Le Figaro", Section: store.SectionGeneral, URL: "https://www.lefigaro.fr/rss/figaro_actualites.xml", LinkOnly: true},
		{Key: "rfi", Name: "RFI", Section: store.SectionGeneral, URL: "https://www.rfi.fr/fr/rss", LinkOnly: true},
		{Key: "france-24", Name: "France 24", Section: store.SectionGeneral, URL: "https://www.france24.com/fr/rss", LinkOnly: true},
		{Key: "next", Name: "Next", Section: store.SectionTech, URL: "https://next.ink/feed/free"},
		{Key: "numerama", Name: "Numerama", Section: store.SectionTech, URL: "https://www.numerama.com/feed/"},
		{Key: "le-monde-informatique", Name: "Le Monde Informatique", Section: store.SectionTech, URL: "https://www.lemondeinformatique.fr/flux-rss/thematique/toutes-les-actualites/rss.xml"},
		{Key: "developpez", Name: "Developpez", Section: store.SectionTech, URL: "https://www.developpez.com/index/rss"},
		{Key: "linuxfr", Name: "LinuxFr", Section: store.SectionTech, URL: "https://linuxfr.org/news.atom"},
		{Key: "the-register", Name: "The Register", Section: store.SectionTech, URL: "https://www.theregister.com/headlines.atom"},
		{Key: "infoq", Name: "InfoQ", Section: store.SectionTech, URL: "https://feed.infoq.com/"},
		{Key: "the-new-stack", Name: "The New Stack", Section: store.SectionTech, URL: "https://thenewstack.io/feed/"},
		{Key: "hacker-news", Name: "Hacker News", Section: store.SectionTech, URL: "https://hnrss.org/newest?points=200"},
		{Key: "spring", Name: "Spring", Section: store.SectionTech, URL: "https://spring.io/blog.atom"},
		{Key: "inside-java", Name: "Inside Java", Section: store.SectionTech, URL: "https://inside.java/feed.xml"},
		{Key: "postgresql", Name: "PostgreSQL", Section: store.SectionTech, URL: "https://www.postgresql.org/news.rss"},
		{Key: "kubernetes", Name: "Kubernetes", Section: store.SectionTech, URL: "https://kubernetes.io/feed.xml"},
		{Key: "cncf", Name: "CNCF", Section: store.SectionTech, URL: "https://www.cncf.io/feed/"},
		{Key: "docker", Name: "Docker", Section: store.SectionTech, URL: "https://www.docker.com/blog/feed/"},
		{Key: "github-changelog", Name: "GitHub Changelog", Section: store.SectionTech, URL: "https://github.blog/changelog/feed/"},
		{Key: "openai", Name: "OpenAI", Section: store.SectionTech, URL: "https://openai.com/news/rss.xml"},
		{Key: "deepmind", Name: "Google DeepMind", Section: store.SectionTech, URL: "https://deepmind.google/blog/rss.xml"},
		{Key: "hugging-face", Name: "Hugging Face", Section: store.SectionTech, URL: "https://huggingface.co/blog/feed.xml"},
		{Key: "simon-willison", Name: "Simon Willison", Section: store.SectionTech, URL: "https://simonwillison.net/atom/everything/"},
		{Key: "ars-technica", Name: "Ars Technica", Section: store.SectionTech, URL: "https://feeds.arstechnica.com/arstechnica/index", LinkOnly: true},
		{Key: "bfm-entreprises", Name: "BFM Entreprises", Section: store.SectionTech, URL: "https://www.bfmtv.com/rss/economie/entreprises/"},
		{Key: "bbc-business", Name: "BBC Business", Media: "BBC", Section: store.SectionTech, URL: "https://feeds.bbci.co.uk/news/business/rss.xml"},
		{Key: "the-quantum-insider", Name: "The Quantum Insider", Section: store.SectionTech, URL: "https://thequantuminsider.com/feed/"},
		{Key: "maddyness", Name: "Maddyness", Section: store.SectionTech, URL: "https://www.maddyness.com/feed/"},
		{Key: "mit-technology-review", Name: "MIT Technology Review", Section: store.SectionTech, URL: "https://www.technologyreview.com/feed/"},
		{Key: "techcrunch", Name: "TechCrunch", Section: store.SectionTech, URL: "https://techcrunch.com/feed/"},
		{Key: "la-tribune", Name: "La Tribune", Section: store.SectionTech, URL: "https://www.latribune.fr/feed.xml", LinkOnly: true},
	}
	for i := range sources {
		if sources[i].Media == "" {
			sources[i].Media = sources[i].Name
		}
	}
	return sources
}

package edition

// Topic is a subject the user follows, in natural language: what is worth telling about it, and
// what is not (RG-118).
type Topic struct {
	Key  string // in the answers of the AI and in edition_stories
	Name string
	Text string
}

// startingTopics are the followed topics, in the words of docs/prompt/edition/README.md (« Les cinq
// sujets »), until the app lets the user choose them (news-sources).
func startingTopics() []Topic {
	return []Topic{
		{
			Key: "java", Name: "Java et JVM",
			Text: "Nouveautés de Java et de Spring, performance, pratiques de test ; pas de tutoriels pour débutants.",
		},
		{
			Key: "ai", Name: "IA pour le dev",
			Text: "Agents de code, nouveaux modèles, outils et retours d'expérience ; pas de levées de fonds.",
		},
		{
			Key: "infra", Name: "Infra et DevOps",
			Text: "Niveau débutant : conteneurs, Kubernetes, GitHub Actions, auto-hébergement sur un NAS ; expliquer les termes.",
		},
		{
			Key: "databases", Name: "Bases de données",
			Text: "PostgreSQL avant tout, aussi Kafka et Redis, modélisation et optimisation.",
		},
		{
			Key: "companies", Name: "Entreprises et innovations",
			Text: "Groupes industriels et entreprises technologiques, contrats, recherche devenue produit, " +
				"informatique quantique, énergie, puces, espace ; pas de conseils boursiers, pas de compte rendu quotidien des marchés.",
		},
	}
}

// TopicName returns the name of the topic key, "" when the service does not know it, or no longer.
func TopicName(key string) string {
	for _, topic := range startingTopics() {
		if topic.Key == key {
			return topic.Name
		}
	}
	return ""
}

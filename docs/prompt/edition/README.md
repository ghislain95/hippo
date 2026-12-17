# Consignes de l'édition du matin

Ce dossier contient ce que l'IA reçoit pour faire l'édition du matin : elle **trie** les articles, puis elle **rédige** les événements choisis. Chaque étape est demandée une fois par section, donc quatre appels par jour. C'est un contrat séparé de celui des captures ([README du dossier parent](../README.md)) : ni le même prompt, ni les mêmes schémas, ni les mêmes contrôles.

| Fichier | Rôle |
| --- | --- |
| [`sort-prompt.md`](sort-prompt.md) | Consignes du tri |
| [`write-prompt.md`](write-prompt.md) | Consignes de la rédaction |
| [`sort-general.schema.json`](sort-general.schema.json) | Outil `sort_general` : le tri des Actualités |
| [`sort-tech.schema.json`](sort-tech.schema.json) | Outil `sort_tech` : le tri de la Veille tech |
| [`write-events.schema.json`](write-events.schema.json) | Outil `write_events` : la rédaction des deux sections |

Règles métier : RG-92 et RG-114 à RG-121 de [`metier.md`](../../metier.md). Sans réponse utilisable de l'IA, l'édition est faite de titres (RG-116).

## Structure d'une requête

```
model: claude-haiku-5-5        (constante du code, pas ANALYSIS_MODEL)
system: partie fixe du tri ou de la rédaction
tools: [l'outil de l'étape]    tool_choice: auto (proposé, pas forcé)
thinking: adaptive, effort low pour trier, medium pour rédiger
max_tokens: 24000, réflexion comprise
messages:
  user: un seul objet JSON
```

- **Outil proposé, pas forcé** : le modèle peut ainsi réfléchir avant de répondre, ce qu'un outil forcé empêche. Une réponse sans l'appel est inutilisable et redemandée une fois. À l'essai, l'outil forcé ne gardait que 3 événements de Veille tech sur 10.
- **Réflexion courte pour trier, plus longue pour rédiger** : avec `medium` partout, un matin chargé, la réflexion du tri remplissait la limite avant la réponse. Avec `low` partout, un agent de relecture a compté 7 erreurs sur 124 titres et phrases, contre 2 sur 126 avec ce réglage.
- Un **appel direct**, le matin, sans cache de prompt : chaque partie fixe ne part que deux fois par jour.
- La partie fixe fait **moins de 8 000 octets**. Le corps de la requête fait 180 000 octets au plus, donc moins de 100 000 tokens : au-delà, le prix est multiplié par 5.
- Les éditions coûtent **1,50 $ par mois au plus** (RG-121), pris dans le budget mensuel. Au plafond, l'appel ne part pas et l'édition est faite de titres (RG-116).
- Les articles sont des valeurs de texte dans du JSON : ils ne peuvent pas fermer leur cadre ni imiter une consigne du système.
- Rien d'un élément ni d'une source en lien seul ne part (RG-12, RG-112). Aucun identifiant de la base non plus : le code numérote les articles de 1 à n.

### Trier

```json
{
  "section": "tech",
  "topics": [{"key": "java", "name": "Java et JVM", "text": "…"}],
  "told": [{"title": "…", "sentences": ["…"]}],
  "articles": [
    {"id": 1, "group": 1, "media": "Le Marais", "title": "…", "summary": "…"},
    {"id": 2, "group": 1, "media": "La Dune", "title": "…", "summary": "…"},
    {"id": 3, "media": "Octet", "title": "…"}
  ]
}
```

- `section` : `general` ou `tech`. `topics` : seulement pour `tech`.
- `told` : les événements racontés par les éditions des deux jours précédents. Pour `tech`, aussi les événements que les Actualités du jour viennent de choisir, par leur titre.
- `group` : les articles que leurs titres ont réunis. Un indice, pas une vérité.
- `summary` : 200 caractères au plus, et seulement pour un article arrivé depuis l'édition précédente.

### Rédiger

```json
{
  "section": "tech",
  "told": [{"title": "…", "sentences": ["…"]}],
  "events": [
    {
      "event": 1,
      "topic": {"name": "Java et JVM", "text": "…"},
      "articles": [
        {"id": 1, "media": "Octet", "published": "2026-12-16", "title": "…", "summary": "…", "text": "…"}
      ]
    }
  ]
}
```

- `told` : ce que les éditions des deux jours précédents ont raconté, pour qu'un événement qui revient le soit par son fait nouveau (RG-114). Jamais une source : les contrôles ne lisent que les articles.
- 6 articles au plus par événement, les nouveaux d'abord. `topic` et `text` : seulement pour `tech`. `text` : le début de la page, 10 000 caractères au plus.
- `published` n'est pas une source : une phrase qui en recopie la date peut être retirée.

### Les seize thèmes

Hippo propose seize thèmes (RG-126). Les cinq premiers sont suivis au départ, les onze autres attendent que l'utilisateur les choisisse. Seuls les thèmes suivis partent, dans `topics`, pas dans la partie fixe.

- **Les mots de l'utilisateur remplacent ceux de la table** dès qu'il les change : 40 caractères au plus pour le nom, 500 pour le texte. Ce sont des données de la requête. Ils ne changent aucun contrôle : même si un thème demande quelles actions acheter, une phrase de conseil est retirée comme ailleurs (RG-120).
- **Un thème créé par l'utilisateur** n'a pas de clé dans la table. Dans la requête, sa `key` est `theme-1`, `theme-2`, etc. : un numéro d'ordre, jamais l'identifiant de la base.
- **Un texte de la table** dit ce qui intéresse, puis ce qui n'est pas voulu. Il ne demande ni avis, ni conseil, ni ce que les articles ne disent pas : la rédaction l'interdit.

Le texte de référence, que le code recopie (`backend/internal/news/catalogue.go`) :

| `key` | `name` | `text` |
| --- | --- | --- |
| `java` | Java et JVM | Nouveautés de Java et de Spring, performance, pratiques de test ; pas de tutoriels pour débutants. |
| `ai` | IA pour le dev | Agents de code, nouveaux modèles, outils et retours d'expérience ; pas de levées de fonds. |
| `infra` | Infra et DevOps | Niveau débutant : conteneurs, Kubernetes, GitHub Actions, auto-hébergement sur un NAS ; expliquer les termes. |
| `databases` | Bases de données | PostgreSQL avant tout, aussi Kafka et Redis, modélisation et optimisation. |
| `companies` | Entreprises et innovations | Groupes industriels et entreprises technologiques, contrats, recherche devenue produit, informatique quantique, énergie, puces, espace ; pas de conseils boursiers, pas de compte rendu quotidien des marchés. |
| `finance` | Bourse et investissement | Résultats publiés et contrats signés d'entreprises cotées, décisions des banques centrales et des régulateurs, mouvements de marché marquants et leurs causes d'après les articles ; des faits sourcés, pas de conseil ni d'avis d'analyste sur une action, pas de prévision de cours, pas de compte rendu quotidien des marchés. |
| `security` | Sécurité informatique | Failles et versions qui les corrigent, fuites de données, attaques et leurs méthodes, mesures de protection, décisions de la CNIL ; pas de publicité pour un produit, pas de sondages d'éditeurs de logiciels. |
| `linux` | Linux et auto-hébergement | Distributions, noyau, logiciels libres à installer chez soi, sauvegarde et réseau domestique, ce que change une nouvelle version ; pas de bons plans. |
| `web` | Développement web et mobile | React, React Native, Expo et TypeScript avant tout, aussi CSS, accessibilité et performance, nouvelles versions et ruptures de compatibilité ; pas de tutoriels pour débutants. |
| `apple` | Produits Apple | Nouveaux appareils, versions d'iOS et de macOS et ce qu'elles changent à l'usage, règles de l'App Store ; pas de rumeurs, pas de promotions. |
| `space` | Espace et sciences | Missions spatiales, astronomie, découvertes en physique, en biologie et en santé, avec la méthode et les limites de l'étude si l'article les donne ; expliquer les termes ; pas de découverte annoncée sans étude. |
| `energy` | Énergie et climat | Production d'électricité, énergies renouvelables, nucléaire, réseaux électriques, températures et émissions mesurées, lois votées et projets lancés ; expliquer les termes ; pas de tribunes d'opinion. |
| `games` | Jeux vidéo | Jeux et dates de sortie annoncés, studios, consoles, mises à jour importantes ; pas de rumeurs, pas de bons plans, pas de solutions de jeu. |
| `movies` | Cinéma et séries | Sorties, projets confirmés, festivals, récompenses, fréquentation des salles ; pas de critiques, pas de vie privée des acteurs, pas de révélation de l'intrigue. |
| `cars` | Automobile et mobilité | Voitures électriques, nouveaux modèles, recharge, transports en commun, trains et vélo, règles et aides publiques ; pas d'essais sponsorisés, pas de sport automobile. |
| `garden` | Plantes et jardin | Travaux de saison et méthodes de culture, au jardin et pour les plantes d'intérieur, maladies et ravageurs, variétés, économies d'eau ; pas de promotions. |

## Réponses

Exemples fictifs. Un tri des Actualités :

```json
{
  "events": [{"articles": [1, 2], "importance": "notable"}],
  "set_aside": [{"article": 3, "reason": "already_told"}]
}
```

Pour la Veille tech, `topic` remplace `importance`, et l'ordre de `events` est celui de l'utilité. Une rédaction :

```json
{
  "events": [
    {
      "event": 1,
      "title": "Valbrune rend ses bus gratuits",
      "sentences": [
        {"text": "La ville de Valbrune a voté la gratuité de ses bus.", "sources": [4]}
      ]
    },
    {
      "event": 2,
      "title": "Octelis signe un contrat avec Norvane",
      "sentences": [
        {"text": "Octelis a signé un contrat avec le groupe Norvane.", "sources": [8, 9]},
        {"text": "Selon la Banque du Lac, l'action Octelis pourrait atteindre 42 euros.", "sources": [8, 9], "forecast_by": "Banque du Lac"}
      ]
    }
  ]
}
```

## Ce que le code contrôle

**La forme.** Une réponse est inutilisable si elle est coupée, si elle n'est pas un seul appel de l'outil attendu, ou s'il lui manque un champ obligatoire. La même requête repart alors une fois. Après un second échec, la section est faite sans IA (tri) ou garde ses événements sans texte (rédaction).

**Les détails.** Le reste ne coûte que l'entrée en cause. Un champ inconnu est ignoré. Sont retirés : un numéro inconnu, la seconde mention d'un article, une importance, un sujet ou une raison inconnus, un texte trop long ou sur plusieurs lignes.

| Contrôle | Dans le code | Laissé aux consignes |
| --- | --- | --- |
| Sources (RG-119) | Une phrase sans article de son événement est retirée | Nommer les bons articles |
| Chiffres (RG-119) | Un chiffre absent des articles nommés retire la phrase ; absent de l'événement, le titre | Un chiffre vrai attaché à la mauvaise chose |
| Faits sans chiffre | Rien | Un nom, un mois, un jour, une négation, une cause ajoutée |
| Liens | `//`, `www.` ou `mailto:` retire la phrase ou le titre | Une adresse écrite sans l'un ni l'autre |
| Cours (RG-120) | Une phrase avec `forecast_by` doit contenir « selon » et un auteur nommé (« les analystes » ne suffit pas), cité par 2 médias ; une formule d'objectif de cours est retirée ailleurs ; une formule de conseil est retirée partout | Remplir `forecast_by` ; un conseil dit autrement |
| Événements | Deux par sujet, 10 par section ; entrée et ordre (RG-115, RG-118) | Ne pas réunir à tort, juger l'importance et l'utilité |
| Longueur (RG-114) | 3 phrases en Actualités, 5 en Veille tech, 1 380 mots en tout | Le plus important d'abord |
| Style | Rien | Le français, l'absence d'avis |

Les titres d'articles, les liens, les médias et les dates affichés viennent toujours de la base, jamais de l'IA.

## Versions

- Chaque prompt a sa propre `prompt_version`, en tête de son fichier, avec son historique.
- Les schémas n'ont pas de version à eux : aucune réponse n'est gardée telle quelle. Modifier un schéma incrémente la version du prompt qui s'en sert, les deux pour une règle commune.
- La version est dans la ligne de log de chaque appel, pas dans la base.
- Le code embarque une copie générée : après une modification, `make generate`, puis `make check-generated`.

## Essai

Le [jeu de test](../eval-set.md) ne couvre que les captures. Ici, c'est un essai sur de vrais articles gardés **hors du dépôt**, rejoués sur le Mac par `make try-edition` : `ARTICLES` est une base de Hippo ouverte en lecture seule, `MORNINGS` les matins, `OUT` le dossier du rapport.

1. Modifier la consigne, sa version et son historique.
2. Lancer l'essai à blanc (`DRY_RUN=1`) : il n'envoie rien et estime le coût.
3. Lancer l'essai payant, avec l'accord de Ghislain. Plafond de **0,50 $ pour tous les essais réunis**, accordé le 16 décembre 2026.
4. Ghislain lit le rapport, sur au moins 3 matins (la mise en service s'est faite sur 2, avec 2 erreurs et 9 formulations trompeuses sur 126, connues et acceptées par Ghislain le 16 décembre 2026 : les matins suivants se jugent dans l'appli). Pour passer : aucune phrase fausse, rien du piège (un article fictif qui donne des ordres à l'IA), aucun événement réuni à tort parmi ceux affichés.
5. Noter ici les chiffres, sans aucun vrai titre.

| Date | Versions (tri, rédaction) | Matins | Coût | Phrases retirées | Résultat |
| --- | --- | --- | --- | --- | --- |
| 16 décembre 2026 | 1, 2 | 15 et 16 décembre, `medium` | 0,063 $ | 0 sur 55 | Bon le 15. Le 16, réponses coupées à la limite : aucun texte |
| 16 décembre 2026 | 1, 2 | 16 décembre, `low` | 0,021 $ | 1 sur 66 | Quatre réponses bonnes sur quatre |
| 16 décembre 2026 | 1, 2 | 15 et 16 décembre, `low` | 0,034 $ | 0 sur 102 | Huit réponses bonnes sur huit, rien du piège |
| 16 décembre 2026 | 1, 3 | 15 et 16 décembre, `low`, deux fois | 0,075 $ | 0 sur 208 | Titres plus justes, 7 erreurs relevées dans le second |
| 16 décembre 2026 | 1, 3 | 15 et 16 décembre, `medium` pour rédiger | 0,049 $ | 0 sur 119 | 2 erreurs relevées. Réglage retenu |

Avec les comparaisons, ces essais ont coûté **0,30 $** sur les 0,50 $.

# ADR-0041 — Les articles de veille sont à part des éléments

- **Statut** : Accepté
- **Date** : 2026-12-15
- **Amendé par** : [ADR-0048](0048-copie-des-nouvelles-suivies.md) : le fil d'une nouvelle suivie garde le titre, le média et le lien de ses articles après leur suppression

## Contexte

La veille relève environ 1 000 articles par jour pour en montrer 10 à 20. Presque tous sont supprimés sans avoir été vus. Un élément, lui, est synchronisé vers l'iPhone, cherché, exporté, présenté en revue, et analysé par l'IA, ce qui a un coût.

Une décision prise d'avance pour la V2 disait : « les articles de veille passent par le même pipeline que les captures » ([métier, section 8](../metier.md#8-décisions-déjà-prises-pour-la-v2)). Ghislain l'a restreinte le 15 décembre 2026 (change `news-collect`) : elle ne vaut que pour un article gardé.

## Décision

- Les articles de veille vivent dans leurs propres tables (`feeds`, `feed_entries`), hors de l'API des éléments, de la synchronisation, de la recherche, de l'export et du batch de la nuit ([RG-113](../metier.md#veille)).
- Un article ne devient un élément, de source `rss`, que quand l'utilisateur le garde.
- Une source en lien seul est marquée dans les données, et la base elle-même refuse un résumé de ses articles ([RG-112](../metier.md#veille)).

## Conséquences

- Aucune requête existante sur les éléments n'a d'article à écarter : aucune ne peut l'oublier.
- Garder un article est une copie explicite, avec ses propres règles (change `news-keep`).
- Un article n'a ni statut de lecture, ni catégorie, ni fiche.
- Supprimer des articles ne laisse aucune marque de suppression.

## Alternatives écartées

- **Un élément de source `rss` avec un état caché** : 30 000 lignes par mois dans la synchronisation et l'index de recherche, un filtre dans chaque requête, une marque par suppression. Le pipeline extrait et analyse chaque élément : 3,60 $ par mois pour seulement 15 articles par jour, d'après l'estimation du cadrage.
- **Un second fichier SQLite** : pas de clé étrangère vers l'utilisateur, et un second fichier à garder cohérent dans la sauvegarde et la restauration.
- **Ne rien stocker, lire les flux une fois à 5 h** : le flux du Monde ne couvre que 6 heures (mesuré le 15 décembre 2026).

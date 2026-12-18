# ADR-0048 — Une nouvelle suivie garde sa propre copie de ce que les éditions en ont dit

- **Statut** : Accepté
- **Date** : 2026-12-18
- **Amende** : [ADR-0041](0041-articles-de-veille-a-part.md), pour ce qui reste d'un article supprimé ; et la règle [RG-124](../metier.md#veille)

## Contexte

Une édition est supprimée après 30 jours, avec ses événements, ses phrases et sa copie des titres et des liens. Il n'en reste rien, sauf les éléments gardés ([RG-124](../metier.md#veille)). Les articles de veille sont supprimés eux aussi après 30 jours ([RG-113](../metier.md#veille), [ADR-0041](0041-articles-de-veille-a-part.md)).

Certains événements durent plus longtemps : une grève, un procès, un vote en plusieurs étapes, une faille et ses correctifs. L'utilisateur peut maintenant suivre un événement d'un matin à l'autre ([RG-128 et RG-129](../metier.md#veille)). Il lit son **fil** : une étape par matin où il a bougé. Ce fil doit rester lisible tant que la nouvelle est suivie, même quand les éditions d'où viennent ses étapes sont supprimées.

Décidé avec Ghislain le 18 décembre 2026 (change `news-follow`, question 4) : une nouvelle suivie garde son fil tant qu'elle est suivie, puis 30 jours après son arrêt. C'est une exception à « il ne reste rien d'une édition ».

## Décision

- **Le fil est une copie.** Chaque étape est copiée de l'édition du jour, une fois, au moment où l'édition est enregistrée. Elle n'est plus jamais changée.
- **Une ligne par étape, en JSON** (table `follow_steps`, une étape par nouvelle suivie et par jour). Le corps garde ce que l'édition tenait de l'événement ce matin-là : le titre écrit par l'IA (vide s'il n'y en a pas), la section, l'importance, le nom du thème, les phrases avec leur genre (fait ou désaccord) et leurs sources, et les articles avec leur média, leur titre, leur lien, leur date de publication et leur marque de lien seul.
- **Le corps est lu en entier, jamais cherché ni modifié.** Le code le construit depuis un événement déjà enregistré et le relit dans le même type : une seule forme, déjà vérifiée par l'enregistrement de l'édition. La base refuse un corps qui n'est pas du JSON valide.
- **Le fil vit avec sa nouvelle suivie**, pas avec ses éditions. Il est supprimé avec elle, 30 jours après son arrêt, toujours après les éditions qui la citent.
- La tête de la nouvelle suivie (`follows`) garde le titre, le jour et le nombre de ses étapes. La liste n'a pas besoin de lire le JSON.

## Conséquences

- Un fil vit aussi longtemps que sa nouvelle suivie, plus 30 jours après son arrêt. Il reste dans les sauvegardes jusqu'à leur effacement ([RG-98](../metier.md#données-et-multi-utilisateur)).
- **Exception à RG-124** : le titre, le média et le lien des articles d'une étape restent après la suppression de l'édition et des articles de veille. Les articles eux-mêmes restent à part des éléments (ADR-0041) : la copie n'est ni un élément ni une marque de suppression, et rien de la synchronisation, de la recherche ou de l'export ne la voit.
- Un endroit de plus à purger : les nouvelles suivies arrêtées depuis 30 jours, juste après les éditions.
- Une étape est copiée telle que l'édition la tenait. Si les règles de l'édition changent, les anciennes étapes gardent leur forme d'origine.
- Inconvénient assumé : le même texte existe deux fois pendant 30 jours, dans l'édition et dans le fil. Une étape pèse quelques kilo-octets.

## Alternatives écartées

- **Garder au-delà de 30 jours les éditions qui contiennent une étape** : le fil tiendrait alors toute l'édition de chacun de ses matins, et RG-124 aurait deux sortes d'éditions.
- **Quatre tables copiées sur celles de l'édition** (événements, articles, phrases, sources des phrases) : elles ne feraient que recopier des lignes que le code a déjà vérifiées à l'enregistrement de l'édition, pour un fil qui est écrit une fois et lu en entier.

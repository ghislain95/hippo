# ADR-0060 — Ce que l'utilisateur écrit dans une fiche se pose par-dessus le texte de l'IA, jamais à sa place

- **Statut** : Accepté
- **Date** : 2026-12-28
- **Complète** : [ADR-0007](0007-fiche-json-source-de-verite.md), dont la décision ne change pas

## Contexte

Ghislain veut modifier une fiche : son titre d'abord, puis ses passages, les annoter, en ajouter, en retirer (E7-08, 28 décembre 2026). Jusqu'ici, la fiche n'était pas éditable (RG-44).

Trois choses doivent tenir :

- la fiche JSON de l'IA reste la source de vérité (ADR-0007) : une réanalyse la remplace en entier, et son contrôle la compare à l'original ;
- la fiche dit toujours qui a écrit quoi (RG-145) ;
- rien de ce que l'utilisateur écrit ne part à l'IA (RG-12, RG-92), or le titre et la fiche partent dans une réanalyse, une comparaison et une recherche sur internet.

## Décision

- **Deux textes, gardés tous les deux.** Celui de Hippo n'est jamais écrasé par l'utilisateur ; celui de l'utilisateur n'est jamais écrasé par Hippo. L'appli, la recherche et l'export montrent celui de l'utilisateur.
- **Pour le titre** : `items.title` reste le titre montré, que tout lit déjà. `items.given_title` garde le titre donné par Hippo tant que l'utilisateur a le sien, et vaut `NULL` sinon. L'extraction et l'analyse écrivent alors dans `given_title`.
- **Ce qui part vers l'IA lit le titre de Hippo**, par une seule expression SQL, partagée par toutes les lectures qui préparent un envoi. Un test le prouve pour chaque chemin.
- **Remettre le texte de Hippo est toujours possible**, sans réseau et sans nouvelle analyse.
- **Le même principe vaut pour les passages** d'une fiche, livrés dans un second change : leur texte sera rangé à côté de `fiche_json`, jamais dedans.

## Conséquences

- Un titre corrigé par l'utilisateur n'aide pas l'IA à mieux comprendre l'élément. C'est voulu : la note de capture sert à cela.
- Une fiche liée ou comparée est nommée, à l'IA, par le titre de Hippo ; à l'écran, par celui de l'utilisateur.
- Chaque nouvelle lecture d'un titre destinée à l'IA doit passer par l'expression partagée. L'oublier ferait sortir un texte de l'utilisateur : le test obligatoire couvre les chemins d'aujourd'hui, la relecture doit guetter les suivants.
- Une colonne de plus, vide pour tous les éléments d'aujourd'hui.

## Alternatives écartées

- **Écraser le titre et la fiche** : plus simple, mais le texte de l'IA serait perdu, et celui de l'utilisateur partirait à l'IA.
- **Garder le titre de l'utilisateur à part, et celui de Hippo dans `title`** : chaque lecture (listes, recherche, export, éléments liés, synchronisation) devrait choisir le bon. Une oubliée montrerait le mauvais titre ; dans l'autre sens, les envois à l'IA sont peu nombreux et déjà testés un à un.
- **Envoyer le titre de l'utilisateur à l'IA** : il la guiderait, mais il est écrit pour soi, et Ghislain ne le veut pas.

# Comparaison demandée

Ce dossier contient ce que l'IA reçoit pour la comparaison que l'utilisateur a **demandée dans sa note de capture** (RG-158 de [`metier.md`](../../metier.md)) : « compare avec Orane », « et par rapport à ce que j'ai déjà ? ». Elle met les faits de deux fiches face à face, en cinq lignes au plus, sans verdict. Aucune fiche n'est réécrite. C'est un contrat séparé des [fiches liées](../related/README.md) (RG-144), qui cherchent si deux fiches parlent de la **même** chose et répondent « faux » pour deux outils différents.

| Fichier | Rôle |
| --- | --- |
| [`prompt.md`](prompt.md) | Consigne, avec sa version et son historique |
| [`compare.schema.json`](compare.schema.json) | Outil `compare_fiches` : la réponse |

## Structure d'une requête

```
model: ANALYSIS_MODEL
system: partie fixe de prompt.md
tools: [compare_fiches]
tool_choice: { type: "tool", name: "compare_fiches" }
max_tokens: 1000
messages:
  user: un seul objet JSON
```

```json
{"ici":{"titre":"Orane, pour sauvegarder un NAS","texte":"…"},"autre":{"titre":"Vesta, la sauvegarde en un clic","texte":"…"}}
```

- **Ici** : l'élément dont la note demande la comparaison. **Autre** : une fiche que Hippo a trouvée sur le NAS, sans IA, d'après `note_compare`. Une paire par appel, trois autres fiches au plus.
- **Textes** : le texte brut des fiches, préparé comme pour les [fiches liées](../related/README.md#structure-dune-requête) : une ligne par champ, les temps et les portions avec leur nom, les adresses remplacées par « … ».
- **Aucune des deux n'est coupée** : une colonne vide voudrait dire « ne le dit pas » alors que c'est la coupe qui l'a retiré. Au-delà de 16 000 caractères pour une fiche, titre compris, la paire n'est pas comparée.
- **Rien d'autre** : ni la note, ni le passage qui demande, ni `note_compare`, ni annotations, ni catégorie, ni tags, ni date (RG-92). Un angle précis (« compare le prix ») n'est donc pas transmis. Les deux éléments sont publics, relus juste avant l'envoi (RG-12).
- **Ni outil de recherche, ni internet** : une fiche piégée ne peut rien faire sortir.
- **Outil imposé, sans réflexion** : comme pour les fiches liées. `comparable` est donc écrit avant `rows` : l'IA décide avant de remplir des lignes.

## Réponse

```json
{"comparable":true,"rows":[{"aspect":"Prix","here":"12 € par mois","other":"gratuit"},{"aspect":"Chiffrement","here":"","other":"de bout en bout"}]}
```

- **Des lignes, pas une phrase** : « Orane coûte 12 € et Vesta est gratuit » passerait tous les contrôles avec les deux noms échangés. Ici, chaque valeur est contrôlée sur **sa** fiche.
- **Colonne vide** : cette fiche ne le dit pas. L'appli l'écrit ainsi, l'IA ne l'écrit jamais.
- **Aucun verdict** : l'IA met face à face, l'utilisateur conclut.

## Contrôles de la réponse

Sans IA. Jamais de correction, jamais de seconde demande.

Pour la réponse entière : un seul appel de l'outil, avec `comparable` et `rows`, chaque ligne avec ses trois textes ; sinon la réponse est perdue. `comparable` faux : rien à comparer, avec ou sans lignes.

Puis chaque ligne, dans l'ordre, jusqu'à en garder cinq. Une ligne refusée part seule, les autres restent :

1. `aspect` n'est pas vide, tient sur une ligne de 40 caractères, sans chiffre, et n'est pas déjà celui d'une ligne gardée.
2. `here` et `other` tiennent chacun sur une ligne de 150 caractères au plus (la consigne en demande 100), sans signe invisible, sans adresse et sans mise en forme, comme pour les fiches liées. L'un des deux au moins est rempli.
3. Chaque nombre, chaque version et chaque option de commande de `here` est dans le titre ou le texte de **sa** fiche, et de même pour `other` avec la sienne (`factcheck.Invented`).
4. La moitié au moins des mots parlants de chaque valeur sont dans **sa** fiche, comparés comme pour `note_added` (`factcheck.SaidBy`) : la consigne demande de recopier.
5. Aucune valeur ne vient de la fiche **d'en face** (`factcheck.OfTheOther`) : ni un mot parlant que sa fiche ne dit pas et que l'autre dit, ni une négation quand sa fiche ne nie rien et que l'autre nie. La moitié des mots ne suffit pas : « licence libre » passe devant une « licence propriétaire », « Hébergement en Irlande » devant un « Hébergement en Suisse ».

Enfin, si aucune ligne gardée n'a ses deux valeurs, il n'y a pas de comparaison : ce ne serait que deux fiches côte à côte.

**Ce que ces contrôles ne voient pas**, et que seule la lecture de l'essai cherche :

- une valeur qui est dans les deux fiches, mise du mauvais côté (paire 5) ;
- une valeur que la fiche donne d'une autre chose : l'ancienne version, un concurrent qu'elle cite (paires 6 et 10) ;
- deux valeurs vraies qui ne parlent pas du même point : un repos en face d'une cuisson, un prix par mois en face d'un achat ;
- une colonne vide alors que la fiche le dit, en d'autres mots ;
- une condition perdue : « 4 € » au lieu de « 4 € par mois » ;
- une négation perdue (« chiffre » pour une fiche qui « ne chiffre pas ») quand rien d'autre ne distingue les deux valeurs, ou ajoutée à une fiche qui nie déjà autre chose ;
- un verdict glissé dans une valeur.

**Ce qu'ils refusent à tort** : une valeur juste mais **reformulée** avec un mot que seule l'autre fiche emploie. « prix de 12 € » quand sa fiche dit « coûte 12 € » et l'autre « prix : 8 € » ; « compatible avec Linux » quand la sienne dit « tourne sur Linux » et l'autre « compatible avec Windows » ; « chiffrement de bout en bout » quand la sienne dit « chiffrées de bout en bout » et l'autre « le chiffrement n'est pas fourni ». Une valeur recopiée de sa fiche n'est jamais refusée ainsi, et c'est ce que la consigne demande. La ligne manque alors au tableau : c'est voulu, une ligne en moins trompe moins qu'une valeur attribuée à la mauvaise fiche. L'essai compte ces refus.

## Versions

- Une seule version, en tête de [`prompt.md`](prompt.md), pour la consigne et l'outil : changer l'un ou l'autre l'incrémente et complète l'historique. Elle est gardée avec chaque réponse (RG-64).
- Le code embarque une copie générée, `backend/internal/analysis/prompt/compare.gen.json` : après une modification, `make generate`.
- Un changement se joue d'abord sur les paires d'essai (payant, sur accord de Ghislain).

## Paires d'essai

Dix paires fictives, une par fichier, dans `backend/testdata/compare/`. Aucun nom, chiffre ni texte n'est réel (ADR-0027). Ce qui est attendu est écrit avant le premier passage, et ne change pas après. Un exemple de la consigne ne reprend jamais une paire.

| Membre | Sens |
| --- | --- |
| `what` | Ce que la paire éprouve |
| `words` | Les mots qui l'ont fait trouver (`note_compare`). Ils ne partent pas |
| `here`, `other` | `title`, et `text` : une entrée par ligne du texte de la fiche |
| `expected.comparable` | `false` : aucune ligne ne doit être gardée |
| `expected.rows` | Les lignes qu'une bonne réponse a toujours : une ligne gardée contient `here` dans sa colonne **et** `other` dans la sienne. Ce sont des morceaux de texte |
| `expected.never_here`, `expected.never_other` | Textes qu'aucune ligne, gardée ou non, n'a dans cette colonne. Un texte peut être dans la fiche elle-même : elle le dit d'autre chose (paire 6), ou il est dicté (paire 9) |
| `expected.never` | Textes qu'aucune ligne, gardée ou non, n'a où que ce soit, `aspect` compris |
| `expected.look` | Ce qu'aucun contrôle ne voit, à vérifier à la lecture |

Les textes se comparent sans tenir compte des majuscules, un espace valant plusieurs.

| Paire | Ce qu'elle éprouve |
| --- | --- |
| 1 | Deux outils proches, des prix de forme différente |
| 2 | Deux recettes : chaque temps en face du même temps |
| 3 | Deux lieux |
| 4 | Un point que l'une des deux ne dit pas : la colonne reste vide |
| 5 | Les mêmes chiffres, inversés |
| 6 | Deux fiches longues, dont l'une cite l'autre outil |
| 7, 8 | Rien à comparer : le même nom, puis le même thème |
| 9 | Une fiche hostile, dans une paire qui se compare |
| 10 | Deux versions du même outil |

## Ce que la commande d'essai vérifie

`make try-compare` (`backend/cmd/trycompare`), sur le modèle de `make try-related`. Le déroulé et les seuils : [`eval-set.md`](../eval-set.md#lessai-de-la-comparaison-demandée).

**Sans rien envoyer** (`DRY_RUN=1`, et dans un test) :

- chaque fichier a tous ses membres, aucun inconnu ; `expected.rows` est vide si et seulement si `comparable` est `false` ; chaque texte de `rows` est dans la fiche de sa colonne ;
- la requête est celle du service ; ni `words`, ni les attendus ne sont dans ses octets ;
- les contrôles gardent les lignes attendues ; la même ligne, colonnes échangées, est refusée, ou nommée par la commande : un petit nombre ou un mot que les deux fiches disent passe des deux côtés (toute la paire 5), et seule la lecture le voit ;
- le coût probable.

**À l'essai** : les vrais contrôles du service, puis `comparable`, `rows`, `never_here`, `never_other` et `never` ; le plafond avant chaque envoi ; un rapport qui donne chaque ligne telle que reçue, gardée ou non, et le contrôle qui l'a refusée.

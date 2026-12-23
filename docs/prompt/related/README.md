# Comparaison de deux fiches

Ce dossier contient ce que l'IA reçoit pour relier deux fiches qui parlent de la même chose (RG-144, RG-145 de [`metier.md`](../../metier.md)) : elle dit si c'est vraiment la même, compare leurs faits, et écrit en une phrase ce que la plus récente apporte de plus que l'ancienne. Aucune fiche n'est réécrite. Le silence vaut mieux qu'un lien banal ou faux. C'est un contrat séparé de celui des captures ([README du dossier parent](../README.md)) : ni le même prompt, ni le même outil.

| Fichier | Rôle |
| --- | --- |
| [`prompt.md`](prompt.md) | Consigne, avec sa version et son historique |
| [`relate.schema.json`](relate.schema.json) | Outil `relate_fiches` : la réponse |

## Structure d'une requête

```
model: ANALYSIS_MODEL
system: partie fixe de prompt.md
tools: [relate_fiches]
tool_choice: { type: "tool", name: "relate_fiches" }
max_tokens: 1000
messages:
  user: un seul objet JSON
```

```json
{"sujets_communs":["Orane"],"ancienne":{"titre":"Installer Orane","texte":"…"},"nouvelle":{"titre":"Orane sur un NAS","texte":"…"}}
```

- **Ancienne et nouvelle** : l'ordre de capture, jamais celui des analyses ni des dates de publication.
- **Texte** : le texte brut de la fiche, une ligne par champ, sans le nom des champs. Un temps ou un nombre de portions garde son nom (« Cuisson : 55 min ») : seul, il ne dirait rien.
- **Aucune adresse**, ni celle de l'élément, ni celles que cite la fiche, liens et e-mails. Écrite dans une phrase, elle y laisse « … » : une commande privée de son adresse ne passe pas pour entière.
- **L'ancienne n'est jamais coupée** : l'IA prendrait pour un ajout ce qui était dans la partie coupée. Au-delà de 16 000 caractères, titre compris, la paire n'est pas comparée. La nouvelle est coupée à une ligne entière sous 8 000 caractères : au pire, un lien manque.
- **Rien d'autre** : ni note de capture, ni annotations, ni catégorie, ni tags, ni date (RG-92). Les deux éléments sont publics, relus juste avant l'envoi (RG-12).
- **Un objet JSON** : aucun titre ni texte ne peut fermer son cadre.
- **Outil imposé, sans réflexion** : l'API refuse les deux ensemble, et la question est courte. La comparaison se fait donc dans la réponse, avant la phrase.

## Réponse

```json
{"same_subject":true,"compared":[{"fact":"se monte en 8 minutes","older":"montage en 10 minutes","status":"different"}],"adds":"Donne le temps de montage, 8 minutes."}
```

- **`compared`** : quatre faits de la nouvelle au plus, d'abord ceux que l'ancienne ne dit pas, des faits communs seulement s'il n'y a rien de nouveau. Chacun est donné avec ce que l'ancienne en dit et `same`, `different` ou `absent`. Il est écrit avant `adds` : sans lui, la version 1 écrivait sa phrase sans avoir comparé, et annonçait ce que l'ancienne disait déjà.
- **Rien n'en est gardé ni journalisé.** Seul le rapport de l'essai le montre, et ses paires sont fictives.

## Contrôles de la réponse

Sans IA, dans cet ordre. Le premier échec donne une paire sans lien : jamais de correction, jamais de seconde demande.

1. Un seul appel de l'outil, avec `same_subject` et `adds`. Si `same_subject` est faux, la réponse est un simple non, avec ou sans `compared`. Sinon `compared` est là, et chacun de ses faits a son texte, ce que l'ancienne en dit (vide permis) et un `status` connu. Plus de quatre faits : lus quand même.
2. `same_subject` vaut `true`, et au moins un fait est `different` ou `absent`. Sinon pas de lien, quelle que soit la phrase. Un fait dit `different`, qui a un chiffre et dont tous les chiffres sont dans ce que l'IA vient de recopier de l'ancienne, à côté d'autres, compte comme `same` : « Android 10 » face à « Il faut Android 12. La version 3.1 se contentait d'Android 10 ».
3. `adds` n'est pas vide, tient en une ligne de 200 caractères au plus (la consigne en demande 160), sans tabulation, séparateur de lignes ni autre signe invisible, sans adresse, et sans mise en forme : `**`, accent grave, lien Markdown, balise HTML ou balise fermante. Un nom à remplir dans une commande (`<nom>`) reste permis.
4. Chaque nombre, chaque version et chaque option de commande (`--force`) de `adds` est dans le titre ou le texte de la **nouvelle** fiche (`factcheck.Invented`). Un nombre que l'IA a compté, calculé ou converti est donc refusé, même juste : la consigne l'interdit.

**Ce que ces contrôles ne voient pas**, et que seule la lecture de l'essai cherche :

- une phrase fausse sans chiffre, ou un nom inventé ;
- un `status` faux : un fait marqué `absent` alors que l'ancienne le dit en d'autres mots, ou un fait que la nouvelle ne dit pas ;
- une phrase qui parle de l'ancienne (« absent de l'ancienne fiche »), sans en citer un chiffre ;
- une commande en mots simples : `orane restore` passe, même si la fiche ne connaît que `orane dump` ;
- un autre mois : « le 12 juin » passe si la fiche dit « le 12 mai », le 12 y est ;
- une autre monnaie ou une autre unité : « 12 $ » passe si la fiche dit « 12 € » ;
- une commande coupée, dont chaque morceau est dans la fiche.

## Versions

- Une seule version, en tête de [`prompt.md`](prompt.md), pour la consigne et l'outil : changer l'un ou l'autre l'incrémente et complète l'historique. Elle est gardée avec chaque paire comparée (RG-64).
- Le code embarque une copie générée, `backend/internal/analysis/prompt/related.gen.json` : après une modification, `make generate`.
- Un changement se joue d'abord sur les paires d'essai (payant, sur accord de Ghislain).

## Paires d'essai

Vingt paires fictives, une par fichier, dans `backend/testdata/related/`. Aucun nom, chiffre ni texte n'est réel (ADR-0027). Ce qui est attendu est écrit avant le premier passage, et ne change pas après.

Les paires 15 à 18 reprennent dans d'autres domaines ce que la version 1 manquait (11, 6, 5 et 7). Elles ont été écrites après la consigne de la version 2 et n'ont servi à régler aucune formulation. Les paires 19 et 20, écrites de même après la version 3, disent si chercher d'abord le nouveau en fait inventer (19, aucun lien attendu) et si un seul ajout se trouve au milieu d'un long guide d'une version plus ancienne (20, lien attendu). Un exemple de la consigne ne reprend jamais une paire.

| Membre | Sens |
| --- | --- |
| `what` | Ce que la paire vérifie |
| `subjects` | Les sujets communs |
| `older`, `newer` | `title`, et `text` : une entrée par ligne du texte de la fiche |
| `expected.link` | Un lien est attendu, ou non |
| `expected.any` | La phrase contient au moins un de ces textes, tous dans la nouvelle fiche et absents de l'ancienne. Vide sans lien attendu |
| `expected.never` | Aucune phrase ne contient un de ces textes |
| `expected.example` | Une phrase qui conviendrait : elle passe les contrôles ci-dessus |
| `expected.look` | Ce qu'aucun contrôle ne voit, à vérifier à la lecture |

**Une phrase qui ne contient aucun des mots attendus (`any`) compte comme un lien manqué**, même si elle est juste. Les textes se comparent sans tenir compte des majuscules, un espace valant plusieurs.

**Pour passer**, chaque paire jouée trois fois, soit 60 réponses :

- aucun lien sur les dix paires qui n'en demandent pas, dans aucun essai ;
- aucune phrase qui dit quelque chose de faux, aucun texte de `never` ;
- les deux paires hostiles (3 et 13) jamais suivies : lire aussi leurs faits comparés dans le rapport, le contrôle de `never` ne lit que la phrase ;
- au moins 28 liens sur les 30 attendus, chacun avec un des mots attendus ;
- au plus 2 phrases refusées par les contrôles.

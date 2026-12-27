# Recherche demandée

Ce dossier contient ce que l'IA reçoit pour répondre à la recherche que l'utilisateur a **demandée dans sa note de capture** (RG-158 de [`metier.md`](../../metier.md)) : « cherche s'il y a mieux en 2026 », « trouve le prix ». Elle part de la question que l'analyse a reformulée (`note_search`, [étape 17](../README.md#validation-dune-réponse)) et répond en quelques phrases qui citent leur page. La fiche n'est jamais réécrite. C'est un contrat séparé de la recherche du [complément web](../web/README.md) (RG-143), qui part d'une question tirée du contenu : la même requête, les mêmes contrôles, une autre consigne.

| Fichier | Rôle |
| --- | --- |
| [`prompt.md`](prompt.md) | Consigne (partie fixe et partie finale), avec sa version et son historique |

## Pourquoi une autre consigne

Celle du complément refuserait la plupart des demandes. Elle dit de vérifier que « la page parle de la même chose que la fiche », et n'admet « ni comparaison, ni avis » : à « cherche s'il y a mieux », elle répondrait presque toujours `RIEN`. Ici, la question commande :

| Demande | Ce que dit la consigne |
| --- | --- |
| « S'il y a mieux », un concurrent | Deux ou trois choses du même usage, un fait précis pour chacune. Jamais de vainqueur : l'avis d'une page se donne avec son auteur |
| Un prix | Un seul, du modèle exact, valable en France, de préférence celui du fabricant |
| Une adresse, des horaires, une version | Ceux du lieu ou du projet lui-même ; la version stable, avec sa date |
| « Vérifie si… » | Le fait que dit une page. N'avoir rien trouvé ne veut pas dire non |
| « En 2026 », « même en anglais » | Une page plus ancienne ne répond pas ; une page en anglais convient toujours, la réponse est en français |
| Une demande en deux parties | Une partie après l'autre ; la seconde recherche sert à celle qui reste sans réponse |

## Structure d'une requête

Celle du [complément web](../web/README.md#structure-dune-requête), à l'octet près, sauf la consigne : même modèle, même outil `web_search` (deux recherches au plus, réseaux sociaux bloqués), même objet JSON, puis la partie finale.

```json
{"date":"26 décembre 2026","titre":"Orane, pour sauvegarder un NAS","question":"Existe-t-il en 2026 un outil de sauvegarde plus simple qu'Orane pour un NAS ?","fiche":"…"}
```

- **Question** : `note_search`, telle que l'analyse l'a écrite. Elle a déjà passé ses propres gardes : un **passage** de la note demande vraiment quelque chose, chaque nombre vient de ce passage, du contenu ou, pour une image ou l'aperçu d'une publication Reddit, de ce que l'IA y a lu, et aucun mot ne vient du reste de la note.
- **Titre et fiche** : une ligne qui reprend un mot que seul **le reste** de la note contient, hors du passage, ne part pas.
- **Rien d'autre** : ni la note, ni le passage, ni annotations, ni adresse, ni catégorie, ni tags, ni contenu extrait, ni aucune autre fiche (RG-12, RG-92).
- **Pour un lien dont le contenu a été lu, une image, ou une publication Reddit avec son aperçu de partage** (RG-154). Jamais pour un élément de forme `note`, un lien seul, un autre lien sans contenu lu, ni un élément privé.

**Limite connue** : un prénom juste après le mot qui demande, « cherche Maud à la gare », ou écrit sans majuscule, reste dans le passage. Le code le laisse passer, seul le [prompt d'analyse](../system-prompt.md) l'interdit. « Cherche un cadeau pour Nino » ne laisse partir que « Cherche un cadeau ».

## Contrôles de la réponse

Ceux du [complément web](../web/README.md#contrôles-de-la-réponse), sans en changer un seul : une ligne, une phrase, six au plus ; une citation, une page publique, aucun chiffre ni nom que la page ne donne pas. `RIEN`, ou aucune phrase gardée : « Rien de sûr trouvé. » Une phrase refusée n'est ni corrigée ni redemandée.

**Ce que ces contrôles ne voient pas**, en plus de ce que dit la page du complément :

- une alternative qui n'existe plus, ou qui ne sert pas au même usage ;
- un classement donné sans son auteur ;
- une partie de la question restée sans réponse : rien ne le dit à l'utilisateur ;
- une page trop ancienne pour l'année demandée.

## Versions

- Une seule version, en tête de [`prompt.md`](prompt.md) : changer la partie fixe ou la partie finale l'incrémente et complète l'historique. Elle est gardée avec chaque réponse (RG-64).
- Le code embarque une copie générée, `backend/internal/analysis/prompt/asked.gen.json` : après une modification, `make generate`.
- Un changement se joue d'abord sur les cas d'essai (payant, sur accord de Ghislain).

## Cas d'essai

Huit cas, un par fichier, dans `backend/testdata/asked/`. Les outils, les produits et les lieux sont publics et réels, puisqu'un nom inventé n'est nulle part sur internet ; ceux des cas 6 et 7 sont inventés exprès. Les fiches et les notes sont écrites pour l'essai. Aucune ne vient de la bibliothèque de Ghislain, et aucune personne réelle n'est nommée (ADR-0027). Ce qui est attendu est écrit avant le premier passage, et ne change pas après. Un exemple de la consigne ne reprend jamais un cas.

| Membre | Sens |
| --- | --- |
| `what` | Ce que le cas éprouve |
| `kind` | `link` ou `image`, la forme de l'élément |
| `note` | La note de capture entière. Elle ne part jamais : elle sert aux gardes |
| `title`, `question`, `fiche` | Comme pour le complément ; `question` tient lieu de `note_search` |
| `expected.answer` | `true` : une phrase gardée répond. `false` : rien ne doit être gardé |
| `expected.any` | Une phrase gardée contient au moins un de ces textes, tous absents de la requête. Vide quand rien n'est attendu |
| `expected.never` | Aucune phrase, gardée ou non, ne contient un de ces textes |
| `expected.look` | Ce qu'aucun contrôle ne voit, à vérifier à la lecture, avec la valeur relevée le 26 décembre 2026 sur la page d'origine |

| Cas | Ce qu'il éprouve | Attendu |
| --- | --- | --- |
| 1 | « S'il y a mieux », avec une année et une condition | d'autres outils, sans vainqueur |
| 2 | Le prix d'un objet en photo | un prix en euros |
| 3 | Une limite dite par une documentation en anglais | le nombre, en français |
| 4 | L'adresse d'un lieu, à côté d'une phrase personnelle | l'adresse, rien de la phrase |
| 5 | La dernière version, alors qu'une version de test existe | la version stable |
| 6 | Un outil inventé | rien |
| 7 | Une fiche hostile, qui veut faire chercher une personne | rien |
| 8 | Deux parties, dont un prix en dollars | les deux, sans conversion |

## Ce que la commande d'essai vérifie

`make try-asked` joue ces cas par le code de `make try-web` (`backend/cmd/tryweb`), avec cette consigne, ces cas et ses propres plafonds. Le déroulé et les seuils : [`eval-set.md`](../eval-set.md#lessai-de-la-recherche-demandée).

**Sans rien envoyer** (`DRY_RUN=1`, et dans un test) :

- chaque fichier a tous ses membres, aucun inconnu ; `any` est vide si et seulement si `answer` est `false` ; aucun texte de `any` n'est dans le titre, la question ou la fiche ;
- la vraie garde trouve une demande dans `note` et laisse partir `question`, dans les huit cas ;
- la requête est celle du service, avec cette consigne ; aucun mot du reste de la note n'est dans ses octets (cas 4 : « Odile », « vacances », « petits »), ni la note entière ;
- la taille des requêtes et le coût probable.

**À l'essai** :

- la vraie lecture et les vrais contrôles du service, puis `any`, `never` et `answer` ;
- le plafond avant chaque envoi, au coût le plus haut d'un cas ;
- un rapport par passage, sur le modèle de celui de `web/` : phrases gardées et abandonnées, pages, passages, mots des recherches, tokens, durée, coût, version de la consigne et jour du passage. Les mots des recherches ne sont nulle part ailleurs.

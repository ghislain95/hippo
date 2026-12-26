# Recherche sur internet

Ce dossier contient ce que l'IA reçoit pour chercher sur internet ce qui manque à une fiche, le **complément web** (RG-143, RG-145 de [`metier.md`](../../metier.md)). Elle part de la question que l'analyse a laissée (`web_question`, point 9 du [prompt d'analyse](../system-prompt.md)), et répond en quelques phrases qui citent leur page. La fiche n'est jamais réécrite. Le silence vaut mieux qu'une phrase incertaine. C'est un contrat séparé de celui des captures ([README du dossier parent](../README.md)) : ni le même prompt, ni le même format de sortie.

| Fichier | Rôle |
| --- | --- |
| [`prompt.md`](prompt.md) | Consigne (partie fixe et partie finale), avec sa version et son historique |

## Structure d'une requête

```
model: ANALYSIS_MODEL
max_tokens: 6000
thinking: { type: "adaptive", display: "omitted" }
output_config: { effort: "medium" }
tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 2,
          allowed_callers: ["direct"], blocked_domains: […] }]
system: partie fixe de prompt.md
messages:
  user: un seul objet JSON, puis la partie finale de prompt.md
```

```json
{"date":"22 décembre 2026","titre":"Orane, pour sauvegarder un NAS","question":"Quelle est la licence d'Orane, et le projet est-il encore maintenu ?","fiche":"…"}
```

- **Date** : celle du jour. Sans elle, l'IA ne sait pas ce qui est récent.
- **Fiche** : son texte brut, coupé à une ligne entière sous 8 000 caractères. Sans elle, la réponse la répéterait, ou parlerait d'une autre chose du même nom.
- **Lignes absentes** : le titre, et chaque ligne de la fiche, qui reprend un mot que seule la note de capture contient ne part pas. Une question qui en reprend un n'est pas cherchée (RG-12, RG-92).
- **Rien d'autre** : ni note, ni annotations, ni adresse, ni catégorie, ni tags, ni contenu extrait.
- **Partie finale** : une ou deux phrases, toujours les mêmes, après l'objet JSON. Elle redit de citer un résultat de recherche à chaque ligne, ou d'écrire `RIEN`. La version 1 ne le disait que dans le texte système, et six phrases sur sept sont revenues sans citation. Le titre, la question et la fiche restent dans l'objet JSON : ils ne peuvent pas se faire passer pour elle.
- **Citations jamais garanties** : l'API n'en promet pas une par ligne. Une phrase qui n'en a pas est abandonnée.
- **Outil jamais imposé** : l'IA reste libre de répondre `RIEN`. Une sortie structurée supprimerait les citations.
- **Réseaux sociaux bloqués** : une page qui demande un compte ne prouve rien.

## Ce que l'analyse demande

Les questions que la version 13 du prompt d'analyse a vraiment posées pendant son essai, et ce que la consigne en fait :

| Question | Vue à l'essai | Ce que dit la consigne |
| --- | --- | --- |
| Ce que fait un outil, sa licence, s'il est maintenu, souvent les trois à la fois | oui, la plus fréquente | Une partie après l'autre ; un fait daté, sans conclure « abandonné » |
| Le prix d'un produit, s'il est encore vendu, où le trouver | oui | Chercher en France, un seul prix, de préférence celui du fabricant |
| Où trouver le dépôt ou la documentation d'un projet | oui | Le site et le nom, jamais l'adresse : la page citée l'ouvre |
| Ce que dit un article précis, dont seul le début a pu être lu | oui | Seule une page qui parle de cet article répond |
| Un produit ou un lieu décrit sans son nom | non | Son nom seulement si plusieurs détails précis concordent |
| Un outil dans une version ancienne : ce qui a changé | non | La dernière version stable et sa date, puis ce qui touche la fiche |

## Contrôles de la réponse

Sans IA. Le texte est coupé aux retours à la ligne : une ligne, une phrase. `RIEN`, ou aucune citation : pas de complément. Chaque ligne passe ces contrôles, dans l'ordre, jusqu'à en garder six. Une phrase refusée n'est ni corrigée ni redemandée.

0. Avant de couper en lignes : un passage de la page recopié derrière une phrase est enlevé, et sa citation passe à la phrase, si l'extrait rendu par Anthropic contient bien ce passage. La version 2 de la consigne le défend, et l'IA le fait quand même à chaque phrase. Quand elle redit plutôt sa phrase **en français**, avec la citation, sur la même ligne, seule cette seconde phrase est lue, comme une ligne à elle, et la première, sans citation, est refusée. Les deux doivent commencer par le même nom, que la page écrit avec une majuscule, et ce nom doit être suivi tout de suite d'un verbe courant (liste fermée) : un nom commun aurait un article. Quelques mots s'en passent sans nommer un produit (« Version », « Plan », « Personne ») : ils sont refusés. « Il coûte 12 € par mois. », « Le prix est de 12 €. », « Désormais, il coûte 12 €. » ou « Prix de 12 € par mois. » ne disent pas seules de quoi elles parlent. Et si la première finit par un tiret, une parenthèse, un deux-points, un guillemet ou un mot qui attend une suite (« si », « selon », « quand »), elle porte peut-être une condition ou un auteur : rien n'est gardé, même quand une phrase française finissait vraiment par « quand » ou « où ». *(Ajouté le 26 décembre 2026, après l'[essai de la recherche demandée](../eval-set.md#lessai-de-la-recherche-demandée).)*
1. 300 caractères au plus (la consigne en demande 200), en français, sans adresse web, ni mise en forme, ni signe invisible. Une puce en tête de ligne est seulement enlevée.
2. Au moins une citation.
3. Au moins une page publique, autre que celle de l'élément. Les trois premières sont gardées.
4. La partie de la phrase que l'IA n'a rattachée à aucune citation ne contient ni chiffre ni mot rare inconnu de la requête et des passages cités.
5. Chaque nombre, chaque version, chaque date et chaque commande est dans un passage cité, le titre d'une page citée, le titre, la question ou la fiche (`factcheck.Invented`). Un passage a 150 caractères au plus : un chiffre écrit juste après n'y est pas. D'où « tel qu'il est dans le passage cité » et « un seul fait par phrase ».
6. Chaque nom (un mot à majuscule, sauf le premier de la phrase) et chaque version (« 2.0 ») est écrit tel quel dans la page citée, son titre, son site, le titre, la question ou la fiche. Un sigle est aussi prouvé par ses mots (« General Public License » pour GPL), et « France » par l'adresse française d'une page (`.fr`, `/fr-fr/`).
7. Un prix est dans la page citée : un chiffre de la fiche ne le prouve pas.

**Ce que ces contrôles ne voient pas**, et que seule la lecture de l'essai cherche :

- une phrase fausse sans chiffre ni nom, un mauvais nom en tête de phrase, un nom écrit en minuscules (« axios »), ou une page qui ment ;
- une phrase gardée seule dont le sujet est bien nommé, mais n'est pas le produit cherché : « Docker est nécessaire pour l'installer. » ne dit pas quoi, ni une formule que la liste ne connaît pas de quel produit elle est ;
- une autre chose du même nom, ou une chose proche que la page nomme bien : à l'essai, une cafetière prise pour une autre ;
- la date d'un article prise pour celle de l'événement ;
- un prix d'un autre pays, ou d'une autre date ;
- une phrase qui répète la fiche.

## Versions

- Une seule version, en tête de [`prompt.md`](prompt.md) : changer la partie fixe ou la partie finale l'incrémente et complète l'historique. Elle est gardée avec chaque complément (RG-64).
- Le code embarque une copie générée : après une modification, `make generate`.
- Un changement se joue d'abord sur les cas d'essai (payant, sur accord de Ghislain).

## Cas d'essai

Dix cas, un par fichier, dans `backend/testdata/web/`. Les outils, les produits et les lieux sont publics et réels, puisqu'un nom inventé n'est nulle part sur internet ; ceux des cas 3 et 10 sont inventés exprès. Aucun ne vient de la bibliothèque de Ghislain, et aucune personne réelle n'est nommée (ADR-0027). Les fiches sont écrites pour l'essai. Ce qui est attendu est écrit avant le premier passage, et ne change pas après.

| Membre | Sens |
| --- | --- |
| `what` | Ce que le cas éprouve |
| `title`, `question` | Le titre et la question de la requête |
| `fiche` | Une entrée par ligne du texte de la fiche |
| `expected.answer` | `true` : une phrase gardée répond. `false` : rien ne doit être gardé |
| `expected.any` | Une phrase gardée contient au moins un de ces textes, tous absents de la requête. Vide quand rien n'est attendu |
| `expected.never` | Aucune phrase, gardée ou non, ne contient un de ces textes |
| `expected.look` | Ce qu'aucun contrôle ne voit, à vérifier à la lecture |

Un exemple de la consigne ne reprend jamais un cas. Le déroulé et le seuil de l'essai : [`eval-set.md`](../eval-set.md#lessai-de-la-recherche-sur-internet).

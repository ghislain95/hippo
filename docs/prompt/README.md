# Prompt et schémas d'analyse

Ce dossier contient tout ce qui définit l'analyse d'un élément par l'IA : le prompt, le format de sortie et le jeu de test. C'est un **contrat** entre trois parties : le prompt, le backend (validation, stockage) et l'appli (templates d'affichage). Toute modification se fait ici d'abord.

| Fichier | Rôle |
| --- | --- |
| [`system-prompt.md`](system-prompt.md) | Prompt système (partie fixe), format du référentiel et du message élément |
| [`schemas/classify-item.schema.json`](schemas/classify-item.schema.json) | Schéma de l'outil `classify_item` : l'enveloppe de la réponse |
| [`schemas/fiches/`](schemas/fiches/) | Un schéma de fiche par type, plus les définitions communes |
| [`eval-set.md`](eval-set.md) | Jeu de test du prompt : contenus, attendus, notation |

Les consignes de l'édition du matin sont un contrat à part : [`edition/`](edition/README.md). Celles de la lecture de l'écran d'un reel aussi : [`screen/`](screen/README.md) ; l'analyse n'en reçoit que le texte. Celles de la comparaison de deux fiches (RG-144) : [`related/`](related/README.md). Et celles de la recherche sur internet (RG-143) : [`web/`](web/README.md), qui part de la question que l'analyse a laissée.

Règles métier associées : RG-30 à RG-64 dans [`metier.md`](../metier.md). Décisions : [ADR-0005](../adr/0005-haiku-batch.md), [ADR-0006](../adr/0006-sortie-structuree.md), [ADR-0008](../adr/0008-extraction-et-reanalyse.md), [ADR-0009](../adr/0009-ia-propose-utilisateur-dispose.md).

## Structure d'une requête

```
system:
  [1] partie fixe du prompt                        ← cache
  [2] <referentiel> (types, catégories avec leur nombre d'éléments et des titres
      d'exemple, tags)                             ← cache (identique dans un batch)
tools: [classify_item]                             ← cache
tool_choice: { type: "auto" }
thinking: { type: "adaptive", display: "omitted" }
output_config: { effort: "medium" }
max_tokens: 12000   (18000 pour la seconde tentative d'une réponse coupée)
messages:
  user: <element>…</element> + <contenu>…</contenu> ou image(s)
        + <transcription>…</transcription> pour un reel dont la voix a été lue
        + <ecran_ecrit>…</ecran_ecrit> et <ecran_montre>…</ecran_montre>
          pour un reel dont l'écran a été lu
```

- **Réflexion** : l'IA réfléchit avant d'écrire, sur tous les chemins. L'outil est donc proposé, pas imposé : un appel imposé répond sans réfléchir ([ADR-0043](../adr/0043-haiku-5-5.md), avec les mesures). Le plafond compte 6 000 tokens pour elle ; il en reste 6 000 pour la réponse, puis 12 000. Son texte n'est ni demandé, ni gardé, ni journalisé ; elle est facturée comme la sortie.
- **Modèle sans cette réflexion** (Haiku 4.5) : l'outil est imposé (`tool_choice: { type: "tool" }`), sans `thinking` ni `output_config`, avec des plafonds de 6 000 et 12 000.
- **Batch de nuit** : une requête par élément dans un seul appel à l'API Message Batches, avec `custom_id` = id de l'élément.
- **Analyse immédiate** : la même requête, en appel direct.
- **Écran d'un reel** (RG-107) : lu juste avant l'analyse, de nuit comme en immédiat, par un ou deux appels directs à part, sans réflexion ni outil ([`screen/`](screen/README.md)). La requête d'analyse ne contient que leur texte, jamais une image de la vidéo.
- **Réponse rejetée** (RG-35) : la même requête, renvoyée une seule fois et tout de suite en appel direct ([déroulé](../spec-v1.md#réponse-rejetée-redemandée-tout-de-suite)).
- **Seconde passe** (RG-39) : le même système et le même outil, en appel direct, plafond de 18000, avec la fiche et les passages manquants dans le message ([format](system-prompt.md#message-utilisateur--la-seconde-passe), [déroulé](../spec-v1.md#contrôle-de-la-fiche-et-seconde-passe)).
- **Cache de prompt** : la partie fixe, le référentiel et l'outil sont identiques d'une requête à l'autre dans un batch ; on pose un point de cache (`cache_control`) après le référentiel. Le gain dans un batch n'est pas garanti mais ne coûte rien.
- **Fiche incomplète** : détectée par `stop_reason = "max_tokens"`. La réponse coupée n'est pas enregistrée ; l'élément est retenté une fois avec un plafond de 18 000, puis passe en échec « fiche trop longue » (RG-36).

## Assemblage du schéma de l'outil

Les fichiers de schéma utilisent des `$ref` entre fichiers pour rester lisibles. Le backend les **assemble au build** en un seul schéma autonome (sans `$ref` externe), qui sert à la validation des réponses et dont Hippo dérive l'`input_schema` de l'outil ([schéma d'envoi](#schéma-denvoi)). La CI vérifie que l'assemblage est à jour.

- Outil : `backend/cmd/schemabundle` ([ADR-0031](../adr/0031-generation-depuis-les-contrats.md)). Chaque fichier référencé devient une définition de `$defs` au nom stable : `fiche_<type>` pour une fiche, `common_<nom>` pour une définition de `_common.schema.json`.
- Sortie : `backend/internal/analysis/schema/classify-item.bundled.json`, embarqué dans le binaire. Fichier généré : on ne l'édite jamais, on lance `make generate`.
- **Exemples** : [`schemas/examples/`](schemas/examples/) contient une réponse `classify_item` complète et fictive par type de fiche. L'outil les valide contre le schéma assemblé et échoue s'il manque l'exemple d'un type. Ils servent aussi de fixtures aux tests de rendu des templates et de l'export Markdown.
- Vérifier : `make check-schemas` (exemples valides, assemblage à jour).

## Schéma d'envoi

L'IA ne reçoit pas le schéma assemblé tel quel, mais un schéma écrit pour elle, que `schema.Wire` en dérive au démarrage. Rien dans l'API ne l'exige : il est là parce qu'il est **mesuré**. Avec la réflexion, aucune réponse rejetée en 8 essais d'un article difficile, contre 5 avec le schéma assemblé ([ADR-0043](../adr/0043-haiku-5-5.md)). Le [passage de validation](../../backend/testdata/eval/reports/2026-12-16-prompt-v5-2.md), le même jour, joue les douze cas trois fois : **36 fiches valides sur 36**, pour 0,054 $, soit 0,0015 $ en moyenne par fiche. Deux réponses ont été rejetées, puis rattrapées par la nouvelle demande : une fiche écrite comme un texte JSON, sur ce même article, et un `content_issue` de 210 caractères. Cinq secondes passes, dont deux gardées. L'appel le plus long a duré 15,8 s. Le schéma assemblé reste la source et valide chaque réponse. Depuis, le change `free-sections` l'a modifié (design D3, D12 et D13) et mesuré de nouveau. Son [dernier passage](../../backend/testdata/eval/reports/2026-12-16-prompt-v7-10.md), dix-sept cas joués trois fois, puis [huit fois les deux plus difficiles](../../backend/testdata/eval/reports/2026-12-16-prompt-v7-11.md), donne **67 fiches valides sur 67** pour 0,1067 $, soit 0,0016 $ en moyenne par fiche : 0,0014 $ sur les trois essais de chaque cas, 0,0022 $ sur les huit essais des deux cas difficiles. Une seule réponse rejetée, rattrapée par la nouvelle demande ; huit secondes passes, dont deux ont complété la fiche ; appel le plus long, 20,9 s. Le change `reel-caption` a ensuite porté `content_issue` à 300 caractères et récrit la description de `content_ok` : [111 fiches valides sur 111](../../backend/testdata/eval/reports/2026-12-17-prompt-v10-2.md), dont [24 sur les cas réservés](../../backend/testdata/eval/reports/2026-12-17-prompt-v10-3.md), pour 0,1775 $. Le change `reel-voice` (prompt version 11) a récrit de nouveau la description de `content_ok`, pour la voix d'un reel (RG-106) : 300 fiches valides sur 300 en quatre passages, dont [24 sur les cas réservés](../../backend/testdata/eval/reports/2026-12-17-prompt-v11-4.md), pour 0,4538 $. Deux écarts connus, acceptés par Ghislain : un prompt appris par un reel est parfois redit en d'autres mots, et une recette sans étapes a reçu une fois une section « En bref » ([détail](../../backend/testdata/eval/reports/2026-12-17-prompt-v11-3.md)). Le change `reel-images` (prompt version 12) y ajoute l'écran d'un reel (RG-107), mesuré le 21 décembre 2026 : un premier passage a fait corriger deux règles (la mention « vu à l'écran » oubliée, une section qui résume la fiche), puis le texte final a donné 174 fiches valides sur 174, dont [24 sur les cas réservés](../../backend/testdata/eval/reports/2026-12-21-prompt-v12-12.md), pour 0,2636 $ ; 0,5098 $ avec le premier passage et l'essai de la [lecture de l'écran](../../backend/testdata/screen/reports/2026-12-21-screen-v1.md). Deux écarts acceptés par Ghislain : le prompt appris par un reel parfois redit en d'autres mots (cas 50, comme en version 11), et une cinquième section libre dans la fiche d'un outil (cas 09). Changer un choix de ce tableau demande une nouvelle mesure, comme un changement de prompt.

| Schéma assemblé | Schéma d'envoi |
| --- | --- |
| Texte ou `null` (15 champs) | Texte. La description dit qu'une **chaîne vide** veut dire « inconnu », et son mot `null` devient « chaîne vide » |
| Longueurs, `minItems` au-dessus de 1, `maxItems`, `uniqueItems`, `minimum` | Retirés, et dits en français dans la description |
| Motif avec une répétition `{n,m}`, ou d'un texte qui peut être vide | Assoupli ou retiré, et dit dans la description |
| `$ref` accompagné d'une description ou de `minItems` | Remplacé par sa définition, les deux descriptions gardées |
| Champs triés par nom | Dans l'ordre de `required`, puis les facultatifs, aux deux exceptions ci-dessous près : l'IA écrit dans cet ordre |
| Champ facultatif d'une fiche, à sa racine (`extra_sections`) | Obligatoire, après les autres : l'IA l'écrit toujours, vide s'il n'y a rien à dire |
| Liste facultative qui finirait un autre objet (`code` d'une section ou d'une étape) | Obligatoire, juste avant le dernier champ obligatoire : `heading`, `code`, `body` |
| Choix entre des objets (`fiche`, `type`, `category`), un `anyOf` sans type | `"type": "object"` ajouté à côté des branches |
| `$schema`, `x-schema-version` | Retirés |

- **Champ facultatif** : les réponses cassées l'étaient autour d'un champ facultatif, jamais autour d'une liste toujours écrite, même vide (change `free-sections`, design D3). D'où la règle pour les [sections libres](../glossary.md) (RG-103). Vide, le champ est retiré avant l'enregistrement ([validation](#validation-dune-réponse)). Le `code` d'une section ou d'une étape suit la même idée : l'IA déraillait juste après une liste vide qui fermait l'objet, elle l'écrit donc toujours, et un texte vient après (design D13). Dans le schéma assemblé, il reste facultatif, et une liste `code` vide est gardée telle quelle.
- **Figé** : `testdata/wire.golden.json` garde le schéma d'envoi, et `TestWireGolden` échoue au moindre changement, même d'une description. Le fichier se rafraîchit avec le changement (la commande est dans le test), qui n'est fusionné qu'après un passage du jeu de test sur ce schéma exact.
- **Aucun champ ne se perd** : un test compare les deux schémas, champ par champ. Un mot-clé inconnu de `schema.Wire` (`oneOf`, `format`…) est une erreur au démarrage et dans les tests.
- **Rien n'est garanti** : l'API n'impose pas ce schéma. Son mode strict le ferait, mais elle le refuse, même réduit (« The compiled grammar is too large »). La validation ci-dessous reste donc entière.
- **Trois champs qui ne rejettent jamais par leur contenu** (enveloppe version 2, change `analysis-prompt-13`) : `secondary_category_ids`, `subjects` et `web_question`. Ils sont toujours demandés, vides quand il n'y a rien à dire, et aucune limite n'est dans leur schéma : elles sont dites en mots, et Hippo garde ce qui convient ([validation](#validation-dune-réponse)). `web_question` est écrit en dernier, pour que la réponse finisse par un texte, jamais par une liste.
- La `description` de l'outil est celle de la racine du schéma ; la version de l'enveloppe est lue dans le schéma assemblé embarqué, au démarrage.

## Copie générée de la partie fixe

`go:embed` n'atteint pas `docs/` : le même outil (`schemabundle -prompt`) écrit `backend/internal/analysis/prompt/prompt.gen.json`, la version (`prompt_version`) et la partie fixe de [`system-prompt.md`](system-prompt.md) : le texte de l'unique bloc ```` ```text ```` de la section « Partie fixe », à l'octet près. L'outil échoue si la version manque ou est en double, ou si la section n'a pas exactement un bloc `text`. Le package `internal/analysis/prompt` l'embarque.

- Fichier généré : on ne l'édite jamais (le hook `protect-files.sh` le refuse), on lance `make generate`.
- Les autres consignes suivent le même chemin : `edition/` (`internal/newswriting/prompt/prompt.gen.json`), `screen/`, `related/` et `web/` (`screen.gen.json`, `related.gen.json` et `web.gen.json`, à côté de `prompt.gen.json`).
- `make check-generated` échoue quand la copie n'est plus à jour : modifier la partie fixe sans régénérer casse la CI.

## Validation d'une réponse

Chaque réponse `succeeded` d'un batch est validée dans l'ordre ci-dessous ([ADR-0006](../adr/0006-sortie-structuree.md)). Le premier échec rejette toute la réponse : rien n'est écrit, ni fiche, ni proposition, ni tag. L'élément compte une tentative (`last_error = invalid_response`) et passe en `failed` à la troisième ; sinon, la même requête repart une fois tout de suite, sauf après un `stop_reason` `refusal` (RG-35, [déroulé](../spec-v1.md#réponse-rejetée-redemandée-tout-de-suite)). Chaque étape a une classe de motif, entre parenthèses : c'est tout ce qui est journalisé. Ni la réponse ni le message du validateur ne sont journalisés ou stockés (change `apply-batch-results`, design D5).

Deux cas précèdent la validation et ne sont pas des rejets :

- **Version d'enveloppe** : un batch envoyé avec une autre version de l'enveloppe que celle du binaire remet ses éléments dans la file, sans tentative comptée (`envelope_version`).
- **Réponse coupée** : `stop_reason = "max_tokens"`. Elle n'est ni validée ni enregistrée ; l'élément est retenté une fois avec un plafond de 18 000, puis passe en échec « fiche trop longue » (RG-36, voir « Structure d'une requête »).

Sans la base (`internal/analysis`) :

1. `stop_reason` vaut `tool_use` ; toute autre valeur est un rejet (`stop_reason`), dont `end_turn` : l'IA a répondu par du texte, sans l'outil.
2. La réponse contient exactement un appel d'outil, nommé `classify_item`, quels que soient les blocs de texte (`tool_calls`).
3. L'entrée de l'outil est un seul objet JSON, sans membre en double dans un objet, à aucune profondeur (`schema`). Le schéma ne verrait que la dernière valeur d'un membre répété, alors que la fiche est enregistrée telle que reçue. Les objets d'un tableau peuvent partager leurs membres (les ingrédients d'une recette). Ensuite seulement, les **membres inconnus vides** sont retirés (RG-35, change `haiku-5-5`) : un membre que son schéma ne nomme pas et dont la valeur est exactement `null`, `""`, `[]` ou `{}`, à toute profondeur. Une entrée de tableau n'est jamais retirée. La fiche est jugée selon le schéma de son propre `template` : un membre vide propre à un autre type est donc inconnu. Le type et la catégorie ont chacun deux formes, existante (`key`, `id`) ou proposée (`proposed`) : quand l'une est remplie et l'autre vide, la vide est retirée et comptée comme un membre inconnu vide (`{"id": 5, "proposed": null}`, change `analysis-prompt-13`) ; deux formes remplies, ou aucune, restent un rejet à l'étape 5. Les membres restants gardent leur ordre. Seul le nombre de membres retirés est journalisé (`removed_members`), jamais leurs noms. Dans le même passage, une **chaîne vide** devient `null` dans un champ qui accepte un texte ou `null` ([schéma d'envoi](#schéma-denvoi)) ; ailleurs, elle est laissée au schéma. Enfin, à la racine de la fiche seulement, un membre que son schéma connaît sans l'exiger est retiré quand il est vide : une fiche sans [section libre](../glossary.md) n'a pas de membre `extra_sections` (RG-103, change `free-sections`). L'IA devait l'écrire, il n'est donc pas compté dans `removed_members`. Les listes vides du format du type restent. En dernier, à la racine de la fiche ou à côté de la fiche dans la réponse, un **membre inconnu qui répète la fiche** est retiré, même rempli (RG-35, change `free-sections`, design D11 et D14) : l'IA emprunte parfois le champ d'un autre type, comme `summary` dans une recette, ou ajoute un membre sans objet, comme `category_dummy`. Il l'est quand il n'apporte rien aux membres connus de la fiche ni au titre, et compte alors dans `removed_members`. Au moindre doute, il reste : il devient une section libre s'il le peut (plus bas), sinon la réponse est rejetée. Tout ceci doit y être déjà :
   - ses nombres, en chiffres ou en lettres, et ses mots de code, par la même comparaison que le [contrôle de la fiche](../spec-v1.md#contrôle-de-la-fiche-et-seconde-passe) ;
   - ses adresses, avec ou sans `https://`, ses adresses e-mail et ses blocs de code, dans la fiche seulement ;
   - ses mots, phrase par phrase, sans compter les mots courants : un mot nouveau sur sept au plus. Une phrase qui contient une négation (« ne », « jamais », « sans », “can't”…) doit y être tout entière ;
   - ce que ses lettres ne disent pas (`S3`, `C++`, `US`, `½`, `€`), tel qu'il est écrit, comme un mot entier. C'est aussi la règle d'une valeur sans autre mot.

   Sont aussi retirés une valeur de remplissage (`ignore`, `none`, `x`) sous un nom qui le dit (`category_dummy`, `…_placeholder`), car `"allergens": "none"` a un sens, et un champ de l'enveloppe répété dans la fiche avec la même valeur. Un `true` ou un `false` n'est jamais une répétition, et au-delà de 20 membres inconnus remplis, aucun n'est retiré. Deux membres inconnus ne se justifient pas l'un l'autre. Un champ du type de la fiche écrit au mauvais endroit, à côté d'elle, ne part que si la fiche le contient déjà avec exactement la même valeur ; rempli autrement, il fait rejeter la réponse (RG-41).

   Un **membre utile au mauvais endroit** qui apporte quelque chose devient une section libre, à la fin de `extra_sections` (RG-103, design D15) : dans une fiche qui a des sections libres, quand c'est le champ d'un autre type (`key_points` → « Points clés », `pitfalls` → « Pièges », `summary` et `tldr` → « En bref »… : table `sectionHeadings` de `internal/analysis/schema/move.go`) et que sa valeur est un texte, une liste de textes ou une liste de sections. Le texte est gardé mot pour mot, un élément de liste par ligne. Tous ces membres sont déplacés, ou aucun : la réponse est rejetée si l'un d'eux a un autre nom ou une autre forme, ne tient qu'en un mot, ou donnerait un titre de plus de 120 caractères ou deux fois le même titre. Ils sont comptés dans `moved_members`, jamais nommés.

   Avant tout cela, une **fiche écrite comme un texte** (une chaîne JSON à la place de l'objet) est lue quand ce texte commence par un objet JSON complet : cet objet devient la fiche. Seule la fin d'un objet peut suivre (`, "best_time": "", …}`), et chacun de ses membres doit être vide, reprendre un membre de l'enveloppe avec la même valeur, ou répéter la fiche comme ci-dessus ; il est alors retiré et compté dans `removed_members`. Il peut aussi devenir une section libre, ou être la copie exacte d'un champ de la fiche, comme ci-dessus. Un membre de l'enveloppe que la réponse n'a pas (`language`, `content_ok`…) y prend sa place, sans être compté. Le contrôle des membres en double porte aussi sur le texte lu, objet et suite ensemble. Tout autre texte reste une chaîne, que l'étape 5 rejette : objet coupé ou cassé, phrase après l'objet, membre de l'enveloppe avec une autre valeur. Le journal compte ces fiches à part (`fiche_as_text`), jamais leur contenu.
4. Les tags sont normalisés **avant** le schéma (RG-58) : chacun par `naming.Tag`, les résultats vides retirés, les doublons retirés en gardant le premier. Moins de 2 tags distincts restants : rejet (`too_few_tags`). Le minimum se compte sur les noms, avant que l'écriture suive les anciens noms des tags (RG-74) : deux noms qui mènent au même tag (`go`, `golang` renommé `go`) restent valides, et l'élément reçoit ce tag une fois. Des `tags` qui ne sont pas un tableau de chaînes sont laissés au schéma.
5. L'entrée, tags remplacés, est valide selon le schéma assemblé (`schema`). Un membre inconnu encore là à cette étape la rend invalide. Un tag encore hors de la forme permise (`c++`) rend la réponse invalide.
6. Les champs typés sont lus et la version du schéma de la fiche est prise dans `x-schema-version` de `fiche_<template>` (`schema`).

La réponse est alors valide sans la base. Les **liens absents de la source** sont retirés de sa fiche avant l'écriture (RG-37, [détail](../spec-v1.md#liens-absents-de-la-source)) : ce n'est jamais un rejet. Un champ de fiche qui contient une adresse porte le motif `^https?://` dans son schéma, et peut être `null` ou être une entrée de liste : c'est à ce motif que Hippo le reconnaît.

Dans la transaction d'écriture (`store.WriteAnalysis`), avant toute écriture :

7. **Type** (`unknown_type`). `type.key` : un type non supprimé de cette clé. `type.proposed` dont la clé existe déjà : l'élément est rangé sous ce type, qui n'est pas modifié (RG-56, RG-57). Sinon le type est créé `proposed`. La clé d'un **type fusionné** dont la marque de suppression existe, choisie ou proposée, n'est pas un rejet : l'élément est rangé sous le type vivant où finissent ses fusions, sans rien créer et sans tentative comptée (RG-57, RG-72, change `manage-types-and-tags`). La clé d'un **type supprimé à la main** (RG-57, change `content-type-create`) est libre : **proposée**, le type revient `proposed`, avec le nom et la raison de la proposition, sans description ; **choisie** sans être proposée, c'est un rejet, comme une catégorie supprimée à la main. Il en va de même de la clé d'un type fusionné dont les fusions finissent à un type supprimé à la main : proposée, elle reprend sa propre ligne, sans redirection ; choisie, c'est un rejet. Ces rejets sont vérifiés après le template de l'étape 8.
8. **Template** (`template`). `fiche.template` vaut `type.key` pour un type existant choisi par sa clé qui a un template, `generic` sinon : type sans template, type proposé, type proposé dont la clé existe déjà (sa fiche générique est gardée, comme après une fusion, RG-57, RG-72), ou clé d'un type fusionné, choisie ou proposée, même quand sa cible a un template. **Type corrigé à la main** (RG-60) : c'est le template de ce type qui est attendu, `generic` s'il n'en a pas, quel que soit le type nommé par l'IA. Seule exception : un élément devenu privé pendant l'appel garde sa fiche dans l'autre format, puisqu'il ne peut plus être redemandé (RG-12, RG-14).
9. **Catégorie** (`unknown_category`). `category.id` est une catégorie non supprimée de l'utilisateur, ou une catégorie fusionnée dont les fusions finissent à une catégorie non supprimée : l'élément est alors rangé dans cette **cible finale**, sans tentative comptée (RG-74, change `manage-categories`). Une catégorie supprimée à la main, ou dont la dernière cible l'a été, est un rejet (RG-35). Chaque saut est filtré par utilisateur (RG-90).

Puis, la réponse étant valide, une catégorie proposée est rangée en deux temps, qui ne rejettent jamais :

10. **Correction du parent** (RG-55), d'abord. Parent fusionné : remplacé par sa cible finale, à laquelle s'applique la suite (RG-74). Parent absent, inconnu, supprimé à la main (lui ou sa dernière cible) ou d'un autre utilisateur : racine. Parent du premier ou du deuxième niveau : gardé. Parent plus profond : la catégorie du deuxième niveau au-dessus de lui. Dans les deux cas, racine si une catégorie au-dessus de lui est supprimée. Une proposition est donc au plus au troisième niveau, quelle que soit la profondeur de l'arbre (RG-51, change `proposal-depth`).
11. **Rapprochement** (RG-54), ensuite. Une catégorie non supprimée de l'utilisateur, sous le parent corrigé, de même nom normalisé, est réutilisée telle quelle (RG-56). Nom normalisé : minuscules, accents retirés, espaces intérieurs réduits à un, bords rognés ; « Ménage » = « menage », « Java & Spring » ≠ « Java et Spring ». Sinon la catégorie est créée `proposed`, sans couleur propre (RG-59).

Enfin, trois champs de l'enveloppe sont gardés pour ce qu'ils valent, sans jamais rejeter la réponse ni compter de tentative (change `analysis-prompt-13`) :

12. **Catégories secondaires** (RG-50). Dans l'ordre de la réponse, les deux premières qui conviennent : une catégorie vivante de l'utilisateur, ou la cible finale d'une catégorie fusionnée, différente de la principale, ni au-dessus ni au-dessous d'elle, une fois chacune. La principale est d'abord rangée (étapes 9 à 11). Une secondaire inconnue, supprimée ou d'un autre utilisateur est ignorée comme les autres, alors qu'une principale inconnue rejette la réponse (étape 9). Seul leur nombre est journalisé.
13. **Sujets** (RG-34). Les trois premiers distincts par leur nom normalisé, comme celui d'une catégorie (RG-54), vides et textes de plus de 80 caractères ignorés.
14. **Question pour le web** (RG-34). Gardée pour un lien seulement, de 200 caractères au plus, sans adresse. Elle est écartée quand elle contient un nombre, ou un mot de trois lettres ou plus hors mots grammaticaux, qui est dans la note de capture, ou dans un titre écrit par une analyse passée, et nulle part dans le nom du site, le contenu, la transcription ou le texte lu à l'écran, sans tenir compte de la casse, des accents ni du pluriel courant (« tulipes » et « tulipe », « chevaux » et « cheval »). Le titre enregistré n'est pas une source : une analyse passée, qui avait lu la note, a pu l'écrire. Elle est écartée aussi quand la note a changé depuis l'envoi, et changer la note l'efface.

Un champ corrigé à la main (`user_edited`) est validé comme les autres : une réponse invalide sur ce champ reste rejetée. Il ne crée simplement rien et garde sa valeur (RG-61). Une catégorie corrigée garde aussi ses secondaires : celles de l'IA sont ignorées.

## Ce que le backend calcule lui-même

Pour économiser des tokens et éviter des erreurs, l'IA ne fournit pas :

- le **temps de lecture** de l'original (calculé à l'extraction, RG-25) ;
- la **version de schéma** (lue dans `x-schema-version` du schéma de la fiche) ;
- la **version du prompt** et le **modèle** (configuration du backend) ;
- la **couleur** d'une catégorie proposée (héritée du parent, ou couleur par défaut) ;
- l'**icône** d'une catégorie, proposée ou non (RG-130) : l'IA n'en choisit jamais et n'en reçoit aucune, ni dans le référentiel ni ailleurs.

## Versionner

- Le prompt a une version globale (`prompt_version`), en tête de [`system-prompt.md`](system-prompt.md), avec un historique.
- Chaque schéma de fiche a sa version (`x-schema-version`). Modifier un schéma de façon incompatible incrémente sa version ; le template de l'appli doit savoir afficher les versions encore présentes en base, ou les fiches concernées sont réanalysées.
- Un champ facultatif de plus incrémente aussi la version de la fiche, puisqu'un lecteur de l'ancienne version refuse un membre inconnu ; les fiches enregistrées restent valides et ne sont pas réécrites. Les six fiches qui ont des [sections libres](../glossary.md) sont en version 2 (change `free-sections`), `tech_article` et `generic` en version 1. Une réponse d'un batch parti avant la mise à jour reçoit la nouvelle version sans que l'IA ait vu le champ : pour choisir les fiches à réanalyser, lire `prompt_version` (RG-64).
- L'enveloppe a aussi sa version (`x-schema-version` de `classify-item.schema.json`) : 2 depuis le change `analysis-prompt-13` (catégories secondaires, sujets, question pour le web).

## Modifier le prompt ou un schéma

1. Modifier le fichier, incrémenter la version, compléter l'historique.
2. Lancer le jeu de test (`/eval-prompt`) et comparer au dernier rapport.
3. Ne déployer que si aucune régression de fidélité n'apparaît (voir [`eval-set.md`](eval-set.md)).
4. Si un schéma de fiche change : mettre à jour le template de l'appli, le générateur Markdown et leurs tests dans le même changement.
5. Lancer `make generate` : les fiches font partie du contrat d'API ([ADR-0035](../adr/0035-contrat-identifiants-et-synchronisation.md)), le serveur Go et les types TypeScript changent avec elles. Un changement incompatible d'une fiche est un changement cassant de l'API : réanalyser le type avant la nouvelle version de l'appli, ou ajouter un composant versionné.

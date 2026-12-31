# Hippo — Spec V1

Spécification technique de la V1. Elle décrit **comment** Hippo est construit ; le **quoi** et ses règles sont dans le [document métier](metier.md), le vocabulaire dans le [glossaire](glossary.md), le **pourquoi** dans les [ADR](adr/README.md).

> Ce fichier est la version de référence de la spec, issue de la séance de conception des 10 et 11 octobre 2026. En cas de contradiction, le document métier, les ADR et les schémas de [`prompt/`](prompt/README.md) font foi, et ce fichier est corrigé.

## Contexte et objectifs

Hippo (nom de code provisoire) est le deuxième cerveau de Ghislain : il y envoie tout ce qu'il veut retenir, une IA le range pendant la nuit, et il le retrouve en quelques secondes. La V1 couvre la capture et le classement ; la veille quotidienne (V2) relève ses articles à part ([ADR-0041](adr/0041-articles-de-veille-a-part.md)), et un article gardé suivra le même pipeline.

Domaines de départ, sans liste figée : dev, IA appliquée au dev, infra et DevOps, actualité tech, astuces du quotidien et de la maison, cuisine, plantes, jeux vidéo, voyages et sorties. D'autres domaines apparaîtront au fil des captures. Le profil complet de Ghislain transmis à l'IA est dans le [prompt](prompt/system-prompt.md).

**Objectifs mesurables**

- Capturer un lien, une image ou une note en moins de 5 secondes, depuis la feuille de partage iOS ou l'appli.
- Chaque élément est analysé et classé automatiquement au plus tard le lendemain matin.
- Retrouver un élément par mot-clé, tag, type ou catégorie en moins d'une seconde, même hors ligne.
- Aucune perte d'information technique utile dans les fiches (vérifié par le [jeu de test](prompt/eval-set.md)).
- Coût IA inférieur à 7 $ par mois, serveur sous 100 Mo de RAM.

Un seul utilisateur en V1 ; le modèle de données prévoit plusieurs utilisateurs ([ADR-0022](adr/0022-preparation-multi-utilisateur.md)).

## Périmètre

| Fonctionnalité | Version |
| --- | --- |
| Capture de liens via la feuille de partage iOS et dans l'appli | V1 |
| Captures d'écran et photos, lues par l'IA | V1 |
| Notes texte, dictées avec le clavier iOS | V1 |
| Option « Privé » (stocké, jamais envoyé à l'IA), décochée par défaut | V1 |
| Extraction des pages web, des PDF et des métadonnées des vidéos YouTube | V1 |
| Analyse de nuit : type, catégorie, tags, fiche structurée | V1 |
| 7 types de contenu, chacun avec son template, plus un template générique | V1 |
| Catégories et types proposés par l'IA, écran Revue | V1 |
| Statut et position de lecture, épingle, annotations | V1 |
| Recherche plein texte et filtres | V1 |
| Lecture hors ligne, thèmes clair et sombre | V1 |
| Export Markdown compatible Obsidian | V1 |
| Légende des reels Instagram, sans compte ([ADR-0045](adr/0045-legende-des-reels-sans-compte.md)) | V1.5 |
| Images des reels Instagram | V1.5 |
| Transcription des vidéos YouTube ([ADR-0037](adr/0037-youtube-sans-transcription.md)) | V1.5 |
| Recherche par le sens | V1.5 |
| « Éléments liés » : deux fiches sur la même chose, reliées par une phrase ([ADR-0053](adr/0053-relier-deux-fiches.md)) | V1.5 |
| Complément web d'une fiche (RG-143, [ADR-0055](adr/0055-complement-web-a-part.md)) | V1.5 |
| Découpage des contenus très longs | V1.5 |
| Mémo vocal transcrit | V1.5 ou plus tard |
| Questions posées à la base | Plus tard |
| Veille, édition du matin, actualité générale | V2 |
| Widget de l'édition sur l'écran d'accueil (E8-08) | V2 |
| Surlignage de passages | V2 |
| Questions de révision, badge « peut-être obsolète » | V3 |
| Avis de pertinence, serveur MCP | V3 |
| Suggestions de thèmes, radar techno | Après V2 |

## Architecture et stack

Un seul binaire Go sur le NAS porte l'API, le stockage SQLite, l'extraction et le planificateur nocturne. L'appli iPhone lui parle via Tailscale. L'IA n'est appelée que par le backend : en batch la nuit, en appel direct à la demande et pour l'édition du matin.

```
iPhone ──HTTPS (Tailscale)──► service Go ──► SQLite (+ images sur disque)
 ├─ appli Expo                    │
 ├─ extension de partage          │
 └─ widget de l'édition           ├──► sites web (extraction, relevé de la veille, robots.txt, pages de l'édition et des nouvelles gardées)
                                  └──► API Anthropic (Haiku 5.5 : batch, appels directs)
```

| Couche | Choix | ADR |
| --- | --- | --- |
| Backend | Go, librairie standard `net/http`, `log/slog` | [0003](adr/0003-backend-go.md) |
| Base de données | SQLite (WAL) + FTS5, driver `modernc.org/sqlite`, images sur disque | [0004](adr/0004-sqlite.md) |
| Extraction | go-readability (fork Readeck, voir [Extraction d'un élément](#extraction-dun-élément)) et `golang.org/x/net/html` ; PDF par `github.com/ledongthuc/pdf` et une couche de mise en page maison ; métadonnées des vidéos YouTube lues dans leur page, sinon par oEmbed, sans transcription en V1 ([ADR-0037](adr/0037-youtube-sans-transcription.md)) ; légende des reels Instagram lue dans leur page d'intégration ([ADR-0045](adr/0045-legende-des-reels-sans-compte.md)) | [0008](adr/0008-extraction-et-reanalyse.md) |
| IA | Claude Haiku 5.5, API Message Batches, SDK `github.com/anthropics/anthropic-sdk-go/v2` (v2.15.0), derrière l'interface `analysis.Analyzer` | [0005](adr/0005-haiku-batch.md), [0043](adr/0043-haiku-5-5.md) |
| Copie des images pour l'IA | `golang.org/x/image` (WebP, mise à l'échelle) et `github.com/gen2brain/h265` (HEIC), dans un processus enfant (voir [Copie de l'image](#copie-de-limage)) | [0038](adr/0038-limite-memoire-384-mo.md) |
| Sortie de l'IA | Outil `classify_item`, proposé après une réflexion, validé par JSON Schema | [0006](adr/0006-sortie-structuree.md), [0043](adr/0043-haiku-5-5.md) |
| Contrat d'API | OpenAPI 3.1, `oapi-codegen` côté Go, client TypeScript généré | [0017](adr/0017-contrat-openapi.md) |
| Mobile | Expo (React Native), development build, extension de partage et widget de l'édition en Swift | [0012](adr/0012-appli-expo.md), [0014](adr/0014-extension-de-partage-autonome.md), [0036](adr/0036-extension-de-partage-swift.md), [0049](adr/0049-widget-de-l-edition-autonome.md) |
| Installation iOS | Compte Apple gratuit + SideStore | [0013](adr/0013-distribution-ios-gratuite.md) |
| Réseau | Tailscale, HTTPS via `tailscale serve` | [0015](adr/0015-reseau-tailscale.md) |
| Authentification | Token d'API statique (Bearer) | [0016](adr/0016-authentification-token.md) |
| Déploiement | Image distroless, Docker Compose, GHCR | [0019](adr/0019-deploiement-docker-nas.md) |

## Modèle de données

La fiche est stockée telle que l'IA l'a renvoyée, en JSON validé : c'est la source de vérité de l'affichage. Le Markdown n'est jamais stocké, il est produit à l'export ([ADR-0007](adr/0007-fiche-json-source-de-verite.md)). Chaque table métier porte un `user_id` ; toutes les tables synchronisées vers l'appli (éléments, catégories, types de contenu, tags) portent `updated_at` et une **séquence de modification** `change_seq`, entier croissant commun à toute la base (un seul écrivain), incrémenté à chaque écriture, qui ordonne la synchronisation ; les suppressions laissent une trace `deleted_at` pendant 30 jours, sans aucun contenu ([ADR-0018](adr/0018-lecture-hors-ligne.md), [ADR-0035](adr/0035-contrat-identifiants-et-synchronisation.md)).

Identifiants ([ADR-0035](adr/0035-contrat-identifiants-et-synchronisation.md)) : ULID (`TEXT`) pour les éléments, les images et les batchs ; entiers pour les catégories, les tags et les tables de la veille ; les types de contenu sont désignés par leur clé dans l'API. Les dates sont en ISO 8601 UTC.

**users** — `id`, `name`, `api_token_hash`, `created_at`, `categories_seeded_at`. Une ligne en V1, créée au premier démarrage. `categories_seeded_at` (E3-01, migration `00006_analysis.sql`) marque la création unique des catégories de départ : nul pour un utilisateur qui ne les a pas encore reçues.

**items** — un élément.

| Champ | Type | Rôle |
| --- | --- | --- |
| id | TEXT (ULID) | Identifiant triable par date |
| user_id | TEXT | Propriétaire |
| kind | TEXT | `link`, `image`, `note` |
| source | TEXT | `share`, `manual`, ou `rss` pour une nouvelle gardée (RG-125) ; pas de `CHECK` en base, la valeur est vérifiée par le domaine |
| url | TEXT, nullable | URL d'origine, telle que capturée |
| normalized_url | TEXT, nullable | URL normalisée (RG-05) d'un lien, unique par utilisateur ; l'adresse d'un reel ou d'une publication Instagram y perd tous ses paramètres, et un lien capturé avant le change `reel-caption` y garde son ancienne forme ; nulle pour une image, une note, un lien capturé avant E2-02 et un élément supprimé |
| site_name | TEXT, nullable | Nom du site, issu de l'extraction |
| user_note | TEXT, nullable | Note de capture (contenu de l'élément pour `kind = note`) |
| is_private | INTEGER (0/1) | 1 = jamais envoyé à l'IA ; 0 par défaut |
| link_only | INTEGER (0/1) | 1 = **élément en lien seul** (RG-125) : une nouvelle gardée dont le site refuse l'IA. Écrit par l'extraction seulement, jamais remis à 0. Un `CHECK` refuse alors un contenu, une fiche et tout statut autre que `queued` et `extracted` ; ajoutée par E8-04 |
| status | TEXT | `queued`, `extracted`, `submitted`, `analyzed`, `failed` |
| extraction_mode | TEXT, nullable | `full`, `fallback`, `none` ; `none` pour une note ou une image seulement ([extraction](#extraction-dun-élément)) |
| content_text | TEXT, nullable | Contenu extrait, conservé pour la réanalyse (~120 000 caractères max) |
| content_truncated | INTEGER (0/1) | Le contenu dépassait la limite |
| reading_minutes | INTEGER, nullable | Temps de lecture de l'original, calculé à l'extraction (RG-25) |
| type_id | INTEGER, nullable | Type de contenu ; ajouté par E3-01, écrit à partir d'E3-02 |
| category_id | INTEGER, nullable | Catégorie principale ; null = À trier ; ajouté par E3-01, écrit à partir d'E3-02. Les autres catégories sont dans `item_categories` (RG-50) |
| title | TEXT | Titre affiché : avant analyse, titre provisoire (nom d'hôte d'un lien, titre tiré de l'adresse d'une publication Reddit, titre de l'article dans l'édition pour une nouvelle gardée, première ligne d'une note, note de capture ou date d'une image, [RG-26](metier.md#extraction)), puis titre d'origine ou écrit par l'IA ; celui de l'utilisateur quand `user_edited` contient `title` (RG-163) |
| given_title | TEXT, nullable | **Titre de Hippo**, tenu à jour tant que l'utilisateur a le sien (RG-163, [ADR-0060](adr/0060-ecrire-par-dessus-l-ia.md)) ; nul sinon : non nul si et seulement si `user_edited` contient `title`. C'est lui qui part à l'IA et sur internet, jamais `title` ([Modifier](#modifier-un-élément)). Ni cherché, ni exporté ; ajoutée par E7-08 (change `item-title`) |
| fiche_json | TEXT (JSON), nullable | Fiche générée, au format du type |
| search_text | TEXT | Fiche aplatie en texte, pour la recherche ([texte de recherche](#écriture-dune-réponse-valide)) |
| shown_text | TEXT, nullable | Texte de la **fiche montrée** (RG-164) : celui de `fiche.Show`, puis les annotations des passages, puis ce qui est sous « Noté par toi » (RG-165). Nul sans passage de l'utilisateur ; vide s'il a tout retiré. Pour l'index de recherche seul : il porte ses mots, donc rien de ce qui prépare un envoi ne le lit (RG-12) |
| content_ok | INTEGER (0/1), nullable | 0 = contenu pauvre (RG-37) |
| content_issue | TEXT, nullable | Ce qui manque, selon l'IA |
| incomplete_retried | INTEGER (0/1) | La seconde tentative avec le plafond doublé a déjà eu lieu (RG-36) |
| language | TEXT, nullable | Langue de l'original |
| freshness | TEXT, nullable | `dated` ou `timeless` |
| model, prompt_version, schema_version | TEXT, INTEGER, INTEGER | Traçabilité (RG-64) ; le modèle et la version du prompt viennent du batch, ou de la configuration avec laquelle la requête d'une analyse immédiate a été construite ; la version du schéma de la fiche vient du schéma assemblé |
| envelope_version | INTEGER, nullable | Version de l'enveloppe de la réponse, recopiée du batch à l'écriture du résultat, ou de la configuration pour une analyse immédiate (RG-64) ; ajoutée par E3-02 |
| user_edited | TEXT (JSON) | Liste des champs corrigés à la main (RG-60) : `content_type`, `category`, `tags`, `title` |
| annotations | TEXT, nullable | Annotations de l'utilisateur |
| passages | TEXT, nullable | Ce que l'utilisateur a fait aux passages de la fiche (RG-164), en JSON (contrôlé par `json_valid`), dans l'ordre de la dernière écriture de chacun : `id`, `change`, `analyzed_at`, `path`, `hippo_text`, `hippo_quantity`, `text`, `quantity`. Nul sans aucun. `fiche_json` reste celle de Hippo ([ADR-0062](adr/0062-passages-poses-a-la-lecture.md), [Modifier](#modifier-un-élément)) |
| is_pinned | INTEGER (0/1) | Épingle |
| read_status | TEXT | `to_read`, `in_progress`, `read` ; un élément « Lu » est tout élément qui n'est pas `to_read` ([glossaire](glossary.md#lecture-et-organisation)) |
| read_progress | REAL | 0 à 1 |
| read_progress_at | TEXT, nullable | **Date de dernière lecture** : dernière écriture de la position ou du statut de lecture par `PUT /progress` ; nulle tant que l'élément n'a jamais été lu, et après « Non lu » ([position de lecture](#position-de-lecture)) ; ajoutée par E4-04 |
| attempts, last_error | INTEGER, TEXT | Tentatives comptées (RG-35) ; **code d'échec** de la dernière tentative : `invalid_response`, `request_errored`, `too_long` ou `storage_failed`, jamais un message ([issues](#issue-de-chaque-ligne)) |
| analysis_cost_micro_usd | INTEGER, nullable | **Coût de l'analyse** (RG-105) : ce que l'élément a coûté depuis la migration `00022_item_analysis_cost.sql`, en millionièmes de dollar, au moins 1 ; nul tant que rien n'a été compté ([calcul](#tokens-et-coût)) ; ajoutée par E7-03 |
| voice_outcome | TEXT, nullable | Issue de l'**écoute** d'un reel (RG-106) : `read`, `no_speech`, `no_video`, `too_long`, `too_large`, `unreadable`, `unavailable`, `budget` ; nulle tant qu'il n'a jamais été écouté. Un `CHECK` la refuse à un élément en lien seul ; ajoutée par E7-04, comme les trois suivantes |
| voice_at | TEXT, nullable | Date d'écriture de cette issue. La voix est dans la fiche quand elle est antérieure ou égale à `analyzed_at` |
| transcript | TEXT, nullable | **Transcription** de la voix, 20 000 caractères au plus ; un `CHECK` ne l'accepte qu'avec l'issue `read`. Ni cherchée, ni exportée |
| transcript_model | TEXT, nullable | Modèle qui l'a écrite (RG-64) |
| screen_outcome | TEXT, nullable | Issue de la **lecture de l'écran** d'un reel (RG-107) : `read`, `cover`, `blank`, `no_video`, `too_long`, `too_large`, `unreadable`, `unavailable`, `budget` ; nulle tant qu'il n'a jamais été regardé. Un `CHECK` la refuse à un élément en lien seul ; ajoutée par E7-04 (change `reel-images`), comme les cinq suivantes |
| screen_at | TEXT, nullable | Date d'écriture de cette issue. L'écran est dans la fiche quand elle est antérieure ou égale à `analyzed_at` |
| screen_text | TEXT, nullable | **Lu à l'écran** : ce qui est écrit, copié mot pour mot par l'IA, 20 000 caractères au plus ; un `CHECK` ne l'accepte qu'avec l'issue `read` ou `cover`. Ni cherché, ni exporté |
| screen_shown | TEXT, nullable | **Montré** : une phrase par image, 4 000 caractères au plus, aux mêmes conditions |
| screen_model, screen_prompt_version | TEXT, INTEGER, nullables | Modèle et version des consignes de lecture qui ont répondu (RG-64), avec `read`, `cover` ou `blank` seulement : `blank` est une réponse finale qui n'a rien trouvé |
| web_question | TEXT, nullable | **Question pour le web** (RG-34) : ce qu'il serait utile de chercher sur internet pour compléter la fiche, d'un lien seulement ; nulle quand il n'y a rien à chercher. Ajoutée par E9-10 (change `analysis-prompt-13`). Cherchée après l'analyse pour former le complément web (RG-143) ; ni synchronisée, ni dans l'index de recherche, ni exportée, ni montrée |
| note_changed | INTEGER (0/1), 0 par défaut | La note de capture a changé depuis l'envoi de l'élément dans un batch : la question pour le web de cette réponse est écartée (RG-34). Remise à 0 à chaque envoi. Interne : jamais servie ni synchronisée. Ajoutée par E9-10 (change `analysis-prompt-13`) |
| note_left_out | TEXT, nullable | Ce que la note de capture a fait **laisser de côté** par la dernière analyse (RG-155) : une ligne sans point final, 200 caractères au plus ; nul quand rien ne l'a été, et pour un élément `note`. Écrit par l'IA. Ni dans l'index de recherche, ni envoyé pour chercher ou comparer ; il repart seulement dans la [seconde passe](#contrôle-de-la-fiche-et-seconde-passe). Ajoutée par E7-06 (change `capture-note`), comme la suivante |
| note_added | TEXT, nullable | Ce que la note de capture **ajoute** au contenu (RG-155), « Noté par toi » : une ligne de 300 caractères au plus, que la note dit vraiment ([contrôle](#écriture-dune-réponse-valide)) ; nul sans ajout. Part avec la note qui le disait ([Modifier](#modifier-un-élément)). Aux mêmes conditions que `note_left_out`, et jamais dans la seconde passe |
| web_supplement | TEXT (JSON), nullable | **Complément web** (RG-143) : `{"sentences": [{"text", "sources": [{"site", "url"}]}]}`, 1 à 6 phrases de 300 caractères au plus, 1 à 3 pages chacune ; nul sans complément. Un `CHECK` refuse ce qui n'est pas du JSON ; ajoutée par E9-12 (change `web-supplement`), comme les six suivantes |
| web_text | TEXT, vide par défaut | Les phrases du complément, puis celles trouvées à la demande de la note (`item_requests`, RG-158), pour l'[index de recherche](#modèle-de-données) seul (RG-95) : ni le nom d'un site, ni une adresse. Jamais dans `search_text`, qui part à l'IA |
| web_searched_at | TEXT, nullable | Date de la recherche, montrée avec le complément |
| web_model, web_prompt_version | TEXT, INTEGER, nullables | Modèle et version des consignes qui ont écrit le complément (RG-64) |
| web_analyzed_at | TEXT, nullable | L'`analyzed_at` dont la recherche est finie, qu'elle ait trouvé quelque chose ou non. Interne : l'écrire seule n'avance pas la séquence |
| web_removed | INTEGER (0/1), 0 par défaut | 1 = l'utilisateur a retiré le complément : plus jamais cherché pour cet élément |
| batch_id | TEXT (ULID), nullable | Batch de la nuit qui porte l'élément (`batches.id`), écrit à l'envoi ; remis à nul par toute écriture d'une analyse immédiate ; ajouté par E3-01 |
| created_at, updated_at, extracted_at, analyzed_at, read_at, deleted_at | TEXT | Horodatage |
| change_seq | INTEGER | Séquence de modification, pour la synchronisation |

La table `items` naît avec E2-01 (migration `00002_items.sql`). Elle évolue ainsi :

| Évolution | Story | Raison |
| --- | --- | --- |
| Unicité de `(user_id, normalized_url)`, index partiel hors valeurs nulles | E2-02 (migration `00003_capture_ids.sql`) | Un lien n'existe qu'une fois par utilisateur (RG-04). Les liens capturés avant E2-02 gardent `normalized_url` nul et ne sont jamais reconnus comme doublons : aucune base réelle n'existait avant E6, donc aucun remplissage (une migration n'est que du SQL, [ADR-0032](adr/0032-migrations-goose.md), et RG-05 ne s'écrit pas en SQL) |
| Suppression de `client_id` et de son index | E2-02 (migration `00003_capture_ids.sql`) | Les identifiants de capture passent dans `capture_ids`, seule référence des rejeux ; les valeurs existantes y sont copiées avant la suppression |
| `type_id`, `category_id`, `batch_id`, index `items_user_status` sur `(user_id, status, id)` et `items_batch` sur `batch_id` (partiel, hors valeurs nulles) | E3-01 (migration `00006_analysis.sql`) | Les colonnes référencent `content_types`, `categories`, `batches` ; ajoutées par `ALTER TABLE items ADD COLUMN … REFERENCES …`, nulles pour les éléments existants. Le premier index sert la sélection du batch, le second le retour des éléments d'un batch |
| `envelope_version` | E3-02 (migration `00007_results.sql`) | La version de l'enveloppe qui a produit la fiche (RG-64), recopiée du batch comme le modèle et la version du prompt. Nulle pour les éléments existants et tant qu'un élément n'est pas analysé |
| Index `items_user_created` sur `(user_id, created_at, id)`, partiel `WHERE deleted_at IS NULL`, et `items_user_category` sur `(user_id, category_id)` | E4-01 (migration `00008_reading.sql`) | Le premier sert l'ordre par défaut de la bibliothèque (du plus récent au plus ancien) et son curseur ; le second le filtre par catégorie |
| `read_progress_at` | E4-04 (change `edit-and-delete`, migration `00010_edit_and_delete.sql`) | Le bloc « Reprendre la lecture » cherche l'élément lu le plus récemment, et `updated_at` bouge à chaque écriture. Nulle pour les éléments existants : aucune date de lecture n'avait été enregistrée |
| Index `items_user_analyzed` sur `(user_id, analyzed_at, id)`, partiel `WHERE analyzed_at IS NOT NULL` | E4-06 (change `morning-review`, migration `00011_review.sql`) | Sert la revue (les éléments analysés depuis la date de revue, dans l'ordre) et la dernière date d'analyse d'un utilisateur. Il garde les marques de suppression : un élément vu puis supprimé borne encore ce qui a été vu |
| `analysis_cost_micro_usd` | E7-03 (change `analysis-cost`, migration `00022_item_analysis_cost.sql`) | Le coût de chaque élément (RG-105). Nulle pour les éléments existants, même quand un de leurs coûts est connu : la migration n'écrit aucune ligne et n'avance pas la séquence, donc aucun élément n'est synchronisé de nouveau |
| `link_only` | E8-04 (change `news-keep`, migration `00023_news_keep.sql`) | Les éléments en lien seul (RG-125). 0 pour les éléments existants ; la séquence n'avance pas |
| `voice_outcome`, `voice_at`, `transcript`, `transcript_model` | E7-04 (change `reel-voice`, migration `00026_reel_voice.sql`) | La voix des reels (RG-106). Nulles pour les éléments existants ; la séquence n'avance pas : un reel déjà gardé est écouté à sa prochaine analyse |
| `screen_outcome`, `screen_at`, `screen_text`, `screen_shown`, `screen_model`, `screen_prompt_version` | E7-04 (change `reel-images`, migration `00031_reel_screen.sql`) | L'écran des reels (RG-107). Nulles pour les éléments existants ; la séquence n'avance pas : un reel déjà gardé est regardé à sa prochaine analyse |
| `web_question`, `note_changed` | E9-10 (change `analysis-prompt-13`, migration `00035_analysis_subjects.sql`) | La question pour le web (RG-34), avec la table `item_subjects`. Nulle pour les éléments existants, jusqu'à leur prochaine analyse ; `note_changed` à 0 |
| `related_analyzed_at` | E9-11 (change `related-items`, migration `00036_related_items.sql`) | L'`analyzed_at` dont les comparaisons sont finies (RG-144), avec les tables `related_items` et `comparison_calls`. Nulle pour les éléments existants ; ni répondue, ni synchronisée : la séquence n'avance pas |
| `web_supplement`, `web_text`, `web_searched_at`, `web_model`, `web_prompt_version`, `web_analyzed_at`, `web_removed` | E9-12 (change `web-supplement`, migration `00037_web_supplement.sql`) | Le complément web (RG-143), avec la table `web_calls` et les triggers de l'index de recherche réécrits. Vides pour les éléments existants ; la séquence n'avance pas |
| `note_left_out`, `note_added` | E7-06 (change `capture-note`, migration `00038_capture_note.sql`) | Ce que la note de capture a fait laisser de côté et ce qu'elle ajoute (RG-155). Nulles pour les éléments existants, jusqu'à leur prochaine analyse ; ni index, ni trigger ; la séquence n'avance pas. La même migration crée `item_requests` et `compared_fiches`, vides, et ajoute `asked` à `web_calls` et à `comparison_calls` (RG-158) |
| `given_title` | E7-08 (change `item-title`, migration `00040_item_title.sql`) | Le titre de Hippo, gardé à côté de celui de l'utilisateur (RG-163). Nulle pour les éléments existants ; ni index, ni trigger ; la séquence n'avance pas |
| `passages`, `shown_text` | E7-08 (change `fiche-passages`, migration `00041_fiche_passages.sql`) | Les passages de l'utilisateur et le texte de sa version (RG-164). Nulles pour les éléments existants ; les triggers de l'index sont réécrits pour lire `shown_text` quand il existe, sans que l'index soit refait ; la séquence n'avance pas |

**Élément supprimé** (E4-05, change `edit-and-delete`, 2 décembre 2026) — la ligne reste comme marque de suppression jusqu'à la [purge](#supprimer-un-élément) (RG-79) :

- **Vidées** : `title`, `search_text` et `web_text` (chaîne vide), `user_edited` (`[]`), `is_pinned` et `web_removed` (0), et à nul `url`, `normalized_url`, `site_name`, `user_note`, `content_text`, `fiche_json`, `content_ok`, `content_issue`, `language`, `freshness`, `annotations`, `reading_minutes`, `type_id`, `category_id`, `model`, `prompt_version`, `schema_version`, `envelope_version`, `last_error`, `read_progress_at`, `analysis_cost_micro_usd`, `voice_outcome`, `voice_at`, `transcript`, `transcript_model`, `screen_outcome`, `screen_at`, `screen_text`, `screen_shown`, `screen_model`, `screen_prompt_version`, `web_question`, `related_analyzed_at`, `web_supplement`, `web_searched_at`, `web_model`, `web_prompt_version`, `web_analyzed_at`, `note_left_out`, `note_added`, `given_title`, `passages`, `shown_text`.
- **Gardées** : `id`, `user_id`, `kind`, `source`, `status`, `batch_id`, `is_private`, `link_only`, `extraction_mode`, `content_truncated`, `incomplete_retried`, `attempts`, `read_status`, `read_progress`, `change_seq` et les dates. Aucune n'est un contenu ; elles tiennent les contraintes `NOT NULL` et `CHECK` de la table, et un résultat d'analyse qui revient pour l'élément trouve encore une ligne supprimée, qu'il n'écrit pas.
- Vider `normalized_url` libère l'index unique : la même URL capturée ensuite crée un nouvel élément (RG-04).

**capture_ids** — l'identifiant de chaque capture reçue (RG-08), créée par E2-02 (migration `00003_capture_ids.sql`).

| Champ | Type | Rôle |
| --- | --- | --- |
| user_id | TEXT | Propriétaire |
| client_id | TEXT | Identifiant de capture choisi par l'appareil |
| item_id | TEXT (ULID) | Élément auquel la capture a abouti : créé, fusionné (doublon, RG-04) ou rejoué |
| created_at | TEXT | Réception de la capture |

Clé primaire : `(user_id, client_id)`. Une capture fusionnée dans un doublon y est aussi enregistrée, pour que son rejeu n'ajoute pas sa note une seconde fois et ne rende pas l'élément privé à nouveau (RG-08 prime sur RG-04). Les lignes d'un élément sont supprimées avec lui (E4-05) : une capture rejouée après la suppression crée un nouvel élément (RG-08). La table n'est pas synchronisée vers l'appli : elle n'a ni `updated_at` ni `change_seq`.

**assets** — les images rattachées à un élément, créée par E2-04 (migration `00004_assets.sql`). Le fichier est sur le disque, la ligne le référence ([ADR-0004](adr/0004-sqlite.md)).

| Champ | Type | Rôle |
| --- | --- | --- |
| id | TEXT (ULID) | Identifiant de l'image |
| item_id | TEXT (ULID) | Élément auquel l'image est rattachée |
| user_id | TEXT | Propriétaire, le même que celui de l'élément |
| path | TEXT | Chemin relatif à `DATA_DIR/assets`, de la forme `<user_id>/<asset_id>.<ext>`, construit uniquement à partir d'identifiants du serveur |
| mime_type | TEXT | `image/jpeg`, `image/png`, `image/heic` ou `image/webp` (`CHECK`), reconnu au contenu du fichier |
| width, height | INTEGER, nullable | Dimensions en pixels, remplies pour JPEG et PNG, nulles pour HEIC et WebP |
| size_bytes | INTEGER | Taille du fichier |
| created_at | TEXT | Réception de l'image |

- Clé étrangère `(item_id, user_id)` vers `items (id, user_id)` (index unique `items_id_user`) : une image n'appartient qu'à un élément du même utilisateur (RG-90). Index `assets_item` sur `item_id`.
- `assets` ne tient que des images capturées et des [aperçus de partage](#aperçu-de-partage) (change `link-preview`), un au plus par élément : une couverture, celle d'une image capturée comprise (RG-147), est dans `item_covers`, parce que l'analyse et l'export lisent toutes les images d'un élément ([ADR-0054](adr/0054-couverture-d-un-element.md)).
- La table n'est pas synchronisée seule : les images voyagent dans `Item` (`SyncPage.items`). Elles sont insérées dans la transaction qui avance le `change_seq` de l'élément ; toute modification ultérieure des images d'un élément doit l'avancer aussi.
- Le fichier est écrit et renommé **avant** la transaction, et supprimé si elle n'aboutit pas ; à la suppression d'un élément, il est retiré **après** la transaction ([conventions du backend](dev/conventions-backend.md#fichiers-des-images)) : aucune ligne ne pointe vers un fichier absent. Un fichier orphelin reste possible après un crash pendant une capture, ou un fichier qui n'a pas pu être retiré à une suppression ; il est retiré au démarrage suivant ([fichiers orphelins](#supprimer-un-élément)).

**item_covers** — la [couverture](#couverture-dun-élément) d'un lien ou d'une image capturée (RG-147, [ADR-0054](adr/0054-couverture-d-un-element.md)), créée par E10-04 (change `item-covers`, migration `00033_item_covers.sql`), étendue aux images par E10-11 (change `image-covers`, sans migration : la table n'a jamais porté le genre) et à l'[aperçu de partage](#aperçu-de-partage) d'une publication Reddit, dont l'arrivée efface la ligne déjà écrite (change `link-preview`). Une ligne par élément cherché ; sans ligne, il ne l'a jamais été.

| Champ | Type | Rôle |
| --- | --- | --- |
| item_id | TEXT (ULID) | Clé primaire : le lien ou l'image |
| user_id | TEXT | Propriétaire, le même que celui de l'élément |
| outcome | TEXT | `kept` (gardée), `none` (aucune, pour de bon) ou `later` (à chercher de nouveau) |
| tries | INTEGER | Nombre d'essais, de 1 à 3 |
| looked_at | TEXT | Dernier essai |
| id | TEXT (ULID), nullable | Identifiant de la couverture, servie par `GET /api/assets/{asset_id}` ; unique |
| path | TEXT, nullable | `<user_id>/<id>.jpg`, relatif à `DATA_DIR/assets` |
| width, height, size_bytes | INTEGER, nullable | Dimensions et taille de la copie |

- Les cinq derniers champs sont remplis si et seulement si `outcome` vaut `kept` (`CHECK`).
- Clé étrangère `(item_id, user_id)` vers `items (id, user_id)` (RG-90). `Item` et `ItemSummary` portent `cover` (`id`, `width`, `height`), jamais le chemin.
- Garder une couverture avance le `change_seq` et l'`updated_at` de l'élément ; `none` et `later` n'avancent rien. La migration n'écrit aucune ligne et n'avance aucune séquence : aucun élément n'est synchronisé de nouveau.

**extraction_attempts** — la tentative d'extraction en cours d'un lien, créée par E2-05 (migration `00005_extraction_attempts.sql`). Rôle : [marqueur de tentative](#extraction-dun-élément).

| Champ | Type | Rôle |
| --- | --- | --- |
| item_id | TEXT (ULID) | Clé primaire : le lien en cours d'extraction |
| user_id | TEXT | Propriétaire, le même que celui de l'élément |
| started_at | TEXT, nullable | Début du téléchargement en cours (ISO 8601 UTC) ; null quand aucun téléchargement n'est en cours (après un arrêt ou un report réseau) |
| network_retries | INTEGER | Nombre de reports comptés pour panne réseau (un report compte seulement si un autre lien a joint son site entre-temps) ; au 3e report compté, le lien passe en repli |
| outcome | TEXT, nullable | Plus écrit ni lu depuis E2-08 (2 novembre 2026). E2-05 y écrivait `deferred_pdf` (`CHECK`) pour un lien répondu en PDF ; ces lignes ont `started_at` à null et sont reprises comme tout lien en file. Colonne à supprimer avec la prochaine migration de la table |

- Clé étrangère `(item_id, user_id)` vers `items (id, user_id)` : une tentative n'appartient qu'à un élément du même utilisateur (RG-90). Table `STRICT`.
- `started_at` est renseigné et validé avant le téléchargement. Au démarrage, une ligne dont `started_at` est renseigné signale un téléchargement interrompu par un crash : le lien passe en repli sans être retéléchargé. Un arrêt ou un report réseau remet `started_at` à null et garde la ligne, avec son compteur. La ligne est supprimée dans la transaction qui écrit l'élément en `extracted`.
- La table n'est pas synchronisée vers l'appli : ni `updated_at` ni `change_seq`.

**categories** — arborescence sans profondeur maximale (RG-51, [ADR-0042](adr/0042-categories-sans-profondeur-maximale.md)), créée par E3-01 (migration `00006_analysis.sql`).

| Champ | Type | Rôle |
| --- | --- | --- |
| id, user_id | INTEGER, TEXT | Clé et propriétaire |
| name, description | TEXT | La description aide l'IA à ranger |
| parent_id | INTEGER, nullable | Catégorie parente (racine si null) |
| status | TEXT | `active` ou `proposed` |
| proposal_reason | TEXT, nullable | Justification donnée par l'IA |
| color | TEXT, nullable | Couleur d'accent ; si null, héritée de la catégorie la plus proche au-dessus qui en a une (RG-59) |
| icon | TEXT, nullable | Icône (RG-130) : une clé de `CategoryIcon` dans le contrat ; si null, héritée comme la couleur, à défaut `folder`. Sans `CHECK` sur la liste, qui en serait une seconde copie : le serveur vérifie la clé avant d'écrire. Ajoutée par la migration `00016_category_icons.sql` (change `category-icons`) |
| position | INTEGER, nullable | Place parmi les [catégories sœurs](glossary.md) (RG-132) : à partir de 1, nulle quand la catégorie n'en a pas (`CHECK`). Ajoutée par la migration `00018_category_position.sql` (change `category-order`) |
| name_key | TEXT, nullable | **Nom normalisé** (RG-54), écrit par Go seulement (`naming.CategoryKey`) ; ajouté par E3-03 (migration `00007_results.sql`). Non synchronisé |
| merged_into_id | INTEGER, nullable | Pour une **catégorie fusionnée**, sa cible ; nul pour une catégorie vivante ou supprimée à la main ; ajouté par E4-07 (migration `00012_categories.sql`). Non synchronisé |
| created_at, updated_at, deleted_at, change_seq | TEXT, INTEGER | Horodatage et séquence de modification |

- Clé étrangère `(parent_id, user_id)` vers `categories (id, user_id)` (index unique `categories_id_user`) : le parent est une catégorie du même utilisateur (RG-90). Une catégorie n'est pas son propre parent (`CHECK`). L'arbre n'a pas de profondeur maximale ([ADR-0042](adr/0042-categories-sans-profondeur-maximale.md), change `category-levels`). C'est le store qui le garde **sans boucle** (RG-51) : une catégorie nouvelle (amorçage, proposition, création) n'a rien sous elle, un déplacement refuse un parent placé sous la catégorie, une fusion une cible placée sous elle, chacun dans la transaction qui écrit. Une boucle écrite dans la base par un autre moyen n'empêche aucune réponse : chaque parcours de l'arbre finit, et remettre une de ces catégories à la racine la défait. Une proposition (E3-03) est toujours au plus au troisième niveau, une fois son parent corrigé (RG-55, change `proposal-depth`).
- **Redirection d'une catégorie fusionnée** (E4-07, change `manage-categories`) : `merged_into_id` n'est écrit qu'une fois, par la fusion, sur la ligne qu'elle supprime, vers une catégorie vivante du même utilisateur à ce moment. Un `CHECK` la refuse sur une ligne vivante et vers elle-même. Des fusions successives font une chaîne, toujours finie, qui finit à une catégorie vivante ou à une catégorie supprimée à la main. Elle sert aux réponses de l'IA parties avant la fusion (RG-35, RG-55, RG-74) et vit autant que la marque de suppression, 30 jours.
- **Marque de suppression sans contenu** : une catégorie supprimée à la main ou fusionnée a un `name` et un `name_key` vides, et ni description, ni raison, ni couleur, ni icône, ni position (RG-79) ; `parent_id`, `status` et `merged_into_id` restent.
- **Catégories de départ** : chaque utilisateur reçoit l'arborescence de [métier §6](metier.md#6-catégories-de-départ), écrite en Go par le store (pas par la migration) : 25 catégories sur trois niveaux, dont 6 racines, toutes `active`, une valeur de `change_seq` par ligne ; toutes ont une description, que l'IA lit avec leur chemin (`Tech › Dev › Java & Spring`, RG-52) : celles des 15 sous-catégories datent du change `analysis-prompt-13`, ci-dessous. Chacune a son icône (RG-130). Neuf portent une couleur de la **palette des catégories** (choisie par Ghislain le 7 décembre 2026) : la couleur gardée de leur ligne dans le [tableau de la palette](dev/conventions-app.md#couleurs-de-catégorie) ; « Tech » a le bleu, dont hérite « Dev », et les autres héritent de la catégorie la plus proche au-dessus d'elles (RG-59). Un utilisateur créé avant le 16 décembre 2026 garde l'**ancienne arborescence** (24 catégories sur deux niveaux, 9 racines dont Dev, IA, Infra & DevOps et « Actu tech ») : rien n'est renommé ni déplacé. Elle est figée dans `store.FormerStartingTree`, que reçoivent encore le [jeu de test du prompt](prompt/eval-set.md), avec les descriptions des sous-catégories et sauf les cas qui nomment une autre arborescence, et les utilisateurs partagés des tests, jamais un nouvel utilisateur (change `category-icons`). `categories_seeded_at` est posé dans la même transaction : une seule fois par utilisateur, même s'il supprime ensuite toutes ses catégories. Un utilisateur créé avant E3-01 les reçoit au démarrage suivant.
- **Palette sur une base existante** (change `category-palette`, migration `00014_category_palette.sql`, décidé avec Ghislain le 7 décembre 2026) : la migration donne sa couleur de la palette à chaque racine de départ qui est encore vivante, racine, `active`, sans couleur propre, qui porte exactement son nom de départ (casse comprise) et dont `created_at` est le `categories_seeded_at` de son utilisateur. Une racine renommée, déplacée, supprimée, fusionnée, colorée par l'utilisateur ou créée plus tard sous un nom de départ garde sa couleur. Elle avance le `change_seq` (et `updated_at`) de chaque catégorie vivante dont la couleur affichée change, c'est-à-dire sans couleur propre et dont la racine n'en a pas non plus, d'une valeur par ligne dans l'ordre des ids ([exception de la séquence](dev/conventions-backend.md#stockage-sqlite)), pour que la synchronisation incrémentale suivante les réponde. Elle n'écrit rien d'autre, pour tous les utilisateurs, une seule fois ; la palette de la migration et celle de `startingTree` sont comparées par un test.
- **Icônes sur une base existante** (change `category-icons`, migration `00016_category_icons.sql`, RG-130, décidé avec Ghislain le 16 décembre 2026) : la migration donne la sienne à chaque catégorie de départ d'avant (24 noms, « Actu tech » avec le journal) encore vivante et `active`, qui porte exactement son nom de départ et dont `created_at` est le `categories_seeded_at` de son utilisateur, **où que l'utilisateur l'ait rangée**. Une catégorie créée, renommée ou proposée n'en reçoit pas, même sous un nom de départ. Elle avance le `change_seq` (et `updated_at`) de chaque catégorie vivante qui affiche alors une icône, la sienne ou une héritée, à tous les niveaux, d'une valeur par ligne dans l'ordre des ids. Rien n'est renommé, déplacé ni recoloré ; une seule fois, pour tous les utilisateurs.
- **Descriptions sur une base existante** (change `analysis-prompt-13`, migration `00035_analysis_subjects.sql`, RG-52) : la migration donne leur phrase aux sept types de départ et aux 15 sous-catégories de départ, **seulement là où il n'y en a pas**. Un type vivant, quel que soit son nom ; une catégorie aux mêmes conditions que pour son icône (vivante, `active`, nom de départ exact, créée avec l'arborescence de son utilisateur), où qu'elle soit rangée. Elle avance le `change_seq` (et `updated_at`) des lignes décrites, les types d'abord. Un test compare ses textes à ceux de `startingTree`.
- **Positions sur une base existante** (change `category-order`, migration `00018_category_position.sql`, RG-132) : la migration n'écrit aucune ligne. Toutes les positions sont nulles, ce qui est l'ordre alphabétique d'avant ; ni `change_seq`, ni la séquence, ni l'époque de la base ne bougent.
- Unicité du nom normalisé sous un parent (RG-54) : index unique partiel `categories_user_parent_name` sur `(user_id, COALESCE(parent_id, 0), name_key)`, `WHERE deleted_at IS NULL AND name_key IS NOT NULL` (E3-03, migration `00007_results.sql`). `COALESCE` parce que SQLite tient deux `NULL` pour distincts : sans lui, deux racines du même nom passeraient. Une catégorie supprimée n'interdit jamais une nouvelle du même nom.
- **Remplissage de `name_key`** : `lower()` de SQLite ne plie que l'ASCII et ne retire aucun accent, et une migration n'est que du SQL ([ADR-0032](adr/0032-migrations-goose.md)). `store.Open` remplit donc, après les migrations, le `name_key` de chaque catégorie qui n'en a pas (supprimées comprises), en une transaction, utilisateur par utilisateur, sans avancer `change_seq` ; le nombre est logué au démarrage (`category names normalised`). Deux catégories d'un utilisateur de même nom normalisé sous le même parent arrêtent le démarrage avec une erreur qui nomme leurs deux ids (impossible avant E3-03, où seul l'amorçage écrivait des catégories). Toute insertion de catégorie, amorçage compris, écrit ensuite `name_key`.

**content_types** — partagés entre utilisateurs ([ADR-0022](adr/0022-preparation-multi-utilisateur.md)), créée par E3-01 (migration `00006_analysis.sql`). La migration insère les 7 types de départ, ids 1 à 7 dans l'ordre de [métier §7](metier.md#7-types-de-contenu) : `tech_article`, `tutorial`, `tip`, `recipe`, `place`, `resource`, `note`, tous `active` avec `has_template` à 1. Elle avance `sync_sequence` en SQL d'une valeur par ligne : seule exception à la fonction unique du store ([conventions du backend](dev/conventions-backend.md#stockage-sqlite)). Seule table lue sans `user_id` : elle est partagée par conception, ce n'est pas une table d'un utilisateur.

| Champ | Type | Rôle |
| --- | --- | --- |
| id, key, name | INTEGER, TEXT, TEXT | Identité ; clé en anglais, nom affiché en français |
| status | TEXT | `active` ou `proposed` |
| has_template | INTEGER (0/1) | 0 = fiche et template `generic` |
| proposal_reason | TEXT, nullable | Justification donnée par l'IA ; jamais renvoyée à l'IA (RG-12, RG-57) |
| description | TEXT, nullable | « Quand l'utiliser » : la phrase de l'utilisateur, donnée à l'IA (RG-52, RG-57) ; nulle pour un type jamais décrit. Ajoutée par E9-08 (change `content-type-create`, migration `00032_type_description.sql`), nulle pour les types existants, sans avancer la séquence ; les sept types de départ ont la leur depuis `analysis-prompt-13` ([migration](#modèle-de-données) `00035_analysis_subjects.sql`) |
| merged_into_id | INTEGER, nullable | Pour un **type fusionné**, sa cible ; nul pour un type vivant ; ajouté par E4-08 (migration `00013_types_and_tags.sql`). Non synchronisé |
| updated_at, deleted_at, change_seq | TEXT, INTEGER | Synchronisés vers l'appli ; un type fusionné ou supprimé à la main laisse une trace `deleted_at` (RG-72) |

- Un type proposé (E3-03, RG-57) est créé `proposed`, `has_template` à 0, avec sa justification ; sa fiche est `generic`. Un type créé par l'utilisateur (E9-08) est `active` tout de suite, `has_template` à 0 aussi.
- `key` est unique sur toutes les lignes, marques de suppression comprises (`00006`). Le nom n'a pas d'index : son unicité, par nom normalisé (RG-54, RG-72), est vérifiée en Go à chaque création et à chaque renommage, car l'IA a pu proposer deux types du même nom sous deux clés ([Types de contenu](#types-de-contenu)).
- **Redirection d'un type fusionné** (E4-08, change `manage-types-and-tags`) : `merged_into_id` est écrit par la fusion seule, sur la ligne qu'elle supprime, vers un type vivant à ce moment, et ne change plus tant que la ligne est supprimée. Un `CHECK` la refuse sur une ligne vivante et vers elle-même. Des fusions successives font une chaîne finie, suivie par `finalType`, qui finit à un type vivant, ou à un type supprimé à la main depuis (E9-08) : elle ne mène alors nulle part, et y mène de nouveau si ce type revient ; une proposition de la clé fusionnée reprend sa ligne et efface la redirection. Elle sert aux réponses de l'IA parties avant la fusion (RG-57, [écriture](#écriture-dune-réponse-valide)) et au renvoi d'une fusion ; elle vit autant que la marque de suppression.
- **Marque de suppression d'un type** : `name` vide, `description` et `proposal_reason` nulles (RG-79) ; `key`, `status` et `has_template` restent. La clé est son identifiant dans la synchronisation.
  - **Fusionné** : `merged_into_id` reste, et la clé sert à suivre une réponse de l'IA ; elle n'est libre pour une création qu'une fois la marque purgée, et pour une proposition dès que ses fusions ne finissent plus à un type vivant.
  - **Supprimé à la main** (E9-08, change `content-type-create`, design D3) : `merged_into_id` nul, et la clé est libre tout de suite. Une création ou une proposition de cette clé reprend **la même ligne** (`reviveType`) : contenu neuf, `deleted_at` nul, une nouvelle `change_seq`, le même `id`. La clé étant unique, une synchronisation ne voit jamais qu'une ligne, vivante ou supprimée.
- **Limite connue de la V1 : les types sont partagés.** Un type proposé à partir de l'élément d'un utilisateur, avec sa clé, son nom et sa justification, est visible de tous les utilisateurs, et chacun peut l'accepter, le renommer, le décrire, le fusionner ou le supprimer pour tous (RG-72, E4-08, E9-08) ; un type créé l'est pour tous aussi ; la fusion déplace aussi les éléments des autres utilisateurs. Accepté pour la V1, qui n'a qu'un utilisateur (décidé avec Ghislain le 7 novembre 2026, change `apply-batch-results` ; confirmé le 4 décembre 2026, change `manage-types-and-tags`). Un nouvel ADR qui amende [ADR-0022](adr/0022-preparation-multi-utilisateur.md) est exigé avant la création d'un second utilisateur.

**batches** — un batch de la nuit, créé par E3-01 (migration `00006_analysis.sql`). Non synchronisé vers l'appli. Rôle des statuts : [Envoi du batch de la nuit](#envoi-du-batch-de-la-nuit).

| Champ | Type | Rôle |
| --- | --- | --- |
| id | TEXT (ULID) | Identifiant du batch chez Hippo, créé avant l'envoi |
| user_id | TEXT | Propriétaire |
| anthropic_batch_id | TEXT, nullable, unique | Identifiant donné par Anthropic ; nul tant que l'envoi n'est pas confirmé |
| status | TEXT | `pending` (éléments soumis, envoi pas encore confirmé), `in_progress` (accepté par Anthropic), `ended` (terminé : résultats appliqués, ou indisponibles, coût enregistré ; E3-02), `failed` (refusé, jamais arrivé ou annulé avant l'envoi) |
| model, prompt_version, envelope_version | TEXT, INTEGER, INTEGER | Modèle, version du prompt et version de l'enveloppe de la réponse (RG-64) |
| item_count | INTEGER | Éléments soumis, de 1 à 200 (`CHECK`). Après le retrait d'éléments cochés Privé avant l'envoi, le nombre d'éléments encore dans le batch ; un batch passé en `failed` faute d'élément restant garde le dernier nombre écrit (celui d'origine si tous ses éléments ont été retirés d'un coup) |
| input_tokens, output_tokens, cache_creation_input_tokens, cache_read_input_tokens | INTEGER, nullable | Tokens consommés, sommés sur toutes les lignes `succeeded` des résultats et écrits à la fermeture du batch (RG-80, E3-02). `cache_creation_input_tokens` additionne les écritures en cache de 5 minutes et d'1 heure |
| cost_usd | REAL, nullable | Coût calculé ([formule](#tokens-et-coût)), écrit une seule fois à la fermeture du batch (E3-02) ; compté dans le mois de `created_at` (RG-81) |
| created_at | TEXT | Création, juste avant l'envoi |
| sent_at | TEXT, nullable | Acceptation par Anthropic |
| ended_at | TEXT, nullable | Fin du batch donnée par Anthropic, sinon l'heure de sa fermeture par Hippo (E3-02) |
| results_unavailable_at | TEXT, nullable | Fermeture d'un batch dont Anthropic ne sert plus les résultats (**résultats indisponibles**) ; ajouté par E3-02 (migration `00007_results.sql`) |
| results_lines_read | INTEGER, nullable | Nombre de lignes de la lecture coupée la plus complète, dont les sommes de tokens sont gardées dans la ligne ; ajouté par E3-02 (migration `00007_results.sql`) |

Index `batches_user_created` sur `(user_id, created_at)`, pour le coût du mois. Table `STRICT`. Aucun statut n'est ajouté par E3-02 : changer le `CHECK` de `status` demanderait de reconstruire la table, que `items.batch_id` référence ; un batch aux résultats indisponibles est `ended` avec `results_unavailable_at`.

**tags** — les tags d'un utilisateur, créée par E3-04 (migration `00007_results.sql`). Synchronisée vers l'appli.

| Champ | Type | Rôle |
| --- | --- | --- |
| id | INTEGER | Identifiant |
| user_id | TEXT | Propriétaire |
| name | TEXT | Forme normalisée seulement (RG-58), de 1 à 40 caractères (`CHECK`, garde-fou derrière `naming.Tag`) ; `-` pour un tag fusionné |
| merged_into_id | INTEGER, nullable | Pour un **tag fusionné**, sa cible ; nul pour un tag vivant ; ajouté par E4-08 (migration `00013_types_and_tags.sql`). Non synchronisé |
| updated_at, deleted_at, change_seq | TEXT, INTEGER | Synchronisation ; un tag fusionné laisse une trace `deleted_at` (RG-74) |

- Index uniques `tags_id_user` sur `(id, user_id)`, cible de la clé composée de `item_tags` et de `tag_former_names`, et `tags_user_name` sur `(user_id, name)`, partiel `WHERE deleted_at IS NULL` : un tag supprimé n'interdit pas un nouveau tag du même nom. Index `tags_user_change_seq` sur `(user_id, change_seq)`. Table `STRICT`.
- **Redirection d'un tag fusionné** (E4-08) : `merged_into_id` n'est écrit qu'une fois, par la fusion, vers un tag lu vivant **pour le même utilisateur** dans la transaction : `ALTER TABLE` ne permet pas la clé étrangère composite, c'est le store qui tient RG-90, et `finalTag` filtre chaque saut par `user_id`. Un `CHECK` la refuse sur une ligne vivante et vers elle-même. Elle ne sert qu'au renvoi d'une fusion : une réponse de l'IA suit l'ancien nom, pas la redirection.
- **Marque de suppression d'un tag fusionné** : `name` vaut `-` (le `CHECK` interdit le vide, et `-` n'est jamais un tag normalisé) ; son nom ne vit plus que comme ancien nom, dans `tag_former_names`.

**tag_former_names** — les **anciens noms** des tags d'un utilisateur, renommés ou fusionnés (RG-74), créée par E4-08 (migration `00013_types_and_tags.sql`). Non synchronisée : ni `updated_at` ni `change_seq`.

| Champ | Type | Rôle |
| --- | --- | --- |
| user_id | TEXT | Propriétaire |
| name | TEXT | L'ancien nom, normalisé (RG-58), de 1 à 40 caractères (`CHECK`) |
| tag_id | INTEGER | Le tag vivant auquel ce nom mène |
| recorded_at | TEXT | Renommage ou fusion qui a écrit le nom ; la [purge](#supprimer-un-élément) le retire 30 jours après |

- Clé primaire `(user_id, name)` : un ancien nom par utilisateur et par nom, le dernier renommage ou la dernière fusion l'emporte. Clé étrangère `(tag_id, user_id)` vers `tags (id, user_id)` : un ancien nom ne mène qu'à un tag du même utilisateur (RG-90). Index `tag_former_names_tag` sur `tag_id`. Table `STRICT`, `WITHOUT ROWID`.
- `tag_id` est toujours un tag vivant : une fusion déplace vers la cible les anciens noms de la source, leur date gardée. Un ancien nom est retiré dès qu'un tag vivant prend ce nom (renommage, création par l'IA ou à la main).
- Seules les réponses de l'IA le suivent ([écriture](#écriture-dune-réponse-valide), [Tags](#tags)).

**item_tags** — les tags portés par un élément, créée par E3-04 (migration `00007_results.sql`).

| Champ | Type | Rôle |
| --- | --- | --- |
| item_id | TEXT (ULID) | Élément |
| tag_id | INTEGER | Tag |
| user_id | TEXT | Propriétaire, le même que celui de l'élément et du tag |

- Clé primaire `(item_id, tag_id)`. Clés étrangères `(item_id, user_id)` vers `items (id, user_id)` et `(tag_id, user_id)` vers `tags (id, user_id)` : un élément ne porte que des tags de son utilisateur, même par erreur de code (RG-90). Index `item_tags_tag` sur `tag_id`. Table `STRICT`, `WITHOUT ROWID`.
- La table n'est pas synchronisée seule : les tags d'un élément voyagent dans `Item` (`tag_ids`), et toute écriture de `item_tags` avance le `change_seq` de l'élément dans la même transaction.

**item_categories** — les catégories secondaires d'un élément (RG-50, [ADR-0052](adr/0052-categories-secondaires.md)), créée par E9-09 (change `secondary-categories`, migration `00034_item_categories.sql`). Vide à sa création : la migration n'écrit aucune ligne et n'avance pas la séquence.

| Champ | Type | Rôle |
| --- | --- | --- |
| item_id | TEXT (ULID) | Élément |
| category_id | INTEGER | Une autre catégorie que la principale |
| user_id | TEXT | Propriétaire, le même que celui de l'élément et de la catégorie |

- Clé primaire `(item_id, category_id)`. Clés étrangères `(item_id, user_id)` vers `items (id, user_id)` et `(category_id, user_id)` vers `categories (id, user_id)` : un élément n'a que des catégories de son utilisateur, même par erreur de code (RG-90). Index `item_categories_category` sur `(user_id, category_id)`. Table `STRICT`, `WITHOUT ROWID`.
- **Deux règles tenues par le store**, au même endroit pour une modification, une fusion et le résultat d'une analyse (`newFiling`, `store/item_categories.go`) : la catégorie principale (`items.category_id`) n'y est jamais ; un élément sans catégorie principale n'y a aucune ligne.
- Comme `item_tags`, la table n'est pas synchronisée seule : ces catégories voyagent dans `Item` (`secondary_category_ids`), et toute écriture avance le `change_seq` de l'élément dans la même transaction.

**item_subjects** — les sujets d'un élément (RG-34), créée par E9-10 (change `analysis-prompt-13`, migration `00035_analysis_subjects.sql`). Vide à sa création.

| Champ | Type | Rôle |
| --- | --- | --- |
| item_id | TEXT (ULID) | Élément |
| user_id | TEXT | Propriétaire, le même que celui de l'élément |
| position | INTEGER | De 1 à 3 (`CHECK`), le sujet principal d'abord |
| name | TEXT | Le nom, tel que l'IA l'a écrit, 80 caractères au plus |
| normalized_name | TEXT | Le même, normalisé comme un nom de catégorie (RG-54, `naming.CategoryKey`) |

- Clé primaire `(item_id, position)`, unicité de `(item_id, normalized_name)`, clé étrangère `(item_id, user_id)` vers `items (id, user_id)` (RG-90). Index `item_subjects_name` sur `(user_id, normalized_name)`. Table `STRICT`, `WITHOUT ROWID`.
- Remplacés à chaque analyse, supprimés avec l'élément. Aucune route ne les donne : ni synchronisés, ni cherchés, ni exportés. Les relisent le [jeu de test du prompt](prompt/eval-set.md) (`store.SubjectsAndQuestion`) et la [comparaison de deux fiches](#comparaison-de-deux-fiches) (`store.ItemsToRelate`, `store.RelatedCandidates`).

**related_items** — les paires d'éléments comparées, et les liens entre elles (RG-144, RG-145, [ADR-0053](adr/0053-relier-deux-fiches.md)), créée par E9-11 (change `related-items`, migration `00036_related_items.sql`). Vide à sa création.

| Champ | Type | Rôle |
| --- | --- | --- |
| user_id | TEXT | Propriétaire, le même que celui des deux éléments |
| older_id, newer_id | TEXT (ULID) | Les deux éléments, le premier capturé d'abord : un identifiant est tiré à la capture, donc `older_id < newer_id` (`CHECK`) est l'ordre de capture |
| state | TEXT | `linked` (un lien), `none` (sans lien, jusqu'à la prochaine analyse de l'un des deux) ou `removed` (lien retiré par l'utilisateur, pour de bon) |
| adds | TEXT, nullable | La phrase du lien : ce que l'élément le plus récent apporte. Présente pour un lien, et pour lui seul (`CHECK`) |
| prompt_version, model | INTEGER, TEXT | Ce qui a écrit la réponse ; version 0 pour une paire comparée au moment où l'un des deux est devenu privé |
| decided_at | TEXT | Date de la réponse, du retrait ou du passage en privé, jamais avant l'analyse des deux fiches |

- Clé primaire `(older_id, newer_id)`, clés étrangères `(older_id, user_id)` et `(newer_id, user_id)` vers `items (id, user_id)` (RG-90). Index `related_items_newer` sur `newer_id`. Table `STRICT`, `WITHOUT ROWID`.
- La table n'est pas synchronisée seule : les liens voyagent dans `Item` (`related`), et un lien fait, remplacé, retiré ou supprimé avance le `change_seq` de ses deux éléments dans la même transaction. Une paire sans lien n'avance rien.
- Un élément rendu privé perd ses liens : ses paires `linked` passent à `none`, phrase effacée, datées du jour, comme ses paires `none`. Redevenu public, il attend donc la prochaine analyse de l'un des deux (RG-144). Une comparaison déjà partie laisse une paire `none` elle aussi : sa réponse ne crée aucun lien. Une paire `removed` ne porte aucun texte et ne change plus. Un élément supprimé perd toutes ses paires.

**item_requests** — ce que la note de capture d'un élément demande de chercher sur le web ou de comparer à d'autres fiches, avec la dernière réponse (RG-158, [ADR-0061](adr/0061-demandes-de-la-note.md)), créée par E7-06 (change `capture-note`, migration `00038_capture_note.sql`). Une ligne au plus de chaque sorte ; vide à sa création. À part des colonnes `web_*`, qui suivent les règles de ce que Hippo cherche de lui-même.

| Champ | Type | Rôle |
| --- | --- | --- |
| user_id, item_id | TEXT | Propriétaire et élément |
| kind | TEXT | `web` (une recherche) ou `compare` (une comparaison) |
| passage | TEXT, nullable | Les passages de la note qui demandent, un par ligne : c'est lui qui dit si la note demande encore la même chose. Nul quand elle ne demande plus rien, une réponse restant |
| asked | TEXT, nullable | La question à chercher, ou les mots des fiches à comparer ; nul avec `passage` |
| state, state_at | TEXT | L'état et la date où il a commencé : `waiting`, `postponed` (attend le budget ou le plafond du web), `nothing`, `no_fiche`, `not_sent`, `answered`, ou `removed` : réponse retirée par l'utilisateur, la note demandant toujours la même chose |
| answered_passage, answered_asked, answered_at | TEXT, nullables | Ce à quoi la dernière réponse répond, et sa date ; nuls sans réponse. Une nouvelle demande peut attendre à côté |
| model, prompt_version | TEXT, INTEGER, nullables | Ce qui a écrit la réponse (RG-64) |
| sentences | TEXT (JSON), nullable | Les phrases trouvées et leurs pages, au format de `web_supplement` ; pour `web` seulement |

- Clé primaire `(item_id, kind)`, clé étrangère `(item_id, user_id)` vers `items (id, user_id)` (RG-90). Table `STRICT`, `WITHOUT ROWID`.
- Non synchronisée seule : une demande voyage dans `Item` (`requests`), et chacun de ses changements avance le `change_seq` de l'élément dans la même transaction. Une demande `removed` n'est jamais répondue.
- Écrite par l'[analyse](#écriture-dune-réponse-valide), puis par le [suivi](#demandes-de-la-note-de-capture) qui y répond. Changer la note, rendre l'élément privé ou retirer une réponse l'annule.

**compared_fiches** — les fiches qu'une demande `compare` a mises à côté de celle de l'élément, une ligne chacune, créée avec `item_requests`.

| Champ | Type | Rôle |
| --- | --- | --- |
| user_id, item_id | TEXT | Propriétaire, et l'élément dont la note demande |
| other_id | TEXT | L'autre élément, jamais le même (`CHECK`) |
| position | INTEGER | Sa place dans la réponse |
| aspects | TEXT (JSON) | Ce que chacune dit d'un même point : `[{"aspect", "here", "other"}]`, une chaîne vide pour celle qui ne le dit pas |

- Clé primaire `(item_id, other_id)`, clés étrangères vers `items (id, user_id)` des deux côtés (RG-90). Index `compared_fiches_other` sur `other_id`. Table `STRICT`, `WITHOUT ROWID`.
- **Une ligne part avec l'autre élément** : rendu privé ou supprimé, il quitte toutes les comparaisons dans la même écriture (RG-12, RG-79), et les éléments qui le citaient reviennent à la synchronisation suivante. Une demande qui n'a plus aucune fiche passe de `answered` à `no_fiche`, garde son état si elle en attend une nouvelle, ou disparaît quand la note ne demande plus rien. Redevenu public, l'élément ne revient dans aucune.

**analysis_calls** — les **appels directs** des analyses immédiates, créée par E3-06 à E3-08 (change `analyze-and-retry`, migration `00009_analysis_calls.sql`). Une ligne par appel qui a reçu une réponse, pour la [dépense du mois](#tokens-et-coût) (RG-80, RG-81). Non synchronisée vers l'appli : ni `updated_at` ni `change_seq`.

| Champ | Type | Rôle |
| --- | --- | --- |
| id | TEXT (ULID) | Identifiant de l'appel |
| user_id | TEXT | Propriétaire (clé étrangère vers `users`) |
| item_id | TEXT (ULID) | Élément analysé, sans clé étrangère : l'élément peut être purgé (RG-79), son coût reste compté. Un identifiant seul, jamais de contenu |
| model, prompt_version, envelope_version | TEXT, INTEGER, INTEGER | Ceux avec lesquels la requête a été construite (RG-64) |
| input_tokens, output_tokens, cache_creation_input_tokens, cache_read_input_tokens | INTEGER | Tokens de la réponse ; `cache_creation_input_tokens` additionne les écritures en cache de 5 minutes et d'1 heure |
| cost_usd | REAL | Coût au plein tarif ([formule](#tokens-et-coût)), écrit une seule fois, avec la ligne |
| created_at | TEXT | Envoi de l'appel ; l'appel compte dans le mois de Paris de son envoi (RG-81) |

Tous les champs sont `NOT NULL`. Index `analysis_calls_user_created` sur `(user_id, created_at)`, pour la dépense du mois. Table `STRICT`. Un appel sans réponse n'écrit aucune ligne ([coût de l'analyse immédiate](#analyse-immédiate)).

**feeds** — les **sources de veille** d'un utilisateur (RG-110), créée par E8-01 (change `news-collect`, migration `00015_news.sql`). Non synchronisée : ni `change_seq`, ni marque de suppression.

| Champ | Type | Rôle |
| --- | --- | --- |
| id, user_id | INTEGER, TEXT | Clé et propriétaire |
| key | TEXT | La source dans le **catalogue**, ou `own-` et 12 caractères au hasard pour une source ajoutée par son adresse ; unique par utilisateur, jamais renommée ni réutilisée |
| name | TEXT | Nom affiché |
| media | TEXT | Le **média** de la source, compté par RG-115 ; ajouté par E8-02 (migration `00017_editions.sql`), égal au nom pour les sources existantes |
| section | TEXT | `general` (Actualités) ou `tech` (Ta veille) |
| url | TEXT | Adresse du flux |
| site | TEXT | Hôte du site, à afficher ; vide par défaut |
| language | TEXT, nullable | Langue de la source (`fr`, `en`) ; nulle : pas connue |
| own_address | INTEGER (0/1) | 1 = adresse changée par l'utilisateur : le catalogue ne la corrige plus ; 0 par défaut |
| link_only | INTEGER (0/1) | 1 = source en lien seul (RG-112) : posé par le catalogue ou par un refus constaté ; un démarrage ne le retire jamais (RG-127) |
| active | INTEGER (0/1) | 0 = **coupée**, jamais lue (RG-127) ; 1 par défaut |
| etag, last_modified | TEXT, nullable | Validateurs donnés par le site, pour la requête suivante |
| last_attempt_at | TEXT, nullable | Dernière lecture, réussie ou non ; nulle = à lire tout de suite |
| last_success_at | TEXT, nullable | Dernière lecture réussie |
| failing_since, failure_reason | TEXT, nullable | Début de l'échec en cours, et classe du dernier échec ; nuls ou renseignés ensemble (`CHECK`) |
| last_article_at | TEXT, nullable | Date du dernier article annoncé, gardé ou non ; nulle : pas connue |

`site`, `language`, `own_address` et `last_article_at` viennent d'E8-05 (change `news-sources`, migration `00025_news_choices.sql`). Cette migration efface aussi une fois les validateurs de toutes les sources : sans cela, un site où rien ne change répondrait toujours `304`, et `last_article_at` resterait vide. Elle ne supprime ni source, ni article, ni édition.

**topics** — les **thèmes suivis** d'un utilisateur (RG-126), créée par la même migration `00025_news_choices.sql`. Une ligne est un thème suivi ; ne plus le suivre la supprime. Non synchronisée.

| Champ | Type | Rôle |
| --- | --- | --- |
| id, user_id | INTEGER, TEXT | Clé et propriétaire. Un `id` n'est jamais réattribué : une demande ancienne ne peut pas atteindre un autre thème |
| key | TEXT, nullable | Le thème dans le catalogue, unique par utilisateur ; nulle : créé par l'utilisateur |
| name | TEXT | Nom, 1 à 40 caractères |
| name_key | TEXT | Nom sans casse ni accents, unique par utilisateur |
| text | TEXT | Ce qui intéresse l'utilisateur et ce qu'il ne veut pas, 1 à 500 caractères |
| created_at | TEXT | Début du suivi |
| weight | TEXT | **Poids du thème** (RG-141) : `more`, `normal` ou `less`, 3, 2 ou 1 places dans Ta veille ; `normal` au suivi, changé par l'utilisateur seul (`CHECK`). Ajouté par E8-09 (change `dismiss-learns`, migration `00030_dismiss_learns.sql`), à `normal` pour les thèmes déjà suivis. Jamais envoyé à l'IA |
| less_declined_at | TEXT, nullable | Quand l'utilisateur a refusé la **proposition « Moins »** de ce thème (RG-141) ; nulle : jamais. Même migration. Un thème suivi de nouveau est une autre ligne : il repart à `normal`, sans refus |

**feed_topics** — les liens entre les thèmes et leurs sources (RG-126), créée par la même migration. Clé primaire `(topic_id, feed_id)`, plus `user_id`. Non synchronisée.

- Clés étrangères `(topic_id, user_id)` vers `topics` et `(feed_id, user_id)` vers `feeds` : la base refuse un lien entre deux utilisateurs (RG-90).
- Un thème supprimé emporte ses liens (`ON DELETE CASCADE`), jamais ses sources.

**feed_entries** — les **articles de veille** (RG-113, [ADR-0041](adr/0041-articles-de-veille-a-part.md)), créée par la même migration. Non synchronisée ; une suppression ne laisse aucune marque.

| Champ | Type | Rôle |
| --- | --- | --- |
| id, user_id | INTEGER, TEXT | Clé et propriétaire |
| feed_id | INTEGER | Source qui a annoncé l'article |
| link_only | INTEGER (0/1) | Copie de celui de la source |
| url, normalized_url | TEXT | Lien annoncé, et sa forme normalisée (RG-05), unique par source |
| title | TEXT | Texte brut, 300 caractères au plus |
| summary | TEXT, nullable | Texte brut, 1 000 caractères au plus ; toujours nul en lien seul |
| published_at | TEXT | Date de publication annoncée, jamais après le relevé |
| collected_at | TEXT | Premier relevé de l'article |

- Clé étrangère `(feed_id, user_id, link_only)` vers `feeds (id, user_id, link_only)`, en `ON UPDATE CASCADE` : un article appartient à l'utilisateur de sa source (RG-90) et porte le même `link_only` qu'elle. Avec un `CHECK`, la base refuse elle-même le résumé d'une source en lien seul.
- Tables `STRICT`. Pas d'index pour la suppression : un parcours par jour d'environ 30 000 lignes.

**editions** — les **éditions** du matin d'un utilisateur (RG-114), créée par E8-02 (change `news-edition`, migration `00017_editions.sql`).

| Champ | Type | Rôle |
| --- | --- | --- |
| id, user_id | INTEGER, TEXT | Clé et propriétaire |
| date | TEXT | Jour de Paris, `AAAA-MM-JJ` ; unique par utilisateur |
| made_at | TEXT | Fabrication de l'édition ; un article relevé après est nouveau pour la suivante |
| unread | INTEGER (0/1) | 1 = les sources n'ont pas pu être lues |
| read_at | TEXT, nullable | Première fois que l'utilisateur a marqué l'édition lue (RG-123), à l'heure du serveur ; nul : pas lue. Sans rapport avec `unread`. Ajouté par E8-03 (change `news-today`, migration `00021_edition_read.sql`) |
| followed_quiet | INTEGER, nullable | Nombre de **nouvelles suivies** sans suite ce matin-là (RG-116, RG-129) ; nul quand l'IA n'a pas pu chercher la suite de toutes. Ajouté par E8-06 (change `news-follow`, migration `00027_news_follow.sql`) avec la valeur 0 : les éditions déjà gardées ne suivaient rien |

**edition_stories** — les **groupes** d'une édition, ou ses **événements** quand l'IA les a triés, créée par la même migration. `title`, `importance` et `topic` viennent de la migration `00020_edition_text.sql` (change `news-writing`), `topic_name` de `00025_news_choices.sql` (change `news-sources`) ; les quatre sont nuls dans une édition sans IA (RG-116).

| Champ | Type | Rôle |
| --- | --- | --- |
| id, user_id | INTEGER, TEXT | Clé et propriétaire |
| edition_id | INTEGER | Édition |
| section | TEXT | `general` ou `tech` |
| position | INTEGER | Place dans la section, à partir de 1 |
| title | TEXT, nullable | Titre écrit par l'IA, 120 caractères au plus ; nul : le titre du premier article en tient lieu |
| importance | TEXT, nullable | `info`, `notable`, `important` ou `major` (RG-117) ; Actualités seulement |
| topic | TEXT, nullable | Clé du **thème suivi** (RG-118), 40 caractères au plus ; Ta veille seulement. `theme-1`, `theme-2`… pour un thème créé par l'utilisateur |
| topic_name | TEXT, nullable | Nom du thème ce matin-là (RG-126), 1 à 40 caractères. La migration l'a écrit pour les cinq thèmes de départ ; nul pour une clé qu'elle ne connaît pas |
| read | INTEGER (0/1) | **Événement lu** (RG-123) : par son écran, un geste ou « J'ai terminé ». Ajouté par E8-07 (change `edition-redesign`, migration `00028_edition_redesign.sql`), à 1 pour les événements des éditions déjà lues |
| dismissed | INTEGER (0/1) | **Événement écarté** (« Pas pour moi », RG-133). Même migration, à 0. Depuis E8-09 (change `dismiss-learns`), il pèse sur les tris des 7 éditions suivantes ([les écarts qui pèsent](#les-écarts-qui-pèsent)) |
| topic_id | INTEGER, nullable | L'`id` du thème suivi ce matin-là, dans Ta veille ; nul sans thème. La clé `theme-N` d'un thème créé change quand un autre est oublié : `topic_id`, lui, ne change pas. Sans clé vers `topics` : l'`id` d'un thème oublié n'est jamais réattribué, et l'édition lui survit. Ajouté par E8-09 (migration `00030_dismiss_learns.sql`), qui le remplit pour les thèmes du catalogue de l'utilisateur, pas pour un `theme-N` |

L'`id` d'un événement le nomme dans l'API (`EditionStory.id`), avec le jour et le `made_at` de son édition (change `edition-redesign`, design D1). Ses deux états partent avec la ligne quand l'édition est supprimée : ni date de lecture, ni marque ne restent (RG-124).

**edition_articles** — les articles d'un groupe, créée par la même migration. Clé primaire `(story_id, position)`, sans `id`.

| Champ | Type | Rôle |
| --- | --- | --- |
| user_id | TEXT | Propriétaire |
| story_id | INTEGER | Groupe |
| position | INTEGER | Place dans le groupe, à partir de 1 : le premier publié d'abord |
| source, media | TEXT | Noms de la source et de son média, ce matin-là |
| title, url, published_at | TEXT | Titre, lien et date de publication, ce matin-là |
| normalized_url | TEXT | Lien normalisé (RG-05) : une page déjà donnée ne revient pas |
| link_only | INTEGER (0/1) | 1 = l'IA ne peut pas lire cet article : sa source est en lien seul, une source en lien seul a annoncé la même page, ou son site a refusé ce matin-là (RG-112, RG-121). Ajoutée par E8-04 (migration `00023_news_keep.sql`), qui ne marque les éditions déjà gardées que d'après leurs sources : la réponse des sites n'avait pas été enregistrée |

**edition_sentences** — les phrases écrites par l'IA sur un événement, créée par la migration `00020_edition_text.sql`. Clé primaire `(story_id, position)`.

| Champ | Type | Rôle |
| --- | --- | --- |
| user_id | TEXT | Propriétaire |
| story_id | INTEGER | Événement |
| position | INTEGER | Place dans l'événement, à partir de 1 : la plus importante d'abord |
| text | TEXT | La phrase, 300 caractères au plus |
| kind | TEXT | `fact`, ou `disagreement` pour un **désaccord** d'une suite (RG-129). Ajouté par E8-06 (migration `00027_news_follow.sql`) avec la valeur `fact` : les phrases déjà gardées sont des faits |

**edition_sentence_sources** — les articles dont vient une phrase (RG-119), créée par la même migration. Clé primaire `(story_id, sentence, article)`.

| Champ | Type | Rôle |
| --- | --- | --- |
| user_id | TEXT | Propriétaire |
| story_id | INTEGER | Événement |
| sentence | INTEGER | Place de la phrase dans l'événement |
| article | INTEGER | Place de l'article dans l'événement |

- Les cinq tables sont `STRICT` et non synchronisées. Une suppression ne laisse aucune marque.
- `edition_articles` est une **copie**, sans clé vers `feed_entries` : un article qui change de titre ou qui est supprimé ne change pas l'édition. `topic_name` aussi : un thème renommé ou arrêté ne change aucune édition passée.
- Clés étrangères `(edition_id, user_id)` et `(story_id, user_id)`, en `ON DELETE CASCADE` : un groupe et tout ce qu'il contient sont à l'utilisateur de l'édition (RG-90), et partent avec elle.
- `edition_sentence_sources` a deux autres clés, en cascade aussi : vers la phrase, et `(story_id, article)` vers `edition_articles`. La base refuse donc elle-même une source prise dans un autre événement (RG-119).
- Rien ne marque l'événement à la une, c'est le premier de Ta veille, ni une édition sans IA, qui n'a ni importance, ni thème, ni phrase.
- Le nombre de médias d'un groupe se compte sur ses lignes ; il n'est pas stocké.

**edition_close_stories** — les **proches d'un écart** d'une édition (RG-140), créée par E8-09 (change `dismiss-learns`, migration `00030_dismiss_learns.sql`) : les événements que l'IA a mis de côté parce qu'ils continuent un événement écarté ou lui ressemblent. À part des événements : ni titre, ni phrase, ni état, ni place, ni temps de lecture.

| Champ | Type | Rôle |
| --- | --- | --- |
| id, user_id | INTEGER, TEXT | Clé et propriétaire |
| edition_id | INTEGER | Édition ; clé `(edition_id, user_id)` vers `editions`, en `ON DELETE CASCADE` |
| section | TEXT | `general` ou `tech` |
| position | INTEGER | Place dans la section, de 1 à 10, dans l'ordre de la réponse ; unique par édition et section |
| dismissed_story_id | INTEGER, nullable | L'événement écarté auquel il ressemble (`edition_stories.id`), en `ON DELETE SET NULL` : nul quand cet événement est effacé avec son édition, ou que son édition est refaite. Le store n'y écrit qu'un événement du même utilisateur, et la lecture joint aussi sur `user_id` (RG-90). Rien de l'écarté n'est copié : son jour, son `made_at` et son titre affiché sont lus par la clé (RG-124) |

**edition_close_articles** — les articles d'un proche d'un écart, créée par la même migration : les colonnes d'`edition_articles`, `link_only` compris, mais la clé vers le proche s'appelle `close_story_id`, pour n'être jamais lue comme un `edition_stories.id`. Clé primaire `(close_story_id, position)`, clé `(close_story_id, user_id)` vers `edition_close_stories`, en `ON DELETE CASCADE`. Ses pages sont données par l'édition : les éditions suivantes ne les reprennent pas (RG-114), même après que l'écarté est remis.

- Les deux tables sont `STRICT` et non synchronisées ; elles sont écrites dans la transaction de l'édition (`store.SaveEdition`), entières ou pas du tout, et partent avec elle.

**follows** — les **nouvelles suivies** d'un utilisateur (RG-128, [ADR-0048](adr/0048-copie-des-nouvelles-suivies.md)), créée par E8-06 (change `news-follow`, migration `00027_news_follow.sql`).

| Champ | Type | Rôle |
| --- | --- | --- |
| seq, user_id | INTEGER, TEXT | Clé interne, jamais répondue, et propriétaire |
| id | TEXT (ULID) | Identifiant choisi par l'appli, unique par utilisateur : le même chez un autre utilisateur est une autre nouvelle suivie (RG-90) |
| origin_date, origin_made_at, origin_section, origin_position | TEXT, TEXT, TEXT, INTEGER | L'événement suivi, tel que l'appli l'a nommé : le jour et la fabrication de son édition, `general` ou `tech`, sa place dans la section à partir de 1. Sans clé vers `editions` : la nouvelle suivie survit à l'édition. Unique par utilisateur : un événement se suit une fois |
| title | TEXT | Titre affiché de sa dernière étape |
| created_at | TEXT | Création, à l'heure du serveur |
| last_step_date, steps | TEXT, INTEGER | Jour de sa dernière étape, et nombre d'étapes de son fil : une étape ne fait que s'ajouter, l'appli compare ce nombre |
| quiet_mornings | INTEGER | **Matins calmes** depuis sa dernière suite ou sa reprise, de 0 à 14 |
| stopped_at, stopped_by | TEXT, TEXT, nullables ensemble | **Arrêtée** : quand, et par qui, `user` ou `quiet` (après 14 matins calmes) ; nuls tant qu'elle est suivie |

**follow_steps** — le **fil** d'une nouvelle suivie, créée par la même migration. Clé primaire `(follow_seq, date)` : une étape par matin.

| Champ | Type | Rôle |
| --- | --- | --- |
| user_id, follow_seq | TEXT, INTEGER | Propriétaire et nouvelle suivie ; clé `(follow_seq, user_id)` vers `follows`, en `ON DELETE CASCADE` |
| date | TEXT | Jour de l'édition de l'étape, à Paris |
| body | TEXT (JSON) | **Copie** de l'événement ce matin-là, refusée par la base si ce n'est pas du JSON (`json_valid`) : `title` (écrit, `""` sans), `section`, `importance`, `topic`, `topic_name`, `sentences` (`text`, `kind`, `sources`) et `articles` (`media`, `title`, `url`, `published_at`, `link_only`). Écrite une fois, lue entière, jamais cherchée ni modifiée |

**edition_story_follows** — le lien d'une **suite** à sa nouvelle suivie (RG-129), créée par la même migration. `story_id` est la clé primaire : un événement continue une nouvelle suivie au plus.

| Champ | Type | Rôle |
| --- | --- | --- |
| story_id, user_id | INTEGER, TEXT | L'événement ; clé `(story_id, user_id)` vers `edition_stories`, en `ON DELETE CASCADE` : le lien part avec l'édition |
| follow_seq | INTEGER | La nouvelle suivie ; clé `(follow_seq, user_id)` vers `follows`, sans action : la base refuse d'effacer une nouvelle suivie qu'une édition gardée relie |

- Les trois tables sont `STRICT` et non synchronisées ; aucune écriture n'avance la séquence. Leurs clés composites lient chaque ligne à l'utilisateur de la nouvelle suivie (RG-90).
- Le fil est une copie, comme `edition_articles` : il garde ce que les éditions ont dit de l'événement après leur suppression (RG-124, ADR-0048). Une suite est écrite après les autres événements de sa section.
- Une nouvelle suivie n'est pas un élément : rien d'elle n'est dans la recherche, la synchronisation, l'export ni le batch de la nuit.

**edition_gestures** — les **gestes de l'édition** d'un utilisateur (RG-134), créée par E8-07 (change `edition-redesign`, migration `00028_edition_redesign.sql`). Une ligne pour un utilisateur qui a changé le réglage ; sans ligne, les valeurs par défaut : `read` à droite, `dismiss` à gauche. `STRICT, WITHOUT ROWID`, non synchronisée.

| Champ | Type | Rôle |
| --- | --- | --- |
| user_id | TEXT | Clé primaire et propriétaire |
| right_action, left_action | TEXT | Action du balayage vers la droite et vers la gauche : `read`, `keep`, `follow`, `dismiss` ou `none`. Nommées ainsi parce que `RIGHT` et `LEFT` sont des mots réservés de SQLite |

**item_gestures** — les **gestes de « À lire »** d'un utilisateur (RG-137), créée par E9-07 (change `reading-gestures`, migration `00029_reading_gestures.sql`). Une ligne pour un utilisateur qui a changé le réglage ; sans ligne, les valeurs par défaut : `read` à droite, `pin` à gauche. `STRICT, WITHOUT ROWID`, non synchronisée. À part d'`edition_gestures` : les actions des deux réglages diffèrent.

| Champ | Type | Rôle |
| --- | --- | --- |
| user_id | TEXT | Clé primaire et propriétaire |
| right_action, left_action | TEXT | Action du balayage d'une carte vers la droite et vers la gauche : `read`, `pin`, `annotate`, `correct` ou `none`. Nommées comme celles d'`edition_gestures` |

**edition_calls** — les **appels d'édition** (RG-121, [ADR-0044](adr/0044-edition-en-appels-directs.md)), créée par E8-02 (change `news-writing`, migration `00019_edition_calls.sql`). Une ligne par appel, écrite **avant** son départ, pour le plafond des éditions et la [dépense du mois](#tokens-et-coût). Non synchronisée.

| Champ | Type | Rôle |
| --- | --- | --- |
| id, user_id | INTEGER, TEXT | Clé et propriétaire |
| date | TEXT | Jour de Paris de l'édition, `AAAA-MM-JJ` |
| step | TEXT | `sort_general`, `sort_tech`, `write_general`, `write_tech` : le tri ou la rédaction d'une section |
| input_tokens, output_tokens | INTEGER, nullable | Tokens de la réponse, 0 pour un refus du service ; nuls tant que l'appel n'est pas réglé |
| cost_usd | REAL | Le coût le plus élevé possible, puis le vrai |
| created_at | TEXT | Départ de l'appel ; il compte dans le mois de Paris de son départ |

- Table `STRICT`. Index `edition_calls_user_created` sur `(user_id, created_at)`.
- Aucune clé vers `editions` : le coût d'un mois survit à ses éditions, supprimées après 30 jours. Les lignes sont gardées.

**transcription_calls** — les envois du son d'un reel à la transcription (RG-106, [ADR-0047](adr/0047-voix-des-reels-par-voxtral.md)), créée par E7-04 (change `reel-voice`, migration `00026_reel_voice.sql`). Une ligne par envoi, écrite **avant** son départ, pour la [dépense du mois](#tokens-et-coût). Non synchronisée.

| Champ | Type | Rôle |
| --- | --- | --- |
| id, user_id | INTEGER, TEXT | Clé et propriétaire |
| item_id | TEXT | L'élément, par son seul identifiant : le coût survit à sa suppression |
| model | TEXT | Modèle demandé |
| seconds | REAL, nullable | Secondes entendues, 0 pour un refus du service ; nulles tant que l'envoi n'est pas réglé |
| cost_usd | REAL | Le coût le plus élevé possible, puis le vrai |
| created_at | TEXT | Départ du son ; il compte dans le mois de Paris de son départ |

- Table `STRICT`. Index `transcription_calls_user_created` sur `(user_id, created_at)`. Les lignes sont gardées.

**screen_calls** — les appels de la lecture de l'écran d'un reel à l'IA d'analyse (RG-107, [ADR-0050](adr/0050-images-des-reels.md)), créée par E7-04 (change `reel-images`, migration `00031_reel_screen.sql`). Une ligne par appel, écrite **avant** son départ, pour la [dépense du mois](#tokens-et-coût). Non synchronisée.

| Champ | Type | Rôle |
| --- | --- | --- |
| id, user_id | INTEGER, TEXT | Clé et propriétaire |
| item_id | TEXT | L'élément, par son seul identifiant : le coût survit à sa suppression |
| step | TEXT | `choose` (le repérage sur les planches) ou `read` (la lecture des images choisies) |
| model | TEXT | Modèle demandé |
| input_tokens, output_tokens | INTEGER, nullables | Tokens de la réponse, 0 pour un refus du service ; nuls tant que l'appel n'est pas réglé |
| cost_usd | REAL | Le coût le plus élevé possible, puis le vrai, jamais au-dessus du premier |
| created_at | TEXT | Départ de l'appel ; il compte dans le mois de Paris de son départ |

- Table `STRICT`. Index `screen_calls_user_created` sur `(user_id, created_at)`. Les lignes sont gardées.

**comparison_calls** — les comparaisons de deux fiches par l'IA (RG-144, [ADR-0053](adr/0053-relier-deux-fiches.md)), créée par E9-11 (change `related-items`, migration `00036_related_items.sql`). Une ligne par comparaison, écrite **avant** son départ, pour la [dépense du mois](#tokens-et-coût). Non synchronisée.

| Champ | Type | Rôle |
| --- | --- | --- |
| id, user_id | INTEGER, TEXT | Clé et propriétaire |
| item_id | TEXT | L'élément comparé, qui paie, par son seul identifiant : le coût survit à sa suppression |
| analyzed_at | TEXT | L'analyse de cet élément que la comparaison suit : trois comparaisons au plus pour chacune, celles que la note demande à part |
| other_id | TEXT | L'autre élément |
| model | TEXT | Modèle demandé |
| input_tokens, output_tokens | INTEGER, nullables | Tokens de la réponse, 0 pour un refus du service ; nuls tant que la comparaison n'est pas réglée |
| cost_usd | REAL | Le coût le plus élevé possible, puis le vrai, jamais au-dessus du premier |
| created_at | TEXT | Départ de la comparaison ; elle compte dans le mois de Paris de son départ |
| asked | INTEGER | 1 pour une comparaison que la note de capture demande (RG-158), 0 sinon ; ajoutée par E7-06 (migration `00038_capture_note.sql`), 0 pour les lignes d'avant. Elle compte dans la dépense du mois comme les autres |

- Table `STRICT`. Index `comparison_calls_month` sur `(user_id, created_at)`. Les lignes sont gardées.

**web_calls** — les recherches sur internet de l'IA (RG-143, [ADR-0055](adr/0055-complement-web-a-part.md)), créée par E9-12 (change `web-supplement`, migration `00037_web_supplement.sql`). Une ligne par appel, écrite **avant** son départ, pour la [dépense du mois](#tokens-et-coût). Non synchronisée. Ni la question, ni les mots cherchés, ni une adresse n'y sont.

| Champ | Type | Rôle |
| --- | --- | --- |
| id, user_id | INTEGER, TEXT | Clé et propriétaire |
| item_id | TEXT | L'élément cherché, qui paie, par son seul identifiant : le coût survit à sa suppression |
| analyzed_at | TEXT | L'analyse de cet élément que la recherche suit : deux appels au plus pour chacune, ceux que la note demande à part |
| model | TEXT | Modèle demandé |
| searches | INTEGER, nullable | Nombre de recherches facturées dans cet appel ; nul tant qu'il n'est pas réglé |
| input_tokens, output_tokens | INTEGER, nullables | Tokens de la réponse, 0 pour un refus du service ; nuls tant que l'appel n'est pas réglé |
| cost_usd | REAL | Le coût le plus élevé attendu, puis le vrai, même au-dessus du premier |
| created_at | TEXT | Départ de l'appel ; il compte dans le mois de Paris de son départ |

- `asked` (INTEGER, E7-06, migration `00038_capture_note.sql`) : 1 pour une recherche que la note de capture demande (RG-158), 0 sinon et pour les lignes d'avant. Elle compte dans la dépense du mois comme les autres.
- Table `STRICT`. Index `web_calls_month` sur `(user_id, created_at)`. Les lignes sont gardées.

**shopping_lines** — les **lignes** de la [liste de courses](#liste-de-courses) d'un utilisateur (RG-109), créée par E7-05 (change `shopping-list`).

| Champ | Type | Rôle |
| --- | --- | --- |
| seq | INTEGER | Clé (`AUTOINCREMENT`) et ordre d'arrivée ; une ligne mise à jour garde le sien |
| id, user_id | TEXT | ULID choisi par l'appli, et propriétaire ; uniques ensemble |
| item_id, recipe_title | TEXT, nullable | La recette de la ligne et son titre, copié à l'ajout ; nuls pour une ligne tapée à la main |
| portions | INTEGER, nullable | Les portions choisies (RG-108), au moins 1 ; nul quand la fiche ne donne pas un nombre unique, et pour une ligne tapée à la main |
| factor | REAL, nullable | Ce qui multiplie la quantité de cette ligne, plus de 0 ; nul pour une ligne tapée à la main. Propre à la ligne : un ingrédient qu'une réanalyse a retiré de la fiche garde le sien quand les portions changent |
| name | TEXT | Le nom de l'ingrédient, ou le texte tapé |
| quantity | TEXT, nullable | Le texte de la fiche, jamais recalculé : l'appli additionne les quantités exactes, puis arrondit |
| ticked | INTEGER (0/1) | 1 = cochée |

**shopping_change_ids** — les **changements** déjà appliqués à la liste (`user_id`, `id`, `applied_at`, clé primaire `(user_id, id)`), créée par la même migration. Un changement renvoyé est passé (RG-102). Les lignes de plus de 30 jours partent dans la transaction du changement suivant.

- Les deux tables sont `STRICT` et non synchronisées ; une ligne retirée part aussitôt, sans marque.
- `item_id` n'a pas de clé vers `items` : une recette supprimée laisse ses lignes (RG-79), et elles ne bloquent pas la purge de sa marque.
- Un `CHECK` refuse une ligne qui n'aurait qu'une moitié de recette.


**Autres tables**

- **settings** : réglages par utilisateur, un texte par clé (`user_id`, `key`, `value`, tous `NOT NULL`, clé primaire `(user_id, key)`, table `STRICT`), créée par E4-06 (migration `00011_review.sql`). Pas synchronisée : ni `change_seq`, ni `updated_at`, et son écriture n'avance pas la séquence. Trois clés. Deux au format des autres dates : `last_review_at`, la **date de revue** (RG-71), absente avant la première revue, écrite par `store.UpdateLastReview` seulement ; `news_started` (change `news-sources`), le jour où l'utilisateur a reçu la [liste de départ](#relevé-des-sources-de-veille), écrite une seule fois par `store.ApplyCatalogue`. La troisième, `celebrated_hundred` (change `hundredth-item`, 27 décembre 2026), est la dernière **centaine** fêtée (RG-153) : `300`, ou `300 01JB…`, la centaine puis le **nom de la fin de revue** à qui elle a été répondue ; absente avant la première centaine, écrite par `store.UpdateLastReview` seulement, avec la date ou sans elle ([Terminer](#revue)). La migration `00039_celebrated_hundred.sql` y a mis, pour chaque utilisateur, la centaine déjà atteinte, sans nom : celles d'avant ne se fêtent pas, et aucun élément n'est synchronisé de nouveau.
- **sync_sequence** : une seule ligne (`id = 1`), la valeur courante de la séquence de modification (`value`). Elle n'avance que par une seule fonction du store, dans la transaction de l'écriture ([conventions du backend](dev/conventions-backend.md#stockage-sqlite)). `purged_through` (E4-05, migration `00010_edit_and_delete.sql`, 0 par défaut) est l'**horizon de purge** : le plus grand `change_seq` d'une marque de suppression déjà purgée. Seule la purge le relève, jamais ne le baisse, et elle n'avance pas `value` ([synchronisation](#lecture-recherche-et-synchronisation)).
- **database_epoch** : une seule ligne (`id = 1`), l'**époque de la base**, 128 bits aléatoires en hexadécimal minuscule, créée par E4-09 (migration `00008_reading.sql`). Le service ne l'écrit jamais ; chaque sauvegarde en écrit une nouvelle dans sa copie seulement ([Sauvegardes](dev/conventions-backend.md#sauvegardes)). Un jeton ou un curseur de synchronisation d'une autre époque est refusé ([synchronisation](#lecture-recherche-et-synchronisation)). Commune à toute la base, comme `sync_sequence` : pas de `user_id`.
- **items_fts**, **items_fts_rowids** : l'index de recherche, ci-dessous.

**items_fts** — l'**index de recherche** de la recherche plein texte (RG-95, [ADR-0024](adr/0024-recherche.md)), créé par E4-01 (migration `00008_reading.sql`). Table virtuelle FTS5 sur cinq colonnes : `title`, `search_text`, `user_note`, `annotations` et `tags` (les noms des tags non supprimés de l'élément, séparés par une espace). La colonne `search_text` de l'index porte aussi les phrases du complément web et celles trouvées à la demande de la note (`search_text || ' ' || web_text`, RG-158), avec le poids de la fiche ; `items.search_text` ne les contient jamais (RG-143). Pour un élément qui a des passages de l'utilisateur, elle porte `shown_text` à la place de `search_text` (RG-164, change `fiche-passages`) : ses mots se trouvent, le texte de Hippo qu'il a remplacé ou retiré ne se trouve plus. Ni la question, ni une ligne de comparaison ne sont cherchées. Tokenizer `unicode61 remove_diacritics 2` : casse et accents ignorés, pour l'index comme pour la requête.

- **Sans contenu** (`content = ''`, `contentless_delete = 1`) : l'index garde les mots et les tailles de colonnes dont bm25 a besoin, pas une seconde copie du texte ; une ligne se supprime par son rowid. Rien ne relit le texte dans l'index : l'API répond depuis `items`.
- **Une ligne exactement par élément non supprimé**, sous le rowid que lui donne la table de correspondance `items_fts_rowids` (`fts_rowid INTEGER PRIMARY KEY`, `item_id` unique, `STRICT`) : une ligne par élément, supprimé ou non, créée avec lui. Pourquoi une table à part : `items` a une clé `TEXT`, donc un rowid implicite, que `VACUUM` et `VACUUM INTO` (chaque sauvegarde) peuvent renuméroter ; une clé `INTEGER PRIMARY KEY` explicite est gardée par toute copie, et une sauvegarde restaurée se cherche comme avant.
- Ni `items_fts` ni `items_fts_rowids` n'ont de `user_id` : ce sont des structures d'index de `items`, jamais lues seules ; chaque recherche joint `items` et filtre `items.user_id` (RG-90).
- **Triggers** : l'index est tenu à jour dans la transaction de chaque écriture, par des triggers SQL sur `items` (insertion ; mise à jour de `title`, `search_text`, `shown_text`, `web_text`, `user_note`, `annotations` ou du passage à supprimé ; suppression définitive), sur `item_tags` (tag attaché, détaché, remplacé par la fusion d'un tag) et sur `tags` (renommé, supprimé). Une écriture qui ne change rien de cherché (statut, confidentialité, lecture, dates) ne touche pas l'index (clause `WHEN`). Ce sont les seuls triggers du schéma, et ils ne lisent ni n'écrivent `sync_sequence` ni `change_seq` : l'index n'est pas synchronisé ([conventions du backend](dev/conventions-backend.md#stockage-sqlite)). Leur texte en vigueur est celui de la migration `00037_web_supplement.sql` (celle de 00008 pour la suppression définitive).
- **Remplissage** : la migration remplit l'index à partir des éléments existants, avant de créer les triggers ; elle n'avance aucune séquence. Un élément capturé avant la migration se trouve donc comme les autres.
- Pas d'index de préfixe : à l'échelle de la V1, chercher un début de mot parcourt une plage de l'index en quelques millisecondes. Une migration pourra l'ajouter.

Les migrations sont versionnées et appliquées au démarrage.

## Pipeline d'analyse

Un élément passe par cinq étapes ; l'étape 3 appelle l'IA une fois par nuit, en un seul batch, hors analyse immédiate. Après l'étape 5, en appel direct, une réponse rejetée est [redemandée une fois](#réponse-rejetée-redemandée-tout-de-suite) et une fiche incomplète a droit à une [seconde passe](#contrôle-de-la-fiche-et-seconde-passe). Le cycle de vie complet est dans le [document métier](metier.md#4-cycle-de-vie-dun-élément).

1. **Capture** — `POST /api/items` crée l'élément en `queued` et répond tout de suite (RG-01 à RG-06).
2. **Extraction** — en arrière-plan, juste après : page web via go-readability, texte d'un PDF, titre, chaîne, durée et description d'une vidéo YouTube (sans transcription en V1), légende d'un reel ou d'une publication Instagram (RG-104), rien pour une image ou une note. Repli sur les métadonnées `og:*` (ou le titre du PDF) en cas d'échec ; l'élément passe toujours à `extracted` (RG-20 à RG-28). Détail ci-dessous, [Extraction d'un élément](#extraction-dun-élément).
3. **Envoi du batch** — une fois par nuit, à l'heure de Paris (`BATCH_SCHEDULE`, 2 h par défaut), les éléments `extracted`, **ni privés ni en lien seul**, de chaque utilisateur partent dans un seul batch, 200 au maximum et 200 Mio au plus, après les gardes (clé d'API, batch sans coût, budget) (RG-30 à RG-32, RG-81). Les images partent en copie réduite et sans métadonnées (RG-38). Statut `submitted`. Détail ci-dessous, [Envoi du batch de la nuit](#envoi-du-batch-de-la-nuit).
4. **Suivi** — l'état de chaque batch en cours est demandé à Anthropic au démarrage, toutes les 15 minutes, et juste avant les gardes de la passe de nuit, jusqu'à la fin du batch (24 h au maximum). Des résultats qu'Anthropic ne sert plus ferment le batch. Détail ci-dessous, [Suivi du batch et résultats](#suivi-du-batch-et-résultats).
5. **Résultats** — lecture ligne par ligne, validation puis écriture, création des propositions, normalisation et réutilisation des tags, gestion des échecs et des réponses coupées par le plafond de sortie, coût du batch (RG-34 à RG-37, RG-53 à RG-58, RG-80). Statut `analyzed`, `extracted` ou `failed`. Même section.

L'**analyse immédiate** (`POST /api/items/{id}/analyze`) envoie la même requête en appel direct ; « Relancer » (`POST /api/items/{id}/retry`) remet un élément dans la file de la nuit. Détail : [Analyse immédiate](#analyse-immédiate), [Relancer](#relancer).

Le format exact des requêtes, le prompt, les schémas des fiches et l'ordre de validation sont dans [`prompt/`](prompt/README.md). Ils ne sont volontairement pas recopiés ici.

**Budget de tokens**

- Entrée : le contenu extrait seul, jamais le HTML, jusqu'à ~120 000 caractères ; pour une image, sa copie réduite à 1 568 px sur son grand côté (RG-38, [Copie de l'image](#copie-de-limage)). Haiku 5.5 la lit sans la réduire encore : elle compte au plus 3 136 tokens, un par carré de 28 px ([ADR-0043](adr/0043-haiku-5-5.md)).
- Sortie : plafond de 12 000 tokens, dont 6 000 pour la réflexion, et 18 000 pour la seconde tentative d'une réponse coupée (RG-36) ; la longueur réelle suit la richesse du contenu.
- Cache de prompt sur la partie fixe, le référentiel et l'outil.

### Extraction d'un élément

Mise en œuvre de RG-20 à RG-28 : les pages web, livrées par E2-05 (change `extract-web-page`, 1er novembre 2026), les PDF, livrés par E2-08 (change `extract-pdf`, 2 novembre 2026), et les vidéos YouTube, livrées par E2-06 sans transcription (change `extract-youtube`, 5 novembre 2026, RG-22 modifiée, [ADR-0037](adr/0037-youtube-sans-transcription.md)).

**Déroulement**

- Une tâche de fond du binaire (package `internal/extraction`), sans appel à l'IA ni vérification de budget.
- Une extraction à la fois, utilisateur par utilisateur, la plus ancienne d'abord ; chaque requête filtre par `user_id` (RG-90).
- Réveil après chaque capture qui crée un élément, au démarrage, et toutes les 5 minutes en filet de sécurité.
- Une note ou une image passe à `extracted` tout de suite, mode `none`, sans réseau.
- Un lien est téléchargé une fois, lu par Readability (page HTML) ou par le lecteur de PDF (réponse PDF, voir « PDF » ci-dessous), puis écrit en mode `full` ou `fallback`. Un lien ne finit jamais en `none`, réservé aux notes et aux images.
- L'élément est écrit une fois, en une transaction : colonnes d'extraction seulement (jamais `user_note` ni `is_private` ; le titre trouvé est le **titre de Hippo**, écrit dans `given_title` quand l'utilisateur a le sien, RG-163), `extracted_at`, `updated_at` et `change_seq` ([ADR-0035](adr/0035-contrat-identifiants-et-synchronisation.md)). Un élément supprimé ou modifié entre-temps n'est pas écrit ; un lien supprimé avant le début de sa tentative n'en reçoit pas (`StartExtractionAttempt` répond `ErrNotFound`, le worker passe au suivant).

**Modes d'extraction**

| Mode | Quand | Ce qui est écrit |
| --- | --- | --- |
| `full` | Réponse 2xx en HTML, texte principal d'au moins 200 caractères | Titre : Readability, sinon `og:title`, sinon `<title>`, sinon le titre provisoire (RG-26). Site : `og:site_name`, sinon Readability, sinon l'hôte. Contenu coupé à ~120 000 caractères (RG-24). Temps de lecture à 230 mots par minute sur le texte avant coupe, 1 minute au moins (RG-25) |
| `fallback` | Délai dépassé (téléchargement ou lecture), statut d'erreur, type autre que HTML ou PDF, page trop grande ou trop lourde à lire, texte trop court, adresse refusée, échec du site (connexion refusée, TLS, boucle de redirections, domaine inexistant), lecture en échec | Sur une réponse 2xx seulement : `og:title` ou `<title>`, et `og:description` comme contenu, avec ses retours à la ligne (chaque ligne nettoyée, une ligne vide de suite au plus), coupée à ~120 000 caractères et marquée tronquée au-delà, comme tout contenu (RG-24). Sinon le titre provisoire et l'hôte. Pas de temps de lecture (RG-23) |
| `full` (PDF) | Réponse 2xx en PDF d'au plus 50 Mio, texte d'au moins 200 caractères | Titre dans l'ordre de RG-28 (ci-dessous). Site : l'hôte. Contenu coupé à ~120 000 caractères (RG-24). Temps de lecture à 230 mots par minute sur **tout le document**, 1 minute au moins (RG-25, RG-28) ; une lecture arrêtée par son délai est marquée tronquée et estime les pages non lues au prorata des pages lues |
| `fallback` (PDF) | PDF scanné (moins de 200 caractères de texte), protégé par un mot de passe, chiffré en AES-256, abîmé (tronqué, table de références cassée, pas un PDF malgré son type, arbre de pages hors bornes), plus de 50 Mio, délai de 15 s dépassé, lecture trop lourde ou trop longue | Titre dans l'ordre de RG-28 avec ce qui a pu être obtenu (le titre des métadonnées seulement si le document s'est ouvert). Site : l'hôte. Ni contenu ni temps de lecture (RG-23) |
| `fallback` (vidéo YouTube) | Toujours, faute de transcription (RG-22) | Données du lecteur de la page : titre, chaîne comme site, description comme contenu (coupée à ~120 000 caractères, RG-24), durée comme temps de lecture. Sinon oEmbed : titre et chaîne, ni contenu ni temps de lecture. Sinon le titre provisoire et l'hôte. Voir « Vidéos YouTube » ci-dessous |
| `full` (reel ou publication Instagram) | Légende lue dans la page d'intégration (RG-104) | Titre : la première ligne de la légende qui a une lettre ou un chiffre, coupée à 80 caractères, sinon le titre provisoire. Site : `Instagram`. Contenu : la légende entière, coupée à ~120 000 caractères (RG-24). Temps de lecture : la durée de la vidéo, sinon celui de la légende (RG-25). Sans légende lue, la page du reel est lue comme toute page web. Voir « Reels Instagram » ci-dessous |
| `fallback` (publication Reddit) | Toujours : elle n'est jamais ouverte (RG-154) | Titre : le titre abrégé de l'adresse, sinon « Publication dans r/<communauté> ». Site : `Reddit · r/<communauté>`, auquel l'appli reconnaît que rien n'a été ouvert. Pour un profil, `u/<nom>`. Quand l'adresse ne dit ni l'un ni l'autre : « Publication Reddit » et `Reddit · publication`. Ni contenu, ni temps de lecture, ni couverture : tout ce qu'on en voit vient de son [aperçu de partage](#aperçu-de-partage). Une adresse longue (`/r/<communauté>/comments/<id>/…`) ne demande rien ; une adresse courte (`/r/<communauté>/s/<code>`) ou réduite au code de la publication (`/comments/<id>`, `/gallery/<id>`, `redd.it/<id>`) fait une requête à `www.reddit.com`, arrêtée à la première réponse, dont seule la cible est lue. Un autre lien qui redirige vers une publication s'arrête avant elle : il garde son titre provisoire si l'adresse trouvée n'en donne pas |
| `none` | Note, image | Rien |

L'image d'aperçu de RG-23 est la [couverture](#couverture-dun-élément) de l'élément : cherchée une fois l'extraction écrite, elle ne change ni son mode, ni son titre, ni son contenu.

**Nouvelle gardée** (E8-04, change `news-keep`, RG-112, RG-125)

Pour un élément de source `rss`, et pour lui seul, le worker cherche si l'IA peut lire la page **avant** de la charger. Une page partagée à la main est lue comme avant.

1. `store.KeptArticle` dit ce que la veille de l'utilisateur sait de la page (RG-05, RG-90). Une édition ou un article de veille la marque en lien seul : l'élément est écrit en lien seul tout de suite, sans aucune requête.
2. Sinon, le `robots.txt` du site est lu, avec les [règles de l'édition](dev/conventions-backend.md#http-sortant). Pour une vidéo, c'est celui de `www.youtube.com`, quelle que soit la forme du lien. Pour un reel ou une publication Instagram, c'est celui de `www.instagram.com`, pour la page d'intégration et pour la page du reel. Un refus, ou un fichier illisible, donne un élément en lien seul.
3. La page est chargée. La dernière adresse demandée, après les redirections, est jugée de la même façon, quelle que soit sa réponse, et même sans réponse (connexion coupée, délai dépassé, échec TLS). Un refus jette ce qui a été lu.

- **Élément en lien seul** : mode `fallback`, sans contenu ni temps de lecture. Son titre reste celui de l'article dans l'édition ; son site est le média de l'article, ou l'hôte si aucune édition ne contient la page. Motif du log : `link_only`.
- **Panne réseau du NAS** pendant la lecture d'un `robots.txt` : rien n'est décidé, l'élément reste en file, comme pour la page. Au 3e report compté, il devient un élément en lien seul et non un repli : un repli partirait à l'IA.
- **Tentative coupée par un crash** : l'élément devient un élément en lien seul, sans aucune requête, même si son site accepte l'IA. On ne sait pas où sa page menait, et un repli partirait à l'IA.

**Limites**

- 15 s pour tout le téléchargement : DNS, TLS, redirections, en-têtes et corps.
- 10 redirections au plus, `http` et `https` seulement.
- 2 Mo de corps décompressé au plus pour une page HTML (50 Mio pour un PDF, voir « PDF » ci-dessous) ; au-delà, repli. La limite prévue était 5 Mo. La mesure du 1er novembre 2026 l'a abaissée : un article de 5 Mo montait à 59 Mo de tas, 23 Mo à 2 Mo, dans un conteneur de 128 Mo ([ADR-0019](adr/0019-deploiement-docker-nas.md)).
- La page est lue dans un **processus enfant** du même binaire (`hippo extract-page`), borné à 48 Mio de mémoire et à 10 s : au-delà de la mémoire, il s'arrête et le lien passe en repli (`too_large`) ; au-delà du temps, il est tué (repli, `timeout`). La mémoire d'un arbre HTML suit le balisage et non la taille : des pages de 200 Ko construites pour cela montaient à 85-160 Mo, dans un conteneur de 128 Mo. Décidé avec Ghislain le 2 novembre 2026, à la place d'une estimation du nombre d'éléments, contournée en relecture.
- L'enfant ne reçoit que `GOMAXPROCS=2` comme environnement, jamais celui du service (token, clé d'API) ; il ne lit pas la configuration, n'ouvre pas la base et n'écrit pas de log.
- 20 000 éléments au plus pour Readability (`MaxElemsToParse`), qui borne son temps ; au-delà, repli.
- Titre et nom de site gardés de la page (Readability, `og:title`, `<title>`, `og:site_name`) : 1 000 caractères au plus (`MaxTitleLength`), coupés entre deux mots, sans points de suspension ni marque. Borne technique contre une page hostile ; aucun vrai titre n'en approche.
- Un processus enfant qui ne peut pas démarrer (binaire absent, `fork` refusé) laisse l'élément `queued` : la passe s'interrompt 5 minutes, comme pour une panne réseau.
- Mesures du 2 novembre 2026 : un article de 2 Mo est lu avec 34,5 Mo, 13,5 Mo sous la limite ; dans un conteneur de 128 Mo, le service au repos et un enfant à sa limite culminent à 98,6 Mo. Un lancement coûte environ 8 ms.

**PDF**

Un lien répondu en PDF (`application/pdf`, ou un corps qui commence par `%PDF-` quel que soit son type déclaré) est lu par l'enfant comme une page, avec ses limites de mémoire et de temps (E2-08, RG-28).

- **Taille** : 50 Mio au plus (52 428 800 octets ; les « 50 Mo » de la décision, comme les 2 Mo des pages sont 2 Mio), sur le flux décompressé. Un PDF annoncé plus gros par son `Content-Length` n'est pas lu du tout ; un corps plus long est arrêté à la limite. Repli `too_large`. Les pages HTML gardent 2 Mio (décidé avec Ghislain le 2 novembre 2026).
- **Délai** : les 15 s de téléchargement de RG-23 couvrent aussi le PDF ; 50 Mio en 15 s demandent environ 28 Mbit/s du site au NAS, un PDF plus lent passe en repli (`timeout`) avec le nom de son fichier pour titre. La lecture a ses propres 10 s ; l'enfant répond à 8 s (80 %) avec ce qu'il a lu, avant que le parent ne le tue.
- **Dossier temporaire** : le PDF est copié, sans passer par la mémoire du service, dans un fichier de `DATA_DIR/tmp` **dont le nom est supprimé avant le téléchargement**. Le service écrit par un descripteur, l'enfant lit par un second, en lecture seule, reçu comme descripteur 3. Les données disparaissent avec le dernier descripteur, crash compris ; un fichier laissé par un crash entre la création et la suppression du nom est supprimé au démarrage. Rien d'un PDF ne reste sur le NAS ni dans les sauvegardes. Règles : [conventions du backend](dev/conventions-backend.md#dossier-temporaire).
- **Lecture** : `github.com/ledongthuc/pdf` lit la structure, les filtres, le chiffrement et les polices ; une couche de mise en page maison place les glyphes : largeurs des glyphes, espaces déduits des positions, retours à la ligne aux changements de ligne de base, `\n\n` entre les pages, ligatures (U+FB00 à U+FB06) développées, traits d'union conditionnels (U+00AD) retirés, mot coupé par un trait d'union en fin de ligne recollé avec son trait d'union (aucune lettre perdue), caractères de contrôle et glyphes indéchiffrables retirés. Le texte est gardé jusqu'à 120 000 caractères, même au milieu d'une page ; au-delà, la lecture compte encore les mots sans garder le texte.
- **Bornes** : arbre de pages parcouru par notre code, 32 niveaux et 40 000 nœuds au plus, chaque nœud une seule fois (au-delà, ou un nœud rencontré deux fois : PDF abîmé), 20 000 pages lues au plus (les suivantes ne sont ni lues ni comptées dans le temps de lecture) ; objets de formulaire suivis sur 4 niveaux ; une page illisible est sautée ; l'ouverture, le titre et chaque page sont lus sous `recover`. Un en-tête de version 2.0 est présenté à la librairie comme 1.7 (non vérifié sur de vrais PDF 2.0 ; l'AES-256 de 2.0 passe en repli).
- **Titre (RG-28)** : le titre des métadonnées (`/Info /Title`), sans caractères de contrôle (le bourrage AES compris) ni caractères invisibles de mise en forme (espace sans chasse, marque d'ordre des octets), espaces resserrés ; sauf un titre parasite : vide, commençant par `Microsoft Word - `, `Microsoft PowerPoint - ` ou `Microsoft Excel - `, égal à `Untitled`, `Sans titre`, `Document1` ou `PowerPoint Presentation` sans tenir compte de la casse, ou un nom de fichier (dernier segment après `/` ou `\` finissant, juste après un caractère qui n'est pas une espace, par une extension de document : `doc`, `docx`, `odt`, `rtf`, `txt`, `pdf`, `ps`, `tex`, `dvi`, `htm`, `html`, `xhtml`, `md`, `ppt`, `pptx`, `odp`, `key`, `xls`, `xlsx`, `ods`, `numbers`, `pages`, `indd`, `tif`, `tiff`, `jpg`, `jpeg`, `png`). À défaut, le dernier segment non vide du chemin de l'URL servie (après redirections) s'il finit par `.pdf` sans tenir compte de la casse, décodé (`%20`…) ou gardé tel quel s'il ne se décode pas en UTF-8 (`%E9t%E9`), sans `.pdf`. À défaut, le titre provisoire. Puis la borne de 1 000 caractères. Le nom du site reste l'hôte de l'URL capturée.
- **Liens laissés en file par E2-05** : les lignes `deferred_pdf` sont reprises comme tout lien en file, téléchargées une fois de plus, puis effacées avec leur résultat.
- Mesures de l'enfant du 2 novembre 2026 (darwin/arm64, mémoire tenue par le runtime) : article de 10 pages 6,4 Mio et 13 ms ; 400 pages 10,1 Mio et 57 ms ; PDF de 45 Mo 10,2 Mio et 25 ms ; page qui se décompresse en plus de 100 Mo de mots 10,6 Mio et 5,1 s (lue entière) ; chaîne de 100 Mo : arrêt à la limite de mémoire en 61 ms ; arbre de pages qui se contient : repli `damaged` en 8 ms ; boucle de sections de références : repli `timeout` au délai de 8 s.
- Mesure en conteneur du 2 novembre 2026 (image `linux/arm64`, `--memory 128m`, serveur en marche, PDF servi sur un réseau Docker de documentation `203.0.113.0/24` et capturé par l'API) : au repos, pic de 61,6 Mo ; un PDF de 44,7 Mo est lu en entier en 0,5 s avec un pic de 114,2 Mo ; un PDF de 51,7 Mo (juste sous 50 Mio), pic de 129,2 Mo (123 Mio sur 128), dont 52 Mo de cache de pages du fichier, récupérable, et 68,5 Mo de mémoire anonyme. Aucun processus tué (`oom_kill` 0), le contrôle de santé a toujours répondu, le dossier temporaire est vide après chaque PDF. Détail : `design.md` du change `extract-pdf`.

**Vidéos YouTube**

Une vidéo YouTube est lue pour ses métadonnées, sans transcription en V1 (E2-06, RG-22, [ADR-0037](adr/0037-youtube-sans-transcription.md)).

- **Reconnaissance** : hôte `youtube.com`, un de ses sous-domaines ou `youtu.be`, et un identifiant de vidéo de 11 caractères (`A-Z`, `a-z`, `0-9`, `-`, `_`) sous l'une des formes `watch?v=<id>` (le premier `v`), `youtu.be/<id>`, `/shorts/<id>`, `/live/<id>`, `/embed/<id>`, `/v/<id>`. Un lien YouTube sans vidéo (chaîne, playlist, accueil) est lu comme une page web. `youtube-nocookie.com` et `www.youtu.be` ne sont pas des hôtes YouTube.
- **Page canonique** : seule `https://www.youtube.com/watch?v=<id>` est demandée, jamais l'URL capturée : ses paramètres de suivi (`si`, `utm_*`, `t`) ne quittent pas le NAS.
- **Lecture** : l'enfant (mêmes bornes de mémoire, de temps et de réponse qu'une page) cherche le bloc `ytInitialPlayerResponse = {…}` (3 occurrences au plus) et garde, de ses `videoDetails` dont le `videoId` est celui demandé, le titre, la chaîne (`author`), la durée (`lengthSeconds`) et la description (`shortDescription`). Description : sauts de ligne gardés, retours chariot et caractères de contrôle retirés. Temps de lecture : la durée en minutes arrondie au-dessus, 1 au moins ; null pour une durée nulle (direct), absente, invalide ou de plus de 1 000 000 s.
- **Repli oEmbed** : une page sans données utiles (statut d'erreur, délai, plus de 2 Mio, page de consentement, redirection hors de YouTube, bloc absent, d'une autre vidéo ou mal formé) mène à `https://www.youtube.com/oembed?url=<page canonique>&format=json`, réponse de 64 Kio au plus, servie par YouTube : son `title` et son `author_name` deviennent titre et site. Sinon, le titre provisoire et l'hôte capturé (RG-26).
- **Délais** : 10 s pour la page, 5 s pour oEmbed, soit les 15 s d'un téléchargement (RG-23) ; la lecture par l'enfant s'y ajoute, comme pour une page.
- **Panne, arrêt, crash** : une panne réseau du NAS sur l'une des deux requêtes laisse la vidéo en file, sans demander oEmbed après la page ; un arrêt aussi ; une vidéo dont la tentative n'a pas fini passe en repli sans aucune requête. Toutes les formes d'une vidéo comptent comme l'hôte `www.youtube.com` pour la logique de panne d'une passe.
- **Liens laissés en file par E2-05** : repris par la passe suivante, sans migration.
- Vérification réelle du 5 novembre 2026, avec les en-têtes du service : page de 1,37 Mo sans page de consentement, données du lecteur présentes ; oEmbed répond le titre et la chaîne.
- Mesures de l'enfant du 5 novembre 2026 (darwin/arm64, pages fictives de 1 900 Kio) : données de forme réelle 10,3 Mio ; description qui remplit la page 18,8 Mio en ASCII, 15,5 Mio en caractères de 4 octets ; 11 à 20 ms par lecture.

**Reels Instagram**

Un reel ou une publication Instagram est lu pour sa légende, sans compte ni cookie gardé (E7-03, change `reel-caption`, RG-104, [ADR-0045](adr/0045-legende-des-reels-sans-compte.md)). Sa voix est écoutée et son écran lu plus tard, [juste avant son analyse](#voix-des-reels) ([écran](#écran-des-reels)).

- **Reconnaissance** (`capture.InstagramPostOf`, la même fonction pour la normalisation de RG-05 et pour l'extraction) : hôte `instagram.com`, `www.instagram.com` ou `m.instagram.com`, et chemin `/reel/<id>`, `/reels/<id>` ou `/p/<id>`, seul ou après un nom d'utilisateur, l'identifiant ayant 10 à 40 caractères (`A-Z`, `a-z`, `0-9`, `-`, `_`). Toute autre adresse d'Instagram est lue comme une page web : un profil, `/reels/audio/…`, et `/share/reel/…`, dont le jeton n'est pas un identifiant.
- **Page d'intégration** : `https://www.instagram.com/reel/<id>/embed/captioned/` (`/p/` pour une publication) est demandée en premier, construite à partir du seul identifiant. Ni le paramètre de suivi, ni le nom d'utilisateur de l'URL capturée ne quittent le NAS.
- **Lecture** : l'enfant (mêmes bornes de mémoire, de temps et de réponse qu'une page) cherche `"contextJSON"` (3 occurrences au plus), un document JSON dans une chaîne JSON, et garde de `gql_data.shortcode_media`, dont le `shortcode` est l'identifiant demandé, la légende (`edge_media_to_caption`) et la durée (`video_duration`). Légende : retours à la ligne, hashtags et emojis gardés, retours chariot et caractères de contrôle retirés. Temps de lecture : la durée en minutes arrondie au-dessus ; celui de la légende pour une durée absente, nulle, invalide ou de plus de 1 000 000 s. L'auteur, l'image et la vidéo ne sont pas gardés.
- **Repli** : sans légende lue (statut d'erreur, délai, plus de 2 Mio, page de connexion, redirection hors d'Instagram, données absentes, d'un autre reel ou mal formées, légende vide), la page `https://www.instagram.com/reel/<id>/` est demandée une fois et lue comme toute page web, avec ses modes, ses titres et ses classes de raison (RG-23). Jamais de nouvel essai.
- **Délais** : 10 s pour la page d'intégration, 5 s pour la page du reel, soit les 15 s d'un téléchargement (RG-23) ; la lecture par l'enfant s'y ajoute, comme pour une page.
- **Panne, arrêt, crash** : une panne réseau du NAS ou un arrêt sur l'une des deux requêtes laisse le reel en file, sans demander sa page après la page d'intégration ; un reel dont la tentative n'a pas fini passe en repli sans aucune requête. Toutes les formes d'un reel comptent comme l'hôte `www.instagram.com` pour la logique de panne d'une passe.
- **Log** : `format` vaut `instagram` ; `reason` et `http_status` sont ceux de la réponse gardée. Quand la légende n'a pas été lue, `embed_reason` et `embed_status` disent pourquoi. Une suite de `no_caption` veut dire qu'Instagram a changé sa page.
- **Reels déjà gardés** : rien n'est téléchargé de nouveau (RG-63). « Relancer » refait leur fiche sur le texte déjà gardé.
- Essai du 17 décembre 2026, depuis la maison, avec le client d'Hippo : 14 légendes entières sur 14 reels, en 0,5 à 0,9 s, pages d'environ 240 Ko. L'adresse d'une publication (`/p/`) n'a pas été essayée.
- Mesures de l'enfant du 17 décembre 2026 (darwin/arm64, pages fictives de 1 900 Kio) : données de forme réelle 10,4 Mio ; légende de caractères échappés qui remplit la page 17,6 Mio (guillemets) et 19,7 Mio (lettres accentuées) ; légende de texte ASCII qui la remplit 34,5 Mio, comme un article de 2 Mo ; 8 à 40 ms par lecture.

**Adresses (RG-27)**

Seules les adresses publiques d'Internet sont contactées. Sont refusées : boucle locale, réseaux privés, lien local, plage Tailscale `100.64.0.0/10`, plages locales IPv6 et plages réservées. Le contrôle porte sur chaque adresse réellement appelée, redirections et changement de résolution DNS compris. Un lien vers l'adresse publique de la maison passe par la box : RG-27 ne le couvre pas (accepté avec Ghislain le 1er novembre 2026).

**Éléments privés (RG-92)**

Ils sont extraits comme les autres : seule l'URL capturée est demandée à son site, rien d'autre ne lui est envoyé, et rien ne part vers l'IA (RG-12). Pour une vidéo YouTube, la page canonique et oEmbed sont demandés à YouTube, le site de l'URL capturée, et ne portent que l'identifiant de la vidéo. Pour un reel ou une publication Instagram, la page d'intégration puis, à défaut de légende, la page du reel sont demandées à Instagram et ne portent que son identifiant. Pour une nouvelle gardée, le `robots.txt` de son site est demandé en plus. Le site voit l'adresse publique du NAS, comme pour un navigateur ; un lien à usage unique est consommé.

**Requête**

- User-Agent `Hippo/<version> (personal read-later)` : le NAS se présente honnêtement.
- Pas de proxy, pas de cookie persistant (un stock de cookies éphémère par élément), identifiants retirés de l'URL.
- Règles du client HTTP : [conventions du backend](dev/conventions-backend.md#http-sortant).

**Ce qui laisse l'élément `queued`**

| Cas | Effet |
| --- | --- |
| Arrêt du backend pendant un téléchargement | Rien n'est écrit sur l'élément ; `started_at` est remis à null ; l'élément est repris au redémarrage |
| Panne réseau côté NAS (aucun résolveur DNS joignable, réseau ou hôte injoignable) | Rien n'est écrit sur l'élément ; la passe essaie encore 2 liens d'autres hôtes au plus, puis le worker attend 5 minutes. Un report ne compte que si un autre lien a joint son site depuis le report précédent de ce lien : une panne du NAS qui empêche la résolution, coupe le réseau ou rend les hôtes injoignables ne fait donc jamais passer un lien en repli ; au 3e report compté (un domaine en panne), le lien passe en repli, ou devient un lien seul pour une nouvelle gardée. Si le DNS répond depuis un cache alors que la liaison Internet est coupée, la connexion expire : c'est un échec du site, et le lien passe en repli |
| Le NAS ne peut pas écrire le fichier temporaire d'un PDF (moins de place libre que la taille du PDF, ou 50 Mio si elle est inconnue, plus 64 Mio de marge ; volume en lecture seule ; erreur d'entrée-sortie) | Rien n'est écrit sur l'élément ; `started_at` est remis à null ; une erreur est loguée (`storage_unavailable`) ; la passe continue avec les éléments qui n'ont pas besoin de fichier (notes, images, pages web), puis le worker attend 5 minutes |

Un site qui ne répond pas, refuse la connexion ou n'existe pas (le résolveur a répondu « hôte inconnu ») est un échec du site : repli.

**Marqueur de tentative**

Avant de télécharger un lien, `started_at` est renseigné dans sa ligne `extraction_attempts` et validé. La ligne disparaît avec l'écriture du résultat ; un arrêt ou un report réseau remet `started_at` à null. Au démarrage, une ligne dont `started_at` est renseigné signale une tentative interrompue (crash, arrêt faute de mémoire) : le lien passe en repli sans être téléchargé de nouveau (une nouvelle gardée devient un lien seul). Une page hostile ne peut donc pas faire tomber le service en boucle.

**Bibliothèque**

[ADR-0008](adr/0008-extraction-et-reanalyse.md) retient go-readability. Le module d'origine, `github.com/go-shiori/go-readability`, est archivé depuis le 30 décembre 2025 et renvoie vers son fork maintenu, `codeberg.org/readeck/go-readability/v2`, épinglé en v2.1.3 (accord de Ghislain le 1er novembre 2026). Le choix de l'ADR ne change pas. `golang.org/x/net/html` lit les balises `og:*` et `html/charset` décode l'encodage déclaré.

Les PDF sont lus par `github.com/ledongthuc/pdf` (BSD-3, sans dépendance transitive, environ +0,6 Mo de binaire), épinglé à la pseudo-version `v0.0.0-20261020125853-5e46805f718e` faute d'étiquette (accord de Ghislain le 2 novembre 2026), avec notre couche de mise en page plutôt que son `GetPlainText`, qui garde tout le texte d'une page en mémoire (231 Mio sur une page piégée) et perd les espaces que seules les positions donnent. Quatre librairies ont été comparées le 2 novembre 2026 sur des PDF fictifs : `github.com/digitorus/pdf` ne décode pas les polices Type0, cas courant sur le web ; `github.com/pdfcpu/pdfcpu` n'extrait pas le texte ; `github.com/klippa-app/go-pdfium` en WebAssembly lit le mieux mais tient 36 Mio pour un petit PDF et 264 Mio au premier démarrage, au-delà de l'enfant et du conteneur. Seul `internal/extraction` importe la librairie (règle `depguard`) ; elle n'ouvre aucun fichier ni connexion d'elle-même.

### Couverture d'un élément

Mise en œuvre de RG-147, avec RG-12, RG-23, RG-27, RG-63, RG-90 et RG-92 : les liens par E10-04 (change `item-covers`), les images capturées par E10-11 (change `image-covers`), en décembre 2026 ([ADR-0054](adr/0054-couverture-d-un-element.md)). `internal/extraction` (`cover.go` : l'adresse ; `coverlook.go` : la demande et la copie ; `night.go` : les éléments déjà là), `store/covers.go`, fichiers par `cmd/hippo/covers.go`. Aucun appel à l'IA.

**Une image capturée** a pour couverture une copie d'elle-même, que les listes montrent ; la fiche montre l'image. Rien n'est demandé à personne : le worker ouvre le fichier stocké, qui ne change pas, et fait la copie ci-dessous. Un élément qui aurait plusieurs images prend la première, par identifiant, celle de sa fiche.

**L'adresse**, pour un lien, lue par l'enfant qui lit déjà la page, sur une réponse 2xx seulement :

| Lien | Image |
| --- | --- |
| Page web, page en repli comprise | La première utilisable de `og:image`, `og:image:url`, `og:image:secure_url`, `twitter:image`, `twitter:image:src` |
| Reel ou publication Instagram | `display_url` de la page d'intégration, avec ou sans légende ; à défaut, l'image annoncée par la page du reel. Jamais celle d'une page de connexion |
| Vidéo YouTube | La vignette la plus large des données du lecteur ; à défaut, l'image annoncée par la page. Rien n'est demandé à oEmbed |
| Publication Reddit (RG-154) | Rien n'est demandé : une copie de son [aperçu de partage](#aperçu-de-partage), comme pour une image capturée |
| PDF, lien seul (RG-125), note | Aucune |

Elle est résolue sur l'adresse finale de la page, demandée en `https` même annoncée en `http`, 2 048 caractères au plus. Une adresse qui ramène à la page elle-même (`#`, `?`, la sienne) est ignorée. Une seule est demandée : si elle échoue, la suivante ne l'est pas.

**Quand** : juste après l'écriture de l'extraction, avant l'élément suivant. L'élément est déjà `extracted`, donc lisible et prêt pour l'analyse ; la capture a répondu bien avant. Le suivant attend 15 s au plus après un lien ; après une image, 1 à 5 s pour une photo, 30 s au plus, et le [tour des grands enfants](dev/conventions-backend.md#processus-enfants) (60 s au plus pour les images d'un reel). La couverture d'un [aperçu de partage](#aperçu-de-partage) se fait à la fin de chaque passe du worker, que son arrivée réveille, même réseau coupé : elle ne demande rien à un site.

**La demande**, pour un lien : même politique d'adresses que les pages (RG-27), `https` seulement, redirections comprises, 5 s, 8 Mio, ni cookie ni référent.

**La copie** : par `hippo copy-image` ([Copie de l'image](#copie-de-limage)) sous d'autres limites : 800 px au plus sur le grand côté, jamais agrandie, JPEG qualité 80, 300 Kio, 8 millions de pixels à lire, 48 Mio de mémoire, 10 s. Une copie dont le petit côté fait moins de 200 px est jetée. L'original n'est jamais gardé. Mesures du 22 décembre 2026 (darwin/arm64, images fictives dessinées par le code) : 32 à 88 Kio la copie, 11 Mio et 27 à 39 ms pour une image de partage. À 8 millions de pixels : JPEG 21 Mio, PNG 41 Mio ; un JPEG progressif et un PNG 16 bits sont refusés faute de mémoire. Un JPEG progressif de 4 millions de pixels passe (37 Mio).

Pour une image capturée, les mêmes bornes en sortie, mais celles de la copie pour l'IA en entrée (`extraction.CapturedLimits()`) : 50 millions de pixels, 256 Mio, 30 s. Une photo de téléphone dépasse celles d'un lien. Formats, redressement et cas refusés : ceux de la [copie de l'image](#copie-de-limage) (l'orientation d'un PNG ou d'un WebP n'est pas lue). Une image plus de quatre fois plus longue que large a un côté sous 200 px une fois réduite : elle n'a pas de couverture.

**Ce qui est écrit** ([`item_covers`](#modèle-de-données)) :

| Cas | Issue |
| --- | --- |
| Copie gardée | `kept` |
| Pas d'image annoncée, adresse refusée, statut d'erreur, délai, trop lourde, illisible, trop petite ; image capturée illisible, de plus de 50 millions de pixels, au-delà de la mémoire d'une copie, trop fine une fois réduite | `none` |
| Panne du réseau ou du disque du NAS (fichier d'une image capturée qui ne s'ouvre pas compris), processus enfant qui ne démarre pas, copie d'une image capturée tuée de l'extérieur, plus longue que ses 30 s ou refusée par la base, refus d'Instagram (`429`, page de connexion pour un reel ou une publication) | `later`, puis `none` au 3e essai |
| Arrêt ou crash | Rien : une nuit la cherchera |
| Les deux cas précédents pour une nouvelle gardée (source `rss`), que la nuit ne redemande pas | `none` (rien après un crash) |
| Page de connexion pour un autre lien Instagram, un profil par exemple | `none` |

**Les éléments déjà là** : chaque nuit à 2 h 15, heure de Paris (heure fixe, dans la plage où le NAS reste allumé ; une nuit manquée n'est pas rattrapée), le worker cherche la couverture des images capturées et des liens jamais cherchés, et de nouveau celle des `later`, éléments neufs compris. Rien d'autre de l'élément ne change.

- **D'abord les images** de tous les utilisateurs, aperçus de partage compris, 20 au plus, tous ensemble, comptées à part des liens, sans pause puisqu'aucun site n'est demandé : environ 80 s pour 20 photos de 48 Mpx, 10 minutes au pire. Chaque essai écrit sa ligne : l'image suivante est la première sans ligne, une image n'est donc copiée qu'une fois, et une nuit coupée reprend là où elle en était. Une image dont la base refuse la ligne ne revient pas dans la nuit : les autres passent.
- **Puis les liens**, une page par lien : 20 au plus, tous utilisateurs ensemble, dont 5 chez Instagram, 10 s entre deux : 17 minutes au pire. Images et liens finissent avant la sauvegarde de 3 h, sans compter ce que les images attendent leur tour, 60 s chacune au plus pendant que l'analyse tire les images de reels ; finir plus tard ne perd rien, la sauvegarde copie la base avant les fichiers.
- À côté du batch de 2 h : un enfant de l'analyse et un enfant du worker au plus à la fois, comme en journée, et jamais deux grands (une photo, les images d'un reel) : ils prennent leur tour ([conventions](dev/conventions-backend.md#processus-enfants)). Leur somme sur le papier est alors de 384 Mo : service 80, grand enfant 256, enfant de 48. Le matin, à partir de 5 h, l'enfant de l'édition, qui ne prend pas le verrou de l'analyse, peut s'y ajouter : 432 Mo au pire, au-delà des 384 du conteneur, ce qui était déjà vrai avant les images. Le noyau tue alors le plus gros processus, la copie ([ADR-0038](adr/0038-limite-memoire-384-mo.md)) : le service continue, et la couverture est essayée de nouveau une autre nuit.
- Changements d'heure : une seule fois, à 3 h la nuit de mars où 2 h 15 n'existe pas, à la première des deux en octobre.
- D'abord les jamais cherchés, du plus récent au plus ancien, puis les `later`. Ni les liens seuls, ni les nouvelles gardées (source `rss`), ni les éléments en file ou supprimés.
- Une capture passe toujours avant : elle est extraite avant l'image suivante, ou pendant la pause entre deux liens.
- Trois pannes du NAS de suite (réseau, disque ou base), images et liens ensemble, arrêtent la nuit ; une copie tuée ou trop longue n'en est pas une ; un refus d'Instagram arrête Instagram pour la nuit. Un profil renvoyé vers la connexion ne l'arrête pas ; il compte dans les 5.
- Rien n'est demandé à Instagram tant qu'un reel ou une publication attend son extraction ou le batch : un refus lui coûterait sa légende, sa voix ou son écran (RG-104, RG-106, RG-107). Les liens Instagram passent alors à la nuit suivante ; ils attendent aussi longtemps que ces reels, par exemple sans clé d'IA ou budget atteint.

**Log** : une ligne `item cover` par élément cherché, lien ou image, avec `item_id`, `outcome`, `reason`, `http_status` et `duration_ms`, l'essai entier : pour une image, l'attente de son tour comprise. Jamais une adresse, un hôte, un titre ni un chemin.

### Envoi du batch de la nuit

Mise en œuvre de RG-12, RG-14, RG-30 à RG-32, RG-38 et RG-81 par E3-01 (change `submit-nightly-batch`, novembre 2026). Package `internal/analysis` (la passe), `internal/schedule` (l'horaire), `internal/analysis/anthropic` (le client). Le format des requêtes est dans [`prompt/`](prompt/README.md).

**Horaire (RG-30)**

- `BATCH_SCHEDULE` n'accepte que la forme quotidienne `M H * * *` : minute et heure en nombres d'un ou deux chiffres, un seul espace entre les champs. Toute autre forme (liste, intervalle, pas, nom, jour ou mois fixé, six champs) arrête le démarrage avec une erreur qui nomme la variable. Défaut : `0 2 * * *`.
- L'heure est toujours celle de Paris (`Europe/Paris`, embarqué dans le binaire), jamais le fuseau du système : `TZ` ne règle que l'horodatage des logs.
- Une seule exécution par date de Paris. À l'automne, une heure qui existe deux fois s'exécute la première fois. Au printemps, une heure qui n'existe pas (entre 2 h et 3 h) s'exécute à la fin du trou, 3 h.
- Pas de rattrapage : un redémarrage après l'heure attend la date suivante. Un réveil plus de 10 minutes après l'instant prévu (`schedule.LateTolerance` ; NAS sorti de veille, horloge qui avance) n'exécute rien et logue `missed_run`.
- Une horloge qui recule pendant une passe ne la relance pas pour la même date.
- La passe et l'horaire ont leur propre contexte ; l'arrêt du service attend la passe en cours avant de fermer la base.

**Gardes, dans cet ordre, avant toute lecture de contenu**

1. **Clé d'API** : sans `ANTHROPIC_API_KEY`, rien n'est envoyé, réconcilié ni suivi (`no_api_key`, une ligne par passe). Le service démarre quand même.
2. **Batch sans coût** : après la réconciliation de ses batchs `pending` puis le [suivi](#suivi-du-batch-et-résultats) de ses batchs en cours, un utilisateur qui a encore un batch `pending`, `in_progress`, ou `ended` sans coût enregistré n'envoie rien (`cost_pending`). Un batch `failed` ne bloque jamais. Le suivi ferme chaque batch avec son coût, y compris quand ses résultats ne sont plus disponibles : la garde ne bloque que tant qu'Anthropic traite le batch, ou tant que son état ne peut pas être demandé (clé révoquée, panne du service). Un batch terminé à 1 h 56 est appliqué avant la garde de 2 h (RG-30).
3. **Budget (RG-81)** : [dépense du mois](#tokens-et-coût) de l'utilisateur, batchs, analyses immédiates, écoutes de reels et appels d'édition créés dans le mois en cours, de minuit le 1er à minuit le 1er du mois suivant, heure de Paris. Atteinte (`>=`, donc un budget de 0 n'envoie jamais) : rien n'est envoyé (`budget_reached`). Un batch compte dans le mois de son envoi, même s'il finit le mois suivant.

Chaque refus logue l'utilisateur, la raison et le nombre d'éléments en attente. Aucune image n'est décodée pour une passe qui n'enverra rien. La dépense du mois est relue une fois les [reels de la nuit écoutés](#voix-des-reels).

**Sélection (RG-32)**

- Par utilisateur (RG-90) : éléments `extracted`, non privés, pas en lien seul (RG-125), non supprimés, les plus anciens d'abord (ordre des ULID), 200 au plus. Cette condition n'est écrite qu'une fois (`waitingForAnalysis`) : la sélection, la soumission, le compte des éléments en attente et les statistiques la partagent.
- Le corps assemblé ne dépasse pas 200 Mio (209 715 200 octets, sous la limite de 256 Mo annoncée par l'API, non vérifiée) : la requête qui ne tient plus et toutes les suivantes attendent la nuit suivante.
- Un élément supprimé depuis la sélection est sauté, la passe continue.

**Construction**

- Une requête par élément, `custom_id` = id de l'élément. Partie fixe du prompt, référentiel (construit une fois par batch) et outil identiques octet pour octet dans chaque requête.
- Un élément dont le type ou la catégorie a été corrigé à la main part avec ce choix : une ligne `type_choisi` (la clé du type), une ligne `catégorie_choisie` (l'id de la catégorie principale), juste avant la note de capture (RG-60, [format](prompt/system-prompt.md)). Lu dans `user_edited`, sur tous les chemins : batch, analyse immédiate, réponse redemandée, seconde passe. Aucune ligne pour un élément renvoyé dans À trier. Un titre corrigé à la main ne part pas et rien ne le dit à l'IA : `titre_original` est le titre de Hippo (RG-163, change `item-title`, 28 décembre 2026).
- **Aucun texte venu d'ailleurs n'écrit une balise du message** (change `capture-note`, `neutralised` dans `internal/analysis/message_tags.go`) : dans l'adresse, le site, le titre d'origine, le contenu, la transcription, l'écran, et dans la seconde passe le titre, la fiche actuelle et les passages manquants, un `<`, ou un signe qui lui ressemble (`＜`, `﹤`), suivi du nom d'un bloc du message (`element`, `contenu`, `fiche_actuelle`…), avec ou sans `/`, quelle que soit la casse et malgré les caractères invisibles glissés dans le nom, devient `‹page:`, une marque qui dit à l'IA d'où vient ce qui suit. La même marque précède les noms `note_de_capture`, `type_choisi`, `catégorie_choisie` et `laissé_de_côté`, où qu'ils soient dans un texte venu d'ailleurs, titres du référentiel compris. Après une espace, le nom doit être entier et la balise fermée par un `>`, seul ou après un attribut (`< element type="lien">`), ou, pour une balise fermante, après ce qu'une espace sépare du nom sur la même ligne (`< /contenu fin>`). Ce `>` se cherche sur 200 caractères au plus : au-delà, une page qui répète le début d'une balise ferait relire sa ligne des milliers de fois. `i < elements.length`, `n < element && m` et `< /contenu/dump.sql` sont du code, ils partent tels quels. Une page ne peut donc ni fermer son bloc, ni écrire une fausse note de capture avec une balise en forme ou une ligne qui l'imite. Sans note, le message le dit (`note_de_capture: aucune`) : une fausse note écrite en prose n'a rien à marquer, seul le prompt en protège. Une limite acceptée : avec une espace après le signe, une balise que rien ne ferme ainsi (`< /contenu`, `< element fin>`) part telle quelle. Seule la **note de capture** part telle quelle : elle commande déjà. Le reste ne change pas (`<div>`, `a < b`). La base garde le texte d'origine, et chaque texte de la réponse, première ou seconde, perd toute marque et retrouve son `<` avant toute validation, par la **même règle** (`opensTag`) : ce qui part puis revient est identique à la source, un signe déguisé à part. Une balise d'un bloc de code reste exacte (RG-41), un guillemet simple (« ‹ Contenu précédent ») aussi.
- L'URL envoyée est l'URL capturée sans ses identifiants (`user:mot-de-passe@`), paramètres de suivi compris : c'est ce qui a été partagé (RG-92).
- Le contenu d'un élément, et la transcription d'un reel, sont lus au moment d'écrire sa requête : un seul élément en mémoire à la fois. La transcription suit `<contenu>` dans un bloc `<transcription>`, écrit seulement quand elle existe.
- Chaque requête est écrite dans un fichier de **segments** ; le **corps** est ensuite assemblé, dans un second fichier, à partir des seuls éléments soumis, puis envoyé en flux. Le service ne tient jamais un corps en mémoire. Deux fichiers temporaires sans nom ([conventions du backend](dev/conventions-backend.md#dossier-temporaire)) : au plus deux fois 200 Mio de disque, un instant. Un disque plein arrête la passe de l'utilisateur avant la soumission (`storage_unavailable`).
- Garde-fou de RG-12 : un élément privé qui atteindrait la construction l'arrête ; rien n'est soumis ni envoyé, une erreur est loguée (`private_item`). De même pour un élément en lien seul (`link_only_item`).

**Soumission et envoi**

1. **Transaction** (`BEGIN IMMEDIATE`) : le statut, `is_private`, `link_only` et `deleted_at` de chaque élément sont relus pour l'utilisateur ; seuls ceux qui attendent encore l'analyse (même condition qu'à la sélection) sont gardés. Les éléments dont le référentiel montre le titre sont relus aussi ([ci-dessous](#catégories-du-référentiel)) : si l'un d'eux ne peut plus partir, rien n'est écrit et les requêtes sont refaites. Le batch est inséré en `pending` et ces éléments passent à `submitted` (`batch_id`, `updated_at`, `change_seq`), sans changer `attempts`. Aucun élément gardé : aucune ligne, aucun appel (RG-31).
2. **Assemblage du corps** à partir des éléments soumis.
3. **Retrait des éléments devenus privés ou supprimés** : les éléments soumis sont relus ; un élément coché Privé depuis la transaction est retiré du batch et revient à `extracted`, sans nouvelle fiche (à `analyzed` avec sa fiche s'il en avait une, [ci-dessous](#issue-de-chaque-ligne)) ; un élément supprimé depuis la transaction (E4-05) perd seulement son `batch_id`, sa marque de suppression inchangée (statut, `change_seq`). Le corps est réécrit sans eux. Cette étape se répète jusqu'à ce qu'aucun élément ne soit retiré ; les autres partent la même nuit (RG-12, RG-14, RG-79). Les titres du référentiel sont alors relus une dernière fois : si l'un d'eux ne peut plus partir, les requêtes sont réécrites sans aucun titre. S'il n'en reste aucun, le batch passe en `failed` et rien n'est envoyé. Un élément supprimé n'est jamais remis à `extracted`, ni par un arrêt, ni par un refus, ni par la réconciliation.
4. **Arrêt** : un service qui s'arrête à ce moment n'envoie rien ; le batch passe en `failed`, ses éléments reviennent à `extracted`.
5. **Envoi** : un seul appel, sans nouvelle tentative automatique (une création rejouée serait un double envoi), 10 minutes au plus. Pour un élément coché Privé, il ne reste comme fenêtre que l'envoi lui-même.
6. **Issue** :

| Réponse | Effet |
| --- | --- |
| Acceptée (2xx avec l'identifiant du batch) | Batch `in_progress`, `anthropic_batch_id` et `sent_at` enregistrés |
| Refus (4xx) | Batch `failed` ; ses éléments reviennent à `extracted` sans tentative comptée et repartent la nuit suivante |
| Inconnue : coupure, délai, arrêt pendant l'envoi, crash, redirection, erreur du service (5xx, 529 compris), 2xx sans identifiant lisible | Rien n'est écrit : le batch reste `pending` et la réconciliation le règle |

Les écritures après l'envoi passent par un contexte non annulable, borné à 10 s : un batch accepté pendant un arrêt est enregistré.

**Réconciliation**

- Au démarrage, en arrière-plan, et avant la passe de chaque utilisateur qui a un batch `pending`, quand une clé d'API existe. La passe, la réconciliation et le suivi ne tournent jamais en même temps.
- La liste des batchs de la clé est lue, du plus récent au plus ancien : 100 par page, 10 pages au plus, 2 minutes au plus.
- Pour chaque batch `pending`, du plus ancien au plus récent, un candidat est un batch créé entre 10 minutes avant et 20 minutes après lui, avec le même nombre de requêtes, et dont l'identifiant n'est pas déjà enregistré. Un seul candidat : il est adopté (`in_progress`). Aucun ou plusieurs : le batch passe en `failed`, ses éléments reviennent à `extracted`, et un avertissement `possible_double_send` est logué.
- Une liste en échec ou incomplète laisse le batch `pending` : la garde « batch sans coût » bloque l'utilisateur jusqu'à une réconciliation réussie.
- **Risque résiduel**, accepté au cadrage : un batch accepté par Anthropic mais pas rapproché est renvoyé la nuit suivante. Cas possibles : deux batchs `pending` de même taille, de deux utilisateurs, dans la même fenêtre ; un refus 4xx donné après la création, ce que l'API n'est pas connue pour faire. Au plus un double envoi par batch concerné, toujours logué. En V1, un seul utilisateur et une clé dédiée : seul le second cas reste.

**Logs**

- Une ligne par utilisateur et par passe : `user_id`, `outcome` (`sent`, `nothing_to_send`, ou la raison du refus ou de l'échec), éléments sélectionnés, reels écoutés, éléments soumis et laissés en attente, images sans copie, taille du corps, identifiants du batch, durée.
- Un avertissement par batch dont des éléments cochés Privé ou supprimés ont été retirés avant l'envoi (`analysis pass: items made private or deleted before the send left out`) : `user_id`, `batch_id`, `outcome` `private_after_submit` (le nom reste, il couvre aussi les éléments supprimés), `removed` (éléments retirés), `remaining` (éléments restants).
- Une ligne par image sans copie : `item_id`, `asset_id`, `reason`. Une ligne par batch réconcilié : `batch_id`, `item_count`, `outcome` (`adopted`, `possible_double_send`, `list_failed`, `not_pending`).
- Jamais un titre, une URL, une note, un contenu, une image, un corps, le message d'erreur de l'API ni la clé ; un test le vérifie.

### Voix des reels

Mise en œuvre de RG-106, avec RG-12, RG-27, RG-33, RG-63, RG-81, RG-92, RG-105 et RG-125 (E7-04, change `reel-voice`, décembre 2026, [ADR-0047](adr/0047-voix-des-reels-par-voxtral.md)). `internal/analysis/listen.go`, dans l'étape d'un reel (`internal/analysis/reel.go`) qui lit aussi son [écran](#écran-des-reels) ; vidéo dans `internal/extraction/reel.go`, son dans `internal/soundcopy`, transcription dans `internal/analysis/mistral`.

**Quand** : juste avant l'analyse, sous son verrou. La nuit, après la sélection et avant la construction des requêtes : les reels sélectionnés sont écoutés l'un après l'autre, puis la dépense du mois est relue et le batch est construit depuis la base. À la demande, après les refus et avant la requête. Une réponse redemandée (RG-35) et une seconde passe (RG-39) n'écoutent jamais.

**Quoi** : un lien reconnu par `capture.InstagramPostOf`, public, pas en lien seul, dont l'issue est nulle, `unavailable`, `unreadable` ou `budget`. Les autres issues sont définitives.

**Étapes et gardes**, la première qui échoue arrête l'écoute de ce reel, jamais son analyse :

1. Une clé (`MISTRAL_API_KEY`). Sans elle, la voix n'est ni écoutée, ni écrite, ni loguée (`voice` reste nul) ; une ligne au démarrage le dit. La vidéo est tout de même demandée pour l'écran, s'il y a une clé de l'IA d'analyse.
2. Élément relu : supprimé, privé ou en lien seul, rien n'est demandé ni écrit.
3. Page d'intégration, demandée du seul identifiant : adresse de la vidéo, durée, « pas une vidéo » (`is_video`), « bloquée » (`copyright_blocked`, à côté des données du reel). Plus de 300 s : `too_long`, rien n'est téléchargé.
4. Élément relu, comme en 2.
5. Vidéo : `https` seulement, redirections comprises, 80 Mio au plus, dans un fichier sans nom de `DATA_DIR/tmp`.
6. Son : l'enfant `hippo copy-sound` copie les paquets de la première piste de son dans un M4A, sans rien décoder, et refuse une vidéo dont un paquet de son partage un octet avec un autre paquet ([règles](dev/conventions-backend.md#processus-enfants)). La durée vient des paquets et du taux de la configuration AAC, jamais d'un en-tête. La vidéo est gardée, sans nom, pour l'écran, puis effacée.
7. Réservation (`store.ReserveTranscription`) : dernière relecture de l'élément et du budget, dans la transaction qui laisse partir le son. Refusée quand le coût le plus élevé ferait **atteindre** `MONTHLY_BUDGET_USD`.
8. Envoi du modèle et du son seul, puis règlement (`store.SettleTranscription`) : vrai coût, issue, transcription nettoyée (texte valide, sans caractère de contrôle sauf les retours à la ligne) et coupée après un mot à 20 000 caractères. Le son est effacé.

**Issues**

| Ce qui s'est passé | `voice_outcome` | Coût dans le mois | Service redemandé pendant la passe |
| --- | --- | --- | --- |
| Texte reçu | `read` | le vrai | oui |
| Texte vide, ou vidéo sans piste de son (aucun envoi) | `no_speech` | le vrai, ou rien | oui |
| La page dit que ce n'est pas une vidéo, ou qu'elle est bloquée | `no_video` | rien | oui |
| Plus de 300 s, d'après la page ou d'après le son | `too_long` | rien | oui |
| Vidéo de plus de 80 Mio, annoncés ou lus | `too_large` | rien | oui |
| Vidéo que Hippo ne sait pas lire, ou son que le service ne décode pas (`400`, code 3310) | `unreadable` | rien | oui |
| Coût qui ferait atteindre le budget | `budget` | rien | oui |
| Page ou vidéo non lue, disque plein, enfant qui ne démarre pas, plus le temps d'un appel entier | `unavailable` | rien | oui |
| `429` d'Instagram, ou renvoi à sa page de connexion | `unavailable` | rien | **Instagram ne l'est plus** |
| `429` du service : une seule nouvelle tentative, 5 s après, élément et budget relus | `unavailable` au second | rien | non |
| Autre refus du service (4xx) : clé, crédit, modèle | `unavailable` | rien | non |
| Erreur du service (5xx), connexion refusée ou coupée, réponse illisible, ou aucune réponse en 30 s | `unavailable` | le plus élevé, **jamais renvoyé** | non |
| Élément devenu privé ou supprimé avant l'envoi | aucune | rien | oui |
| Arrêt du service | aucune | le plus élevé si le son était parti | — |

Un élément coché Privé pendant l'envoi garde sa transcription et n'est pas analysé. Quand l'analyse qui suit est indisponible, la transcription et son coût restent ; la fiche, sa date, le statut et les tentatives ne bougent pas (RG-33), et `in_fiche` est faux.

**Bornes**

- Un reel : les 60 premières secondes des 3 minutes de son étape (voix et écran), soit 5 s pour la page (lecture comprise), 20 s pour la vidéo, 5 s pour le son et 30 s pour l'appel. Le son ne part que si ces 30 s restent entières : un appel sans réponse dit donc que le service est en panne, jamais que le NAS était lent. Un service muet coûte une attente et un coût le plus élevé par nuit.
- Une nuit : 30 minutes pour tous les reels ensemble, voix et écran ; aucun ne commence sans sa borne entière : 3 minutes avec un écran à lire, 60 s pour une voix seule. Les autres sont analysés sur ce qu'ils ont la même nuit, `unavailable`. Pendant ce temps, une analyse immédiate répond `409 analysis-busy`.
- À la demande : l'analyse a 6 min 15 s, les 3 minutes de l'étape du reel, 15 s de marge, puis les 3 minutes de son appel ([Analyse immédiate](#analyse-immédiate)).
- Mesures du 17 décembre 2026 (darwin/arm64), pire cas, une vidéo de 80 Mio et 15 Mio de son : mémoire du service +2 Mio, enfant 7 Mio tenus et 15 Mio résidents, 0,2 s sans réseau.

**Logs** : une ligne par écoute (`reel voice`) : `user_id`, `item_id`, `outcome` (l'issue, ou `private_item`, `link_only_item`, `deleted`, `stopped`, `failed`, `item_cost_not_added`), `reason` (classe de l'étape : `page_timeout`, `page_no_video_address`, `video_status`, `video_blocked`, `sound_fragmented`, `sound_shared`, `service_status`, `service_no_answer`, `service_timeout`, `service_down`, `instagram_login`, `instagram_wait`, `instagram_down`, `no_time_left`…), `http_status`, `video_bytes`, `sound_bytes`, `sound_tracks` quand il y en a plusieurs, `seconds`, `cost_usd`, `duration_ms`. La ligne de la passe compte les reels auxquels le service a répondu (`listened`). Jamais une adresse, l'identifiant du reel, un texte, la clé ni le message du service ; un test le vérifie.

### Écran des reels

Mise en œuvre de RG-107, avec RG-12, RG-33, RG-37, RG-39, RG-63, RG-81, RG-92 et RG-105 (E7-04, change `reel-images`, décembre 2026, [ADR-0050](adr/0050-images-des-reels.md)). `internal/analysis/look.go`, dans l'étape d'un reel (`internal/analysis/reel.go`) ; images dans `internal/framegrab` (enfant `hippo grab-frames`), couverture dans `internal/extraction/reel.go` puis `internal/imagecopy`, corps des appels dans `internal/analysis/screen_request.go`, réponses dans `internal/analysis/screen_answer.go`, consignes dans [`prompt/screen/`](prompt/screen/README.md).

**Quand** : dans la même étape que la [voix](#voix-des-reels), juste après elle, depuis la vidéo téléchargée une seule fois. L'étape existe dès qu'il y a une clé de l'IA d'analyse (`ANTHROPIC_API_KEY`), avec ou sans clé de transcription. Une réponse redemandée (RG-35) et une seconde passe (RG-39) lisent le texte gardé.

**Quoi** : un lien reconnu par `capture.InstagramPostOf`, public, pas en lien seul, dont `screen_outcome` est nul, `unavailable`, `unreadable` ou `budget`. Les autres issues sont définitives. Un reel dont la voix est définitive est redemandé à Instagram pour son seul écran.

**Étapes et gardes**, dans l'ordre ; un refus commun (page, durée, vidéo) arrête la voix et l'écran, jamais l'analyse :

1. Les gardes de la passe : Instagram laissé tranquille, appels de l'écran arrêtés pour la passe, temps de la nuit.
2. Élément relu (lecture 1), puis la page : plus de 300 s, `too_long` pour les deux ; sans vidéo, la voix est `no_video` et l'écran passe à la couverture.
3. Élément relu (lecture 2), puis la vidéo, 80 Mio au plus : `too_large` pour les deux.
4. La voix, si elle est à écouter.
5. Élément relu (lecture 3), place sur le disque (128 + 16 Mio et la marge), puis les images : l'enfant `hippo grab-frames` garde une image par seconde (0 à 300 s), à 720 × 1280 au plus, et des planches de 48 vignettes de 144 × 256 numérotées par leur seconde ; il s'arrête de lui-même à 45 s et garde ce qu'il a (`partial`).
6. Plus de 16 images : le **repérage**, sur les planches. Sa réponse donne au plus 16 secondes ; illisible ou sans numéro valide, 16 images à intervalles réguliers (`fallback`). Il ne part que s'il reste son temps et celui de la lecture.
7. La **lecture**, des images choisies (toutes jusqu'à 16), chacune annoncée « Image N (à X s) ».
8. Chaque appel réserve son coût le plus élevé (`store.ReserveScreenCall`), avec la dernière lecture de l'élément et du budget (lectures 4 et 5), puis le règle au vrai (`store.SettleScreenCall`), ajouté au coût de l'élément.

**La couverture donnée par Instagram** (jamais celle que l'élément garde, [Couverture d'un élément](#couverture-dun-élément), que cette lecture ne lit ni ne change) : une page qui dit que ce n'est pas une vidéo, ou qu'elle est bloquée (`copyright_blocked`), et qui donne `display_url` en `https` : élément relu, couverture téléchargée sous la politique de la vidéo (`https` seulement, redirections comprises, 5 s, 8 Mio), copiée par `hippo copy-image` (sans métadonnées), puis lue seule, « Image 1 (couverture) » ; l'issue est `cover`. Sans `display_url` : `no_video`. Une page sans vidéo ni raison ne donne pas de couverture : la vidéo peut revenir, l'écran est `unavailable` comme la voix.

**Ce qui part** : le modèle d'analyse, le texte système et la consigne de [`prompt/screen/`](prompt/screen/README.md), un libellé par image et des JPEG réencodés par Hippo sans métadonnées. Ni la vidéo, ni la couverture telle qu'Instagram la donne, ni légende, transcription, adresse, identifiant, note ou nom. `thinking` désactivé. Le corps est écrit dans un fichier sans nom, puis envoyé une fois.

**Issues**

| Ce qui s'est passé | `screen_outcome` | Coût dans le mois | Appels de l'écran pendant la passe |
| --- | --- | --- | --- |
| Lecture avec un texte | `read` (`cover` pour une couverture) | le vrai | oui |
| Lecture sans rien d'écrit ni de montré | `blank`, définitive | le vrai | oui |
| Lecture coupée par son plafond | `read`, lignes entières gardées, définitive ; `cut` dans le log | le vrai | oui |
| Lecture sans aucun texte | `unavailable` | le vrai | oui |
| La page dit que ce n'est pas une vidéo, sans couverture | `no_video` | rien | oui |
| Plus de 300 s, d'après la page ou les images | `too_long` | rien | oui |
| Vidéo de plus de 80 Mio | `too_large` | rien | oui |
| Vidéo illisible (coupée, sans piste d'images, pas H.264, plus de 1080 × 1920, mémoire, temps), couverture qui n'est pas une image, `400 invalid_request_error` | `unreadable` | rien | oui |
| Coût qui ferait atteindre le budget | `budget` | rien (un repérage déjà payé reste) | oui |
| Page, vidéo ou couverture non lue, plus le temps d'un appel entier, disque plein, enfant qui ne démarre pas | `unavailable` | rien | oui |
| Autre refus (4xx) : clé, crédit, `429`, modèle | `unavailable` | rien | **non** |
| Erreur du service (5xx), connexion refusée ou coupée, réponse illisible, aucune réponse dans son temps | `unavailable` | le plus élevé, **jamais renvoyé** | **non** |
| Élément devenu privé, supprimé ou en lien seul avant un envoi | aucune | rien de plus | oui |
| Arrêt du service | aucune | le plus élevé si l'appel était parti | — |

Un élément coché Privé pendant la lecture garde son texte et n'est pas analysé ; supprimé, il ne garde rien et le coût reste dans le mois. Quand l'analyse qui suit est indisponible, le texte et son coût restent ; la fiche, sa date, le statut et les tentatives ne bougent pas (RG-33), et `screen_in_fiche` est faux.

**Réponses** : le repérage est le premier objet `{…}` de son texte, `{"choix": [{"n": …}]}` ; les numéros hors de la vidéo ou répétés sont écartés, au-delà de 16 on en garde 16 à intervalles réguliers ; `raison` n'est ni gardée ni loguée. La lecture est coupée à sa dernière ligne exactement « MONTRÉ » ; texte nettoyé (UTF-8 valide, sans caractère de contrôle ni de format sauf les retours à la ligne, `＜` et `＞` de pleine chasse rendus `<` et `>`), balises du message d'analyse neutralisées, espaces entre `<`, `/` et le nom compris (`<` devient `‹`), partie écrite bornée à 20 000 caractères et partie montrée à 4 000, coupées à une ligne entière.

**Dans la requête d'analyse** : après `<transcription>`, `<ecran_ecrit>` puis `<ecran_montre>`, chacun seulement avec un texte, dans l'analyse et la seconde passe ; jamais une image. Le contrôle de la fiche compte ce qui est écrit comme une source de faits, jamais ce qui est montré ; une adresse seulement lue à l'écran n'est jamais un lien (RG-37).

**Bornes**

| | Borne |
| --- | --- |
| Images (l'enfant) | 60 s, arrêt de lui-même à 45 s ; 160 Mio ; 301 images ; fichiers de 128 et 16 Mio |
| Couverture | 5 s, 8 Mio ; copie 30 s au plus |
| Repérage | 20 s, toujours entières, avec les 40 s de la lecture |
| Lecture | 40 s, toujours entières |
| Un reel, voix et écran | 3 minutes : 60 s pour la voix, puis 120 s pour l'écran |
| Les reels d'une nuit | 30 minutes ; aucun ne commence sans ses 3 minutes |
| Une analyse immédiate | 6 min 15 s : l'étape du reel, 15 s de marge, puis les 3 minutes de l'appel ; le serveur attend 7 minutes |

Coût le plus élevé : 1 300 tokens une image, 2 600 une planche ou une couverture (plus, d'après sa taille, pour une couverture plus grande qu'une planche), 1 000 tokens de texte pour le repérage et 1 500 pour la lecture, plus `max_tokens` (2 000 et 8 000) : 0,0029 $ pour 7 planches, 0,0062 $ pour 16 images, aux prix de Haiku 5.5.

**Logs** : une ligne par écran (`reel screen`) : `user_id`, `item_id`, `outcome` (l'issue, ou `private_item`, `link_only_item`, `deleted`, `stopped`, `failed`, `item_cost_not_added`), `reason` (classe de ce qui l'a arrêté : `grab_<raison>`, `choose_status`, `read_status`, `choose_no_answer`, `read_no_answer`, `read_unreadable`, `read_empty`, `cover_<raison>`, `service_down`, `instagram_down`, `no_time_left`, `budget`…), `http_status`, `frames`, `sheets`, `decode_ms`, `peak_bytes`, `chosen`, `fallback`, `partial`, `cut`, `input_tokens`, `output_tokens`, `cost_usd`, `duration_ms`. La ligne de la passe compte les reels dont la lecture a répondu (`looked`). Jamais une adresse, l'identifiant du reel, un texte, les raisons du repérage, la clé ni un message du service ; un test le vérifie.

### Aperçu de partage

Mise en œuvre de RG-154, avec RG-01, RG-12, RG-38 et RG-147 ([ADR-0058](adr/0058-apercu-de-lien-par-l-iphone.md)), change `link-preview`, décembre 2026. Une publication Reddit n'est jamais ouverte par le NAS ; l'image que l'iPhone en fait au partage est tout ce qu'Hippo en voit.

**Dans l'extension de partage** : l'aperçu est demandé une fois, à l'ouverture de la feuille, par `LPMetadataProvider`, pour l'adresse sans ce que le partage y ajoute (`RedditAddress`, mêmes cas de test que `capture.RedditPostOf`). La capture part sans l'attendre et sans changer. L'image part ensuite, une fois, vers l'élément répondu, nouveau ou déjà là. Rien ne part si « Privé » est coché, si l'élément répondu est privé, ou si la capture a échoué. Après la fermeture de la feuille, le travail finit sur le temps que le système accorde (`performExpiringActivity`), 30 s au plus. Le titre rendu n'est pas envoyé : il a trois formes, dont « Reddit ».

**Ce que le NAS en fait** (`PUT /api/items/{item_id}/share-preview`), en une transaction :

| Élément | Effet |
| --- | --- |
| `queued`, `extracted`, `failed`, sans image | L'image est gardée, l'état ne change pas ; l'analyse qui vient la lit |
| `analyzed`, sans image (publication partagée de nouveau) | L'image est gardée, et l'élément repart une fois dans la file de la nuit, avec sa fiche en attendant |
| A déjà une image | `204`, rien n'est écrit |
| `submitted`, privé, lien seul, ou autre qu'une publication Reddit | `409` |

Une demande à l'IA déjà partie sans l'image n'est pas refaite aussitôt : sa réponse est gardée si c'est une analyse immédiate, et l'élément attend la nuit suivante, qui lit l'aperçu.

**À l'IA** : la [copie de l'image](#copie-de-limage), comme pour une image capturée, mais sans la ligne des votes et des commentaires, dont le nombre est faux. Elle est cherchée sur la copie : une ligne fine (5 % de la hauteur au plus), seule dans les 12 % du bas d'une image carrée, sous un vide d'au moins 8 %. Sans elle, l'image part entière. Le fichier gardé, montré et exporté ne change pas. Le bloc `<element>` a une ligne de plus, `aperçu_de_partage` ([contrat du message](prompt/system-prompt.md#message-utilisateur--lélément)). La seconde passe (RG-39) n'a pas lieu : elle demande un texte. Les demandes de la note de capture sont suivies comme celles d'une image (RG-158, change `preview-note-requests`). Une image de 1024 × 1024 ajoute environ 0,00007 $ en batch.

**À l'écran** : la fiche montre l'aperçu entier, à la place de sa couverture, comme l'image d'un élément image ; les listes montrent sa couverture. La fiche se dit écrite « d'après l'aperçu de la publication Reddit » quand l'aperçu est arrivé avant l'analyse qui l'a écrite (`created_at` de l'image, `analyzed_at` de l'élément), et d'après l'adresse sinon ; le statut ne suffit pas, un élément devenu privé redevient `analyzed` sans avoir été relu. Quand son contenu est partiel, le conseil suit la même règle.

### Copie de l'image

Mise en œuvre de RG-38. L'IA reçoit une copie, jamais le fichier stocké, qui ne change pas.

- **Processus enfant** `hippo copy-image`, aux mêmes règles que celui de l'extraction : environnement réduit à `GOMAXPROCS=2`, ni configuration, ni base, ni log. Il reçoit l'image stockée en lecture seule sur le descripteur 3 et écrit la copie dans un fichier temporaire sans nom, descripteur 4. Aucun chemin ne traverse la frontière du processus. Une image à la fois.
- **Étapes** : lecture de l'en-tête seul ; plus de 50 Mpx, refus sans décodage. Décodage (JPEG, PNG, WebP ; HEIC, images en grille comprises). Réduction, jamais d'agrandissement : moyenne de blocs entiers, puis interpolation bilinéaire jusqu'à 1 568 px sur le grand côté. Redressement : orientation EXIF d'un JPEG, propriétés `irot` et `imir` d'un HEIC. Transparence aplatie sur du blanc. Pour un [aperçu de partage](#aperçu-de-partage) seulement, effacement de la ligne des votes et des commentaires (RG-154). Encodage JPEG qualité 85, sans aucun segment de métadonnées (ni EXIF, ni XMP, ni profil ICC, ni commentaire).
- **Couleurs** : un HEIC et un WebP avec pertes sont convertis selon la matrice et la plage qu'ils déclarent ; un HEIC à matrice inconnue est illisible. Le profil ICC (Display P3) est ignoré : une telle photo sort un peu moins saturée.
- **Limites** : 256 Mio de mémoire (limite souple 200 Mio), 30 s, copie de 5 Mio au plus.
- **Échec** : la requête part sans bloc image (RG-38), la passe continue. Raisons loguées : `too_many_pixels`, `undecodable`, `too_large`, `timeout`, `copy_failed`, `asset_missing`. Un enfant qui ne peut pas démarrer (binaire absent, `fork` refusé) arrête la passe de l'utilisateur avant la soumission (`copier_unavailable`) : rien n'est envoyé.
- **Cas connus sans image** à 48 Mpx : JPEG progressif, PNG entrelacé, PNG 16 bits, HEIC de plus de 8 bits. Les téléphones écrivent des JPEG de base et des PNG non entrelacés.
- **Bibliothèques** : `golang.org/x/image` v0.47.0 (WebP, interpolation) et `github.com/gen2brain/h265` v0.2.4 (HEIC, Go pur, sans cgo), accord de Ghislain le 6 novembre 2026. Seul `internal/imagecopy` les importe (règle `depguard` `image-decoding-only-in-imagecopy`).
- **Mesures de l'enfant** du 6 novembre 2026 (darwin/arm64, images synthétiques bruitées, lancement compris) :

| Image | Pic résident | Temps |
| --- | --- | --- |
| JPEG 12 Mpx | 44 Mo | 0,33 s |
| Capture d'écran PNG, 1290 × 2796 | 40 Mo | 0,06 s |
| HEIC 12 Mpx | 53 Mo | 0,54 s |
| JPEG 48 Mpx | 91 Mo | 1,10 s |
| HEIC 48 Mpx, en grille | 120 Mo | 1,91 s |
| PNG 48 Mpx | 209 Mo | 0,46 s |

Mesuré le 6 novembre 2026 dans le conteneur linux/arm64 limité à 384 Mo : un HEIC de 48 Mpx copié pendant la lecture d'un PDF de 49 Mo. La mémoire du conteneur a culminé à 215 Mio, sans processus tué ; le service a répondu à tous les contrôles de santé et le dossier temporaire était vide après coup. Le pire cas mesuré, un PNG de 48 Mpx, a culminé à 289 Mio. Ces pics ont été mesurés avec une surveillance à la milliseconde ; à 10 ms, un enfant peut aller un peu plus loin avant de s'arrêter, ce qui reste à remesurer pour les cas qui dépassent la limite (PNG entrelacé ou 16 bits). La copie y a pris 13 à 16 s quand l'enfant surveillait sa mémoire toutes les millisecondes, 2,3 s avec l'intervalle de 10 ms retenu pour la copie d'image ; sur le NAS (amd64), le 12 novembre 2026, l'envoi d'un batch avec une capture d'écran et une page a pris 829 ms au total, copie de l'image comprise ; une photo HEIC de 48 Mpx y est copiée en 4,0 s (21 décembre 2026, [ADR-0050](adr/0050-images-des-reels.md)), une copie au-delà de 30 s partant sans image. Le plafond reste à 50 Mpx.

Le plafond de 50 Mpx tient sous la limite de 256 Mio. La limite du conteneur passe à 384 Mo pour faire place à cet enfant ([ADR-0038](adr/0038-limite-memoire-384-mo.md)).

### Suivi du batch et résultats

Mise en œuvre de RG-12 à RG-14, RG-30, RG-35 à RG-37, RG-50 à RG-59, RG-61, RG-64, RG-79 à RG-81 et RG-90 par E3-02 à E3-05 (change `apply-batch-results`, novembre 2026). Packages `internal/analysis` (suivi, validation, coût), `internal/analysis/anthropic` (état du batch et lecteur des résultats), `internal/store` (écritures), `internal/naming` (normalisations).

#### Suivi (étape 4)

- **Quand** : au démarrage, après la réconciliation ; puis toutes les 15 minutes (`analysis.FollowInterval`), l'attente suivante ne commençant qu'à la fin du suivi en cours (aucun suivi en file), chaque suivi finissant par la [comparaison des fiches](#comparaison-de-deux-fiches), puis par la [recherche sur internet](#recherche-sur-internet) ; et dans la passe de nuit, pour chaque utilisateur, après la réconciliation de ses batchs `pending` et avant la garde « batch sans coût ». Le suivi prend le même verrou que la passe et la réconciliation.
- Sans clé d'API, rien n'est suivi et rien n'est logué à chaque passage.
- **Batchs suivis**, par utilisateur (RG-90) : ceux `in_progress`, du plus ancien au plus récent, et ceux `ended` sans coût (aucun écrivain n'en laisse depuis E3-02). Rien à suivre : aucun appel.
- **État du batch**, demandé à Anthropic (1 minute au plus, nouvelles tentatives du SDK comprises) :

| Réponse | Effet |
| --- | --- |
| En cours ou en annulation | Rien n'est écrit (`in_progress`) |
| Terminé | Lecture et application des résultats, 10 minutes au plus |
| Inconnu (404) ou archivé | Fermeture du batch, résultats indisponibles (ci-dessous) |
| Toute autre erreur (401, 5xx, délai) | Rien n'est écrit (`poll_failed`) ; nouvel essai à l'occasion suivante |

- Une clé révoquée ou fausse donne `poll_failed` toutes les 15 minutes, et le batch bloque l'utilisateur jusqu'à ce que la clé soit corrigée ; visible dans les logs seulement : l'API ne l'expose pas, et Réglages n'en montre aucune alerte (hors du change `settings`, 7 décembre 2026 ; point ouvert dans le [backlog, E3-08](backlog.md#e3-08--respecter-le-budget-mensuel--m)).
- Un batch à suivre sans `anthropic_batch_id` (aucun écrivain n'en laisse) ne peut pas être demandé : il est fermé comme aux résultats indisponibles.
- Lire un batch n'envoie rien et ne construit aucune requête (RG-12) : seuls l'état et les résultats sont lus.
- **Secondes passes** (RG-39, change `haiku-5-5`) : une fois tous les batchs du suivi lus, en entier ou non, les éléments dont la fiche vient d'être écrite sont [contrôlés](#contrôle-de-la-fiche-et-seconde-passe), et les fiches incomplètes complétées, un appel direct après l'autre, sous le même verrou. Dans la passe de nuit, elles viennent après l'envoi : elles ne retardent jamais le batch.

#### Lecture des résultats

- Le fichier des résultats est lu **une ligne à la fois**, par le lecteur de Hippo et non par le flux du SDK, qui s'arrête à la première ligne illisible. Une ligne fait **4 Mio au plus** (4 194 304 octets) : une sortie de 18 000 tokens, bloc de réflexion compris, fait environ 100 Ko. La mémoire est bornée à une ligne et sa forme décodée.
- **Ligne illisible** : pas du JSON, sans `custom_id`, d'un type de résultat inconnu, `succeeded` sans message, ou plus de 4 Mio. Elle est sautée et comptée, la lecture continue ; son élément reste sans résultat. Une ligne vide n'est pas une ligne.
- Un résultat dont le `custom_id` n'est pas un élément `submitted` de ce batch et de cet utilisateur est ignoré et compté (`unknown`). Une ligne répétée n'est appliquée qu'une fois.
- **Contrôle de l'enveloppe**, une fois par batch, avant la première ligne : la version de l'enveloppe enregistrée dans le batch est comparée à celle du binaire. Différente (un redéploiement entre l'envoi et les résultats), chaque réponse `succeeded` remet son élément dans la file sans tentative comptée.
- **Lecture coupée** (coupure, délai, arrêt du service) : les sommes de tokens lues et le nombre de lignes sont enregistrés dans le batch quand cette lecture est allée plus loin que la précédente (`results_lines_read`) ; `read_failed` est logué ; la lecture suivante reprend depuis le début. Rien n'est appliqué deux fois, rien n'est perdu.
- **Écriture refusée par la base** (contrainte, disque plein, ligne abîmée), hors contexte fini : une réponse valide que la base refuse d'écrire est réglée une fois avec une tentative et le code `storage_failed` (RG-35), `failed` à la troisième tentative ; la ligne est logguée en erreur (`error_type=store`). Sans ce repli, un échec reproductible sur une ligne ferait échouer chaque lecture au même endroit : le batch ne fermerait jamais et bloquerait toutes les nuits suivantes. Si ce réglage échoue aussi (base indisponible), ou si l'écriture de toute autre issue échoue, la lecture est coupée comme ci-dessus et retentée au suivi suivant. Une panne persistante de la base donne donc une ligne d'erreur toutes les 15 minutes, et la garde « batch sans coût » bloque les nuits tant qu'elle dure.

#### Issue de chaque ligne

| Ligne | Élément ensuite |
| --- | --- |
| `succeeded`, enveloppe du batch différente de celle du binaire | `extracted`, `batch_id` nul, tentatives et `last_error` inchangés |
| `succeeded`, `stop_reason = max_tokens`, première fois | `extracted`, `batch_id` nul, `incomplete_retried` à 1, sans tentative ; plafond de 18 000 la nuit suivante (RG-36) |
| `succeeded`, `stop_reason = max_tokens`, déjà retentée | `failed`, `last_error = too_long` (« fiche trop longue »), sans tentative ; contenu extrait gardé (RG-36) |
| `succeeded`, autre `stop_reason`, ou validation en échec | Une tentative, `last_error = invalid_response` ; `extracted` avec `batch_id` nul, puis [redemandée tout de suite](#réponse-rejetée-redemandée-tout-de-suite), ou `failed` à la 3e tentative (RG-35) |
| `succeeded`, réponse valide | `analyzed` ([écriture](#écriture-dune-réponse-valide)) ; `extracted` après une analyse immédiate dont la demande n'avait pas l'aperçu arrivé entre-temps ([aperçu de partage](#aperçu-de-partage)) |
| `succeeded`, réponse valide que la base refuse d'écrire | Une tentative, `last_error = storage_failed` ; `extracted` avec `batch_id` nul, ou `failed` à la 3e tentative (RG-35) |
| `errored` | Une tentative, `last_error = request_errored` ; `extracted`, ou `failed` à la 3e tentative (RG-35) |
| `expired`, `canceled` | `extracted`, `batch_id` nul, sans tentative (RG-35) |
| Ligne illisible, ou aucune ligne pour l'élément | `extracted`, `batch_id` nul, sans tentative, à la fermeture du batch (RG-35) |

- Chaque issue s'écrit en une transaction `BEGIN IMMEDIATE` qui relit l'élément pour l'utilisateur, et n'écrit que s'il est encore `submitted` dans ce batch et non supprimé : c'est la clé d'idempotence. Un élément supprimé depuis l'envoi ne reçoit rien (RG-79), et aucune proposition ni aucun tag n'est créé pour lui. Chaque écriture avance `updated_at` et `change_seq` ([ADR-0035](adr/0035-contrat-identifiants-et-synchronisation.md)).
- Une remise en file ne remet jamais `attempts` à zéro, sauf la réanalyse annulée ci-dessous. Un élément `failed` par une ligne de batch garde son `batch_id` (trace de la dernière tentative) ; un élément `extracted` l'a nul.
- Un élément coché Privé après le départ de son batch en reçoit le résultat (RG-13, RG-14). Revenu à `extracted` sans fiche (réponse coupée, requête non traitée), il ne repart pas : il est privé (RG-12).
- **Réanalyse en file annulée** (RG-14, décidé le 30 novembre 2026 avec Ghislain) : un élément privé qui a une fiche n'est jamais laissé `extracted`. Toute transaction qui remet des éléments à `extracted` (issue d'une ligne ou d'un appel direct, retrait d'éléments devenus privés, batch refusé ou en échec, fermeture du batch) et le fait de cocher Privé, par la fiche ou par une capture en doublon (RG-15), le ramènent à `analyzed`, avec sa fiche, son classement et `analyzed_at` inchangés, `batch_id` nul, `attempts`, `last_error` et `incomplete_retried` remis à zéro, dans la même transaction et avec son `change_seq`. Décocher Privé ensuite ne le remet pas en file.
- `last_error` ne contient qu'un **code d'échec**, jamais le message de l'API ni celui du validateur, qui peuvent citer la requête ou la fiche.

#### Validation

L'ordre de validation d'une réponse, ses classes de motif et ce qui est rejeté sont dans [`prompt/README.md`](prompt/README.md#validation-dune-réponse). Les étapes qui ne lisent pas la base tournent dans `internal/analysis`, avant la transaction ; celles qui la lisent (type, template, catégorie) dans la transaction d'écriture. La première étape en échec rejette la réponse entière : rien n'est écrit, ni fiche, ni proposition, ni tag (RG-35). Quatre écarts sont tolérés. Un membre que le schéma ne connaît pas et qui est vide (`null`, `""`, `[]`, `{}`) est retiré avant la validation, et absent de la fiche enregistrée (RG-35, change `haiku-5-5`) ; de même la forme vide du type ou de la catégorie, à côté de l'autre forme remplie (`{"key": "tip", "proposed": null}`, change `analysis-prompt-13`). Un membre inconnu ajouté à la racine de la fiche ou à côté d'elle est retiré aussi, même rempli, quand il ne fait que répéter la fiche ou le titre : ses nombres, ses mots de code et presque tous ses mots y sont déjà, ses adresses et ses blocs de code aussi (RG-35, change `free-sections`, [détail](prompt/README.md#validation-dune-réponse)). S'il apporte quelque chose et que c'est le champ d'un autre type, il devient une section libre, son texte gardé mot pour mot (RG-103, change `free-sections`). Une fiche écrite comme un texte est lue quand ce texte commence par un objet JSON complet et que rien de neuf ne le suit ; la fiche enregistrée est cet objet, et les membres de l'enveloppe écrits après lui, quand ils manquent à la réponse, y prennent leur place (RG-35, change `free-sections`). Une chaîne vide dans un champ qui peut être `null` devient `null` : c'est ainsi que l'IA écrit une information inconnue dans le [schéma d'envoi](prompt/README.md#schéma-denvoi). Une liste de sections libres vide (`extra_sections`) est retirée de la même façon, sans être comptée : la fiche enregistrée n'a ce membre que s'il contient une section (RG-103, change `free-sections`). Une réponse valide perd, avant son écriture, les [liens absents de la source](#liens-absents-de-la-source) (RG-37). Une réponse qui désigne un type ou une catégorie fusionnés entre-temps n'est pas un rejet : elle est rangée sous la cible finale, tant que la marque de suppression existe (RG-57, RG-74). Le schéma assemblé est compilé une fois au démarrage ; un schéma de fiche sans `x-schema-version` arrête le démarrage.

**Déploiement d'un changement de schéma** : un schéma de fiche modifié sans changement de la version de l'enveloppe, déployé pendant qu'un batch est en cours, valide ses réponses contre le nouveau schéma, qui peut les rejeter avec une tentative. On déploie donc un tel changement quand aucun batch n'est en cours : la dernière ligne `analysis follow-up` du batch de la nuit donne `outcome=ended` ou `results_unavailable`. Un champ facultatif ajouté à une fiche n'est pas concerné : les réponses en cours restent valides.

#### Écriture d'une réponse valide

Une transaction par élément (`store.WriteAnalysis` pour une ligne de batch, `store.WriteCallAnalysis` pour un appel direct, même code), dans cet ordre :

1. **Type** (RG-57) : un type existant choisi par sa clé ; un type proposé dont la clé existe déjà range l'élément sous ce type, sans le modifier, avec sa fiche générique (RG-72) ; la clé d'un **type fusionné**, choisie ou proposée, range l'élément sous le type vivant où finissent ses fusions (`finalType`), avec sa fiche générique, sans rien créer, tant que la marque de suppression existe : 30 jours au moins, jusqu'à la purge suivante (E4-08) ; la clé d'un type **supprimé à la main**, ou dont les fusions finissent à un tel type, est un rejet (`unknown_type`) quand elle est **choisie** ; **proposée**, le type de cette clé revient `proposed`, sur sa ligne, avec le nom et la raison de la proposition, sans description ni redirection (E9-08) ; sinon le type est créé `proposed`, sans template, partagé par tous les utilisateurs ([limite de la V1](#modèle-de-données), `content_types`).
2. **Catégorie** (RG-53 à RG-55, RG-59) : une catégorie de l'utilisateur choisie par son id, ou la **cible finale** d'une catégorie fusionnée choisie par son id, tant que la marque de suppression de celle-ci existe (`finalTarget`, RG-74 ; une catégorie supprimée à la main reste un rejet) ; une catégorie proposée a d'abord son parent fusionné remplacé par sa cible finale, puis son parent corrigé (RG-55), puis est rapprochée par **nom normalisé** des catégories non supprimées de l'utilisateur sous ce parent (RG-54) ; sans correspondance, elle est créée `proposed`, sans couleur propre (héritée du parent, RG-59), et l'élément y est rangé.
3. **Catégories secondaires** (RG-50, change `analysis-prompt-13`) : une fois la principale connue, les ids de `secondary_category_ids` sont lus dans l'ordre de la réponse (`suitingCategories`). Une catégorie fusionnée mène à sa cible finale. Sont laissées de côté une catégorie inconnue, supprimée ou d'un autre utilisateur, la principale, une catégorie au-dessus ou au-dessous d'elle, une déjà gardée, et toutes celles après les deux premières gardées : jamais un rejet, mais un nombre dans les [logs](#logs). Le jeu gardé remplace l'ancien, même vide.
4. **Sujets** (RG-34) : les trois premiers noms distincts une fois normalisés (RG-54), sans les vides ni ceux de plus de 80 caractères ; ils remplacent les anciens.
5. **Tags** (RG-58, RG-74) : chaque tag normalisé reprend le tag non supprimé de l'utilisateur de ce nom ; sinon, un **ancien nom** de l'utilisateur mène au tag actuel, aux conditions des [anciens noms](#tags) (`store.resolveAnswerTag`, E4-08) ; sinon un tag est créé, et l'ancien nom identique est retiré. Les tags de l'élément sont remplacés par ce jeu, chacun une fois : deux noms qui mènent au même tag n'en donnent qu'un ([Tags](#tags)).
6. **Corrections manuelles** (RG-60, RG-61) : un champ listé dans `user_edited` (type, catégorie, tags) est validé, mais garde sa valeur et ne crée rien ; pour `title`, celui de la réponse va dans `given_title` et celui de l'utilisateur reste (RG-163) ; ses passages modifiés, ajoutés et annotés restent aussi, sans leur place, et ceux qu'il avait retirés reviennent (RG-165, `rewritePassages`) ; `category` couvre la principale et les secondaires. La fiche doit être au format du **type corrigé**, ou `generic` s'il n'a pas de template, quel que soit le type que la réponse nomme (`checkType`) : sinon la réponse est rejetée (`template`) et redemandée. Exception : un élément devenu privé pendant l'appel garde la fiche reçue, puisque rien ne peut être redemandé (RG-12, RG-14).
7. **Élément** : statut `analyzed`, type, catégorie, titre, fiche (telle que reçue, compactée, sans les membres vides retirés à la [validation](#validation)), texte de recherche, langue, fraîcheur, contenu pauvre et ce qui manque (RG-37), question pour le web (ci-dessous), ce que la note de capture a fait laisser de côté et ce qu'elle ajoute (ci-dessous), modèle, version du prompt et version de l'enveloppe **du batch**, ou pour un appel direct ceux de la configuration avec laquelle la requête a été construite, version du schéma de la fiche (RG-64), `analyzed_at` (ci-dessous) ; `attempts`, `last_error` et `incomplete_retried` remis à zéro ; `batch_id` nul pour un appel direct ; position de lecture (`read_progress`) remise à 0 si l'élément avait déjà une fiche avant cette écriture, gardée sinon (RG-62) ; nouveau `change_seq`. Le statut de lecture, l'épingle, les annotations et la note de capture ne sont jamais écrits (RG-61).

- **`analyzed_at` croît strictement** pour un utilisateur (E4-06, change `morning-review`, 3 décembre 2026) : c'est l'heure du serveur, sauf si elle n'est pas postérieure à tous les `analyzed_at` de l'utilisateur (l'ancien de l'élément réanalysé et ceux des marques de suppression compris) et à sa **date de revue** ; c'est alors une milliseconde après la plus tardive de ces dates. Lue et écrite dans la transaction de l'élément, elle suit l'ordre des écritures, même dans une même milliseconde ou quand l'horloge recule : comparer des dates ne manque aucun élément à la [revue](#revue) (RG-70, RG-71). Elle peut donc avancer sur l'horloge et sur `updated_at`, qui reste l'heure du serveur : de quelques millisecondes d'ordinaire, de la durée du recul quand l'horloge recule ; les dates des autres utilisateurs ne comptent pas (RG-90).
- Rien de ce qui existe ne change : aucune catégorie, aucun type, aucun tag n'est renommé, déplacé, fusionné ni supprimé (RG-56). Une catégorie, un type ou un tag réutilisé l'est tel quel.
- Deux éléments d'un même batch qui proposent la même catégorie, le même type ou le même nouveau tag n'en créent qu'un : les transactions se suivent, la seconde trouve la ligne de la première ; les index uniques rendent un doublon impossible.
- **Question pour le web** (RG-34, change `analysis-prompt-13`, `webQuestion` dans `internal/analysis/subjects.go`) : gardée pour un lien seulement, de 200 caractères au plus, sans adresse. Une question qui reprend ce que **seule la note de capture** dit est écartée : un nombre, ou un mot de trois lettres ou plus qui n'est pas un mot grammatical (article, pronom, préposition, auxiliaire…), et qui n'est ni dans le nom du site, ni dans le contenu, la transcription ou le texte lu à l'écran (`factcheck.OnlyInNote`). Le titre ne compte pas comme source ; dès que l'élément a été analysé, il compte comme la note : l'IA a pu l'écrire après l'avoir lue. La question est aussi écartée si la note a changé depuis l'envoi : un appel direct compare la note envoyée, un batch lit `note_changed`. Changer ou effacer la note vide la question dans la même écriture. Une question écartée ne rejette rien.
- **Les deux textes de la note de capture** (RG-155, change `capture-note`, `withNoteTexts` dans `internal/analysis/note_texts.go`) : `note_left_out` et `note_added` remplacent les anciens, même vides. Aucun ne rejette une réponse, qui est payée : ce qui ne convient pas est vidé, et compté dans les logs.
  - `note_left_out` : une ligne, sans point final, 200 caractères au plus, coupée après un mot entier suivi de « … ». Nul quand il ne nomme rien : ni lettre ni chiffre, ou un seul mot de remplissage (« aucun », « rien », « null », « néant », « vide »). Gardé même s'il n'a aucun mot de la note : quelque chose manque à la fiche. Vidé seulement quand la requête ne portait **sûrement** aucune note : élément `note` ; appel direct parti sans note ; batch dont l'élément n'a pas de note et dont `note_changed` vaut 0.
  - `note_added` : gardé seulement si la note **du moment de l'écriture** le dit (`factcheck.SaidBy`) : chacun de ses nombres y est, chacune de ses adresses aussi (avec ou sans `https://` ; un nom de site seul en est une, `avis-fictor.com`, reconnu à une courte liste de fins : `Node.js` n'en est pas une), et au moins la moitié de ses mots qui disent quelque chose, comparés comme pour la question ci-dessus, sans leur « e » final (« testé », « testée ») ; un nombre en lettres se compare comme un nombre, pas comme un mot. « Veux », que le prompt fait écrire (« Tu veux de l'huile… »), ne compte ni pour ni contre ; les mots de `note_left_out` non plus : « sans le bootcamp » ne dit pas « Tu as suivi le bootcamp ». « Fait », « vu » et « lu » comptent toujours, « déjà » quand l'ajout ne dit rien d'autre : « Tu l'as déjà vu. », « Tu l'as déjà. ». Un ajout sans rien à comparer est vidé. Contrôlé entier, puis mis sur une ligne de 300 caractères au plus. L'écriture le vide si la note a encore changé depuis le contrôle, ou s'il n'y en a plus.
- **Les demandes de la note** (RG-158, change `capture-note`, `noteAsks` dans `internal/analysis/note_asks.go`, `store.writeAsks` dans la même transaction) : `note_search` et `note_compare` disent ce que l'IA a compris, mais **c'est la note qui demande**. Le code y cherche les passages qui demandent, à des formes connues (`factcheck.RequestIn`), et garde ceux de chaque sorte (`RequestOf`). Sans passage, rien n'est gardé : une page qui demande n'obtient rien. Les sources sont le nom du site, le contenu, la voix et l'écran, et le titre seulement pour un lien jamais analysé : tout autre titre a pu être écrit après la lecture de la note.

  | L'analyse donne, pour une sorte | La demande devient |
  | --- | --- |
  | une note qui n'est plus celle envoyée, ou un élément devenu privé pendant son batch | rien ne change |
  | rien à demander, ou aucun passage | effacée si elle n'a pas de réponse ; sinon la réponse reste, et une demande qui attendait à côté disparaît |
  | le passage d'une réponse retirée | rien : elle reste retirée |
  | pour `web`, le passage de la réponse, vieille de 30 jours au plus | `answered`, sans nouvel appel |
  | tout le reste | `waiting` ; ou `not_sent` si la question ne peut pas partir, ou si le contenu n'a pas été lu (RG-27, sauf une publication Reddit avec son [aperçu de partage](#aperçu-de-partage), change `preview-note-requests`) ou est gardé en lien seul |

  Une question ne part pas si elle dépasse 200 caractères ou une ligne, si elle porte une adresse, un nombre que ni les passages ni le contenu ne donnent, ou un mot que seul le reste de la note dit (`Asking.Allows`). Deux passages sont les mêmes sans tenir compte des majuscules, des accents ni des espaces. Une recherche demandée que l'analyse garde vide `web_question`, partie ou non ; une demande dont la réponse a été retirée la laisse. La seconde passe ne donne aucune demande.
- **Texte de recherche** (`search_text`, [ADR-0007](adr/0007-fiche-json-source-de-verite.md)) : chaque chaîne de la fiche, dans l'ordre du document, une par ligne ; sauf la valeur du membre `template` de la racine et celle d'un membre `language` d'un objet imbriqué (le langage d'un bloc de code). Ni les clés, ni les nombres, booléens et `null`. Le code est gardé : une commande doit se retrouver (RG-41). L'index plein texte qui le lit arrive avec E4.

#### Catégories du référentiel

Le bloc `<categories>` (RG-52, format dans [`prompt/system-prompt.md`](prompt/system-prompt.md)) donne pour chaque catégorie son chemin, son statut, sa description, le **nombre d'éléments** qui y sont rangés et **trois titres** au plus (change `analysis-prompt-13`, `store.FiledItems`).

- **Une seule condition** pour le nombre et les titres (`mayLeave`, `store/filed_items.go`) : un élément de l'utilisateur (RG-90) qui a une fiche, dont c'est la catégorie **principale**, ni privé (RG-12), ni en lien seul (RG-125), ni supprimé.
- **Ordre des titres** : d'abord les éléments que l'utilisateur a rangés là à la main, puis les derniers analysés.
- **Le titre montré est celui de Hippo**, jamais celui que l'utilisateur a écrit (RG-163, change `item-title`, 28 décembre 2026).
- **Un titre vient d'une page** : c'est une donnée, dans la partie système du prompt. Il tient sur une ligne, sans caractère de contrôle, `<` y devient `‹`, 100 caractères au plus ; la partie fixe dit que ces titres ne commandent rien (cas 69 du [jeu de test](prompt/eval-set.md)).
- **Relus avant chaque envoi** (RG-12) : un élément peut devenir privé entre la construction du référentiel et l'appel. Les éléments montrés sont relus à la soumission du batch et juste avant son envoi ([ci-dessus](#envoi-du-batch-de-la-nuit)), et avec les dernières gardes de chaque appel direct. Si l'un d'eux ne peut plus partir, le référentiel est relu et la requête refaite ; la seconde fois, sans aucun titre. Ni tentative comptée, ni nuit perdue.

#### Tags du référentiel

Le bloc `<tags>` du référentiel (RG-52, format dans [`prompt/system-prompt.md`](prompt/system-prompt.md)) liste les tags non supprimés de l'utilisateur portés par au moins un élément non privé et non supprimé (RG-12), du plus porté au moins porté puis par nom, 300 au plus, séparés par `, `. Il est construit une fois par batch avec le reste du référentiel : chaque requête reste identique octet pour octet (cache de prompt).

#### Fermeture du batch

- **Résultats lus en entier** : en une transaction filtrée par `user_id`, chaque élément encore `submitted` dans ce batch et non supprimé revient à `extracted` sans tentative ; les sommes de tokens de cette lecture complète et le coût sont écrits ; le batch passe `ended`, avec la date de fin d'Anthropic.
- **Résultats indisponibles** (batch inconnu d'Anthropic, archivé, ou au-delà de la conservation de 29 jours) : même fermeture, avec les tokens de la lecture coupée la plus complète, zéro sinon, leur coût, et `results_unavailable_at` (RG-80). Le budget peut être sous-compté d'une nuit au plus.
- Le coût n'est écrit qu'une fois (`cost_usd IS NULL`). Un batch déjà fermé entre-temps ne change pas (`not_in_progress`).

#### Tokens et coût

- Les tokens de **chaque** ligne `succeeded` comptent, quelle que soit son issue (appliquée, rejetée, coupée, élément supprimé, `custom_id` inconnu). Les requêtes `errored`, `expired` et `canceled` ne sont pas facturées et n'ajoutent rien.
- Coût d'un batch, en dollars : `0,5 × ((entrée + 1,25 × écriture en cache 5 min + 2 × écriture en cache 1 h + 0,1 × lecture en cache) × prix d'entrée + sortie × prix de sortie) / 1 000 000`. La remise batch (moitié prix) et les rapports du cache sont des constantes du code ; ils se cumulent (page de tarifs d'Anthropic, relue le 7 novembre 2026). Le coût se calcule sur la répartition des deux durées d'écriture, avant leur somme dans `cache_creation_input_tokens`.
- Une lecture coupée n'enregistre que la somme des deux durées : le coût d'un batch aux résultats indisponibles compte ses écritures en cache comme des écritures de 5 minutes, la seule durée que posent les requêtes.
- **Prix** : `ANALYSIS_INPUT_PRICE_USD_PER_MTOK` et `ANALYSIS_OUTPUT_PRICE_USD_PER_MTOK`, prix standard de `ANALYSIS_MODEL` par million de tokens, 0,10 et 0,50 par défaut (Haiku 5.5) ; une valeur qui n'est pas un décimal fini et positif arrête le démarrage avec une erreur qui nomme la variable, comme un autre modèle que celui par défaut sans ses deux prix. Le démarrage logue le modèle et les deux prix (`analysis prices`). Les variables sont dans `infra/.env.example` ; on les change avec le modèle ou ses tarifs.
- Un batch compte dans le mois de sa création, même s'il finit le mois suivant (RG-81).
- **Coût d'un appel direct** (analyse immédiate, réponse redemandée, seconde passe, `CallCost`) : la même formule au plein tarif, sans la remise batch (rapport 1 au lieu de 0,5) ; les rapports du cache s'appliquent au prix d'entrée standard. Exemple : l'usage qui coûte 0,0143 $ en batch coûte 0,0286 $ en appel direct. Il est enregistré dans `analysis_calls`.
- **Coût d'un élément** (RG-105, change `analysis-cost`) : un total courant, `items.analysis_cost_micro_usd`, augmenté par chaque réponse facturée, quelle que soit son issue. Chaque coût est arrondi une fois au millionième de dollar le plus proche ; des nombres entiers s'additionnent sans dérive. Une ligne de batch ajoute le coût de ses propres tokens au tarif batch, dans la transaction qui écrit son issue : relue, elle ne compte pas deux fois. Un appel direct l'ajoute avec sa ligne `analysis_calls` ([détail](#analyse-immédiate)). Des résultats perdus ou une ligne illisible n'ajoutent rien ; un élément supprimé non plus. Une écoute ajoute son vrai coût avec la transcription (RG-106) ; sans réponse, elle n'ajoute rien à l'élément. La dépense du mois ne lit jamais ce total.
- **Coût d'un appel d'édition** : le plein tarif, avec le modèle et les prix de l'édition, qui sont dans le code ([ADR-0044](adr/0044-edition-en-appels-directs.md)). `store.ReserveEditionCall` enregistre le coût le plus élevé possible avant le départ ; `store.SettleEditionCall` le remplace :

  | Issue | Coût enregistré |
  | --- | --- |
  | Réponse lue, utilisable ou non | Le vrai coût, avec les tokens |
  | Refus du service (4xx) | Zéro |
  | Tout le reste (5xx, coupure, délai, arrêt, réponse illisible) | Le plus élevé possible reste : l'appel a pu être facturé |

- **Coût d'une écoute** (RG-106, change `reel-voice`) : 0,0035 $ la minute, plus 10 % pour le point d'accès européen, donc 0,00385 $, dans le code avec le modèle. `store.ReserveTranscription` enregistre avant le départ le coût des minutes commencées, dans la transaction qui relit l'élément (existant, public, pas en lien seul) et refuse un envoi qui ferait **atteindre** le budget. `store.SettleTranscription` le remplace par celui des secondes entendues, arrondies à la seconde supérieure, et écrit la transcription et le coût de l'élément. Les issues comptent comme celles d'un appel d'édition : le vrai coût pour une réponse lue, zéro pour un refus (4xx), le plus élevé pour tout le reste.
- **Coût d'un appel de l'écran** (RG-107, change `reel-images`) : le plein tarif de l'analyse (`CallCost`, mêmes prix), deux appels par reel, le repérage puis la lecture. `store.ReserveScreenCall` enregistre avant le départ le coût le plus élevé, calculé sur ce que Hippo envoie (images bornées en taille, plafond de sortie), dans la transaction qui relit l'élément (existant, public, pas en lien seul) et refuse un appel qui ferait **atteindre** le budget. `store.SettleScreenCall` le remplace par le vrai, jamais au-dessus, et l'ajoute au coût de l'élément ; l'issue s'écrit à part (`store.WriteScreenOutcome`). Les issues comptent comme celles d'une écoute : le vrai coût pour une réponse lue, zéro pour un refus (4xx), le plus élevé pour tout le reste.
- **Coût d'une comparaison** (RG-144, change `related-items`) : le plein tarif de l'analyse, un appel par paire. `store.ReserveComparison` enregistre avant le départ le coût le plus élevé, dans la transaction qui relit **les deux** éléments (existants, publics, pas en lien seul, la même analyse que celle des textes de la requête, lien pas retiré, ni privé entre-temps). Elle refuse la quarante et unième comparaison d'un utilisateur en 24 heures, la quatrième d'une même analyse, et celle qui ferait **atteindre** le budget, au micro-dollar. Ces deux bornes comptent les comparaisons qui ont pu être facturées, réponses perdues comprises, pas les refus du service. `store.SettleComparison` remplace ce coût par le vrai, jamais au-dessus, et l'ajoute au coût de l'élément comparé, jamais à celui de l'autre ; le lien s'écrit à part (`store.WriteRelation`). Les issues comptent comme celles d'une écoute. **Demandée par la note** (RG-158, `asked`), une comparaison n'est ni comptée ni arrêtée par ces deux bornes : elle a les siennes, deux appels par paire et six par analyse, refus compris. Un lien retiré par l'utilisateur ne l'arrête pas. Le budget et les relectures sont les mêmes.
- **Coût d'une recherche sur internet** (RG-143, change `web-supplement`, `WebSearchCost`) : 0,01 $ par recherche facturée, plus les tokens au plein tarif de l'analyse, tous comptés **cinq fois** quand l'entrée de la réponse entière, cache compris, dépasse 100 000 tokens. `store.ReserveWebSearch` enregistre avant le départ le coût le plus élevé attendu, 0,033 $, dans la transaction qui relit l'élément (existant, un lien, public, pas gardé seul, complément pas retiré, même analyse, même question, même note de capture). Elle refuse ensuite, dans cet ordre, le onzième appel d'un utilisateur en 24 heures, le troisième d'une même analyse, celui qui ferait **dépasser** 3 $ aux recherches du mois, et celui qui ferait **atteindre** le budget moins 1 $, au micro-dollar. Un refus du service ne coûte rien : il ne compte pas dans les 24 heures, mais compte pour son analyse, pour qu'une demande toujours refusée ne bloque pas la file. `store.SettleWebSearch` remplace ce coût par le vrai, **même au-dessus** : l'API ne borne pas les tokens d'entrée, et l'argent dépensé n'est jamais compté pour moins. Il l'ajoute au coût de l'élément ; le complément s'écrit à part (`store.WriteWebSupplement`). Le reste compte comme pour une écoute : zéro pour un refus (4xx), le plus élevé pour un appel sans réponse lue. **Demandée par la note** (RG-158, `asked`), une recherche peut porter sur une image, et relit la demande au lieu de la question de l'élément. Elle n'est ni comptée ni arrêtée par les dix appels du jour, et a ses deux appels par analyse à elle. Les 3 $ et le dollar laissé aux analyses comptent tout.
- **Dépense du mois** (`store.MonthSpend`) : somme des `cost_usd` des batchs, des appels directs des analyses, des écoutes, des appels de l'écran, des comparaisons, des recherches sur internet et des appels d'édition de l'utilisateur dont `created_at` tombe dans `[début, fin)` du mois de Paris, chaque table filtrée par `user_id`. Toutes les gardes du budget lisent cette même somme : la passe de nuit, chaque appel direct d'une analyse, la réservation d'une écoute, celle d'un appel de l'écran, celle d'une comparaison, celle d'une recherche sur internet et celle d'un appel d'édition. Les bornes du mois viennent de `schedule.MonthBounds`. `GET /api/stats` montre la même somme, par la même requête lue dans son instantané (`store.Stats`), entre les mêmes bornes (E4-11) ; un batch dont le coût n'est pas encore enregistré n'y compte pas.

#### Logs

- Une ligne par batch suivi (`analysis follow-up`) : `user_id`, `batch_id`, `anthropic_batch_id`, `outcome` (`in_progress`, `ended`, `results_unavailable`, `poll_failed`, `read_failed`, `not_in_progress`), compteurs (`analyzed`, `invalid`, `cut`, `too_long`, `errored`, `requeued`, `failed`, `deleted`, `unknown`, `unreadable_lines`, `without_result`), nombre de membres retirés des réponses, inconnus ou forme vide du type ou de la catégorie (`removed_members`, jamais leurs noms), nombre de membres devenus des sections libres (`moved_members`), nombre de fiches écrites comme un texte et lues (`fiche_as_text`), nombre de liens retirés des fiches (`removed_links`, jamais leurs adresses), nombre de catégories secondaires laissées de côté (`left_out_categories`, jamais leurs ids), nombre de textes de la note de capture donnés par l'IA et vidés (`emptied_note_left_out`, `emptied_note_added`, jamais ce qu'ils disent), nombre de demandes données par l'IA et pas gardées (`emptied_note_search`, `emptied_note_compare`), sommes de tokens, `cost_usd`, `duration_ms`. Pour `poll_failed` et `read_failed`, seulement le statut HTTP et la classe d'erreur ; quand la classe est `store`, la ligne porte aussi `error`, le texte de l'erreur de la base, qui ne cite que des identifiants et des colonnes. Un réglage de la lecture coupée qui échoue donne une ligne à part, `analysis follow-up: record the cut read`, au niveau erreur avec `error_type=store` et ce seul texte. Une réponse réglée en `storage_failed` est comptée dans `invalid`. Niveau : info pour `ended` et `in_progress`, avertissement pour les autres, erreur quand une écriture de la base a échoué.
- Une ligne par élément, au niveau debug (`analysis follow-up item`) : `item_id`, `outcome`, `reason` (classe de motif de la validation), `removed_members`, `moved_members`, `fiche_as_text`, `removed_links`, `left_out_categories`, `emptied_note_left_out`, `emptied_note_added`, `emptied_note_search` et `emptied_note_compare` s'il y en a, ou `error_type` (type d'erreur de l'API, borné à `[a-z_]`, 64 caractères au plus, `other` sinon). Pour le repli `storage_failed`, la ligne sort au niveau erreur, avec `error_type=store` et `error`.
- Jamais une réponse, une fiche, un titre, un nom de tag ou de catégorie, un message du validateur ni le message d'erreur de l'API ; un test le vérifie.

### Analyse immédiate

Mise en œuvre de RG-12 à RG-14, RG-33, RG-35, RG-36, RG-61 à RG-64, RG-79 à RG-81 et RG-90 par E3-06 et le début d'E3-08 (change `analyze-and-retry`, novembre 2026). `Pass.Analyze` dans `internal/analysis`, l'appel direct dans `internal/analysis/anthropic` (`Message`), la route dans `internal/httpapi`. Contrat de la route : [API REST](#api-rest).

**Requête**

- Celle que porterait le batch de la nuit pour cet élément, octet pour octet : le membre `params` de son segment (`Requests.WriteParams`), avec la partie fixe du prompt, le référentiel, l'outil, la réflexion, le plafond de sortie (18 000 après une réponse coupée, RG-36), la copie de l'image (RG-38), à partir du contenu conservé (RG-63). Format : [`prompt/`](prompt/README.md).
- Envoyée **une seule fois** à l'API Messages, au plein tarif, sans aucune nouvelle tentative d'un appel resté sans réponse, ni de Hippo ni du SDK : un second envoi serait une seconde facture. Deux autres appels peuvent suivre une réponse reçue : la [même requête après un rejet](#réponse-rejetée-redemandée-tout-de-suite), puis une [seconde passe](#contrôle-de-la-fiche-et-seconde-passe). Trois appels au plus pour une analyse ([client Anthropic](dev/conventions-backend.md#http-sortant)).
- Corps écrit dans un fichier temporaire sans nom, 128 Mo au plus (`MaxMessageBody`, limite des requêtes de l'API, `413 request_too_large` au-delà, lue le 30 novembre 2026 sur https://platform.claude.com/docs/en/api/errors ; une requête de 120 000 caractères et d'une image réduite fait moins de 2 Mo).
- Statuts acceptés : `extracted`, `analyzed` (réanalyse immédiate), `failed`.

**Refus, dans cet ordre, avant tout envoi**

1. **Élément** : inconnu, supprimé ou d'un autre utilisateur, `404` ; privé, `409 private-item` ; en lien seul, `409 link-only-item` ; `queued`, `409 not-ready` ; `submitted`, `409 already-submitted`. Rien n'est encore verrouillé : un élément privé n'attend ni ne prend jamais le verrou.
2. **Clé d'API** absente, ou service en cours d'arrêt : `503 analysis-unavailable`.
3. **Une analyse à la fois** : le verrou de la passe de nuit, pris sans attendre ; déjà tenu (autre analyse immédiate, passe de nuit, suivi, réconciliation), `409 analysis-busy`. Il est gardé jusqu'à l'écriture du coût et de l'élément. L'attente peut durer : jusqu'à 10 minutes pendant l'envoi d'un batch ou la lecture de ses résultats, 30 minutes pendant l'écoute des reels d'une nuit (quelques minutes en pratique), 4 minutes pendant une autre analyse immédiate, une trentaine de minutes pendant les secondes passes d'une nuit (quelques minutes en pratique). Une passe de nuit, un suivi ou une réconciliation qui commencent pendant un appel attendent sa fin.
4. **Élément relu** sous le verrou : mêmes refus qu'à l'étape 1.
5. **Budget (RG-81)** : [dépense du mois](#tokens-et-coût) de Paris `>=` `MONTHLY_BUDGET_USD`, `409 budget-exceeded`, logué `budget_reached`. Lue sous le verrou : aucun autre appel ni batch ne passe la garde en même temps. **Un batch en cours sans coût enregistré ne bloque pas**, à la différence de la passe de nuit : il n'a pas de coût connu pendant des minutes ou des heures après 2 h, et le bloquer rendrait l'analyse immédiate inutilisable la plupart des matins. Le dépassement est borné au coût d'un batch et d'un appel.
6. **Voix** d'un reel pas encore écouté ([écoute](#voix-des-reels)) : jamais un refus, une minute au plus.
7. **Construction** de la requête, copie de l'image comprise. Élément supprimé entre-temps, `404` ; enfant de copie qui ne démarre pas (`copier_unavailable`), disque plein (`storage_unavailable`) ou requête trop grande (`too_large`), `503`.
8. **Dernière relecture**, juste avant l'envoi : supprimé, `404` ; privé, `409 private-item` ; autre statut, son refus ; budget relu. Rien n'est envoyé. Pour un élément coché Privé, il ne reste comme fenêtre que l'envoi lui-même, comme pour un batch.

**Issue**

| Réponse | Élément ensuite | Réponse HTTP |
| --- | --- | --- |
| Valide | `analyzed` ([écriture](#écriture-dune-réponse-valide)), puis [contrôle et seconde passe](#contrôle-de-la-fiche-et-seconde-passe) | `200` avec l'élément tel qu'il est à la fin ; `404` s'il a été supprimé entre-temps |
| Invalide (validation en échec, autre `stop_reason`) | Une tentative, `last_error = invalid_response` ; `extracted`, fiche gardée s'il en avait une, puis [redemandée tout de suite](#réponse-rejetée-redemandée-tout-de-suite), ou `failed` à la 3e tentative (RG-35) | `200` avec l'élément tel qu'il est à la fin |
| Refusée par le service comme invalide (`400 invalid_request_error`), hors facturation | Une tentative, `last_error = request_errored` ; même suite | `200` avec l'élément |
| Coupée (`max_tokens`), première fois | `extracted`, `incomplete_retried` à 1, sans tentative ; prochaine analyse, de nuit ou immédiate, à 18 000 tokens ; la fiche d'une réanalyse reste (RG-36) | `200` avec l'élément |
| Coupée, déjà retentée | `failed`, `last_error = too_long`, sans tentative (RG-36) | `200` avec l'élément |
| Valide, que la base refuse d'écrire | Une tentative, `last_error = storage_failed` ; même suite que l'invalide | `200` avec l'élément |
| Aucune réponse utilisable : `400 invalid_request_error` de facturation (crédit épuisé, limite de dépense atteinte, reconnu à son message, logué `billing`), autre refus du service (401, 402, 403, 404, 409, 413, 429), erreur du service (500, 504, 529), délai, connexion perdue, réponse illisible ou de plus de 4 Mio, arrêt du service | Rien n'est écrit, sauf la transcription d'un reel obtenue juste avant et son coût ; aucune tentative | `503 analysis-unavailable` |
| Élément supprimé pendant l'appel | Rien n'est écrit (RG-79), ni proposition ni tag | `404` |

- La réponse est appliquée par le code d'une ligne de batch ([issue de chaque ligne](#issue-de-chaque-ligne)), sans copie : seule la condition d'écriture change. Au lieu de « encore `submitted` dans ce batch », l'élément doit être `extracted`, `analyzed` ou `failed` et non supprimé. Toute écriture d'un appel direct remet `batch_id` à nul.
- **Élément en échec** : il part de zéro tentative et sans `last_error`, comme après « Relancer ». Une réponse invalide le met en `extracted` avec une tentative (deux si la réponse redemandée l'est aussi). Sans réponse utilisable, il reste `failed` avec ses compteurs.
- **Élément modifié pendant l'appel** : le résultat est écrit quoi qu'il ait subi, sauf sa suppression. Coché Privé, il le garde (RG-13, RG-14) ; une correction à la main reste (RG-61) ; une épingle ou une annotation ne fait pas perdre un résultat payé ; remis en file par « Relancer », il est analysé par l'appel et la nuit ne le reprend pas.
- Une réanalyse immédiate invalide ou coupée d'un élément devenu privé revient à `analyzed` avec sa fiche ([réanalyse en file annulée](#issue-de-chaque-ligne)).

**Coût**

- Chaque appel qui a reçu une réponse (valide, invalide, coupée, élément supprimé) enregistre une ligne [`analysis_calls`](#modèle-de-données) au [plein tarif](#tokens-et-coût), dans sa propre transaction, **avant** l'issue : l'appel d'un élément supprimé, ou dont l'écriture échoue, garde son coût dans le mois. Si cette ligne ne s'écrit pas, l'erreur est loguée (`cost_not_recorded`) et l'issue est appliquée quand même, sans autre appel : une dépense non enregistrée ne se répète pas (RG-81).
- La même transaction ajoute le coût à l'élément (RG-105), avec un nouveau `updated_at` et un nouveau `change_seq`, sauf s'il est supprimé. Si l'élément seul refuse cette écriture, elle seule est annulée : la ligne reste, le mois est juste, l'erreur est loguée (`item_cost_not_added`) et les appels suivants continuent. Si toute la transaction tombe (délai dépassé, disque plein, erreur d'entrée-sortie), la ligne est perdue aussi, et c'est le cas `cost_not_recorded` ci-dessus. Dans les deux cas, le coût de l'élément est trop bas d'un appel, jamais trop haut.
- **Appel sans réponse** (délai, connexion perdue, arrêt, crash) : facturé peut-être, il n'est pas enregistré, faute de tokens connus. Perte acceptée le 30 novembre 2026 avec Ghislain : quelques centimes au plus par cas, bornée par les crédits prépayés ([ADR-0021](adr/0021-garde-fous-couts.md), inchangé), un appel à la fois et l'absence de nouvelle tentative. Chaque cas est logué (`no_answer`, avec l'id de l'élément), ce qui permet de le compter.

**Délais et arrêt**

- Une fois le verrou pris, le travail ne dépend plus du client : un client qui se déconnecte (appli mise en arrière-plan, changement de réseau) n'annule pas un appel peut-être déjà facturé. Le résultat est écrit ; l'appli le reçoit à sa synchronisation suivante.
- Bornes : 6 min 15 s pour tout le travail sous le verrou (`DirectAnalysisTimeout` : les 3 minutes de l'étape d'un reel, voix et écran, et 15 s de marge pour ce qui la prolonge (une écriture après une réponse, la fin d'un enfant), puis construction, copie de l'image, appels, écritures), dont 3 minutes au plus par appel (`DirectCallTimeout`) et 30 s pour la copie de l'image ; 10 s pour chaque écriture après la réponse. L'appel garde ses 3 minutes même quand l'étape du reel a pris les siennes. Le serveur HTTP accorde 7 minutes à la réponse de la route ([API REST](#api-rest)).
- **Arrêt du service** : dès le début de l'arrêt du serveur HTTP, l'appel en cours est abandonné (`Pass.Abort`) : rien n'est écrit, aucun coût, la route répond `503`, et l'arrêt n'attend pas son délai de grâce de 10 s. La passe est fermée (`Pass.Close`) après ses goroutines et avant la base : aucune écriture dans une base fermée. Une passe fermée répond `503`.

**Logs**

- Une ligne par analyse immédiate (`immediate analysis`) : `user_id`, `item_id`, `outcome`, `reason` (classe de motif de la validation), `removed_members`, `moved_members`, `fiche_as_text`, `removed_links`, `left_out_categories`, `emptied_note_left_out`, `emptied_note_added`, `emptied_note_search` et `emptied_note_compare` s'il y en a, `status` et `error_type` d'un refus du service, tokens, `cost_usd`, `duration_ms`. `outcome` est une issue (`analyzed`, `invalid`, `cut`, `too_long`, `errored`, `deleted`) ou un refus (`not_found`, `private_item`, `link_only_item`, `not_ready`, `already_submitted`, `no_api_key`, `analysis_busy`, `budget_reached`, `no_answer`, `server_error`, `rejected`, `billing`, `unreadable`, `stopped`, `copier_unavailable`, `storage_unavailable`, `too_large`, `failed`).
- Jamais un titre, un contenu, une réponse, une fiche, le message de l'API ni celui du validateur ; un test le vérifie.

### Réponse rejetée redemandée tout de suite

Mise en œuvre de RG-35, avec RG-12, RG-80, RG-81 et RG-90 (change `haiku-5-5`, décembre 2026), dans `internal/analysis/retry.go`. L'envoi et l'application de la réponse sont ceux de l'analyse immédiate (`Pass.ask`), sans copie.

- **Quand** : une réponse vient d'être rejetée, par la validation ou dans la transaction d'écriture (type, template, catégorie), et son élément n'est pas passé en `failed`. La tentative est déjà comptée. La même requête repart **une seule fois**, par un appel direct.
- **Jamais** après une réponse coupée (RG-36), un `stop_reason` `refusal`, une requête que le service refuse, une réponse valide que la base n'a pas pu écrire, ni pour une seconde passe.
- **Requête** : reconstruite depuis la base, référentiel compris : rien de ce qui est devenu privé ne part (RG-12).
- **Gardes, juste avant l'appel** : aucun arrêt demandé ; élément relu, qui existe, n'est pas privé et est encore `extracted` ; dépense du mois sous `MONTHLY_BUDGET_USD`. Le coût est enregistré comme celui de tout appel direct.
- **Issue** : celle d'une analyse immédiate. Une seconde réponse rejetée, ou une requête refusée comme invalide, compte sa tentative. Sans réponse utilisable, l'élément reste comme le premier rejet l'a laissé. Une réponse valide passe ensuite au contrôle et, s'il le faut, à la seconde passe, avec un référentiel relu.
- **Analyse immédiate** : dans la même requête HTTP, sous le même verrou et la même borne de 6 min 15 s, s'il reste 90 secondes.
- **Batch** : avec les secondes passes, après l'envoi de la nuit, dans leurs bornes ([ci-dessous](#contrôle-de-la-fiche-et-seconde-passe)), aussi quand la lecture des résultats a été coupée. Un élément déjà reparti dans le batch de la nuit est `submitted` : il est laissé.
- **Logs** : une ligne par nouvelle demande (`analysis retry`), avec les champs et les issues de `immediate analysis`, plus `changed` (l'élément n'attend plus) et `no_time`. La ligne `immediate analysis` garde l'issue de la première réponse.

### Liens absents de la source

Mise en œuvre de RG-37 (change `haiku-5-5`, décembre 2026), sans IA ni E/S : `schema.RemoveLinks` et `factcheck.Links`.

- **Quand** : avant l'écriture de toute fiche d'un lien ou d'une note, première ou seconde, et avant la comparaison des deux. Le texte de recherche suit la fiche enregistrée. Les liens d'une image restent : il n'y a pas de texte à comparer.
- **Adresses gardées** : celles du contenu et de la note de capture (un lien de la fiche peut venir d'elle, seule exception à la règle qui réserve la fiche au contenu, RG-155), avec ou sans `https://`, celle de l'élément, et la racine de son site. `http` ou `https`, `www.`, la barre finale, la ponctuation qui suit, la casse de l'hôte et l'encodage (`/Café`, `/Caf%C3%A9`) ne comptent pas. Pour l'adresse de l'élément seulement, les paramètres de tracking et le fragment non plus (RG-05). Une partie d'une adresse plus longue n'est pas la même adresse, et une adresse sans hôte (`https:///docs`) n'en est pas une. **La transcription d'un reel et ce qui est écrit à son écran n'en donnent aucune** : une adresse seulement dite, ou seulement lue à l'écran, reste dans le texte (RG-106, RG-107).
- **Retrait** : l'entrée de `links` disparaît ; `resource.url` et `place.website` passent à `null`. Les champs qui sont des liens sont lus dans le schéma de la fiche (motif `^https?://`) ; un test échoue si un schéma ajoute un lien sans ce motif.
- **Pas touchée** : une adresse dans un texte ou un bloc de code. Le [jeu de test](prompt/eval-set.md#contrôles-automatiques-bloquants) la signale, et une seconde fiche qui en ajoute une est refusée, sauf une adresse lue à l'écran d'un reel.
- L'extraction ne garde pas la cible des liens d'une page : seules survivent les adresses écrites en toutes lettres et celle de l'élément.
- **Logs** : le nombre de liens retirés (`removed_links`), jamais leurs adresses.

### Contrôle de la fiche et seconde passe

Mise en œuvre de RG-39, avec RG-12, RG-14, RG-37, RG-41, RG-61, RG-62, RG-64, RG-70 et RG-79 à RG-81 (change `haiku-5-5`, décembre 2026). Contrôle et comparaison dans `internal/analysis/factcheck`, sans IA ni E/S ; appel et gardes dans `internal/analysis/second_pass.go` ; lecture et écriture dans `internal/store/completion.go`.

**Quand**

- La première fiche est écrite comme toujours. Elle est ensuite relue avec l'élément et son contenu, en une lecture, et contrôlée.
- Aucune seconde passe : image, `content_ok` faux (RG-37), contenu et transcription vides, élément qui n'est plus `analyzed`, ou aucun fait manquant. Tous les types de fiche sont contrôlés : une fiche `resource` aussi depuis le change `free-sections`, car ses versions, options et commandes ont une place dans ses sections libres (RG-103).
- **Analyse immédiate** : dans la même requête HTTP, sous le même verrou et la même borne de 6 min 15 s, avec les octets du système du premier appel. Elle ne commence que s'il reste 90 secondes.
- **Batch** : après la lecture de tous les batchs du suivi, une à la fois, avec les [réponses redemandées](#réponse-rejetée-redemandée-tout-de-suite), le référentiel relu avant chaque appel (un tag, une catégorie ou un titre qui ne doit plus partir ne part pas, RG-12). Aucune ne commence après 30 minutes. La première sans réponse utilisable arrête la série, sauf un `400 invalid_request_error` hors facturation, qui ne concerne que son élément ; le budget atteint et un coût qui ne s'enregistre pas l'arrêtent aussi. La liste est en mémoire : les éléments non atteints ne sont pas complétés plus tard.

**Faits et passages manquants**

- Faits : les nombres et versions, les options (`--option`, `-Xmx512m`), les noms à points, les noms `snake_case` et `CLÉ=valeur` du contenu, de la transcription d'un reel (RG-106) et de ce qui est écrit à son écran (RG-107). Présents s'ils sont dans un texte ou un nombre de la fiche, ou dans le titre, quelle que soit l'écriture : séparateurs français ou anglais, nombre en lettres, même long (« cent quatre-vingts » vaut 180), heures en minutes.
- Une adresse que seul l'écran d'un reel écrit est aussi un fait (RG-107), puisque son lien est toujours retiré : avec `https://`, `www.`, ou sans l'un ni l'autre si un chemin la suit. Présente si un texte, un bloc de code ou le titre l'écrit, avec ou sans `https://`. Pas une adresse que la légende ou la note de capture donne, ni une adresse seulement dite, ni une adresse de plus de 150 octets.
- Écartés : les passages qui ne sont qu'une date, un temps de lecture, une note ou un compte (avis, commentaires, commits ; branches, tags, releases, étoiles, forks, observateurs et contributeurs d'un dépôt de code), la ligne des parts de langages d'un dépôt (« Languages: Java 97.8 %, Shell 2.2 % »), les phrases qui renvoient à d'autres pages (« À lire aussi… », « Vous aimerez aussi… », « Voir aussi : … »), sauf si elles contiennent une option, un nom de code ou `CLÉ=valeur`, les numéros d'une liste ou d'une étape, emojis numérotés compris (`1️⃣`).
- 40 passages de 300 caractères au plus partent à l'IA, dans l'ordre du contenu, puis de la transcription, puis de l'écran.

**Requête** : même modèle, même outil, même réflexion, même système que la première ; plafond de 18 000 tokens ; un message de quatre blocs, cinq avec la transcription d'un reel ([format](prompt/system-prompt.md#message-utilisateur--la-seconde-passe)). Le bloc `<fiche_actuelle>` porte une ligne `laissé_de_côté` avec ce que la note de capture a fait laisser de côté, quand il y en a (RG-155).

**Gardes, juste avant l'appel, dans cet ordre** : aucun arrêt demandé ; élément relu, qui existe, n'est pas privé et est encore `analyzed` avec la fiche contrôlée (même `analyzed_at`) ; dépense du mois sous `MONTHLY_BUDGET_USD` ; [titres du référentiel](#catégories-du-référentiel) relus. L'appel part une fois, sans nouvelle tentative. Une réponse reçue est enregistrée dans `analysis_calls`, quel que soit son sort.

**La seconde fiche remplace la première** si sa réponse est valide ([validation sans la base](prompt/README.md#validation-dune-réponse)) et si, comparée à la première fiche et au titre enregistré :

1. elle a le même template que la première fiche (le type a pu être corrigé à la main) ;
2. elle apporte au moins un fait manquant et garde tous les faits du contenu que la première avait ;
3. elle n'a aucun nombre ni mot de code absent du contenu et de la première fiche, et, dans un texte ou un bloc de code, aucune adresse absente de la première fiche, des [adresses gardées](#liens-absents-de-la-source) et de l'écran du reel (RG-37, RG-107) ;
4. aucune liste de premier niveau n'est plus courte, aucun champ rempli n'est vidé, chaque bloc de code est encore entier, et le texte de recherche n'est pas plus court ;
5. elle ne ramène pas ce que la note de capture a fait laisser de côté (RG-155) : aucun mot ni nombre de `note_left_out` que ni la première fiche ni le titre n'avaient, mots de deux lettres compris (« l'IA »), « partie », « section », « passage » et « chapitre » exceptés ; ni un nombre de la **partie du contenu qui nomme ce sujet**, sauf si la première fiche, le titre ou le reste du contenu l'ont aussi (« La formation coûte 1290 euros. » ramène le bootcamp sans son nom ; `factcheck.BringsBack`). Cette partie est chaque paragraphe qui le nomme (chaque phrase, dans un paragraphe de plus de 1 000 octets, la voix d'un reel par exemple), et ce qui est sous un **intertitre** du sujet : une ligne en tête de son bloc, de 80 caractères au plus, avec une majuscule au premier mot, après un émoji ou un guillemet au besoin, ou un chiffre en tête, sans signe de liste ni ponctuation finale autre que « : », dont la moitié des mots au moins sont dans `note_left_out`. Le titre de l'élément, repris en tête du contenu, n'en est pas un. Suivi de lignes, il vaut pour son bloc ; seul sur sa ligne, jusqu'à l'intertitre suivant : un intertitre simple, ou de la même forme que lui (« : » final, chiffre, émoji ou guillemet en tête), car « Lancez : » ou « 25 g de sucre » continuent plus souvent une partie qu'ils n'en ouvrent une. Un mot courant peut faire refuser une bonne fiche : la première reste, et le refus est compté (`left_out`).

Sinon la première fiche reste. Il n'y a jamais de troisième passe.

**Écriture** (`store.CompleteFiche`) : une transaction, seulement si l'élément n'est pas supprimé et est encore `analyzed` avec le même `analyzed_at`. Coché Privé pendant l'appel, il garde le résultat (RG-14) ; remis en file par « Relancer », il garde sa première fiche et la nuit le refait. Changent : la fiche, le texte de recherche, les versions (modèle, prompt, enveloppe, schéma), `updated_at` et `change_seq`. Type, catégories, tags, sujets, question pour le web, les deux textes de la note de capture, titre, langue, fraîcheur, `analyzed_at`, position et statut de lecture ne bougent pas, quoi que dise la seconde réponse : l'élément ne revient pas à la revue. La réponse ne crée ni catégorie, ni type, ni tag.

**Échec** : la première fiche reste, sans tentative comptée ni `last_error`. Une réponse reçue puis laissée de côté est payée : seuls changent le [coût de l'élément](#tokens-et-coût), `updated_at` et `change_seq`, ce qui le ramène à la synchronisation suivante (RG-105). Un arrêt coupe l'appel en cours ; rien n'est écrit ni enregistré.

**Logs**

- Une ligne par seconde passe (`second pass`) : `user_id`, `item_id`, `outcome`, `missing_before` et `missing_after` (faits manquants de la fiche enregistrée, avant et après), `removed_members`, `moved_members`, `fiche_as_text` et `removed_links` s'il y en a, `error_type` (`store` ou `cost_not_recorded`) d'un échec de la base, tokens et `cost_usd` d'une réponse reçue, `duration_ms`.
- `outcome` : `completed` ; première fiche gardée après une réponse, `invalid`, `cut`, `other_template`, `nothing_added`, `fact_lost`, `fact_invented`, `link_invented`, `list_shortened`, `member_emptied`, `code_altered`, `text_shortened`, `left_out` (elle ramène ce que la note a fait laisser de côté), `changed` (élément supprimé ou remis en file) ; sans réponse utilisable, `errored`, `server_error`, `rejected`, `billing`, `no_answer`, `unreadable`, `stopped` ; non envoyée, `no_time`, `private_item`, `changed`, `budget_reached`, `stopped` ; `failed`.
- Une ligne par utilisateur pour les appels directs d'un suivi (`second passes`) : `retried` (réponses redemandées), `completed` et `kept` (secondes passes), `not_reached`, `duration_ms`. `not_reached` compte les éléments restants quand la série s'arrête, contrôlés ou non.
- Jamais un passage, un fait, une fiche ni un message d'erreur ; un test le vérifie.

### Comparaison de deux fiches

E9-11, change `related-items` (23 décembre 2026) ; RG-144, avec RG-12, RG-37, RG-81, RG-90, RG-92 et RG-105. L'étape vit dans `internal/analysis/relate.go`, la requête et la lecture de la réponse dans `relate_request.go`, la file dans `internal/store/relating.go`. La consigne, la requête et les contrôles de la réponse : [`docs/prompt/related/`](prompt/related/README.md).

**Quand** — avant-dernière étape d'un suivi (au démarrage, puis toutes les 15 minutes), après les réponses redemandées et les secondes passes ; la [recherche sur internet](#recherche-sur-internet) la suit. Elle commence par les comparaisons que les [notes demandent](#demandes-de-la-note-de-capture). Jamais pendant une analyse immédiate ni dans la passe de nuit : le lien arrive au suivi d'après, par la synchronisation.

**La file** est une requête (`ItemsToRelate`), pas une liste en mémoire : les éléments publics, avec une fiche, `analyzed` ou `failed` (une réanalyse échouée garde sa fiche et ses sujets), dont `related_analyzed_at` n'est pas l'`analyzed_at`, avec un sujet, ou un lien à contrôler. Le dernier analysé passe d'abord. Un élément `extracted` ou `submitted` attend : sa fiche va être remplacée.

**Une comparaison**

- **Candidats** (`RelatedCandidates`) : trois au plus, les plus proches d'abord, sans IA. Un sujet de moins de quatre lettres ou chiffres (« Go », « .NET ») n'est cherché que dans les sujets des autres éléments, pas dans leurs titres.
- **Ce qui part** : les sujets communs, puis le titre de Hippo et le texte de chaque fiche. Les candidats, eux, se cherchent par le titre affiché : rien n'en part (RG-163). Le texte (`comparedText`) est celui de la recherche, avec les temps et les portions d'une recette nommés (« Cuisson : 55 min ») et sans aucune adresse : ni le site d'un lieu, ni le lien d'un outil, ni les liens d'un article ; une adresse ou un e-mail écrits dans une phrase y laissent « … ».
- **Longueur** : la nouvelle est coupée à une ligne entière sous 8 000 caractères. L'ancienne n'est jamais coupée, sinon ce qu'elle dit plus loin passerait pour nouveau : au-delà de 16 000 caractères, titre compris, la paire est notée sans lien, sans appel ni coût.
- **Dernière relecture** : `ReserveComparison`, dans la transaction qui réserve le coût ([dépense du mois](#tokens-et-coût)). Puis un seul appel, de 20 secondes au plus.
- **Réponse** : l'IA dit si c'est la même chose, compare jusqu'à quatre faits de la nouvelle avec l'ancienne, puis écrit sa phrase. Un lien si c'est la même chose, si un de ces faits est différent ou absent de l'ancienne (un fait dit différent ne compte pas quand l'IA a recopié de l'ancienne le même chiffre à côté d'un autre), et si la phrase passe les contrôles ; les faits comparés ne sont ni gardés ni journalisés ; sinon une paire sans lien, jamais redemandée avant une nouvelle analyse de l'un des deux. `WriteRelation` relit encore les deux éléments : supprimé, privé, réanalysé ou lien retiré pendant l'appel, rien n'est écrit et le coût compte.

**Bornes** : 3 comparaisons par analyse et 40 par utilisateur en 24 heures, réponses perdues comprises ; aucune ne part après la première minute du suivi, sauf les dernières paires d'une comparaison demandée déjà commencée ; le budget. Ce qui reste attend, aussi après un redémarrage.

**Quand le service ne répond pas**

| Réponse | Coût | Suite |
| --- | --- | --- |
| Aucune, ou `5xx` | le plus élevé reste | pause de 6 heures pour tous les utilisateurs ; la paire attend |
| `529` (surcharge) | aucun | la même pause |
| `401`, `402`, `403`, `404`, `429`, crédit ou limite de dépense | aucun | la même pause : les requêtes suivantes seraient refusées aussi |
| Autre refus (`400`, `413`…) | aucun | la paire attend, la suivante part. Une requête acceptée ensuite dit que le refus tenait à la paire : sans lien. Trois refus de suite, même d'un suivi à l'autre : la même pause, et ces paires restent à comparer |
| Réponse illisible | le plus élevé reste | paire sans lien ; la suivante part |

La pause et la suite de refus vivent en mémoire : un redémarrage essaie de nouveau.

**La réserve est une hypothèse** : un token pour 1,5 octet de la requête (2,0 au plus bas à l'essai), et la réponse la plus longue. Une réponse qui coûte plus écrit une ligne `comparison over its reserve` (warn) : tokens, octets, coût et réserve ; le budget garde la réserve.

**Ce que devient un lien après une nouvelle analyse** : il reste, tant que sa phrase tient avec la nouvelle fiche du plus récent. Sinon la paire est comparée de nouveau. L'ancien lien reste affiché jusqu'à la réponse, qui le remplace ou l'enlève ; ainsi, le retirer pendant l'appel le retire pour de bon. Si la paire n'est plus candidate (sujet perdu), il disparaît à la fin des comparaisons de l'élément (`FinishRelating`).

**Logs** : une ligne `related items` par utilisateur et par suivi qui a comparé une paire : `comparisons`, `links`, `without_link`, `dropped` et le détail par classe (`form`, `invented`, `unreadable`), `refused` (requêtes refusées), `not_compared` (ancienne fiche trop longue), `withdrawn` (élément changé entre-temps), `waiting` (éléments restants), tokens, `cost_usd`, `duration_ms`, et `stopped_by` si la file n'est pas finie (`no_time`, `daily_bound`, `budget_reached`, `stopped`, `failed`, ou la classe de la panne avec `status`). Les identifiants sont au niveau debug (`related pair`). Jamais un titre, un sujet, un texte ni une phrase ; un test le vérifie. Les [demandes des notes](#demandes-de-la-note-de-capture) ajoutent leurs compteurs à cette ligne.

### Recherche sur internet

E9-12, change `web-supplement` (23 décembre 2026) ; RG-143, avec RG-12, RG-34, RG-81, RG-90, RG-92 et RG-105 ; [ADR-0055](adr/0055-complement-web-a-part.md). L'étape vit dans `internal/analysis/web.go`, la requête dans `web_request.go`, la lecture de la réponse dans `web_answer.go`, la file dans `internal/store/web_queue.go`. La consigne, la requête et les contrôles : [`docs/prompt/web/`](prompt/web/README.md).

**Quand** — dernière étape d'un suivi, après les comparaisons. Elle commence par les recherches que les [notes demandent](#demandes-de-la-note-de-capture). Jamais pendant une analyse immédiate ni dans la passe de nuit : le complément arrive au suivi d'après, par la synchronisation.

**La file** est une requête (`ItemsToSearch`), pas une liste en mémoire : les liens publics, pas gardés seuls, `analyzed`, avec une question, dont l'utilisateur n'a pas retiré le complément, avec un texte de leur source (page, voix ou écran), dont `web_analyzed_at` n'est pas l'`analyzed_at`, et cherchés moins de deux fois depuis. Le dernier analysé passe d'abord. Un suivi en lit vingt ; les autres attendent le suivant.

**Une recherche**

- **Sortent de la file sans recherche** : un élément dont le complément a 30 jours ou moins, et une question qui reprend un mot que seule la note de capture contient.
- **Ce qui part** : la date, le titre de Hippo (RG-163), la question et le texte de la fiche, coupé à une ligne entière sous 8 000 caractères. Le titre et chaque ligne de la fiche qui reprennent un mot que seule la note contient restent (RG-12) ; une adresse écrite dans une phrase y laisse « … ». Ni note, ni annotations, ni adresse de l'élément, ni catégorie, ni tags, ni contenu extrait.
- **L'outil** : la recherche web d'Anthropic, deux recherches au plus, les réseaux sociaux exclus. L'IA ne lit que les résultats que la recherche donne : Hippo n'ouvre aucune page.
- **Dernière relecture** : `ReserveWebSearch`, dans la transaction qui réserve le coût ([dépense du mois](#tokens-et-coût)). Puis un seul appel, de 60 secondes au plus, jamais relancé.
- **Réponse** : une ligne, une phrase, six au plus. L'IA écrit souvent sa phrase, puis recopie le passage de la page, qui seul porte la citation : quand l'extrait rendu par Anthropic contient bien ce passage, il est enlevé et sa citation passe à la phrase. Une phrase est gardée si elle cite au moins une page, si rien hors de ses passages cités n'apporte un chiffre ou un mot rare, si ses pages ont une adresse publique qui n'est pas celle de l'élément, si aucun de ses chiffres, de ses versions ni de ses noms à majuscule (sauf en tête de phrase) ne manque à la fois à l'extrait cité et au titre de ses pages, à la question et à la fiche, et si ses prix sont dans la page. Une réponse coupée, refusée ou `RIEN` ne donne rien. `WriteWebSupplement` relit encore l'élément : supprimé, privé, réanalysé ou complément retiré pendant l'appel, rien n'est écrit et le coût compte.
- **Rien de trouvé** : l'élément sort de la file jusqu'à sa prochaine analyse, et son ancien complément reste, avec sa date.

**Bornes** : 2 recherches par analyse et 10 par utilisateur en 24 heures ; aucune ne part après les 30 premières secondes de l'étape ; 3 $ par mois pour le web, et toujours 1 $ du budget laissé aux analyses. Ce qui reste attend, aussi après un redémarrage.

**Quand le service ne cherche pas** — aucune réponse, une réponse illisible, un refus quel qu'il soit (la recherche désactivée dans la console en est un), une surcharge, ou une réponse dont toutes les recherches ont échoué avec `too_many_requests` ou `unavailable` : plus aucune recherche pendant 6 heures, pour tous les utilisateurs, et l'élément attend. Un refus (`4xx`) et une surcharge (`529`) ne coûtent rien ; sans réponse lisible, le coût le plus élevé reste. La pause vit en mémoire : un redémarrage essaie de nouveau.

**Logs** : une ligne `web supplement` par utilisateur et par suivi qui a cherché, ou qu'un plafond a arrêté : `calls`, `searches` (recherches facturées), `supplements`, `empty` (rien trouvé), `cut` (réponse coupée, refusée ou en pause, donc pas lue), `left_out` (tout écarté par les contrôles), les phrases écartées par classe (`form`, `uncited`, `page`, `outside`, `invented`), `kept_home` (titres et lignes restés à cause de la note), `not_searched`, `withdrawn` (élément changé entre-temps), `waiting`, tokens, `cost_usd`, `duration_ms`, et `stopped_by` (`cap`, `budget`, `daily`, `outage` avec `error_type` et `status`, `no_time`, `stopped`, `failed`). Une ligne sans appel est au niveau debug, sauf `cap`, `budget`, `daily` et `failed`. Les identifiants des éléments et la raison de fin de chaque réponse (`stop_reason`) sont au niveau debug (`web search`). Jamais un titre, une question, les mots d'une recherche, une phrase, une adresse ni le nom d'un site ; un test le vérifie. Les [demandes des notes](#demandes-de-la-note-de-capture) ajoutent leurs compteurs à cette ligne.

### Demandes de la note de capture

E7-06, change `capture-note` (26 décembre 2026) ; RG-158, avec RG-12, RG-37, RG-81, RG-90, RG-92 et RG-105 ; [ADR-0061](adr/0061-demandes-de-la-note.md). Ce qu'une analyse garde d'une note : [Écriture d'une réponse valide](#écriture-dune-réponse-valide). Ici, la réponse. Le code vit dans `internal/analysis/asked.go`, `asked_web.go`, `asked_compare.go` et `asked_compare_request.go` ; les files, les candidats et les écritures dans `internal/store/request_queue.go`, `request_fiches.go` et `request_answers.go`. Les consignes : [`docs/prompt/asked/`](prompt/asked/README.md) et [`docs/prompt/compare/`](prompt/compare/README.md).

**Quand** — au suivi, jamais pendant une analyse. Les comparaisons demandées ouvrent l'étape qui [compare les fiches](#comparaison-de-deux-fiches), les recherches demandées celle qui [cherche sur internet](#recherche-sur-internet), dans le temps que chacune a déjà : la note passe avant ce que Hippo cherche de lui-même.

**Les files** sont deux requêtes (`RequestsToSearch`, `RequestsToCompare`) : les demandes `waiting` ou `postponed` des éléments publics qui ont une fiche, la plus ancienne d'abord.

**Une recherche demandée** suit le même chemin qu'une autre, avec sa propre consigne : celle du complément web défend de parler d'un autre produit. Il en part la date, le titre de Hippo (RG-163), la question et le texte de la fiche. Ce titre et les lignes qui portent un mot du **reste** de la note restent ; les mots du passage qui demande peuvent partir. La question est contrôlée de nouveau : la note a pu changer. Les contrôles des phrases sont ceux du complément, et une phrase sur un autre produit est gardée si sa page la prouve.

**Une comparaison demandée**

- **Fiches** (`RequestedFiches`), sans IA : pour chaque nom de `note_compare`, séparés par des virgules, le même sujet, puis le nom tel quel dans le titre ou les tags, puis tous ses mots dans le titre, les tags et la fiche ; le dernier capturé d'abord. Le titre est ici celui qui est affiché : on nomme une fiche comme on l'a appelée (RG-163). Le complément web ne fait jamais trouver une fiche : la comparaison ne le lit pas. Les passages de l'utilisateur non plus, et ce qu'il a modifié ou retiré ne l'empêche pas : la fiche est jugée sur le texte de Hippo (`saysWords`, RG-164, change `fiche-passages`). Une par nom, puis les autres, trois en tout. Aucune : `no_fiche`, et rien ne part.
- **Ce qui part** : le titre de Hippo et le texte des deux fiches, une paire par appel. Aucun mot de la note. Ni l'une ni l'autre n'est coupée : au-delà de 16 000 caractères, titre compris, la paire est laissée.
- **Réponse** : jusqu'à cinq lignes « point, ici, là ». Chaque côté est contrôlé sur **sa** fiche : ses chiffres et ses versions y sont, et la moitié de ses mots ; aucun de ses mots parlants n'est dans l'autre fiche seulement, et il ne nie pas quand seule l'autre nie (`factcheck.OfTheOther`). Une ligne refusée part seule ; sans aucune ligne à deux côtés, la paire ne donne rien.
- **Aucun lien** n'est fait, changé ni enlevé.
- **Les réponses des trois paires s'écrivent ensemble.** Une fiche changée pendant l'appel est laissée. Si le budget ou une panne arrête la suite, ce qui est déjà comparé est écrit ; si le backend s'arrête, la demande entière repart au suivi d'après. Le temps de l'étape ne se regarde qu'avant la première paire : une comparaison commencée finit ses paires, sinon des réponses payées seraient perdues.

**Dernières relectures** (RG-12) : `ReserveWebSearch` et `ReserveComparison` relisent l'élément, l'autre fiche et la demande juste avant l'envoi ; `AnswerSearch` et `AnswerComparison` les relisent avant d'écrire. Une demande est la même tant que son passage, ses mots et la date de son état n'ont pas bougé. Un élément rendu privé pendant une comparaison qui le porte fait repartir la demande : rien de lui n'est écrit, même s'il redevient public avant la réponse.

**Ce que devient une demande**

| Ce qui arrive | État |
| --- | --- |
| Une réponse gardée | `answered`, à la place de l'ancienne |
| Rien de sûr, réponse coupée ou hors format, fiches trop longues | `nothing` ; l'ancienne réponse reste |
| Le budget ou les 3 $ du web | `postponed`, écrit une fois par mois ; répondue dès le mois suivant |
| Un appel perdu, une panne | elle attend ; plus rien ne part pendant 6 heures, comme pour les autres appels |
| Tous ses appels perdus (deux pour une recherche, deux par paire) | `not_sent` |
| La note, la fiche ou l'élément ont changé | rien n'est écrit ; ce qui attend encore repart au suivi d'après |

Une réponse n'écrit ni la fiche, ni le titre, ni `analyzed_at`, ni l'état de lecture, ni le classement, ni le complément web, ni les liens. Seuls bougent `requests`, le coût de l'élément qui demande, `web_text` et le `change_seq`.

**Logs** : les compteurs s'ajoutent aux lignes `web supplement` et `related items`, quand ils ne sont pas nuls : `requests_calls` (déjà dans `calls` ou `comparisons`), `requests_answered`, `requests_nothing`, `requests_no_fiche`, `requests_not_sent`, `requests_postponed`, `requests_withdrawn` (changée entre-temps), `requests_refused`, `requests_unreadable`, et les lignes laissées par classe (`requests_row_form`, `requests_row_invented`, `requests_row_elsewhere`). Une ligne qui en porte un sort au niveau info au moins. Une ligne `note request` par demande est au niveau debug : ids, sorte, état. Jamais un mot de la note, une question, un nom, une phrase, une ligne ni un titre ; un test le vérifie.

### Relancer

Mise en œuvre de RG-14, RG-35, RG-36 et RG-90 par E3-07 (change `analyze-and-retry`, novembre 2026). `Pass.Retry` et `store.RetryItem`.

- Une transaction `BEGIN IMMEDIATE`, sans le verrou de la passe ni le budget : rien n'est envoyé. La réanalyse se fait la nuit suivante, au tarif du batch.
- **Élément `failed`** : `extracted`, `batch_id` nul, `attempts` à 0, `last_error` nul. `incomplete_retried` est gardé : un élément en échec « fiche trop longue » a encore une tentative à 18 000 tokens.
- **Élément `analyzed`** : `extracted` pour une réanalyse la nuit suivante (**réanalyse en file**) ; sa fiche, son classement et `analyzed_at` restent jusqu'à la nouvelle fiche (RG-36), écrite selon les mêmes règles (RG-61, RG-62).
- **Refus**, rien n'est écrit : inconnu, supprimé ou d'un autre utilisateur, `404` ; privé, `409 private-item` (RG-14) ; `queued`, `extracted` ou `submitted`, `409 not-retryable`. Un élément en lien seul est toujours `queued` ou `extracted` : il n'est jamais relancé (RG-125).
- Un élément relancé pendant la passe de nuit n'est pas dans sa sélection : il attend la nuit suivante. Relancé pendant son analyse immédiate, il reçoit le résultat de l'appel.
- Une ligne de log par appel (`retry item`) : `user_id`, `item_id`, `outcome` (`queued`, `private_item`, `not_retryable`, `not_found`, `failed`), `duration_ms`.

## Relevé des sources de veille

Mise en œuvre de RG-110 à RG-113 par E8-01 (change `news-collect`) ; le catalogue et les thèmes (RG-126, RG-127) par E8-05 (change `news-sources`). Le service lit les flux dans la journée, sans IA, et garde ce qu'ils annoncent. Le package `internal/news` décide quoi lire et enregistre ; `internal/extraction` télécharge et lit les flux ([conventions](dev/conventions-backend.md#http-sortant)). Aucune route de l'API ne rend les articles relevés. Les thèmes et les sources se lisent et se changent par [leurs routes](#thèmes-et-sources-de-veille).

**Interrupteur** — `NEWS_ENABLED`, `false` par défaut. Toute autre valeur que `true` ou `false` arrête le démarrage. Sans lui :

- la liste de départ n'est pas donnée, le catalogue ne corrige rien, aucun relevé ni aucune édition ne se fait ;
- les routes des thèmes et des sources répondent quand même. Un utilisateur qui n'a jamais eu la veille en marche y voit le catalogue entier, sans thème ni source à lui ;
- un site n'est demandé que si l'utilisateur cherche un flux, ajoute une source par son adresse, en change l'adresse ou réessaie. Ce qu'il choisit est gardé, et lu une fois la veille en marche.

**Catalogue** — tout ce que Hippo propose, dans le code (`news.DefaultCatalogue`), vérifié à la main les 15, 16 et 17 décembre 2026. Il propose ; la base garde ce que l'utilisateur a (design D1).

| Part | Thèmes | Sources |
| --- | --- | --- |
| **Liste de départ**, donnée à chaque utilisateur | 5 | 44 : 16 d'Actualités, 28 de Ta veille ; 7 en lien seul |
| Le reste, proposé seulement | 11 | 61, toutes de Ta veille |

Les textes des thèmes sont avec [les consignes](prompt/edition/README.md#les-seize-thèmes). Chaque source de Ta veille sert un thème au moins. Chacune nomme son média ; les sources d'un même éditeur (BBC, BFM, Apple) ont le même (RG-115).

À chaque démarrage, `store.ApplyCatalogue` l'applique à chaque utilisateur, en une transaction :

| Cas | Effet |
| --- | --- |
| Liste de départ jamais reçue (pas de `news_started`) | Les sources et les thèmes de départ qui manquent sont ajoutés, avec leurs liens. Une seule fois, même pour un utilisateur qui ne suit plus rien |
| Source ou thème déjà là à ce moment | Gardés, corrections ci-dessous mises à part : une source coupée reste coupée, un thème garde ses mots, et les liens entre eux ne changent pas |
| Source que l'utilisateur a et que le catalogue connaît | Nom, média, site et langue prennent les valeurs du catalogue ; adresse et lien seul aussi, sauf si l'utilisateur a changé l'adresse. Le catalogue peut mettre une source en lien seul, jamais lui retirer cette marque |
| Adresse ou lien seul corrigés | Validateurs, dernière lecture et échec effacés : la source est relue tout de suite, en entier |
| Source passée en lien seul | Ses résumés sont effacés |
| Source ou thème nouveau dans le catalogue | Donné à personne |
| Source retirée du catalogue | Rien ne change : elle reste à l'utilisateur, et elle est toujours lue |

`active`, la section, les liens et les mots d'un thème ne sont jamais réécrits.

**Quand une source est lue** — il y a 12 heures de relevé par jour, les heures impaires de Paris, changements d'heure compris. Seules comptent les sources **à lire** : celles qui ne sont pas coupées et, hors Actualités, qu'un thème suivi utilise (RG-127). Une telle source est lue dans l'un de ces cas :

- elle vient d'être remise, ou reliée à un thème quand aucun ne l'utilisait ;
- elle n'a jamais été lue, ou sa dernière lecture est dans le futur (horloge fausse) : elle est alors relue en entier, sans validateur ;
- sa dernière lecture précède la dernière heure de relevé, et elle n'est pas en échec, ou l'était depuis 24 heures au plus à cette heure-là ;
- elle est en échec depuis plus de 24 heures, et sa dernière lecture précède de plus de 22 h 30 la dernière heure de relevé. À 24 heures pile, la demande glisserait de 2 heures chaque jour.

Un relevé lit les sources une par une, et relit l'état de chacune juste avant : une source coupée entre-temps n'est pas demandée. Une lecture n'est pas enregistrée si l'adresse ou la dernière lecture de la source a changé pendant la demande. La boucle se réveille à chaque heure de relevé, et toutes les 15 minutes au plus : une heure manquée (service arrêté, NAS en veille) est rattrapée une fois, et un redémarrage ne relit rien.

**Échecs**

| Classe | Cause |
| --- | --- |
| `status` | Le site répond par un statut d'erreur |
| `timeout` | Réponse incomplète après 15 s |
| `not_feed` | La réponse n'est pas un flux, ou ses éléments sont imbriqués sur plus de 100 niveaux |
| `blocked` | Adresse locale ou privée, redirections comprises (RG-27) |
| `unreachable`, `network` | Aucune réponse du site, connexion coupée avant la fin de la réponse (aucun article gardé), ou panne du réseau |

- Une lecture réussie efface l'échec.
- **Panne du NAS** : si aucun site n'a répondu de tout le relevé, aucun échec n'est enregistré et les sources restent à lire, dans les 15 minutes. Si un seul a répondu, les silences des autres sont des échecs.
- **Arrêt du service** pendant une lecture, ou écriture refusée par la base : rien n'est enregistré, la source reste à lire.

**Ce qui est gardé**

- Formats lus : RSS 2.0, RSS 1.0 et Atom, dans le jeu de caractères déclaré, 2 Mio décompressés au plus. Un flux cassé ou trop long (plus de 2 Mio, de 5 000 entrées, ou de 256 Kio pour une balise) garde les articles lus en entier avant la coupure : la lecture est réussie, mais **partielle**. Une entrée dont la balise fermante manque est écartée, les suivantes sont lues, et la lecture est partielle aussi.
- D'un article : titre, lien, dates, et le résumé, à défaut le début du contenu. Le tout en texte brut, coupé entre deux mots.
- Sont écartées les entrées sans titre, sans lien web ou sans date lisible, et celles publiées plus de 7 jours avant. Une date future devient l'heure du relevé. La date de l'article le plus récent du flux est gardée dans la source (`last_article_at`), même s'il est écarté pour son âge.
- Un même lien normalisé fait un seul article par source. Relu, l'article prend le nouveau titre et le nouveau résumé ; ses dates ne changent jamais. Deux sources qui annoncent la même page ont chacune leur article.
- **Requêtes conditionnelles** : après une lecture complète, la requête suivante porte les validateurs du site ; une réponse `304` est une lecture réussie. Après une lecture partielle, elle n'en porte aucun ; ni après une horloge fausse, pour que les articles refusés ou supprimés à tort reviennent.

**Suppression** — `store.PurgeFeedEntries` supprime les articles relevés depuis plus de 30 jours, au démarrage et avant la sauvegarde de nuit, que le relevé soit en marche ou non. Les 7 jours ci-dessus empêchent un article supprimé de revenir. La même transaction efface les validateurs des sources qui n'ont pas été demandées depuis plus de 7 jours : c'est le signe d'un long arrêt ou d'une horloge en avance, qui supprime des articles encore annoncés.

**Logs** — une source y est nommée par sa clé, jamais par son adresse ; ni titre, ni résumé, ni hôte.

| Ligne | Niveau | Champs |
| --- | --- | --- |
| `news choices started` | info | `topics`, `added` (sources), `links` : ce qui a été donné ; `changed` (sources corrigées). Une seule fois par utilisateur, quand il reçoit la liste de départ |
| `news sources synchronised` | info | `changed` (sources corrigées) ; aux démarrages suivants |
| `news source search` | info | `outcome` (`found`, `invalid`, `not_public`, `unreachable`, `no_feed`), `duration` ; à chaque recherche, ajout par adresse ou changement d'adresse, pas à un nouvel essai |
| `news source added` | info | `feed`, `link_only`, `topics` (leur nombre) |
| `news round` | info ; warn pour `network` | `outcome` (`ok`, `network`), `read`, `unchanged`, `partial`, `failed`, `added`, `updated`, `ignored`, `duration` ; une par relevé et par utilisateur |
| `news source failing` | warn | `feed`, `reason`, `status` ; au changement d'état seulement |
| `news source recovered` | info | `feed`, `reason` (la classe quittée) ; au changement d'état seulement |
| `news source read in part` | warn | `feed` |
| `news reading not saved` | error | `feed`, `error` ; la source reste à lire |
| `news round failed` | error | `error` ; nouvel essai au relevé suivant |
| `purge news articles` | info, error en cas d'échec | `count` ; `error` |

`ignored` compte les entrées sans titre, lien ou date, pas celles de plus de 7 jours. Un relevé sans aucune source à lire, ou interrompu par l'arrêt du service, n'écrit pas sa ligne.

## Édition du matin

Mise en œuvre de RG-114 à RG-121 par E8-02 (changes `news-edition`, puis `news-writing` pour l'IA) ; les thèmes lus en base par E8-05 (change `news-sources`). Le package `internal/edition` décide quand faire l'édition, ce qui y entre et dans quel ordre ; `internal/newswriting` interroge l'IA et contrôle ses réponses ; le store lit et écrit. Sans clé d'API, chaque édition est faite [sans l'IA](#sans-lia), et aucun site n'est interrogé. Trois routes de l'API donnent les éditions et les marquent lues ([Lire une édition](#lire-une-édition), E8-03, change `news-today`) ; l'appli les montre dans Aujourd'hui ([L'édition dans l'appli](#lédition-dans-lappli)). Pas d'interrupteur à part : `NEWS_ENABLED` met en marche le relevé et l'édition.

**Quand elle est faite** — la boucle du [relevé](#relevé-des-sources-de-veille) appelle l'édition à la fin de chacun de ses tours, 15 minutes d'écart au plus. Pour chaque utilisateur, à l'heure de Paris :

1. Avant 5 h, ou à partir de midi : rien.
2. L'édition du jour existe déjà, ou l'utilisateur n'a aucune source [à lire](#relevé-des-sources-de-veille) : rien.
3. Une source à lire a été demandée depuis 5 h : l'édition est faite. Une demande n'est notée que si un site au moins a répondu pendant le relevé.
4. Sinon, aucun site n'a répondu : le réseau du NAS est en panne. L'édition est faite avec les articles déjà relevés, au premier tour qui vient une heure après le premier tour sans réponse : vers 6 h, ou 6 h 30 quand les requêtes vont au bout de leur délai. À partir de 11 h 15, elle est faite sans attendre : le tour suivant pourrait passer midi, car un relevé de 120 sources muettes dure 30 minutes.

Rien d'autre n'est planifié ni stocké : un redémarrage ne fait pas de seconde édition. Une édition est écrite en une seule transaction (`store.SaveEdition`). Après une écriture refusée ou un arrêt, rien n'en reste, et le tour suivant recommence. Avec l'IA, un essai peut aussi être [reporté](#avec-lia) au tour suivant.

**Les articles pris** — ceux des sources à lire au moment de l'édition, relevés et publiés depuis 48 heures au plus, sauf les pages qu'une édition encore gardée a déjà données, parmi ses événements ou ses [proches d'un écart](#les-écarts-qui-pèsent), comparées par lien normalisé. Un article relevé depuis l'édition précédente est **nouveau** ; un groupe n'entre que s'il en contient un. Un événement annoncé par un média avant l'édition et par un autre après entre donc le lendemain, avec les deux articles. Un événement écarté la veille ne revient pas sans rien de neuf. Une source coupée le soir n'est donc plus dans l'édition du lendemain, même pour ses articles déjà relevés ; remise, elle y revient avec eux. `unread` vaut 1 quand aucune source n'a été lue avec succès depuis l'édition précédente, 48 heures en arrière au plus. Une édition vide sans `unread` est un jour calme.

**Les groupes** — une même page annoncée deux fois compte une fois pour toute l'édition ; puis, une section à la fois, sur les seuls titres :

- Les articles au même lien normalisé n'en font qu'un, le premier publié. Une page annoncée dans les deux sections reste dans les Actualités. Elle est en lien seul dès qu'une source en lien seul l'a annoncée, même coupée depuis, et même dans un article gardé de plus de 48 heures (RG-112).
- Les mots d'un titre sont comparés sans casse ni accents, et coupés à 6 caractères. Ne comptent pas : les mots de moins de 4 lettres, les nombres de moins de 3 chiffres, les années, et une liste, dans le code, de mots courants du français, de l'anglais et de l'actualité, au singulier comme au pluriel. Un nombre écrit par tranches (« 10 000 ») est un seul mot.
- Des mots communs qui se suivent dans les deux titres comptent pour un seul : un prénom et un nom, par exemple.
- Deux titres annoncent le même événement quand ils ont ainsi **trois points communs**.
- Un article rejoint un groupe quand son titre va avec la moitié au moins des titres du groupe.

Réunir deux événements à tort coûte plus cher que d'en manquer un : la règle est stricte. Elle manque donc des événements racontés avec des mots trop différents, ou en deux langues. Elle peut aussi couper un événement en plusieurs groupes, qui descendent alors dans l'ordre. Avec l'IA, les groupes ne sont qu'un indice, que le tri corrige.

### Sans l'IA

La taille d'un groupe est son nombre de médias distincts. L'ordre est le même dans les deux sections : le plus de médias, puis l'article le plus récent.

| Section | Entrent | Au plus |
| --- | --- | --- |
| Actualités | Les groupes d'au moins 2 médias, dont un article nouveau | 10 |
| Ta veille | Tous les groupes, même d'un seul article, dont un article nouveau | 10 |

### Avec l'IA

**L'essai** — une fabrication de l'édition. Il part toujours de zéro : rien n'est gardé d'un essai à l'autre, pas même une réponse déjà payée.

1. Lire les articles pris, les nouvelles suivies actives avec leur dernière étape (`store.ActiveFollows`), les thèmes suivis, les événements racontés par les éditions des deux jours précédents et les [écarts qui pèsent](#les-écarts-qui-pèsent) (`store.WeighingDismissals`), puis faire les groupes. Un thème changé, une nouvelle suivie créée, un événement écarté ou remis pendant l'essai compte à l'essai suivant.
2. Lire le `robots.txt` du site de chaque page qui n'est pas en lien seul. Un refus met l'article en lien seul pour cet essai ([règles de lecture](dev/conventions-backend.md#http-sortant)), et l'édition garde cette marque (`edition_articles.link_only`). Si aucun fichier n'a pu être lu, ou si le temps est écoulé, les marques de l'essai sont annulées : une panne du NAS ne dit rien des sites.
3. Trier les Actualités et choisir ce qui y entre, et les [suites](#les-nouvelles-suivies). Trier ensuite Ta veille : les événements choisis pour les Actualités et leurs suites lui sont donnés comme déjà racontés, et les nouvelles suivies que les Actualités ont continuées ne lui sont pas données.
4. Rédiger les Actualités. Elles passent avant la lecture des pages, qui peut prendre tout le temps restant.
5. Lire une page pour chaque événement choisi pour Ta veille, puis la rédiger.
6. Couper à 6 minutes et enregistrer.

Une section dont aucun article ne peut partir n'est pas demandée à l'IA.

**Ce qui part** — la structure des quatre demandes est avec [les consignes](prompt/edition/README.md#structure-dune-requête). Ce qui part est choisi dans `feed_entries`, jamais dans la copie que garde une édition. La marque `link_only` de cette copie ne sert qu'à l'affichage et aux nouvelles gardées.

- **Déjà racontés** : seulement les événements qui ont un texte. Un événement montré par ses titres peut venir d'une source en lien seul. La rédaction les reçoit aussi, pour dire ce qui est nouveau ; ils ne sont jamais une source.
- **Tri trop long** : les derniers groupes sont laissés de côté, entiers. L'ordre qui décide dépend de la section ; ceux qui restent partent toujours dans l'ordre de l'édition. Quand l'utilisateur suit une nouvelle, dans les deux sections, les groupes dont un titre a trois points communs avec la dernière étape d'une nouvelle suivie (son titre écrit, sinon ses titres) passent d'abord, puis l'ordre de la section (E8-06, design D12).
  - Actualités : le plus de médias, puis les plus récents.
  - Ta veille (`edition/turns.go`) : les groupes qui ont un article nouveau, puis le plus de médias, puis **chaque source à son tour** : le groupe le plus récent de chacune, puis le deuxième de chacune, etc. Un groupe compte pour la source de son dernier article. Une source qui publie peu n'est donc pas écartée par celles qui publient toute la nuit.
- **Sources d'un événement** : 6 articles au plus, les plus utiles d'abord. Ce sont les nouveaux, puis les anciens, puis ceux que l'IA a écartés ; dans chaque lot, un article par média pas encore pris, puis les autres. Les articles choisis partent dans l'ordre de leurs dates.
- **Page d'un événement tech** : celle de l'article le plus utile, à défaut celle du suivant. Deux pages au plus sont demandées.
- **Rédaction trop longue** : les textes de page les plus longs sont retirés d'abord, puis les résumés les plus longs. Si les titres seuls sont encore trop longs, la demande ne part pas, et la section reste sans texte.

**Quand l'IA ne donne pas de réponse utilisable** — une réponse qui n'a pas la forme attendue est redemandée une fois, tout de suite. L'IA est **muette** quand aucune réponse ne vient : refus du service, erreur, coupure ou délai dépassé.

| Cas | Avant 6 h | À partir de 6 h |
| --- | --- | --- |
| IA muette | Rien n'est enregistré ; nouvel essai au tour suivant, 15 minutes après. Si une demande du jour a déjà ses 3 envois, l'essai suivant ne pourrait plus tout redemander : comme la ligne suivante, tout de suite | Comme la ligne suivante |
| Deux réponses inutilisables, plafond, budget ou 3 envois atteints | Tri : la section est faite sans l'IA. Rédaction : la section garde ses événements et leur ordre, sans texte | De même |
| Aucun `robots.txt` n'a pu être lu : le réseau manque sans doute | Comme une IA muette | Les deux sections sont faites sans l'IA |

L'heure est celle du début de l'essai. Une édition faite au réveil du NAS, à 8 h 20 par exemple, n'attend donc pas.

**Durée** — 3 minutes par appel, 15 minutes pour toutes les étapes avec l'IA et les sites, et jamais après 11 h 55. Au-delà, l'IA est comptée comme muette. Un essai prend 3 à 5 minutes d'après le design ; le relevé attend sa fin. Une édition et une analyse immédiate peuvent appeler l'IA en même temps : elles ne partagent que la [dépense du mois](#tokens-et-coût).

**Ce qui entre dans les Actualités** (RG-115, RG-117)

- Les articles que l'IA réunit font un événement ; un article nommé deux fois reste dans le premier. Ceux qu'elle a reçus sans les nommer rejoignent l'événement nommé qui tient d'autres articles de leur groupe, s'il n'y en a qu'un. Sinon, ils restent ensemble par groupe, avec l'importance `info`.
- Les articles que l'IA n'a pas reçus (lien seul, refus, manque de place) suivent leur groupe : ils rejoignent l'événement qui en tient le plus d'articles. Un groupe dont rien n'est parti est un événement sans importance.
- Un événement entre s'il a du nouveau, et s'il compte 2 médias ou est jugé `important` ou `major`.
- **Du nouveau** : un article nouveau que l'IA n'a pas écarté. Elle écarte un article qui répète un événement déjà raconté, ou qui ne contient qu'une prévision de cours (RG-120). Un titre nouveau que l'IA n'a pas reçu ne compte que si elle n'a reçu aucun article nouveau de l'événement.
- Ordre : `major`, `important`, puis ensemble `notable` et les événements sans importance, puis `info`. À égalité, le plus de médias, puis l'article le plus récent. 10 au plus.

**Ce qui entre dans Ta veille** (RG-118, RG-141) — les événements rattachés à un thème suivi et qui ont du nouveau, dans l'ordre de l'IA, 3, 2 ou 1 au plus par thème selon son poids (« Plus », « Normal », « Moins », `topics.weight`), et 10 en tout. Le poids reste dans le code : aucune demande ne le porte. Rien d'autre. Les thèmes sont ceux de la table `topics`, avec les mots de l'utilisateur ([ce qui part](prompt/edition/README.md#les-seize-thèmes)). Leurs liens ne classent rien : un article peut entrer dans un thème que sa source ne sert pas (RG-126).

**Les contrôles** (RG-119, RG-120, RG-129) — le code relit chaque phrase et chaque titre, et retire ce qui ne passe pas ; il ne corrige rien. Un **désaccord** ne reste tel que dans une suite et avec des sources d'au moins 2 médias, sinon il est retiré ; sur un autre événement, la marque tombe et la phrase est contrôlée comme un fait. Dans un événement, les faits viennent d'abord, puis les désaccords, chacun dans l'ordre écrit. La liste est avec [les consignes](prompt/edition/README.md#ce-que-le-code-contrôle). Les chiffres se comparent à ce qui a été envoyé des articles nommés (titre, résumé, texte), avec leur échelle : « 2.5 billion » vaut « 2,5 milliards », pas « 2,5 millions ». Un conseil d'achat ou de vente est retiré même dans une prévision dont l'auteur est nommé. Un événement sans phrase valable garde sa place, ses titres et ses liens.

**La longueur** (RG-114)

- 3 phrases au plus par événement des Actualités, 5 dans Ta veille : les suivantes sont retirées.
- Titres affichés et phrases de toute l'édition, suites comprises : 1 380 mots au plus, soit 6 minutes à la vitesse de RG-25. Au-delà, la dernière phrase d'un événement est retirée, du dernier événement de Ta veille au premier des Actualités, puis de la dernière suite à la première, puis on recommence. Un événement garde toujours sa première phrase. Une suite a autant de phrases que sa section, désaccords compris.

### Les nouvelles suivies

E8-06, change `news-follow` (18 décembre 2026) ; RG-128, RG-129, design D6 à D10. Les routes des nouvelles suivies sont [plus bas](#nouvelles-suivies).

- **Ce que le tri reçoit** : la dernière étape de chaque nouvelle suivie active au début de l'essai, numérotée de 1 dans chaque demande. Son titre écrit et ses phrases, faits et désaccords ; sans phrase, les titres de ses articles qui n'étaient pas en lien seul ce matin-là, dont l'hôte n'est pas devenu celui d'une source en lien seul de l'utilisateur ou d'une page qu'elle a annoncée (`store.ActiveFollows`), **et** dont le site accepte l'IA ce matin. Ces `robots.txt` sont lus à l'étape 2, après ceux des articles, et comptés dans la ligne `news edition sites`. Jamais le titre affiché d'une étape sans texte, qui peut être celui d'un article en lien seul, ni `follows.title`. Une nouvelle suivie sans rien à envoyer est absente, et le matin ne compte pour aucune (RG-128).
- **Les suites** : un événement que la réponse relie à une nouvelle suivie (`follows`, un numéro inconnu est ignoré) en est la suite s'il a du nouveau, quel que soit son nombre de médias. Une suite par nouvelle suivie : celle des Actualités d'abord, puis, dans l'ordre de la réponse, le premier événement qui la nomme et a du nouveau. Un autre qui la nomme est un événement ordinaire. Une suite ne prend ni l'une des 10 places des Actualités ni l'une des places d'un thème ; en Actualités, son importance est jugée comme ailleurs ; dans Ta veille, elle garde le thème de la réponse s'il est suivi.
- **La rédaction** : la suite est rédigée après les autres événements de sa section, avec `previous`, sa dernière étape telle que le tri l'a reçue, qui n'est jamais une source.
- **L'enregistrement**, dans la transaction de l'édition (`store.SaveEdition`) : chaque suite est écrite après les autres événements de sa section, reliée à sa nouvelle suivie (`edition_story_follows`) et copiée dans son fil ; la nouvelle suivie prend son titre, son jour et aucun matin calme, arrêtée ou non. Puis, si l'IA a pu chercher la suite de chaque nouvelle suivie active au début de l'essai (chacune envoyée à un tri, chaque tri demandé a répondu), chaque nouvelle suivie sans suite et encore active gagne un **matin calme**, et s'arrête seule au quatorzième, à l'heure de l'édition. `editions.followed_quiet` en compte le nombre ; 0 sans nouvelle suivie active ; nul sinon.
- **Rien ne compte**, pour aucune nouvelle suivie, un matin sans l'IA, un tri sans réponse, une nouvelle suivie sans rien à envoyer, un matin sans aucun article à trier, un essai reporté, une édition refusée ou un jour sans édition.

### Les écarts qui pèsent

E8-09, change `dismiss-learns` (19 décembre 2026) ; RG-133, RG-140, RG-141, design D1 à D7. Un **événement écarté** (« Pas pour moi ») pèse sur les tris des éditions des 7 jours qui suivent la sienne, sans nouvel appel à l'IA.

- **Ce que le tri reçoit** (`dismissed`, dans les deux tris) : les événements des éditions datées de J-7 à J-1, à Paris, par dates, encore écartés au début de l'essai et non suivis : ni l'origine ni une suite d'une nouvelle suivie active. La plus récente édition d'abord, puis dans l'ordre de l'édition ; numérotés de 1, à part des nouvelles suivies, jamais par un identifiant. Chacun par le titre que l'IA a écrit ; sans titre, par les titres de ses 3 premiers articles qui n'étaient pas en lien seul ce matin-là, dont l'hôte n'est pas devenu celui d'une source en lien seul de l'utilisateur, **et** dont le site accepte l'IA ce matin (leurs `robots.txt` sont lus à l'étape 2, avec ceux des nouvelles suivies). Un écarté sans rien à envoyer est absent et ne pèse pas. Un écarté de Ta veille dont le thème (`topic_id`) est encore suivi porte la clé que la demande donne à ce thème ce matin, `theme-N` compris. 40 au plus, puis 6 000 octets : les écartés des plus vieilles éditions sont laissés d'abord. Rien n'est lu des éléments (RG-12) ; la demande garde sa limite de 180 000 octets, écartés compris.
- **Ce que la réponse en dit** : sur un événement, `dismissed_like` (`id`, `how` : `continues` ou `close`). Un numéro ou un `how` inconnu, ou `close` dans les Actualités, fait tomber la marque à la lecture. Les suites des nouvelles suivies sont prises d'abord : une suite reste une suite, marquée ou non (RG-128).
- **Ce qui sort d'une section** : dans les Actualités, un événement qui continue un écarté, sauf s'il est jugé `important` ou `major`, qui entre alors comme les autres ; `close` y est ignoré. Dans Ta veille, un événement qui continue un écarté, ou qui est `close` d'un écarté du même thème ; `close` envers un autre thème ou un écarté sans thème est ignoré. Un événement qui sort laisse sa place au suivant.
- **Les proches d'un écart** : parmi ceux qui sortent, ceux qui seraient entrés (du nouveau, et 2 médias dans les Actualités ou un thème suivi dans Ta veille), les 10 premiers de chaque section dans l'ordre de la réponse, sont gardés avec l'édition (`edition_close_stories`, `edition_close_articles`) : leurs articles et l'écarté auquel ils ressemblent. Ils ne sont ni rédigés ni comptés dans la longueur.
- **Sans l'IA**, ou pour une section dont le tri n'a pas répondu, aucun écart ne pèse et rien n'est proche d'un écart (RG-116).
- **La proposition « Moins »** (`store.LessProposals`, calculée à chaque `GET /api/editions`) : un thème suivi qui n'est pas à `less`, dont la proposition n'a pas été refusée ces 30 jours, avec 3 événements de Ta veille au moins, de ses éditions d'aujourd'hui et des six jours avant, encore écartés et non suivis. Rien ne change un poids que l'utilisateur.

### Suppression et logs

**Suppression** — `store.PurgeEditions` supprime les éditions faites depuis plus de 30 jours, en même temps que les vieux articles de veille, que le relevé soit en marche ou non. Juste après, `store.PurgeFollows` efface les nouvelles suivies arrêtées depuis plus de 30 jours, avec leur fil (RG-128), sauf celles qu'une édition encore gardée relie : elles attendent sa suppression (design D11). La date de lecture est dans la ligne supprimée, et l'état de chaque événement (lu, écarté) dans la ligne de l'événement : ils partent avec l'édition (RG-124).

**Ce qui n'est pas lu** — la fabrication d'une édition ne lit pas la lecture des événements, et ne lit leur écart que par `store.WeighingDismissals` ([les écarts qui pèsent](#les-écarts-qui-pèsent), change `dismiss-learns`, qui renverse le design D6 d'`edition-redesign`). Une suite écartée reste suivie, et ne pèse pas tant que sa nouvelle suivie est active.

**Logs** — des nombres et des classes seulement : ni titre, ni phrase, ni adresse, ni site, ni source, ni média.

| Ligne | Niveau | Champs |
| --- | --- | --- |
| `news edition sites` | info | `hosts` (sites interrogés), `refused` (sites qui refusent une page au moins), `unreadable` (sites dont le fichier n'a pas pu être lu), `articles_refused`, `duration` ; une par essai |
| `news edition call` | info ; warn sauf `ok` | `section`, `kind` (`sort`, `write`), `outcome`, `status`, `error_type`, `model`, `prompt_version`, `sent` (articles partis), `left_out` (laissés de côté faute de place : articles d'un tri, textes et résumés d'une rédaction), `input_tokens`, `output_tokens`, `cost_usd`, `duration` ; pour un tri, `dismissed` (écartés envoyés) et `close` (événements que la réponse marque comme semblables à un écarté, marques tombées à la lecture exclues) ; pour une rédaction, ce qui a été retiré : `removed_form`, `removed_source`, `removed_figure`, `removed_link`, `removed_forecast`, `removed_disagreement` (désaccord d'une suite d'un seul média), `removed_titles` (`removed_form` : vide, trop long ou sur plusieurs lignes ; une phrase compte une fois, pour la première raison trouvée) ; une par envoi ou par refus de partir |
| `news edition call not settled` | error | `section`, `kind`, `error` ; le vrai coût n'a pas pu être enregistré, le plus élevé reste compté |
| `news edition postponed` | warn | `date` ; l'essai est reporté |
| `news edition made` | info ; warn si `unread` | `date`, `unread`, `considered` (articles pris), `general` et `tech` (événements), `articles` (gardés), `told` (événements qui ont un texte, 0 sans l'IA), `cut` (phrases retirées pour la longueur), `followed` (nouvelles suivies envoyées au tri, 0 sans l'IA), `steps` (suites), `quiet` (matins calmes comptés), `stopped` (nouvelles suivies arrêtées seules), `close_general` et `close_tech` (proches d'un écart gardés), `duration` ; `general` et `tech` ne comptent pas les suites. Jamais un titre d'écarté ou de proche, ni ce qui nomme un thème |
| `news edition failed` | error | `error` |
| `purge news editions` | info, error en cas d'échec | `count` ; `error` |
| `purge follows` | info, error en cas d'échec | `count` (nouvelles suivies effacées) ; `error` |

Valeurs d'`outcome` :

| Valeur | Sens |
| --- | --- |
| `ok` | Réponse utilisable |
| `invalid` | Réponse reçue, mais illisible ou pas sous la forme attendue |
| `cut` | Réponse reçue, mais arrêtée par sa limite de longueur |
| `silent` | Aucune réponse : erreur du service (5xx), coupure ou délai dépassé ; le coût le plus élevé reste compté |
| `refused` | Le service a refusé la demande (4xx) ; elle ne coûte rien |
| `cap`, `budget`, `sends` | La demande n'est pas partie : [plafond des éditions, budget du mois, ou 3 envois déjà faits](#coûts-et-garde-fous) |

## API REST

Le contrat fait foi : `api/openapi.yaml` ([ADR-0017](adr/0017-contrat-openapi.md), [ADR-0035](adr/0035-contrat-identifiants-et-synchronisation.md)) ; il porte aussi le catalogue des types d'erreur. Toutes les routes sont sous `/api` et exigent `Authorization: Bearer <token>`, sauf `/healthz`. JSON en `snake_case`, erreurs au format problem+json, pagination par curseur (sauf la [revue](#revue), la liste des [éditions](#lire-une-édition) et la [liste de courses](#liste-de-courses)). Une route déclarée mais pas encore implémentée répond `501`. Le corps JSON d'une opération implémentée est strict : un membre non déclaré (un nom dans une autre casse en est un), un membre répété ou des données après la valeur répondent `400` ; un corps JSON de plus de 1 Mio répond `413` ([conventions du backend](dev/conventions-backend.md#contrat-dapi)). Le tableau ci-dessous résume le contrat ; en cas d'écart, le contrat gagne.

| Méthode | Route | Rôle |
| --- | --- | --- |
| POST | /api/items | Capturer : JSON `{url ou note, user_note?, is_private?, client_id?, source?}`, ou multipart avec une image (voir ci-dessous) ; `source` facultatif dans les deux formats, `share` par défaut, `manual`, ou `rss` pour une nouvelle gardée, un lien seulement ([détail](#lire-une-édition)) ; `201` nouvel élément, `200` doublon ou capture rejouée avec l'élément existant (RG-04, RG-07, RG-08) ; après la suppression de cet élément, la même URL ou le même `client_id` crée un nouvel élément (`201`) ; un doublon ajoute sa note datée (RG-04) et ne fait que resserrer la confidentialité : il peut rendre l'élément privé, jamais public (RG-15) |
| GET | /api/items | Lister : `q`, `type` (clé), `category` (id), `tag` (id, répétable, 20 au plus), `status`, `read_status`, `pinned`, `unsorted` ; curseur lié aux filtres et à `q` ; correspondance et ordre : RG-77, RG-95 ([lecture](#lecture-recherche-et-synchronisation)) |
| GET | /api/items/{item_id} | Détail complet avec la fiche, le complément web (`web_supplement`), les demandes de la note (`requests`), les images et les liens avec d'autres éléments (`related`), jamais `content_text` ; `404` pour un élément inconnu, supprimé, d'un autre utilisateur ou un id mal formé |
| PATCH | /api/items/{item_id} | Corriger type, catégorie principale, catégories secondaires, tags, titre ; épingle, annotations, note, privé ; tous les membres appliqués, tout ou rien ; `200` avec l'élément ; `400` `invalid-tag`, `too-many-tags`, `unknown-category`, `no-main-category`, `unknown-content-type`, `empty-note` ([détail](#modifier-un-élément)) |
| PUT | /api/items/{item_id}/progress | Position (`read_progress`, 0 à 1) et statut forcé (`read_status`, schéma `ForcedReadStatus` : `read` ou `to_read`) selon RG-75 ; `200` avec l'élément, `read_progress_at` compris ; `in_progress` forcé, `{}` ou position hors de 0 à 1 : `400 about:blank` ([détail](#position-de-lecture)) |
| DELETE | /api/items/{item_id} | Supprimer pour de bon (RG-79) : `204`, aussi pour un élément déjà supprimé et pas encore purgé ; `404` pour un élément inconnu, purgé ou d'un autre utilisateur ([détail](#supprimer-un-élément)) |
| DELETE | /api/items/{item_id}/related/{other_id} | Retirer pour de bon le lien entre deux éléments (RG-144), dans un ordre ou dans l'autre : `204`, aussi pour un lien déjà retiré ou défait entre-temps ; `404` pour deux éléments jamais comparés, un élément inconnu, supprimé ou d'un autre utilisateur, ou un id mal formé ([détail](#retirer-un-lien)) |
| DELETE | /api/items/{item_id}/web-supplement | Retirer pour de bon le complément web d'un élément (RG-143) : `204`, aussi pour un complément déjà retiré ; `404` pour un élément sans complément, inconnu, supprimé ou d'un autre utilisateur, ou un id mal formé ([détail](#retirer-le-complément-web)) |
| DELETE | /api/items/{item_id}/requests/{kind}?answered_at= | Retirer la réponse à une demande de la note de capture, `web` ou `compare`, celle de la date `answered_at` (RG-158) : `204`, aussi pour une réponse déjà retirée tant que la note demande avec les mêmes mots ; `400` sans cette date ; `404` pour un élément sans réponse de cette sorte ou dont la réponse a une autre date, inconnu, supprimé ou d'un autre utilisateur, une sorte inconnue ou un id mal formé ([détail](#retirer-la-réponse-à-une-demande)) |
| POST | /api/items/{item_id}/analyze | Analyse immédiate, synchrone ([détail](#analyse-immédiate)) : `200` avec l'élément quelle que soit l'issue de la réponse de l'IA ; `409` `private-item`, `link-only-item`, `not-ready`, `already-submitted`, `analysis-busy`, `budget-exceeded` ; `503 analysis-unavailable`. Non idempotente (ci-dessous) |
| POST | /api/items/{item_id}/retry | « Relancer » : remettre un élément `failed`, ou `analyzed` pour sa réanalyse, dans la file de la nuit ([détail](#relancer)) ; `200` avec l'élément ; `409` `private-item`, `not-retryable` |
| PUT | /api/items/{item_id}/share-preview | Ajouter l'aperçu de partage d'une publication Reddit (RG-154, [détail](#aperçu-de-partage)) : le corps est l'image ; `204`, aussi quand l'élément a déjà une image, et rien n'est alors écrit ; `400` `unsupported-image` ; `404` pour un élément inconnu, supprimé ou d'un autre utilisateur ; `409` `private-item`, `link-only-item`, `already-submitted`, `no-share-preview` ; `413` `image-too-large` |
| GET, PUT | /api/item-gestures | Gestes de « À lire » : l'action de chaque côté du balayage d'une carte, `{right, left}` ; le changer en entier : `200` ; `400` ([détail](#gestes-de--à-lire-)) |
| GET | /api/assets/{asset_id} | Récupérer une image, intacte, ou la couverture d'un élément, à son propriétaire seul (voir ci-dessous) |
| GET | /api/review | Éléments analysés depuis la dernière revue, propositions, dates ; en une seule réponse ([détail](#revue)) |
| POST | /api/review/done | Marquer la revue comme faite ; corps `{reviewed_until}`, en-tête facultatif `Completion-Id` ; réponse `200` avec la date enregistrée et `hundred`, la centaine à fêter ou nul (RG-153) ; corps ou nom hors contrat : `400 about:blank` ([détail](#revue)) |
| GET | /api/editions | Éditions des 7 derniers jours, sans leur contenu : jour, fabrication, date de lecture, état de chaque événement ; et `less_proposals`, les propositions « Moins » ([détail](#lire-une-édition)) |
| GET | /api/editions/{date} | Une édition entière, tant qu'elle est gardée ; `404` pour un jour sans édition, `400` pour un jour qui n'est pas une date ([détail](#lire-une-édition)) |
| PUT | /api/editions/{date}/read | Marquer une édition lue, sans corps : `200` avec la date de la première fois et l'état des événements, lus la première fois ; `404` et `400` comme ci-dessus ([détail](#lire-une-édition)) |
| PATCH | /api/editions/{date}/stories/{story_id} | Marquer un événement lu, non lu, écarté ou remis : corps `{made_at, read?, dismissed?}`, `200` avec son état ; `400` ; `404` ([détail](#lire-une-édition)) |
| GET, PUT | /api/news/gestures | Gestes de l'édition : l'action de chaque côté du balayage, `{right, left}` ; le changer en entier : `200` ; `400` ([détail](#lire-une-édition)) |
| GET, POST | /api/follows | Nouvelles suivies, actives et arrêtées, sans leur fil ; suivre un événement d'une édition par sa place : `201`, `200` si l'utilisateur la suit déjà ; `404` ; `409` `ai-refused`, `news-limit` ([détail](#nouvelles-suivies)) |
| GET, PATCH | /api/follows/{follow_id} | Une nouvelle suivie et son fil ; l'arrêter ou la reprendre : `200` ; `404` ; `409 news-limit` ([détail](#nouvelles-suivies)) |
| GET | /api/news | Thèmes suivis, sources avec leur état, catalogue, coût des éditions du mois et leur plafond ; en une seule réponse ([détail](#thèmes-et-sources-de-veille)) |
| POST | /api/news/topics | Suivre un thème proposé, ou en créer un, avec ses sources : `201` ; `400 unknown-feed` ; `409` `already-followed`, `name-taken`, `ai-refused`, `news-limit` ([détail](#thèmes-et-sources-de-veille)) |
| PATCH, DELETE | /api/news/topics/{topic_id} | Changer le nom, les mots ou le poids (`weight`) d'un thème, ou refuser sa proposition « Moins » (`decline_less`) : `200` ; `400 about:blank` ; `409 name-taken`. Ne plus le suivre : `204` ([détail](#thèmes-et-sources-de-veille)) |
| PUT, DELETE | /api/news/topics/{topic_id}/feeds/{feed_id} | Relier une source à un thème, ou l'en détacher : `204`, aussi pour la même demande renvoyée ; relier : `400 about:blank` pour une source d'Actualités, `409` `ai-refused`, `news-limit` ([détail](#thèmes-et-sources-de-veille)) |
| POST | /api/news/feeds/lookup | Chercher le flux d'un site, sans rien écrire : `200` ; `400` `invalid-url`, `address-not-public` ; `409` `no-feed`, `site-unreachable` ([détail](#thèmes-et-sources-de-veille)) |
| POST | /api/news/feeds | Ajouter une source, par l'adresse de son flux ou par sa clé du catalogue : `201` ; les refus de la recherche, plus `400` `unknown-feed`, `unknown-topic` et `409` `already-followed`, `ai-refused`, `news-limit` ([détail](#thèmes-et-sources-de-veille)) |
| PATCH | /api/news/feeds/{feed_id} | Couper une source, la remettre, ou changer son adresse : `200` ; les refus de la recherche, plus `409` `already-followed`, `ai-refused`, `news-limit` ([détail](#thèmes-et-sources-de-veille)) |
| POST | /api/news/feeds/{feed_id}/retry | Réessayer une source, sans corps : `200` si son flux répond ; `400 address-not-public` ; `409` `no-feed`, `site-unreachable` ([détail](#thèmes-et-sources-de-veille)) |
| GET | /api/shopping-list | La liste de courses entière, dans l'ordre d'arrivée des lignes ([détail](#liste-de-courses)) |
| POST | /api/shopping-list/changes | Appliquer 1 à 100 changements à la liste, dans l'ordre, tout ou rien : `200` avec la liste entière ; un changement déjà appliqué est passé ; corps hors contrat : `400 about:blank` ([détail](#liste-de-courses)) |
| GET, POST | /api/categories | Catégories actives et proposées, à plat ; créer une catégorie active : `201` ; `400 unknown-category` ; `409 name-taken` ([détail](#catégories)) |
| PATCH | /api/categories | Ranger les catégories : en déplacer et en ordonner plusieurs d'un coup, tout ou rien : `204`, aussi pour le même rangement renvoyé ; `400` `unknown-category`, `category-loop` ; `409 name-taken` ([détail](#catégories)) |
| PATCH, DELETE | /api/categories/{category_id} | Renommer, déplacer, décrire, recolorer, accepter une proposition : `200` ; `400` `unknown-category`, `category-loop` ; `409 name-taken`. Supprimer une catégorie vide : `204`, aussi pour une catégorie déjà supprimée ou fusionnée et pas encore purgée ; `409 category-not-empty` ([détail](#catégories)) |
| POST | /api/categories/{category_id}/merge | Fusionner une catégorie dans une autre : `200` avec la cible, aussi pour la même fusion renvoyée ; `400` `invalid-merge-target`, `unknown-category` ([détail](#catégories)) |
| GET | /api/content-types | Types de contenu vivants, actifs et proposés, par id, avec le compteur d'éléments de l'utilisateur ([détail](#types-de-contenu)) |
| POST | /api/content-types | Créer un type, actif tout de suite, pour tous les utilisateurs : `201` ; `409 name-taken` ([détail](#types-de-contenu)) |
| PATCH | /api/content-types/{type_key} | Renommer ou décrire un type, ou accepter un type proposé, pour tous les utilisateurs : `200` ; `409 name-taken` ([détail](#types-de-contenu)) |
| DELETE | /api/content-types/{type_key} | Supprimer un type vide sans format à lui, pour tous les utilisateurs : `204`, aussi pour un type déjà supprimé ou fusionné ; `409 type-has-template`, `type-not-empty` ([détail](#types-de-contenu)) |
| POST | /api/content-types/{type_key}/merge | Fusionner un type sans format à lui dans un type vivant, actif ou proposé : `200` avec la cible, aussi pour la même fusion renvoyée ; `400` `invalid-merge-target`, `unknown-content-type` ; `409 type-has-template` ([détail](#types-de-contenu)) |
| GET | /api/tags | Tags vivants de l'utilisateur, par nom, avec compteurs ([détail](#tags)) |
| PATCH | /api/tags/{tag_id} | Renommer un tag : `200` ; `400 invalid-tag` ; `409 name-taken` (RG-74) ([détail](#tags)) |
| POST | /api/tags/{tag_id}/merge | Fusionner un tag dans un autre : `200` avec la cible, aussi pour la même fusion renvoyée ; `400` `invalid-merge-target`, `unknown-tag` ([détail](#tags)) |
| GET | /api/sync | Changements depuis un `sync_token`, pour le cache hors ligne ; `410 sync-expired` pour un jeton ou un curseur dont la borne a plus de 30 jours ou est sous l'horizon de purge, d'une autre époque de la base (autre base, sauvegarde restaurée), en avance sur la base ou d'une version de format inconnue ([ADR-0035](adr/0035-contrat-identifiants-et-synchronisation.md), [synchronisation](#lecture-recherche-et-synchronisation)) |
| GET | /api/export | Export Markdown ([détail](#export-markdown)) : `200` `application/zip` diffusé à mesure qu'il est écrit, sans `Content-Length`, avec `Content-Disposition: attachment; filename="hippo-export-<date de Paris>.zip"` et `Cache-Control: no-store` ; `500` avant le premier octet seulement, connexion interrompue après ; dure tant que le client lit, 2 h au plus, interrompu après 2 min sans octet accepté ; `HEAD` répond les en-têtes sans rien construire |
| GET | /api/stats | Statistiques de l'utilisateur, lues en un seul instantané, sans rien écrire ni rien envoyer à l'IA (E4-11) : éléments vivants par statut de traitement, privés compris (`items_by_status`) ; [file de la nuit](glossary.md#traitement) (`queue_size`), les éléments `extracted`, ni privés ni en lien seul, que le batch sélectionnerait, sans son plafond de 200 (RG-12, RG-32, RG-125) ; échecs (`failed_count`, égal à `items_by_status.failed`, RG-35) ; [dépense du mois](#tokens-et-coût) (`month_cost_usd`, RG-82) ; budget (`monthly_budget_usd`) et `budget_reached`, par la même comparaison `>=` que les gardes, donc vrai d'emblée pour un budget de 0 (RG-81) |
| GET | /healthz | État du service, sans authentification |

**Élément répondu** (E3-02, change `apply-batch-results`, novembre 2026 ; étendu par E4-02 et E4-09, change `read-api`, 30 novembre 2026) — l'`Item` que renvoient les opérations qui en répondent un, `createItem` (doublon, capture rejouée), `updateItem`, `updateReadingProgress` (E4-04), `getItem`, `syncChanges` (`SyncPage.items`), `analyzeItem` et `retryItem` (E3-06, E3-07), porte la clé du type de contenu, l'id de la catégorie principale, ceux des catégories secondaires et des tags non supprimés par ordre croissant et la fiche d'un élément analysé ; avant l'analyse, `content_type` et `category_id` sont `null`, `secondary_category_ids` et `tag_ids` valent `[]` et le membre `fiche` est absent. `last_error` est `null` ou un **code d'échec** du schéma `AnalysisError` : `invalid_response` (réponse invalide, RG-35), `request_errored` (requête en erreur chez le service, RG-35), `too_long` (fiche trop longue, RG-36), `storage_failed` (réponse valide que la base a refusé d'écrire, RG-35). Une fiche enregistrée qui ne se décode pas, ou un code hors de cette liste, répond `500` sans rien citer de la fiche, y compris pour la page de synchronisation qui porte l'élément : le log `handler failed` nomme l'élément, et la synchronisation reprend une fois la fiche réparée. `analysis_cost_micro_usd` est le [coût de l'élément](#tokens-et-coût), un nombre entier de millionièmes de dollar, ou `null` quand rien n'a été compté (RG-105, change `analysis-cost`) ; ni `ItemSummary`, ni l'export, ni la recherche ne le portent. `reel_sources` dit à partir de quoi la fiche d'un reel a été écrite (RG-106, change `reel-voice`) : `caption` (légende lue, mode `full`), `voice` (issue de l'écoute), `in_fiche` (voix lue, puis fiche écrite) et `transcript` ; `null` pour un élément jamais écouté. `ItemSummary` ne le porte pas. `related` porte ses liens (RG-144, change `related-items`), `[]` sans aucun : `item_id` l'autre élément, `relation` (`completed_by` quand l'autre a été capturé après, `completes` avant) et `adds`, la phrase ; l'autre élément capturé en dernier d'abord. Le titre de l'autre n'y est pas : l'appli l'a dans sa copie. Ni `ItemSummary` ni la recherche ne les portent. `web_supplement` porte son complément web (RG-143, change `web-supplement`), `null` sans aucun : `searched_at`, puis les phrases dans leur ordre, chacune avec ses pages (`site`, `url`). `ItemSummary` ne le porte pas ; ni la question, ni le modèle, ni une recherche en attente ne sont répondus. `note_left_out` et `note_added` sont ce que la note de capture a fait laisser de côté et ce qu'elle ajoute (RG-155, change `capture-note`), `null` sans rien ; ni `ItemSummary` ni la recherche ne les portent. `requests` porte ce que la note demande de chercher ou de comparer (RG-158, même change), une demande au plus de chaque sorte, `web` d'abord, `[]` sans aucune : `kind`, `state`, `state_at`, `asked` (nul quand la note ne demande plus rien) et `answer`, nul sans réponse : sa propre question, sa date, puis les phrases avec leurs pages, ou par fiche comparée son `item_id` et ses lignes. Le titre de l'autre n'y est pas, comme pour `related`. Une réponse retirée n'est pas répondue. `ItemSummary` ne le porte pas. `title` est le titre affiché ; `given_title`, celui de Hippo, `null` tant que l'utilisateur n'a pas le sien (RG-163, change `item-title`). `passages` porte ce que l'utilisateur a fait aux passages de la fiche (RG-164, change `fiche-passages`), dans l'ordre de la dernière écriture de chacun, `[]` sans aucun ; `fiche` reste celle de Hippo, et l'appli pose les passages dessus. Ni `ItemSummary` ni la recherche ne les portent.

**Analyse immédiate et « Relancer »** (E3-06, E3-07, change `analyze-and-retry`, novembre 2026) — comportement : [Analyse immédiate](#analyse-immédiate), [Relancer](#relancer).

- `analyzeItem` attend la réponse de l'IA : jusqu'à quelques minutes. Le serveur lui accorde 7 minutes (`analysisTimeout`, pour les 6 min 15 s de l'analyse) pour ses délais de lecture et d'écriture, au lieu des 60 s des autres routes : passé le délai de lecture, `net/http` annulerait le contexte de la requête pendant l'appel.
- **Non idempotente** : chaque appel peut être facturé. Un client ne la rejoue jamais de lui-même : après un délai ou une connexion perdue, l'appel a pu continuer et écrire son résultat ; le client relit l'élément à la place.
- Trois types d'erreur ([catalogue du contrat](../api/openapi.yaml)) : `analysis-busy` (`409`, une autre analyse tourne), `analysis-unavailable` (`503`, aucune réponse utilisable ne peut venir du service d'IA : rien n'est écrit, aucune tentative), `not-retryable` (`409`, seul un élément en échec ou analysé peut être relancé). `not-failed` est retiré : il n'a jamais été servi, la route répondait `501`. `private-item` cite aussi RG-14 : un élément privé n'est ni envoyé ni réanalysé.
- `link-only-item` (`409`, E8-04) : un élément en lien seul n'est jamais envoyé à l'IA (RG-125). Vérifié juste après `private-item` : ces deux refus disent « jamais », les autres « pas maintenant ».
- Le `detail` de ces refus est en français, affiché tel quel par l'appli ; celui d'`analysis-busy` dit que l'attente peut durer quelques minutes. Aucun en-tête `Retry-After`.

**Capture d'une image** (E2-04) — `POST /api/items` en `multipart/form-data` :

- Champs : `image` (le fichier, obligatoire), `user_note`, `is_private` (exactement `true` ou `false`), `client_id`, `source`, dans n'importe quel ordre. Les champs texte suivent les règles de la capture JSON (RG-08, RG-09). Un champ non déclaré ou répété, un second fichier, un `image` absent ou une valeur mal formée répondent `400 about:blank`.
- Format : JPEG, PNG, HEIC ou WebP, reconnu au contenu du fichier ; le type et le nom de fichier déclarés par le client sont ignorés. Sinon `400 unsupported-image` (RG-02).
- Taille : 20 Mo au plus, soit 20 × 1024 × 1024 octets ; au-delà, `413 image-too-large`. Le corps entier est borné à 21 Mio (`413 about:blank`), chaque champ texte à 1 Mio.
- L'envoi dispose de 5 minutes, au lieu des 60 s du serveur, pour qu'une image de 20 Mo passe sur un réseau mobile lent.
- Rien n'est stocké en cas de refus. Une capture rejouée répond `200` avec l'élément et son image existante, sans nouveau fichier (RG-08) ; une image n'est jamais un doublon (RG-04). Rejouée après la suppression de son élément, elle crée un nouvel élément et stocke l'image à nouveau (`201`).
- L'ordre exact des vérifications est dans le contrat.

**Lecture d'une image** — `GET /api/assets/{asset_id}` renvoie le fichier tel que capturé, métadonnées comprises, avec son `Content-Type` enregistré et `Cache-Control: private, max-age=31536000, immutable`. Elle sert aussi la couverture d'un élément, lien ou image capturée (RG-147), par son identifiant : la petite copie JPEG faite par Hippo, avec le même en-tête de cache. Une image d'un autre utilisateur ou inconnue répond `404`, avec `Cache-Control: no-store` : l'iPhone rejouerait un `404` gardé même une fois l'image là. Toutes les réponses portent `X-Content-Type-Options: nosniff`.

### Modifier un élément

E4-03, change `edit-and-delete` (2 décembre 2026) ; remplace l'application du seul `is_private` d'E2-07 (change `mark-private`, 5 novembre 2026). Les règles vivent dans `internal/editing` et `store.EditItem` ; les réponses exactes, dans le contrat (`updateItem`).

- **Tout ou rien** : tous les membres d'`ItemPatch` du corps sont appliqués dans une seule transaction ; un membre refusé n'en applique aucun. Un membre absent ne change rien. `null` efface `category_id` (retour dans À trier), `annotations` et `user_note`, et remet le titre de Hippo pour `title` ; pour `is_private`, `is_pinned`, `content_type`, `secondary_category_ids`, `tags` et `user_note_bases`, il répond `400 about:blank`, comme `{}`.
- **Une écriture au plus** : `updated_at` et `change_seq` de l'élément avancent une fois, même quand seuls ses tags changent ([conventions du backend](dev/conventions-backend.md#stockage-sqlite)) ; un tag créé prend sa propre séquence. Un corps qui ne change rien n'écrit rien et répond l'élément tel quel.
- **Correction manuelle** : `content_type`, `category`, `tags` ou `title` n'entre dans `user_edited` que sur un vrai changement de valeur, une seule fois (RG-60). Seul `title` en sort, quand le titre de Hippo est remis.
- **Titre** (RG-163, change `item-title`, 28 décembre 2026, [ADR-0060](adr/0060-ecrire-par-dessus-l-ia.md)) : pour tout élément non supprimé, quels que soient sa forme, son statut et sa confidentialité. Chaque suite d'espaces ou de retours à la ligne devient une espace, les bords sont rognés ; vide, ou de plus de 1 000 caractères, il répond `400 about:blank`.
  - **Un autre titre** devient `title`, et `given_title` garde celui de Hippo, le même après plusieurs changements.
  - **`null`, ou le titre de Hippo**, le remet : `title` reprend `given_title`, qui redevient nul. Sans titre de l'utilisateur, `null` ne change rien, et le titre actuel renvoyé non plus.
  - Les titres se comparent mot pour mot, quel que soit le nombre d'espaces entre eux : celui de Hippo peut en contenir plusieurs de suite.
  - `title`, `given_title` et `user_edited` s'écrivent dans la même transaction. Avec une note dans le même corps, la note d'abord.
  - **Hippo n'écrit que son titre** : l'extraction, une analyse et une note modifiée l'écrivent dans `given_title` quand l'utilisateur a le sien, dans `title` sinon (`setHippoTitle`). Tout ce qui part à l'IA ou sur internet lit `hippoTitle` ([conventions du backend](dev/conventions-backend.md#stockage-sqlite)).
- **Passages de la fiche** (RG-164, change `fiche-passages`, 28 décembre 2026, [ADR-0062](adr/0062-passages-poses-a-la-lecture.md)) : pour tout élément non supprimé, quels que soient son statut et sa confidentialité. `passage` est une chose faite à un passage, écrite en entier ; `removed_passage`, l'`id` de celle à enlever, ce qui remet le texte de Hippo. Dans un même corps, `removed_passage` d'abord.
  - **La fiche ne change pas** : `items.passages` garde les changements, et la fiche montrée se calcule (`fiche.Show`, `internal/fiche`). Un changement a sa place tant que `analyzed_at` est celui de l'élément et que le texte de Hippo est au même `path`, ou à défaut ailleurs dans la même liste. Sinon il se lit sous « Noté par toi » (RG-165). De deux modifications d'un même endroit, la dernière écrite a la place. Les règles sont dans les cas partagés avec l'appli, `backend/internal/fiche/testdata/passages.json`.
  - **Ce qui est refusé**, `400 about:blank` : un `id` qui n'est pas un ULID, un `path` d'une autre forme, une date hors des années 0 à 9999 une fois en UTC, un `text` vide une fois rogné ou de plus de 10 000 caractères, une `quantity` de plus de 200 caractères une fois sur une ligne, `hippo_text` ou `hippo_quantity` de plus de 50 000, une quantité hors d'un ingrédient, un `removed` avec des mots, un 501e passage. Une `quantity` vide vaut `null`.
  - **Aucun mot n'est refusé pour sa place** : écrit sur une fiche remplacée entre-temps, sur un passage que ce serveur ne connaît pas ou sur un élément sans fiche, il est gardé. Un `removed` d'une autre analyse que celle de l'élément est accepté et n'est pas gardé.
  - **Un `id`, un changement** : le même `id` remplace, et passe en dernier. Le même corps envoyé deux fois ne change rien ; un `removed_passage` inconnu non plus. Un `changed` qui redit le texte de Hippo enlève le changement.
  - **Rien d'autre ne bouge** : ni `user_edited`, ni la lecture, ni le statut, ni la date de revue. Seuls `updated_at` et `change_seq` avancent.
  - **Une analyse** garde les mots et laisse tomber les `removed` ; une **seconde passe**, qui garde `analyzed_at`, garde tout, chacun retrouvant sa place par son texte (RG-39, RG-165). Les deux recalculent `shown_text` dans leur transaction. **Rien n'en part** à l'IA ni sur internet, public ou privé (RG-12) : les envois lisent `fiche_json` et `search_text`.
- **Tags** : donnés par nom, normalisés comme ceux de l'IA (`naming.Tag`), doublons fusionnés, noms inconnus créés ; 0 à 5 après normalisation, `[]` les retire tous (RG-58). Un nom encore invalide répond `400 invalid-tag` ; plus de 5 tags distincts, `400 too-many-tags` ; rien n'est créé.
- **Catégories** (RG-50, change `secondary-categories`) : `category_id` donne la principale, `secondary_category_ids` remplace les secondaires par un ensemble (ordre et doublons sans effet, la principale en est retirée). Le membre absent garde ce que l'élément avait : changer la principale garde les secondaires, sauf celle qui devient principale, et l'ancienne principale n'y entre pas d'elle-même. `category_id` nul retire l'élément de toutes ; des secondaires pour un élément qui reste sans principale répondent `400 no-main-category`. Principale et secondaires sont une seule valeur, le champ `category` de `user_edited` (RG-60). Un identifiant nul ou inférieur à 1, ou plus de 50 identifiants par corps, répond `400 about:blank` ; 50 est une borne technique et non une règle.
- **Catégorie et type** : un `proposed` peut être choisi sans être accepté (RG-73). Une catégorie inconnue, supprimée ou d'un autre utilisateur répond `400 unknown-category` ; un type inconnu ou supprimé, `400 unknown-content-type`. Changer le type garde la fiche et son format, sans réanalyse (RG-63).
- **Note et annotations** : nettoyées comme une capture, vides effacées (RG-09, RG-78). Le texte d'une note ne se vide pas : `400 empty-note` (RG-02). Avant la première analyse, le titre provisoire suit la note (RG-26), sans toucher à celui de l'utilisateur (RG-163). Une note qui change vide `note_added` dans la même écriture si elle ne le dit plus, avec le contrôle d'une [réponse](#écriture-dune-réponse-valide), ou si le changement en retire un mot ou un nombre qu'elle disait, ou ajoute ou retire une négation (« pas », « non », « jamais », « plus », « rien », « aucun ») (`factcheck.StillSays`, RG-155, change `capture-note`) ; `note_left_out` reste, vrai de cette fiche jusqu'à la prochaine analyse. Partager de nouveau le lien ajoute à la note : rien n'est vidé. Rien n'est réanalysé.
- **La note d'où part le changement** (`user_note_bases`, change `capture-note`) : `PATCH` écrit la note entière, et une entrée ajoutée entre-temps par un nouveau partage (RG-04) serait perdue sans un mot. Le corps donne donc les notes dont `user_note` a pu partir, 1 à 20, `null` pour aucune : plusieurs quand l'appli ne sait pas lequel de ses changements est arrivé. Chacune est nettoyée comme la note. La base retenue (`capture.RebaseNote`) est la plus longue que la note enregistrée égale, ou qu'elle prolonge par des entrées datées ; à défaut aucune note si la liste contient `null`. Ce qui a été partagé depuis est gardé après la nouvelle note, daté du jour du changement si c'était la première note. Une note qui ne vient d'aucune base a été changée ailleurs : une nouvelle note la remplace, un effacement la laisse, car l'utilisateur ne l'a pas vue. Le même corps envoyé deux fois ne s'applique qu'une. La note est relue dans la transaction qui l'écrit. Sans `user_note`, liste vide ou de plus de 20 : `400 about:blank`. Sans `user_note_bases`, la note est remplacée.
- **Privé** : `is_private` ne change jamais le statut de traitement ; rendre un élément privé annule sa réanalyse en file (RG-14) et retire ses liens, des deux côtés, dans la même écriture (RG-144, `madePrivate`) ; le rendre public ne les ramène pas. La même écriture annule les demandes de sa note qui attendent, garde leurs réponses, et retire sa fiche des comparaisons des autres éléments (RG-158).
- Log `edit item` en debug : l'id de l'élément et le nom des membres reçus, jamais leur valeur.

### Retirer un lien

E9-11, change `related-items` (22 décembre 2026) ; RG-144. La règle vit dans `store.RemoveRelation`, appelée par `editing.RemoveRelation` ; les réponses exactes, dans le contrat (`removeRelatedItem`).

- **Pour de bon** : la paire passe à `removed` et sa phrase est effacée ; elle n'est plus jamais comparée ni liée, même après une nouvelle analyse. Les deux éléments reviennent à la synchronisation suivante, sans le lien ; rien d'autre d'eux ne change.
- **Lien défait entre-temps** : l'iPhone montre un lien jusqu'à sa synchronisation suivante, même si une nouvelle analyse ou le passage en privé l'a déjà défait. Le retirer passe quand même la paire de `none` à `removed` et répond `204` ; aucun élément ne revient à la synchronisation, aucun des deux ne portait plus le lien.
- **Rejouable** : un lien déjà retiré répond `204` sans rien écrire. Deux éléments jamais comparés répondent `404`, comme un élément d'un autre utilisateur (RG-90).
- Log `remove link` en debug : les deux identifiants, jamais la phrase.

### Retirer le complément web

E9-12, change `web-supplement` (23 décembre 2026) ; RG-143. La règle vit dans `store.RemoveWebSupplement`, appelée par `editing.RemoveWebSupplement` ; les réponses exactes, dans le contrat (`removeWebSupplement`).

- **Pour de bon, en entier** : les phrases, leurs pages, la date, le modèle et la version des consignes sont effacés, et `web_removed` passe à 1 : l'élément n'est plus jamais cherché, même après une nouvelle analyse. L'index de recherche perd ces phrases dans la même transaction, et l'élément revient à la synchronisation suivante sans son complément ; la fiche, l'état de lecture et `analyzed_at` ne changent pas.
- **Privé compris** : un élément devenu privé garde son complément, et peut le perdre comme un autre.
- **Rejouable** : un complément déjà retiré répond `204` sans rien écrire. Un élément qui n'en a jamais eu répond `404`, comme un élément d'un autre utilisateur (RG-90).
- Ce que ses recherches ont coûté reste dans la dépense du mois et dans le coût de l'élément.
- Log `remove web supplement` en debug : l'identifiant de l'élément, jamais une phrase ni une adresse.

### Retirer la réponse à une demande

E7-06, change `capture-note` ; RG-158. La règle vit dans `store.RemoveRequestAnswer`, appelée par `editing.RemoveRequestAnswer` ; les réponses exactes, dans le contrat (`removeRequestAnswer`).

- **La réponse que l'utilisateur a vue** : `answered_at` est la date de la réponse affichée, comparée comme un instant, pas comme un texte. Si une autre réponse est arrivée entre-temps, l'appel répond `404` et elle reste.
- **La réponse d'une sorte, en entier** : les phrases et leurs pages, ou les fiches comparées, avec la question, la date, le modèle et la version. L'index de recherche perd ces phrases dans la même transaction, celles du complément web restent, et l'élément revient à la synchronisation suivante. Ni la fiche, ni le complément web, ni les liens, ni l'état de lecture ne changent.
- **Tant que la note demande avec le même passage**, la ligne reste, `removed`, sans rien de la réponse : aucune analyse ne redemande. Une demande qui attend pour ce même passage est annulée. Une demande qui attend pour un autre passage reste. Quand la note ne demande plus rien, la ligne part.
- **Privé compris** : un élément privé garde ses réponses, et peut les perdre comme un autre. Une demande refaite avec le même passage, annulée par le passage en privé, redevient celle de sa réponse : la retirer vaut encore une fois l'élément public.
- **Rejouable** : une réponse déjà retirée répond `204` sans rien écrire, tant que la note demande avec le même passage. Une demande sans réponse répond `404`, comme un élément d'un autre utilisateur (RG-90) ; c'est aussi la réponse à un second envoi quand une demande attend pour un autre passage, ou que la note ne demandait plus rien.
- Ce que la recherche ou la comparaison a coûté reste dans la dépense du mois et dans le coût de l'élément.
- Log `remove request answer` en debug : l'identifiant de l'élément, jamais un texte.

### Position de lecture

E4-04, change `edit-and-delete` (2 décembre 2026). Les règles vivent dans `editing.NextReading` (seuils et statuts forcés : [RG-75](metier.md#lecture-et-organisation)) ; `store.UpdateReading` relit l'état de lecture dans sa transaction et l'écrit ; les réponses exactes, dans le contrat (`updateReadingProgress`).

- **Une écriture seulement si l'état change** : statut, position, `read_at` et `read_progress_at` sont comparés après la règle ; un changement avance `updated_at` et `change_seq`, une même valeur n'écrit rien. `{"read_progress": 0}` sur un élément « À lire » à 0 écrit donc : son statut passe à `in_progress`.
- **Date de dernière lecture** (`read_progress_at`) : maintenant quand la position ou le statut change ; nulle après « Non lu » forcé ; gardée sinon. Seule cette route l'écrit : ni `PATCH`, ni une réanalyse ne la touchent ; la suppression l'efface avec le contenu.
- **Rien d'autre ne change** : statut de traitement, fiche, privé, `user_edited` ; un élément privé se lit comme un autre (RG-11, RG-61). Rien n'est mis en file d'analyse.
- Un élément inconnu, supprimé ou d'un autre utilisateur répond `404` (RG-90).
- Log `update reading` en debug : l'id de l'élément et le nom des membres reçus, jamais la position.

### Gestes de « À lire »

E9-07, change `reading-gestures` (19 décembre 2026). Le stockage est `store.ItemGestures` et `store.SetItemGestures`, sans service : aucune règle au-delà des valeurs par défaut et du `CHECK` de la table ; les réponses exactes, dans le contrat (`getItemGestures`, `setItemGestures`).

- **Le réglage** (`GET`, `PUT /api/item-gestures`, `{right, left}`) : l'action de chaque côté du balayage d'une carte du bloc « À lire », parmi `read`, `pin`, `annotate`, `correct`, `none` ; `read` et `pin` pour qui ne l'a jamais changé (RG-137). Le `PUT` remplace les deux côtés, en une requête (`INSERT … ON CONFLICT`) ; la même action peut être des deux côtés. Un côté manquant, nul, une action inconnue (`keep`, une action de l'édition, en est une) ou un membre de plus : `400 about:blank`, rien d'écrit. Les deux réponses portent `Cache-Control: no-store`.
- **À part** : un réglage par utilisateur, pour tous ses iPhone, à part de `/api/sync` et des [gestes de l'édition](#lire-une-édition) ; changer l'un laisse l'autre tel quel. La route est à la racine de `/api`, et non sous `/api/items/`, pour que `gestures` ne soit jamais lu comme un `item_id` : un serveur plus ancien la répond `404` comme toute route inconnue.
- Rien n'est envoyé à l'IA ; les handlers ne loguent que leur statut.

### Supprimer un élément

E4-05, change `edit-and-delete` (2 décembre 2026) ; RG-79. Les règles vivent dans `editing.Delete` et `store.DeleteItem` ; les réponses exactes, dans le contrat (`deleteItem`).

- **Une transaction** : la ligne devient une [marque de suppression](#modèle-de-données) (contenu vidé, `deleted_at`, `updated_at`, nouveau `change_seq`), puis ses lignes `item_tags`, `item_categories`, `item_subjects`, `assets`, `item_covers`, `extraction_attempts` et `capture_ids`, et ses paires de `related_items`, sont supprimées. Les éléments auxquels il était lié reviennent à la synchronisation suivante, sans le lien (RG-144) ; ce que ses comparaisons ont coûté reste dans la dépense du mois. Son complément web est effacé dans la même écriture, et ce que ses recherches ont coûté reste aussi dans la dépense du mois (RG-143). Les demandes de sa note et leurs réponses partent aussi, et ce que sa fiche disait dans les comparaisons d'autres éléments, qui reviennent à la synchronisation suivante (RG-158, `dropRequests`). L'index de recherche perd la ligne de l'élément dans la même transaction.
- **Puis les fichiers** : `editing.Delete` retire chaque image et la couverture après la validation, par l'interface `AssetRemover` (`*assetfs.Dir`, passé par `httpapi` à chaque appel). Un fichier qui ne peut pas être retiré ne fait pas échouer la suppression : la réponse reste `204`, et le fichier est retiré au démarrage suivant ([ordre et rattrapage](dev/conventions-backend.md#fichiers-des-images)).
- **Rejouable** : un élément déjà supprimé et pas encore purgé répond `204` sans rien écrire, pour la file hors ligne de l'appli. Inconnu, purgé ou d'un autre utilisateur : `404` (RG-90).
- **À tout statut** : un élément en file, soumis dans le batch de la nuit ou en analyse immédiate se supprime. Un élément supprimé avant l'envoi de son batch en est retiré ([soumission et envoi](#envoi-du-batch-de-la-nuit)) ; un résultat qui revient pour lui n'écrit rien (compteur `deleted` du suivi).
- **Après** : `GET`, `PATCH` et `PUT /progress` répondent `404` ; la synchronisation incrémentale répond la marque de suppression jusqu'à la purge. La même URL ou le même `client_id` crée un nouvel élément (RG-04, RG-08).
- **Logs**, des identifiants et des nombres seulement : `delete item` en info (`item_id`, `assets`, `files_not_removed`) ; `delete item: file not removed` en avertissement (`item_id`, `asset_id`, `error`, qui ne nomme aucun fichier) ; un élément déjà supprimé, en debug seulement.

**Purge des marques de suppression** — `store.PurgeTombstones`, appelée par `cmd/hippo` au démarrage (après les migrations, avant que le serveur écoute) et juste avant chaque sauvegarde de nuit (`backupOptions.BeforeRun`) ; jamais par `hippo backup`.

- Supprime pour de bon, en une transaction, ce qui a plus de 30 jours (`store.TombstoneRetention`), dans cet ordre : les lignes rattachées aux éléments purgés, les **anciens noms** des tags (`tag_former_names`, d'après `recorded_at`, E4-08), les éléments, puis les tags, les catégories et les types de contenu. Une marque encore référencée par une autre ligne est gardée pour une purge suivante : tag encore attaché à un élément, cible d'un tag fusionné ou d'un ancien nom ; catégorie parente d'une sous-catégorie ou cible d'une catégorie fusionnée ; catégorie ou type d'un élément ; cible d'un type fusionné. Les étapes des tags, des catégories et des types sont rejouées jusqu'à ne plus rien supprimer : une chaîne de fusions part donc de la première à la dernière marque, même quand l'horloge a reculé entre deux fusions. L'identifiant d'une ligne purgée peut resservir : une redirection ou un ancien nom ne doit jamais mener à une autre ligne.
- Relève l'**horizon de purge** (`sync_sequence.purged_through`) au plus grand `change_seq` purgé, sans avancer la séquence : une purge n'écrit aucune ligne synchronisée. Un ancien nom n'est pas une marque de suppression et ne relève pas l'horizon. Quand des éléments partent, `optimize` réécrit l'index de recherche sans leurs mots. Rien à purger : rien n'est écrit.
- Log `purge tombstones` en info, avec le nombre par table (`items`, `categories`, `content_types`, `tags`, `former_tag_names`) et `purged_through` ; en erreur avec `error` en cas d'échec, qui n'arrête ni le démarrage ni la sauvegarde.

**Fichiers orphelins** — au démarrage seulement, après la purge et avant que le serveur accepte une capture, `cmd/hippo` retire les fichiers d'images qu'aucune ligne `assets` ni `item_covers` ne référence : un crash pendant une capture ou une couverture, ou un fichier qui n'a pas pu être retiré à une suppression. Gardes et logs : [conventions du backend](dev/conventions-backend.md#fichiers-des-images).

### Revue

E4-06, change `morning-review` (3 décembre 2026) ; RG-70, RG-71, RG-73. Les règles des dates vivent dans `internal/review`, la lecture dans `store.ReadReview` ; les réponses exactes, dans le contrat (`getReview`, `completeReview`). Rien de ces routes n'atteint l'IA (RG-12).

**Lire la revue** (`GET /api/review`) :

- **Éléments** : tous les éléments non supprimés de l'utilisateur dont `analyzed_at` est postérieur à la **date de revue** (`last_review_at`), tous les éléments analysés avant une première revue ; la dernière analyse d'abord (`analyzed_at`, puis `id`), quel que soit leur statut : en attente d'une réanalyse ou en échec de réanalyse compris (RG-35). Un élément privé qui a gardé son résultat y figure (RG-13, RG-14). Chacun est l'`ItemSummary` de la liste : la revue ne lit ni fiche, ni note, ni annotations, ni image, donc une fiche illisible ne la fait pas échouer.
- **Propositions** : toutes les catégories proposées de l'utilisateur et tous les types de contenu proposés, non supprimés, quelle que soit leur date (RG-73), dans l'ordre de leur création, comme les répond la [synchronisation](#lecture-recherche-et-synchronisation) ; un type proposé pour un autre utilisateur y est, avec sa raison ([limite de la V1](#modèle-de-données)).
- **Dates** : `last_review_at`, nulle avant toute revue ; `reviewed_until`, la **borne de la revue** : la plus tardive du plus grand `analyzed_at` listé et de la date de revue, nulle quand ni l'une ni l'autre n'existe. C'est la valeur à renvoyer pour terminer cette revue. Les dates d'analyse d'un utilisateur [croissent strictement](#écriture-dune-réponse-valide) : un élément analysé après la lecture est postérieur à cette borne.
- **Un seul instantané** : éléments, propositions, compteurs et dates se lisent dans une même transaction en lecture seule, en une requête par table (les tags par 100 éléments).
- **Terminer** (`POST /api/review/done`, corps `{reviewed_until}`) : `review.NextReviewDate` met la date reçue en UTC, la tronque à la milliseconde comme les dates d'analyse, la ramène à l'heure du serveur si elle la dépasse, puis garde la plus tardive d'elle et de la date enregistrée. `store.UpdateLastReview` lit et écrit dans une même transaction : deux envois simultanés gardent la plus tardive. La réponse est la date **enregistrée**, qui peut différer de la date envoyée. Une date plus ancienne, ou la même renvoyée, ne change rien ; une horloge remise en arrière ne fait pas reculer la date. Des éléments analysés pendant que l'horloge avançait trop ont une date future : la fin de revue étant ramenée à l'heure du serveur, ils reviennent à chaque revue jusqu'à ce que l'horloge les rattrape (visible, jamais perdus).
- **La centaine à fêter** (RG-153, change `hundredth-item`, 27 décembre 2026) : `hundred`, dans la réponse de « Terminer », est la **centaine** atteinte par les éléments rangés (non supprimés, avec une catégorie, privés compris) quand elle dépasse la dernière fêtée, sinon nul ; plusieurs d'un coup, la plus haute seulement. La règle est `review.nextCelebration` ; `store.UpdateLastReview` compte les éléments et enregistre la centaine dans la transaction qui écrit la date : les deux, ou rien. Une date déjà enregistrée n'empêche pas de fêter.
  - **À une seule fin de revue** : l'appli nomme chaque envoi par l'en-tête `Completion-Id`, un ULID. La centaine est gardée avec ce nom ; le même nom renvoyé reçoit la même centaine (une réponse perdue n'est pas une centaine perdue), un autre reçoit nul. Deux iPhone qui terminent ensemble : un seul la reçoit.
  - **Sans nom** (une appli plus ancienne) : la revue se termine comme avant, `hundred` est nul, rien n'est compté ni enregistré, et la centaine attend la prochaine fin de revue nommée. C'est un en-tête, et non un membre du corps, parce qu'un serveur plus ancien refuserait un membre qu'il ne connaît pas ; il ignore un en-tête.
  - **Une ligne illisible** de `settings` ne bloque pas la revue : la centaine atteinte est enregistrée sans être répondue, et la suivante se fête.
  - Seule la centaine sort du NAS : rien ne part à l'IA (RG-12), et ni elle ni le nom ne sont logués.
- **Refus** (`400 about:blank`, rien n'est enregistré) : un corps hors contrat (absent, `{}`, `null`, membre non déclaré), un `Completion-Id` qui n'est pas un seul ULID (vide ou en double compris), la date zéro (`0001-01-01T00:00:00Z`, ce que donne aussi un membre absent) et une année hors de 1 à 9999 une fois en UTC, qu'une date au format de la base ne saurait pas relire. Une date postérieure à l'heure du serveur n'est pas refusée : une horloge remise en arrière entre la lecture et la fin refuserait une valeur légitime.
- **Rien d'autre ne change** : ni élément, ni proposition, ni séquence de modification (RG-73). Rien n'est logué de la date ni du corps.
- **Sans pagination** : 200 éléments au plus par nuit (RG-32), environ 0,5 Ko chacun dans la réponse (1 Mo pour 2 000), et la revue se termine d'un bloc (RG-71).

### Lire une édition

E8-03, change `news-today` (16 décembre 2026) ; RG-122 à RG-124. `edition.Reader` lit et marque, le store fait les requêtes ; les réponses exactes sont dans le contrat (`listEditions`, `getEdition`, `markEditionRead`). Ces routes répondent aussi quand la veille est coupée (`NEWS_ENABLED=false`) : ce qui est gardé reste lisible. Rien de ces routes n'atteint l'IA.

- **Liste** (`GET /api/editions`) : les éditions d'aujourd'hui et des six jours précédents, à la date de Paris, la plus récente d'abord. Un jour sans édition n'est pas comblé. Sans pagination : 7 au plus.
- **Une édition** (`GET /api/editions/{date}`) : toute édition encore gardée, même sortie de la liste, lue dans un seul instantané. Les Actualités et Ta veille sont à part, chacune dans son ordre. Le serveur décide de ce qui s'affiche :
  - le titre d'un événement, ou celui de son premier article quand il n'en a pas ;
  - le nom que le thème suivi avait ce matin-là (`topic_name`), nul quand l'édition n'en a pas gardé ;
  - le temps de lecture des titres et des phrases, à la vitesse de RG-25, arrondi à la minute supérieure, nul sans événement ;
  - `sources_failed`, la valeur d'`unread` ;
  - `link_only` sur chaque article : l'IA ne peut pas le lire (E8-04, RG-112, RG-121) ;
  - `general_close` et `tech_close` (E8-09, change `dismiss-learns`, RG-140) : les [proches d'un écart](#les-écarts-qui-pèsent) de chaque section, dans leur ordre, 10 au plus, vides pour une édition qui n'en a pas. Chacun a ses articles et `dismissed`, l'écarté auquel il ressemble (`date`, `made_at`, `story_id`, `title` affiché), lu par la clé dans son édition ; nul quand cet écarté est effacé. Ni titre propre, ni phrase, ni état : ils ne sont ni dans `story_states` ni dans le temps de lecture. « Remettre » l'écarté est la marque ordinaire, `dismissed: false` avec le jour et le `made_at` qu'il nomme.
- **Propositions « Moins »** (`less_proposals` de la liste, E8-09, RG-141) : les thèmes pour lesquels Hippo propose moins de place, calculés à chaque liste ([règle](#les-écarts-qui-pèsent)) : `topic_id`, `name` (son nom actuel) et `dismissed` (le nombre d'écartés comptés), le plus écarté d'abord, puis par nom ; vide sans proposition. Un refus se fait par `PATCH /api/news/topics/{topic_id}` (`decline_less`). Elles ne font pas partie d'une édition : une édition ne change toujours que par `read_at` et `story_states`.
- **Marquer lue** (`PUT /api/editions/{date}/read`) : à l'heure du serveur. Renvoyée, ou envoyée par un autre iPhone, la marque garde la première date. La première fois seulement, tous les événements non lus de l'édition deviennent lus, dans la même écriture ; un événement écarté le reste, et un événement remis non lu après coup le reste aussi. Toute édition encore gardée peut être marquée. Rien d'autre ne change, pas même la date de revue (RG-71). Aucune route n'enlève la marque.
- **Refus** (`about:blank`) : `404` pour un jour sans édition, une édition supprimée ou celle d'un autre utilisateur (RG-90) ; `400` pour un jour qui n'est pas une date.
- **Aucun cache** : les réponses `200` des éditions, des marques d'événement et des gestes portent `Cache-Control: no-store`, pour qu'aucun cache ne garde une édition supprimée (RG-124).

**L'état des événements** (E8-07, change `edition-redesign`, 18 décembre 2026 ; RG-122, RG-123, RG-133, RG-134). Les réponses exactes sont dans le contrat (`markEditionStory`, `getEditionGestures`, `setEditionGestures`) ; `edition.Reader` les passe au store, les handlers vérifient la forme du corps.

- **Nom d'un événement** : son `id` (`edition_stories.id`), dans chaque événement de `getEdition`, avec le jour et le `made_at` de l'édition. Une édition refaite après le retour d'une sauvegarde a d'autres événements : une marque qui nomme l'ancienne répond `404`.
- **`story_states`** : dans la liste, une édition et la réponse de « J'ai terminé », tous les événements de l'édition dans son ordre (`followed`, `general`, puis `tech`), chacun avec `id`, `read` et `dismissed`, sans rien de ce qu'ils racontent. L'autre iPhone apprend une marque par la liste qu'il demande déjà après chaque synchronisation : une édition ne change que par `read_at` et `story_states`.
- **Marquer un événement** (`PATCH /api/editions/{date}/stories/{story_id}`, corps `{made_at, read?, dismissed?}`) : une seule requête SQL, filtrée par l'utilisateur, l'`id`, le jour et le `made_at` de l'édition. Seuls les champs envoyés changent ; pour un même champ, la dernière requête reçue gagne (RG-102), sans horloge du client. `dismissed: true` rend aussi l'événement lu ; `dismissed: false` le remet, sa lecture inchangée. Rien d'autre de l'édition ne change, ni `read_at`, ni aucune nouvelle suivie.
- **Refus d'une marque** : `400 about:blank` pour un corps sans `made_at`, sans `read` ni `dismissed`, avec un membre inconnu, nul ou répété, une valeur qui n'est pas un booléen, `{dismissed: true, read: false}`, ou un `story_id` qui n'est pas un entier à partir de 1 ; `404 about:blank` pour un jour sans édition de l'utilisateur, une édition supprimée ou d'un autre utilisateur, un autre `made_at`, ou un événement d'une autre édition (RG-90). Le membre `instance` est le chemin de la requête.
- **Gestes de l'édition** (`GET`, `PUT /api/news/gestures`, `{right, left}`) : l'action de chaque côté du balayage, parmi `read`, `keep`, `follow`, `dismiss`, `none` ; `read` et `dismiss` pour qui ne l'a jamais changé. Le `PUT` remplace les deux côtés, en une requête (`INSERT … ON CONFLICT`) ; la même action peut être des deux côtés. Un côté manquant, nul, une action inconnue ou un membre de plus : `400 about:blank`, rien d'écrit. Un réglage par utilisateur, pour tous ses iPhone, à part de `/api/sync`.
- **Logs** : aucune ligne propre à ces routes ; celle de la requête nomme la route, pas le chemin.

**Pourquoi à part de `/api/sync`** (design D1) :

- Une fois faite, une édition ne change plus, sauf sa date de lecture. La liste, moins de 1 Ko, dit donc tout ce qui a changé : ce qui est nouveau, parti ou lu. Pour un même jour, un autre `made_at` est une autre édition, refaite après le retour d'une sauvegarde.
- Une édition supprimée sort de la liste. La synchronisation garderait sa marque de suppression 30 jours de plus : une trace, que RG-124 exclut.
- Une édition illisible ne fait pas échouer la synchronisation des éléments.
- `GET /api/sync` ne répond toujours rien de la veille (RG-113).

Le prix : une requête de plus après une synchronisation.

**Garder un article** (E8-04, change `news-keep`, RG-125) — aucune route à part : c'est une capture, `POST /api/items` avec `{"url": …, "source": "rss"}`. Le doublon (RG-04), le rejeu (RG-08) et la normalisation du lien (RG-05) sont ceux de toute capture.

- **Titre** : celui de l'article dans la dernière édition de l'utilisateur qui contient la page, sinon l'hôte. Le serveur le lit dans ses tables ; le client ne l'envoie pas, et n'envoie pas non plus le refus du site.
- **`rss` sur une note ou une image** : `400 about:blank`.
- **Ensuite** : l'[extraction](#extraction-dun-élément) décide si l'élément est en lien seul. `Item` et `ItemSummary` portent `link_only`, faux jusque-là.
- L'édition ne change pas. L'élément reste quand elle est supprimée (RG-124).

**Ce que l'édition répond des nouvelles suivies** (E8-06, change `news-follow`, design D5) — `followed` : les suites du matin, à part des deux sections, celles des Actualités d'abord, chacune dans son ordre ; `general` et `tech` n'en contiennent aucune, et la place d'un événement (`followEvent`) se compte sans elles. `follow` est nul sauf sur une suite : la nouvelle suivie, le jour de sa première étape et `previous`, le jour et le titre affiché de l'étape d'avant dans le fil, lus au moment de la lecture parmi les étapes antérieures au jour de l'édition : la réponse d'une édition gardée ne change pas quand une étape s'ajoute. `kind` : `fact` ou `disagreement`, `fact` pour les éditions faites avant. `followed_quiet` : la valeur d'`editions.followed_quiet`, 0 pour une édition faite avant. Le temps de lecture compte les suites.

### Nouvelles suivies

E8-06, change `news-follow` (18 décembre 2026) ; RG-128, [ADR-0048](adr/0048-copie-des-nouvelles-suivies.md). Le store fait les vérifications et les écritures, les handlers vérifient la forme du corps ; les réponses exactes sont dans le contrat (`listFollows`, `getFollow`, `followEvent`, `changeFollow`). Ces routes répondent aussi quand la veille est coupée. Rien de ces routes n'atteint l'IA.

- **Suivre** (`POST /api/follows`, corps `{id, date, made_at, section, position}`) : `id` est un ULID choisi par l'appli, pour qu'un « Ne plus suivre » hors ligne puisse nommer une nouvelle suivie dont la création n'a pas encore de réponse. L'événement est nommé par sa place, à partir de 1, dans `general` ou `tech` de l'édition de `date` faite à `made_at` : une édition refaite est une autre édition, et un geste en attente ne suit pas l'événement qui a pris sa place. Toute édition encore gardée est acceptée ; le fil commence à son jour. Dans une seule transaction d'écriture, dans cet ordre :
  1. un `id` déjà connu de l'utilisateur : `200` avec cette nouvelle suivie, inchangée, quoi que dise le corps (rejeu, RG-102) ;
  2. l'édition, son `made_at` et l'événement à cette place parmi ceux de la section qui ne sont pas des suites : sinon `404 about:blank` (RG-90) ;
  3. un événement déjà suivi sous un autre `id` (deux iPhone) : `200` avec cette nouvelle suivie, reprise si elle était arrêtée ;
  4. tous ses articles en lien seul : `409 ai-refused` (RG-112, RG-121) ;
  5. 10 nouvelles suivies actives déjà : `409 news-limit` ;
  6. sinon `201` : la nouvelle suivie, et la première étape de son fil, copie de l'événement tel que l'édition le répond.
- **Arrêter, reprendre** (`PATCH /api/follows/{follow_id}`, corps `{stopped}`) : `true` l'arrête, par l'utilisateur, à l'heure du serveur ; `false` la reprend, ses matins calmes remis à 0, `409 news-limit` au-delà de 10 actives. Le même état renvoyé ne change rien et répond `200` : un arrêt garde sa première date. Le fil ne change jamais ici. Une nouvelle suivie ne se supprime pas par l'utilisateur : elle est effacée 30 jours après son arrêt.
- **Lire** : `GET /api/follows` répond les têtes de toutes les nouvelles suivies, actives et arrêtées, la plus récente d'abord, sans leur fil et sans pagination ; `GET /api/follows/{follow_id}` répond la tête et le fil, la dernière étape d'abord. Le titre d'une étape est le titre écrit, sinon celui de son premier article. `steps` dit à l'appli si le fil a changé.
- **Refus** : `400 about:blank` pour un corps hors contrat (membre inconnu, manquant ou nul, corps `null`, `id` qui n'est pas un ULID canonique, section inconnue, position sous 1) ; `404 about:blank` pour une nouvelle suivie inconnue, effacée, d'un autre utilisateur, ou un identifiant mal formé. Le membre `instance` d'un problème vaut toujours `/api/follows`, jamais le chemin qui porte l'identifiant.
- **Aucun cache** : les réponses `200` et `201` portent `Cache-Control: no-store`.
- **Logs** : `follow event` (info, `made`) et `change follow` (info, `stopped`), sans titre, média, lien ni identifiant de nouvelle suivie.

### Thèmes et sources de veille

E8-05, change `news-sources` (17 décembre 2026) ; RG-126, RG-127. `news.Choices` porte les règles, le store fait les vérifications qui lisent la base dans la transaction qui écrit ; les réponses exactes sont dans le contrat (étiquette `news`). Un refus n'écrit rien. Rien de ces routes n'atteint l'IA (RG-12). Elles répondent aussi quand la veille est coupée ([interrupteur](#relevé-des-sources-de-veille)). L'écran : [Ta veille dans l'appli](#ta-veille-dans-lappli).

**Lire** (`GET /api/news`) — les choix se lisent dans un seul instantané, et la réponse porte `Cache-Control: no-store`. Les états d'une source sont dans le [glossaire](glossary.md#veille). Trois nombres se ressemblent :

| Nombre d'articles par semaine | Ce qu'il compte |
| --- | --- |
| D'une source de l'utilisateur | Ses articles relevés depuis 7 jours ; tant que les articles gardés couvrent moins d'une semaine, son rythme habituel dans le catalogue s'il est plus élevé, car un flux ne contient souvent que sa dernière journée. Jamais pour une source en panne ou silencieuse |
| D'une source du catalogue | Son rythme habituel, écrit dans le catalogue ; nul quand il n'est pas connu |
| D'un flux trouvé | Ses articles datés des 7 derniers jours ; un flux qui couvre moins d'une semaine est supposé continuer au même rythme, sur un jour au moins |

Les articles retenus sont ceux relevés depuis 30 jours dont la page est dans une édition : une page annoncée par deux sources compte pour les deux.

**Limites** — 20 thèmes suivis et 120 sources [à lire](#relevé-des-sources-de-veille) par utilisateur (`news-limit`). Une source coupée ou sans thème ne compte pas. Une demande qui nomme plus de sources ou de thèmes que ces nombres est refusée (`400`).

**Thèmes**

- **Suivre ou créer** : la même opération ; `key` nomme le thème proposé, son absence en crée un. Nom de 1 à 40 caractères et mots de 1 à 500, ramenés sur une ligne, sans caractère de contrôle. Deux thèmes ne peuvent pas avoir le même nom, casse et accents à part.
- **Poids** (`weight`, E8-09, change `dismiss-learns`, RG-141) : `more`, `normal` ou `less`, dans chaque thème des réponses ; `normal` au suivi, et pour un thème suivi de nouveau. Le `PATCH` le prend seul ou avec le nom et les mots, dans une seule écriture ; une autre valeur, nulle comprise : `400 about:blank`, rien de changé. Rien d'autre ne change un poids : ni un écart, ni une proposition, ni une mise à jour. Il n'est jamais envoyé à l'IA.
- **Refuser la proposition « Moins »** (`decline_less: true`) : retient l'heure du refus (`topics.less_declined_at`) ; le thème n'est plus proposé pendant 30 jours, comptés en jours de Paris. Ne change ni son poids ni ses mots. Une autre valeur : `400 about:blank`. Un thème oublié oublie son refus. Le thème d'un autre utilisateur répond `404`, comme pour tout `PATCH` (RG-90).
- **Ses sources** : celles que l'utilisateur a, par identifiant, et celles du catalogue, par clé. Une source du catalogue qu'il a déjà, par sa clé ou à son adresse, n'est pas ajoutée une seconde fois.
- **Relier** une source coupée la remet. **Détacher** ne coupe jamais.
- **Source en lien seul** : elle ne sert que les thèmes pour lesquels le catalogue la propose ; pour tout autre, même créé par l'utilisateur, `ai-refused`.

**Chercher un flux** (`lookupFeed`) — à l'adresse donnée, puis aux flux que la page déclare, ou aux adresses habituelles si elle n'en déclare aucun ; le premier flux trouvé est la réponse. Les adresses, le nombre de demandes, la taille et la durée sont bornés : [conventions](dev/conventions-backend.md#http-sortant). La réponse donne les titres des 3 derniers articles, dit si l'IA a le droit de lire le site, et quelle source de l'utilisateur a déjà ce flux. Une source que le catalogue donne en lien seul l'est toujours, quoi que dise son site ce jour-là.

**Ajouter** (`addFeed`)

- Par adresse : le flux est relu, et c'est ce que le site vient de répondre qui est enregistré, jamais ce que l'appli a reçu de la recherche. L'adresse gardée est celle demandée, pas celle d'une redirection.
- L'adresse d'une source du catalogue donne cette source, avec sa clé et son nom.
- Sinon, son média est celui d'une source du même domaine, de l'utilisateur d'abord, du catalogue ensuite ; à défaut, son propre nom (RG-115).
- Par clé du catalogue : aucun site n'est demandé.
- Une source ajoutée est lue dans les 15 minutes, si la veille est en marche.

**Changer une source** (`updateFeed`) — tout ou rien.

- **Couper** garde ses liens et ses articles. **Remettre** une source, ou la relier à un thème quand aucun ne l'utilisait, la fait lire dans les 15 minutes, en échec ou non ([relevé](#relevé-des-sources-de-veille)).
- **Nouvelle adresse** : cherchée comme ci-dessus. Nom, liens et articles restent ; validateurs, dernière lecture et échec sont effacés. Le catalogue ne la corrige plus (`own_address`), sauf si c'est celle qu'il donne à cette source. C'est le seul moyen de retirer le lien seul : la réponse du site fait alors foi, sauf si le catalogue donne cette adresse en lien seul. Si ses règles ne peuvent pas être lues ce jour-là et que l'adresse ne change pas, la source reste en lien seul.
- **Nouvelle adresse d'un site qui refuse l'IA** : une source d'Actualités passe en lien seul et perd ses résumés. Toute autre est refusée (`ai-refused`), sauf à l'adresse que le catalogue lui donne, et si elle ne sert que des thèmes pour lesquels il la propose.

**Réessayer** (`retryFeed`) — demande le flux tout de suite, sans `robots.txt`. S'il répond, l'échec, la dernière lecture et les validateurs sont effacés, et le relevé lit la source dans les 15 minutes, si la veille est en marche. Les articles ne sont jamais enregistrés ici : à côté d'une édition en train de se faire, ils ne seraient ni dans celle-là, ni nouveaux pour la suivante. S'il ne répond pas, rien n'est écrit.

### Liste de courses

E7-05, change `shopping-list` (17 décembre 2026) ; RG-109, RG-102. Le store lit et change la liste, `httpapi` vérifie les bornes ; les réponses exactes sont dans le contrat (`getShoppingList`, `changeShoppingList`). Les deux routes répondent la liste entière, avec `Cache-Control: no-store`.

Un changement a un `id` (ULID choisi par l'appli) et un seul autre membre :

| Membre | Contenu | Effet |
| --- | --- | --- |
| `put_recipe` | `item_id`, `title`, `portions` ou nul, 1 à 200 `lines` (`id`, `name`, `quantity` ou nul, `factor`) | Les lignes de la recette deviennent celles-ci. Une ligne dont l'`id` est déjà dans la liste, d'où qu'elle vienne, est mise à jour à sa place et garde sa coche ; une nouvelle arrive à la fin, pas cochée ; celles de la recette qui manquent sont supprimées |
| `add_line` | `id`, `name` | Ajoute à la fin une ligne tapée à la main ; un `id` déjà là ne change rien |
| `tick` | 1 à 500 `ids`, `ticked` | Coche ou décoche les lignes encore là |
| `remove` | 1 à 500 `ids` | Supprime les lignes encore là |

- **Appliqué une fois** : le serveur retient l'`id` d'un changement 30 jours. Renvoyé, le changement est passé et les autres s'appliquent. Sans cela, une réponse perdue ferait revenir ce que l'autre iPhone a retiré entre-temps.
- **Une recette ne porte jamais de coche** : l'iPhone qui change les portions sans réseau effacerait sinon les coches faites sur l'autre ([ADR-0018](adr/0018-lecture-hors-ligne.md)).
- **Un `id` inconnu est ignoré**, comme celui d'une ligne d'un autre utilisateur (RG-90). L'`item_id` est gardé tel quel, sans lire l'élément : il a pu être supprimé.
- **Refus** (`400 about:blank`, rien n'est appliqué) : tout corps hors contrat, à toute profondeur ; un changement sans autre membre que son `id`, ou avec plusieurs ; deux fois le même `id` de ligne dans un `put_recipe`. Les longueurs se comptent en caractères : 500 pour un titre ou un nom, qui ne sont jamais vides, 200 pour une quantité. Le refus ne dit pas quel changement est en cause.
- **Rien vers l'IA** (RG-12) : ni l'analyse ni le batch ne lisent ces tables, et un test le prouve pour une recette privée.
- **Logs** : une ligne `change shopping list` (info) avec `changes` et `lines`, deux nombres ; jamais un nom, une quantité ni un titre.

La liste ne passe pas par `/api/sync` : courte, elle se répond entière, sans séquence ni marque de suppression.

### Catégories

E4-07, change `manage-categories` (3 décembre 2026) ; RG-51, RG-54, RG-59, RG-72, RG-74. Les formes vivent dans `internal/classification`, les règles qui lisent la base dans le store, à l'intérieur de la transaction qui écrit (`BEGIN IMMEDIATE` : rien ne passe entre la vérification et l'écriture) ; les réponses exactes, dans le contrat (`listCategories`, `createCategory`, `arrangeCategories`, `updateCategory`, `deleteCategory`, `mergeCategory`). Rien de ces routes n'atteint l'IA (RG-12), et l'analyse n'en a aucune (RG-56).

- **Lire** (`GET /api/categories`) : toutes les catégories vivantes de l'utilisateur, actives et proposées, dans l'ordre de leur création, à plat avec `parent_id`, chacune comme la [synchronisation](#lecture-recherche-et-synchronisation) la répond (couleur et icône affichées, compteur d'éléments vivants de la catégorie et de toutes ses sous-catégories, comme principale ou secondaire, chacun une fois, privés compris).
- **Position** (RG-132, change `category-order`) : toute réponse qui porte une catégorie donne sa `position` parmi ses catégories sœurs, ou `null`. L'ordre des catégories sœurs : celles qui ont une position d'abord, par position, puis les autres par nom. **Le serveur ne trie pas**, l'appli le fait : la librairie standard de Go n'a pas l'ordre alphabétique français. Aucune catégorie sœur n'est écrite quand l'une arrive ou s'en va :

  | Ce qui se passe | Position |
  | --- | --- |
  | Création, proposition de l'IA | nulle |
  | Modification qui change la catégorie parente | nulle |
  | Modification qui garde la catégorie parente | gardée |
  | Fusion : une catégorie qui passe sous la cible | nulle |
  | Fusion : la cible, et une catégorie à laquelle une autre est réunie | gardée |
  | Suppression, ou catégorie fusionnée | nulle sur la marque de suppression ; le trou laissé est sans effet |
- **Créer** (`POST`) : une catégorie `active`, racine ou sous n'importe quelle catégorie vivante, à n'importe quel niveau, active ou proposée, dont le statut ne change pas (RG-51, change `category-levels`).
- **Modifier** (`PATCH`) : tous les membres du corps dans une seule transaction, tout ou rien ; un membre absent ne change rien ; un corps qui ne change rien n'écrit rien, `updated_at` compris. Une seule écriture sinon.
  - **Accepter** : `status: active`, ou un nom qui diffère, une fois nettoyé, du nom enregistré nettoyé. « kubernetes » vers « Kubernetes » en est un ; les espaces de bord que l'IA a pu écrire, renvoyés nettoyés par un formulaire, n'en sont pas un, et restent enregistrés tels quels. Déplacer, décrire, recolorer ou choisir une icône n'accepte pas ; accepter une sous-catégorie n'accepte aucune catégorie au-dessus d'elle ; la raison de la proposition est gardée.
  - **Déplacer** : sous n'importe quelle catégorie vivante, ou à la racine, sauf sous elle-même ou sous une de ses sous-catégories, à n'importe quel niveau. Toutes ses sous-catégories la suivent, proposées comprises. Une seule ligne est écrite : ni les sous-catégories (sauf couleur ou icône affichée changée), ni aucun élément ne le sont. Une réponse de l'IA partie avant le déplacement désigne la catégorie par son identifiant : elle y est rangée comme si rien n'avait bougé.
  - **Nom pris** : vérifié sous le parent **final**, la catégorie elle-même exclue, quand le parent ou le nom normalisé change ; l'index unique est le filet.
  - **Couleur et icône** (RG-59, RG-130) : après une modification, chaque sous-catégorie vivante dont la couleur ou l'icône affichée a changé, à n'importe quel niveau, est réécrite une seule fois après la catégorie (`updated_at` et `change_seq` seulement), une catégorie toujours avant celles qu'elle contient, pour que la synchronisation suivante les réponde. Une sous-catégorie qui a sa propre couleur garde la sienne, et celles qui en héritent aussi ; de même pour l'icône.
- **Formes** (`400 about:blank`) : nom nettoyé (RG-09), de 1 à 50 caractères dont un visible au moins (une lettre, un chiffre, une ponctuation ou un symbole : ni une espace de largeur nulle, ni un accent seul), sans caractère de contrôle ni séparateur U+2028 ou U+2029 ; description nettoyée, 200 caractères au plus, vide effacée, sans caractère de contrôle autre qu'un retour à la ligne ou une tabulation, ni ces séparateurs (le référentiel écrit une ligne par catégorie) ; couleur `#` et six chiffres hexadécimaux, enregistrée en majuscules, `null` hérite ; icône, une clé de la liste du contrat, `null` hérite (seule forme vérifiée dans `internal/httpapi`, la liste étant celle du contrat). Le corps est strict ; `null` pour `name` ou `status`, un autre statut qu'`active` et `{}` sont refusés.
- **Ordre des refus** : corps et formes (`400 about:blank`) ; catégorie du chemin inconnue, supprimée, fusionnée ou d'un autre utilisateur (`404`) ; nouveau parent qui n'est pas une catégorie vivante de l'utilisateur (`unknown-category`) ; nouveau parent qui est la catégorie elle-même ou une de ses sous-catégories, à n'importe quel niveau (`category-loop`) ; nom pris (`name-taken`). Un parent inchangé n'est pas vérifié.
- **Supprimer** (`DELETE`) : une catégorie sans élément vivant, privés et ceux dont elle n'est que secondaire compris (RG-74), ni sous-catégorie vivante, proposées comprises ; sinon `409 category-not-empty`. Reste une [marque de suppression sans contenu](#modèle-de-données), purgée après 30 jours ; son nom est libre aussitôt. Rejouable : déjà supprimée ou fusionnée, et pas encore purgée, `204` sans rien écrire ; inconnue ou purgée, `404`.
- **Logs**, des identifiants et des noms de membres seulement : `create category` et `edit category` en debug (`category_id`, `members`), `delete category` en info (`category_id`), `merge category` en info (`category_id`, `target_id`, `moved_items`, `moved_subcategories`, celles qui changent de catégorie parente, et `merged_subcategories`, celles qui sont réunies, à tous les niveaux) ; une suppression ou une fusion renvoyée, en debug seulement.

**Ranger** (`PATCH /api/categories`, corps `{moves, orders}`) — `store.ArrangeCategories`, une transaction, tout ou rien (RG-132, change `category-order`, design D3 et D4).

- **`moves`** (`{category_id, parent_id}`, `null` pour la racine) : seuls à changer une catégorie parente. La catégorie déplacée emporte ce qu'elle contient et perd sa position ; un déplacement vers la catégorie parente actuelle ne change rien.
- **`orders`** (`{parent_id, category_ids}`) : l'ordre de catégories sœurs, **une fois les déplacements faits**. Celles de la liste qui sont bien sous `parent_id` prennent les positions 1, 2, 3… ; toutes les autres perdent la leur et viennent donc à la fin. Une catégorie de la liste rangée ailleurs entre-temps y reste, sans être écrite. Une catégorie que l'appli ne connaissait pas n'est ainsi ni perdue ni déplacée ; de deux rangements, le dernier l'emporte.
- **Ce qui ne change pas** : les éléments, les noms, les couleurs, les icônes et les statuts ; une proposition rangée reste proposée (RG-72).
- **Formes** (`400 about:blank`) : une liste au moins, des identifiants à partir de 1, aucune catégorie déplacée deux fois, aucunes catégories sœurs ordonnées deux fois, un ordre non vide et sans doublon. `parent_id` est obligatoire : absent, il est refusé, et non pris pour la racine. Une liste vide est acceptée et ne change rien.
- **Ordre des refus**, vérifiés sur l'arbre **final** avant la première écriture : corps et formes (`400 about:blank`) ; une catégorie ou une catégorie parente du corps qui n'est pas une catégorie vivante de l'utilisateur (`unknown-category`, jamais `404` : aucune n'est dans le chemin) ; une catégorie déplacée qui serait sous elle-même (`category-loop`) ; une catégorie déplacée qui rejoindrait une catégorie sœur de même nom normalisé (`name-taken`). Deux noms échangés entre deux catégories parentes sont donc acceptés, comme une catégorie et sa catégorie parente qui échangent leurs places.
- **Ordre des écritures** : les noms des catégories qui changent de catégorie parente sont d'abord libérés (`name_key` nul, comme pour une fusion, sans valeur de `change_seq`), puis l'arbre final est parcouru de haut en bas, chaque catégorie après celle au-dessus d'elle. Seule est écrite, une fois, celle dont la catégorie parente, la position, ou la couleur ou l'icône affichée change (pour ces deux dernières seules, `updated_at` et `change_seq` uniquement). Une copie coupée entre deux pages de synchronisation ne tient ainsi aucune boucle nouvelle, tant que rien n'a réécrit ces lignes depuis.
- **Renvoyé** : le même rangement, une fois fait, répond `204` sans rien écrire.
- **Logs**, des nombres seulement : `arrange categories` en info (`moved`, les catégories qui changent de catégorie parente ; `ordered`, celles qui ont pris une place dans un ordre ; `written`, les lignes écrites) ; `arrange categories: nothing written` en debug quand rien ne l'est.
- **IA** : le référentiel suit l'ordre de création et ne porte aucune position ; un rangement sans déplacement ne change pas un octet de ce qu'elle reçoit (RG-52, RG-56).

**Fusionner** (`POST /api/categories/{category_id}/merge`, corps `{target_id}`) — `store.MergeCategory`, une transaction, tout ou rien ; ne s'annule que par la restauration d'une sauvegarde (RG-98).

- **Ce qui bouge** : tous les éléments vivants, privés compris, et toutes les sous-catégories vivantes directement sous la catégorie, chacune avec tout ce qu'elle contient, vont dans la cible, puis la catégorie devient une marque de suppression sans contenu. Une sous-catégorie dont une catégorie vivante directement sous la cible a le nom normalisé y est **réunie** : ses éléments y vont, elle est supprimée, et ce que les deux contiennent est réuni de la même façon, niveau après niveau (change `category-levels`, design D5). La cible peut être n'importe quelle catégorie qui n'est pas sous la catégorie fusionnée, sa propre catégorie parente et celles au-dessus comprises.
- **Fusionnée dans une catégorie au-dessus d'elle**, la catégorie ne compte pas parmi celles à réunir : elle cède sa place à celle de même nom qu'elle contient. « Infra › Cloud › cloud », « Cloud » fusionnée dans « Infra » : « cloud » passe directement sous « Infra ». Son nom est donc **libéré en premier** (`name_key` nul, que l'index unique ignore), dans la même transaction et sans valeur de `change_seq`, puisque `name_key` n'est pas synchronisé ; sa marque de suppression, écrite en dernier, remet le nom normalisé vide habituel.
- **Ce qui ne change pas** : le nom, la couleur, l'icône, la description et la position de la cible et de ses sous-catégories (une sous-catégorie qui passe sous la cible perd la sienne, RG-132) ; d'un élément, tout sauf ses catégories, `updated_at` et `change_seq` (épingle, corrections manuelles, date d'analyse, statut, fiche). Rien n'est mis en file et rien ne revient à la revue ; une catégorie corrigée à la main reste verrouillée, sur la cible (RG-61, RG-70).
- **Catégories secondaires** (RG-74, change `secondary-categories`) : la cible y prend la place de la catégorie fusionnée, et chaque sous-catégorie réunie celle de la sienne. Un élément qui était dans les deux n'est plus qu'une fois dans la cible, comme principale si l'une des deux l'était. Il est écrit une fois, même s'il change des deux côtés, et compte une fois dans `moved_items`.
- **Statut** : une cible proposée devient active quand la catégorie qui y est fusionnée est active ; de même, chacune de son côté et à tous les niveaux, pour une sous-catégorie et celle qui s'y réunit. Aucun autre statut ne change.
- **Redirection** : la catégorie fusionnée, et chaque sous-catégorie réunie, garde où elle est allée (`merged_into_id`), pour les [réponses de l'IA](#écriture-dune-réponse-valide) parties avant. Choisir à la main une catégorie fusionnée répond `unknown-category` : seules ces réponses la suivent.
- **Ordre des refus** : corps (`400 about:blank`) ; catégorie inconnue, supprimée ou d'un autre utilisateur (`404`) ; elle-même (`invalid-merge-target`) ; cible qui n'est pas une catégorie vivante de l'utilisateur (`unknown-category`) ; une de ses sous-catégories, à n'importe quel niveau (`invalid-merge-target`).
- **Renvoyée** : une catégorie déjà fusionnée et pas encore purgée, fusionnée dans sa **cible finale**, répond `200` avec cette cible sans rien écrire, pour une réponse perdue ; dans toute autre, `404`.
- **Ordre dans la synchronisation** : les catégories rendues actives, les sous-catégories déplacées, celles en dessous dont la couleur ou l'icône affichée change, les éléments dans l'ordre de leur identifiant, puis les marques de suppression, la plus profonde d'abord et celle de la catégorie fusionnée en dernier. Une copie coupée entre deux pages ne tient donc pas de ligne dont la catégorie lui manque, tant que rien n'a réécrit ces lignes depuis la fusion (une seconde fusion, une épingle) ; sinon la suite de la synchronisation la complète. Connu : une fusion pendant les pages d'une synchronisation complète n'arrive qu'avec la suivante, comme toute écriture.
- **Taille** : une ligne écrite par élément, sous le verrou d'écriture ; les autres écritures attendent (5 s au plus, puis échouent). 5 000 éléments : 0,3 à 0,8 s en moyenne sur le Mac, 1 s au plus long (change `manage-categories`, design D6).

### Types de contenu

E4-08, change `manage-types-and-tags` (4 décembre 2026) ; créer, décrire et supprimer : E9-08, change `content-type-create` (22 décembre 2026) ; RG-57, RG-72. Comme pour les [catégories](#catégories) : les formes dans `internal/classification`, ce qui lit la base dans le store, à l'intérieur de la transaction qui écrit ; les réponses exactes, dans le contrat (`listContentTypes`, `createContentType`, `updateContentType`, `mergeContentType`, `deleteContentType`). Rien de ces routes n'appelle l'IA ni ne met un élément en file (RG-12).

- **Partagés** ([ADR-0022](adr/0022-preparation-multi-utilisateur.md)) : créer, accepter, renommer, décrire, fusionner ou supprimer un type vaut pour tous les utilisateurs, et une fusion déplace les éléments de chacun ([limite de la V1](#modèle-de-données)). Les compteurs ne comptent que les éléments de l'utilisateur qui demande.
- **Lire** (`GET /api/content-types`) : tous les types vivants, actifs et proposés, par id, chacun comme la [synchronisation](#lecture-recherche-et-synchronisation) le répond, avec le compteur des éléments vivants de l'utilisateur, privés compris. Un type fusionné ou supprimé n'y est pas.
- **Créer** (`POST`, `name` et `description` facultative) — `store.CreateContentType` : actif tout de suite, sans template ni raison, une `change_seq`. Ses fiches sont `generic`.
  - **Clé** : faite par le serveur à partir du nom (`naming.TypeKey`) : sans accent, en minuscules, chaque suite d'autres caractères que `a` à `z` et `0` à `9` devient `_`, bords rognés, `type_` devant si le résultat a moins de deux caractères ou commence par un chiffre, 31 caractères au plus. `generic` est réservée. Prise par un type vivant ou fusionné : `_2`, `_3`… à la suite. Celle d'un type supprimé à la main est [reprise](#modèle-de-données). Elle ne change plus : renommer le type la garde.
  - **Renvoyée** après une réponse perdue : `409 name-taken`, comme une catégorie.
- **Modifier** (`PATCH`, `name`, `description` et `status`) : tout ou rien ; un membre absent ne change rien ; un corps qui ne change rien n'écrit rien, `updated_at` compris ; sinon une seule écriture, un `change_seq`. La clé ne change jamais.
  - **Accepter** : `status: active`, ou un nom qui diffère, une fois nettoyé, du nom enregistré nettoyé ; les espaces de bord écrits par l'IA ne sont pas un changement. La raison de la proposition est gardée ; un type actif ne redevient jamais proposé. Tout type, actif ou proposé, se renomme.
  - **Décrire** : tout type, de départ compris ; `null` ou une phrase vide l'efface. Décrire un type proposé ne l'accepte pas.
  - **Nom pris** (`409 name-taken`) : un autre type vivant, actif ou proposé, a le même nom normalisé (RG-54). Vérifié seulement sur un vrai changement de nom : renvoyer le nom actuel avec `status: active` ne répond jamais `409`. Pas d'index : la dizaine de types est comparée en Go dans la transaction. Le nom d'un type fusionné ou supprimé est libre.
- **Formes** (`400 about:blank`) : clé du chemin hors de la forme `ContentTypeKey` ; nom nettoyé (RG-09), de 1 à 40 caractères dont un visible au moins, sans caractère de contrôle ni séparateur U+2028 ou U+2029, au nom normalisé non vide ; description nettoyée, de 200 caractères au plus, aux règles de celle d'une [catégorie](#catégories) ; un autre statut qu'`active` ; `{}`, `null` pour `name` ou `status`.
- **Ordre des refus** : corps et formes (`400 about:blank`) ; type du chemin inconnu, fusionné, supprimé ou purgé (`404`) ; nom pris (`409 name-taken`).
- **Logs**, des identifiants et des noms de membres seulement, jamais une clé, un nom, une description ni une raison (une clé est le mot de l'IA pour l'élément de l'utilisateur) : `create content type` en debug (`type_id`), `edit content type` en debug (`type_id`, `members`), `delete content type` en info (`type_id`), `merge content type` en info (`type_id`, `target_id`, `moved_items`, `users`) ; une fusion renvoyée, en debug seulement (`merge content type: already merged`), une suppression renvoyée aussi (`delete content type: already deleted`). Le membre `instance` d'un problème de ces routes vaut `/api/content-types`, jamais le chemin, qui porte la clé.

- **Ce que l'IA en reçoit** (RG-12, RG-57) : la clé, le nom, le statut et la description, dans le [référentiel](prompt/system-prompt.md#partie-variable--le-référentiel). Sans description, la ligne est celle d'avant, octet pour octet : aucune requête ne change tant que rien n'est décrit.

**Supprimer** (`DELETE /api/content-types/{type_key}`) — `store.DeleteContentType`, une transaction ; ne s'annule que par une nouvelle création.

- **Seulement un type vide, sans format à lui** : un élément vivant d'un utilisateur, quel qu'il soit, privé compris, la refuse ; un élément ne perd jamais son type par une suppression, la fusion est le geste qui vide un type. Le refus ne dit pas de qui est l'élément, même quand le compteur de l'utilisateur vaut 0.
- **Ordre des refus** : clé mal formée (`400 about:blank`) ; type inconnu ou purgé (`404`) ; type qui a son propre template, donc tout type de départ (`409 type-has-template`) ; type non vide (`409 type-not-empty`).
- **Renvoyée** : un type déjà supprimé ou fusionné, pas encore purgé, répond `204` sans rien écrire ; une fusion garde sa redirection.

**Fusionner** (`POST /api/content-types/{type_key}/merge`, corps `{target_key}`) — `store.MergeContentType`, une transaction, tout ou rien ; ne s'annule que par la restauration d'une sauvegarde (RG-98).

- **Ce qui bouge** : tous les éléments vivants du type, de tous les utilisateurs, privés compris, vont dans la cible, active ou proposée, puis le type devient une [marque de suppression](#modèle-de-données) qui garde sa clé et sa cible. Seul un type sans template à lui se fusionne, actif ou proposé (`has_template` à 0) : la réponse suivie par la redirection porte donc toujours une fiche générique.
- **Ce qui ne change pas** : le nom et le statut de la cible ; d'un élément, tout sauf son type, `updated_at` et `change_seq` (fiche, statut de traitement, épingle, annotations, lecture, date d'analyse, corrections manuelles). Un type corrigé à la main reste verrouillé, sur la cible (RG-61). Rien ne revient à la revue (RG-70).
- **Rien n'est mis en file** (décidé avec Ghislain le 4 décembre 2026) : un élément garde sa fiche sous la cible, dans son format (RG-60 : générique, ou celui d'un type corrigé depuis à la main), même si la cible a un template, jusqu'à une réanalyse demandée à la main (RG-63) ; la remise au format vient avec E3-10 ([backlog](backlog.md#e3-10--réanalyse-de-mise-au-format--m)).
- **Redirection** : tant que la marque existe, une [réponse de l'IA](#écriture-dune-réponse-valide) qui choisit ou propose la clé fusionnée est rangée sous la cible finale, sans tentative comptée. Si cette cible a été supprimée à la main depuis (E9-08), une réponse qui **propose** la clé fusionnée la reprend, et la redirection disparaît ; une réponse qui la choisit seulement est un rejet. Choisir à la main un type fusionné répond `400 unknown-content-type` ([Modifier un élément](#modifier-un-élément)) : seules ces réponses la suivent.
- **Ordre des refus** : corps et formes, `target_key` mal formée comprise (`400 about:blank`) ; type inconnu ou purgé (`404`) ; la fusion renvoyée (ci-dessous) ; lui-même (`invalid-merge-target`) ; cible inconnue, fusionnée ou supprimée (`unknown-content-type`) ; type qui a son propre template (`409 type-has-template`).
- **Renvoyée** : un type déjà fusionné et pas encore purgé, fusionné dans un type dont les fusions finissent là où finissent les siennes, répond `200` avec ce type final sans rien écrire ; dans tout autre, `404`.
- **Ordre dans la synchronisation** : les éléments déplacés, utilisateur par utilisateur puis par identifiant, chacun sa séquence, puis la marque de suppression du type, en dernier. La cible n'est pas réécrite : un compteur qui change n'écrit rien.
- **Taille** : une ligne écrite par élément, sous le verrou d'écriture. 5 000 éléments sur deux utilisateurs : 398 ms en moyenne sur le Mac, 615 ms au plus long, une capture attendant 454 ms au plus (mesuré le 4 décembre 2026, change `manage-types-and-tags`, design D11).

### Tags

E4-08, change `manage-types-and-tags` (4 décembre 2026) ; RG-58, RG-74. Même répartition du code que pour les [types](#types-de-contenu) ; les réponses exactes, dans le contrat (`listTags`, `updateTag`, `mergeTag`). Un tag n'appartient qu'à son utilisateur : celui d'un autre répond `404` (RG-90). Rien de ces routes n'appelle l'IA ni ne met un élément en file (RG-12).

- **Lire** (`GET /api/tags`) : tous les tags vivants de l'utilisateur, ceux qu'aucun élément ne porte compris, par nom, chacun avec le compteur de ses éléments vivants, privés compris. Ni un tag fusionné, ni celui d'un autre utilisateur.
- **Renommer** (`PATCH`, `{name}`) : le nom est normalisé comme un tag de l'IA (`naming.Tag` : minuscules, sans accent, espaces et `_` en tirets, coupé à 40 caractères), puis doit être un tag (`naming.IsTag`) : vide ou gardant autre chose que des minuscules, des chiffres et des tirets (« c++ », « cœur », « --- »), `400 invalid-tag`. Le même nom normalisé n'écrit rien. Sinon une écriture du tag, un `change_seq` ; l'id, les éléments et leurs corrections manuelles ne changent pas, aucun élément n'est réécrit (un élément porte des ids de tags) et l'index de recherche suit par son trigger. L'ancien nom devient un **ancien nom** du tag ; l'ancien nom égal au nouveau nom est retiré.
- **Nom pris** (`409 name-taken`) : un autre tag vivant de l'utilisateur a ce nom ; la fusion est le geste qui réunit deux tags. L'index unique `tags_user_name` est le filet. Le nom d'un tag fusionné, ou d'un autre utilisateur, est libre.
- **Ordre des refus** : corps (`400 about:blank`, `name` absent ou nul compris) ; forme du nom (`400 invalid-tag`) ; tag inconnu, fusionné ou d'un autre utilisateur (`404`) ; nom pris (`409 name-taken`).
- **Logs**, des identifiants et des nombres seulement : `rename tag` en debug (`tag_id`), `merge tag` en info (`tag_id`, `target_id`, `moved_items`, `reunited`) ; une fusion renvoyée, en debug seulement (`merge tag: already merged`).

**Fusionner** (`POST /api/tags/{tag_id}/merge`, corps `{target_id}`) — `store.MergeTag`, une transaction, tout ou rien ; ne s'annule que par la restauration d'une sauvegarde (RG-98).

- **Ce qui bouge** : chaque élément vivant de l'utilisateur qui porte le tag, privés compris, porte la cible à la place, une fois. Un élément qui portait les deux perd le tag (il est **réuni**) ; les autres voient leur ligne `item_tags` remplacée, pour que l'index de recherche ne réécrive chaque élément qu'une fois. Aucun élément ne porte plus de tags qu'avant (RG-58).
- **Ce qui ne change pas** : d'un élément, tout sauf ses tags, `updated_at` et `change_seq` (corrections manuelles, épingle, fiche, statut, date d'analyse). Rien ne revient à la revue.
- **Anciens noms** : ceux du tag fusionné passent à la cible, leur date gardée ; son propre nom devient un ancien nom de la cible, daté de la fusion. Puis le tag devient une [marque de suppression](#modèle-de-données) nommée `-`, avec sa cible.
- **Ordre des refus** : corps (`400 about:blank`, `target_id` absente, nulle ou inférieure à 1 comprise) ; tag inconnu, purgé ou d'un autre utilisateur (`404`) ; la fusion renvoyée (ci-dessous) ; lui-même (`invalid-merge-target`) ; cible inconnue, fusionnée ou d'un autre utilisateur (`400 unknown-tag`).
- **Renvoyée** : comme pour un type, `200` avec le tag final sans rien écrire quand la cible demandée finit là où finit le tag fusionné ; sinon `404`.
- **Ordre dans la synchronisation** : les éléments par identifiant, chacun sa séquence, puis la marque de suppression du tag, en dernier. La cible n'est pas réécrite. Un renommage n'apporte que la ligne du tag.
- **Taille** : 5 000 éléments portant le tag, dont 500 portant aussi la cible : 477 ms en moyenne sur le Mac, 591 ms au plus long, une capture attendant 445 ms au plus (mesuré le 4 décembre 2026, design D11).

**Anciens noms** (`tag_former_names`, [modèle](#modèle-de-données)) — ce qui fait qu'une réponse de l'IA partie avant un renommage ou une fusion, ou qui reprend un nom d'hier, retrouve le tag actuel (RG-74). Suivis par `store.resolveAnswerTag` à l'[écriture d'une réponse](#écriture-dune-réponse-valide) :

- Seulement par les **réponses de l'IA**, et seulement **tant que la ligne existe** : 30 jours, jusqu'à la purge suivante. Un tag tapé à la main (`PATCH /api/items/{item_id}`, `store.resolveTypedTag`) ne suit jamais un ancien nom : il reprend le tag vivant de ce nom, sinon il en crée un, qui prend le nom et retire l'ancien nom.
- **Jamais au-dessus d'un tag vivant** : un tag vivant de ce nom est réutilisé (RG-58).
- **Jamais vers un nom que l'IA n'a pas reçu** (décidé avec Ghislain le 4 décembre 2026) : le tag actuel doit être porté par au moins un élément vivant et non privé de l'utilisateur, l'élément en cours d'écriture compris tel qu'il est avant l'écriture ; sinon le nom est traité comme un nouveau nom (RG-12, RG-52).
- Un ancien nom par utilisateur et par nom, le dernier renommage ou la dernière fusion l'emporte. Le minimum de 2 tags distincts d'une réponse se compte sur les noms, avant les anciens noms ([validation](prompt/README.md#validation-dune-réponse)) : `["go", "golang"]`, qui mènent au même tag, est valide et donne un tag.
- Le bloc `<tags>` du référentiel ne liste jamais un ancien nom ([Tags du référentiel](#tags-du-référentiel)).

### Lecture, recherche et synchronisation

E4-01, E4-02 et E4-09, change `read-api` (30 novembre 2026). Le contrat donne chaque cas de réponse ; cette section donne ce qui les fonde.

**Lecture** — Chaque page (liste, recherche, synchronisation) et chaque détail se lisent dans une seule transaction en lecture seule, avec une requête par table et par page : une lecture ne prend jamais le verrou d'écriture, ne retarde ni une capture ni le batch, et voit un état cohérent ([conventions du backend](dev/conventions-backend.md#stockage-sqlite)). Rien de ces routes n'atteint l'IA. Les éléments privés sont listés, cherchés et synchronisés comme les autres (RG-11), à leur propriétaire seul.

**Liste et recherche** (`GET /api/items`) :

- Correspondance et ordre : [RG-95](metier.md#recherche) et [RG-77](metier.md#lecture-et-organisation). Sans `q`, du plus récent au plus ancien (`created_at`, puis `id`), les épinglés d'abord avec un filtre `category` ; un doublon (RG-04) garde la date de sa première capture. Avec `q`, la pertinence (bm25 de l'[index de recherche](#modèle-de-données), un mot du titre pesant 10 fois plus que dans les autres colonnes), puis du plus récent au plus ancien. Un mot des phrases du complément web se trouve comme un mot de la fiche ; le nom d'un site ne se cherche pas (RG-143).
- `q` est découpé en mots sur les espaces ; un mot sans lettre ni chiffre est ignoré, et une requête sans mot cherchable répond une page vide. Seul le store écrit la syntaxe FTS5 : chaque mot devient une chaîne entre guillemets suivie de `*` (début de mot), et les mots se cumulent. `OR`, `NEAR`, `-`, `*` ou `"` dans `q` ne sont donc que des caractères ; un mot coupé par la ponctuation (`spring-boot`) trouve ses parties qui se suivent.
- Un `type`, une `category` ou un `tag` inconnu, supprimé ou d'un autre utilisateur donne une page vide, jamais `404` (RG-90). `category` comprend toutes ses sous-catégories non supprimées, à tous les niveaux (RG-51, change `category-levels`), et trouve un élément par sa catégorie principale comme par une secondaire, une seule fois (RG-50) ; `unsorted` avec `category` répond une page vide.
- **Curseur de liste** : `l1.` puis le base64url (sans remplissage) d'un JSON qui porte une empreinte des filtres et de `q` (les 12 premiers octets d'un SHA-256 : `q` n'y est jamais en clair, `limit` n'y entre pas) et la position : la clé `(is_pinned, created_at, id)` sans `q`, le nombre d'entrées déjà répondues avec `q`. Un curseur réutilisé avec d'autres filtres ou un autre `q` répond `400`. Sans `q`, un élément capturé ou supprimé entre deux pages ne décale rien ; avec `q`, la pertinence dépend de toute la bibliothèque, et les pages ne sont pas garanties stables si elle change entre deux pages.

**Détail** (`GET /api/items/{item_id}`) — l'**élément répondu** ci-dessus, lu par le même code que la capture et `PATCH`. Un élément inconnu, supprimé, d'un autre utilisateur, ou un id mal formé répondent le même `404`.

**Synchronisation** (`GET /api/sync`, [ADR-0018](adr/0018-lecture-hors-ligne.md), [ADR-0035](adr/0035-contrat-identifiants-et-synchronisation.md)) :

- **Complète** (sans `sync_token`) : toutes les lignes non supprimées de l'utilisateur, sans marque de suppression ; à sa dernière page, l'appli **remplace sa copie locale** par ce que cette synchronisation a répondu ([Hors ligne](#hors-ligne)). **Incrémentale** (avec un jeton) : chaque ligne dont la séquence de modification dépasse la borne du jeton, les lignes supprimées en marques de suppression `{id, deleted_at}` (un type de contenu par sa clé, RG-79).
- **Ordre** : les quatre tables réunies, triées par `(change_seq, rang de la table, id)`. Rang : types de contenu 0, catégories 1, tags 2, éléments 3, pour qu'à séquence égale une ligne référencée passe avant l'élément qui la référence ; `change_seq` n'est pas unique, d'où la clé complète. `limit` compte toutes les entrées de la page, lignes et marques de suppression de toutes les tables.
- **Borne de synchronisation** : la première page lit la valeur de la séquence dans sa propre transaction de lecture ; c'est la borne. Chaque page de cette synchronisation ne répond que les lignes dont `change_seq` est au plus la borne (et au-dessus de celle du jeton, pour une incrémentale). Seule la dernière page (`next_cursor` nul) porte le nouveau jeton, qui garde cette borne ; la synchronisation suivante part de là. Une ligne écrite pendant les pages passe au-dessus de la borne et vient à la synchronisation suivante ; entre-temps, une ligne peut en référencer une que l'appli n'a pas encore reçue, et l'appli le tolère.
- **Date de revue** (E4-06, change `morning-review`) : chaque page porte `last_review_at` (nulle avant toute revue), lue dans l'instantané de la page et filtrée par l'utilisateur. Ce n'est pas une entrée : ni `limit` ni la borne ne la comptent, et terminer une [revue](#revue) n'avance pas la séquence ; une page peut donc porter une date postérieure à sa borne. L'appli garde celle de la dernière page et **remplace** la sienne, sans jamais garder la plus tardive des deux : une sauvegarde restaurée peut en porter une plus ancienne (RG-98). Elle compare des instants, jamais des textes (le serveur écrit `.100` comme `.1`). Elle ne sert qu'à montrer le bloc de la revue hors ligne : la valeur qui termine une revue vient de `GET /api/review`.
- **Invariant de l'écrivain unique** : chaque écriture d'une ligne synchronisée tourne en `BEGIN IMMEDIATE` et tire son `change_seq` dans sa transaction (`nextChangeSeq`). Les écrivains sont sérialisés, donc les transactions sont validées dans l'ordre de leur séquence : une lecture dont l'instantané contient la valeur B voit toutes les lignes de `change_seq` au plus B, et aucune ne peut apparaître plus tard à B ou en dessous. Rien n'est manqué, rien n'est répondu deux fois par une même synchronisation. L'invariant tient tant que toute écriture d'une ligne synchronisée passe par `nextChangeSeq` et qu'aucun trigger ne touche la séquence ; il est écrit dans l'en-tête de `backend/internal/store/sync.go`.
- **Jeton et curseur**, opaques pour l'appli : le jeton est `t1.` puis le base64url (sans remplissage) d'un JSON `{"e": époque, "s": borne, "t": date de la borne en millisecondes Unix}` ; le curseur de synchronisation, `s1.` puis le base64url de `{"e", "s", "t", "f": départ (la borne du jeton, 0 pour une complète), "full", "p": [change_seq, rang, id] de la dernière entrée répondue}`. Ni l'un ni l'autre n'est signé ni ne porte l'utilisateur : chaque requête filtre par le `user_id` authentifié, donc un jeton utilisé par un autre utilisateur ne fait que choisir une tranche des lignes de celui-ci, et une époque ou une date forgée ne mène qu'à un `410`.
- **Contrôles, dans l'ordre** :
  1. `limit` hors de 1 à 100 : `400` ;
  2. le jeton, puis le curseur : pas de la forme `<lettre><chiffres>.<base64url>` avec la lettre attendue (`t`, `s` ; un curseur de liste `l1.` est refusé ici), illisible ou JSON mal formé : `400` ; la bonne lettre avec une version autre que `1` : `410`, pour qu'un futur format fasse resynchroniser une ancienne appli au lieu de l'arrêter ;
  3. cohérence : un curseur de synchronisation complète va sans jeton ; un autre va avec le jeton dont la borne est son départ et l'époque la sienne ; sinon `400`, même si l'un des deux aurait expiré ;
  4. contre la base, le jeton puis le curseur : une autre **époque de la base** (une autre base, une sauvegarde restaurée) : `410` ; une borne au-dessus de la valeur courante de la séquence (une base remise en place à la main, qui garde son époque) : `410` ; une borne fixée il y a plus de 30 × 24 h : `410` (30 jours tout juste passent ; une date dans le futur aussi, pour qu'une horloge remise en arrière ne bloque pas l'appli) ;
  5. après la lecture de la page, dans le même instantané en lecture seule : une borne de jeton ou de curseur sous l'**horizon de purge** (`purged_through`, lu dans la première requête de la page) : `410`, même à moins de 30 jours. Une telle borne a pu manquer la suppression d'une ligne dont la marque est purgée depuis. Lire l'horizon dans l'instantané de la page, et non avant, empêche qu'une purge validée entre les contrôles et la page laisse passer ce jeton (E4-05, change `edit-and-delete`).
- Sur `410 sync-expired`, l'appli resynchronise tout, sans jeton ; sa copie reste lisible jusqu'au remplacement (RG-98, [Hors ligne](#hors-ligne)). Limite : une base remise en place à la main garde son époque, et n'est plus reconnue une fois que de nouvelles écritures ont dépassé la borne du jeton ; une restauration part donc toujours d'une sauvegarde ([runbook NAS](runbook-nas.md#restaurer-une-sauvegarde)).
- **Contenu** : un élément est l'`Item` complet, jamais `content_text` ; une catégorie porte `display_color` (sa couleur, sinon celle de la catégorie la plus proche au-dessus d'elle qui en a une, RG-59, sinon la **couleur par défaut** `#3F71D3`, le bleu de la palette, décidée par Ghislain le 7 décembre 2026, change `category-palette`), `display_icon` (son icône, sinon celle de la catégorie la plus proche au-dessus d'elle qui en a une, sinon `folder`, RG-130), `position` (sa place parmi ses catégories sœurs, ou nulle, RG-132) et `item_count` (ses éléments et ceux de toutes ses sous-catégories, à tous les niveaux, chacun une fois même s'il est dans plusieurs d'entre elles, RG-51) ; un tag, `item_count`. Les types de contenu sont partagés ([ADR-0022](adr/0022-preparation-multi-utilisateur.md)) : chaque synchronisation les porte tous, `item_count` ne comptant que les éléments de l'utilisateur, et `proposal_reason` compris, même écrit pour l'élément d'un autre utilisateur : c'est la [limite connue de la V1 des types proposés](#modèle-de-données), seule exception du test d'isolation. Les compteurs sont calculés à la lecture de la page.
- Ni `q`, ni un jeton, ni un curseur n'atteignent un log ni un corps d'erreur ([conventions du backend](dev/conventions-backend.md#logs)).

### Export Markdown

E4-10, change `markdown-export` (7 décembre 2026) ; RG-91, RG-92, [ADR-0007](adr/0007-fiche-json-source-de-verite.md). Les règles vivent dans `internal/export` ([conventions du backend](dev/conventions-backend.md#dépendances-entre-couches)), la lecture dans `store.ExportPage` ; les réponses exactes, dans le contrat (`exportArchive`). Rien de cette route n'atteint l'IA (RG-12).

**Contenu** — tous les éléments non supprimés de l'utilisateur, privés compris (RG-92), avec ou sans fiche ; jamais le contenu extrait, une couverture (RG-147 : une image capturée y est une fois, telle que capturée), la position de lecture, l'épingle ni les propositions de la revue. L'archive est écrite en flux dans la réponse et rien n'est écrit sur le disque du serveur (RG-91).

**Arborescence** :

```
hippo-export-2026-12-07/
├── images/<id de l'image>.<jpg|png|webp|heic>
├── À trier/<élément>.md
├── <catégorie racine>/<élément>.md
└── <catégorie racine>/<sous-catégorie>/…/<élément>.md
```

- Le dossier racine porte le nom de l'archive sans `.zip` : la date du jour à Paris, lue une fois au début de l'export, pour que l'en-tête `Content-Disposition` et le dossier ne chevauchent jamais minuit.
- Un élément a un seul fichier, dans le dossier de sa catégorie principale, active ou proposée, imbriqué comme les catégories, à n'importe quelle profondeur. Sans catégorie, ou si sa catégorie n'existe plus, il est dans `À trier/`. Une catégorie inconnue de l'arbre lu au début fait relire l'arbre une fois ; toujours inconnue, elle est tenue pour disparue.

**En-tête** (front matter YAML), clés dans cet ordre :

| Clé | Valeur | Absente |
| --- | --- | --- |
| `title` | titre affiché de l'élément, donc celui de l'utilisateur s'il a le sien (RG-163) | jamais |
| `url` | URL capturée | élément sans URL |
| `type` | nom du type de contenu | élément sans type, ou type fusionné |
| `type_key` | clé du type de contenu | élément sans type |
| `category` | noms des catégories, racine d'abord, tels qu'écrits | jamais ; `[]` dans À trier |
| `other_categories` | chemin de chaque catégorie secondaire, « Racine › Sous-catégorie », dans l'ordre des identifiants (RG-91) | élément sans catégorie secondaire ; une catégorie disparue n'y est pas |
| `tags` | noms des tags vivants, par nom | jamais ; `[]` sans tag |
| `captured_at` | date de capture, ISO 8601 UTC | jamais |
| `analyzed_at` | date d'analyse, ISO 8601 UTC | élément jamais analysé |
| `id` | ULID de l'élément | jamais |
| `private` | `true` ou `false` | jamais |

Chaque chaîne venue des données est écrite en chaîne JSON, qui est une chaîne YAML valide : un `:`, un guillemet, un saut de ligne ou `---` dans un titre ne cassent pas l'en-tête. Les noms y sont tels que stockés ; seuls les chemins sont nettoyés (ci-dessous).

**Fichier d'un élément**, dans cet ordre : l'en-tête, le titre en `# `, les images, la note de capture sous « Note de capture » (pour un élément `note`, son texte sous « Note »), ce qu'elle ajoute après « Noté par toi : », la fiche, ce qu'elle a fait laisser de côté après « Laissé de côté à ta demande : » (RG-155), les réponses aux demandes de la note sous « Cherché à ta demande » puis « Comparé à ta demande » (RG-158), son complément web sous « Trouvé sur le web » (RG-143), ses liens sous « Dans tes autres fiches » (RG-144), ce que l'utilisateur a écrit et qui n'a plus sa place dans la fiche sous « Noté par toi » (RG-165), les annotations sous « Annotations ». Une partie absente est omise avec son titre ; un élément sans fiche (en attente, en échec, privé jamais analysé) n'a donc pas de partie fiche (RG-91). UTF-8, fins de ligne LF, une ligne vide entre les parties.

**Fiche** — rendue depuis son JSON par **son propre `template`**, quel que soit le type actuel de l'élément (RG-60). Un champ nul ou une liste vide est omis avec son libellé (RG-42). Une fiche dont le template est inconnu, ou qui ne se décode pas, est écrite telle quelle dans un bloc de code `json`, sans rien perdre, avec l'avertissement `export fiche unreadable`. Le rendu de chaque exemple de fiche est un fichier attendu ([stratégie de test](dev/testing.md#fixtures-et-données-de-test)) ; un changement de schéma de fiche met le générateur à jour ([`docs/prompt/`](prompt/README.md)).

**Libellés et rendu** — ces libellés sont aussi ceux de la fiche de l'appli (E5-04) : ceux de `tech_article`, `tutorial` et `generic` ont été validés par Ghislain avec les maquettes de la fiche le 7 décembre 2026 (change `item-fiche`) ; l'appli reprend ce tableau tel quel pour les cinq autres templates.

| Partie de l'élément | Libellé | Rendu |
| --- | --- | --- |
| titre | — | `# <titre>` (une ligne, échappé) |
| image JPEG, PNG, WebP | — | `![Image](<chemin relatif>)` |
| image HEIC | — | lien `[Image (HEIC)](<chemin relatif>)` |
| fichier d'image absent | — | paragraphe « Image introuvable sur le serveur. » |
| note de capture (`link`, `image`) | `## Note de capture` | texte de l'utilisateur |
| texte d'un élément `note` | `## Note` | texte de l'utilisateur |
| ce que la note ajoute (`note_added`, avant la fiche) | « Noté par toi : » | paragraphe d'une ligne, texte de l'IA |
| ce que la note a fait laisser de côté (`note_left_out`, après la fiche) | « Laissé de côté à ta demande : » | paragraphe d'une ligne, texte de l'IA, avec un point final sauf après « … » ; rien sur la transcription ni sur l'original, que l'export ne contient pas |
| réponse à une recherche demandée (`requests`, `web`) | `## Cherché à ta demande` | la question, « Recherché et écrit par l'IA le <date> » (RG-145), puis les phrases et leurs sites, comme le complément web |
| réponse à une comparaison demandée (`requests`, `compare`) | `## Comparé à ta demande` | les mots cherchés, « Écrit par l'IA d'après tes fiches, le <date> », puis par fiche un tableau : une colonne vide pour le point comparé, « Ici », le titre de l'autre en texte (sans lien, comme ci-dessous), et « Ne le dit pas » dans une case vide. Une case tient sur une ligne ; un `\|` y est échappé, et une case qui en contient un ne garde pas ses marques de code. Une demande sans réponse n'est pas exportée |
| complément web | `## Trouvé sur le web` | « Recherché et écrit par l'IA le <date> », en toutes lettres et à l'heure de Paris (RG-145), puis par phrase son texte et, dessous, le nom de ses sites, chacun un lien vers sa page, séparés par une virgule |
| liens avec d'autres fiches | `## Dans tes autres fiches` | « Lien trouvé et phrase écrite par l'IA » (« Liens trouvés et phrases écrites par l'IA » à partir de deux ; RG-145), puis par lien sa phrase et « Complétée par « <titre> » » ou « Complète « <titre> » » ; le titre est du texte, sans lien vers l'autre fichier, dont le nom dépend du reste de l'archive |
| passages de l'utilisateur, dans la fiche (RG-164, change `fiche-passages`) | — | la fiche est celle qu'il lit : « (modifié par toi) » ou « (ajouté par toi) » après ses mots, « — Noté par toi : » avant une annotation, rien d'un passage retiré ; une section ou une étape de tutoriel dont il ne reste ni texte ni code disparaît avec son titre, les étapes suivantes renumérotées. Ses mots sont échappés comme un texte de l'IA |
| passages sans place dans la fiche (RG-165) | `## Noté par toi` | par passage, « À la place de : » ou « À propos de : » et le texte de Hippo sur une ligne (rien s'il est vide), ou « Ajouté par toi », puis ses mots |
| annotations | `## Annotations` | texte de l'utilisateur |

| Template | Champ | Libellé | Rendu |
| --- | --- | --- | --- |
| `tech_article` | `tldr` | `## En bref` | paragraphe |
| | `key_changes` | `## Ce qui change` | liste à puces |
| | `details` | — (le `heading` de chaque section) | par section : `## <heading>`, son paragraphe, ses blocs de code |
| | `versions` | `## Versions` | liste à puces `<nom> <version>` |
| | `pitfalls` | `## Pièges` | liste à puces |
| | `links` | `## Liens` | liste à puces de liens |
| `tutorial` | `goal` | `## Objectif` | paragraphe |
| | `prerequisites` | `## Prérequis` | liste à puces |
| | `steps` | `## Étapes` | par étape : `### <n>. <titre>`, son paragraphe, ses blocs de code |
| | `expected_result` | `## Résultat attendu` | paragraphe |
| | `troubleshooting` | `## Dépannage` | liste à puces |
| `tip` | `tip` | `## Astuce` | paragraphe |
| | `steps` | `## Étapes` | liste numérotée |
| | `materials` | `## Matériel` | liste à puces |
| | `warnings` | `## Précautions` | liste à puces |
| `recipe` | `servings`, `prep_minutes`, `cook_minutes` | — (haut de la fiche) | liste à puces `**Portions** : <servings>`, `**Préparation** : <n> min`, `**Cuisson** : <n> min` |
| | `ingredients` | `## Ingrédients` | liste à cocher `- [ ] <quantité> <nom> (<note>)`, quantité et note omises si nulles ; chaque suite d'ingrédients d'un même `group` non nul sous `### <group>` ; dès que la fiche a un groupe, chaque suite d'ingrédients sans groupe sous `### Autres ingrédients` ; une recette sans groupe garde une seule liste sans sous-titre |
| | `steps` | `## Étapes` | liste numérotée |
| | `tips` | `## Conseils` | liste à puces |
| `place` | `name`, `place_kind`, `city`, `address`, `maps_query` | — (haut de la fiche) | liste à puces `**Lieu** : <name>`, `**Type de lieu** : <place_kind>`, `**Ville** : <city>`, `**Adresse** : <address>`, puis le paragraphe `[Ouvrir dans Plans](https://maps.apple.com/?q=<maps_query encodé>)` |
| | `what_to_do` | `## À faire` | paragraphe |
| | `practical_info` | `## Infos pratiques` | liste à puces |
| | `best_time` | `## Meilleur moment` | paragraphe |
| | `website` | `## Site` | lien |
| `resource` | `name`, `url`, `pricing` | — (haut de la fiche) | liste à puces `**Nom** : <name>`, `**Lien** : <lien vers url>`, `**Prix ou licence** : <pricing>` |
| | `what_it_is` | `## C'est quoi` | paragraphe |
| | `use_cases` | `## Cas d'usage` | liste à puces |
| | `when_to_use` | `## Quand l'utiliser` | paragraphe |
| | `alternatives` | `## Alternatives` | liste à puces `**<name>** : <note>` (` : <note>` omis si nulle) |
| `note` | `idea` | `## L'idée` | paragraphe |
| | `key_points` | `## Points clés` | liste à puces |
| | `leads` | `## Pistes` | liste à puces |
| `generic` | `summary` | `## En bref` | paragraphe |
| | `sections` | — (le `heading` de chaque section) | par section : `## <heading>`, son paragraphe, ses blocs de code |
| | `key_points` | `## Points clés` | liste à puces |
| `tutorial`, `tip`, `recipe`, `place`, `resource`, `note` | `extra_sections` (sections libres, RG-103) | — (le `heading` de chaque section) | après le dernier champ du template, par section : `## <heading>`, son paragraphe, ses blocs de code |

Règles de rendu :

- **Texte d'une ligne** (titre, titre d'étape, première ligne d'une entrée de liste) : un saut de ligne devient une espace. **Paragraphe** : lignes gardées, chacune échappée. **Liste** : les lignes suivantes d'une entrée sont indentées sous elle et n'ouvrent pas d'entrée.
- **Lien** : `[libellé](url)` seulement pour `http://` et `https://`, espace, `<`, `>`, `(` et `)` encodés dans l'URL, libellé échappé ; toute autre URL est écrite en texte.
- **Bloc de code** : gardé octet pour octet, dans une clôture d'au moins 3 accents graves, plus longue que toute suite d'accents graves du code ; langue réduite à `[A-Za-z0-9_+#.-]` ; légende éventuelle en italique sous le bloc.
- **Texte de l'IA** (toute chaîne d'une fiche, et le titre) : écrit pour se lire comme du texte. Un début de ligne n'ouvre ni titre, ni liste, ni citation, ni tableau, ni ligne, ni bloc de code ; HTML, liens, liens wiki, tags, maths, commentaires, surlignage et barré sont échappés ; le gras (`**…**`) apparié et le code en ligne sont gardés. Des `\` visibles dans le fichier brut sont acceptés : Obsidian ne les affiche pas.
- **Texte de l'utilisateur** (note de capture, texte d'une note, annotations) : tel qu'écrit (RG-78), CRLF devenu LF ; une clôture de code laissée ouverte est refermée à sa fin, pour qu'elle n'avale pas la suite du fichier.

**Noms des dossiers et des fichiers** — nettoyés dans cet ordre :

1. Normalisation NFC (`naming.NFC`).
2. Chaque caractère de contrôle et chacun de `/ \ : * ? " < > | # ^ [ ]` devient `-` ; les caractères de format invisibles (espace sans chasse, marques de direction…) sont retirés.
3. Chaque suite d'espaces devient une espace.
4. Espaces et points retirés aux deux bouts : aucun nom caché, ni `.` ni `..`.
5. Coupe à 120 octets, entre deux caractères, puis nouveau retrait.
6. Un nom vide devient « Sans titre » (élément) ou « Sans nom » (catégorie).

Deux noms d'un même dossier qui ne diffèrent que par la casse ou la normalisation entrent en collision une fois extraits sur l'iPhone ; la clé de comparaison est `naming.FileKey` (approximation du système de fichiers APFS). Les catégories sont nommées d'abord, par id croissant dans un dossier : la plus petite garde le nom, les autres prennent ` (<id>)`. Les éléments sont nommés dans l'ordre de capture : le premier garde le nom, les suivants prennent ` (<6 derniers caractères de l'id>)`, l'id entier dans le cas improbable d'une nouvelle collision. À la racine, `images` et `À trier` sont réservés : une catégorie racine de ce nom prend ` (<id>)`. Un suffixe peut changer d'un export à l'autre quand l'élément qui gardait le nom est supprimé.

**Images** — chaque image d'un élément vivant est copiée octet pour octet, sans conversion, sous `images/<id de l'image>.<ext>` (extension tirée du type enregistré). Le fichier de l'élément la lie par un chemin relatif (`../` par niveau de dossier : un pour une catégorie racine et pour À trier, un de plus à chaque niveau en dessous) : JPEG, PNG et WebP s'affichent, HEIC est un lien (choix de Ghislain, 7 décembre 2026 ; qu'Obsidian affiche le HEIC n'est pas vérifié).

**Ordre d'écriture d'un élément** et suppressions pendant l'export :

1. Ouvrir **tous** les fichiers d'images de l'élément.
2. Écrire le fichier Markdown.
3. Copier chaque image depuis son fichier ouvert.
4. Fermer les fichiers.

Un fichier ouvert puis supprimé par une autre requête se lit encore en entier : l'élément est exporté tel que sa page l'a lu. Une ouverture qui ne trouve pas le fichier fait relire l'élément :

- **supprimé** depuis la lecture de sa page : l'élément est omis en entier (compté `skipped_items`) ; un élément supprimé avant la lecture de sa page n'est pas lu du tout ;
- **vivant** (invariant cassé : une ligne pointe vers un fichier absent) : l'élément est exporté sans cette image, avec « Image introuvable sur le serveur. » à sa place, l'avertissement `export image missing` et le compteur `missing_images`. L'export continue : l'image est déjà perdue sur le serveur, et interrompre rendrait toute la bibliothèque inexportable.

Toute autre erreur de lecture d'une image interrompt l'export. Un lien ou une note sans image supprimé après la lecture de sa page est exporté tel que lu. L'export n'est pas un instantané : chaque page est lue à son moment (un élément renommé ou déplacé pendant l'export apparaît comme sa page l'a lu) ; la sauvegarde, c'est RG-98.

**Transfert** :

- **Lecture par pages** : 50 éléments par page, dans l'ordre de capture croissant (`created_at`, puis `id`), chaque page dans sa propre transaction en lecture seule, pour ne pas retenir le WAL pendant un transfert de plusieurs minutes. Mémoire bornée, indépendante de la taille de la bibliothèque : moins de 10 Mo par export, à côté des 384 Mo du conteneur ([ADR-0038](adr/0038-limite-memoire-384-mo.md)). Fichiers Markdown compressés, images stockées sans compression (déjà compressées) ; zip64 au besoin.
- **Statut à l'avance** : l'arbre des catégories et la première page sont lus avant d'envoyer quoi que ce soit ; un échec à ce moment répond `500 about:blank`. Puis `200` et les en-têtes partent aussitôt, et l'archive suit élément par élément.
- **Échec après le premier octet** : la connexion est interrompue ([conventions du backend](dev/conventions-backend.md#erreurs)). Le client reçoit une erreur de transfert, et les octets reçus ne s'ouvrent pas comme une archive : le répertoire central du zip n'est écrit qu'en cas de succès.
- **Délais** : le transfert dure tant que le client accepte des octets, 2 h au plus ; il est interrompu après 2 min sans aucun octet accepté (un changement de chemin Tailscale passe ; une appli suspendue en arrière-plan est arrêtée). 2 h portent 2 Go à moins de 300 Ko/s. Mécanique : [conventions du backend](dev/conventions-backend.md#contrat-dapi).
- **Client parti** : l'export cesse de lire la base et les images.
- **`HEAD /api/export`** répond `200` et les en-têtes de l'export, sans lire les éléments (HTTP attend `HEAD` partout où `GET` est servi).
- **Exports simultanés** : permis, sans verrou ; chacun répond une archive complète.
- **Arrêt du service** : après les 10 s d'arrêt propre, un export en cours échoue et s'interrompt, ou la connexion est coupée par la fin du processus ; le client reçoit dans les deux cas une erreur de transfert.
- **Logs** : une ligne à la fin, terminée ou interrompue, avec des compteurs, des durées et une raison, jamais un contenu ([conventions du backend](dev/conventions-backend.md#logs)).

**Points à vérifier** : que `tailscale serve` transmette l'interruption au lieu d'une fin propre n'est pas vérifié. L'appli vérifie donc que l'archive enregistrée est complète (son répertoire central, que le serveur n'écrit qu'en cas de succès) avant d'ouvrir la feuille de partage : sinon l'export a échoué (E5-08, change `settings`, 7 décembre 2026). L'extraction de l'archive dans Fichiers et dans Obsidian est vérifiée à la QA groupée.

## Application mobile

Une appli de lecture avant tout : dix écrans, une extension de partage, un [widget de l'édition](#widget-de-lédition) et un template par type de contenu. La dernière colonne donne la story de la [backlog](backlog.md#e5--appli-mobile) qui apporte l'écran.

| Écran | Contenu | Story |
| --- | --- | --- |
| Aujourd'hui (écran d'ouverture) | La scène, qui suit la minute et dont la mascotte répond au doigt : la date du jour et une seule chose à faire, la « Revue de la nuit » quand elle attend (RG-70), sinon la fiche à reprendre (RG-101) ; la ligne de synchro ; alerte « Budget du mois atteint », tant que le budget est atteint (RG-81) ; bloc « À envoyer » tant qu'une capture attend (RG-06) ; puis blocs [édition du matin](#lédition-dans-lappli) (RG-122), « Reprendre la lecture » (RG-101) et « À lire » (RG-100), dont chaque carte se glisse et a un appui long, celles d'« À lire » en paquet, avec deux boutons sous lui ([ci-dessous](#application-mobile), RG-137) ; tout en bas, « Remonté à la surface », un élément oublié (RG-151) ; entre ces blocs, un fil d'encre ([ci-dessous](#application-mobile)) | E5-03 ; bloc de revue : E5-06 ; scène : E10-03 ; scène vivante et fil d'encre : E10-17 ; alerte de budget : E5-08 ; « À envoyer » : E5-05 ; édition : E8-03 ; gestes d'« À lire » : E9-07 ; paquet et tuiles : E10-16 ; ceux de « Reprendre la lecture » : E10-18 ; élément oublié : E10-03 |
| Bibliothèque | Ses [rayons](glossary.md#lecture-et-organisation) : bloc « À envoyer » (RG-06), accès avec leur nombre, catégories qui se déplient, types et tags ; appui long, ou menu ⋯ de leur liste : gérer catégories, types et tags. Ils ouvrent les listes : lignes compactes en tranches de date, filtres combinables ; appui long sur une ligne : les gestes de son élément. Recherche locale ; tirer pour rafraîchir ([ci-dessous](#application-mobile)) | E5-03, E5-07 ; « À envoyer » : E5-05 ; rayons et listes : E9-03 |
| Fiche | Template du type, progression de la lecture, reprise de position, « J'ai lu » et « Et maintenant ? » (RG-162), mentions (partiel, tronqué), épingle, annotations, titre, type, catégorie et tags modifiables, ouvrir l'original, réanalyser, supprimer | E5-04 : 7 décembre 2026 ([Fiche](#fiche)) ; fin d'une fiche : E10-22 |
| Plonger | Par-dessus les rayons de la Bibliothèque, hors ligne aussi : la mémoire du plus récent au plus ancien, un palier par période, trois éléments tirés pour la journée dans chacun, « Tout voir » pour la période entière, et un menu qui mène à une période (RG-152) ([ci-dessous](#application-mobile)) | E10-09 |
| Liste de courses | Ouverte depuis la Bibliothèque et depuis la fiche d'une recette, hors ligne aussi : ce qui reste à acheter par rayon du magasin, puis le panier (RG-109) ; une feuille y met une recette ([détail](#liste-de-courses-dans-lappli)) | E7-05 |
| Capture | Feuille « Capturer » : lien, note (dictée iOS possible) ou image de la photothèque, interrupteur « Privé » décoché ([ci-dessous](#application-mobile)) | E5-05 |
| Revue | Ouverte depuis la scène d'Aujourd'hui, en ligne seulement, carte par carte (RG-148) : les propositions d'abord (accepter, renommer, fusionner, un geste chacun), puis chaque élément analysé depuis la dernière revue, avec l'essentiel de sa fiche, « Plus tard », « Corriger » et « Bien rangé » ; toucher une carte ouvre la fiche entière ; « Liste » montre la même revue en liste ; « Terminer » | E5-06 ; en cartes : E10-07 ; carte tenue et fin de la revue : E10-17 ; « Plus tard » : E10-19 |
| Matins précédents | Ouvert depuis la fin du bloc de l'édition, hors ligne aussi : les éditions des 7 derniers jours, sauf celle qu'Aujourd'hui montre, chacune avec son jour et son nombre d'événements (RG-124) ([détail](#lédition-dans-lappli)) | E8-03 |
| Édition d'un matin | Ouverte depuis « Matins précédents » : l'édition entière, comme dans Aujourd'hui, sans « J'ai terminé » | E8-03 |
| Ta veille | Ouverte depuis la fin du bloc de l'édition ou depuis Réglages, en ligne seulement : les thèmes suivis et proposés, les sources et leur état, le coût des éditions du mois (RG-126, RG-127) ([détail](#ta-veille-dans-lappli)) | E8-05 |
| Réglages | Thème, taille du texte, état du serveur, file d'attente, coût du mois, accès à Ta veille, gestes de l'édition et d'« À lire », échecs à relancer, export | E5-08 ; version minimale : E5-03 ; gestes : E8-07, E9-07 |

**Navigation** (décidée avec Ghislain le 3 décembre 2026, change `library` ; deux onglets au lieu de trois depuis le 16 décembre 2026, change `library-shelves`) : une barre d'onglets native en bas (onglets natifs d'expo-router), avec deux onglets : Aujourd'hui, Bibliothèque. L'appli s'ouvre sur Aujourd'hui.

**Barres du bas** (change `glass-bars`, 25 décembre 2026, [ADR-0057](adr/0057-barres-flottantes-en-verre.md)) : les onglets quittent l'écran là où on lit ou trie (une fiche, la revue, un événement de l'édition, « Plonger » depuis le change `living-dive`), dans les deux onglets, et reviennent quand on en sort ; une feuille ouverte par-dessus ne les ramène pas. Quand une fiche retourne dans sa carte, ils reviennent avec elle, jamais pendant qu'on la tire sans la lâcher (change `cards-that-open`). À leur place, une seule barre flotte au-dessus de l'indicateur d'accueil, écartée des bords : ses contrôles sont dans le verre d'iOS, au thème de l'appli, ou sur une surface unie avec un bord quand l'iPhone n'a pas ce verre ou qu'iOS réduit la transparence (le réglage est suivi pendant que l'appli tourne) ; l'action principale est pleine, à l'encre. Un bouton répond une fois au doigt, par un seul mouvement ; ce qui n'est pas un bouton n'y répond pas. Derrière, la page se fond dans sa couleur, sauf dans « Plonger », dont la couleur change avec la profondeur : aucune bande ne traverse l'écran, et la fin du contenu s'arrête au-dessus de la barre. La barre monte à sa place à chaque fois qu'elle apparaît, et redescend quand elle quitte une page qui reste (la fin de la revue) ; ce qui est au-dessus d'elle est à sa place dès le premier dessin. En mouvement réduit, elle est là, ou partie, tout de suite, et les onglets partent sans glisser.

**Ce qui change se voit changer** (change `fluid-changes`, E10-25, 30 décembre 2026, [ADR-0051](adr/0051-reanimated-et-gesture-handler.md)) : dans une page déjà là, ce qui se déplie pousse la suite et la ramène en se repliant, et un toucher en route le reprend d'où il est ; une ligne qui part se replie à sa place, une ligne qui arrive se fait la sienne ; un choix glisse ou change de couleur, une coche se dessine ; le message d'une action redescend comme il est monté. L'état, lui, change aussitôt, pour VoiceOver comme pour le toucher. Une autre liste (filtre, recherche, première lecture) et plus de huit lignes à la fois (trente dans « Organiser ») sont là d'un coup, comme tout en mouvement réduit. Cas exacts : spec OpenSpec `app-motion`.

- Un onglet ou un bouton n'apparaît qu'avec son contenu. Le bouton Capture est arrivé avec le change `app-capture` (E5-05).
- En haut de chaque onglet, deux boutons : Capturer (＋), qui ouvre la feuille de capture, puis Réglages (⚙), qui ouvre Réglages en feuille ([ci-dessous](#application-mobile)). Une liste de la Bibliothèque montre Capturer puis Filtrer.

**États** : chaque onglet a une **ligne de synchro**, qui dit ce que vaut la copie locale ([états de la synchronisation](#hors-ligne)) et se tait quand tout va bien (change `today-pile`) : elle paraît quand une synchronisation dure plus de 2 s, échoue ou attend, et quand un changement n'est pas envoyé. La date de la copie reste dans Réglages (« Dernière synchro »). Sans aucune copie, l'onglet dit pourquoi il est vide ; avec une copie, une erreur garde le contenu affiché. Textes et cas exacts : specs OpenSpec `app-shell` (ligne, première synchronisation, serveur injoignable, Réglages), `library-shelves` (rayons), `library` (listes, tranches, recherche, filtres, listes vides), `today` (blocs, cartes, « Rien à lire »), `edition-screen` (édition du matin, matins précédents) et `news-choices-screen` (Ta veille).

**Couverture d'un élément dans l'appli** (RG-147, E10-04, change `item-covers`, 22 décembre 2026, et E10-11, change `image-covers`, 24 décembre 2026, pour les images capturées ; ce que Hippo garde : [Couverture d'un élément](#couverture-dun-élément)) :

- **Où** : sur toute la largeur des cartes d'« À lire », dont elle porte le titre (changes `today-scene` et `today-pile`) ; une vignette carrée à droite du titre de « Remonté à la surface » (64 points) et tout à droite d'une ligne d'une liste (44 points) ; en haut d'une carte de la revue, deux fois plus large que haute (change `review-deck`) ; sur toute la largeur de « Reprendre la lecture », dont elle porte le titre (change `today-scene`) ; en tête de la fiche, d'un bord à l'autre de l'écran, jamais plus haute que 16:9, terminée par la ligne d'encre, sans plein écran. Ni dans la liste de la revue, ni dans le widget. Aux tailles de texte d'accessibilité, les cartes et la ligne n'en montrent pas, ni de motif ; la fiche, si.
- **« Reprendre la lecture »** (RG-101, change `today-scene`, 24 décembre 2026) : une grande carte, pour la fiche lue en dernier parmi celles dont la place est gardée ; une fiche laissée tout en haut, à 0 %, n'y vient pas (change `fiche-read`). Sur l'image, en ivoire, « Reprendre la lecture » et le titre, dans la police des titres, sur trois lignes au plus aux tailles standard et entier dans le libellé ; une encre à 72 % les garde lisibles même sur une image blanche, et l'image grandit avec le titre. Dessous, sur la surface du thème : l'icône et le chemin entier de la catégorie, le type, « encore ~N min » ; l'icône du genre et le site, ou le genre sans site ; « En attente », « Échec », « À trier », l'épingle et le cadenas quand il y en a ; la barre et le pourcentage. Toute la carte ouvre la fiche, qui s'agrandit depuis elle et y retourne (iOS 18 et suivants ; avant, ou avec « Réduire les animations », une transition ordinaire). Quand la fiche y est revenue, la carte se pose : elle s'enfonce à peine, une fois, et un contour d'encre s'échappe de son bord, sans rien retenir. Si un autre élément a pris la place entre-temps, la fiche se referme au milieu de l'écran, jamais dans la carte d'un autre, et rien ne se pose (change `cards-that-open`). Aux tailles d'accessibilité, les mêmes mots sans image, le titre entier.
- **Les cartes d'« À lire »** (changes `today-scene` et `today-pile`) sont toutes grandes de la même façon : 160 points d'image au moins, le titre un peu plus petit (22 points), rien au-dessus de lui, et dessous ce que dit toute carte. Aux tailles d'accessibilité, aucune n'a d'image.
- **Sans couverture**, ou sur un élément copié avant elles (change `art-direction`, 24 décembre 2026) : à la même place, le motif de l'élément sur la couleur de sa catégorie (le sarcelle sans catégorie), avec l'icône de son genre. Même vignette sur une carte et une ligne ; sur « Reprendre la lecture » et les cartes d'« À lire », la même grande carte, l'icône au-dessus du titre ; dans la revue, un bandeau de 4:1, moitié moins haut qu'avec une couverture ; en tête de la fiche, un bandeau de 5:2, plus bas que le 16:9 de la plupart des couvertures, mais plus haut qu'une couverture très large (jusqu'à 4:1).
- **Une image capturée** a pour couverture sa petite copie : une carte, une ligne et la revue la montrent comme celle d'un lien, ou son motif tant qu'elle n'en a pas. Sa fiche montre l'image capturée elle-même, une seule fois, avec ou sans couverture, et jamais la copie ni le motif.
- **Pas chargée** (hors ligne et jamais vue) : ce même dessin, dans le cadre de l'image, sans message ; redemandée après la prochaine synchronisation réussie, comme l'image d'un élément image. Rien ne bouge quand l'image arrive ou manque.
- **Pendant la lecture** : une couverture qu'une synchronisation apporte à une fiche ouverte attend la prochaine ouverture, pour ne pas pousser le texte sous les yeux (RG-76). Sans fiche à lire, elle s'affiche aussitôt.
- **VoiceOver** ne la rencontre jamais, ni le motif ; ce qu'il lit d'une carte ou d'une ligne ne change pas.
- **Hors ligne** : gardée par le cache d'URL du système, comme les images capturées ([Fiche](#fiche)) ; iOS décide de sa taille et la vide, une couverture ancienne peut donc redevenir une icône.

**« À lire » en paquet** (RG-100, change `today-pile`, choisi par Ghislain sur maquette le 25 décembre 2026) — textes et cas exacts : spec OpenSpec `today`.

- **Une carte entière**, celle du dessus, et le haut des deux suivantes, qui sortent en éventail à mesure que le paquet monte dans l'écran ; la troisième est une feuille de la couleur de sa catégorie. Ni éventail avec « Réduire les animations », ni aux tailles d'accessibilité.
- **« 1 sur 5 › »**, sous le paquet, à droite des boutons : la place de la carte dans la liste, et un toucher qui passe à la suivante, par la gauche. Rien n'est écrit ; après la dernière revient la première. « 1 » est toujours l'élément le plus récent. Une carte seule n'en a pas. « Tout voir (N) » mène toujours à toute la liste.
- **Ce qui change dessous** : la carte du dessus reste là quand une autre quitte le paquet ; quand c'est elle, la suivante est déjà dessous, dessinée. Un élément capturé entre-temps vient devant, jamais sous un doigt posé sur la carte : il attend alors son tour. Rien n'est retenu d'un lancement à l'autre : le paquet commence par le plus récent.
- **VoiceOver** ne lit qu'une carte, celle du dessus, avec sa place, et passe aux autres par l'action « Suivante ».

**Aujourd'hui a du ressort** (change `today-pile`) : quand on défile vite, les blocs s'écartent un peu, comme dans la Bibliothèque, à partir de la première place du fil d'encre, puis se resserrent en une demi-seconde. La scène et ce qui la suit ne bougent pas. Rien de cela avec « Réduire les animations », ni aux tailles d'accessibilité, ni dans un matin précédent.

**Gestes sur une carte d'« À lire »** (RG-137, change `reading-gestures`, décidé avec Ghislain le 19 décembre 2026) — sur la carte du dessus du paquet d'« À lire », dans Aujourd'hui, avec le geste des cartes de la revue (change `today-pile`) ; celle de « Reprendre la lecture » a les siens, en fin de liste ; textes et cas exacts : spec OpenSpec `item-gestures`.

- **Toucher** une carte (change `cards-that-open`, 25 décembre 2026) ouvre sa fiche, qui s'agrandit depuis elle (iOS 18 et suivants ; avant, ou avec « Réduire les animations », une transition ordinaire). La page ne bouge pas tant que la fiche ne la couvre pas. L'élément est alors lu (RG-75) : sa carte a quitté le bloc, et la fiche se referme au milieu de l'écran, sur une page déjà à jour. Une carte touchée dès ce retour s'ouvre aussi, un instant plus tard et par une transition ordinaire.
- **Glisser** une carte vers la droite ou vers la gauche montre dessous la couleur, l'icône et le mot de l'action du côté : « Lu » / « Non lu » (accent), « Épingler » / « Ne plus épingler » (orange), « Annoter » et « Corriger » (gris). Relâchée au-delà du tiers de sa largeur, ou lancée, la carte fait l'action ; avant, elle revient. « Lu » l'emporte par son côté ; les autres actions la rendent à sa place. Un côté réglé sur « aucune » résiste. Par défaut : lu à droite, épingler à gauche ; sinon le réglage « Gestes de « À lire » » de Réglages que la copie tient, jamais celui de l'édition. L'action est celle que la carte montre au relâchement, pour l'élément tel que la copie le tient alors ; une carte qui quitte le bloc pendant son glissé (lue sur l'autre iPhone) ne fait rien. Avec « Réduire les animations », la carte s'efface sur place.
- **Deux boutons sous le paquet** (change `today-scene`, décidé avec Ghislain le 24 décembre 2026 ; une seule fois, pour la carte du dessus, depuis `today-pile`) font les mêmes actions, sans glisser : le premier, à gauche, celle du glissé vers la droite, le second celle du glissé vers la gauche, avec l'icône et le mot que le glissé montre, le même message et le même « Annuler » ; sur un élément épinglé, l'icône est l'épingle pleine, en accent, pour que son état se voie. Ils sont le pied discret de la carte : l'icône et le mot écrits sur la page, sans fond ni bord, alignés sur le texte de la carte et collés à elle ; un fond doux répond à l'appui. Un côté réglé sur « aucune » n'a pas de bouton. 44 points de haut au moins, jamais coupés : le second passe sous le premier quand les deux ne tiennent pas. Ils ne glissent pas avec la carte et n'ouvrent jamais l'élément. Après un appui sur l'un d'eux, le bloc ne prend aucun toucher pendant 0,4 s, car la carte suivante amène les siens sous le doigt : un double appui ne lit qu'un élément. L'« Annuler » de son message attend autant, car il peut arriver lui aussi sous le doigt ; celui d'un glissé, du menu ou de VoiceOver répond aussitôt. L'écran, lui, défile toujours. La même action peut être des deux côtés.
- **Ce que fait chaque action** : « Lu » et « Épingler » (ou leur contraire) passent par la [file d'écritures](#file-décritures), avec ou sans réseau (RG-102) ; un élément marqué lu sort du paquet, par le côté de son action, et le suivant est dessous ; un élément épinglé garde sa place. Un « Lu » que l'iPhone n'a pas pu garder rend la carte. « Annoter » et « Corriger » ouvrent la feuille Annotations ou la feuille [« Corriger »](#ranger-un-élément) de l'élément, sans message, la carte restant à sa place.
- **Message** : comme pour l'édition, au-dessus de la barre d'onglets, 5 s (10 s avec VoiceOver), annoncé, avec « Annuler » : « Lu. », « Non lu. », « Épinglé. », « Plus épinglé. ». « Annuler » remet l'élément comme avant : marqué lu depuis le bloc, il y revient, sur le dessus, à lire, sans position ni date de lecture (tout élément du bloc est à lire) ; hors ligne, le « Lu » ne quitte jamais l'iPhone.
- **Menu (appui long)** : « Ouvrir » (sa fiche, dans l'onglet Aujourd'hui, par une transition ordinaire), puis, dans l'ordre et sous les noms du menu de la fiche, « Épingler » ou « Ne plus épingler », « Annoter », « Marquer comme lu » ou « Marquer comme non lu », « Corriger… », quel que soit le réglage, avec ou sans réseau. Ni suppression, ni réanalyse, ni relance (RG-79).
- **VoiceOver** : la carte reste un seul bouton, qui ouvre l'élément ; ses actions sont celles du menu sans « Ouvrir ». Les deux boutons lui sont cachés : ils diraient deux fois la même action. Quand une carte quitte le bloc, le focus va à la carte qui a pris sa place, ou au titre « À lire » si aucune ne l'a prise et qu'il reste des cartes ; quand le bloc disparaît avec sa dernière carte (RG-100), l'appli ne déplace pas le focus : c'est iOS qui le place.
- **La carte de « Reprendre la lecture »** (RG-101, change `fiche-read`, 26 décembre 2026) se glisse aussi, sans boutons sous elle : des deux côtés, « Ne plus reprendre » (accent), quel que soit le réglage. Elle quitte le bloc, et la fiche laissée avant elle, s'il y en a une, la remplace. Son appui long donne « Ouvrir », « Épingler » ou « Ne plus épingler », « Annoter », « Marquer comme non lu », « Ne plus reprendre » et « Corriger… » ; VoiceOver a les mêmes actions, sans « Ouvrir », lit « laissé à 45 % » à la fin de la carte, et va à celle qui l'a remplacée. Le message est « Plus à reprendre. ». Son « Annuler », comme celui de « Non lu. » depuis cette carte, rend la place, au même pourcentage ([file d'écritures](#file-décritures)).

**Rayons de la Bibliothèque** (change `library-shelves`, E9-03, décidé avec Ghislain les 15 et 16 décembre 2026, RG-131) : la Bibliothèque s'ouvre sur eux, lus dans la copie locale.

- **Accès** : « À lire », « En cours », « Épinglés », « À trier », puis « Tous les éléments », chacun avec le nombre d'éléments de la liste qu'il ouvre, privés et en attente compris. « En cours » : les fiches lues dont la place est gardée (RG-75). Les quatre premiers sont côte à côte, deux par deux quand la largeur et la taille du texte couperaient un nom (change `library-tiles`).
- **Plonger dans ta mémoire** (RG-152, change `dive`) : une ligne sous « Tous les éléments », sans nombre, dès qu'un élément a une fiche ; elle ouvre « Plonger » par-dessus les rayons. VoiceOver ajoute « du plus récent au plus ancien ».
- **Liste de courses** (change `shopping-list`) : la ligne suivante, toujours là, avec le nombre de rangées qui restent à acheter, sans nombre tant que la liste n'a jamais été reçue ; elle ouvre [la liste](#liste-de-courses-dans-lappli).
- **Catégories** : les racines dans l'ordre de l'utilisateur (RG-132), repliées à chaque lancement. Toucher une catégorie qui a des sous-catégories la déplie sur place, sous elle « Tout Dev » (la catégorie entière) puis ses sous-catégories directes ; toucher une catégorie sans sous-catégorie ouvre sa page. « Tout replier », sous les catégories dès que l'une est dépliée, les replie toutes et ramène leur titre s'il avait quitté l'écran ; ce qui est déplié le reste tant que l'appli tourne. Le + à côté de « Catégories » en crée une (« Nouvelle catégorie » pour VoiceOver), à toutes les tailles de texte. Une catégorie créée est là aussitôt, à sa place ; ses gestes viennent avec la synchronisation (change `category-card`, 28 décembre 2026). Aux tailles de texte standard, les racines sont des tuiles, une ou deux par ligne selon la largeur et la taille du texte ; ce qu'une tuile déplie vient sous sa ligne, dans un panneau bordé de sa couleur (change `library-tiles`). Une tuile sans sous-catégorie ouvre sa page, qui s'agrandit depuis elle et y retourne (change `cards-that-open`, 25 décembre 2026 ; avant iOS 18, ou avec « Réduire les animations », une transition ordinaire) ; cette page se ferme par son bouton ou depuis le bord gauche, car la tirer synchronise. Pendant qu'elle s'agrandit, les tuiles voisines s'écartent, et elles reviennent avec les rayons ; la tuile où la page est revenue se pose comme « Reprendre la lecture ». Avec une transition ordinaire, rien ne s'écarte ni ne se pose.
- **Types et tags** : deux lignes repliées, avec leur nombre ; dépliées, chaque type et chaque tag porté par un élément, avec le sien. Un + à côté du mot « Types », tant que la ligne est dépliée, en crée un (« Nouveau type » pour VoiceOver) ; il ne vient jamais sous la flèche, et le nom, le nombre et la flèche ne bougent pas (change `signs-and-gestures`, 28 décembre 2026).
- **Propositions** : « Proposée » ou « Proposé » sur la ligne ; une ligne repliée dit celles qu'elle cache (« 2 proposées », « 1 proposé »).
- **Relief** (change `touch-and-depth`) : les tuiles sont posées comme des cartes, les accès et les groupes de lignes un peu plus bas, à toute heure la même lumière. Dans une liste, une ombre par tranche, sous sa dernière ligne.
- **Mouvement** (change `living-library`, 26 décembre 2026) : les nombres des tuiles roulent de 0 la première fois qu'on les voit, puis de leur dernière valeur quand ils changent. Quand on défile, les courbes d'une tuile glissent dedans, et les blocs s'écartent un peu si on va vite, puis se resserrent. Rien de tout cela avec « Réduire les animations ».
- **Mer** (même change, RG-131) : sous le dernier rayon, dès que « Plonger » est proposé. Trois vagues montent quand on y arrive, la mascotte nage (absente aux tailles d'accessibilité), « 347 choses dorment là-dessous. » (le nombre de « Tous les éléments ») et un bouton « Plonger dans ta mémoire ». Absente pendant une recherche.
- **Recherche** : elle porte sur toute la bibliothèque ; ses résultats prennent la place des rayons, avec « Filtrer ». Vidée, les rayons reviennent tels quels, et les filtres partent avec elle.

**Listes de la Bibliothèque** (même change) : une liste s'ouvre par-dessus les rayons et porte le nom de ce qui l'a ouverte : une catégorie, un type, un tag, « À lire », « En cours », « Épinglés », « À trier » ou « Tous les éléments ». Celle d'une période s'ouvre par-dessus « Plonger », qu'on retrouve en revenant (change `dive`).

- **Page d'une catégorie** : sous le titre, son icône, le chemin au-dessus d'elle et son nombre d'éléments (« Tech · 12 éléments »), puis « Tout » et ses sous-catégories directes, qui resserrent la liste sur l'une d'elles. Le tout est un en-tête dans la couleur de la catégorie, avec ses courbes, fini par la ligne d'encre ; la barre a sa couleur tant qu'il est là, puis celle de la page. Aux tailles d'accessibilité, il n'a pas de courbes et les sous-catégories viennent sous lui (change `library-tiles`). Son nombre roule quand la page s'ouvre et quand on la resserre ; ses courbes quittent l'écran moins vite que lui (change `living-library`). Elle suit la copie : une catégorie renommée ou recolorée change de titre et de couleur.
- **Menu ⋯** d'une catégorie, d'un type et d'un tag (changes `category-card` et `signs-and-gestures`, 28 décembre 2026) : dans la barre de leur liste, « Gérer la catégorie », « Gérer le type » ou « Gérer le tag » pour VoiceOver. Il a les gestes de l'appui long sur leur ligne des rayons, « Accepter » et « Supprimer » compris, avec les mêmes confirmations ; sur une proposition, il dit aussi pourquoi l'IA l'a proposée. La liste prend le nouveau nom à la synchronisation. Elle se ferme quand ce qu'elle nomme est supprimé ou fusionné depuis ce menu ; si c'est l'autre iPhone qui l'a fait, elle reste, sans le menu.
- **Appui long sur une ligne** (RG-137, change `signs-and-gestures`, 28 décembre 2026), dans une liste comme dans les résultats d'une recherche : le [menu d'une carte d'« À lire »](#application-mobile), avec les mêmes messages et « Annuler », et « Ne plus reprendre » tant que la place de la fiche est gardée. VoiceOver a les mêmes actions, sans « Ouvrir ». Une ligne ne se glisse pas, et rien n'y relance ni n'y réanalyse. En dernier, en rouge, **« Supprimer »** (change `delete-from-list`, 31 décembre 2026), que les cartes n'ont pas : la question de la fiche, puis la suppression pour de bon (RG-79), avec le réseau seulement et jamais en file. La ligne se replie dès que le serveur a répondu, et « Supprimé. » le dit, sans « Annuler » ; sans réponse, rien ne change et une alerte le dit. Hors ligne, la ligne du menu est grisée, avec « Disponible avec le réseau », que VoiceOver lit aussi. Pendant qu'une autre action attend le serveur : « Une autre action est en cours. Réessaie dans un instant. ». Un élément qui n'est plus de la liste en sort, un élément épinglé change de tranche, sans que la liste remonte ; le focus de VoiceOver va à la ligne qui a pris sa place, sinon à celle d'avant, et revient à la sienne après « Annuler ».
- **Tranches** : « Épinglés », « Cette semaine » (depuis lundi), « Plus tôt en décembre », puis un mois par tranche, avec son année quand ce n'est pas celle en cours. Le nombre d'une tranche est celui de la tranche entière. Une recherche garde l'ordre de pertinence, sans tranche ; « À trier » ne met pas les épinglés en tête (RG-77).
- **Liste d'une période** (RG-152, change `dive`, 24 décembre 2026) : « Tout voir » d'un palier de « Plonger » ouvre tous les éléments capturés dans sa période, en attente et en échec compris : autant que le palier en annonce. Elle en porte le nom (« Octobre 2025 »), et « Filtrer » y offre tout. « Novembre » s'arrête où commence la semaine en cours, quand celle-ci lui prend ses derniers jours ; « Cette semaine » n'a pas de fin : un élément daté dans le futur y est. Ses dates sont celles de son ouverture : restée ouverte quand la semaine change, elle garde les siennes.
- **Ligne** : l'icône de la catégorie (sinon du genre), le titre, « catégorie · site · temps », et à droite un point pour un élément à lire, une coche pour un élément lu, avec « 45 % » devant elle quand sa place est gardée, une épingle, un cadenas, puis la [couverture](#application-mobile) de l'élément, ou son motif ; « En attente », « Échec » et « À trier » sur leur propre ligne.
- **« Filtrer »** : une feuille pour Épinglés, À lire, En cours, Lu, À trier, la catégorie, le type et les tags, qui se combinent entre eux et avec la recherche (RG-96), sans ce que la liste nomme déjà. « Lu » montre aussi ce que montre « En cours » (RG-131). Les filtres actifs sont écrits au-dessus de la liste, tous visibles, et se retirent d'un toucher ; une autre liste s'ouvre sans filtre.

**Plonger** (RG-152, change `dive`, 24 décembre 2026) : un écran de la Bibliothèque, sur l'eau de la scène d'Aujourd'hui, lu en entier dans la copie locale ; textes et cas exacts : spec OpenSpec `dive`.

- **Palier** : le nom de sa période, son nombre d'éléments, trois cartes au plus, à gauche puis à droite, puis « Tout voir » s'il en contient davantage. « Tout voir » ouvre la liste de la période ; en revenant, « Plonger » est où on l'a laissé.
- **Carte** : la couverture de l'élément, ou son motif, qui porte en ivoire « Architecture · À lire » (ou « Lu », « Lu, laissé à 45 % »), l'épingle, le cadenas et le titre, sur trois lignes au plus. Une catégorie trop longue est coupée, jamais l'état ; « À trier » sans catégorie. Un seul bouton, qui ouvre la fiche : elle s'agrandit depuis la carte et y retourne, et la carte se pose, avec un contour ivoire, qui se voit sur l'eau (change `cards-that-open`). Pas de menu à l'appui long.
- **Barre** : « Plonger » en haut de l'écran, jusqu'à ce que le titre du premier palier soit passé dessous, puis le nom du palier où l'on est, dès que son haut atteint la barre : une période choisie dans le menu y a son nom aussitôt. À droite, dès deux paliers, le menu « Périodes » : « La surface », les périodes de l'année en cours, puis une ligne par année passée, qui s'ouvre sur ses mois. Choisir une période amène son titre juste sous la barre : l'écran défile si elle est à moins d'un écran, sinon il s'efface et revient au bon endroit, en un seul mouvement court ; aussitôt en mouvement réduit. De même pour « La surface ». Ni « Capturer », ni « Réglages ». Sous l'heure et les boutons, toujours l'eau et sa lumière, seules.
- **Lumière** : l'eau s'assombrit avec l'âge des paliers, du vert de la surface à la nuit du fond, quel que soit leur nombre d'éléments. Le même mois a la même couleur dans toute bibliothèque. Ce qui est écrit dessus se lit à 4,5:1 au moins à toute profondeur, sur un rayon et dans le halo aussi, dans les deux thèmes ; à 3:1 au moins sur un grain de poussière, plus petit qu'une lettre.
- **Rayons et poussière** (change `living-dive`, E10-17, 27 décembre 2026) : cinq rayons de lumière traversent la surface et ont disparu 900 points plus bas ; une poussière fine flotte à trois profondeurs, la plus proche allant le plus vite. Tout cela se repose quand on ne le voit pas, et au bout d'une minute. En mouvement réduit, les rayons sont immobiles et il n'y a pas de poussière.
- **Ligne et mascotte** : une ligne d'encre descend à côté des cartes et passe derrière elles. La mascotte plonge le long d'elle, par le défilement seul : elle s'arrête avec le doigt, et disparaît le temps d'un défilement trop rapide pour l'œil. Son corps ondule avec le chemin qu'elle fait, et de lui-même pendant une minute ; elle laisse derrière elle quelques bulles, et un halo l'entoure, plus fort à mesure qu'il fait sombre (change `living-dive`). En mouvement réduit, elle attend au fond, dans un halo immobile.
- **Fond** : la ligne finit sous la mascotte endormie, qui prend la place de celle qui plonge. Dessous, « Le fond de ta mémoire », « Ton plus ancien élément date du 3 novembre 2025. » (avec ou sans fiche, l'année si ce n'est pas celle en cours).
- **« Remonter »** (change `living-dive`) : une pilule de verre sombre qui flotte en bas de l'écran, au milieu, dès que rien du premier écran ne se voit plus, et toujours au fond ; « Remonter à la surface » pour VoiceOver. Les onglets quittent l'écran dans « Plonger ». Elle ramène en haut, comme « La surface » du menu : la page s'efface et revient en moins d'une demi-seconde, l'eau s'éclaircit derrière elle, la poussière coule et les rayons reviennent. À moins d'un écran, l'écran défile ; en mouvement réduit, on y est aussitôt. On reste dans « Plonger » : la flèche de la barre ramène à la Bibliothèque.
- **Rien à montrer** : ouvert par un lien alors qu'aucun élément n'a de fiche, « Rien au fond pour l'instant. », sur le fond du thème ; sans copie, ce que dit toute la Bibliothèque.
- **Aux tailles de texte d'accessibilité** : les mêmes paliers, des cartes aussi larges que l'écran, sans image, le titre entier, sur l'eau de la surface, sans ligne, mascotte, rayon, poussière ni halo ; la barre garde « Plonger », et « Remonter à la surface » finit la page au lieu de flotter.
- **VoiceOver** : le palier est un titre (« Octobre 2025, 34 éléments »), chaque carte un bouton (titre, chemin de la catégorie, épinglé, privé, état de lecture), puis « Tout voir, Octobre 2025 ».

**Capture** (change `app-capture`, E5-05, décidé avec Ghislain les 8 et 15 décembre 2026) : une feuille en pleine hauteur, ouverte par ＋ sur « Lien ».

- **Trois formes** : « Lien » (URL tapée ou « Coller »), « Note » (son texte seul, RG-07), « Image » (une photo, par le sélecteur d'iOS, ouvert aussitôt, sans demande d'accès, puis montrée entière, jamais coupée, au-dessus de « Image · HEIC · 2,4 Mo »). Un lien et une image prennent une « Note (facultative) » (RG-03). Changer de forme garde ce que chacune contient jusqu'à la fermeture ; seule la forme affichée est capturée. « Privé » est décoché à chaque ouverture (RG-10).
- **Amorces** (RG-158, change `capture-note`, 26 décembre 2026) : sous la note d'un lien ou d'une image, « Cherche… », « Compare avec… », « Surtout… » et « Sans… ». Chacune écrit le début d'une phrase à la fin de la note, sur une ligne à elle si la note a déjà un texte, et laisse le curseur après l'espace. Elles vont à la ligne quand elles ne tiennent pas, aucune n'est coupée. Aucune avec « Privé », dont rien ne part à l'IA (RG-12), ni pour la forme « Note », dont le texte est le contenu.
- **Vérifié avant la file** (RG-02) : une URL `http` ou `https` avec un hôte, que le serveur saurait lire (« Ce n'est pas un lien web. ») ; une photo HEIC, PNG, WebP ou JPEG, gardée telle quelle, jamais convertie (« Format non pris en charge : GIF… ») ; image de 20 Mo au plus, corps JSON d'un lien ou d'une note et note de capture d'une image de 1 Mo au plus, corps entier d'une image sous 21 Mo. Tailles en mégaoctets de 1 048 576 octets, une décimale arrondie au-dessus. Sinon « Enregistrer » est grisé et rien n'est gardé : un `413` n'arrive jamais à une capture en file.
- **« Enregistrer »** garde la capture sur l'iPhone, ferme la feuille sans attendre le réseau et lance l'envoi ([Captures à envoyer](#captures-à-envoyer)) ; si elle ne peut pas être gardée, « Enregistrement impossible » et la feuille reste telle quelle. Rien n'y change pendant l'enregistrement : ce qui est capturé est ce qui était affiché à l'appui. Fermer une feuille qui contient un texte ou une photo, par « Annuler » ou en la glissant, demande « Abandonner la capture ? » ; une photo non enregistrée ne laisse aucun fichier.
- **« À envoyer »** : dans Aujourd'hui, sous la scène, la ligne de synchro et l'alerte de budget (change `today-scene`), même avant la première synchronisation, et des rayons de la Bibliothèque, seulement sans recherche, jamais dans une liste. Une ligne par capture, dans l'ordre : l'URL sans `https://`, la première ligne de la note ou « Image · HEIC · 2,4 Mo », puis son état : « Pas encore envoyée · 09:38 », « Envoi… », « Envoyée » (acceptée, son élément pas encore synchronisé), « Refusée : » et la raison du serveur ; « Privée » devant pour une capture privée. Une nouvelle gardée n'y est pas tant que l'iPhone a son édition, dont l'événement la dit, sauf refusée (RG-06, RG-125). Absent sans capture ; dans aucun résultat ni compteur.
- **Toucher une ligne** ne l'ouvre pas : « Copier le lien » ou « Copier le texte » (rien pour une image, qui reste dans Photos) et « Retirer », sauf pendant l'envoi et une fois acceptée ; un retrait que l'iPhone ne peut pas écrire est dit (« Retrait impossible »).
- **Dit après « Enregistrer »** (change `capture-and-states`, 24 décembre 2026) : une fois la feuille fermée, un message au-dessus des onglets, lu par VoiceOver, dit ce qu'on sait de la capture ; le toucher le ferme. Une capture envoyée plus tard n'est pas redite : « À envoyer » la montre, puis son élément arrive.

  | Ce qu'on sait | Message |
  | --- | --- |
  | Acceptée par le serveur | « Enregistré. Hippo le range dans la nuit. » |
  | Acceptée, privée (RG-12) | « Enregistré. Privé : il attend dans À trier. » |
  | Déjà dans Hippo | aucun : « Déjà dans Hippo » le dit |
  | Refusée | « Hippo a refusé cette capture. La raison est dans « À envoyer ». » |
  | Aucune réponse 1,5 s après avoir été gardée, envoi en cours | « Envoi en cours… », puis le refus de cet envoi, ou « Gardé sur l'iPhone. Il partira dès que possible. » s'il s'arrête sans réponse ; acceptée, rien de plus |
  | Aucune réponse 1,5 s après avoir été gardée, rien ne part | « Gardé sur l'iPhone. Il partira dès que possible. » |
  | Retirée d'« À envoyer » avant | aucun |

- **Dit une fois** : « Déjà dans Hippo » pour un doublon certain (RG-04, RG-15), avec « Ouvrir » quand la copie contient l'élément et qu'aucune feuille n'est ouverte ; « Une image n'a pas pu partir » quand iOS a effacé la photo avant l'envoi (RG-06).

Textes et cas exacts : specs OpenSpec `capture-screen`, `today` et `library`.

**Gestion du classement** (change `explore`, E5-07) : par un appui long sur les rayons de la Bibliothèque, par le menu ⋯ de la liste d'une catégorie, d'un type ou d'un tag (change `signs-and-gestures`), et depuis la revue pour les propositions (E5-06, [ci-dessous](#application-mobile)), l'utilisateur crée, modifie, déplace, accepte, fusionne et supprime les catégories, crée, modifie, accepte, fusionne et supprime les types, renomme et fusionne les tags (RG-56). Chaque geste s'écrit **en ligne** sur le serveur par les routes de gestion, puis l'appli demande une synchronisation : la copie locale montre le changement une fois la synchronisation appliquée, jamais avant ; ces gestes n'écrivent jamais la copie eux-mêmes (seules les écritures d'un élément passent par la [file d'écritures](#file-décritures)). Sans réseau, le geste est refusé (« Pas de réseau ») et rien n'est mis en attente. Une fusion et une suppression demandent une confirmation : elles ne s'annulent pas, seule la restauration d'une sauvegarde ramène en arrière (RG-98). Textes et cas exacts : specs OpenSpec `library-shelves` et `classification-actions`.

- **Types** (RG-57, RG-72, change `content-type-create`, E9-08, 22 décembre 2026) : « Nouveau type » et « Modifier… » ouvrent la même feuille, avec « Nom » et « Quand l'utiliser (facultatif) » ; elle dit que l'IA lit les deux et, pour un type sans format à lui, que ses éléments prennent une fiche générique. Seul ce qui a changé est envoyé, avec ce qu'une modification sans réponse portait déjà. Fermer la feuille avec un changement demande « Abandonner tes changements ? », comme la carte d'une catégorie. Un type proposé y montre aussi la raison de l'IA, jamais recopiée dans la phrase (RG-12). « Fusionner dans… » n'est offert que sur un type sans format à lui, « Supprimer » que si la copie le voit en plus sans élément ; le serveur, qui compte ceux de tous les utilisateurs, décide.
- **La carte d'une catégorie** (change `category-card`, 28 décembre 2026) : une seule feuille, de toute la hauteur, crée, modifie et déplace une catégorie. En haut, un en-tête à sa couleur montre son chemin, son nom, son icône et sa description, et change à mesure qu'on choisit. Dessous, deux onglets : « Où la mettre » et « Couleur et icône ». « Nouvelle catégorie », « Nouvelle sous-catégorie » et « Déplacer vers… » ouvrent le premier, « Modifier… » le second.
  - **Son bouton seul écrit**, en une fois, et seulement ce qui a changé. Quand il manque quelque chose, il le dit à la place : « Donne-lui un nom », « Choisis où la mettre », « « Tests » existe déjà ici ». Le toucher mène alors à ce qui manque. La touche retour du clavier n'écrit jamais.
  - **« Où la mettre »** montre tout l'arbre déplié, avec la catégorie elle-même, sous la place choisie (« Nouvelle » ou « Ici »). Toucher « Premier niveau » ou une catégorie l'y fait glisser. Un champ cherche une place par son nom ; pendant qu'on y tape, l'en-tête laisse sa place à ce qui est trouvé, et les onglets restent. La liste s'ouvre là où est la catégorie. Une place qui disparaît pendant que la carte est ouverte n'est pas remplacée : il faut en choisir une autre.
  - **Une fois créée**, la catégorie est tout de suite à sa place. Depuis les rayons, les catégories au-dessus d'elle se déplient et la liste va jusqu'à elle ; l'en-tête de la carte rétrécit et s'y pose, en un peu plus d'une demi-seconde. Depuis « Ranger », il se pose sur sa ligne. On n'attend pas ce mouvement, et il n'a pas lieu en mouvement réduit, avec VoiceOver, ni quand la place n'est pas à l'écran.
  - **Fermer** avec un changement demande « Abandonner tes changements ? ». Un refus ou une absence de réseau laisse la carte ouverte, avec tout ce qu'elle contient. Une catégorie disparue entre-temps la ferme.
- **« Déplacer vers… »** (RG-132, changes `category-order` et `category-card`) : dans le menu d'une catégorie qui a une autre place possible, ouvre sa carte sur « Où la mettre ». Le déplacement part avec « Enregistrer », et non plus au toucher : on peut donc y renoncer. Un message dit où elle est passée, et les rayons déplient sa nouvelle catégorie parente. Elle vient à la fin de catégories sœurs rangées, à sa place alphabétique sinon. Un nom déjà pris est dit et laisse la carte ouverte.
- **« Organiser »** (RG-132, change `category-order`) : à côté de « Catégories » sur les rayons, dès que la copie tient deux catégories. Un plein écran montre tout l'arbre, déplié comme sur les rayons. Une catégorie se glisse par sa poignée, avec tout ce qu'elle contient : entre deux autres, elle se range là ; sur une autre, elle y entre ; sous la dernière ligne, elle devient la dernière racine. Une catégorie repliée se déplie quand on s'arrête dessus, et la liste défile près de ses bords. VoiceOver a « Monter », « Descendre » et « Déplacer vers… » à la place du glissement, et dit chaque changement.
  - **Enregistrer** : « Terminé » envoie en une fois les catégories déplacées et les ordres changés, et eux seuls (`PATCH /api/categories`) ; sans changement, rien ne part. « Annuler » laisse tout comme avant ; toute autre sortie demande « Abandonner ton rangement ? ».
  - **Refus ou pas de réponse** : le rangement reste à l'écran et peut repartir. Si la copie change entre-temps, l'écran montre ce qu'elle apporte, avec ce que l'utilisateur a fait par-dessus ; un déplacement devenu impossible (sa catégorie ou sa nouvelle catégorie parente a disparu, ou une boucle) est retiré et dit une fois. Un nom déjà pris est refusé dès la dépose.
  - Textes et cas exacts : spec OpenSpec `category-arrangement`.

**Catégories à tous les niveaux** (RG-51, change `category-levels`, décidé avec Ghislain le 16 décembre 2026) :

- **Listes** : les rayons dépliés, « Organiser », « Où la mettre », « Fusionner dans… », « Ranger » et le filtre par catégorie montrent toutes les catégories de la copie dans le même ordre, celui de l'utilisateur (RG-132, change `category-order`), chacune suivie de celles sous elle : parmi des catégories sœurs, celles qui ont une position d'abord, puis les autres par nom. Les sous-catégories d'une page suivent le même ordre. Le retrait grandit jusqu'au cinquième niveau, puis ne bouge plus ; son pas est plus petit aux tailles de texte d'accessibilité ; un nom trop long passe à la ligne, jamais coupé. Dans chacune de ces listes, VoiceOver lit après le nom d'une sous-catégorie le chemin au-dessus d'elle (« Java & Spring, dans Tech › Dev, 2 éléments ») : deux catégories de même nom se distinguent.
- **Filtre et compteurs** : une catégorie prend ses éléments et ceux de toutes ses sous-catégories.
- **Gestes** : « Nouvelle sous-catégorie » est offerte sur toute catégorie ; « Supprimer », seulement sur celle que la copie voit sans élément ni sous-catégorie. « Où la mettre » et « Fusionner dans… » offrent toutes les catégories, sauf elle-même et celles sous elle. Une catégorie qui a des sous-catégories se déplace avec elles (« Ses sous-catégories la suivent. ») ; une boucle que la copie n'a pas vue est refusée par le serveur (`category-loop`), et la carte reste ouverte.
- **Couleur** (RG-59) : une sous-catégorie prend celle de sa catégorie parente tant qu'on ne lui en choisit pas une ; « Comme Tech », à côté du titre « Couleur », y revient, et aucune couleur à elle n'est envoyée. Une catégorie racine nouvelle reçoit la couleur que le moins de racines montrent : la carte la montre, et l'envoie (change `category-card`).
- **Chemin** : une carte, une fiche, la revue, « Échecs » et « Reprendre la lecture » montrent le chemin entier de la catégorie.

**Icônes des catégories** (RG-130, change `category-icons`, décidé avec Ghislain le 16 décembre 2026) :

- **Où** : sur les rayons, dans « Ranger », le filtre, « Fusionner dans… », « Où la mettre » et « Organiser », à côté de chaque catégorie (dans un carré teinté pour une racine, nue et plus petite pour une sous-catégorie) ; sur une carte, une fiche, la revue et « Échecs », à côté du chemin ; à gauche d'une ligne d'une liste de la Bibliothèque, dans son carré à tout niveau. Toujours dans la couleur de la catégorie, jamais lue par VoiceOver. Formes et tailles : [conventions](dev/conventions-app.md#icône-dune-catégorie).
- **Choisir** : l'onglet « Couleur et icône » de la carte finit par « Icône », une grille de toutes les icônes de la liste, chacune avec un nom lu par VoiceOver ; un cadre marque celle choisie. Une sous-catégorie a aussi « Comme Tech », du nom de sa catégorie parente, qui n'envoie aucune icône à elle. Comme le reste de la carte, l'icône n'est envoyée que si elle a changé, et la changer n'accepte pas une proposition.
- **Icône inconnue** de l'appli, ajoutée par un serveur plus récent : le dossier est dessiné, rien n'est choisi dans la grille, et elle reste telle quelle tant que l'utilisateur n'en choisit pas une autre.

**Icônes des gestes et des états** (change `signs-and-gestures`, 28 décembre 2026) : celles-ci ont partout le même sens, toujours à côté de leur mot, et VoiceOver ne lit que le mot.

- **L'horloge** ne dit que ce qui attend : « En attente », « Plus tard », une carte de la revue remise à plus tard.
- **Le cercle** dit la lecture : vide, « Marquer comme non lu » ; à moitié plein, ce qui est en cours (l'accès « En cours », « Reprendre la lecture ») ; coché, « Marquer comme lu » ; barré d'une croix, « Ne plus reprendre ».
- **Le livre** est celui de l'accès « À lire » : « Garder à lire » le porte aussi, plein une fois fait.

**Revue de la nuit** (change `review`, E5-06, décidé avec Ghislain le 7 décembre 2026) :

- **Le bloc d'Aujourd'hui** est ce que dit d'abord la scène du haut de l'écran (change `today-scene`, E10-03, 24 décembre 2026) : « Revue de la nuit », « J'ai rangé 6 éléments. », « 1 catégorie et 1 type proposés », et « Faire la revue », qui ouvre l'écran. Il est lu dans la copie locale seulement, donc visible hors ligne. Il apparaît dès qu'un élément de la copie a été analysé après la date de revue de la copie (tout élément analysé avant une première revue), et compte ces éléments et les propositions de la copie ; rien n'en est jamais coupé. Sans un tel élément, il est absent, même s'il reste des propositions (RG-73, RG-100) ; tant que la copie ne connaît pas la date de revue, aussi. La scène dit alors la fiche à reprendre (RG-101 : « Tu en étais à 42 % de « Spring Boot ». », « Reprendre »), sinon la date seule. Privée, elle a son cadenas à côté de la phrase, et le bouton le dit à VoiceOver. « Rien à lire » ne regarde que les deux blocs de lecture et l'édition du matin : une édition à lire suffit à l'écarter.
- **L'ouverture de la revue** (change `rising-sea`, E10-17, 28 décembre 2026) : au toucher de « Faire la revue », la mer de la scène monte, aux couleurs de l'heure, et couvre tout l'écran, barres comprises, en moins d'une demi-seconde ; la mascotte y plonge en travers. La revue s'ouvre dessous, déjà demandée au serveur depuis le toucher ; la mer redescend et ses cartes sortent de l'eau, prêtes à répondre au doigt avant qu'elle soit partie. Rien ne la retient : elle redescend dès que la revue est là avec sa réponse, 260 ms au plus après avoir tout couvert ; sans réponse, sur « Chargement de la revue… », et sans réseau, sur ce que la revue en dit. Un autre écran venu pendant qu'elle monte, par une notification ou un lien, reste devant : la revue ne s'ouvre pas. Le retour se fait sans elle, par le bouton ou le bord gauche. En mouvement réduit, avec VoiceOver ou par un lien, la revue s'ouvre aussitôt, sans la mer. Textes et cas exacts : spec OpenSpec `rising-sea`.
- **La scène à la minute** (change `living-today`, E10-17, 25 décembre 2026) : les couleurs du ciel et de la mer sont celles de la nuit jusqu'à 05:00, de l'aube à 06:40, du matin à 08:40, de l'après-midi à 14:00, du soir à 18:30, du crépuscule à 20:35, de la nuit dès 22:00. Entre deux, elles glissent de l'une à l'autre, minute par minute. Une exception, en thème clair : le haut du ciel change d'un coup à 07:10 et à 19:44, car aucun texte ne se lirait sur les gris du milieu. En thème sombre, le ciel est sombre à toute heure. Le soleil se couche avant que la lune se lève, et l'inverse le matin ; les étoiles scintillent, la lumière brille sur les vagues sous l'astre et, de jour, des bandes d'ombre passent dans l'eau.
- **La mascotte de la scène** (même change) : elle dort dès 21:30, s'éveille à 06:00, lit de 11:00 à 18:00. Éveillée ou en train de lire, son corps ondule du cou à la queue ; endormie, elle respire. Touchée, elle répond de quatre façons, à tour de rôle : un tour sur elle-même, des bulles en s'étirant, un plongeon, un balancement. Chaque toucher fait un rond sur l'eau et une petite vibration, même pendant une réponse, qui va toujours au bout. Elle ne répond plus au-delà de 60 points de défilement, n'ouvre rien, et VoiceOver ne la rencontre pas. Des bulles montent aussi là où le défilement la fait passer sous l'eau, moins quand elle remonte. En mouvement réduit, ni réponse, ni vibration, ni bulle.
- **La scène au défilement** (change `today-scene`, 24 décembre 2026) : la mascotte plonge derrière la première vague et revient quand on remonte. Sous l'heure et les deux boutons, il y a toujours une seule couleur, où ils se lisent à 4,5:1 au moins, où que la page s'arrête : d'abord le haut du ciel, sous lequel la scène passe ; puis, une fois la dernière vague passée, l'eau, d'elle-même en 200 ms, avec « Aujourd'hui », « Capturer », « Réglages » et l'heure en ivoire. À la fin de la scène, la ligne d'encre termine cette eau, et la page glisse dessous. « J'ai terminé » ramène en haut, où la mascotte saute une fois. Tout ce qui bouge de soi-même dans la scène s'arrête au bout d'une minute, et dès qu'on ne le voit plus. Les sections de l'édition et « Reprendre la lecture », sous l'écran à l'ouverture, entrent la première fois qu'on les atteint. En mouvement réduit, rien ne bouge et l'eau vient d'un coup.
- **Le fil d'encre** (change `living-today`, E10-17, 25 décembre 2026) : un trait traverse la page avant l'édition, entre ses sections, puis avant « Reprendre la lecture », « À lire » et « Remonté à la surface », vers la gauche puis vers la droite, comme une seule ligne qui passerait derrière les blocs. Jamais derrière un texte ; un bloc absent n'a pas de fil. Le défilement le dessine : sa pointe reste à la même hauteur de l'écran, s'arrête avec le doigt et remonte avec lui ; à la fin de la page, le fil est entier. À sa pointe nage une petite mascotte, seulement une fois celle de la scène passée sous la barre ; elle disparaît tant que la page file trop vite pour l'œil. Les matins précédents n'ont pas de fil. En mouvement réduit, il est entier et immobile, sans mascotte ; aux tailles de texte d'accessibilité, il n'y en a pas, et les blocs gardent leur écart d'avant. VoiceOver ne le rencontre pas. Cas exacts : spec OpenSpec `today-thread`.
- **Le relief et la goutte d'encre** (change `touch-and-depth`, 25 décembre 2026) : les cartes, la ligne d'une édition lue, « À envoyer » et l'alerte de budget sont posées au-dessus de la page, et baissent d'un niveau sous le doigt. Leur ombre s'éloigne du soleil ou de la lune de la scène, plus longue et plus douce quand il est bas : à droite le matin, à gauche le soir, un peu à chaque minute. Les événements de l'édition restent à plat : des lignes écrites sur la page. Dans toute l'appli, ce qui ouvre quelque chose répond au doigt par une goutte d'encre qui s'étale de l'endroit touché, puis disparaît en moins d'une demi-seconde ; pas un texte ou une icône seuls, ni une barre en verre. En mouvement réduit, pas de goutte ; les ombres suivent le soleil. Cas exacts : specs OpenSpec `app-motion` et `ink-relief`.
- **Les titres et leur trait** (même change) : le titre de l'édition monte de derrière sa ligne quand on le voit pour la première fois, donc après l'écran de lancement ; ceux de ses sections, « À lire » et « Remonté à la surface » montent quand le défilement atteint leur bloc. « À lire » entre désormais avec sa tête, « Tout voir » compris. Sous le titre de l'édition, « À lire » et « Remonté à la surface », un trait d'encre se tire à mesure que le titre monte dans l'écran, son point en dernier (change `fiche-end`), et se retire avec lui ; à la fin de la page, tous sont entiers. Un matin précédent n'a ni l'un ni l'autre. En mouvement réduit, tout est en place et entier.
- **« Remonté à la surface »** (RG-151, change `today-scene`, 24 décembre 2026) : le dernier bloc d'Aujourd'hui, un seul élément par jour. Sa carte a la forme des petites cartes d'« À lire », avec en plus « Capturé il y a 2 mois, toujours à lire » (en mois, puis en années : le plus jeune en est à un mois) ; ni glissement, ni appui long, ni boutons. La toucher ouvre sa fiche, qui s'agrandit depuis elle comme celle d'une carte d'« À lire » (change `cards-that-open`) ; l'élément est alors lu (RG-75) : au retour, un autre a pris sa place, et il est dans « Reprendre la lecture » si la sienne est gardée. Sans élément oublié, ni bloc ni titre ([tirage](#hors-ligne)).
- **La bouteille à la mer** (RG-167, change `sea-fantasies`, E10-27, choisie par Ghislain sur maquette le 30 décembre 2026) : certains dimanches, une bouteille flotte sur la mer de la scène, du côté où la mascotte n'est pas. Elle rend un élément lu il y a plus de 30 jours (l'avoir ouvert suffit), autre que celui de « Reprendre la lecture », avec son cadenas s'il est privé. La toucher déplie sous la scène la carte de l'élément qu'elle rend, « Lu le 14 mars, et gardé depuis » ; toucher la carte ouvre sa fiche, toucher encore la bouteille replie la carte. Rien d'autre ne parle d'elle : ni nombre, ni pastille, ni notification. En mouvement réduit, elle ne bouge pas.
- **La vraie lune** (même change) : la lune de la scène, la nuit, a la phase de cette heure-là, calculée sur l'iPhone. Celle de la nuit qui termine la revue aussi, avec son nom dessous (« Dernier quartier »).
- **L'écran Revue** lit `GET /api/review` une fois par ouverture, jamais après un geste : la borne envoyée est celle de la revue vue (RG-71). Sans réseau, il dit « Pas de réseau » avec « Réessayer » ; rien de neuf : « Rien de neuf », « Terminer » restant offert. Les éléments et leur ordre viennent de la revue ; ce qu'une carte ou une ligne montre (catégorie, « Aussi dans … », type, tags, badges « Proposée » et « Proposé ») vient de la copie et suit chaque synchronisation.
- **Carte par carte** (RG-148, change `review-deck`, E10-07) : une carte à la fois, sous « 6 éléments rangés depuis ta revue de vendredi, 08:12 », avec « Précédente », sa place (« 3 sur 12 ») et « Liste ». L'ordre est fixé à l'ouverture : propositions (catégories puis types), puis éléments qui demandent un regard, puis les autres ; une correction ne change pas cet ordre, seul « Plus tard » remet une carte en bas de la pile. La carte d'un élément montre sa couverture, où il est rangé, ses états (« Contenu partiel » compris), son titre, son site et son type, ses tags, l'essentiel de sa fiche (6 lignes au plus aux tailles de texte standard, entier aux tailles d'accessibilité et pour VoiceOver) et « Lire la fiche entière · 5 sections » : le nombre de titres que la fiche montre en plus de l'essentiel, sans nombre quand il n'y en a pas ou qu'on ne le connaît pas.
- **L'essentiel** est le champ que chaque template met en premier : `tldr`, le but d'un tuto, l'astuce, « À faire » d'un lieu, « C'est quoi » d'une ressource, l'idée d'une note, le résumé d'une fiche générique ; pour une recette, sa taille (« 4 personnes · 12 ingrédients · 8 étapes »), ce qu'elle ne dit pas étant omis. Rien n'est écrit par l'IA pour la carte.
- **Les boutons** flottent en bas de l'écran, sans onglets (« Barres du bas », plus haut) : « Plus tard » et « Corriger » dans une même pastille de verre, l'icône au-dessus du mot, puis « Bien rangé » plein, à l'encre, aussi large qu'elle. Aux tailles d'accessibilité, ils suivent la carte dans le défilement, sans fondu. Sur un élément, « Plus tard » (ci-dessous), « Corriger » (la feuille [« Corriger »](#ranger-un-élément) s'ouvre au-dessus) et « Bien rangé » (carte suivante, rien n'est envoyé ni mis en file) ; sur une proposition, « Plus tard », qui devient « Suivante » une fois traitée. Pendant qu'une écriture attend, « Envoi au serveur… » prend la place de la ligne du compte : ni la carte ni la rangée ne bougent. Après la dernière carte, les boutons descendent sous le bord de l'écran en même temps que la rangée prend leur place, et « Précédente » les fait remonter avec la carte.
- **Une carte tenue** (change `living-review`) penche vers le doigt, se rapproche un peu et son ombre s'allonge ; une lumière suit le doigt sur sa couverture, et ses courbes d'encre glissent. Lâchée, elle redevient plate. Un défilement qui commence sur elle ne la fait pas pencher. En mouvement réduit, elle reste plate et devient grise sous le doigt. Derrière elle, on voit le bord des deux suivantes ; le nombre de sa place (« 3 sur 12 ») roule d'une carte à l'autre.
- **« Plus tard »** sur la carte d'un élément (RG-148, change `review-later`, E10-19, 28 décembre 2026) la remet en bas de la pile, sans rien envoyer ni garder : la place et le nombre de cartes ne changent pas. La pile s'écarte à droite, chaque carte bordée de la couleur de sa catégorie ; la carte sort à gauche, marquée « Remise à plus tard », et rentre dessous ; en 790 ms (change `living-strokes`, 29 décembre 2026), plus vite si l'on en repousse plusieurs de suite. Les boutons répondent pendant ce temps. « Remise en bas de la pile. », avec « Annuler », disparaît au geste suivant. Revenue devant, la carte dit « Remise à plus tard ». Repoussée une deuxième fois, ou seule dans la pile, elle part par le haut ; « Mise de côté jusqu'à la fin. » le dit, sauf quand la dernière page suit, qui le dit elle-même. « Précédente » défait la dernière chose faite, quelle qu'elle soit. Aucun glissé ne repousse une carte. En mouvement réduit et aux tailles d'accessibilité, la carte s'efface sur place.
- **Ce qui quitte la revue** (même change) : un élément supprimé pendant la revue n'a plus ni carte ni ligne dans la liste, et ne compte plus. De même pour un élément envoyé à l'analyse de la nuit, que la revue suivante ramène : « Analyse cette nuit. Elle reviendra demain. ». Depuis la fiche de sa carte, la carte reste entière jusqu'à ce que la fiche soit fermée, puis part : supprimée, elle se dissout sur place ; à réanalyser, elle s'en va par le haut. Une suppression ou une analyse refusée ne retire rien. Quand il ne reste rien, la dernière page se montre.
- **Glisser une carte** : elle suit le doigt, et le mot du côté apparaît avec la distance ; vers la droite, la carte suivante monte à sa place au même rythme, et redescend si la carte revient. Lâchée au-delà d'un tiers de la largeur, ou lancée, elle fait à droite ce que fait « Bien rangé » (« Plus tard » ou « Suivante » sur une proposition) et à gauche ce que fait « Corriger », puis revient ; une proposition ne va pas à gauche. Lâchée avant, ou relancée vers sa place, elle revient et rien ne se passe. Un geste n'écrit, ne supprime et ne termine rien. VoiceOver lit la place de la carte (« 3 sur 12 »), a les mêmes gestes en actions, plus « Plus tard » et « Précédente », et va à la nouvelle carte à chaque changement. La carte suivante est utilisable tout de suite, même pendant que l'autre part ; en mouvement réduit, celle qui part s'efface sur place.
- **Une carte rangée passe d'elle-même** (RG-148, change `filing-sheet`, 26 décembre 2026) : la feuille ouverte par « Corriger » depuis la carte (bouton, glissement ou VoiceOver), puis fermée par son bouton, même sans changement, la carte montre son nouveau rangement et part vers sa catégorie, comme avec « Bien rangé ». Elle part 420 ms après le retour à la revue, une fois la copie relue, et au bout de 800 ms dans tous les cas. Elle reste si la feuille est fermée autrement, si un changement n'a pas pu être gardé, ou si l'élément est rangé depuis sa fiche ou depuis la liste. Tout autre geste pendant l'attente l'arrête, même un doigt posé sur la carte : une seule carte passe, jamais sous un doigt. « Annuler », dans le message, remet le rangement et ramène la carte, si c'est la dernière passée ; pour un élément rangé depuis sa fiche ou depuis la liste, « Annuler » ne bouge aucune carte. Rien n'est enregistré comme revu (RG-71), et tout marche sans réseau.
- **La rangée des catégories**, sous la carte et au-dessus des boutons, posée sur le fondu de la page, sans bande derrière elle : les catégories racines **qui ont reçu une carte** de cette revue (change `filing-sheet`), dans l'ordre de la bibliothèque, chacune avec son icône et le nombre de ses cartes passées. Vide au début, elle garde sa place : aucune carte ne bouge quand une catégorie arrive. Six au plus, et ce qui tient dans la largeur ; au-delà, les dernières à avoir reçu une carte. Une carte passée va se ranger dans la sienne, qui apparaît à ce moment si elle n'y était pas, et les autres lui font de la place ; « Précédente » l'en fait revenir, et une catégorie qui n'a plus de carte s'en va. Dès le tiers franchi vers la droite, la catégorie visée ressort et grandit un peu, au besoin en apparaissant, et les autres pâlissent, leurs nombres restant lisibles ; quand la carte s'y pose, son encre s'y étale et son nombre roule ; un élément d'À trier ou une proposition sort par la droite. C'est une image : elle ne se touche pas, VoiceOver l'ignore. Absente aux tailles de texte d'accessibilité, quand il resterait moins de 320 points de haut à la carte, et dans une revue qui n'a que des propositions.
- **La fin de la revue** (change `living-review`, E10-17, 26 décembre 2026) : une fois la dernière carte posée dans sa catégorie, la nuit monte d'en bas et couvre l'écran : le ciel étoilé, la mer, et sur l'eau « Tout est vu », combien de propositions restent non traitées, « Tout est juste par défaut : corrige seulement ce qui est faux. » et « Terminer la revue ». Y arriver ne termine rien. La rangée des catégories part avec elle ; le compte, « Précédente », « Liste », « Terminer » et l'heure prennent ses couleurs quand son bord les passe. Elle ne prend aucun toucher tant qu'elle bouge, et son bouton n'est pas là où était « Bien rangé », sauf quand elle est plus haute que l'écran. « Précédente » la fait redescendre sous la carte qui revient ; « Liste » l'enlève. La première fois qu'une carte y mène, une seule vibration de réussite ; la première fois que la nuit monte, ses textes entrent en cascade, et la mascotte s'étire puis s'endort (rappelée avant de monter, elle n'a pas été vue : elle le fera la fois suivante, change `steady-motion`) ; en y revenant ou en rouvrant une revue déjà parcourue, elle dort déjà. Avec VoiceOver ou en mouvement réduit, la nuit est là d'un coup ; en mouvement réduit sans VoiceOver, elle ne répond qu'une demi-seconde plus tard : un second toucher sur « Bien rangé » ne termine jamais la revue. Trop haute pour l'écran, elle défile. Aux tailles d'accessibilité, la page reste simple, sans scène ni mascotte.
- **La fin, quand des cartes ont été mises de côté** (RG-148, change `review-later`) : la même page dit « Une fiche t'attend » ou « 2 fiches t'attendent », qu'elles restent dans la revue et qu'on les retrouve demain avec celles de la nuit, et combien de propositions restent non traitées. « Garder pour demain », en premier, ferme la revue sans rien envoyer ; « Terminer quand même » la termine, tout étant alors considéré comme correct (RG-71). Ni « Tout est vu » ni « Tout est juste par défaut… ».
- **Toucher une carte** ouvre la fiche entière dans l'onglet, avec « Plus tard », « Corriger » et « Bien rangé » en bas ([Fiche](#fiche)) ; en revenir montre la même carte.
- **Une revue quittée sans « Terminer »** reprend à la première carte pas encore passée. L'iPhone garde les cartes passées dans la [copie locale](#hors-ligne), donc hors de ses sauvegardes, jamais envoyées au serveur : la clé de chaque carte (l'identifiant d'un élément ou d'une catégorie, la clé d'un type) et la date d'analyse de l'élément, aucun contenu. Une carte passe tout de suite à l'écran, même si la copie est occupée : l'écriture suit. Elles valent pour une même date de dernière revue ; un élément nouveau, analysé de nouveau, ou dont la copie est en retard sur la revue est une carte à voir. Une carte repoussée ou mise de côté n'est pas passée : elle est à voir, sans sa marque. Un élément envoyé à l'analyse de la nuit est gardé comme passé jusqu'à cette analyse. « Terminer » les efface. Copie indisponible, occupée plus de 2 s, effacée par iOS ou remplie pour un autre serveur : la revue commence à sa première carte, sans message, et rien d'autre n'est perdu.
- **« Liste »** montre la revue entière en liste, comme avant les cartes : « Propositions », « Rangés cette nuit », cartes repoussées comprises, « Terminer la revue » ; « Cartes » revient à la carte laissée. Les deux partagent tout ; la revue s'ouvre toujours sur les cartes.
- **Les propositions**, sur leur carte comme dans la liste, se traitent en un geste par les écritures de la [gestion du classement](#application-mobile) : « Accepter » écrit le statut `active` ; « Renommer » change le nom sur la carte même (un toucher sur le nom aussi), et « Accepter » l'envoie avec l'acceptation, en une seule écriture (RG-72) ; pendant ce temps, la carte ne se glisse pas, et un refus garde ce qui est tapé ; dans la liste et aux tailles d'accessibilité, c'est une invite « Renommer et accepter » ; « Fusionner » ouvre la feuille de fusion des rayons et sa confirmation. Une proposition traitée reste à sa place, en vert, avec ce qui a été fait, jusqu'à ce que l'écran soit quitté. Chaque proposition montre les éléments qu'elle concerne, lus dans la copie (change `news-screens`, 27 décembre 2026) : trois titres et « et 4 autres », et sur la carte, sauf aux tailles d'accessibilité, les couvertures des cinq derniers en éventail ; rien quand la copie n'en a aucun.
- **« Terminer »**, en haut de l'écran, sur la dernière page des cartes et en bas de la liste, sans confirmation, termine la revue entière, cartes non vues comprises : il envoie le `reviewed_until` répondu par la revue affichée, tel quel, jamais l'heure du téléphone ni une valeur tirée de la copie (RG-71) ; puis l'appli demande une synchronisation et revient sur Aujourd'hui, tout de suite ou après le moment d'un centième élément (ci-dessous), où le bloc disparaît dès que la synchronisation apporte la nouvelle date de revue. Sans réponse, « Réessayer » renvoie le même corps, sous le même nom : une date égale ne change rien. Une revue sans aucune date (rien d'analysé, jamais de revue) revient sans rien envoyer. Les propositions non traitées restent (RG-73). Textes et cas exacts : specs OpenSpec `review-screen` et `today`.
- **Le centième élément** (RG-153, change `hundredth-item`, E10-17, 27 décembre 2026) : quand « Terminer » reçoit une [centaine](#revue), l'encre part du milieu et couvre tout l'écran, barre comprise, en moins d'une seconde, son bord ourlé d'ivoire. « Cent. » s'écrit, puis « Cent choses que tu n'as plus besoin de retenir. », mot après mot, pendant que la mascotte traverse l'écran en plongeant et laisse des bulles. Le tout dure cinq secondes, ou jusqu'à un toucher ; puis les mots s'effacent et l'écran, resté d'encre, glisse et laisse Aujourd'hui : la revue terminée ne se revoit pas.
  - **En toutes lettres** jusqu'à « Neuf mille neuf cents », en chiffres au-delà (« 10 000 »).
  - **Un second toucher sur « Terminer la revue » ne le ferme pas** : rien ne se touche tant que l'encre se répand. Mis de côté (l'appli en arrière-plan), il est encore là au retour.
  - **Une centaine ne retient jamais la revue** : elle est terminée, et ses cartes passées oubliées, avant le moment. Si la réponse se perd ou arrive une fois la revue quittée, rien ne s'affiche par-dessus un autre écran ; la centaine se montre à la prochaine revue terminée. Perdue seulement si l'appli a été quittée entre les deux, par iOS ou par l'utilisateur.
  - **En mouvement réduit**, l'encre, les textes et la mascotte immobile sont là d'un coup, dans un fondu, aussi longtemps. **Avec VoiceOver**, c'est un seul élément, qui a le focus et reste jusqu'à ce qu'on le ferme, d'un double toucher ou du geste de retour. **Aux tailles d'accessibilité**, le texte est seul et entier. À toute taille, un texte plus haut que l'écran défile, et le moment reste alors jusqu'à un toucher.
- **« Corriger… » un élément depuis la liste** (change `review-correct`, décidé avec Ghislain le 7 décembre 2026) : un appui long sur un élément ouvre le menu natif d'iOS avec « Ouvrir » (comme un toucher) et « Corriger… », qui ouvre au-dessus de la revue la feuille [« Corriger »](#ranger-un-élément) (catégories, type, tags). Les mêmes gestes sont offerts à VoiceOver. Les corrections passent par la [file d'écritures](#file-décritures), avec ou sans réseau (RG-102) : la carte les montre aussitôt, la revue affichée n'est pas relue.

**Réglages** (change `settings`, E5-08, décidé avec Ghislain le 7 décembre 2026 ; redessiné « en carnet de bord » par le change `bare-screens`, E10-26, choisi par Ghislain sur maquette le 30 décembre 2026) : une feuille, dans cet ordre : l'alerte de budget quand il est atteint ; ce que vaut la copie, sur une surface d'eau profonde (« Tout est à jour », « 142 éléments sur l'iPhone, il y a 2 min », et « Synchroniser », dont l'icône laisse place à la vague tant que la synchronisation tourne) ; deux réservoirs, le coût du mois et la file de la nuit ; « Le matin » (la notification et son heure, puis « Thèmes et sources », qui ouvre [sa page](#ta-veille-dans-lappli)) ; « Gestes » (ceux de l'édition, ceux de « À lire ») ; « Échecs » ; « Apparence » ([thème](#application-mobile) et taille du texte) ; « Application » (export, « Le serveur », version). Une ligne qui ouvre quelque chose a son icône ; les gestes et l'état du serveur se déplient sur place. Textes et cas exacts : spec OpenSpec `settings-screen`.

- **Analyse** (RG-82) : le coût du mois au centime sur le budget (« 1,24 $ », « sur 7 $ ce mois-ci ») et la file de la nuit (« 7 », « à ranger cette nuit »), que VoiceOver lit « Coût du mois » et « File de la nuit », chacun dans un réservoir dont l'eau monte à l'ouverture : jusqu'à la part du budget pour le coût, plein au plus, plein aussi pour un budget de 0 ; une fois le budget atteint, l'eau est corail. L'eau dit la même chose que les chiffres, jamais plus. Lus par `GET /api/stats` à chaque ouverture de Réglages et d'Aujourd'hui, bornés à 10 s ; la dernière réponse reste en mémoire pour la session, jamais sur le disque : sans réponse, Réglages la montre datée (« Chiffres lus il y a 12 min. ») ; sans aucune réponse depuis le lancement, « Disponible avec le réseau ».
- **Alerte de budget** (RG-81) : quand la dernière réponse dit le budget atteint, « Budget du mois atteint » — « Plus aucune analyse jusqu'au 1er janvier. Les éléments restent dans la file. » — en tête de Réglages **et** dans Aujourd'hui, sous la scène et sa ligne de synchro ; le mois est le suivant à l'heure de Paris, celle du mois du serveur. Dans Aujourd'hui, la toucher ouvre Réglages ; sans réponse depuis le lancement, Aujourd'hui ne montre rien (choix d'écran de Ghislain, Q5 du cadrage).
- **Gestes de l'édition** (RG-134, change `edition-redesign`, 18 décembre 2026) : « Glisser vers la droite » et « Glisser vers la gauche », chacune avec le nom de son action tel que la copie locale le garde (« Lue ou non lue » et « Pas pour moi » tant qu'elle n'en garde aucun), puis la note « Vaut pour tes iPhone. Toutes les actions restent dans l'appui long et dans l'écran de chaque événement. ». Une ligne ouvre une feuille : « Lue ou non lue », « Garder », « Suivre », « Pas pour moi », « Aucune », le choix courant coché ; les noms sont ceux du menu d'une ligne de l'édition. Choisir une autre action envoie les deux côtés (`PUT /api/news/gestures`), en ligne seulement, jamais en file, une à la fois, borné à 15 s ; la réponse du serveur est gardée dans la copie et la feuille se ferme : la liste de l'édition suit aussitôt, sans attendre la synchronisation. Sans réponse, ou refusé, la feuille dit « Réglage non enregistré : serveur injoignable. Réessaie avec le réseau. » et rien ne change. Hors ligne, les deux lignes sont grisées avec « Disponible avec le réseau » ; l'iPhone garde le dernier réglage qu'il connaît. Une copie locale illisible grise aussi les deux lignes, sans nom d'action, avec « Réglage illisible : copie locale indisponible. Ferme puis rouvre l'appli. » : choisir un côté enverrait l'autre à une valeur inconnue. Une synchronisation dont la lecture du réglage a commencé avant un changement fait dans Réglages ne l'écrase pas.
- **Gestes de « À lire »** (RG-137, change `reading-gestures`, 19 décembre 2026) : la même section pour les cartes d'« À lire » d'Aujourd'hui, avec son propre réglage (`GET`, `PUT /api/item-gestures`), à part de celui de l'édition : changer l'un ne touche jamais l'autre. « Glisser vers la droite » et « Glisser vers la gauche » disent « Lu ou non lu » et « Épingler » tant que la copie n'en garde aucun, puis la note « Les boutons sous le paquet font les mêmes actions. Vaut pour tes iPhone. Toutes les actions restent dans l'appui long et dans la fiche. » (sa première phrase depuis les changes `today-scene` et `today-pile`). La feuille propose « Lu ou non lu », « Épingler », « Annoter… », « Corriger… », « Aucune », le choix courant coché. Le reste est celui des gestes de l'édition : en ligne seulement, jamais en file, un seul changement de réglage à la fois pour les deux sections, « Réglage non enregistré… » sans réponse ou refusé, grisé avec « Disponible avec le réseau » hors ligne, « Réglage illisible… » sur une copie illisible. Une synchronisation demande le réglage de l'édition puis celui d'« À lire » ; l'échec de l'un n'empêche pas l'autre, et un serveur qui ne connaît pas encore ce réglage (`404`) laisse les valeurs de départ.
- **Notification du matin** (RG-135, change `morning-notification`, 19 décembre 2026) : l'interrupteur « Prévenir quand l'édition est prête », allumé quand le choix est actif et qu'iOS permet les notifications, puis « Heure » (« 7:00 ») tant qu'il est allumé, qui ouvre une feuille des douze demi-heures de 5 h 30 à 11 h, l'heure gardée cochée ; choisir garde l'heure, replanifie et ferme la feuille. Une note dit qu'elle vient une fois par jour, avec des nombres et jamais de titre, et qu'iOS ne garantit pas que l'iPhone ait l'édition avant. Le choix est propre à chaque iPhone, gardé hors de la copie locale (`hippo-settings.db`, à côté du thème), jamais envoyé au serveur ; il change aussi hors ligne. Notifications refusées dans iOS : l'interrupteur est éteint et grisé, « Les notifications de Hippo sont coupées dans les Réglages de l'iPhone. » et « Autoriser dans les Réglages d'iOS », qui ouvre la page de Hippo dans les Réglages d'iOS ; la permission est relue à chaque retour dans l'appli. Ce que dit la notification, quand elle arrive et la tâche de fond qui cherche l'édition : RG-135 ; textes et cas exacts : specs OpenSpec `morning-notification` et `settings-screen`.
- **Échecs** (RG-35) : « Échecs · N » liste les éléments en échec de la copie locale, donc aussi hors ligne, le plus récemment modifié d'abord, chacun avec le chemin de sa catégorie (ou « À trier »), son titre et la raison de sa dernière erreur dans les mots de la fiche (« Fiche trop longue », « Réponse de l'IA refusée », « Erreur du service d'analyse », « Enregistrement impossible », sinon « Analyse en échec ») ; sans échec, « Aucun échec. ». Une ligne ouvre l'élément dans Aujourd'hui. « Relancer » est l'action réseau de la fiche (en ligne seulement, jamais en file, une à la fois, suivie d'une synchronisation, [Hors ligne](#hors-ligne)) : « Envoi… » pendant l'attente, un refus dit par une alerte, l'élément quitte la liste quand la synchronisation l'apporte remis en file. Hors ligne, « Disponible avec le réseau » le remplace ; un élément privé dit « Privé · jamais relancé » et n'offre jamais « Relancer » (RG-14).
- **Export** (RG-91, RG-92) : « Exporter en Markdown », son icône devant, remplacée par la vague pendant la préparation, demande d'abord « Exporter toutes les fiches ? » — « L'archive contient aussi les éléments privés. Si tu l'enregistres dans iCloud Drive, elle quitte le NAS. » —, puis télécharge `GET /api/export` dans les caches de l'appli (hors des sauvegardes de l'iPhone) en montrant les Mo reçus (« Préparation de l'archive… 2,4 Mo »), puis vérifie que l'archive est complète (son répertoire central, que le serveur n'écrit qu'en cas de succès) et ouvre la feuille de partage d'iOS ; une archive incomplète est un export échoué. L'archive est supprimée dès que la feuille se ferme, ou quand le téléchargement échoue ; une archive laissée par une appli tuée l'est au lancement suivant : l'appli n'en garde jamais. Un échec dit « L'export n'a pas abouti. » avec « Réessayer », qui redemande la confirmation ; hors ligne, la ligne est grisée avec « Disponible avec le réseau ». Fermer Réglages pendant le téléchargement l'abandonne.

**Templates** : un par type ([ADR-0011](adr/0011-types-de-contenu-et-templates.md)) : code coloré et copiable (`tech_article`, `tutorial`, `generic`), versions en badges ; étapes toutes dépliées (`tutorial`) ; ingrédients à cocher (`recipe`) ; mode « Pas à pas » écran allumé (`recipe`, `tutorial`) ; bouton « Ouvrir dans Plans » (`place`) ; template `generic` pour les types proposés ; une fiche illisible passe par le [repli](#fiche). Les libellés des sections sont ceux de l'[export](#export-markdown).

**Hors ligne** : copie locale dans `expo-sqlite`, synchronisée par `/api/sync`, écritures mises en file et rejouées ([ADR-0018](adr/0018-lecture-hors-ligne.md)). Lecture et recherche : [Hors ligne](#hors-ligne). Les écritures d'un élément, les éditions lues et les captures passent par la [file d'écritures](#file-décritures) ; la gestion du classement (ci-dessus) et [Ta veille](#ta-veille-dans-lappli), elles, se règlent en ligne seulement, sans file.

**Direction artistique** : style éditorial et sobre, typographie soignée, beaucoup d'air ; thèmes clair et sombre (automatique, forçable) ; couleur d'accent par catégorie ; animations discrètes (transition carte → fiche, retour haptique) ; taille du texte réglable en respectant iOS. Maquettes avant le code.

**Lancement** (change `capture-and-states`, 24 décembre 2026) : du toucher de l'icône au premier écran lisible, l'appli montre sa mascotte sur sa ligne d'encre, d'un bord à l'autre, sur la couleur de la page, claire ou sombre selon l'apparence d'iOS. Le dessin est immobile. Un thème forcé dans Réglages contre celui d'iOS change ses couleurs une fois, d'un coup, dès que l'appli a lu ce choix : iOS le dessine avant elle.

- **Il part** dès que le premier écran, quel qu'il soit (Aujourd'hui, ou celui qu'ouvre le widget ou un lien), a lu tout ce qu'il montre dans la copie locale ; tout de suite quand la copie est vide (« Première synchronisation ») ou illisible (« Copie locale indisponible »). Il n'attend jamais le serveur.
- **Au plus 4 s**, comptées depuis le chargement du JavaScript de l'appli, donc un peu après le toucher : une copie qui tarde laisse alors voir la date et les boutons, et le contenu arrive ensuite. Une erreur au démarrage ne le retient pas non plus.
- **Son départ** est un fondu de 200 ms, le même en mouvement réduit. Il ne revient pas pendant que l'appli tourne.

**Thème** (E5-01) : clair et sombre suivant l'apparence d'iOS, taille du texte suivant le réglage iOS (Dynamic Type), couleurs communes à l'appli et à l'extension ([conventions](dev/conventions-app.md#interface)). Réglages offre « Automatique », « Clair » et « Sombre » (E5-08, change `settings`) : un thème forcé s'applique aussitôt à tous les écrans et à ce qu'iOS dessine (barres, feuilles, alertes) ; le choix est gardé sur l'iPhone hors de la copie locale, appliqué avant le premier écran au lancement suivant, et rien n'est envoyé au serveur ; un choix illisible vaut « Automatique ». La taille du texte n'a pas de réglage propre : Réglages dit qu'elle suit celui d'iOS. La couleur d'une catégorie vient du serveur (RG-59) ; l'appli ne s'en sert que comme repère décoratif, pour l'icône de la catégorie (RG-130), dans la teinte du thème : la palette des catégories (7 décembre 2026) donne à chaque couleur gardée sa teinte claire et sa teinte sombre ([conventions](dev/conventions-app.md#couleurs-de-catégorie)).

**Extension de partage** ([ADR-0014](adr/0014-extension-de-partage-autonome.md), [ADR-0036](adr/0036-extension-de-partage-swift.md), E5-02) : en Swift et SwiftUI, elle envoie elle-même `POST /api/items` au NAS, avec l'URL et le token injectés au build. Elle ne stocke rien et n'écrit aucun log. Pour une publication Reddit, elle demande aussi son [aperçu de partage](#aperçu-de-partage) à l'iPhone et l'envoie après la capture, même une fois la feuille fermée.

- **Ce qu'elle accepte** : une URL web, un texte, une seule image. Jamais un fichier : un PDF partagé comme fichier depuis Fichiers est hors V1 (décidé le 13 novembre 2026) ; un lien vers un PDF est un lien comme un autre. Plusieurs photos : Hippo n'est pas proposé.
- **Forme** : un partage crée un seul élément, URL, sinon image, sinon texte ; un texte qui accompagne une URL ou une image pré-remplit la note de capture ; un texte seul devient le texte d'une note, sans note de capture (RG-01, RG-07).
- **Formulaire** : aperçu (site et titre ou URL d'un lien, sans appel réseau ; miniature et légende « Image · HEIC · 3,1 Mo » d'une image ; texte modifiable d'une note), « Note (facultative) » pour un lien ou une image, interrupteur « Privé » décoché (RG-10), « Enregistrer ». Enregistrer n'est pas proposé pour une note vide. Dès le premier envoi, le formulaire est figé.
- **Amorces** (RG-158, change `capture-note`, 26 décembre 2026) : sous « Note (facultative) », les quatre mêmes que dans [« Capturer »](#application-mobile), avec le même effet ; aucune avec « Privé » ni pour une note, grisées pendant l'envoi. Le code n'est pas partagé (Swift d'un côté, TypeScript de l'autre), les cas de test le sont.
- **Image** : envoyée dans son format d'origine quand l'appli source le propose, dans cet ordre : HEIC, PNG, WebP, JPEG ; sinon convertie en JPEG. L'original part avec ses métadonnées (position GPS comprise) et reste ainsi sur le NAS et dans les sauvegardes ; seule la copie envoyée à l'IA en est débarrassée (RG-38).
- **Tailles, vérifiées avant l'envoi** : image de 20 Mo au plus (20 × 1 048 576 octets, après conversion), corps JSON d'un lien ou d'une note et note de capture d'une image de 1 Mo au plus (RG-02). Au-delà, rien n'est envoyé. Les tailles s'affichent en Mo de 1 048 576 octets, à une décimale arrondie au-dessus (« 20,1 Mo »).
- **Identifiant de capture** : un ULID tiré à l'ouverture de la feuille ; « Réessayer » renvoie exactement la même requête, sans jamais créer un second élément (RG-08).

| Situation | Écran | Suite |
| --- | --- | --- |
| `201`, ou tout autre `200` (par exemple une capture rejouée après « Réessayer », RG-08) | « Enregistré » ; si l'élément est privé, « Privé : il attend dans À trier et n'est jamais envoyé à l'IA. » | se ferme seul après 1,5 s |
| `200` d'un lien au premier envoi (doublon, RG-04) | « Déjà dans Hippo » | se ferme seul après 1,5 s |
| Pas de réponse, ou `5xx` | « Serveur injoignable » | « Réessayer » ; « Copier le lien » ou « Copier le texte » (rien pour une image) (RG-06) |
| `401` | « Accès refusé » : le token ne correspond plus, reconstruire l'appli | « Fermer » |
| Image de plus de 20 Mo, ou `413 image-too-large` | « Image trop lourde » avec sa taille | « Fermer » |
| Texte ou note de capture de plus de 1 Mo | « Texte trop long » avec sa taille | « Fermer » |
| Autre `4xx`, ou réponse inattendue | « Hippo a refusé » avec le `detail` du serveur, tel quel ; sans `detail`, « Le serveur a refusé ce partage (HTTP <code>). » | « Fermer » |
| Ni URL, ni image lisible, ni texte non vide | « Rien à enregistrer » | « Fermer » |
| Corps de la requête impossible à écrire sur le téléphone (stockage plein) | « Enregistrement impossible » : libérer un peu d'espace, puis réessayer ; rien n'est envoyé | « Fermer » |
| Plus d'une image dans le partage (filet : la règle d'activation la refuse déjà) | « Une image à la fois » : une image par partage, les partager une par une ; rien n'est envoyé | « Fermer » |

- **Délais** : confirmation en moins de 5 secondes avec un bon réseau, d'« Enregistrer » à l'écran de confirmation. Sans aucun octet reçu pendant 10 s, le serveur est injoignable ; un envoi dure au plus 30 s pour un lien ou une note, 330 s pour une image (le serveur accorde 5 minutes).
- **« Annuler »** reste actif pendant l'envoi : il l'interrompt et ferme la feuille. La capture a pu arriver au serveur ; un nouveau partage tire un nouvel identifiant et peut donc créer une seconde image ou note.

Code et conventions : [conventions de l'appli, « Swift des extensions »](dev/conventions-app.md#swift-des-extensions) ; build et installation : [runbook iOS](runbook-ios.md).

**Librairies prévues** : expo-router, TanStack Query, expo-sqlite, expo-symbols (icônes SF Symbols, accord de Ghislain le 3 décembre 2026) et expo-font, qu'elle exige (accord du 4 décembre 2026), expo-clipboard (« Copier » d'un bloc de code, puis « Coller » et « Copier » de la capture, accord de Ghislain le 7 décembre 2026), prismjs (coloration syntaxique, en JavaScript pur, accord de Ghislain le 7 décembre 2026) et expo-keep-awake (écran allumé du mode « Pas à pas », déjà installé par `expo` et déclaré, accord du 7 décembre 2026), expo-file-system (téléchargement de l'export, puis images des captures, déjà installé par `expo` et déclaré, accord de Ghislain le 7 décembre 2026), expo-image-picker (photo d'une capture, accord de Ghislain le 8 décembre 2026), react-native-reanimated, react-native-gesture-handler et react-native-worklets (mouvement et gestes, accord de Ghislain le 22 décembre 2026, [ADR-0051](adr/0051-reanimated-et-gesture-handler.md)), expo-haptics. Extension de partage et widget de l'édition en Swift, générés par `@bacons/apple-targets` ([ADR-0036](adr/0036-extension-de-partage-swift.md), [ADR-0049](adr/0049-widget-de-l-edition-autonome.md)) ; l'appli n'utilise de son module `ExtensionStorage` que `reloadWidget`.

### L'édition dans l'appli

Change `news-today` (E8-03, 16 décembre 2026), RG-122 à RG-124. Tout vient de la [copie locale](#éditions-du-matin-dans-la-copie), donc se lit hors ligne. Textes et cas exacts : spec OpenSpec `edition-screen`. Code : [conventions de l'appli](dev/conventions-app.md#organisation).

**Le bloc d'Aujourd'hui** — sous la scène, qui dit la « Revue de la nuit », et sous « À envoyer », au-dessus de « Reprendre la lecture » et « À lire ». Une liste depuis le change `edition-redesign` (E8-07, 18 décembre 2026, RG-122, RG-123, RG-133, RG-134), à plat sur la page depuis le change `today-scene` (E10-03, 24 décembre 2026) ; textes et cas exacts : specs OpenSpec `edition-screen` et `edition-gestures`.

- **En-tête** : « L'édition du matin », puis « 9 événements · 5 min · 6 non lues ». Le premier nombre compte tous les événements, suites et écartés compris ; le dernier, ceux qui restent non lus, et disparaît à zéro.
- **Une ligne par événement**, posée sur la page sous le titre de sa section, sans carte, un filet entre deux, dans l'ordre de l'édition. Une ligne : un point vermillon tant qu'il n'est pas lu ; au-dessus du titre, « Majeur » (rouge) ou « Important » (orange) en Actualités, le thème (couleur d'accent) et « À la une » pour le premier de Ta veille, « Du nouveau depuis hier » pour une suite ; le titre, dans la police des titres, sur trois lignes au plus aux tailles standard, entier aux tailles d'accessibilité ; les initiales de trois de ses médias et « 3 médias », ou le nom du seul ; « Gardée » (vert), « Déjà dans ta bibliothèque » ou « Suivie » ; un chevron. Aucune phrase.
- **L'événement de tête** (change `today-scene`) : le premier événement montré des Actualités a au-dessus de lui un bandeau de 5:2, son motif en ivoire sur l'encre dans les deux thèmes, et un titre plus grand (26 points au lieu de 22). Écarté, il laisse la tête au suivant. Le motif est dessiné par l'appli à partir de l'identifiant de l'événement, ou de sa place quand un serveur plus ancien n'en donne pas : rien n'est demandé au réseau. VoiceOver ne le rencontre pas ; aux tailles d'accessibilité, ni bandeau ni grand titre. Ni Ta veille ni « Tu suis » n'en ont.
- **Lu** : le point disparaît, le titre passe en gris, la ligne garde sa place. L'état vient de la copie et des marques qui attendent dans la file ([état des événements](#éditions-du-matin-dans-la-copie)).
- **Toucher une ligne** ouvre la carte de l'événement (`editions/[date]/[story]`) dans la pile de l'onglet, d'Aujourd'hui comme d'un matin précédent : la ligne grandit et devient la tête de sa carte (change `news-cards`, 26 décembre 2026) ; avant iOS 18, en mouvement réduit et par « Ouvrir », c'est une poussée. Fermée, la carte se referme dans la ligne touchée si son événement est devant, sinon au milieu de l'écran, sur la liste amenée à la ligne du dernier événement lu. Un appui long ouvre le menu natif ; VoiceOver lit la ligne comme un seul bouton (« titre, important, 5 médias, gardée, non lue », indice « Ouvre l'événement. ») et offre les mêmes actions que le menu, sauf « Ouvrir ».
- **Écartés** (« Pas pour moi », RG-133) : la ligne quitte sa section ; au bas de celle-ci, « 2 écartées · Revoir » montre leurs titres, chacun avec « Remettre », qui le remet à sa place, toujours lu. Une section entièrement écartée ne montre que cette ligne. VoiceOver va sur la ligne qui a pris la place de l'écarté, ou sur « Revoir ».
- **Proches d'un écart** (RG-140, change `dismiss-learns`, 19 décembre 2026) : sous la ligne des écartées, « 2 proches de ce que tu as écarté · Voir » (« 1 proche… ») montre les événements que l'IA a mis de côté parce qu'ils continuent un écarté ou lui ressemblent : leurs articles (média, titre, « Titre seul : son site refuse l'IA »), chacun ouvrant son lien, puis « Ressemble à : » et le titre de l'écarté. « Remettre » remet cet écarté, par la file, avec ou sans réseau, tant que son édition est dans la copie telle qu'elle a été faite et qu'il est encore écarté ; puis « Remis ». Un écarté effacé depuis ne montre ni « Ressemble à » ni « Remettre ». Ni glissement, ni menu, ni écran ; ils ne comptent ni dans les événements, ni dans les minutes, ni dans les non lues. Une section vide garde sa ligne sous « Rien d'utile à tes thèmes. » ; une édition sans aucun événement montre son avis, puis chaque section, son texte vide et sa ligne, sans « J'ai terminé ». Un écarté dont le serveur n'a pas encore dit l'état n'offre ni « Remettre » ni « Remis ». Une remise est annoncée à VoiceOver (« Remis : <titre>. »). Une édition d'un serveur plus ancien n'en a pas.
- **Proposition « Moins »** (RG-141, même change) : sous Ta veille de l'édition d'Aujourd'hui seulement, jamais d'un matin précédent, la première proposition que la copie tient : « Moins de place pour « Java et JVM » ? », « Tu as écarté 3 de ses événements ces 7 jours. », « Moins » et « Non merci ». Chaque bouton part aussitôt, en ligne seulement, jamais en file, comme un changement de [Ta veille](#ta-veille-dans-lappli) ; une fois répondu, la ligne part et la suivante paraît. Sans réponse : « Réglage non enregistré : serveur injoignable. Réessaie avec le réseau. », et la ligne reste. VoiceOver lit la phrase d'un bloc, puis deux boutons.
- **Surplus** : « Voir les 3 autres », au-delà de 6 Actualités et de 4 événements de Ta veille non écartés ; jamais pour un seul.
- **Section vide** : « Rien de marquant. » ou « Rien d'utile à tes thèmes. ». Section sans aucune phrase : « Les titres seuls, sans texte rédigé. ».
- **Fin** : « C'est tout pour ce matin », « Prochaine édition vers 6 h 15. », puis « J'ai terminé », écrits en ivoire sur une mer d'un bord à l'autre de l'écran (change `news-cards`, 26 décembre 2026). Elle monte à mesure qu'on y arrive, s'arrête avec le doigt, redescend de même, et ne bouge pas d'elle-même. Les matins précédents l'ont aussi, sans « J'ai terminé ». La pastille « accepte l'IA » et sa légende ont disparu.

**Gestes sur une ligne** (RG-134, change `edition-redesign`) — dans la liste d'une édition seulement (Aujourd'hui et un matin précédent).

- **Glisser** vers la droite ou vers la gauche montre sous la ligne la couleur, l'icône et le mot de l'action du côté : « Lue » / « Non lue » (accent), « Garder » / « Ne plus garder » (vert), « Suivre » / « Ne plus suivre » (accent), « Pas pour moi » (gris). Relâchée au-delà du tiers de sa largeur, la ligne fait l'action ; avant, elle revient. Passer le tiers, dans un sens ou dans l'autre, donne un léger retour haptique, comme dans Mail. Un côté réglé sur « aucune » ne bouge pas. Par défaut : lue à droite, « Pas pour moi » à gauche ; sinon le réglage que la copie tient. « Pas pour moi » fait sortir la ligne en glissant. Avec « Réduire les animations », la ligne va droit à sa place finale.
- **Menu (appui long)** : « Ouvrir », « Marquer lue » ou « Marquer non lue », « Garder » ou « Ne plus garder », « Suivre » ou « Ne plus suivre », « Pas pour moi », quel que soit le réglage. Une édition sans identifiants (serveur plus ancien) n'offre ni lu, ni non lu, ni « Pas pour moi ».
- **Message** : au-dessus de la barre d'onglets, ou juste au-dessus de la barre flottante sur un écran qui n'a pas d'onglets, 5 s (10 s avec VoiceOver), annoncé, avec « Annuler » : « Lue. », « Non lue. », « Gardée : La Dune, fiche la nuit prochaine. », « Gardée : Le Cap, sans fiche. », sans réseau « Gardée : La Dune, avec sa fiche. Partira au retour du réseau. » ou « Gardée : Le Cap, sans fiche. Partira au retour du réseau. », « Plus gardée. », « Suivie. », « Plus suivie. », « Écartée. Les prochaines éditions en tiendront compte. » (RG-133), ou « Écartée. » pour une suite de « Tu suis », un événement suivi ou dont tous les articles refusent l'IA, qui ne peuvent pas peser. Le suivant remplace le précédent. « Annuler » remet l'événement comme avant ; celui de « Suivre » arrête la nouvelle suivie (RG-128).
- **Impossible** : rien n'est fait ni mis en file, le message dit pourquoi, sans « Annuler » : « Pas de suivi possible : ses médias refusent l'IA. », « Tu suis déjà 10 nouvelles. Arrête-en une pour suivre celle-ci. », « Déjà dans ta bibliothèque. », « Rien à annuler ici : supprime l'élément depuis sa fiche. », « Rien à garder dans cet événement. ».

**L'écran de l'événement** (RG-122, RG-123, RG-133, changes `edition-redesign` puis `news-cards`) — poussé dans la pile de l'onglet par le toucher d'une ligne, d'Aujourd'hui comme d'un matin précédent, avec ou sans réseau ; le retour montre toujours l'édition. Un événement ou une édition que la copie ne tient plus dit « Cette édition n'est plus disponible. ».

- **Des cartes côte à côte** (change `news-cards`, 26 décembre 2026) : une par événement, dans l'ordre de l'édition, « Tu suis », « Actualités », puis « Ta veille », ceux de « Voir les N autres » compris, sans les écartés ; l'écran s'ouvre sur celle de l'événement touché. Balayer amène la suivante ou la précédente, une à la fois, et ne garde, ne suit ni n'écarte rien. Le bord des voisines dépasse, sauf aux tailles d'accessibilité. Chaque carte défile pour elle-même, et revient à son début une fois quittée. Trois cartes au plus sont dessinées entières ; les autres gardent leur place, leur surface et la couleur de leur tête.
- **Les cartes ne changent pas sous les yeux** : leur liste est faite à l'ouverture. Un événement écarté entre-temps sur l'autre iPhone garde sa carte, qui dit « Écartée » avant son surtitre ; il n'y est plus à l'ouverture suivante. Un lien vers un événement écarté montre sa carte, « Écartée », à sa place parmi les autres. Une édition refaite ferme les cartes si elle n'a plus l'événement.
- **Sa couleur** : la tête d'une carte est celle de sa section, la même dans les deux thèmes, sarcelle pour « Tu suis », encre pour « Actualités », ardoise pour « Ta veille ». En haut, les courbes de l'événement, celles du bandeau de sa ligne quand il est en tête ; dessous, son surtitre et son titre en ivoire, puis une ligne d'encre. « Majeur » et « Important » n'y ont plus de couleur : leur mot suffit. Au pied, sous les médias, une petite mer et la mascotte qui lit. Aucune image n'est demandée au réseau. Aux tailles d'accessibilité, ni courbes, ni mer, ni mascotte : la carte est son texte.
- **Elles suivent le doigt** : une voisine est à 95 % de sa taille et reprend la sienne en venant devant, ses courbes glissent un peu après elle, et la mascotte de celle qui part passe sous l'eau avant qu'une autre en sorte. Tout s'arrête avec le doigt et revient par le même chemin. Une légère vibration dit qu'une autre carte est passée devant, seulement quand c'est le doigt qui l'amène. L'événement non lu sur lequel l'écran s'ouvre fait entrer son texte, partie par partie, une seule fois ; une carte amenée ensuite est simplement là. Avec « Réduire les animations », le doigt fait glisser les cartes et rien d'autre ne bouge.
- **De haut en bas**, sur une carte : le surtitre de sa ligne (« Majeur », le thème, « Du nouveau depuis hier »…) et le titre entier, en en-tête ; qui a écrit le texte, dans un encadré : « Résumé rédigé par l'IA d'après 3 médias. Elle peut se tromper : chaque phrase renvoie à ses articles. », ou « Titres des médias, sans texte de l'IA. » sans phrase ; les phrases, chacune suivie de l'étiquette de son premier média, son initiale et son nom, et « +2 » pour les autres ; le média à garder, ou ce qui l'est ; la nouvelle suivie, quand elle l'est ou ne peut pas l'être ; la liste des médias. Ses actions sont dans la barre du bas.
- **Une suite** montre ses faits avec leurs étiquettes, puis, s'il y en a, « Les médias ne disent pas la même chose » et ses désaccords, puis « Hier » ou le jour de l'étape précédente et son titre, puis « Voir le fil ».
- **Une étiquette** déplie la liste des médias, en marque les articles de sa phrase, la fait défiler en haut de la carte et y porte VoiceOver ; toucher le titre de la liste la replie. VoiceOver lit d'abord ce qu'elle montre, puis les autres médias : « La Croix +1, avec Octet ».
- **La liste des médias**, repliée : « Les 3 médias · 2 lus par l'IA » (« Le média · lu par l'IA », « pas lu par l'IA », « aucun lu par l'IA »), qui compte les médias distincts ; dépliée, chaque article, le plus ancien d'abord : son média, son titre, et « Lu par l'IA » ou « Titre seul : son site refuse l'IA ». Un événement sans phrase la montre dépliée. Un serveur qui ne dit pas ce que l'IA peut lire n'en montre ni le compte ni la mention de chaque article. Un article s'ouvre hors de l'appli seulement si son adresse est en `http` ou `https`, sinon il reste du texte ; une ouverture refusée dit « Impossible d'ouvrir l'article. ».
- **Lue quand sa carte s'arrête ou passe** : un événement est marqué lu dès que sa carte s'arrête devant, la première comprise, ou qu'on l'a passée, même sans s'arrêter, par la file d'écritures, avec ou sans réseau. Une carte amenée à moitié puis relâchée reste non lue ; quitter l'écran quand une autre carte est devant la compte comme arrêtée. Un lien et « Annuler » ne marquent que la carte qu'ils amènent. Un événement remis non lu par « Non lue » le reste jusqu'à ce que sa carte s'arrête de nouveau devant, ou soit repassée.
- **Sa place**, « 3 sur 9 », est écrite à droite de la barre du haut, seule : « Capturer » et « Réglages » n'y sont pas. La toucher ouvre un menu pour qui ne balaie pas : « Suivante », puis « Précédente » ; le premier événement n'a pas « Précédente », le dernier a « Fin » à la place de « Suivante ». Sur la dernière carte, la place est « Fin », avec « Précédente » seule. La carte vient en glissant, ou d'un coup avec « Réduire les animations » ; deux touchers de suite avancent de deux cartes. La place change quand les cartes s'arrêtent, pas pendant qu'un doigt les tient.
- **La barre du bas** (RG-122, RG-125, RG-128, RG-133) prend la place des onglets : une pilule de verre, quatre actions de même largeur, toujours dans le même ordre, une icône au-dessus d'un mot, sur la carte de devant. Chacune dit par son mot, son icône pleine et sa couleur qu'elle est faite, et le même toucher la défait.

  | À faire | Faite | Le message |
  | --- | --- | --- |
  | « Garder » | « Gardée » | « Gardée : La Dune, fiche la nuit prochaine. », « Plus gardée. » |
  | « Suivre » | « Suivie » | « Suivie. », « Plus suivie. » |
  | « Pas pour moi » | « Écartée » | « Écartée. Les prochaines éditions en tiendront compte. » (ou « Écartée. », comme dans la liste) ; remise, rien |
  | « Non lue » | « Non lue », pleine | Rien : son état le dit |

  - Une action faite se sent une fois : une vibration légère, et son icône gonfle, sauf avec « Réduire les animations ». Une action impossible est grisée, garde sa place, et dit pourquoi quand on la touche, sans vibrer. Une action qu'un serveur plus ancien ne permet pas est absente.
  - Après une action, la barre ne répond pas pendant 0,4 s, ni tant que « Pas pour moi » amène la carte suivante : le second toucher d'un double appui déferait la première, ou écarterait un événement que personne n'a vu. Une action en cours (« Gardée » pendant l'envoi) n'est pas redemandée.
  - « Non lue » n'est faite, et ne répond, qu'une fois la carte arrêtée : avant, l'événement est non lu parce que personne ne l'a lu.
- **« Pas pour moi »** écarte l'événement et amène la carte suivante, ou la dernière carte après le dernier événement. La carte écartée garde sa place : revenue devant, elle dit « Écartée » avant son surtitre, et « Écartée », dans la barre, remet l'événement, toujours lu.
- **La dernière carte**, après le dernier événement, est la fin de l'édition, dans les mots de sa liste, en ivoire sur une mer qui monte avec le doigt, du tiers du bas de la carte à celui du haut. La mascotte y lit, et dort une fois l'édition lue : « C'est tout pour ce matin » et « Prochaine édition vers 6 h 15. », ou « Fin de l'édition » pour un autre jour. Elle porte « J'ai terminé » quand c'est l'édition d'Aujourd'hui et qu'elle est à lire, « Revenir à la liste » sinon ; les deux ferment l'écran. L'atteindre ne rend lu ni l'édition, ni un événement qu'on n'a pas passé. La barre du bas descend avec son fondu, et revient avec le dernier événement.
- **« Annuler »**, dans le message, défait l'action qu'il nomme, sur son événement, quelle que soit la carte de devant depuis, et ramène sa carte d'un coup. L'écran quitté, il défait encore.
- **Serveur plus ancien** : un événement sans identifiant s'ouvre par sa place (`@3`), sans marque lue, sans « Pas pour moi » ni « Non lue » ; sa place mène toujours aux voisines.
- **VoiceOver et taille du texte** : seule la carte de devant est lue, avec les deux barres ; après tout changement de carte, VoiceOver va à son titre, en-tête jamais coupé, avec les actions « Suivante » (« Fin » sur le dernier événement) et « Précédente ». La place se lit « Événement 3 sur 9 », ou « Fin de l'édition ». Une action de la barre garde le focus : elle lit ce qu'elle est devenue, si elle est faite, et ce que ferait un toucher, ou pourquoi il ne fera rien. Une synchronisation ne prend jamais le focus. Tout contrôle fait au moins 44 points de haut et nomme l'événement. Aux tailles d'accessibilité, il n'y a ni barre ni fondu : les quatre actions terminent la carte, l'une sous l'autre.

**« Garder »** (RG-125, changes `news-keep`, E8-04, 17 décembre 2026, puis `news-cards`) — dans la barre de l'événement ; sa carte dit ce qu'un bouton ne peut pas dire, sous le texte, pour l'édition du jour comme pour les matins précédents.

- **Avant le geste**, la carte dit « Média à garder », puis « La Dune, avec sa fiche la nuit prochaine. », ou « Le Cap, sans fiche : son site refuse l'IA. » : la barre dit alors « Garder », comme partout, et VoiceOver lit « Garder le lien ». « Autre média » ouvre la liste des articles, quand il y en a plusieurs ; le média choisi le reste jusqu'à ce que l'écran soit quitté.
- **Le geste** est une [capture](#captures-à-envoyer) de source `rss`, publique et sans note. Il marche donc sans réseau. La page lue ne bouge pas.
- **Après** : « Gardée », même replié, puis où en est l'élément (« Octet · fiche la nuit prochaine », « Le Cap, sans fiche », « Octet · analyse en cours cette nuit », « Sa fiche est prête. »), et « Ouvrir ». Une capture qui attend dit « Sur cet iPhone. Partira au retour du réseau. » hors ligne, et « Sur cet iPhone, pas encore envoyée. » quand le serveur n'a pas accepté l'envoi. Une page que la bibliothèque a déjà autrement dit « Déjà dans ta bibliothèque ».
- **Défaire** : toucher « Gardée » dans la barre, ou « Annuler » dans le message, sans confirmation, tant que rien ne serait perdu (un titre à soi compte, RG-163) ; sinon « Rien à annuler ici : supprime l'élément depuis sa fiche. ». Avant l'envoi, la capture quitte l'iPhone. Après, il faut le réseau : l'appli redemande l'élément au serveur, vérifie qu'il n'a toujours rien à perdre, puis le supprime.
- **Rien n'est stocké** : cet état est lu dans la copie et dans la file à chaque changement. Il est donc juste sur l'autre iPhone, et après une suppression.
- **Un serveur plus ancien que l'appli** ne dit pas qui refuse l'IA : pas de « Garder ».

**« Tu suis »** (RG-129, change `news-follow`, E8-06, 18 décembre 2026) — la première section de l'édition, avant « Actualités », quand l'édition a une [suite](#nouvelles-suivies) ou des matins calmes à dire. Ses suites sont comptées dans « 4 événements », toutes montrées, sans « Voir les N autres », et ne prennent aucune place des Actualités ni de Ta veille.

- **Suite repliée** : son titre, puis « Du nouveau depuis hier », ou « depuis le 12 décembre », le jour de l'étape précédente.
- **L'écran d'une suite** : ses faits avec leurs étiquettes ; puis, s'il y en a, « Les médias ne disent pas la même chose » et les désaccords avec leurs étiquettes, dans un encadré ; puis « Hier » ou le jour de l'étape précédente, et son titre tel que le fil le garde ; puis « Voir le fil », qui ouvre le fil ; puis le média à garder et la nouvelle suivie, comme sur toute carte.
- **Ligne sous la section** : « Rien de nouveau sur les 2 autres nouvelles que tu suis. » (« sur l'autre nouvelle », ou sans suite « sur les 3 nouvelles », « sur la nouvelle ») ; un matin où l'IA n'a pas pu chercher : « L'IA n'a pas pu chercher la suite des nouvelles que tu suis. » (« des autres nouvelles » à côté d'une suite). Une édition d'un serveur plus ancien n'a ni la section ni la ligne.

**« Suivre »** (RG-128, même change, puis `news-cards`) — dans la barre de l'événement, pour l'édition du jour comme pour les matins précédents ; sa carte le dit sous le média à garder.

- **Avant le geste**, la carte n'en dit rien ; VoiceOver lit sur « Suivre » « La suite, les matins où il y a du nouveau. ». Sans réseau aussi : le geste part par la [file d'écritures](#gestes-sur-les-nouvelles-suivies), et l'événement est nommé par son jour, son `made_at`, sa section et sa place.
- **Après** : « Suivie », même replié, puis « Dès la prochaine édition » (suivie depuis l'édition du jour, ou pas encore dans la copie : aucune édition ne l'a encore cherchée), « Depuis le 15 décembre », ou « Sur cet iPhone. Partira au retour du réseau. » tant que le serveur n'a pas reçu le geste. Toucher « Suivie » dans la barre l'arrête, sans confirmation, et rend aussitôt « Suivre ». « Suivre » sur un événement dont la nouvelle suivie est arrêtée la reprend.
- **Impossible** : la carte d'un événement dont tous les articles sont en lien seul dit « Pas de suivi possible : ses médias refusent l'IA. », et « Suivre », grisé, le redit. À 10 nouvelles suivies (celles de la copie et celles qui attendent), « Suivre » n'envoie rien et dit « Tu suis déjà 10 nouvelles. Arrête-en une pour suivre celle-ci. » ; la carte le dit alors aussi, avec « Voir les nouvelles suivies », tant que c'est vrai.
- **Rien n'est stocké** : l'état est lu dans la copie et dans la file à chaque changement, comme pour « Garder ». Une édition d'un serveur plus ancien (sans `followed`) n'offre pas « Suivre ».
- **VoiceOver** : le focus reste sur le bouton, qui lit « Suivie », puis « Suivre » ; une synchronisation ne le prend jamais. Le libellé d'un événement replié dit « suivie », ou « du nouveau depuis hier » pour une suite.

**« J'ai terminé »** (RG-123) — à la fin de la liste, ou sur la dernière carte des événements, qui ferme alors leur écran. L'édition se replie aussitôt sur « Édition du matin lue », ses événements non lus deviennent lus, et l'écran remonte en haut. Toucher cette ligne la rouvre sur place, sans « J'ai terminé ». La marque part par la [file d'écritures](#éditions-lues). Si l'iPhone ne peut pas la garder, l'édition se déplie de nouveau.

**Ce que le bloc montre**, à l'heure de Paris (change `edition-redesign`, RG-122 : l'édition d'hier reste jusqu'à l'arrivée de celle du jour) :

| Dans la copie | Avant 5 h | À partir de 5 h |
| --- | --- | --- |
| l'édition du jour, à lire | « L'édition du matin », entière | de même |
| pas celle du jour, mais celle d'hier | « L'édition d'hier », entière, qui finit par « Fin de l'édition » ; lue : « Édition d'hier lue » | la même, sous « L'édition de ce matin arrive vers 6 h 15. En attendant, celle d'hier. » jusqu'à 6 h 15, puis « L'édition de ce matin n'est pas encore arrivée. » ; « Pas d'édition aujourd'hui. » si le serveur l'a confirmé après midi |
| l'édition montrée, sans événement | « Un jour calme : rien à raconter. » ou « Les sources n'ont pas pu être lues. », sans « J'ai terminé » | de même |
| ni celle du jour ni celle d'hier, mais une autre des 7 derniers jours | rien de l'édition, seulement les lignes du bloc | « L'édition de ce matin arrive vers 6 h 15. » jusqu'à 6 h 15, puis les deux autres phrases, seules |
| aucune des 7 derniers jours | rien | rien |

« J'ai terminé » marque l'édition montrée, donc celle d'hier quand c'est elle. « Matins précédents » ne la liste pas.

L'heure est relue à minuit et au retour au premier plan : une appli laissée ouverte à 5 h change au retour suivant.

**« Matins précédents »** (RG-124) — une tuile sous l'édition, dans tous les états du bloc, dès que la copie tient une autre édition des 7 derniers jours. La liste va du plus récent au plus ancien, par mois, chaque matin en aube (change `bare-screens`, E10-26, choisi par Ghislain sur maquette le 30 décembre 2026) : sa date sur un ciel à elle, son événement principal et leur nombre sur l'eau. Plus il y a d'événements, plus le soleil est haut ; une fois l'édition lue, il est bas, éteint, et la carte dit « lue ». L'événement principal est le premier qui n'est pas écarté, des actualités, puis de la veille, puis des suites. Sous la dernière : « Hippo garde les éditions des 7 derniers jours. » ; vide, la page dit « Aucun matin précédent. » et la même phrase. Pas de calendrier : il donnerait envie de remonter vers des matins effacés. L'édition grandit depuis son aube. Ses événements s'ouvrent en cartes comme ceux du jour ; la dernière dit « Fin de l'édition » et « Revenir à la liste ». Une édition partie de la copie, ou un lien vers un jour qui n'existe pas, dit « Cette édition n'est plus disponible. ».

**Les tuiles sous l'édition** (change `today-pile`, choisi par Ghislain sur maquette le 25 décembre 2026) — « Nouvelles suivies », « Matins précédents » et « Régler ta veille », côte à côte, l'icône au-dessus du nom ; l'une sous l'autre quand le plus long mot n'y tiendrait pas, et aux tailles d'accessibilité.

**« Nouvelles suivies »** (RG-128, change `news-follow`) — la première tuile, avec son nombre (VoiceOver lit « Nouvelles suivies · 3 »), dans tous les états où le bloc montre quelque chose, dès que la copie ou la file tient une nouvelle suivie, active ou arrêtée. Le nombre est celui des actives. Elle ouvre les [nouvelles suivies](#nouvelles-suivies-dans-lappli), dans la pile d'Aujourd'hui.

**« Régler ta veille »** (RG-122, change `news-sources`) — la dernière tuile du bloc, chaque fois qu'il montre quelque chose. Elle ouvre [Ta veille](#ta-veille-dans-lappli).

### Widget de l'édition

Change `ios-widget` (E8-08, 19 décembre 2026), RG-136, [ADR-0049](adr/0049-widget-de-l-edition-autonome.md). Textes et cas exacts : spec OpenSpec `edition-widget`. Code : [conventions, « Swift des extensions »](dev/conventions-app.md#swift-des-extensions) ; l'ajouter sur l'écran d'accueil : [runbook iOS](runbook-ios.md#ajouter-le-widget).

- **Forme** : une extension Swift et SwiftUI, `HippoWidget`, en petite et moyenne taille, claire et sombre. Ni écran de verrouillage, ni grande taille, ni bouton.
- **Quelle édition** : celle qu'Aujourd'hui montrerait, à l'heure de Paris : celle du jour, sinon celle de la veille. Avec celle de la veille, à partir de 5 h, une ligne dit que celle du jour n'est pas encore là, puis, à partir de midi, « Pas d'édition aujourd'hui » (RG-122). Une édition plus ancienne n'est jamais montrée : « Pas d'édition ».
- **Petite taille** : « Édition du jour » ou « Édition d'hier », le nombre d'événements non lus (« 5 non lues »), ou « Tout est lu », puis « 6 min · 9 événements », écartés compris.
- **Moyenne taille** : en plus, « Édition du 19 décembre » et les titres des trois premiers événements non lus, dans l'ordre de l'édition, sans les écartés (RG-133), chacun sous un surtitre (« Tu suis », « Majeur », « Important », le thème). Rien de non lu : « Tout est lu. Rien de nouveau avant demain matin. » ; sur l'édition de la veille, seulement « Tout est lu. », celle du jour pouvant encore arriver.
- **Édition vide** : « Un jour calme : rien à raconter. » ou « Les sources n'ont pas pu être lues. » (RG-114).
- **Toucher** un titre ouvre l'écran de l'événement, qui le marque lu (RG-123) ; ailleurs, Aujourd'hui. Le widget n'écrit rien.
- **Lecture du serveur** : il lit lui-même `GET /api/editions`, puis `GET /api/editions/{date}` quand il ne tient pas l'édition à montrer, avec l'URL et le token injectés au build. Les états lu et écarté viennent toujours de la liste. Il ne lit jamais `/api/sync` ni un élément : aucun élément privé n'y paraît (RG-12).
- **Ce qu'il garde** : sa dernière réponse, dans son propre conteneur (`Library/Caches`, hors sauvegarde). Rien ne passe entre l'appli et le widget, aucun App Group.
- **Serveur injoignable** : le dernier état reçu, avec son âge (« il y a 2 h ») ; sans rien de reçu, « Serveur injoignable ». **`401`** : « Accès refusé », le token ne correspond plus.
- **Rafraîchissement** : il demande une mise à jour toutes les 30 minutes de 5 h à midi, toutes les 2 heures ensuite, sans dépasser 5 h la nuit ; iOS peut espacer. L'appli demande aussi un redessin chaque fois qu'elle passe en arrière-plan (`ExtensionStorage.reloadWidget`, depuis `SyncProvider`). Un geste fait sans réseau n'y paraît qu'une fois envoyé.
- **Aucun log.**

### Ta veille dans l'appli

Change `news-sources` (E8-05, 17 décembre 2026), RG-126 et RG-127. La page où se règlent les thèmes et les sources de la veille. Ce que fait le serveur : [Thèmes et sources de veille](#thèmes-et-sources-de-veille). Textes et cas exacts : spec OpenSpec `news-choices-screen`. Code : [conventions de l'appli](dev/conventions-app.md#organisation).

**L'ouvrir** — par « Régler ta veille », sous l'édition, ou par « Thèmes et sources », dans Réglages. Réglages se ferme alors : la page est toujours dans Aujourd'hui.

**Ses deux côtés** montrent les mêmes liens.

| Côté | Contenu, dans l'ordre |
| --- | --- |
| Thèmes | « Actualité générale » ; « Ce que tu suis », avec un + à côté du titre (« Créer un thème » pour VoiceOver) ; « Proposés par Hippo » ; le coût des éditions du mois et leur plafond (« 0,41 $ sur 1,50 $ »), avec ce qui arrive au plafond |
| Sources | « Tes sources », avec un + à côté du titre (« Ajouter une source » pour VoiceOver) ; « À regarder » (en panne) ; « Actualités », en une ligne ; « Utilisées par tes thèmes », avec leurs noms ; « Sans thème » ; « Coupées ». Un groupe vide n'est pas montré |

**Le +** (change `signs-and-gestures`, 28 décembre 2026) : sans thème suivi, ou sans source, le côté le dit et dit ce que fait le + (« Tu n'as aucune source. Touche + pour en ajouter une. »). Quand les choix ne peuvent pas être changés, il est grisé et ne fait rien. « Ajouter une source » reste une ligne dans « Actualité générale » et sur la page d'un thème.

**Les thèmes sont des cartes** (change `news-screens`, 27 décembre 2026, maquettes validées par Ghislain le 25 décembre) : « Actualité générale » et chaque thème suivi remplissent une carte de leur couleur, avec leurs courbes d'encre et le nombre de leurs sources. « Actualité générale » dit aussi combien de ses sources ne répondent plus ; un thème montre le début de ses mots et son poids. Les thèmes proposés sont des cartes pâles, deux par ligne, une aux tailles d'accessibilité.

**Le poids se règle sur la carte** (RG-141, même change) : une jauge d'encre à trois places. Un doigt la remplit, un toucher choisit une place, VoiceOver l'augmente ou la diminue. Une seule écriture, au relâchement, aucune si la place n'a pas changé ; refusée ou sans réponse, l'encre revient. Hors ligne, elle montre le poids et ne bouge pas. Sur cette page, seul un glissement depuis le bord gauche revient en arrière.

**Écartés ces 7 jours** (RG-133, change `dismiss-learns`, 19 décembre 2026) — au-dessus des deux côtés, les événements écartés des éditions que l'iPhone tient, la plus récente d'abord, puis dans l'ordre de l'édition : le titre, « Actualités », le thème ou « Tu suis », et « Remettre », qui le remet par la file, toujours lu. Lu dans la copie et la file : montré aussi hors ligne, même sans choix lus, et remis sans réseau. Sans écarté, la section n'est pas montrée. VoiceOver lit le titre et la section d'un bloc, et « Remettre » nomme l'événement.

**Ce qui s'ouvre depuis la page**

| Écran | Ce qu'on y fait |
| --- | --- |
| Actualité générale | Couper ou remettre chaque source, rangée par langue. « Titres et liens seulement » est à part, avec la raison (RG-112). Puis les sources que Hippo propose, et « Ajouter une source » |
| Un thème | Lire et modifier ses mots ; « Place dans Ta veille » : « Plus », « Normal » ou « Moins », 3, 2 ou 1 événements au plus (RG-141, change `dismiss-learns`), envoyé aussitôt comme tout changement de la page ; relier ou détacher chaque source, proposées comprises ; « Ajouter une source » ; « Ne plus suivre ce thème », après une confirmation |
| Une source | La couper partout ou la remettre (« Lire cette source ») ; cocher ses thèmes, sauf pour une source d'Actualités ; voir ses articles retenus, son dernier article et son site |
| Feuille d'un thème | Suivre un thème proposé : son nom, ses mots, ses sources à décocher. En modifier un : son nom et ses mots. En créer un : de même, puis sa page s'ouvre pour lui donner des sources |
| Feuille d'une source | Chercher un site par son adresse, voir ce qu'il donne, puis l'ajouter. Ouverte depuis un thème, elle offre aussi les autres sources de l'utilisateur. Elle sert aussi à changer l'adresse d'une source en panne |

- **Détacher n'est pas couper** : sous un thème, l'interrupteur ne défait que ce lien. Une source détachée garde sa place, éteinte, jusqu'à ce qu'on quitte l'écran. Si plus aucun thème ne l'utilise, sa ligne dit « Plus lue : aucun thème ne l'utilise ».
- **Les mots d'un thème** : là où ils s'écrivent, la feuille dit « Ces mots partent à l'IA chaque matin : n'y mets rien de personnel. » (RG-126). « Bourse et investissement », au moment de le suivre, dit aussi « Des faits et leurs sources, jamais un conseil. » (RG-120). Fermer la feuille avec un changement demande « Abandonner tes changements ? ».
- **Avant d'ajouter une source** : son nom, sa langue, son rythme, ses trois derniers titres, et si l'IA a le droit de la lire. Rien n'est écrit avant « Ajouter » ; un bandeau dit ensuite ce qui est fait (« Korben ajoutée »), comme après « Suivre ce thème ». Une source que l'utilisateur a déjà dit « Tu la suis déjà ».
- **Un site qui refuse l'IA** : depuis un thème, « Ajouter » n'est pas offert, et la feuille dit pourquoi. Il peut entrer dans les Actualités, en titres et liens seulement.
- **Une recherche sans résultat** dit pourquoi et quoi faire, et garde l'adresse tapée. Une recherche peut durer 30 secondes ; on peut l'arrêter.
- **En panne** : la page d'une source dit depuis quand et pourquoi, sa dernière réponse et son dernier essai. Elle offre « Réessayer maintenant », « Changer l'adresse » et « Couper cette source ».
- **Silencieuse** : elle dit depuis quand rien n'a paru, et « Ce n'est pas une panne. ». De ces trois gestes, elle n'offre que « Couper cette source », et n'est jamais dans « À regarder ».

**Ce que la page dit de son état** — elle se règle en ligne seulement. Rien n'est gardé sur l'iPhone entre deux lancements, et aucun changement n'attend en file. Seule exception : « Écartés ces 7 jours », qui est l'état des éditions et non un choix.

| État | Ce qui est montré |
| --- | --- |
| Choix lus | « Un changement compte dès la prochaine édition. » |
| NAS sans réponse, choix déjà lus depuis le lancement | « Hors ligne » et leur âge (« Choix lus il y a 12 min. ») ; ils se lisent, rien ne se change |
| NAS sans réponse, aucun choix lu | « Hors ligne », « Ta veille se règle quand le NAS répond. », « Réessayer » |
| Serveur plus ancien que l'appli | « Cette page arrive avec la prochaine mise à jour du NAS. » |
| Changement en attente | Le nouvel état, puis « Envoi au serveur… » si la réponse tarde ; un autre geste est refusé, et le bandeau le dit |
| Changement refusé, ou sans réponse | L'état d'avant, et la raison ; rien ne partira plus tard. Une source qu'un site trop lent laisse sans réponse « a peut-être été ajoutée » : la page relit les choix pour le savoir |
| Retour dans l'appli après plus d'une heure | Les choix sont relus |

### Nouvelles suivies dans l'appli

Change `news-follow` (E8-06, maquettes validées par Ghislain le 18 décembre 2026), RG-128. Tout se lit dans la [copie](#nouvelles-suivies-dans-la-copie), sans réseau. Textes et cas exacts : spec OpenSpec `follow-screens`. Côté serveur : [Nouvelles suivies](#nouvelles-suivies).

- **La liste** (« Nouvelles suivies ») : « 3 sur 10 au plus. Pas de notification. », puis « Suivies » : celles qui ont une suite ce matin d'abord (« Du nouveau ce matin »), puis la dernière étape la plus récente d'abord, avec « Rien de nouveau depuis hier », « Rien de nouveau depuis le 12 décembre », suivi de « · s'arrête seule le 26 » dès deux matins calmes (le jour d'édition plus les matins qui restent avant 14) ; « Dès la prochaine édition » pour une nouvelle suivie ce matin, ou que la copie ne tient pas encore ; « Sur cet iPhone. Partira au retour du réseau. » tant que sa création attend. Puis « Arrêtées », la plus récemment arrêtée d'abord : « Sans nouvelle pendant 14 jours · effacée le 9 janvier » ou « Arrêtée le 18 décembre · effacée le 17 janvier », 30 jours après l'arrêt. Vide : « Aucune nouvelle suivie », « Ouvre un événement de l'édition et touche « Suivre ». ».
- **Le fil des matins** (change `news-screens`, 27 décembre 2026, maquettes validées par Ghislain le 25 décembre) : chaque nouvelle suivie de la liste est une carte avec un fil de 15 matins, et un point par matin où il y a eu du nouveau ; celui de ce matin est cerclé. L'encre va de son premier matin à aujourd'hui, ou au jour de son arrêt ; le reste du fil est pâle. Au-delà de 14 jours, le fil ne montre que les derniers matins, et garde toujours le dernier point. Celui d'une nouvelle arrêtée est gris. Le fil se tire de gauche à droite à l'ouverture de la page ; en mouvement réduit, il est là. VoiceOver lit le nombre de matins avec du nouveau, dès le deuxième.
- **Le fil** : le titre, « Suivie depuis le 15 décembre » ou « Arrêtée · effacée le 16 janvier », puis les étapes, la plus récente d'abord : le jour, le titre, les faits avec leurs médias, les désaccords sous « Les médias ne disent pas la même chose », ou, sans phrase, le titre et le média de chaque article. « Textes rédigés par l'IA à partir des médias cités. » quand une étape a une phrase. Puis « Ne plus suivre » et « S'arrête seule après 14 jours sans nouveauté. », ou « Suivre de nouveau » et « Tu peux la reprendre pendant 30 jours. » (à 10 actives, la limite est dite et rien ne part). Une nouvelle suivie dont la création attend montre son événement, lu dans l'édition de la copie. Une nouvelle suivie que la copie ne tient plus dit « Cette nouvelle suivie n'est plus disponible. ».
- **Accessibilité** : titres de section et titre de chaque étape en en-têtes ; chaque carte de la liste est un bouton d'au moins 44 points dont le libellé porte le titre entier et son état ; aucun titre coupé. La limite de 10 est annoncée par VoiceOver, et le nouvel état du fil après « Ne plus suivre » ou « Suivre de nouveau ».

### Fiche

Change `item-fiche` (E5-04, socle, 7 décembre 2026 ; maquettes E1 à G6 validées par Ghislain le 7 décembre 2026), puis change `fiche-templates` (fin d'E5-04 : les cinq autres templates et la coloration du code ; maquettes H1 à J2 validées le 7 décembre 2026). Une carte ouvre la fiche de son élément, dans son onglet ; l'écran provisoire du change `library` (« La fiche arrive avec la prochaine version. ») n'existe plus. Textes et cas exacts : spec OpenSpec `item-fiche`.

- **Écran** : une seule vue qui défile, sans onglets ; la progression de la lecture, dans la couleur de la catégorie, est sur l'anneau de la barre de lecture (« Sommaire », plus bas) ou, pour une fiche qui n'en a pas, sur une fine barre collée sous la barre du haut, jamais les deux ; en haut, l'image d'un élément image ou la [couverture](#application-mobile) d'un lien, l'en-tête (chemin de la catégorie, « Aussi dans … », titre, « site · type · N min », « Épinglé », « Privé », tags ; les catégories et la ligne du type se touchent, [ci-dessous](#ranger-un-élément)), « Hors ligne · N modifications en attente » quand il y en a, l'origine de la fiche, « Noté par toi : … » (« Origine », plus bas), les mentions, le template (ou pourquoi il n'y en a pas), « Laissé de côté à ta demande : … », « Lu ✓ », « Cherché à ta demande » et « Comparé à ta demande » ([ci-dessous](#ce-que-la-note-a-demandé)), « Trouvé sur le web » ([ci-dessous](#trouvé-sur-le-web)), « Dans tes autres fiches » ([ci-dessous](#dans-tes-autres-fiches)), sous « Noté par toi » les annotations et la note de capture ou le texte d'une note, sous « L'original » « Ouvrir l'original » et, pour un reel, « Lire la transcription et l'écran » (ou « Lire la transcription », « Lire l'écran »), puis « Et maintenant ? » (« La fin d'une fiche », plus bas), les sources d'un reel ([ci-dessous](#voix-et-écran-dun-reel-dans-la-fiche)), et pour finir « Coût de l'analyse : 0,0014 $ » (RG-105, change `analysis-cost`) : toujours quatre décimales, « 0,0001 $ » au moins, avec ou sans fiche à lire, et aucune ligne tant que rien n'a été compté. Le titre passe dans la barre une fois l'en-tête dépassé. Tout est lu dans la copie locale, avec les écritures en attente ([Hors ligne](#hors-ligne)).
- **Ouverte depuis une carte de la revue** (RG-148, changes `review-deck` et `review-later`) : « Plus tard », « Corriger » et « Bien rangé » flottent en bas de la fiche, comme sous une carte, quel que soit le défilement, tant que la copie tient l'élément. « Bien rangé » ferme la fiche, puis passe sa carte une fois la fiche fermée ; « Plus tard » fait de même et la repousse ; « Corriger » ouvre sa feuille au-dessus de la fiche, qui reste ouverte. La fin de la fiche se lit au-dessus de cette barre, et ce qu'elle cache ne compte pas comme lu (RG-75). Une fois acceptée l'analyse de la nuit (« Réanalyser cette nuit », ou « Relancer cette nuit » après un échec), cette fiche se ferme seule ; ouverte d'ailleurs, elle reste. Aux tailles de texte d'accessibilité, les trois boutons ne sont pas fixes : ils terminent la fiche, comme ils suivent la carte. Ouverte d'ailleurs, liste de la revue comprise, la fiche n'a pas cette barre.
- **Mouvement** (change `fiche-redesign`, E10-05, 23 décembre 2026) : tirée vers le bas, la fiche agrandit sa couverture depuis son bord bas ; défilée, l'image de la couverture part un quart moins vite que le texte, dans son cadre. À la première lecture, l'en-tête et l'origine, l'essentiel, puis les faits arrivent l'un après l'autre (24 points et un fondu, 400 ms, 60 ms d'écart), et chaque section plus bas entre une seule fois, de la même façon, quand le défilement l'atteint. Une section plus haute que l'écran, un défilement très rapide, un saut du sommaire, « Reprendre » et « Revenir » ne jouent rien : tout est déjà à sa place. Une fiche finie, marquée lue ou lue à 1 % au moins, ou déjà ouverte depuis le lancement de l'appli, s'ouvre sans mouvement. Ce qui arrive autour du texte pendant qu'elle est ouverte (une mention, « Noté par toi », « Lu ✓ ») ne joue pas cette arrivée : il se fait sa place et pousse la suite, ou est là d'un coup quand il vient d'une nouvelle analyse (change `fluid-changes`, 30 décembre 2026). En mouvement réduit, rien ne s'étire ni ne glisse : l'arrivée n'est qu'un fondu de 160 ms ; avec VoiceOver, aucune section n'attend. Ouverte depuis une carte, qu'elle vienne de la revue, de « Reprendre la lecture », de « Plonger », d'« À lire » ou de « Remonté à la surface », la fiche se ferme quand on la tire, et sa couverture ne s'étire pas. Son premier écran arrive pendant qu'elle s'agrandit, sauf depuis la revue, où il est déjà en place (change `cards-that-open`). Rien de tout cela, sauf ce qui se fait sa place, ne déplace le texte (RG-76). **Titres** (change `touch-and-depth`, E10-17, 25 décembre 2026) : à la première lecture aussi, le titre de l'élément puis celui de chaque section montent de derrière leur ligne, et un trait d'encre se tire sous chaque titre de section avec le défilement : six vaguelettes régulières, puis un point une fois le titre bien haut dans l'écran (change `fiche-end`). Dans une fiche qui s'ouvre sans mouvement, les titres sont en place, mais le défilement tire et reprend les traits comme à la première lecture, à chaque passage (change `living-strokes`, E10-23, 29 décembre 2026). En mouvement réduit, les titres sont en place et les traits entiers et immobiles. Un titre à l'intérieur d'une section n'a ni l'un ni l'autre.
- **Le texte vivant** (change `living-fiche`, E10-17, 27 décembre 2026) : à la première lecture encore, chaque paragraphe plus bas que l'écran attend à 16 % de son encre et prend le reste la première fois que le défilement l'atteint, en 520 ms ou au plus tard quand il est monté d'un cinquième de l'écran, sans bouger. Un paragraphe est un texte, une ligne de liste, une étape, un ingrédient, un avertissement, un lien ou un bloc de code. L'essentiel prend la sienne de sa première ligne à sa dernière. Rien n'est repris en remontant ; un saut du sommaire, « Reprendre » et « Revenir » trouvent tout écrit, comme VoiceOver, le mouvement réduit et une fiche déjà lue. Ce qui est sous le modèle (« Cherché à ta demande », « Comparé à ta demande », « Trouvé sur le web », « Dans tes autres fiches », « Noté par toi », « L'original ») entre comme les sections, son titre et son trait compris. En partant, la couverture s'assombrit, et les courbes d'un motif glissent un peu moins vite que leur fond.
- **La fin d'une fiche** (RG-162, changes `living-fiche` et `fiche-end`, E10-17 et E10-22, 28 décembre 2026) :
  - **« J'ai lu »** est toujours à droite en bas de la fiche, à côté de la barre de lecture ou seul quand il n'y en a pas : rond, avec une coche ; quand la fin de la fiche est à l'écran, il s'ouvre en encre avec ses mots, et redevient rond si l'on remonte, dans une fiche déjà lue aussi. Une fiche qui tient sur l'écran l'a ouvert d'emblée. VoiceOver lit « J'ai lu » dans les deux cas. Touché, où qu'on en soit, il marque la fiche lue, oublie sa place et la ferme, sans réseau aussi ; plus rien n'enregistre de position ensuite. « Lu. » le dit, avec « Annuler », qui rend la place du moment ou, sans place, remet « À lire » un élément qui l'était à l'ouverture, ou gardé « À lire » depuis. Sans rien à rendre (une fiche déjà finie, ou déjà ouverte puis laissée tout en haut), elle se ferme sans message. Si l'iPhone ne peut pas garder le geste, il le dit et la fiche reste ouverte.
  - **« Et maintenant ? »** vient après tout ce qui se lit, avant les sources et le coût : « Épingler », « Annoter » et « Garder à lire » côte à côte, les mêmes gestes que dans le menu ; ce qui est fait se voit, et un second toucher le défait. « Garder à lire » arrête l'enregistrement de la position jusqu'à la prochaine ouverture. Dessous, « À lire ensuite · 4 min » et le titre de la première fiche du bloc « À lire » d'Aujourd'hui qui n'est pas celle-ci ; la toucher la met à la place de la fiche, et le retour ramène là d'où l'on venait. Rien s'il n'y en a pas. Le bloc n'est pas dans le sommaire.
  - **Aux tailles d'accessibilité**, « J'ai lu » ne flotte pas : il est le premier de ce bloc, en une colonne. **Ouverte depuis une carte de la revue**, la fiche n'a ni l'un ni l'autre.
  - **L'anneau et la mascotte** : à 100 %, une coche se tire dans l'anneau de la barre de lecture, et s'en va si l'on remonte ; l'anneau seul (revue, tailles d'accessibilité) garde son icône de liste. La première fois qu'on y arrive en lisant, la mascotte sort de derrière le bouton à l'encre (« J'ai lu », ou « Bien rangé » dans la revue), regarde, puis redescend en moins de trois secondes jusqu'à ce que sa crête et son œil seuls dépassent. Elle reste là tant que la fin est à l'écran : elle se balance de quelques points et cligne, une minute au plus, puis ne bouge plus. Elle passe dessous si l'on remonte, et revient sans saluer. Quand on touche « J'ai lu » pendant qu'elle est là, elle saute avec des bulles et la fiche se ferme juste après, en moins d'une seconde ; ce que le bouton fait est déjà fait. Une fois venue, « Garder à lire » ne la renvoie pas. Elle ne vient pas dans une fiche déjà lue à l'ouverture, dont la fin se voit sans défiler, par un saut du sommaire ou par « Ne plus reprendre », quand la lecture ne s'enregistre pas (élément ouvert avant son analyse, ou remis « Non lu » pendant qu'il est ouvert), ni en mouvement réduit ou aux tailles d'accessibilité.
- **Origine** (RG-145, change `fiche-redesign`, E10-05, 23 décembre 2026) : sous l'en-tête d'un élément qui a une fiche, « Écrit par l'IA d'après », puis ce que l'IA a lu : « l'article » (fiche `tech_article`) ou « la page » ; « l'aperçu de la page » quand la page n'a pas pu être lue (RG-23) ; « la description de la vidéo » pour une vidéo YouTube, dont la transcription n'est jamais lue (RG-22), une chaîne ou une playlist étant une page comme une autre ; « le reel : légende, voix, écran » (« la publication Instagram : … » pour une publication) avec ce qui en a été lu, « la légende du reel » si rien d'autre ne l'a été, « l'aperçu du reel » si rien ne l'a été ; « ta note », « ton image ». Pour un lien `http` ou `https`, toucher la ligne ouvre l'original. Sans fiche, aucune ligne. La note de capture n'est pas une source : ce qu'elle a changé se dit à part (RG-155, change `capture-note`, E7-06, 26 décembre 2026). Sous l'origine, « **Noté par toi :** Fictor déjà testé, trop lent sur ton portable. », entier à toute taille de texte, dans un bloc teinté d'ocre : ce que la note ajoute au contenu (`note_added`). Après la dernière section, sous un filet, « Laissé de côté à ta demande : le bootcamp. La transcription garde tout. » (`note_left_out`) : « La transcription » quand la copie en tient une d'après laquelle la fiche a été écrite, « Ton image » pour une image, « L'original » sinon. VoiceOver lit chacun des deux en une fois ; aucun n'est un titre, ni une ligne du sommaire, et la ligne ne compte pas dans la position de lecture (RG-75, RG-76). Insister sur un sujet ne se marque pas. Un texte nul, ou absent d'un élément gardé dans la copie avant la mise à jour, n'affiche rien.
- **Sommaire** (RG-149, même change) : une fiche dont le template montre trois sections titrées ou plus a une **barre de lecture** en bas, toujours là (change `glass-bars`) : un anneau rempli selon la lecture, le titre de la section atteinte (« Début de la fiche » avant la première) et sa place, « Sommaire · 2 sur 5 » ; sous la dernière section, le titre de la partie (« Mes annotations ») et « Sommaire ». Le titre tient sur une ligne et glisse vers le suivant, ou change d'un coup en mouvement réduit. Pendant que l'appli fait défiler la fiche d'elle-même (une ligne du sommaire, « Reprendre », « Revenir »), il attend et ne change qu'une fois, à l'arrivée ou dès qu'un doigt reprend la fiche. Ouverte depuis une carte de la revue, ou aux tailles d'accessibilité, la barre n'est que son anneau, rond, avec l'icône d'une liste. VoiceOver lit dans tous les cas « Sommaire, 6 sections, lu à 42 % », puis la section atteinte, « Pièges, 2 sur 6 ». L'essentiel et ce qui est sous le template ne comptent pas ; le repli n'en a pas. Il ouvre la feuille `contents/[id]`, lue dans la copie : « Début de la fiche », les titres entiers dans l'ordre de l'écran, puis à part « Cherché à ta demande », « Comparé à ta demande », « Trouvé sur le web », « Dans tes autres fiches », « Mes annotations » et « Note de capture » ou « Texte de la note ». « Tu es ici » est sous le dernier titre arrivé en haut ; rien n'est dit « lu ». Toucher une ligne ferme la feuille et mène à ce titre, juste sous la barre du haut, sans dépasser la fin de la fiche ; sans animation quand iOS réduit les mouvements. Y aller n'est pas lire : voir « Lecture », plus bas.
- **Le bas de la fiche** : la barre de lecture et « J'ai lu », ou « J'ai lu » seul, et « Reprendre à N % » au-dessus d'eux. Avec la barre de la revue, l'anneau est à droite de « Plus tard », « Corriger » et « Bien rangé », sans « J'ai lu », et « Reprendre » au-dessus ; aux tailles d'accessibilité, l'anneau est seul dans le coin, « Reprendre » au-dessus de lui. Ce que la barre couvre d'un bord à l'autre ne compte pas comme lu (RG-75) : une fiche courte dont la fin est derrière elle n'est pas finie. L'anneau seul est un coin, il ne cache rien de la lecture. Leur place est laissée libre sous la dernière ligne ; « Reprendre » n'en prend aucune : rien ne bouge quand il part. VoiceOver trouve aussi « Reprendre », « Sommaire » et « J'ai lu » parmi les actions du titre de l'élément, chacun tant que son bouton existe : sans cela, ils viendraient après toute la fiche. « Modifier le titre » y est toujours.
- **Templates** : l'essentiel d'abord, en plus grand et sans encadré (en taille de texte normale au-delà de 240 caractères), puis les faits, le geste principal, et les sections, toutes dépliées, à la même distance l'une de l'autre. `tech_article` (TL;DR, versions en badges, « Ce qui change », sections de détail avec leur code, « Pièges » en avertissements, « Liens »), `tutorial` (« Objectif », « Pas à pas », « Prérequis », « Étapes » numérotées et toutes dépliées avec leur code et le même « Pas à pas », « Résultat attendu » s'il y en a un, « Dépannage ») et `generic`, aussi pour un type créé par l'utilisateur (résumé, « Points clés », sections avec leur code). `tip` (« Astuce », « Précautions », « Matériel », « Étapes » numérotées), `recipe` (« Portions » à changer, « Préparation » et « Cuisson » en minutes, « Pas à pas », « Ingrédients » à cocher, « Étapes » numérotées avec le même « Pas à pas », « Conseils »), `place` (« À faire », « Lieu », « Type de lieu », « Ville », « Adresse », « Ouvrir dans Plans », « Infos pratiques », « Meilleur moment », « Site »), `resource` (« C'est quoi », « Nom », « Lien », « Prix ou licence », « Cas d'usage », « Quand l'utiliser », « Alternatives ») et `note` (« L'idée », « Points clés », « Pistes »). Aux tailles d'accessibilité, un numéro, une puce ou une icône passe au-dessus de son texte. Libellés de l'[export](#export-markdown), qui garde son propre ordre. Une liste vide ou une valeur nulle n'a pas de titre (RG-42). `**gras**` et `` `code` `` s'affichent sans leurs marques ; toute autre marque reste telle quelle (RG-40, RG-41).
- **Sections libres** (RG-103, change `free-sections`) : dans une fiche `tutorial`, `tip`, `recipe`, `place`, `resource` ou `note`, chacune après la dernière partie du template, dans leur ordre : son titre, son texte, puis ses blocs de code à copier ; sans titre commun, et rien de plus quand il n'y en a pas. Elles comptent dans la position de lecture et passent avant « Mes annotations » et « Texte de la note ». « Pas à pas » ne les montre pas. Des sections libres illisibles envoient la fiche au repli.
- **Ingrédients** (décidé avec Ghislain le 7 décembre 2026) : dans leur ordre, chaque suite d'un même groupe sous son nom, les ingrédients sans groupe sous « Autres ingrédients » dès qu'un groupe existe (règle de l'export). Toucher le rond d'une ligne la coche (barrée, grisée) ou la décoche ; toucher ses mots la soulève ([Modifier un passage](#application-mobile), change `fiche-passages`, 29 décembre 2026). Pour VoiceOver, la ligne reste une seule case à cocher, avec les actions du passage. Les coches durent le temps de la fiche ouverte, appli en arrière-plan comprise, et sont perdues en la quittant ; elles ne vont ni au serveur, ni dans la copie, ni dans la file (RG-44 : ce n'est pas une modification de la fiche).
- **Portions** (RG-108, change `recipe-portions`, maquettes validées le 17 décembre 2026) : « − » et « + » en haut de la recette, par un, ou par quart de la recette à partir de 12 ; sans nombre unique, « Quantités × ½ » à « × 4 ». Une fois changées : les quantités recalculées en couleur, dans les ingrédients et les étapes ; sous un ingrédient, « Quantité d'origine, non recalculée » ou « Quantité non précisée », et « Note écrite pour les quantités d'origine » quand sa note contient un nombre ; « Recette d'origine : 4 personnes. » et « Revenir à 4 ». Dans une étape, seule une quantité certaine change ; au-dessus, « En couleur : recalculé. Le reste est écrit pour 4 personnes. » Formes lues et arrondis : spec OpenSpec `recipe-portions`.
- **Équivalent métrique** (RG-166, change `metric-measures`, maquette validée le 29 décembre 2026) : à droite d'un ingrédient en tasses, « oz » ou « lb », « ≈ 240 g » en gris, en colonne ; sous le nom aux tailles de texte d'accessibilité. Dans une étape, entre parenthèses et en gris : « 350 °F (≈ 175 °C) », « 9 pouces (≈ 23 cm) », « 4 oz (≈ 115 g) de beurre ». « Pas à pas » fait de même. Il suit les portions sans être dit « recalculé » ; VoiceOver lit « environ ». Rien quand la source donne déjà la mesure métrique, note de l'ingrédient comprise. Les tasses en grammes : une liste fermée d'ingrédients dans l'appli (`features/recipe/metric.ts`) ; les autres à 240 ml. « 8 oz » d'un liquide connu (lait, bouillon, vin) : « ≈ 240 ml ». Formes lues et arrondis : spec OpenSpec `metric-measures`.
- **Courses** (RG-109, change `shopping-list`) : sous les ingrédients d'une recette, un bouton la met dans la [liste de courses](#liste-de-courses-dans-lappli), ou dit qu'elle y est (« Dans la liste, pour 6 »), ou l'y met à jour (« Mettre la liste à jour, pour 8 »). La fiche d'une recette de la liste s'ouvre sur les portions de la liste. Une fiche ouverte ne change jamais de portions d'elle-même : seul l'utilisateur les change, dans la fiche ou dans la feuille qu'il en enregistre.
- **Pas à pas** (RG-150 ; décidé avec Ghislain le 7 décembre 2026, refait par le change `fiche-step-by-step`, E10-10, 23 décembre 2026) : plein écran, une page à la fois, ouvert depuis le haut d'une recette ou d'un tutoriel qui a des étapes, ou depuis « Étapes », le même des deux côtés. En haut, « Fermer », le titre de la page et une ligne qui se remplit avec les étapes ; en bas, « L'écran reste allumé », « Précédente », « Suivante », et « Terminé » à la dernière page. Aux tailles de texte d'accessibilité, « L'écran reste allumé » est à la fin de chaque page, qui défile, et « Précédente » est une flèche que VoiceOver nomme : le texte de l'étape garde l'écran (correctif du 27 décembre 2026). On passe aussi d'une page à l'autre en glissant. L'écran reste allumé tant que ce mode est ouvert, jamais sur la fiche seule. Le nom de l'étape (« Étape 2 », ou le titre de l'étape d'un tutoriel) a un trait d'encre, tiré à chaque fois que sa page arrive et repris une fois qu'elle n'est plus à l'écran ; son texte est entier dès qu'on le voit (changes `living-fiche`, `steady-motion`). Pressés plusieurs fois de suite, les boutons mènent à la dernière page demandée ; un doigt reprend les pages aussitôt.
  - **Une recette** : « Ingrédients » (les mêmes coches, les mêmes portions à changer), puis « Étape N sur M » en grand, avec « Pour 6 personnes » et, une fois les portions changées, la même ligne « En couleur ».
  - **Un tutoriel** : « Prérequis » s'il y en a, puis « Étape N sur M » avec son titre, son texte et son code à copier, puis une page « Résultat attendu » avec « Dépannage » dessous, ou celui des deux qui existe.
  - **Dans cette étape** : sous le texte d'une étape de recette, les ingrédients qu'elle nomme, dans l'ordre de la recette, avec leur quantité comme dans la liste, sous les mots « Quantités pour toute la recette » : la fiche ne dit pas combien en mettre à chaque étape. Seulement ceux qu'elle nomme avec certitude : le nom entier, ou son premier mot quand il ne peut désigner que cet ingrédient (« parmesan » pour « parmesan râpé ») et qu'aucun autre ne le porte ; jamais un mot qui peut être un plat, une famille ou ce qu'on prépare (« la crème », « le curry », « les légumes ») ; le nom le plus long l'emporte (« sucre glace » sur « sucre »). Rien pour « beurre de cacahuète » quand la recette a du beurre, pour deux ingrédients du même nom, ni pour un ingrédient sans quantité.
  - **Reprendre** : « Fermer » garde la page tant que la fiche est ouverte, et les deux boutons disent « Reprendre à l'étape 3 » ; « Terminé » remet au début. Quitter la fiche, ou une autre analyse qui change les étapes, l'oublie, sans rien envoyer ni écrire. Suivre les étapes ne change ni la position ni le statut de lecture (RG-76).
- **Ouvrir dans Plans** : ouvre `https://maps.apple.com/?q=<maps_query encodé>`, donc l'app Plans ; un échec dit « Impossible d'ouvrir le lien. ».
- **Repli** : une fiche d'un template que l'appli ne connaît pas, et toute fiche qu'elle ne sait pas lire comme son template, s'affichent par le repli : chaque texte et chaque nombre dans l'ordre de la fiche, les listes en listes, un bloc de code en bloc de code ; rien n'est caché (RG-41).
- **Blocs de code** : langage, code tel que stocké en police à chasse fixe, jamais replié (défilement latéral), sélectionnable, légende dessous ; « Copier » met le code exact dans le presse-papiers et devient « Copié » 2 s. Coloré selon son langage (mots-clés, chaînes, commentaires, nombres, types, fonctions ; une paire de couleurs claire et sombre) quand l'appli le connaît (Go, Java, Kotlin, C, C++, C#, Rust, Swift, Python, Ruby, PHP, JavaScript, TypeScript, JSX, Bash, PowerShell, SQL, YAML, JSON, TOML, INI, properties, Dockerfile, nginx, Makefile, diff, GraphQL, HCL, HTML, XML, CSS, avec leurs noms courts) ; `text` ou un langage inconnu reste sans couleur. La coloration ne change jamais le code affiché, sélectionné ou copié.
- **Mentions** : « Privé · jamais envoyé à l'IA » (RG-12) ; « Contenu partiel » avec la raison de l'IA et « Ouvre l'original pour la suite. » (RG-37) ; « Contenu tronqué · La page était trop longue : sa fin n'a pas été lue. » (RG-24) ; « Réanalyse prévue cette nuit · Cette fiche reste affichée jusque-là. » (RG-36).
- **Sans fiche** : « Fiche prévue cette nuit » (extrait), « Lecture de la page en cours… » (en file), « Analyse en cours cette nuit » (dans le batch), et pour un élément privé « Cet élément n'aura pas de fiche : il reste lisible et cherchable. » ; un élément en lien seul (RG-125), privé ou non, dit « Pas de fiche » et « Son site refuse l'IA, ou Hippo n'a pas pu le vérifier. Seuls le titre et le lien sont gardés. », sans aucun bouton d'analyse ; un élément public extrait offre « Analyser maintenant · plein tarif », après une confirmation qui dit le prix, sans parler d'une fiche remplacée, comme pour un élément en échec sans fiche (RG-33, change `news-keep`) ; en échec, « Analyse en échec » avec sa raison (« Fiche trop longue », « Réponse de l'IA refusée », « Erreur du service d'analyse », « Enregistrement impossible ») et, sauf pour un élément privé, « Relancer cette nuit » et « Analyser maintenant · plein tarif », grisés avec « Disponible avec le réseau » hors ligne (RG-33, RG-35).
- **L'original** (RG-45) : « Ouvrir l'original » ouvre l'URL d'un lien dans le navigateur, `http` et `https` seulement (RG-02), et dit « Impossible d'ouvrir l'original. » quand l'ouverture échoue ; une note montre son texte en entier sous « Texte de la note », une image son image.
- **Images** : chargées à la demande depuis `/api/assets/{asset_id}` avec le token, gardées par le cache d'URL du système dans `Library/Caches`, hors sauvegarde (ADR-0018) ; non chargées, « Image disponible avec le réseau », à la place de l'image, un carré au plus : une longue capture d'écran ne laisse pas un écran vide avant le texte ; touchées, plein écran : l'image grandit depuis sa place dans la fiche. Là (change `fluid-changes`, 30 décembre 2026 ; gestes à confirmer par Ghislain à l'usage), pincer l'agrandit ; la toucher deux fois l'agrandit à l'endroit touché, puis lui rend sa taille ; la tirer vers le bas quand elle est entière, « Fermer » ou le geste de retour de VoiceOver la ferme, et elle retourne à sa place. En mouvement réduit, elle vient et part en fondu, et les gestes restent. Une image d'un élément supprimé reste dans ce cache jusqu'à ce qu'iOS l'en chasse.
- **Lecture** (RG-75, RG-76, précisée avec Ghislain le 7 décembre 2026, puis par le change `fiche-read` le 26) : la position est mesurée sur le template seul (de 0 au point où sa fin se voit) ; ouvrir une fiche « À lire » enregistre 0, et elle est lue dès cet instant, sauf si une position ou un « Lu » attend déjà dans la file, que l'écran ne montre pas encore ; la position s'enregistre toutes les 5 s quand elle a bougé d'1 % au moins, tout de suite quand elle atteint 1 % (sa place est gardée) et à 95 % (la fin : « Lu ✓ » sous le template), et en quittant la fiche ; une fiche dont la fin se voit sans défiler est finie en la quittant. Tirer la fiche vers le bas depuis son haut, sa couverture qui grandit, n'est pas la lire : tant qu'elle n'a pas défilé sous son haut depuis son ouverture, sa place et l'offre de reprise restent (une fiche dont la fin se voit sans défiler est finie en la quittant, tirée ou non). Rouvrir une fiche dont la place est gardée propose « Reprendre à N % », que sa croix, un défilement sous le haut de la fiche, un saut du sommaire, « Ne plus reprendre », « Marquer comme non lu » ou une nouvelle analyse de la fiche ouverte (RG-62) retire ; ce qui passe à l'écran pendant qu'elle y retourne ne compte pas comme lu. **Aller à une section n'est pas lire** (RG-149) : ni la position, ni la progression affichée, ni « Lu » ne changent, même à la dernière section. La lecture compte de nouveau, de là où est la fiche, une fois qu'elle a défilé sous le doigt d'une hauteur visible, ou de la moitié de ce qu'elle peut défiler si c'est moins ; défiler sous le template ne compte pas. Quitter la fiche avant enregistre la position lue avant le saut. Le sommaire propose alors en premier « Revenir à N % », la dernière position lue (1 % ou plus), la même après plusieurs sauts de suite ; elle part une fois utilisée, à une nouvelle analyse et en quittant la fiche. Un élément sans fiche n'enregistre jamais de position.
- **Menu « ⋯ »** (menu natif de la barre, avec le bouton d'épingle) : « Épingler » / « Ne plus épingler », « Annoter », « Ma note » (« Le texte de la note » pour une note), « Marquer comme lu » pour un élément à lire, « Marquer comme non lu » sinon, donc dès que la fiche est ouverte (un « Non lu » forcé arrête l'enregistrement jusqu'à la prochaine ouverture), « Ne plus reprendre » tant que la place est gardée (RG-101), « Modifier le titre » et « Modifier un passage » (ci-dessous ; le second pour une fiche qui en a un), « Corriger… » (catégories, type, tags, dans la feuille [« Corriger »](#ranger-un-élément)), « Réanalyser cette nuit · Tarif du batch » et « Réanalyser maintenant · Plein tarif » (élément analysé et public seulement ; la seconde après une confirmation qui dit le prix, jamais renvoyée sans réponse), « Supprimer » après confirmation. Les écritures de RG-102 marchent hors ligne et s'affichent aussitôt ; les réanalyses et « Supprimer » sont grisées hors ligne avec « Disponible avec le réseau ».
- **Modifier le titre** (RG-163, change `item-title`, 28 décembre 2026), pour tout élément, avec ou sans réseau :
  - **Le soulever** : toucher le titre le lève de la page, à sa place, sur une carte ; le reste de la fiche pâlit. « Modifier » est à côté, dessous ou au-dessus selon la place. Toucher ailleurs le repose. Un appui long sélectionne toujours son texte.
  - **L'écrire** : « Modifier » en fait un champ, à la même place, avec « Annuler » et « C'est bon » au-dessus du clavier, à la place de la barre de lecture et de « J'ai lu » ; l'épingle et le menu ⋯ s'en vont pendant ce temps. « Modifier le titre », dans le menu ⋯ ou parmi les actions de VoiceOver, ouvre le champ directement. « C'est bon » ou la touche retour le garde ; vide, il ne peut pas l'être, et « C'est bon » est grisé.
  - **Rien de tapé ne se perd** : « Annuler » ou revenir en arrière avec des mots changés demande « Abandonner tes changements ? ». Si l'iPhone n'a pas pu garder le titre, ou si l'élément a été supprimé sur l'autre iPhone, « Enregistrement impossible » le dit et les mots restent dans le champ.
  - **Un titre à soi** a un **trait de marge** à sa gauche et, dessous, « Modifié par toi ». Toucher le titre ou ces mots le soulève, avec « Hippo avait écrit », son titre, et « Remettre ». « Hippo », pas « l'IA » : avant l'analyse, le titre vient de la page. Sous un titre de Hippo, rien ne s'ajoute.
  - **Le mouvement** : la carte part de la place exacte du titre et y revient, une fois que la fiche montre les mots gardés. La mascotte regarde au-dessus de « C'est bon » pendant qu'on écrit, et saute une fois le titre gardé ; le trait de la marge se tire alors, une seule fois. En mouvement réduit, tout est à sa place d'emblée, sans mascotte. Aux tailles d'accessibilité, pas de mascotte non plus, un long titre défile dans son champ, et « Annuler » et « C'est bon » ne sont que leurs icônes, que VoiceOver nomme.
- **Modifier un passage** (RG-164, RG-165, change `fiche-passages`, 29 décembre 2026), avec ou sans réseau :
  - **Le soulever** : toucher un passage le lève comme le titre, avec « Modifier », « Annoter », « Ajouter » et « Retirer ». « Modifier un passage », dans le menu ⋯, lève le premier à l'écran ; pour VoiceOver, chaque passage porte ses actions. L'appui long sélectionne et copie. Temps, portions, prix, ville et adresse ne se modifient pas ici.
  - **Modifier** : son texte entier, à la même place, avec ses marques de gras et de code ; la touche retour va à la ligne. Un ingrédient a deux champs, « Quantité » et « Ingrédient », avec la quantité telle qu'elle est écrite et « Pour 2 personnes » quand d'autres portions sont affichées. Rien de tapé ne se perd, comme pour le titre.
  - **Un passage modifié** a un trait dans la marge et « Modifié par toi ». Soulevé, il montre « Hippo avait écrit », avec « Remettre » à côté de ces mots.
  - **Annoter** ouvre une carte vide sous le passage, « À propos de : » et sa première ligne au-dessus. L'annotation se lit ensuite dépliée sous lui, sur fond ocre avec une petite vague, « Noté par toi ». La toucher la soulève : « Modifier », « Retirer ».
  - **Ajouter** ouvre une carte vide sous le passage, « Après : » et sa première ligne au-dessus. Gardé, c'est un passage de la même sorte, juste après celui qu'on a touché, même s'il y avait déjà un ajout, avec « Ajouté par toi » ; une étape prend son numéro.
  - **Retirer** laisse « Passage retiré » et « Remettre », sans question. Un ajout, une annotation ou une ligne descendue s'en va avec un message et « Annuler ». Si l'iPhone ne peut pas le remettre, il le dit, puis le message revient.
  - **Après une réanalyse**, ce que l'utilisateur avait écrit est en bas, dans « Noté par toi », après « Mes annotations » : une carte chacun, « À la place de : » ou « À propos de : » avec le texte de Hippo sur trois lignes au plus, ou « Ajouté par toi », puis ses mots. « Modifier » et « Supprimer ».
  - **En tête**, la ligne d'origine finit par « 3 passages de toi » ; les lignes descendues n'y comptent pas. La question avant une réanalyse dit combien de passages descendent, un passage modifié puis retiré compris.
  - **Deux iPhone** : si l'autre a changé le passage pendant la saisie, les deux versions restent, la dernière dans la fiche, l'autre sous « Noté par toi ». S'il l'a retiré, les mots gardés le font revenir.
- **Annotations** : « Mes annotations » avec « Modifier », ou « ＋ Ajouter une annotation » ; la feuille « Annotations » enregistre le texte rogné, un texte vide les efface (RG-09, RG-78) ; la fermer avec des changements demande « Abandonner les modifications ? ». Rien n'y change pendant l'enregistrement. Si l'iPhone n'a pas pu garder le texte, « Enregistrement impossible » le dit et la feuille reste ouverte avec lui ; il y reste aussi, sans pouvoir être enregistré, quand l'élément a été supprimé ailleurs. Rouverte aussitôt, elle part du dernier texte enregistré, même avant que la copie le montre.
- **Note de capture, ou texte d'une note** (RG-03, RG-155, change `capture-note`, 26 décembre 2026) : « Modifier » à côté du titre, ou le menu « ⋯ », aussi sans note, ouvre la feuille « Ma note », qui se tient comme « Annotations » (mêmes boutons, même question à la fermeture, un second appui sur « Enregistrer » sans effet). Vide, elle efface la note de capture ; le texte d'une note ne peut pas l'être (RG-02), « Enregistrer » est alors grisé.
  - **Amorces** : celles de « Capturer », sous le champ, qui défile en lui-même pour qu'elles restent en vue. Aucune pour un élément privé (RG-12), gardé en lien (RG-125) ou de forme `note`.
  - **Ce que devient la note** : la feuille le dit quand aucune analyse n'est proposée. « Ta note comptera à la prochaine analyse. » pour un élément pas encore analysé, en échec, en file, ou hors ligne ; « L'analyse de cette nuit est partie avec l'ancienne note. » ; « Un élément privé n'est jamais envoyé à l'IA, sa note non plus. » ; rien pour un élément gardé en lien.
  - **Relancer** (RG-63) : une note changée, avec le réseau, là où le serveur l'accepterait, la feuille fermée demande « Relancer l'analyse avec cette note ? » (« La fiche sera remplacée et la lecture reprendra au début. ») : « Cette nuit », « Maintenant, plein tarif », « Plus tard ». Rien ne part sans ce choix. L'analyse attend que la note soit arrivée au serveur, 10 secondes au plus ; sinon elle ne part pas : « Tes modifications ne sont pas encore arrivées au serveur. »
  - **« Noté par toi : »** s'en va aussitôt quand la nouvelle note ne commence pas par l'ancienne en entier, même hors ligne : le serveur en juge ensuite sur ce que dit l'ajout (RG-155). Une note vidée emporte aussi, tout de suite, ses demandes sans réponse ; les réponses restent (RG-158). Une note changée autrement les garde telles quelles jusqu'à la synchronisation : seul le serveur sait ce qu'elle demande encore.
  - **Limite acceptée** : tant qu'il n'est pas analysé, une note ou une image tire son titre provisoire de ce texte (RG-26). Hors ligne, ce titre ne change qu'à la synchronisation qui suit l'envoi.
- **Un élément absent** de la copie (inconnu, ou supprimé pendant qu'il est affiché) : « Cet élément n'est plus dans ta bibliothèque. », sous l'icône de tout ce qui n'est plus là, et rien n'est enregistré.

#### Ce que la note a demandé

RG-81, RG-102, RG-145, RG-158, change `capture-note` (26 décembre 2026). Sous le template et « Lu ✓ », avant ce que Hippo trouve de lui-même : « Cherché à ta demande », sur une carte teintée de vert, puis « Comparé à ta demande », de violet. La couleur aide à les reconnaître, le titre dit seul d'où ils viennent. Lus dans la copie, aussi hors ligne, et pour un élément devenu privé (RG-14). Sans demande, ou sans fiche, rien ne se voit.

- **Une réponse** : la demande telle qu'elle est partie, qui l'a écrite et quand, puis ce qui a été trouvé. Pour une recherche, « Recherché et écrit par l'IA le 26 décembre 2026 » et ses phrases, avec leurs sites, qui s'ouvrent comme ceux de « Trouvé sur le web ». Pour une comparaison, les mots cherchés entre guillemets, « Écrit par l'IA d'après tes fiches, le 26 décembre 2026 », et un tableau par fiche comparée.
- **Le tableau** : un aspect par ligne, puis « Ici » et le titre de l'autre fiche, celui que la copie tient aujourd'hui ; toucher ce titre l'ouvre au-dessus. « Ne le dit pas » pour une case vide. Quand trois colonnes ne tiennent plus sans couper un mot (écran étroit ou grand texte : moins de 400 points de large à la taille de texte normale), chaque ligne devient un petit bloc : l'aspect, puis chaque côté sous son nom. VoiceOver lit une ligne d'un coup : « Prix. Ici : 12 € par mois. Parlotte : ne le dit pas. » Une fiche que la copie ne tient pas n'est pas montrée ; si aucune ne l'est, le bloc non plus.
- **Sans réponse**, la demande, puis où elle en est, calculé de son état et de sa date :

  | État | « Cherché à ta demande » | « Comparé à ta demande » |
  | --- | --- | --- |
  | `waiting`, 30 minutes au plus | « Hippo cherche. Réponse dans le quart d'heure. » | « Hippo compare. Réponse dans le quart d'heure. » |
  | `waiting`, ensuite | « Hippo cherche. La réponse arrivera dès que possible. » | « Hippo compare. La réponse arrivera dès que possible. » |
  | `postponed`, avant ce 1er du mois (heure de Paris) | « Budget du mois atteint. Hippo cherchera le 1er janvier. » | « Budget du mois atteint. Hippo comparera le 1er janvier. » |
  | `postponed`, ensuite | « Hippo cherche. La réponse arrivera dès que possible. » | « Hippo compare. La réponse arrivera dès que possible. » |
  | `nothing` | « Rien de sûr trouvé le 26 décembre 2026. » | de même |
  | `no_fiche` | | « Aucune de tes fiches publiques ne parle de « Parlotte ». », qui dit la demande elle-même |
  | `not_sent` | « Cette demande n'a pas pu partir. Tu peux l'écrire autrement dans ta note. » | de même |

- **Un élément privé** ne montre ni demande en attente, ni reportée, ni « n'a pas pu partir » : rien de lui ne part (RG-12). Ses réponses restent, comme « Rien de sûr trouvé » et « Aucune de tes fiches publiques ne parle de… ».
- **Une nouvelle demande à côté d'une ancienne réponse** : la réponse garde sa question et sa date ; la nouvelle demande est dessous, avec son état. La même question posée de nouveau n'est pas écrite deux fois.
- **Rien ne bouge** : une demande qui arrive, change ou part pendant la lecture ne déplace ni le texte, ni la position, ni le statut, mesurés sur le template seul, et n'est pas annoncée.
- **« Retirer »**, un seul bouton par réponse (VoiceOver : « Retirer la réponse à ta recherche », « Retirer la comparaison »), demande « Retirer cette réponse ? » (« La fiche et ta note restent. Hippo ne refera pas cette demande tant que ta note la pose avec les mêmes mots. »), puis le réseau, comme pour le complément web ([ci-dessous](#trouvé-sur-le-web)). L'appli envoie la date de la réponse affichée (`answered_at`) : une autre, arrivée entre-temps et jamais lue, reste, et la synchronisation demandée après la réponse du serveur l'apporte. La réponse s'en va dès celle du serveur, sans attendre la synchronisation, avec l'état d'une demande aux mêmes mots, et VoiceOver dit « La réponse est retirée ». Une réponse plus récente se montre. Une demande sans réponse n'a pas de bouton : elle part avec les mots de la note.

#### Trouvé sur le web

RG-143, RG-145, change `web-supplement` (23 décembre 2026). Ce que l'IA a trouvé sur internet après l'analyse ([complément web](glossary.md#fiche-et-classement)), sous le template et « Lu ✓ », dans une carte de même dessin que « Dans tes autres fiches », qui suit. Sans complément, ou sans fiche, rien ne se voit : ni attente, ni échec. Un élément devenu privé montre celui qu'il a.

- **Une phrase** : sous le titre, « Recherché et écrit par l'IA le 22 décembre 2026 » (la date seule manque si elle est illisible), puis pour chacune la phrase, qui se sélectionne et ne fait rien quand on la touche, et « Source : » ou « Sources : » avec le nom de chaque site, tel que le serveur le donne et en entier. Deux pages d'un même site sous une phrase sont « orane.example (1) » et « orane.example (2) ».
- **Ouvrir** : toucher un site ouvre sa page hors de l'appli, même quand Hippo est hors ligne ; « Impossible d'ouvrir le lien. » s'il ne s'ouvre pas. Une adresse qui n'est ni `http` ni `https` n'est pas un lien : le site est seulement nommé. VoiceOver lit la phrase, puis chaque site : « Source : orane.example, ouvre le navigateur ».
- **Rien ne bouge** : un complément qui arrive, change ou part pendant la lecture ne déplace ni le texte, ni la position, ni le statut, mesurés sur le template seul ; son arrivée n'est pas annoncée.
- **« Retirer »**, un seul bouton au pied de la carte, demande « Retirer ce qui a été trouvé sur le web ? », puis le réseau, comme le retrait d'un lien ([ci-dessous](#dans-tes-autres-fiches)) : même attente, mêmes messages, même bouton grisé hors ligne. Le bloc s'en va dès la réponse, et VoiceOver dit « Ce qui a été trouvé sur le web est retiré ».

#### Dans tes autres fiches

RG-144, RG-145, change `related-items` (23 décembre 2026). Ce qu'une autre fiche sur la même chose apporte, sous le template et « Lu ✓ », séparé de ce qui vient de la source. Sans lien, rien ne se voit.

- **Un lien** : sous le titre, « Lien trouvé et phrase écrite par l'IA » (« Liens trouvés et phrases écrites par l'IA » à partir de deux), puis pour chacun la phrase et « Complétée par « <titre> » » quand l'autre fiche est plus récente, « Complète « <titre> » » quand elle est plus ancienne. Le titre est celui que la copie tient aujourd'hui. Un lien vers un élément que la copie ne tient pas n'est pas montré, sans rien en dire. Au-delà de trois, « Voir les N autres » (« Voir l'autre lien » pour un seul).
- **Ouvrir** : toucher un lien ouvre l'autre fiche au-dessus de celle-ci, aussi hors ligne ; le retour ramène à la première, là où elle était. VoiceOver lit un lien comme un seul bouton : la relation, le titre, la phrase.
- **Rien ne bouge** : un lien qui arrive, change ou part pendant la lecture ne déplace ni le texte, ni la position, ni le statut, mesurés sur le template seul.
- **« Retirer »** demande « Retirer ce lien ? », puis le réseau ; « Envoi au serveur… » s'affiche à côté du bouton jusqu'à la réponse. Dès qu'elle arrive, le lien quitte les deux fiches, sans attendre la synchronisation. VoiceOver va au lien qui prend sa place, ou au titre du bloc si c'était le dernier de plusieurs ; après le seul lien, il dit « Lien retiré ». Sans réponse, « Retrait impossible : serveur injoignable. Réessaie avec le réseau. », et le lien reste. Le serveur a pourtant pu le retirer, si seule sa réponse s'est perdue : le lien disparaît alors à la synchronisation demandée aussitôt, ou à la suivante. Hors ligne, le bouton est grisé avec « Disponible avec le réseau » ; il l'est aussi pendant qu'une autre écriture attend le serveur. Si la synchronisation qui suit échoue et que l'appli redémarre, le lien se voit encore jusqu'à la suivante.

#### Ranger un élément

RG-13, RG-50, RG-51, RG-57, RG-58, RG-60, RG-63, RG-73, RG-74, RG-102, change `filing-sheet` (décidé avec Ghislain le 25 décembre 2026 ; à la place de deux feuilles, « Ranger » et « Corriger »). Une seule feuille pour tout élément de la copie, privé compris, avec ou sans réseau. Dans l'appli, une catégorie secondaire se dit « Aussi dans … » ([ADR-0052](adr/0052-categories-secondaires.md)).

- **L'ouvrir** : toucher la catégorie de l'en-tête de la fiche, « À trier » ou « Aussi dans … » ; « Corriger… » dans le menu de la fiche ; « Corriger » dans la revue, sur une carte d'« À lire » ou de « Reprendre la lecture », et sur une ligne de la Bibliothèque. Elle s'ouvre sur « Catégorie ». Toucher la ligne du type dans l'en-tête, ou « Choisir un type », l'ouvre sur « Type ». Son titre est le mot touché (change `signs-and-gestures`, 28 décembre 2026) : « Corriger » quand un « Corriger » l'a ouverte, « Ranger » depuis la catégorie, le type ou son adresse. Le reste ne change pas, et son bouton dit toujours « Ranger ».
- **Ce qu'elle montre** : trois sortes, « Catégorie » (« Catégories » dès qu'il y en a deux), « Type » et « Tags », chacune avec sa valeur ; un champ, « Chercher ou créer » ; les choix de la sorte ouverte. Les sortes et le champ restent en vue pendant que la liste défile.
- **Où ira l'élément, en pastilles** (change `category-card`, 28 décembre 2026) : entre les sortes et le champ, une pastille par catégorie choisie. La principale vient d'abord, remplie de sa couleur et marquée « principale », puis trois autres au plus ; « et 2 autres » compte le reste. La croix d'une pastille retire sa catégorie ; le reste de la pastille ne répond pas. Sans aucune catégorie, « Sans catégorie, l'élément est dans À trier. » est à leur place. Elles laissent leur place dès qu'on tape dans le champ. Quand elles prennent une ligne de plus, la liste suit : la ligne qu'on vise ne bouge pas sous le doigt.
- **Les catégories** : l'arbre des rayons. Les branches où l'élément est rangé sont dépliées, les autres repliées ; ce qu'on y déplie ne change pas les rayons. Une ligne a trois cibles :
  - son **nom** y range l'élément : elle devient la principale, à la place de l'ancienne, qui part ; si l'élément y était déjà, les deux s'échangent ;
  - sa **flèche** la déplie ou la replie ;
  - son **+**, au bout de la ligne, l'ajoute aux autres et devient une coche, qui la retire. La principale porte « Principale » à la place : elle se retire par la croix de sa pastille, et la première des autres prend sa place : celles que l'élément avait déjà, dans l'ordre de l'arbre, puis celles ajoutées depuis. Tout retirer range dans À trier, et la feuille le dit.
- **Combien** : autant qu'on veut, jusqu'aux 50 autres que prend le serveur. Une de plus est refusée en mots (« 51 catégories au plus »).
- **Le type** : tous les types, avec « Proposé » sur une proposition. « La fiche garde sa mise en forme. » est dit d'un élément qui a une fiche ; aucune analyse n'est proposée.
- **Les tags** : ceux de l'élément, chacun avec ✕, cinq au plus, puis ceux qui existent. Un tag tapé est normalisé (RG-58).
- **Le champ** trouve à tout niveau, sans tenir compte des majuscules ni des accents. Une catégorie trouvée dit où elle est. En choisir une vide le champ et la montre à sa place dans l'arbre. La touche retour choisit ce qui porte exactement ce nom ; elle ne crée jamais une catégorie ni un type.
- **Créer une catégorie** (change `category-card`, 28 décembre 2026) : « Nouvelle », à côté du champ, ou « Créer « … » », sous ce qui est trouvé, ouvre la carte d'une catégorie par-dessus la feuille. Elle a déjà le nom tapé et, pour place, la racine de la branche où va l'élément, ou « Premier niveau ». Une fois créée, la catégorie devient la principale, à sa place dans l'arbre. Fermer la carte avant la réponse ne change pas le rangement : la catégorie est seulement dans l'arbre. La feuille garde dessous tout ce qu'elle avait. Le serveur ne reçoit que ce qui décrit la catégorie, jamais rien de l'élément.
- **Créer un type** : « Créer « … » » le crée dans la feuille et le donne à l'élément.
- **Créer demande le réseau** : une création part tout de suite au serveur ; sans réseau, la carte ou la feuille le dit, et le reste marche. Ce qui est créé reste, même si l'élément n'y est pas rangé : un message le dit une fois la feuille fermée.
- **Un seul bouton**, en bas, dit tout ce qui sera fait : « Ranger dans Cuisine », « Ranger dans Cuisine et Infra », « Ranger dans Cuisine et 2 autres », « Mettre dans À trier » ou « Garder dans À trier ». Rien de l'élément n'est écrit avant. Il écrit chaque sorte qui a changé, puis ferme la feuille ; sans changement, il la ferme sans rien écrire. « Annuler », ou tirer la feuille vers le bas, n'écrit rien. Si l'iPhone n'a pas pu garder un changement, « Enregistrement impossible » le dit et la feuille reste ouverte ; le bouton n'écrit alors que ce qui manque. Aux tailles de texte d'accessibilité, le bouton est dans la barre de la feuille.
- **Le message** : la feuille fermée, il dit ce qui a changé (« Rangé dans Cuisine. Type : Tuto. », « Dans À trier. », « Tags modifiés. »), avec « Annuler », qui remet ce qu'était l'élément à l'ouverture. Un premier type ne s'annule pas (le contrat n'efface pas un type) : dit seul, il est sans « Annuler » ; avec le reste, il reste, et l'appli le dit. Si l'une des catégories à remettre n'existe plus, aucune n'est remise, et l'appli le dit. Un refus du serveur est dit à part, et l'élément redevient ce qu'il était.
- **Une catégorie supprimée ou fusionnée** ailleurs pendant que la feuille est ouverte : elle seule quitte le brouillon, remplacée par celle où elle a été fusionnée si l'élément y était déjà rangé ; la première des autres prend la place de la principale. S'il ne reste rien, la feuille reprend les catégories de l'élément : seul l'utilisateur le range dans À trier.
- **Rouvrir la feuille aussitôt** part toujours du dernier rangement, même avant que la copie le montre.

#### Voix et écran d'un reel dans la fiche

RG-106 et RG-107, changes `reel-voice` (maquettes validées le 17 décembre 2026) et `reel-images` (maquettes validées le 19 décembre 2026, option A : une seule feuille). Tout vient de `reel_sources`, gardé dans la copie locale : rien ne demande le réseau, et un élément qui ne l'a pas (tout ce qui n'est pas un reel écouté ou regardé, une copie plus ancienne) ne montre rien de plus. Un reel gardé dans la copie avant `reel-images` n'a pas les quatre membres de l'écran : ils se lisent comme nuls (`reelSourcesOf`), sans migrer la copie ; ses sources et sa transcription s'affichent comme avant.

- **Sources** : juste avant le coût, dans le même style, seulement avec une fiche. « Sources : », puis ce à partir de quoi la fiche a été écrite, dans cet ordre, séparé par « , » : « légende », « voix » et « écran », ou « couverture » pour un reel sans vidéo dont la couverture seule a été lue. La voix et l'écran ne sont nommés que si la fiche a été écrite après eux (`in_fiche`, `screen_in_fiche`) : « Sources : légende, voix » quand l'écran a été lu après elle. Puis ce qui manque, chacun après « · », la voix d'abord :
  - la voix : « pas de voix dans ce reel », ou « voix non écoutée (…) », avec « vidéo non disponible », « plus de 5 minutes », « vidéo trop lourde », « son illisible », « service indisponible » ou « budget du mois atteint » ;
  - l'écran : « rien à lire à l'écran » (`blank`), ou « écran non lu (…) », avec « vidéo non disponible », « plus de 5 minutes », « vidéo trop lourde », « vidéo illisible », « service indisponible » ou « budget du mois atteint ».

  Une issue que l'appli ne connaît pas : « voix non écoutée » ou « écran non lu », sans raison. Une voix ou un écran nuls (jamais écoutée, le NAS n'ayant pas de clé Mistral ; jamais regardé) : rien n'en est dit. Exemples : « Sources : légende, voix, écran » ; « Sources : légende, écran · pas de voix dans ce reel » ; « Sources : légende, couverture · voix non écoutée (vidéo non disponible) » ; « Sources : légende, voix · écran non lu (service indisponible) ». Sans rien de nommé, les raisons seules, la première lettre en capitale (« Voix non écoutée (service indisponible) », « Écran non lu (service indisponible) ») ; aucune ligne pour une fiche écrite sans légende, voix ni écran, et sans raison à dire.
- **Le bouton**, sous « Ouvrir l'original », avec ou sans fiche : « Lire la transcription et l'écran » avec une transcription et un texte de l'écran (« Lu à l'écran » ou « Montré »), « Lire l'écran » avec un texte de l'écran seul, « Lire la transcription » avec une transcription seule, aucun sans texte.
- **La feuille** (`transcript/[id]`) : « OK » la ferme ; l'ouvrir n'est pas quitter la fiche : la position de lecture ne bouge pas (RG-75). Avec une transcription seule, comme avant : titre « Transcription », « Transcription automatique, elle peut contenir des erreurs. », puis le texte entier. Avec un texte de l'écran : titre « Transcription et écran », ou « Lu à l'écran » sans transcription ; « Écrit par une machine, à partir du son et des images : il peut contenir des erreurs. », ou « … à partir des images … » sans transcription ; puis « Voix », « Lu à l'écran » et « Montré », chacune seulement avec son texte. Chaque texte est entier, sélectionnable, coupé en morceaux de 4 000 caractères au plus (`transcriptPieces`) ; aucun lien n'est reconnu : une adresse lue à l'écran se sélectionne et ne s'ouvre pas. « Montré » garde une phrase par ligne, telle que l'IA l'a écrite. Ouverte par son adresse pour un élément absent ou sans aucun texte : « Cet élément n'est plus dans ta bibliothèque. », jamais une feuille vide.
- **Pendant une analyse immédiate** d'un reel ou d'une publication Instagram publics, sous « Analyse en cours… » : « Hippo écoute la voix et lit l'écran, c'est un peu plus long. » quand les deux sont à faire, « Hippo écoute aussi la voix, c'est un peu plus long. » quand seule la voix l'est, « Hippo lit aussi l'écran, c'est un peu plus long. » quand seul l'écran l'est. La voix est à faire sans `reel_sources` ou quand son issue se retente (`unreadable`, `unavailable`, `budget`) ; l'écran, sans `reel_sources`, quand il est nul, ou quand son issue se retente (les mêmes trois). Une voix nulle ne l'est pas : le NAS n'a pas de clé Mistral. VoiceOver le dit une seule fois, avec la première ligne. L'appli reconnaît l'adresse, le serveur seul décide d'écouter et de regarder : sans clé Mistral pour un reel jamais écouté, ou sans clé Anthropic, la ligne en dit trop (accepté). L'appli attend la réponse 7 min 30 (`ANALYZE_TIMEOUT_MS`, 450 000 ms : le serveur attend 7 minutes les 6 min 15 s de l'analyse, plus une marge).

### Liste de courses dans l'appli

Change `shopping-list` (E7-05, maquettes validées par Ghislain le 17 décembre 2026), RG-109. Textes et cas exacts : spec OpenSpec `shopping-list-screen`. Côté serveur : [Liste de courses](#liste-de-courses).

- **Ajouter une recette** : depuis sa fiche, la feuille « Ajouter aux courses » montre les portions à régler et chaque ingrédient coché, sauf ceux cochés dans la fiche ; « Aucun » / « Tous ». Pour une recette déjà dans la liste, les ingrédients cochés sont ceux que la liste tient, reconnus à leur nom et leur quantité, puis à leur nom seul ; une ligne dont l'ingrédient a quitté la recette reste, avec « Plus dans la recette », et sa quantité ne suit que les portions changées depuis ; « Retirer cette recette de la liste ». Enregistrer garde les coches, sauf celle d'une ligne dont la quantité à acheter augmente.
- **Une recette est dans la liste** tant qu'une de ses lignes n'est pas cochée. Toutes cochées, elle est achetée : l'ajouter de nouveau crée des lignes neuves.
- **Rangées** : les lignes de même nom (casse et pluriel ignorés, accents gardés) dont les quantités s'additionnent en font une seule : poids, volume, même chose comptée, même cuillère. Le total se calcule sur les quantités exactes ; ce qui s'achète entier est arrondi au-dessus, mais pas une cuillère ni un verre. Une tasse, « oz » et « lb » comptent dans leur équivalent métrique (RG-166) : « 250 g » et « 2 tasses » de farine font « ≈ 490 g », la mesure de chaque recette restant dans le détail ; la feuille d'une recette fait de même. Le détail dit la part de chaque recette (« Curry 1 ½ · Tarte 2 »), un long titre coupé après un mot. Une quantité que l'appli ne sait pas lire n'est jamais additionnée (« 2 × une douzaine ») ; multipliée, elle est dite « quantité d'origine ». Une ligne sans quantité rejoint la première rangée de son nom.
- **Rayons du magasin** : « Fruits et légumes », « Pain et pâtisserie », « Crèmerie et œufs », « Viandes et poissons », « Épicerie », « Surgelés », « Boissons », « Maison », « Autres », par une liste de mots dans l'appli, sans IA. Un mot inconnu va dans « Autres ».
- **Gestes** : toucher une rangée coche ou décoche toutes ses lignes ; cochée, elle passe dans « Dans le panier · N », en bas. « Retirer les cochés » ; « Vider la liste » (menu « ⋯ »), après confirmation ; un appui long offre « Voir la recette » (si la copie la tient encore) et « Retirer ». Le champ du haut ajoute une ligne à la main et reste prêt pour la suivante.
- **La mer monte** (change `bare-screens`, E10-26, choisi par Ghislain sur maquette le 30 décembre 2026) : en tête, sous le ciel de l'heure, une mer dit ce qui reste (« 5 à prendre », « pour 2 recettes ») et monte à chaque rangée cochée, du même pas ; décocher la fait redescendre. Tout coché, « Tout est pris » et la mascotte sort de l'eau. Le nom d'une rangée cochée est rayé d'un trait d'encre tiré depuis la gauche. Chaque rayon a son icône, sur sa couleur, et son nombre de rangées. En mouvement réduit, l'eau est tout de suite à son niveau.
- **États** : la ligne de synchro quand elle a quelque chose à dire, puis « 2 changements à envoyer » ; vide, « Rien à acheter » et « Voir les recettes » ; jamais reçue, « Liste pas encore reçue », et on peut quand même taper une ligne.

### Hors ligne

E5-09, change `offline-cache` (2 décembre 2026) : la lecture et la recherche sans réseau (RG-97, [ADR-0018](adr/0018-lecture-hors-ligne.md)). Change `item-fiche` (E5-04, 7 décembre 2026) : les **écritures d'un élément** sans réseau (RG-102), par la [file d'écritures](#file-décritures). Change `app-capture` (E5-05, 15 décembre 2026) : les **captures** de l'appli, par la même file (RG-06). Change `news-today` (E8-03, 16 décembre 2026) : les [éditions du matin](#éditions-du-matin-dans-la-copie) des 7 derniers jours (RG-124), et leur marque « lue » par la même file (RG-123). Change `shopping-list` (E7-05, 17 décembre 2026) : la [liste de courses](#changements-de-la-liste-de-courses) (RG-109). Change `news-follow` (E8-06, 18 décembre 2026) : les [nouvelles suivies](#nouvelles-suivies-dans-la-copie) et leurs fils, et leurs [gestes](#gestes-sur-les-nouvelles-suivies) par la même file (RG-128). Les images ne sont pas copiées : elles viennent à la demande, avec la [fiche](#fiche). Code : [conventions de l'appli, « Copie locale »](dev/conventions-app.md#copie-locale).

**Copie locale** (`hippo-cache.db`) — une copie jetable de la bibliothèque de l'utilisateur. Chaque élément y garde l'`Item` tel que `GET /api/sync` l'a répondu ([synchronisation](#lecture-recherche-et-synchronisation)), écrit seulement par la synchronisation ; ce que les listes, filtres, compteurs et la recherche en montrent tient compte en plus des écritures en attente de la file. Les écrans la lisent toujours, même en ligne ; jamais l'API.

- Elle garde les éléments, les tags et les autres catégories de chaque élément, les catégories, les types de contenu et les tags. Un élément garde en colonnes ce qu'un filtre ou un tri lit (type, catégorie, épingle, statut de lecture, statut de traitement, privé, forme, dates de création et de modification en millisecondes), et l'`Item` complet en JSON, fiche comprise. Une carte lit un résumé gardé à côté, jamais la fiche ; « En cours » y lit la position de lecture.
- Les compteurs (`item_count`) reçus sont ignorés : la copie les recalcule ([ADR-0035](adr/0035-contrat-identifiants-et-synchronisation.md)). Celui d'une catégorie compte ses éléments et ceux de toutes ses sous-catégories, à tous les niveaux, que la catégorie soit la principale ou une autre de l'élément ; un élément rangé dans plusieurs d'entre elles compte une fois. Le filtre par catégorie les prend de même (RG-50, RG-51).
- **Arbre des catégories** : sans profondeur maximale, chaque catégorie de la copie une seule fois (change `category-levels`). Une catégorie dont la parente est absente de la copie est rangée parmi les racines, avec ses sous-catégories. Entre deux pages d'une synchronisation, deux catégories peuvent se trouver l'une sous l'autre (chacune arrive à la date de sa dernière écriture) : celle du plus petit identifiant est alors montrée comme racine, l'autre sous elle, jusqu'à la page qui manque.
- Couleur d'une catégorie : sa couleur ; sinon celle de la catégorie la plus proche au-dessus d'elle qui en a une ; sinon le `display_color` reçu pour la plus haute, dans la copie, au-dessus d'elle (elle-même si elle n'en a pas) (RG-59). Une catégorie recolorée ou décolorée change donc celles sous elle sans que le serveur les réécrive ; il réécrit pourtant celles qui en héritent (E4-07, [catégories](#catégories)), pour que sa propre réponse ne change jamais sans que la synchronisation le dise. La copie n'en dépend pas.
- Icône d'une catégorie (RG-130) : la même règle, avec `icon` puis `display_icon`, et le dossier à défaut. Les deux sont lues dans la réponse gardée en JSON : une copie remplie avant les icônes montre des dossiers, puis la synchronisation suivante la complète, sans la refaire.
- Dossier `Library/Caches` de l'appli, hors des sauvegardes iCloud et ordinateur de l'iPhone (RG-92). iOS peut vider ce dossier faute de place : l'appli resynchronise alors tout.
- Liée à son serveur et à son token par une empreinte (16 octets d'un SHA-256 de l'URL et du token ; le token n'est jamais gardé) : une copie remplie pour une autre empreinte est vidée, éditions, liste de courses, nouvelles suivies et cartes passées d'une revue comprises, et resynchronisée (RG-90).
- Les éléments privés y sont comme les autres (RG-11). Rien de la copie n'est loggé ni envoyé ailleurs ; rien ne va à l'IA (RG-12).
- **Pour le bloc de la revue** (change `review`, E5-06) : chaque élément garde sa date d'analyse en millisecondes (`analyzed_ms`, nulle s'il n'a jamais été analysé), remplacée par chaque ligne reçue ; la copie garde la date de revue (`last_review_at`) de la **dernière page** de la dernière synchronisation, remplacée et jamais maximisée, comparée comme un instant. Une dernière page sans ce membre (un serveur plus ancien) ou avec une valeur illisible la laisse **inconnue**, sans faire échouer la synchronisation ; une synchronisation coupée avant sa dernière page la garde. Une copie remplie pour une autre empreinte l'oublie. La revue elle-même se fait en ligne seulement ([Revue de la nuit](#application-mobile)).
- **Pour l'élément oublié** (RG-151, change `today-scene`) : rien n'est gardé, tout est calculé. La copie rend les identifiants des éléments « À lire » qui ont une fiche et dont le jour de capture date de plus de 30 jours, au calendrier de l'iPhone ; ceux que le bloc « À lire » montre sont écartés, et l'élément montré est celui dont l'empreinte, calculée sur la date du jour et son identifiant, est la plus petite. Deux iPhone à jour montrent donc le même, et il reste toute la journée, sauf si un élément entre dans le tirage ou en sort. L'âge seul n'en fait entrer aucun avant minuit. Mais en cours de journée, un élément ancien peut y entrer (poussé hors du bloc « À lire » par un plus récent, remis « Non lu », sa fiche reçue) et prend la place de celui qui est montré si son empreinte est plus petite ; celui qui est montré peut en sortir (lu, ouvert, supprimé, ou monté dans le bloc « À lire »), et le suivant prend sa place. Les autres peuvent partir sans rien changer. Une seule lecture, par l'index des dates, puis celle de l'élément tiré ; relu quand la copie change et quand le jour change.
- **Pour la bouteille à la mer** (RG-167, change `sea-fantasies`) : rien n'est gardé non plus. Le dimanche seulement, la copie rend les éléments lus qui ont une fiche, avec leur dernière lecture (`read_progress_at`, écritures en attente comprises). De l'identifiant et de cette date se calcule l'unique dimanche de l'élément ; s'il y en a plusieurs ce jour-là, le même rang que pour l'élément oublié choisit. Un élément ignoré ne revient donc pas, sans que rien ne le retienne. Exception acceptée : le dimanche suit le fuseau de l'iPhone, et un voyage peut le décaler d'une semaine.
- **Schéma versionné** (`PRAGMA user_version`) : une copie plus ancienne est migrée en une transaction, ses lignes, son jeton et une complète interrompue gardés ; la version 2 ajoute la date d'analyse, déduite de l'`Item` déjà gardé, sans synchronisation complète, et la date de revue, inconnue jusqu'à la synchronisation suivante ; la version 3 ajoute les éditions, vides jusqu'à la synchronisation suivante ; la version 4 (change `news-keep`) les garde lisibles et les fait redemander une fois, pour savoir quels médias refusent l'IA ; la version 5 (change `shopping-list`) ajoute la liste de courses, vide jusqu'à la synchronisation suivante ; la version 6 (change `news-follow`) ajoute les nouvelles suivies, vides jusqu'à la synchronisation suivante, sans redemander aucune édition ; celle du change `item-covers` donne aux listes les couvertures qu'une appli plus ancienne a reçues sans savoir les montrer ; la version 11 (change `secondary-categories`) ajoute les autres catégories de chaque élément, tirées de l'`Item` déjà gardé, sans synchronisation complète ; la version 12 (change `review-deck`) ajoute les cartes passées d'une revue pas terminée (RG-148), qui ne viennent d'aucun serveur : une synchronisation complète les laisse ; la version 13 (change `web-supplement`) fait chercher les compléments web qu'une appli plus ancienne a reçus, tirés de l'`Item` déjà gardé, sans synchronisation complète et sans toucher aux écritures en attente ; la version 14 (change `capture-note`) fait de même pour les phrases trouvées à la demande d'une note. Une version inconnue ou une migration qui échoue efface la copie, qui se resynchronise.

**Déclencheurs** — l'ouverture de l'appli, chaque retour au premier plan, et la demande d'un écran (tirer pour rafraîchir, dans la Bibliothèque, rayons et listes ; « Réessayer », sans copie ; « Synchroniser maintenant », dans Réglages). Une seule synchronisation à la fois : une demande pendant qu'une tourne en lance **une seule** à la suite, pour qu'une capture partagée entre-temps ne soit jamais manquée. Passer en arrière-plan annule la synchronisation en cours, la lecture de la liste de courses et le rafraîchissement des éditions, sans afficher « hors ligne ». Ni minuterie, ni synchronisation en arrière-plan.

**Application des pages** :

- **Complète** (pas de jeton) : chaque page est écrite, une transaction par page, dans la **copie suivante** ; à la dernière page, une seule transaction remplace la copie courante par la copie suivante et garde le jeton. Jusque-là, la copie courante reste lisible (RG-98).
- **Incrémentale** (avec le jeton) : chaque page est appliquée à la copie courante dans sa transaction, les lignes par leur id, les marques de suppression en supprimant la ligne. Le nouveau jeton n'est gardé qu'après la dernière page ; une synchronisation coupée garde les pages appliquées et l'ancien jeton.
- Un écran ne voit jamais une demi-page.
- Une ligne qui en référence une pas encore reçue est tolérée jusqu'à la synchronisation suivante. Une catégorie, un type ou un tag absent de la copie ne compte ni dans les filtres, ni dans les noms de tags d'un élément, ni dans l'index local ; un élément dont la catégorie a été supprimée n'est ni dans À trier ni sous une catégorie, comme sur le serveur.
- Le serveur ne réécrit pas les éléments d'un tag renommé ou supprimé : après chaque page, la copie réindexe les éléments de la page et ceux qui portent un tag reçu ou supprimé par elle.

**`410 sync-expired`** (autre époque de la base, sauvegarde restaurée, jeton de plus de 30 jours) — l'appli oublie son jeton et lance tout de suite une synchronisation complète. La copie courante reste lisible jusqu'au remplacement ; si le réseau tombe entre-temps, elle reste, et la synchronisation suivante est encore complète (RG-98, décidé avec Ghislain le 2 décembre 2026). Un `400` sur une incrémentale lance de même une complète, une fois.

**Reprise d'une complète interrompue** — le curseur de la dernière page appliquée est gardé avec elle ; la synchronisation suivante repart de ce curseur, sans jeton. Un `400` ou un `410` sur ce curseur efface la copie suivante et recommence la complète depuis le début, une fois.

**État de la synchronisation**, montré par les écrans. Il ne parle que de la bibliothèque, jamais des [éditions](#éditions-du-matin-dans-la-copie) :

| État | Quand | Copie |
| --- | --- | --- |
| jamais synchronisée | aucune synchronisation réussie | vide |
| en cours | une synchronisation tourne, avec le nombre de lignes et d'éléments reçus | inchangée jusqu'à la page appliquée |
| à jour | la dernière page est appliquée, avec sa date | à jour |
| hors ligne | pas de réponse en 30 s, réseau absent, `502`, `503`, `504` (le sidecar Tailscale répond `502` pendant la mise à jour de nuit), avec la date du dernier succès | gardée |
| resynchronisation | une complète remplace une copie existante, après un `410` ou un `400` | gardée, lisible |
| token refusé | `401` | gardée |
| échec | `500`, un autre statut, une réponse qui n'est pas une page | gardée ; pas de nouvel essai en boucle, le déclencheur suivant réessaie |
| copie indisponible | la copie ne peut pas s'ouvrir (dossier inattendu, SQLite sans FTS5) | aucune |

#### Éditions du matin dans la copie

Change `news-today` (E8-03, 16 décembre 2026), RG-124. La copie garde les éditions des 7 derniers jours, celle du jour comprise, à la date de Paris. Elles ne passent pas par `/api/sync` : elles ont [leurs propres routes](#lire-une-édition). Code : [conventions de l'appli, « Copie locale »](dev/conventions-app.md#copie-locale).

**Quand** — après une synchronisation qui finit à jour ou en échec. Pas après « hors ligne », « token refusé » ou une annulation. Si une autre synchronisation suit aussitôt, c'est après elle.

**Comment** :

1. L'appli demande la liste. Un `404` (un serveur plus ancien que l'appli), une autre erreur ou une réponse illisible ne change rien. Les jours hors des 7 de l'iPhone sont ignorés.
2. Une édition absente de la liste quitte la copie. Une édition lue sur un autre iPhone devient lue, sans être redemandée.
3. L'appli demande une à une les éditions qui manquent, la plus récente d'abord, et garde chacune dès qu'elle arrive. Une édition refaite (un autre `made_at`) remplace l'ancienne, lisible jusque-là.
4. Quand plus rien ne manque, la copie retient l'heure de la liste. Sans cette heure, l'appli ne peut pas affirmer qu'un jour n'a pas d'édition.

**Les propositions « Moins »** (RG-141, change `dismiss-learns`, copie version 9) — chaque liste remplace, dans la même écriture, les propositions que la copie tient ; un échec les garde, une liste d'un serveur plus ancien n'en a pas. Une proposition à laquelle le serveur a répondu quitte la copie aussitôt, et une liste demandée avant cette réponse ne la ramène pas. Une copie ouverte pour un autre serveur ou un autre token les perd ; une synchronisation complète les garde. Les proches d'un écart restent dans l'édition gardée, telle que le serveur l'a répondue.

**Quand ça échoue** — rien n'est dit, et la synchronisation suivante reprend ce qui manque.

| Cas | Effet |
| --- | --- |
| le serveur répond à une édition par une erreur, ou par autre chose qu'une édition | elle est sautée, les suivantes sont demandées |
| pas de réponse, ou 30 s dépassées | arrêt ; les éditions déjà reçues restent |
| une synchronisation commence, ou l'appli passe en arrière-plan | arrêt, de même |

**La bibliothèque n'attend jamais les éditions** — la synchronisation est finie, et le rejeu part, sans attendre les éditions. Le prix : une écriture acceptée pendant ce temps demande une synchronisation, et l'édition en cours de réception est redemandée.

**Effacement** — à l'ouverture de l'appli et au début de chaque synchronisation, même sans réseau, les éditions de plus de 7 jours sont supprimées. Leur texte est écrasé dans le fichier de la copie. Il peut rester dans le journal de SQLite jusqu'à l'ouverture suivante de l'appli, qui le vide. Une synchronisation complète ne touche pas aux éditions.

#### Nouvelles suivies dans la copie

Change `news-follow` (E8-06, 18 décembre 2026), RG-128. La copie garde chaque nouvelle suivie de l'utilisateur, active ou arrêtée : sa tête telle que la liste la répond, et son fil tel que sa propre lecture le répond (table `follows`). Elles ne passent pas par `/api/sync` : elles ont [leurs propres routes](#nouvelles-suivies).

**Quand** — juste après les éditions, dans le même travail qui suit une synchronisation ; un échec des éditions n'empêche pas de les demander.

**Comment** :

1. L'appli demande la liste (`GET /api/follows`). Un `404` (un serveur plus ancien que l'appli), une autre erreur ou une réponse illisible ne change rien.
2. Les gestes que le serveur avait acceptés avant cette liste quittent la file. Une nouvelle suivie absente de la liste quitte la copie ; une tête qui a changé (arrêtée, reprise, un matin calme de plus) est réécrite tout de suite ; une nouvelle suivie arrive avec sa tête, sans fil.
3. L'appli demande une à une (`GET /api/follows/{id}`) celles dont le nombre d'étapes diffère du fil gardé, et garde chacune dès qu'elle arrive. Un fil illisible ou en erreur est sauté, les autres demandés, et redemandé à la synchronisation suivante ; pas de réponse : arrêt, ce qui est gardé reste.

**La bibliothèque n'attend jamais les nouvelles suivies**, comme les éditions. Une synchronisation complète les garde ; leurs écritures écrasent dans le fichier ce qu'elles remplacent, comme celles des éditions.

**Ce qui est montré** — la copie, puis les gestes de la file, dans leur ordre : une création ajoute son événement (lu dans l'édition de la copie) tant que la copie ne tient pas la nouvelle suivie ; un arrêt l'arrête maintenant ; une reprise efface l'arrêt et les matins calmes. Un événement est suivi quand une nouvelle suivie active a pour origine son jour, son `made_at`, sa section et sa place ; une suite, par l'identifiant de sa nouvelle suivie. Rien de cet état n'est stocké.

#### File d'écritures

Change `item-fiche` (E5-04, 7 décembre 2026), RG-102. L'épingle, les annotations, la note de capture ou le texte d'une note (change `capture-note`, E7-06, 26 décembre 2026), le titre (change `item-title`, E7-08, 28 décembre 2026), la position et le statut de lecture forcé, le type, la catégorie et les tags d'un élément s'écrivent d'abord dans la **file d'écritures** de l'iPhone, s'affichent tout de suite, et partent au serveur par le **rejeu**, avec ou sans réseau. Supprimer, analyser maintenant et relancer ne passent jamais par la file : ils demandent le réseau. Depuis le change `app-capture` (E5-05, 15 décembre 2026), la file garde aussi les [captures à envoyer](#captures-à-envoyer) ; depuis le change `news-today` (E8-03, 16 décembre 2026), les [éditions lues](#éditions-lues) ; depuis le change `shopping-list` (E7-05, 17 décembre 2026), les [changements de la liste de courses](#changements-de-la-liste-de-courses) ; depuis le change `news-follow` (E8-06, 18 décembre 2026), les [gestes sur les nouvelles suivies](#gestes-sur-les-nouvelles-suivies).

**La file** (`hippo-writes.db`) — un fichier à part, à côté de la copie dans `Library/Caches` (hors des sauvegardes, RG-92), avec sa propre version de schéma ; jamais effacé avec la copie, qui reste jetable. Liée à la même empreinte de serveur et de token que la copie, jamais au token lui-même : ouverte avec une autre empreinte, elle est vidée, captures, images, éditions lues, changements de la liste et gestes sur les nouvelles suivies compris (RG-90). **Version 8** (change `item-title`, le titre parmi les champs ; la 7, change `capture-note`, y avait mis la note) : une file plus ancienne est migrée en une transaction, tout ce qui y attend gardé ; une version plus récente la recrée vide. Une migration qui échoue (iPhone plein) la recrée aussi, sauf si elle tient quelque chose que le serveur n'a pas, la lecture et les marques des éditions à part : le fichier reste alors tel quel, la copie est indisponible et l'appli le dit (« Copie locale indisponible. Ferme puis rouvre l'appli. »), jusqu'à ce que la migration réussisse. La copie et la file s'ouvrent ensemble ; l'une indisponible rend la copie indisponible. Elle garde, par élément :

- **une ligne par champ** (épingle, annotations, note, titre, catégories, type, tags), son corps `PATCH /api/items/{id}` exact, réduit à ce champ (la catégorie principale et les autres en sont un seul, toujours envoyées ensemble, `category_id` et `secondary_category_ids` ; une ligne écrite par une appli d'avant `secondary-categories` ne porte que la première, et garde les autres) : une nouvelle écriture du même champ remplace la ligne en attente et passe en fin de file (pour un champ, la dernière gagne, RG-102). Annotations rognées à leurs bords (RG-09), vides effacées (`null`) ; tags déjà normalisés (RG-58), cinq au plus ; À trier est la catégorie `null`. Le titre part sur une ligne, jamais vide ; `{"title": null}` remet celui de Hippo (RG-163). La note part avec celles dont elle a pu partir, `user_note_bases` ([Modifier un élément](#modifier-un-élément)) : le texte d'où est partie la feuille, ou, quand une note attend déjà, celles de cette ligne puis son texte, chacune une fois, 20 au plus et 200 000 caractères en tout (la première toujours, puis les plus récentes qui tiennent) : au-delà de 1 Mio, le serveur refuserait la modification entière. Le serveur a pu appliquer une note dont la réponse s'est perdue, ou n'est pas encore arrivée : lui seul le sait ;
- **au plus deux lignes de lecture**, dans cet ordre, pour que le serveur finisse dans l'état que RG-75 donne aux gestes dans leur ordre : une ligne « Non lu » (`{"read_status":"to_read"}`), qui remplace toutes les lignes de lecture d'avant ; puis une ligne de lecture, où « Lu » et la position fusionnent (`{"read_status":"read","read_progress":p}` : le serveur donne le même état que les deux envois successifs). Une position après « Non lu » est donc une seconde requête. Chaque position garde la date d'analyse de la fiche sur laquelle elle a été mesurée. « Annuler », qui rend une place gardée (RG-101, change `fiche-read`), écrit les deux lignes d'un coup, « Non lu » puis la position d'avant, à la place de toute autre ligne de lecture : cet iPhone ne montre jamais l'élément « À lire », même si le rejeu est coupé entre les deux. Si la copie a reçu une nouvelle analyse entre-temps, la place n'est pas rendue et l'élément reste lu (RG-62) ; si elle arrive entre « Annuler » et le rejeu, la position est écartée, comme toute position d'une autre analyse, et l'élément est « À lire » ; si elle n'est pas encore connue au rejeu, la position part, comme toute position.

**Ce que montre la copie** — l'élément tel que le serveur l'a répondu, ses écritures de la file appliquées dans leur ordre, la lecture recalculée comme le serveur le fera (RG-75), datée du moment du geste. Une position mesurée sur une autre fiche que celle de la copie est ignorée (RG-62). Un titre écrit, ou celui de Hippo remis, donne `title`, `given_title` et `user_edited` comme le serveur le fera ; seul le titre provisoire tiré d'une note changée sans réseau (RG-26) attend la synchronisation. Un élément gardé dans la copie sans `given_title` (serveur plus ancien) a le titre de Hippo. Un tag nouveau d'une écriture, que la copie ne connaît pas encore, est cherché et nommé tout de suite, mais ne compte dans aucun filtre ni compteur avant la synchronisation qui apporte le tag. Chaque page appliquée, le remplacement d'une copie complète et l'ouverture de l'appli montrent de nouveau les écritures en attente.

**Rejeu** — après chaque synchronisation qui finit à jour (donc à l'ouverture et à chaque retour au premier plan) et après chaque écriture, édition lue, capture ou changement de la liste mis en file ; jamais pendant une synchronisation (demandé pendant l'une, il attend sa fin à jour) ; jamais deux à la fois. Il envoie d'abord les [changements de la liste de courses](#changements-de-la-liste-de-courses), puis les écritures d'éléments en attente dans leur ordre, puis les [éditions lues](#éditions-lues), puis les [gestes sur les nouvelles suivies](#gestes-sur-les-nouvelles-suivies), puis les [captures à envoyer](#captures-à-envoyer), une requête à la fois, chacune bornée à 15 s (330 s pour une image) ; l'ordre ne compte qu'au sein d'un élément. Avant d'envoyer une position, il compare sa date d'analyse à celle de la copie : différente, la position est abandonnée sans rien dire, un « Lu » envoyé avec elle gardé. Après un rejeu qui a reçu au moins une réponse, une synchronisation de plus est demandée, sauf si seule la liste de courses a été envoyée. Aucune détection du réseau : une écriture faite sans réseau coûte une requête qui échoue.

| Réponse à une écriture d'élément | Effet |
| --- | --- |
| `2xx` | acceptée : gardée dans la file, et montrée, jusqu'à la fin de la première synchronisation **commencée après** la réponse qui finit à jour, même si une page apporte entre-temps l'élément d'avant |
| `404` | abandonnée sans rien dire (élément supprimé entre-temps, RG-79) |
| `400`, tout autre `4xx` que `401`, `408` et `429` | abandonnée, l'élément montré de nouveau comme le serveur l'a ; l'appli le dit une fois par rejeu : « Une modification n'a pas pu être appliquée », avec une ligne par cause (catégorie ou type qui n'existe plus, tags refusés, autre refus) |
| `401` | arrêt, tout gardé ; la ligne de synchronisation dit déjà « token refusé » |
| `408`, `429`, `5xx`, pas de réponse, 15 s | arrêt, tout gardé, la ligne envoyée comprise ; le déclencheur suivant réessaie |

Une analyse immédiate réussie abandonne les positions en attente de son élément ; une suppression réussie, toutes ses écritures. Les écritures d'un élément privé se rejouent comme les autres, vers le serveur seulement (RG-12). Rien de la file ni du rejeu n'est loggé : ni valeur, ni nom de tag, ni annotation, ni id, ni token.

##### Changements de la liste de courses

Change `shopping-list` (E7-05, 17 décembre 2026), RG-109. Chaque geste sur la liste s'écrit dans la file (table `shopping_changes`, une ligne par changement, avec son `id`), avec ou sans réseau, et s'affiche tout de suite : l'appli montre la liste reçue (table `shopping_list` de la copie), les changements en attente appliqués par la même règle que le serveur. Le rejeu les envoie en premier, dans leur ordre, 100 au plus par requête (`POST /api/shopping-list/changes`). La réponse est la liste entière, qui remplace celle de la copie : aucune synchronisation ne suit.

| Réponse | Effet |
| --- | --- |
| `2xx` | la liste répondue remplace celle de la copie, puis les changements envoyés quittent la file |
| `404` (NAS pas encore à jour), `408`, `429`, `5xx`, réponse illisible | gardés pour le rejeu suivant ; celui-ci **continue** avec le reste de la file |
| tout autre `4xx`, `413` compris | les changements repartent un par un ; celui qui est refusé est abandonné, et l'appli le dit une fois : « Un changement de la liste de courses n'a pas pu être appliqué. » |
| `401`, pas de réponse, 15 s | arrêt, tout gardé |

**Lecture** — après chaque synchronisation à laquelle le serveur a répondu, même par un échec (pas sans réseau ni avec un token refusé), l'appli relit la liste (`GET /api/shopping-list`), avant les éditions et sans les faire attendre. Une réponse demandée avant le dernier changement accepté est ignorée : elle ramènerait une liste plus ancienne. Un échec ne change ni la liste, ni l'état de la synchronisation.

##### Éditions lues

Change `news-today` (E8-03, 16 décembre 2026), RG-123. « J'ai terminé » s'écrit dans la file (table `edition_reads`, une ligne par jour), avec ou sans réseau. La copie montre tout de suite l'édition lue, et le rejeu envoie `PUT /api/editions/{date}/read`. La première fois compte : finir deux fois la même édition n'envoie qu'une requête.

| Réponse à une édition lue | Effet |
| --- | --- |
| `2xx` | acceptée ; gardée dans la file jusqu'à la première liste des éditions demandée **après** la réponse, pour qu'une liste plus ancienne ne la remontre pas « non lue » |
| `404` (édition supprimée), tout autre `4xx` que `401`, `408` et `429` | abandonnée sans rien dire |
| `408`, `429`, `5xx`, réponse illisible | gardée pour le rejeu suivant ; celui-ci **continue** avec les autres éditions et les captures |
| `401`, pas de réponse, 15 s | arrêt, tout gardé |

Limite acceptée : la marque ne nomme qu'un jour. Une édition finie sans réseau, puis refaite le même matin après le retour d'une sauvegarde, est marquée lue sans l'avoir été.

##### Gestes sur les nouvelles suivies

Change `news-follow` (E8-06, 18 décembre 2026), RG-128. « Suivre », « Ne plus suivre » et la reprise s'écrivent dans la file (table `follow_writes`, une ligne par geste, jamais fusionnée), avec ou sans réseau, et s'affichent tout de suite. Une création porte l'identifiant (ULID) que l'appli choisit : un arrêt fait sans réseau juste après la nomme déjà. Le rejeu les envoie après les éditions lues et avant les captures, dans l'ordre fait : `POST /api/follows`, puis `PATCH /api/follows/{id}`. Un geste accepté reste montré jusqu'à la première liste des nouvelles suivies demandée **après** la réponse.

| Réponse | Effet |
| --- | --- |
| `2xx` à une création, même identifiant | acceptée |
| `200` à une création, avec une autre nouvelle suivie du même événement (l'autre iPhone) | elle remplace celle de l'appli ; les gestes qui attendaient sous l'identifiant de l'appli sont abandonnés sans être envoyés |
| `409` à une création | abandonnée avec ses gestes, et dite une fois : « Une nouvelle n'a pas été suivie : tu en suis déjà 10. » (`news-limit`), « … : ses médias refusent l'IA. » (`ai-refused`) ; l'événement offre de nouveau « Suivre » |
| `404` à une création | de même : « Une nouvelle n'a pas été suivie : son édition n'est plus disponible. » |
| `400` ou `409` à une reprise | abandonnée : « Une nouvelle n'a pas été reprise : tu en suis déjà 10. » (`news-limit`), sinon « Une nouvelle n'a pas été reprise. » |
| `404` à un arrêt ou une reprise | abandonné sans rien dire |
| `408`, `429`, `5xx`, réponse illisible | gardé, avec les gestes suivants, pour le rejeu suivant ; celui-ci **continue** avec les captures |
| `401`, pas de réponse, 15 s | arrêt, tout gardé |

Un autre refus d'une création (`400`) est dit « Une nouvelle n'a pas été suivie. » ; un refus d'un arrêt est abandonné sans rien dire. Limite acceptée (design D13) : un arrêt fait sur un iPhone avant que sa création atteigne le serveur, pendant que l'autre iPhone suit le même événement, est perdu avec elle ; la nouvelle suivie reste dans la liste, où l'arrêter.

##### Captures à envoyer

Change `app-capture` (E5-05, 15 décembre 2026), RG-06. Toute capture faite dans l'appli, avec ou sans réseau, est d'abord écrite dans la file (table `captures`), puis envoyée par le rejeu. Code : [conventions de l'appli, « Copie locale »](dev/conventions-app.md#copie-locale).

- **Identifiant de capture** (RG-08) : un ULID tiré au moment de la capture (48 bits d'horloge en millisecondes, 80 bits de hasard donnés par SQLite), gardé pour tous les envois.
- **Corps** : construit une fois, à la capture, et renvoyé tel quel. Un lien ou une note part en JSON (`url` ou `note`, `user_note` si elle n'est pas vide, `is_private`, `client_id`, `source: manual`, ou `rss` pour une nouvelle gardée), textes rognés (RG-09) ; une image part en `multipart/form-data`, ses octets inchangés, sous le nom `<client_id>.<format>` : le nom de la photo ne quitte jamais l'iPhone.
- **Image** : une copie de la photo attend dans `Library/Caches/captures/`, hors des sauvegardes (RG-92), jusqu'à ce que la capture soit acceptée, retirée ou abandonnée. Au lancement, tout de suite, les photos qu'une appli tuée a laissées en cours de choix ou d'envoi sont effacées ; puis, la file ouverte, les images sans capture ; une capture pas encore acceptée dont iOS a effacé l'image est abandonnée, et l'appli le dit une fois. Le rejeu le vérifie encore avant chaque envoi.
- **Ordre** : après les écritures d'éléments et les éditions lues (une épingle n'attend pas une image de 20 Mo), puis dans l'ordre où les captures ont été faites.

| Réponse à une capture | Effet |
| --- | --- |
| `2xx` | acceptée, l'élément répondu retenu ; gardée jusqu'à ce que la copie contienne cet élément, au plus tard jusqu'à la fin de la première synchronisation **commencée après** la réponse qui finit à jour |
| `200` à un lien | acceptée ; l'appli dit une fois que le lien était déjà enregistré (RG-04) si c'est un **doublon certain** (ci-dessous), sinon rien (RG-08) |
| `401`, `408`, `429`, `5xx`, tout statut hors `2xx` et `4xx` (une redirection), pas de réponse, 15 s (330 s pour une image) | arrêt, tout gardé ; le déclencheur suivant réessaie |
| tout autre `4xx`, `404` compris | **refusée** : gardée avec son statut et le `detail` du serveur, jamais renvoyée, jusqu'à ce que l'utilisateur la retire ; le rejeu continue avec les suivantes |

**Doublon certain** — un `200` peut aussi répondre à une capture dont le premier envoi a créé l'élément et perdu sa réponse : ce n'est pas un doublon. L'appli n'annonce donc un doublon que dans deux cas :

- c'est le **tout premier envoi** de la capture (un envoi est noté avant de partir, pour qu'une appli tuée s'en souvienne) ;
- ou l'élément répondu n'est pas plus récent que le plus récent des éléments que la copie contenait **au moment de la capture** (`created_at`, deux dates du serveur, justes tant que l'horloge du NAS ne recule pas) : il existait avant elle. C'est le cas d'un lien capturé hors ligne, dont le premier essai échoue.

Un doublon dont l'élément n'était pas encore synchronisé au moment de la capture, et dont le premier envoi a échoué, n'est pas annoncé.

Une capture pas encore partie ou refusée peut être retirée pour de bon, son image avec elle ; pas pendant son envoi, ni une fois acceptée. Une image dont l'envoi est coupé par iOS (appli suspendue) repart au rejeu suivant, sans doublon (RG-08). Rien n'est loggé : ni URL, ni texte, ni nom de fichier, ni identifiant.

**Limites acceptées** (RG-102, décidé avec Ghislain le 7 décembre 2026) :

- les écritures, les éditions lues et les captures pas encore parties sont perdues si iOS vide `Library/Caches` faute de place, si l'appli est reconstruite avec un autre token ou un autre serveur, ou si une version plus ancienne de l'appli rencontre une file d'une version plus récente (elle la recrée vide) ;
- les dates du serveur (`read_at`, `read_progress_at`, `updated_at`) sont celles du rejeu, pas du geste ; la copie montre l'heure du geste jusqu'à la synchronisation ;
- une écriture de tags envoie des noms : un tag fusionné ou renommé sur le serveur entre-temps est recréé sous l'ancien nom (RG-74 : un nom tapé à la main est un nouveau tag) ;
- une écriture ou une capture qui reçoit toujours `500` bloque tout ce qui la suit dans le rejeu jusqu'à ce que le serveur réponde : les écritures passant d'abord, une seule retient aussi les éditions lues et **toutes les captures**, qui restent « Pas encore envoyée ». Une édition lue qui reçoit `500` ne retient rien.

**Recherche locale** — toujours sur la copie, même en ligne (décidé avec Ghislain le 2 décembre 2026). Elle reproduit celle du serveur ([liste et recherche](#lecture-recherche-et-synchronisation), RG-95) : mêmes mots (découpés sur les espaces, un mot sans lettre ni chiffre ignoré), même expression FTS5 (chaque mot entre guillemets suivi de `*`), même tokenizer `unicode61 remove_diacritics 2`, même ordre (bm25, le titre pesant 10, puis du plus récent au plus ancien). Les filtres suivent RG-96, comme le serveur. Sans recherche, l'ordre est le sien, du plus récent au plus ancien, mais les listes de la Bibliothèque demandent les épinglés en tête quel que soit le filtre, À trier excepté (RG-77, RG-131), quand `GET /api/items` ne le fait que dans une catégorie : l'appli ne liste pas par cette route. L'**index local** porte les mêmes colonnes que l'[index de recherche](#modèle-de-données) du serveur ; le [texte de recherche](#écriture-dune-réponse-valide) n'est pas dans le contrat : l'appli aplatit elle-même la fiche de l'`Item` reçu, par `searchText.ts`, miroir de `SearchText` (`backend/internal/fiche/text.go`), et lui ajoute les phrases du complément web, puis celles trouvées à la demande de la note, sans le nom des sites (RG-143, RG-158) ; ni la question, ni ce que dit une comparaison. Les deux se citent l'un l'autre ; un changement de l'un se reporte dans l'autre. De petits écarts avec le serveur sont acceptés (l'ordre des membres d'une fiche reçue peut changer l'adjacence de deux mots).

## Déploiement sur le NAS

Deux conteneurs : le service Go et un sidecar Tailscale qui le publie en HTTPS sur le réseau privé ([ADR-0015](adr/0015-reseau-tailscale.md), [ADR-0019](adr/0019-deploiement-docker-nas.md)). Le compose de production, [`infra/docker-compose.yml`](../infra/docker-compose.yml), fait référence ; ses invariants, vérifiés en CI par `make check-infra`, sont listés dans [`infra/CLAUDE.md`](../infra/CLAUDE.md). Installation, mise à jour et retour arrière : [runbook NAS](runbook-nas.md).

- Image construite par GitHub Actions pour amd64 et arm64, publiée sur GHCR, **publique** ([ADR-0027](adr/0027-depot-public.md), qui amende ADR-0019) : le NAS la tire sans identifiant. Tags `latest` et `sha-<commit court>`, publiés depuis `main` seulement, aussi quand un fichier de déploiement change. `HIPPO_IMAGE_TAG`, obligatoire, vaut `latest` sur le NAS pour la mise à jour automatique, un `sha-…` pour la suspendre.
- Mise à jour automatique chaque nuit à 4 h ([RG-99](metier.md#données-et-multi-utilisateur), [ADR-0040](adr/0040-mise-a-jour-automatique-de-nuit.md), qui amende ADR-0019) : une ligne cron de root sur l'hôte du NAS lance `infra/hippo-update.sh`, installé hors du dossier du projet (`/usr/local/sbin/hippo-update`, son état dans `/var/lib/hippo-update`) ; il refuse de tourner si un fichier du dossier du projet qu'il lit est modifiable par un autre compte que root, puis installe l'image `latest` et les fichiers de déploiement de son commit, après une sauvegarde par `hippo backup` ; rien de nouveau, rien ne se passe ; un échec est noté dans le journal de mise à jour et laissé tel quel. Mise à jour à la main toujours possible, frein à main serré. Les migrations s'appliquent au démarrage. Change `nightly-update` (E6-05) ; procédures : [runbook NAS](runbook-nas.md#11-mise-à-jour-automatique).
- Le service écoute sur `127.0.0.1:8080` dans le réseau du sidecar, qui seul le publie (`tailscale serve`) ; aucun port publié. Sidecar en mode noyau (`NET_ADMIN`, `/dev/net/tun`), image Tailscale épinglée ; le service redémarre avec le sidecar, dont il partage le réseau. La clé d'authentification Tailscale ne sert qu'à l'enrôlement (`TS_AUTH_ONCE`).
- Sauvegardes sur le NAS seulement, sans copie externe ([RG-98](metier.md#données-et-multi-utilisateur), [ADR-0039](adr/0039-sauvegardes-sur-le-nas.md), qui remplace la copie externe de l'[ADR-0020](adr/0020-sauvegardes.md)) : chaque nuit à `BACKUP_SCHEDULE` (3 h, heure de Paris) par le service, et à la demande, avant chaque mise à jour, par `docker compose exec hippo /hippo backup`. Copie de la base par `VACUUM INTO` sur une connexion en lecture seule, puis des images, liées en dur à la sauvegarde précédente quand elles n'ont pas changé ; dans le dossier partagé `Sauvegardes/hippo` (`BACKUP_HOST_DIR`, monté sur `/backups`, obligatoire). Conservation : 14 jours, les 3 sauvegardes les plus récentes toujours gardées. Restauration manuelle, par le [runbook NAS](runbook-nas.md#8-revenir-en-arrière). Change `nightly-backup` (E6-03).
- Logs JSON sur la sortie standard, sans secret ni contenu d'élément ; rotation par Docker (`json-file`, taille bornée), pour que les logs ne remplissent pas le volume du NAS.
- Limite mémoire à 384 Mo ([ADR-0038](adr/0038-limite-memoire-384-mo.md), qui amende ADR-0019) : le service, l'enfant d'extraction (48 Mio) et l'enfant de copie d'image (256 Mio) ; pendant `hippo backup`, la commande aussi (limite souple de 32 Mio sur son tas Go).
- [Relevé des sources de veille](#relevé-des-sources-de-veille) : `NEWS_ENABLED` est écrite en dur dans chaque compose, `true` en production, `false` en local, et seulement en commentaire dans `.env.example`. Une variable exigée dans le `.env` du NAS arrêterait sa mise à jour de nuit (RG-99). En contrepartie, couper le relevé demande une PR.
- `TZ` ne règle que l'horodatage des logs : les horaires du batch et de la sauvegarde, les noms des sauvegardes et toutes les dates du domaine sont à l'heure de Paris.

## Coûts et garde-fous

À 20 éléments par jour, la V1 coûte environ **0,85 à 1,25 $ par mois** ([ADR-0043](adr/0043-haiku-5-5.md)) ; avec Haiku 4.5, c'était 2 à 4 $.

- **Batch** : 0,50 à 0,90 $, selon la part d'articles techniques.
- **Appels directs** : environ 0,35 $, avec les fréquences du [passage de validation](../backend/testdata/eval/reports/2026-12-16-prompt-v5-2.md) du jeu de test (16 décembre 2026, 36 fiches) : 2 réponses redemandées et 5 secondes passes. Les analyses immédiates demandées à la main viennent en plus.
- **Sections libres** (change `free-sections`) : 0,10 à 0,30 $ de plus, une estimation, surtout pour les secondes passes des fiches `resource`. Le jeu de test ne mesure pas un mois, mais il ne la contredit pas : 67 fiches pour 0,1067 $ en appels directs ([trois essais de chaque cas](../backend/testdata/eval/reports/2026-12-16-prompt-v7-10.md), [huit des deux plus difficiles](../backend/testdata/eval/reports/2026-12-16-prompt-v7-11.md)), soit 0,0016 $ en moyenne par fiche, nouvelles demandes et secondes passes comprises : 0,0014 $ sur les trois essais de chaque cas, autant qu'avant les sections libres à un dix-millième près, et 0,0022 $ sur les deux cas difficiles. Une seconde passe peut ne servir à rien : une page de dépôt dont la seule ligne manquante est une version datée (« Latest: 0.9.2, 14 September 2026. ») en demande une, et l'IA laisse la date de côté.
- **Voix des reels** (RG-106) : 0,0039 $ par minute de son, une seule fois par reel, soit environ 0,12 $ pour 30 reels d'une minute. Pas de tarif de nuit.
- **Écran des reels** (RG-107) : environ 0,003 $ par reel public avec vidéo (essais du 19 décembre 2026 : 0,0005 à 0,001 $ pour le repérage, 0,0014 à 0,0027 $ pour la lecture), une seule fois par reel, soit environ 0,10 $ pour 30 reels et 0,35 $ pour 100. Plein tarif : ce sont des appels directs. Réservé au plus haut avant chaque appel : 0,0029 $ pour le repérage sur 7 planches, 0,0062 $ pour la lecture de 16 images.
- **Éléments liés** (RG-144) : environ 0,00065 $ par comparaison, environ 0,0027 $ réservé pour deux fiches très longues, soit environ 0,33 $ par mois. Une estimation (la moitié des éléments avec un candidat, 1,7 chacun), à mesurer à l'usage ; 0,81 $ à la borne de 40 par jour.
- **Complément web** (RG-143) : environ 0,012 $ avec une recherche, 0,024 $ avec deux, 0,015 $ par fiche en moyenne sur les dix cas de l'essai du 24 décembre 2026, soit environ 1,90 à 2,40 $ par mois. Le total du mois reste un calcul (600 éléments, un sur quatre avec une question). Le prix des recherches en est l'essentiel : 0,01 $ chacune.
- **Au pire** : rien que des articles techniques, chacun redemandé puis complété, environ 4,70 $ par mois. Avec tout le reste, le budget de 7 $ arrête les analyses quand il est atteint, et les recherches sur internet s'arrêtent dès 6 $ (RG-81).

Tarifs de Haiku 5.5 relevés le 15 décembre 2026 : 0,10 $ / 0,50 $ par million de tokens (entrée / sortie), moitié prix via l'API Batch. Ils sont en configuration, à vérifier sur la page de tarifs d'Anthropic quand le modèle change ([prix et formule du coût](#tokens-et-coût)).

Tokens mesurés au même passage, réflexion comprise dans la sortie. Les coûts sont calculés sans le gain du cache, qui n'est pas garanti.

| Cas | Hypothèse | Coût par élément |
| --- | --- | --- |
| Astuce, recette, lieu, note (batch) | 12 000 tokens entrée, 1 000 sortie | ~0,0009 $ |
| Article technique (batch) | 13 500 tokens entrée, 3 300 sortie | ~0,0015 $ |
| Très long contenu (batch) | calcul, pas une mesure : 56 000 tokens entrée, 6 000 sortie | ~0,0043 $ |
| Capture d'écran (batch) | calcul, pas une mesure : 14 600 tokens entrée, image comprise, 1 300 sortie | ~0,0011 $ |
| Analyse immédiate ou réponse redemandée (plein tarif) | élément court ; article technique | ~0,0017 $ ; ~0,0030 $ |
| Seconde passe (plein tarif) | article technique : 15 700 tokens entrée, 3 500 sortie | ~0,0033 $ |

**Garde-fous** : crédits prépayés sans recharge automatique ; budget mensuel applicatif (`MONTHLY_BUDGET_USD`, 7 $ par défaut depuis le change `web-supplement`, 5 $ avant ; [ADR-0055](adr/0055-complement-web-a-part.md)) vérifié avant chaque envoi ; recherches sur internet arrêtées avant le reste, à 3 $ par mois et dès qu'il ne reste que 1 $ du budget, deux constantes du code (`store.MaxWebSpendUSD`, `store.KeptForAnalysesUSD`) ; plafonds de 200 éléments et 200 Mio par batch, ~120 000 caractères en entrée, 12 000 tokens en sortie (18 000 pour une réponse coupée retentée ou une seconde passe). Clé d'API dédiée au projet. Pour le batch de la nuit, les gardes s'appliquent dans cet ordre : clé d'API, batch sans coût enregistré, budget du mois ([détail](#envoi-du-batch-de-la-nuit)). Pour l'analyse immédiate, une à la fois, budget vérifié sous le verrou ([ordre des refus](#analyse-immédiate)). Une réponse rejetée redemandée une fois et une seconde passe au plus par analyse, budget relu avant chaque appel ([gardes](#contrôle-de-la-fiche-et-seconde-passe)) . Aucune nouvelle tentative automatique d'un envoi : un envoi de batch à l'issue inconnue est réconcilié plutôt que renvoyé, un appel direct sans réponse n'est pas renvoyé.

**Édition du matin** : 0,02 à 0,03 $ par jour, d'après un essai du 16 décembre 2026 sur de vrais articles ; environ 0,90 $ par mois avec les cinq thèmes de départ si tous les matins sont chargés. Avec les seize thèmes : environ 1,15 $, un calcul du 17 décembre 2026, pas une mesure. Le plafond est de 1,50 $ par mois (`newswriting.CapUSD`), 1 $ jusqu'au change `news-sources`. Ses garde-fous sont à part ([RG-121](metier.md#veille), [ADR-0044](adr/0044-edition-en-appels-directs.md)). Avant chaque appel, `store.ReserveEditionCall` les vérifie dans cet ordre, en une seule transaction ; au premier refus, rien n'est écrit et l'appel ne part pas.

| Garde | Refus |
| --- | --- |
| Envois | La même demande est déjà partie 3 fois ce jour-là. Un appel au coût nul ne compte pas |
| Plafond des éditions | Le coût des éditions du mois et le coût le plus élevé de cet appel dépassent ensemble 1,50 $ |
| Budget mensuel | La dépense du mois et le coût le plus élevé de cet appel dépassent ensemble `MONTHLY_BUDGET_USD` |

## Risques et points à vérifier

| Risque | Parade | Quand vérifier |
| --- | --- | --- |
| L'extension de partage refuse de se signer avec un compte Apple gratuit | Config injectée au build, sans App Groups ; extension Swift ([ADR-0036](adr/0036-extension-de-partage-swift.md)) | ✅ Écarté par le prototype E1 (2026-10-27) |
| Le widget de l'édition n'est pas signé par SideStore avec l'extension de partage, ou ne joint pas le NAS par Tailscale depuis son processus | Aucun droit ni App Group, comme l'extension ([ADR-0049](adr/0049-widget-de-l-edition-autonome.md)) ; serveur injoignable, il montre le dernier état et son âge | Usage sur l'iPhone après la première installation avec le widget (E8-08) |
| SideStore et Tailscale sont deux VPN, iOS n'en garde qu'un actif | Couper Tailscale le temps du rafraîchissement hebdomadaire ([runbook](runbook-ios.md)) | ✅ Écarté par le prototype E1 (2026-10-27) |
| Apple casse la connexion de SideStore (erreur `-80045` en octobre 2026) | Contournement par le serveur Anisette ([runbook](runbook-ios.md)) ; à défaut, réinstallation depuis Xcode chaque semaine (ADR-0013) | À chaque rafraîchissement |
| SideStore demande un premier appairage depuis un ordinateur | Fait une seule fois sur le Mac | Installation |
| Une fiche technique perd une information importante | Jeu de test avant chaque changement de prompt ; contenu original conservé, réanalyse possible | Avant la mise en service, puis à chaque changement |
| Contenus très longs coupés | Élément marqué « tronqué » ; découpage en sections en V1.5 | Premiers usages |
| Extraction impossible (paywalls, pages en JavaScript) | Repli sur les métadonnées et la note ; contenu partiel affiché | Premiers usages |
| L'arborescence part dans tous les sens | Dédoublonnage des propositions, revue, fusion en un geste ; l'IA propose au plus jusqu'au troisième niveau (RG-55) | Après un mois |
| Une page contient des instructions destinées à l'IA | Le prompt traite tout le contenu comme des données ; cas dédié dans le jeu de test | Jeu de test |
| Reels Instagram : Instagram change ou ferme sa page d'intégration, ou bloque l'adresse de la maison | Aucun compte en jeu ; repli automatique sur la page du reel ; `embed_reason` dans les logs ([Reels Instagram](#extraction-dun-élément)) | Premiers reels après la mise en service, puis les logs |
| Instagram refuse le NAS à cause des couvertures des liens déjà là, et les légendes des nouveaux reels avec | 5 liens Instagram par nuit, 10 s entre deux, arrêt au premier refus ; si les lignes `item cover` montrent des refus (`instagram_wait`, `instagram_login`), baisser ce nombre | Premières nuits après la mise en service |
| Une mise à jour d'UGOS efface la ligne cron ou le script de la mise à jour automatique, ou change les droits du dossier du projet, sans bruit | Contrôle du journal de mise à jour ([runbook NAS](runbook-nas.md#après-chaque-mise-à-jour-dugos)) | Après chaque mise à jour d'UGOS |
| Disques du NAS pas encore livrés | Développement et tests sur le Mac avec le même compose | Dès maintenant |

## Organisation du développement

Tout le code est écrit avec des agents ; la première étape est de leur préparer un environnement propre, en reprenant ce qui marche sur l'autre projet de Ghislain.

- **Monorepo** : `backend/`, `app/`, `api/`, `infra/`, `docs/` ([ADR-0002](adr/0002-monorepo.md)).
- **Contexte des agents** : `CLAUDE.md` racine avec table de routage vers [`docs/`](.), un `CLAUDE.md` par dossier, ADR, OpenSpec pour les évolutions.
- **Agents, skills et commandes** repris de l'autre projet et adaptés. Commandes prévues : `/eval-prompt`, `/new-content-type`.
- **Tests** : unitaires et intégration sur une vraie base SQLite côté Go ; tests front (dont les templates de fiches) ; jeu de test du prompt ; stratégie alignée sur celle de l'autre projet.
- **CI GitHub Actions** : lint, tests back et front, vérification du code généré, build et publication de l'image Docker.

Le détail des étapes est dans la [backlog](backlog.md).

## V2 : décisions déjà prises

- **Articles de veille** : à part des éléments ; seul un article gardé suit le pipeline des captures, avec la source `rss` ([ADR-0041](adr/0041-articles-de-veille-a-part.md)).
- **Sources de départ** : toutes actives dès le départ ([relevé](#relevé-des-sources-de-veille)), sans les releases GitHub, que le `robots.txt` de github.com refuse. Leur choix dans l'appli : [Ta veille](#ta-veille-dans-lappli) (change `news-sources`).
- **Thèmes suivis**, déclarés en langage naturel : [seize proposés](prompt/edition/README.md#les-seize-thèmes), dont cinq suivis au départ. Leur choix dans l'appli : [Ta veille](#ta-veille-dans-lappli) (change `news-sources`).
- **[Édition du matin](#édition-du-matin)** : l'actualité générale d'abord, Ta veille en dessous. Longueur, pertinence, à la une et phrases rédigées : RG-114 et RG-117 à RG-121. Lecture dans Aujourd'hui : RG-122 à RG-124 ([écrans](#lédition-dans-lappli)). La notification du matin, locale, à l'heure choisie sur chaque iPhone, dit si l'édition est là, sans jamais un titre : RG-135 (change `morning-notification`, 19 décembre 2026 ; [Réglages](#application-mobile)).
- **Actualités** : sources de lignes éditoriales variées, chaque événement lié à ses sources.
- **Importance** : pour les actualités uniquement, sans alerte en temps réel (RG-117).
- **Regroupement** : dix articles sur la même annonce donnent un seul groupe avec toutes les sources. Un thème suivi ne prend pas plus de deux places (RG-118).
- **Rétention** : articles non gardés supprimés après 30 jours (RG-113), sans trace (RG-124).
- **Plus tard** : suggestions de thèmes une fois par semaine (3 au maximum, avec leur raison), rubrique « Ça monte », radar techno personnel.

## Points ouverts

- **Nom définitif** : Hippo est provisoire ; autres pistes Engram, Mnemo, Cortex, Synapse.
- **Questions posées à la base** : en local sur le NAS si des modèles plus légers et performants sortent, sinon via Haiku.
- **Compte Apple Developer payant** : seulement si d'autres projets iOS le justifient.

# Backlog

Le travail de la V1, découpé en epics et en user stories, **dans l'ordre de réalisation**, puis les epics de la veille (E8, V2), de la bibliothèque (E9) et de la refonte visuelle (E10). Le reste des versions suivantes est listé à la fin, sans détail.

- Chaque story cite les règles métier (`RG-xx`, voir [`metier.md`](metier.md)) et les ADR qu'elle met en œuvre. En cas de doute, ce sont eux qui font foi.
- Une story est **terminée** quand ses critères d'acceptation sont couverts par des tests automatisés (sauf mention contraire), que la CI passe et que la doc concernée est à jour.
- Priorités : **M** (indispensable pour la V1), **S** (à faire en V1 si possible), **C** (bonus, peut glisser).
- Les stories deviendront des changements OpenSpec au moment de leur réalisation.

## Vue d'ensemble

| Epic | Objectif | Dépend de |
| --- | --- | --- |
| [E0](#e0--fondations) | Projet prêt pour le développement avec des agents | — |
| [E1](#e1--prototype-ios-jetable) | Lever le risque iOS (extension de partage, SideStore, Tailscale) — ✅ réussi (27 octobre 2026) | E0 |
| [E2](#e2--capture-et-extraction) | Capturer et extraire, côté backend | E0 |
| [E3](#e3--analyse) | Analyser la nuit, avec Haiku, sous contrôle des coûts | E2 |
| [E4](#e4--bibliothèque-revue-et-recherche-api) | Lire, chercher, corriger, réviser, exporter (API) | E3 |
| [E5](#e5--appli-mobile) | L'appli iPhone et son extension de partage | E1, E4 |
| [E6](#e6--mise-en-production) | Faire tourner Hippo sur le NAS, sauvegardé | E2 |
| [E8](#e8--veille-v2) | V2 : une édition du matin, l'actualité générale et les thèmes suivis | E5, E6 |
| [E9](#e9--organiser-la-bibliothèque) | Organiser librement ses catégories, dans un seul onglet Bibliothèque | E4, E5 |
| [E10](#e10--refonte-visuelle) | Refaire le dessin et le mouvement de l'appli, sans perdre une fonction | E5, E8, E9 |

E2 à E4 peuvent commencer en parallèle de E1 : ils n'en dépendent pas. Mais **si E1 échoue, on revoit les ADR 0012 à 0014 avant d'avancer sur E5**. E1 a réussi : ADR-0013 et ADR-0014 sont confirmés, et l'extension sera en Swift ([ADR-0036](adr/0036-extension-de-partage-swift.md)).

---

## E0 — Fondations

Fait en séance sur le Mac, en reprenant les pratiques de geomni et wifisense. Le setup (branche `chore/setup`, 25 octobre 2026) est décrit dans [`dev/setup-report.md`](dev/setup-report.md).

| ID | Story | Prio | Statut |
| --- | --- | --- | --- |
| E0-01 | Créer le monorepo (`backend/`, `app/`, `api/`, `infra/`, `docs/`) et y déposer cette documentation | M | ✅ setup |
| E0-02 | Mettre en place le contexte des agents : `CLAUDE.md` racine avec table de routage, un `CLAUDE.md` par dossier, agents, skills et règles repris et adaptés de l'autre projet | M | ✅ setup |
| E0-03 | Écrire la stratégie de test (back, front, prompt) en s'inspirant de celle de l'autre projet | M | ✅ setup ([`dev/testing.md`](dev/testing.md)) |
| E0-04 | Initialiser OpenSpec | M | ✅ setup |
| E0-05 | Écrire le contrat complet `api/openapi.yaml` des routes de la [spec](spec-v1.md#api-rest) : **premier change OpenSpec**, cadré avec Ghislain. Le squelette du contrat (sécurité Bearer, problem+json, pagination par curseur, `/healthz`) et la génération du serveur Go et du client TypeScript, avec la vérification « code généré à jour », sont en place depuis le setup | M | ✅ `api-contract-v1` (25 octobre 2026) |
| E0-06 | CI GitHub Actions : lint, tests back et front, vérification du code généré, build de l'image Docker (filtres par chemin) | M | ✅ setup |
| E0-07 | Commandes d'agent `/eval-prompt` et `/new-content-type` | S | ✅ setup (harnais de `/eval-prompt` : E3-09, change `prompt-eval`) |

**Critères d'acceptation communs**
- Un agent qui ouvre le repo trouve, depuis `CLAUDE.md`, le glossaire, le document métier, les ADR et la backlog.
- La CI tourne sur une pull request et échoue si le code généré depuis l'OpenAPI n'est pas à jour.

---

## E1 — Prototype iOS jetable

Objectif unique : **savoir si la chaîne iOS fonctionne avec un compte Apple gratuit**. Le code est jeté ensuite.

✅ Terminé le 27 octobre 2026 par le change `ios-prototype` : [résultats](../openspec/changes/archive/2026-10-27-ios-prototype/results.md), [runbook iOS](runbook-ios.md), [ADR-0036](adr/0036-extension-de-partage-swift.md). Les quatre stories ci-dessous sont faites. À suivre : le rafraîchissement automatique de SideStore n'était pas encore observé au 27 octobre 2026 (voir le [runbook iOS](runbook-ios.md#6-rafraîchir-chaque-semaine)).

### E1-01 — Partager une URL vers un serveur de test · M

> En tant que Ghislain, je veux partager un lien depuis Safari et Instagram vers une appli de test, afin de vérifier que l'extension de partage fonctionne avec un compte gratuit.

- Une appli Expo minimale (development build) avec une extension de partage est signée avec un compte Apple gratuit et installée sur l'iPhone.
- Depuis Safari **et** depuis Instagram, l'extension apparaît dans la feuille de partage et envoie l'URL (et une note) à un petit serveur sur le Mac.
- L'URL du serveur et un token sont injectés au build ; aucun App Group n'est utilisé (ADR-0014).
- L'extension accepte aussi une image (capture d'écran) et l'envoie.

### E1-02 — Installer et rafraîchir avec SideStore · M

> En tant que Ghislain, je veux installer et rafraîchir l'appli depuis mon iPhone, afin de ne pas dépendre de mon Mac chaque semaine.

- L'appli (avec son extension) est installée via SideStore.
- Le rafraîchissement depuis l'iPhone fonctionne ; la procédure exacte, y compris la coupure de Tailscale, est notée dans `docs/runbook-ios.md`.

### E1-03 — Joindre le serveur via Tailscale en HTTPS · M

- Le serveur de test est publié par `tailscale serve` en HTTPS ; l'extension l'atteint en 4G sans exception ATS.

### E1-04 — Décision · M

- Résultat consigné dans l'ADR-0014 (statut confirmé) ou nouvel ADR si une alternative est retenue (extension Swift, compte payant, SwiftUI).

---

## E2 — Capture et extraction

### E2-01 — Capturer un lien · M

✅ Terminé le 27 octobre 2026 par le change `capture-link` ([archive](../openspec/changes/archive/2026-10-27-capture-link/proposal.md)). Ajoute RG-09 et RG-26, le champ `source` du corps de capture, les corps JSON stricts et la limite de 1 Mio.

> En tant que Ghislain, je veux envoyer un lien au backend et recevoir une confirmation immédiate, afin de capturer sans attendre.

RG-01, RG-02, RG-03, RG-07, RG-08 · ADR-0003, ADR-0004, ADR-0016, ADR-0022, ADR-0035
- `POST /api/items` avec `{url, user_note?, is_private?, client_id?}` crée un élément `queued`, `to_read`, et répond `201` avec l'élément en moins de 200 ms (hors réseau).
- Une URL et une note dans la même capture : `400 ambiguous-capture` (RG-07).
- Une capture rejouée avec un `client_id` déjà utilisé renvoie `200` avec l'élément existant (RG-08).
- Une URL invalide renvoie `400` au format problem+json.
- Sans token ou avec un mauvais token : `401`. `/healthz` répond sans token.
- L'élément porte le `user_id` de l'utilisateur authentifié.

### E2-02 — Dédoublonner les liens · M

✅ Terminé le 27 octobre 2026 par le change `dedupe-links` ([archive](../openspec/changes/archive/2026-10-27-dedupe-links/proposal.md)). Précise RG-04 (note datée) et ajoute RG-15 (un doublon ne fait que rendre privé).

RG-04, RG-05
- Hérité d'E2-01 ([design](../openspec/changes/archive/2026-10-27-capture-link/design.md#risks--trade-offs)) : le remplissage de `normalized_url` des liens déjà capturés est abandonné le 27 octobre 2026, car aucune donnée réelle n'existe avant E6 et une migration n'est que du SQL ([ADR-0032](adr/0032-migrations-goose.md)) ; ces liens restent hors dédoublonnage. Le filet de rejeu du store distingue la violation d'unicité par l'instruction en cause (insertion dans `capture_ids` ou dans `items`), pas par le message de SQLite.
- Les URL sont normalisées selon RG-05 ; l'URL d'origine est conservée.
- Capturer une URL déjà présente renvoie `200` avec l'élément existant ; aucune ligne n'est créée.
- Si la nouvelle capture a une note, elle est ajoutée à la note existante, datée.
- Tests de normalisation : paramètres `utm_*`, `fbclid`, `igsh`, `si`, fragment, slash final, casse de l'hôte, ordre des paramètres.

### E2-03 — Capturer une note · M

✅ Terminé le 27 octobre 2026 par le change `capture-note` ([archive](../openspec/changes/archive/2026-10-27-capture-note/proposal.md)). Étend RG-09 (texte d'une note nettoyé) et RG-26 (titre provisoire d'une note).

RG-01, RG-02, RG-04, RG-07, RG-08, RG-09, RG-26
- `POST /api/items` avec `{note}` crée un élément de forme `note` ; le texte vide est refusé (`empty-note`).
- Une note accompagnée d'une note de capture est refusée (`400 ambiguous-capture`, RG-07).

### E2-04 — Capturer une image · M

✅ Terminé le 27 octobre 2026 par le change `capture-image` ([archive](../openspec/changes/archive/2026-10-27-capture-image/proposal.md)). Étend RG-26 (titre provisoire d'une image) ; le retrait des métadonnées et la conversion HEIC avant analyse sont renvoyés à E3-01, qui les règle par la copie de l'image ([RG-38](metier.md#analyse), 6 novembre 2026).

RG-01, RG-02, RG-08 · ADR-0004, ADR-0035
- `POST /api/items` en multipart avec une image JPEG, PNG, HEIC ou WebP de 20 Mo maximum crée un élément `image` et une ligne `assets`.
- Une image rejouée avec un `client_id` déjà utilisé renvoie `200` avec l'élément existant, sans nouvelle image (RG-08).
- L'image est stockée sur disque dans le volume de données ; `GET /api/assets/{id}` la renvoie (authentifié).
- Format ou taille refusés : `400 unsupported-image` ou `413 image-too-large`.

### E2-05 — Extraire une page web · M

✅ Terminé le 2 novembre 2026 par le change `extract-web-page` ([archive](../openspec/changes/archive/2026-11-02-extract-web-page/proposal.md)). Ajoute RG-27 (adresses locales jamais chargées) et une exception à RG-92 (l'extraction demande l'URL à son site, éléments privés compris). Chaque page est lue dans un processus enfant à mémoire bornée.

RG-20, RG-21, RG-23, RG-24, RG-25 · ADR-0008
- Après la capture d'un lien, l'extraction s'exécute en arrière-plan ; l'élément passe à `extracted`.
- Le titre, le site et le contenu principal sont extraits avec go-readability ; le temps de lecture est calculé.
- Échec (timeout 15 s, statut HTTP d'erreur, contenu vide) : repli sur `og:title`, `og:description` ; l'élément passe quand même à `extracted`.
- Au-delà de ~120 000 caractères, le contenu est coupé et `content_truncated = 1`.
- Tests sur des pages HTML enregistrées (pas d'accès réseau dans les tests).

### E2-06 — Extraire une vidéo YouTube · S

✅ Terminé le 5 novembre 2026 par le change `extract-youtube` ([archive](../openspec/changes/archive/2026-11-05-extract-youtube/proposal.md)). Sans transcription (RG-22 modifiée, ADR-0037) : titre, chaîne, durée et description lus dans la page de la vidéo, sinon titre et chaîne par oEmbed ; RG-92 nomme ces deux requêtes. Corrige aussi la borne de sortie du processus enfant d'E2-05, qui ne s'appliquait pas.

RG-22, RG-23, RG-25 · ADR-0037 — *périmètre réduit le 5 novembre 2026 avec Ghislain : pas de transcription en V1*
- Pour une URL YouTube, titre, chaîne, durée et description sont extraits, lus dans la page de la vidéo, sinon titre et chaîne par oEmbed ; le temps de lecture est la durée.
- La description tient lieu de contenu, en repli (RG-23).
- Hérité d'E2-05 (1er novembre 2026) : reprendre les liens YouTube (`youtube.com` et ses sous-domaines, `youtu.be`) restés `queued` ; l'extraction des pages web les laisse en file sans les télécharger ([spec](spec-v1.md#extraction-dun-élément)).

### E2-07 — Marquer un élément privé · M

✅ Terminé le 5 novembre 2026 par le change `mark-private` ([archive](../openspec/changes/archive/2026-11-05-mark-private/proposal.md)). Précise RG-14 (un élément analysé dont on décoche « Privé » garde sa fiche, sans réanalyse ; le statut de traitement ne change jamais). `PATCH /api/items/{item_id}` applique `is_private` seul ; les autres champs répondent `501` jusqu'à E4-03.

RG-10 à RG-14 · ADR-0023
- `is_private` est enregistré à la capture et modifiable ensuite.
- Un élément privé n'est jamais sélectionné pour l'analyse (vérifié dans E3-01 et E3-06).
- Décocher Privé remet dans la file un élément qui n'a pas encore de fiche ; un élément analysé garde sa fiche, sans réanalyse (RG-14).
- Hérité d'E2-02 (27 octobre 2026) : `store.SetPrivate` existe déjà, mais `SetPrivate(false)` ne remet pas encore l'élément dans la file d'analyse ; cette story le complète (RG-14). Résolu par RG-14 précisée le 5 novembre 2026 : un élément privé s'arrête à `extracted`, la file du batch prend les éléments `extracted` non privés, aucun changement de statut n'est donc nécessaire.

### E2-08 — Extraire un PDF · M

✅ Terminé le 2 novembre 2026 par le change `extract-pdf` ([archive](../openspec/changes/archive/2026-11-02-extract-pdf/proposal.md)). Ajoute RG-28 (texte, titre et repli d'un PDF). Bibliothèque `github.com/ledongthuc/pdf` avec une mise en page maison ; PDF jusqu'à 50 Mio par un fichier temporaire sans nom ; les liens `deferred_pdf` d'E2-05 sont repris.

RG-21, RG-23, RG-24, RG-25, RG-28 · ADR-0008 — *ajoutée le 1er novembre 2026 à la demande de Ghislain*
- Pour un lien vers un PDF, le texte est extrait et conservé comme celui d'une page web ; le titre vient des métadonnées du PDF, sinon du nom du fichier ; le temps de lecture est calculé.
- PDF scanné (sans texte), protégé ou illisible : repli sans contenu (RG-23).
- Avant d'ajouter la dépendance : comparer 2 ou 3 bibliothèques Go sans CGO sur des PDF de test (article, scanné, abîmé) et soumettre le résultat à Ghislain (dépendance nouvelle).
- Hérité d'E2-05 (1er novembre 2026) : reprendre les liens marqués `deferred_pdf` dans `extraction_attempts`. Ils sont restés `queued` et ne sont plus téléchargés par l'extraction des pages web ([spec](spec-v1.md#extraction-dun-élément)).

---

## E3 — Analyse

### E3-01 — Construire et envoyer le batch de la nuit · M

✅ Terminé le 6 novembre 2026 par le change `submit-nightly-batch` ([archive](../openspec/changes/archive/2026-11-06-submit-nightly-batch/proposal.md)). Ajoute RG-38 (copie de l'image envoyée à l'IA), précise RG-14, RG-30 et RG-32, et l'ADR-0038 (conteneur à 384 Mo). Crée les types de contenu, les catégories de départ et les batchs ; tant qu'E3-02 n'enregistre pas les coûts, un seul batch part. À mesurer sur le NAS au premier déploiement : le temps de copie d'un HEIC de 48 Mpx (au-delà de 30 s, l'image ne part pas) et celui de la lecture d'un gros PDF, surveillée à la milliseconde.

RG-12, RG-14, RG-30, RG-31, RG-32, RG-38, RG-81 · ADR-0005, ADR-0006, ADR-0038
- À l'heure configurée (`BATCH_SCHEDULE`), les éléments `extracted`, non privés, sont envoyés en un batch Message Batches (une requête par élément, `custom_id` = id).
- Aucun élément : aucun appel.
- Au-delà de 200 éléments, les plus anciens partent, les autres attendent.
- Chaque requête suit [`prompt/README.md`](prompt/README.md) : partie fixe, référentiel, outil (imposé jusqu'à l'[ADR-0043](adr/0043-haiku-5-5.md)), plafond de sortie, cache.
- **Test obligatoire** : un élément privé n'apparaît dans aucune requête, quel que soit son statut.
- Les éléments envoyés passent à `submitted` ; le batch est enregistré dans `batches`.
- Tranché au cadrage avec Ghislain le 6 novembre 2026 (points hérités d'E2-02 et d'E2-04) :
  - une image part en copie redressée, réduite à 1 568 px, en JPEG sans métadonnées ; un HEIC est converti ; le fichier du NAS reste intact (RG-38 ajoutée) ;
  - un élément déjà parti dans le batch garde son résultat ; coché Privé avant le départ effectif, il est retiré du batch et n'est pas envoyé (RG-14 précisée) ;
  - l'heure du batch est celle de Paris, sans nuit sautée, doublée ni rattrapée (RG-30 précisée) ; le corps d'un batch ne dépasse pas 200 Mio (RG-32 complétée) ;
  - la limite mémoire du conteneur passe à 384 Mo ([ADR-0038](adr/0038-limite-memoire-384-mo.md)) ;
  - dépendances acceptées : `anthropic-sdk-go`, `golang.org/x/image`, `github.com/gen2brain/h265`.
- La garde de budget du batch (RG-81) est faite ici, avec celle d'un batch sans coût enregistré ; E3-08 garde l'analyse immédiate.

### E3-02 — Suivre le batch et appliquer les résultats · M

✅ Terminé le 7 novembre 2026 par le change `apply-batch-results` ([archive](../openspec/changes/archive/2026-11-07-apply-batch-results/proposal.md)), avec E3-03, E3-04 et E3-05. Précise RG-13, RG-35, RG-52, RG-54, RG-57, RG-58 et RG-80. Le batch est suivi au démarrage, toutes les 15 minutes et avant les gardes de la passe ; ses résultats sont lus ligne à ligne, validés puis écrits ; une requête expirée ou annulée revient en file sans tentative ; un batch illisible coûte les tokens lus ; une réponse valide que la base refuse compte une tentative (`storage_failed`). Le coût de chaque batch est enregistré : la garde « batch sans coût » ne bloque plus les nuits suivantes. Prix en configuration (`ANALYSIS_INPUT_PRICE_USD_PER_MTOK`, `ANALYSIS_OUTPUT_PRICE_USD_PER_MTOK`). Un test réel payant (trois notes fictives, moins d'un centime) est proposé dans le design, non lancé : accord de Ghislain avant de poser la clé sur le NAS.

RG-34, RG-35 · ADR-0006, ADR-0007
- Le batch est interrogé toutes les 15 minutes jusqu'à sa fin.
- Chaque résultat est validé selon [`prompt/README.md`](prompt/README.md#validation-dune-réponse) puis écrit : type, catégorie, tags, titre, fiche, langue, fraîcheur, `content_ok`, modèle, versions, `search_text`, `analyzed_at`.
- Réponse invalide ou erreur : `attempts + 1`, retour à `extracted` ; à la 3e, `failed` avec `last_error`.
- Les tokens consommés et le coût sont enregistrés pour le batch.
- Un redémarrage du backend pendant un batch reprend le suivi sans perte.

### E3-03 — Créer les propositions de catégories et de types · M

✅ Terminé le 7 novembre 2026 par le change `apply-batch-results` ([archive](../openspec/changes/archive/2026-11-07-apply-batch-results/proposal.md)). Parent corrigé avant le rapprochement par nom normalisé (minuscules, sans accent, espaces repliés) ; un type proposé dont la clé existe est rangé sous ce type, fiche générique gardée. Limite V1 : les types proposés sont partagés entre utilisateurs (ADR à écrire avant un second utilisateur).

RG-53 à RG-57 · ADR-0009
- Une catégorie proposée est créée en `proposed` et l'élément y est rangé.
- Dédoublonnage : deux éléments du même batch qui proposent « Kubernetes » sous le même parent aboutissent à une seule catégorie.
- Parent invalide : rattachement au parent valide le plus proche, sinon à la racine.
- Un type proposé est créé en `proposed`, sans template ; la fiche est `generic`.
- Aucune opération du pipeline ne peut renommer, déplacer ou supprimer une catégorie, un type ou un tag (vérifié par test).

### E3-04 — Normaliser et rattacher les tags · M

✅ Terminé le 7 novembre 2026 par le change `apply-batch-results` ([archive](../openspec/changes/archive/2026-11-07-apply-batch-results/proposal.md)). Tags normalisés avant la vérification du schéma ; le référentiel ne liste que les tags d'éléments non privés et non supprimés (RG-12). Dépendance `golang.org/x/text` passée en directe.

RG-58
- Les tags reçus sont normalisés, dédoublonnés et rattachés ; les tags existants sont réutilisés.

### E3-05 — Retenter une réponse coupée · S

✅ Terminé le 7 novembre 2026 par le change `apply-batch-results` ([archive](../openspec/changes/archive/2026-11-07-apply-batch-results/proposal.md)).

RG-36 (modifiée le 25 octobre 2026)
- `stop_reason = max_tokens` : rien n'est enregistré, l'élément revient à `extracted` pour une seule nouvelle tentative la nuit suivante avec un plafond de 8 000 tokens (18 000, réflexion comprise, depuis l'[ADR-0043](adr/0043-haiku-5-5.md)) ; s'il s'agit d'une réanalyse, la fiche précédente reste en place.
- Encore coupée : l'élément passe en `failed` avec la raison « fiche trop longue », le contenu extrait est conservé.

### E3-06 — Analyser un élément immédiatement · M

✅ Terminé le 30 novembre 2026 par le change `analyze-and-retry` ([archive](../openspec/changes/archive/2026-11-30-analyze-and-retry/proposal.md)), avec E3-07 et les deux premiers points d'E3-08. Décisions Q1 à Q9 prises avec Ghislain le 30 novembre 2026 : appel direct synchrone au plein tarif ; statuts `extracted`, `analyzed` (réanalyse immédiate) et `failed` acceptés ; une seule analyse à la fois, partagée avec la passe de nuit (`analysis-busy`) ; service indisponible, facturation ou limite de débit : `503 analysis-unavailable` sans tentative ; un appel facturé sans réponse n'est pas compté (perte acceptée) ; un élément coché Privé pendant l'appel garde son résultat. Précise RG-13, RG-14, RG-33, RG-35, RG-36, RG-62, RG-63 et RG-81. Migration `00009_analysis_calls.sql`.

RG-33, RG-12, RG-81
- `POST /api/items/{id}/analyze` analyse l'élément en appel direct et renvoie l'élément mis à jour.
- Refus `409` si l'élément est privé (`private-item`) ; refus `409` avec le type d'erreur `budget-exceeded` si le budget du mois est atteint. Le message est affichable tel quel dans l'appli.
- Refus `409` tant que l'extraction n'est pas terminée (`not-ready`) et quand l'élément est déjà dans le batch de la nuit (`already-submitted`) (RG-33).

### E3-07 — Relancer et réanalyser · M

✅ Terminé le 30 novembre 2026 par le change `analyze-and-retry` ([archive](../openspec/changes/archive/2026-11-30-analyze-and-retry/proposal.md)). « Relancer » remet dans la file de nuit un élément `failed` (tentatives à zéro) ou `analyzed` (réanalyse de nuit, fiche gardée jusqu'à la nouvelle) ; refusé pour un élément privé. Cocher Privé, par la fiche ou par une capture en doublon, annule une réanalyse en file (RG-14).

RG-35, RG-60 à RG-64
- `POST /api/items/{id}/retry` remet un élément `failed` en file avec `attempts = 0`.
- Une réanalyse ne modifie aucun champ listé dans `user_edited`, ni les annotations, la note, l'épingle ou le statut de lecture ; elle remet `read_progress` à 0.

### E3-08 — Respecter le budget mensuel · M

RG-80 à RG-82 · ADR-0021

✅ Terminé le 7 décembre 2026 : son dernier point, l'alerte de budget, est fait par le change `settings` ([archive](../openspec/changes/archive/2026-12-07-settings/proposal.md)), avec E5-08. L'alerte « Budget du mois atteint » est en tête de Réglages et aussi d'Aujourd'hui, où la toucher ouvre Réglages (décision de Ghislain du 7 décembre 2026, Q5 du cadrage). Reste ouvert, hors de ce change : l'alerte d'une clé d'API révoquée ou fausse, que l'API n'expose pas ([spec, « Suivi du batch et résultats »](spec-v1.md#suivi-du-batch-et-résultats)) ; elle demande un changement du contrat.

La garde du batch de la nuit est faite par E3-01 (change `submit-nightly-batch`). La garde de l'analyse immédiate, la table `analysis_calls` et le coût du mois qui additionne batchs et analyses immédiates sont faits par E3-06 (change `analyze-and-retry`, 30 novembre 2026).

- Réglages affiche une alerte quand le budget est atteint (RG-81).

### E3-09 — Jeu de test du prompt · M

[`prompt/eval-set.md`](prompt/eval-set.md)

En partie fait le 15 décembre 2026 par le change `prompt-eval` ([archive](../openspec/changes/archive/2026-12-15-prompt-eval/proposal.md)) : le harnais et douze cas fictifs. Les vrais contenus restent à venir.

- ✅ `make eval-prompt`, lancé par `/eval-prompt`, exécute les contrôles automatiques et produit le rapport. Il compare plusieurs modèles (`MODELS`) et plafonne la dépense d'un passage (`MAX_USD`).
- ✅ Douze cas fictifs sont figés dans `backend/testdata/eval/` ; 34 depuis le 17 décembre 2026, dont huit réservés à la validation.
- À faire : Ghislain choisit de vrais contenus. Ils restent hors du dépôt, dans le dossier donné par `EVAL_DIR`, car le dépôt est public (ADR-0027).
- À faire : premier passage payant, avec l'accord de Ghislain. Avant tout changement de prompt, de schéma ou de modèle : aucun échec bloquant.

### E3-10 — Réanalyse de mise au format · M

Décidée le 4 décembre 2026 avec Ghislain, pendant le cadrage d'E4-08. Après E3-09 : elle change le prompt.

RG-32, RG-57, RG-60, RG-61, RG-63, RG-72
- Le message d'une réanalyse dit à l'IA le type à garder (corrigé à la main, ou choisi par une fusion) ; elle rédige la fiche au template de ce type, et le backend le vérifie. Aujourd'hui, un type corrigé à la main garde une fiche rédigée au template du type que l'IA a choisi.
- Toute fiche générique sous un type qui a un template est remise au format : après une fusion de types (E4-08), une clé proposée qui existe déjà (RG-57), un type accepté qui reçoit son template (`/new-content-type`).
- Les premières analyses passent avant les réanalyses dans la file, chacune de la plus ancienne à la plus récente, pour qu'une grosse remise en file ne retarde pas les captures du jour (RG-30, RG-32 à préciser).
- Prompt v4, jeu de test sans échec bloquant.

---

## E4 — Bibliothèque, revue et recherche (API)

**Invariant des écritures, pour la copie locale de l'appli** (change `offline-cache`, 2 décembre 2026) : toute écriture d'E4-03 à E4-08 qui change ce que répond un `Item` (une fusion de catégories, de types ou de tags, un déplacement, une référence supprimée) avance la séquence de modification de l'élément lui-même, pas seulement celle de la ligne touchée. Sinon la [copie locale](glossary.md#lecture-et-organisation) garde l'ancien état jusqu'à une synchronisation complète.

### E4-01 — Lister, filtrer et chercher · M

✅ Terminé le 30 novembre 2026 par le change `read-api` ([archive](../openspec/changes/archive/2026-11-30-read-api/proposal.md)). RG-95 précisée avec Ghislain (chaque mot, entier ou début de mot ; pertinence, titre d'abord) et RG-77 (pas d'épinglés en tête pendant une recherche ni dans À trier). Index FTS5 `items_fts` ; le point hérité d'E2-05 est couvert : l'index lit le titre écrit par l'extraction.

RG-95, RG-96 · ADR-0024
- `GET /api/items` accepte `q`, `type`, `category` (inclut les sous-catégories), `tag`, `status`, `read_status`, `pinned`, `unsorted` (À trier), combinables.
- La recherche ignore casse et accents (« detartrer » trouve « détartrer ») et porte sur titre, fiche, note, annotations et tags.
- Pagination par curseur ; tri par défaut du plus récent au plus ancien, épinglés en tête dans une catégorie.
- Hérité d'E2-05 (1er novembre 2026) : construire `search_text` après l'extraction, qui remplace le titre provisoire par le titre de la page (RG-26). `search_text` est encore vide.

### E4-02 — Détail d'un élément · M

✅ Terminé le 30 novembre 2026 par le change `read-api` ([archive](../openspec/changes/archive/2026-11-30-read-api/proposal.md)). La catégorie est renvoyée par son id, pas par son chemin ([ADR-0035](adr/0035-contrat-identifiants-et-synchronisation.md)) : l'appli construit le chemin depuis son cache.

- `GET /api/items/{id}` renvoie l'élément complet avec sa fiche, sa catégorie (id), ses tags, ses images.
- Un élément d'un autre utilisateur renvoie `404`.

### E4-03 — Corriger, épingler, annoter · M

✅ Terminé le 2 décembre 2026 par le change `edit-and-delete` ([archive](../openspec/changes/archive/2026-12-02-edit-and-delete/proposal.md)). RG-58, RG-60 et RG-78 précisées avec Ghislain : seul un vrai changement est une correction, 0 à 5 tags à la main, catégorie ou type proposés utilisables, annotations nettoyées ; package de domaine `editing`.

RG-60, RG-77, RG-78
- `PATCH /api/items/{id}` modifie type, catégorie, tags, épingle, annotations, note, privé.
- Une modification de type, catégorie ou tags est ajoutée à `user_edited`.

### E4-04 — Suivre la lecture · M

✅ Terminé le 2 décembre 2026 par le change `edit-and-delete` ([archive](../openspec/changes/archive/2026-12-02-edit-and-delete/proposal.md)). RG-75 précisée avec Ghislain (95 % lit, « Lu » le reste, « Non lu » remet à zéro) ; `read_progress_at` ajouté au contrat.

RG-75, RG-76
- `PUT /api/items/{id}/progress` enregistre `read_progress` et fait évoluer `read_status` selon RG-75 ; « marquer lu / non lu » est possible.
- Ajout au contrat, décidé par Ghislain le 2 décembre 2026 : une date d'avancée de lecture (`read_progress_at`, « Date de dernière lecture », change `edit-and-delete`), écrite par le serveur quand la position ou le statut de lecture change. « Reprendre la lecture » (E5-03) s'appuie dessus.

### E4-05 — Supprimer · M

✅ Terminé le 2 décembre 2026 par le change `edit-and-delete` ([archive](../openspec/changes/archive/2026-12-02-edit-and-delete/proposal.md)). RG-08 précisée avec Ghislain (une capture rejouée après suppression crée un nouvel élément). Marque de suppression sans contenu, fichiers retirés après la transaction, purge à 30 jours au démarrage et avant la sauvegarde de nuit avec un **horizon de purge** (migration `00010_edit_and_delete.sql`), fichiers orphelins retirés au démarrage ; un élément supprimé avant l'envoi du batch n'est plus envoyé. Les deux points hérités (E2-04, E4-09) sont couverts.

RG-79
- `DELETE /api/items/{id}` supprime l'élément, ses tags associés et ses images sur disque ; une trace `deleted_at` reste pour la synchronisation (ADR-0018).
- Hérité d'E2-04 (27 octobre 2026) : purger les fichiers d'image sous `DATA_DIR/assets` en plus des lignes `assets`, et nettoyer les fichiers orphelins éventuels laissés par un crash pendant une capture ([conventions du backend](dev/conventions-backend.md#fichiers-des-images)).

### E4-06 — Revue · M

✅ Terminé le 3 décembre 2026 par le change `morning-review` ([archive](../openspec/changes/archive/2026-12-03-morning-review/proposal.md)). RG-70 et RG-71 précisées avec Ghislain : la première revue montre tout, un élément réanalysé revient, terminer enregistre la date jusqu'à laquelle l'utilisateur a vu (`reviewed_until`, donnée par la revue). `last_review_at` sur chaque page de synchronisation ; dates d'analyse strictement croissantes par utilisateur ; migration `00011_review.sql`, contrat 0.5.0. Accepter, renommer et fusionner : E4-07 pour les catégories, E4-08 pour les types.

RG-70 à RG-73
- `GET /api/review` renvoie les éléments analysés depuis la dernière revue et les catégories et types `proposed`.
- `POST /api/review/done` enregistre la date de revue.

### E4-07 — Gérer les catégories · M

✅ Terminé le 3 décembre 2026 par le change `manage-categories` ([archive](../openspec/changes/archive/2026-12-03-manage-categories/proposal.md)). RG-35, RG-55, RG-59, RG-72 et RG-74 précisées avec Ghislain : sous-catégories de même nom réunies par la fusion, cible proposée activée, réponse de l'IA qui suit une fusion (`merged_into_id`), épingles et corrections inchangées, catégorie vide. Package `classification`, migration `00012_categories.sql`, contrat 0.6.0. La palette est venue à part (change `category-palette`, [E5-03](#e5-03--bibliothèque--m)) ; l'envoi à l'IA du nom d'une catégorie qui ne contient que des éléments privés a été tranché le 4 décembre 2026 avec Ghislain : il part, comme toute catégorie (RG-52).

RG-51, RG-59, RG-72, RG-74
- Créer, renommer, déplacer (dans la limite de 2 niveaux), changer la couleur et la description, supprimer une catégorie vide.
- Accepter une proposition (`proposed` → `active`).
- Renommer vers un nom déjà pris sous le même parent : `409 name-taken` (RG-74) ; créer une catégorie sous un nom déjà pris aussi (contrainte d'unicité du modèle de données).
- `POST /api/categories/{id}/merge` déplace tous les éléments (et sous-catégories) vers la cible puis supprime la source ; une fusion dans elle-même ou dans sa propre sous-catégorie est refusée (`invalid-merge-target`), comme une fusion qui créerait un 3e niveau (`category-too-deep`).
- Les catégories de départ ([`metier.md`](metier.md#6-catégories-de-départ)) sont créées au premier démarrage.

### E4-08 — Gérer les types et les tags · S

✅ Terminé le 4 décembre 2026 par le change `manage-types-and-tags` ([archive](../openspec/changes/archive/2026-12-04-manage-types-and-tags/proposal.md)). RG-57, RG-72 et RG-74 précisées avec Ghislain : types partagés, fusion de type sans remise en file (la remise au format devient E3-10, après E3-09), clé d'un type fusionné suivie, anciens noms de tags suivis 30 jours pour l'IA seulement et jamais vers un tag porté seulement par des éléments privés, tout type renommable. Package `classification`, migration `00013_types_and_tags.sql`, contrat 0.7.0.

RG-57, RG-74
- Accepter ou renommer un type ; fusionner un type proposé dans un type existant (ses éléments y sont déplacés avec leur fiche générique ; la remise au format vient avec E3-10, décidé le 4 décembre 2026 avec Ghislain).
- `GET /api/tags` avec compteurs ; renommer et fusionner des tags. Renommer un tag vers un nom déjà pris est refusé (`409 name-taken`, RG-74) ; fusionner un type qui n'est pas proposé aussi (`409 type-not-proposed`).

### E4-09 — Synchronisation pour le hors ligne · M

✅ Terminé le 30 novembre 2026 par le change `read-api` ([archive](../openspec/changes/archive/2026-11-30-read-api/proposal.md)). Le jeton porte aussi l'**époque de la base**, refaite dans chaque copie de sauvegarde : après une restauration, l'appli resynchronise tout (RG-98 précisée avec Ghislain). La purge des marques de suppression après 30 jours arrive avec E4-05.

ADR-0018, ADR-0035
- `GET /api/sync?sync_token=` renvoie, page par page, les éléments, catégories, types et tags créés ou modifiés depuis le jeton, et les suppressions (`{id, deleted_at}`), sans `content_text` ; seule la dernière page porte le nouveau jeton.
- Les changements sont ordonnés par la séquence de modification, pas par l'heure.
- Un jeton de plus de 30 jours renvoie `410 sync-expired` : l'appli resynchronise tout.

### E4-10 — Export Markdown · S

✅ Terminé le 7 décembre 2026 par le change `markdown-export` ([archive](../openspec/changes/archive/2026-12-07-markdown-export/proposal.md)), contrat 0.8.0. RG-91 et RG-92 précisées avec Ghislain : tous les éléments, privés compris ; l'élément sans fiche ; le dossier « À trier » ; les images HEIC en lien ; l'appli prévient que l'archive contient les éléments privés et dit où elle est enregistrée. L'archive est écrite en flux et la connexion est coupée sur une erreur après le premier octet. QA groupée : ouvrir une vraie archive dans Fichiers et dans Obsidian.

RG-91 · ADR-0007
- `GET /api/export` renvoie une archive zip : un fichier `.md` par élément dans un dossier par catégorie, avec front matter, fiche, annotations, et les images.
- Le générateur couvre les 8 templates ; tests sur une fiche d'exemple par type.

### E4-11 — Statistiques · S

✅ Terminé le 7 décembre 2026 par le change `stats` ([archive](../openspec/changes/archive/2026-12-07-stats/proposal.md)), contrat 0.7.1. Les éléments privés comptent par statut ; la file est celle que lirait le batch de la nuit, sans son plafond ; le coût du mois et l'alerte de budget lisent la même somme et les mêmes bornes que les gardes (RG-81).

RG-82
- `GET /api/stats` renvoie le nombre d'éléments par statut, la taille de la file, les échecs et le coût du mois.

### E4-12 — Isolation des utilisateurs · M

✅ Terminé le 7 décembre 2026 par le change `user-isolation` ([archive](../openspec/changes/archive/2026-12-07-user-isolation/proposal.md)). Un balayage de toutes les opérations du contrat, dans les deux sens, avec deux utilisateurs marqués : aucune réponse ne révèle les données de l'autre, aucune écriture ne les change, et une nouvelle opération sans son entrée fait échouer le test. Aucune faille trouvée ; six mutations du code de production le prouvent non aveugle.

RG-90 · ADR-0022
- Test d'intégration : avec deux utilisateurs, aucune route ne permet à l'un de lire ou modifier les données de l'autre.

---

## E5 — Appli mobile

Les écrans sont **maquettés et validés** avant d'être codés. Le gros travail d'UI viendra plus tard ; la V1 vise une base propre et agréable.

### E5-01 — Socle de l'appli · M

✅ Terminé le 30 novembre 2026 par le change `app-foundation-share` ([archive](../openspec/changes/archive/2026-11-30-app-foundation-share/proposal.md)), avec E5-02. QA sur l'iPhone faite le 18 novembre 2026.

ADR-0012, ADR-0017
- Navigation (`expo-router`), client d'API généré, gestion du token et de l'URL du serveur injectés au build.
- Thèmes clair et sombre suivant iOS, taille du texte respectant le réglage iOS.
- Accueil provisoire en attendant la Bibliothèque : nom, état du serveur, comment capturer.
- Déplacé avec Ghislain le 13 novembre 2026 (change `app-foundation-share`) : la couleur d'accent par catégorie va en E5-03 (les catégories ne sont pas servies avant E4) ; le thème forcé clair ou sombre va en E5-08 (il demande l'écran Réglages).

### E5-02 — Extension de partage · M

✅ Terminé le 30 novembre 2026 par le change `app-foundation-share` ([archive](../openspec/changes/archive/2026-11-30-app-foundation-share/proposal.md)), avec E5-01 — **QA iPhone différée** : la QA du 18 novembre 2026 est passée sauf deux photos partagées d'un coup (corrigé) ; les revérifications sur l'iPhone avec le nouveau build sont différées à une session de QA groupée, décision de Ghislain du 30 novembre 2026. La règle d'activation corrigée après la QA du 18 novembre (deux photos refusées) n'est vérifiée que sur le simulateur ; Instagram, Notes, Live Photo et la mémoire avec une très grosse image restent à vérifier sur l'iPhone. Précise RG-01 (forme d'un partage).

RG-01 à RG-06, RG-10 · ADR-0014, ADR-0036
- Partager un lien, un texte ou une image ouvre un mini formulaire : aperçu, note facultative, interrupteur Privé décoché, bouton Enregistrer.
- Confirmation visible en moins de 5 secondes avec un bon réseau ; message clair et bouton « Copier le lien » si le serveur est injoignable.
- Extension en Swift et SwiftUI, cible générée par `@bacons/apple-targets` (nouvelle dépendance de l'appli, ADR-0036).
- Tranché au cadrage avec Ghislain le 13 novembre 2026 (change `app-foundation-share`) :
  - format des images (point ouvert par le prototype E1) : l'original quand l'appli source le propose, HEIC, puis PNG, puis WebP, sinon JPEG (RG-02, [spec](spec-v1.md#application-mobile)) ;
  - conventions du code Swift (point ouvert par le prototype E1) : `swift format` et `swift test`, sans dépendance ([conventions](dev/conventions-app.md#swift-des-extensions)) ;
  - taille de l'image (héritée d'E2-04) : vérifiée avant l'envoi, pour qu'une image trop lourde ne s'affiche jamais comme « serveur injoignable » ;
  - fichier PDF (hérité d'E2-08) : partager un fichier, PDF ou autre, est hors V1 ; un lien vers un PDF reste un lien ;
  - texte partagé : il devient une note, ou la note de capture d'un lien ou d'une image (RG-01, précisée le même jour).

### E5-03 — Bibliothèque · M

✅ Terminé le 3 décembre 2026 par le change `library` ([archive](../openspec/changes/archive/2026-12-03-library/proposal.md)), avec la navigation à onglets et Aujourd'hui, vérifié sur le simulateur (iPhone 18 Pro) — **QA iPhone différée** à la QA groupée : textes marqués *(session)* dans [`mockups.md`](../openspec/changes/archive/2026-12-03-library/mockups.md), VoiceOver, lien d'élément à froid, première synchro. Ajoute RG-100 et RG-101, précise RG-35. Explorer vient avec le change `explore` (E5-07).

RG-95, RG-96, RG-97, RG-100, RG-101
- Découpage décidé avec Ghislain le 3 décembre 2026 : le change `library` (navigation, Aujourd'hui, Bibliothèque, écran d'un élément en attendant la fiche, Réglages minimal), puis `explore` (E5-07), puis la fiche (E5-04).
- Navigation décidée le 3 décembre 2026 : trois onglets à terme (Aujourd'hui, Bibliothèque, Explorer), ouverture sur Aujourd'hui ([spec](spec-v1.md#application-mobile)). L'accueil provisoire d'E5-01 est retiré.
- Aujourd'hui : blocs « Reprendre la lecture » (RG-101) et « À lire » (RG-100).
- Bibliothèque : éléments en cartes, recherche et filtres combinables.
- Dépendance `expo-symbols`, acceptée par Ghislain le 3 décembre 2026, avec `expo-font`, qu'elle exige comme dépendance déclarée (accord du 4 décembre 2026 ; déjà installée par `expo`).
- Repère du prototype E1 pour les maquettes : effet verre apprécié, arrondi des cartes d'environ 16 points plutôt que 24.
- Couleur d'accent par catégorie (venue d'E5-01 le 13 novembre 2026). Palette choisie par Ghislain le 7 décembre 2026 (option A) : appliquée dans l'appli par le change `app-category-palette` ([archive](../openspec/changes/archive/2026-12-07-app-category-palette/proposal.md) : neuf pastilles, paires clair → sombre), vérifié sur le simulateur (iPhone 18 Pro) — **QA iPhone différée** à la QA groupée : noms des neuf pastilles, rendu des points en sombre, couleur hors palette éclaircie. Partie serveur : change du backend `category-palette`, terminé le 7 décembre 2026 ([archive](../openspec/changes/archive/2026-12-07-category-palette/proposal.md) ; décidé par Ghislain le 2 décembre 2026, tranché le 7 décembre 2026) : les racines de départ portent leur couleur de la palette, la couleur par défaut devient `#3F71D3`, et la migration `00014_category_palette.sql` colore les racines de départ intactes d'une base existante et avance chaque catégorie dont la couleur affichée change ([spec](spec-v1.md#modèle-de-données)) — **QA iPhone différée** à la QA groupée, après la mise à jour du NAS : couleurs des catégories en clair et en sombre.
- Lit la [copie locale](spec-v1.md#hors-ligne) (change `offline-cache`) ; tirer pour rafraîchir demande une synchronisation.
- « Reprendre la lecture » lit la date de dernière lecture ajoutée au contrat par E4-04 (décidé par Ghislain le 2 décembre 2026) ; jamais `updated_at`, qui bouge aussi sur une épingle, une annotation, une correction ou une réanalyse.

### E5-04 — Fiche et templates · M

✅ Terminé le 7 décembre 2026. Socle par le change `item-fiche` ([archive](../openspec/changes/archive/2026-12-07-item-fiche/proposal.md)) : écran Fiche, templates `generic`, `tech_article` et `tutorial`, repli, lecture, actions, feuille « Corriger ». Puis le change `fiche-templates` ([archive](../openspec/changes/archive/2026-12-07-fiche-templates/proposal.md)) : templates `tip`, `recipe` (ingrédients à cocher le temps de la fiche ouverte, mode « Pas à pas » écran allumé), `place` (« Ouvrir dans Plans »), `resource`, `note`, et la coloration du code (`prismjs`). Vérifiés sur le simulateur (iPhone 18 Pro) — **QA iPhone différée** à la QA groupée : écran allumé sur l'appareil pendant « Pas à pas », grande taille de texte et VoiceOver dans « Pas à pas » et les lignes libellé/valeur, couleurs du code en clair et en sombre, textes de session (libellé VoiceOver « Suivre la recette pas à pas », « Étape N » au-dessus d'une étape).

RG-40 à RG-45, RG-75 à RG-78 · ADR-0011
- Un template par type : code coloré et copiable pour `tech_article` et `tutorial` ; ingrédients à cocher et mode pas à pas écran allumé pour `recipe` ; bouton « Ouvrir dans Plans » pour `place` ; template `generic`.
- Barre de progression, enregistrement et reprise de la position, passage automatique en Lu.
- Mentions visibles : contenu partiel, contenu tronqué ; un élément en échec « fiche trop longue » affiche sa raison et le bouton Relancer.
- Actions : ouvrir l'original, épingler, annoter, modifier type, catégorie et tags, réanalyser, supprimer.
- Tests de rendu sur une fiche d'exemple par template.
- Hérité d'E4-10 (change `markdown-export`, 7 décembre 2026) : les libellés des sections de chaque template sont ceux du tableau « Libellés et rendu » de l'[export](spec-v1.md#export-markdown) ; ceux de `tech_article`, `tutorial` et `generic` viennent des maquettes de la fiche validées par Ghislain le 7 décembre 2026.
- Hérité d'E5-06 (change `review`, 7 décembre 2026) : les feuilles de correction (type, catégorie, tags) serviront aussi à la revue, par « Corriger… » sur un élément de l'écran Revue (feuille « Corriger », décidé par Ghislain le 7 décembre 2026). Fait par le change `item-fiche` : une seule feuille « Corriger » (`CorrectSheet`, route `correct/[id]`), ouverte par l'identifiant de l'élément ; la revue n'a plus qu'à ouvrir `correctionHref(id)` depuis une ligne d'élément. Fait le 8 décembre 2026 par le change `review-correct` (appui long sur un élément de la revue).
- Décidé avec Ghislain le 7 décembre 2026 (change `item-fiche`) : code copiable sans coloration dans le socle, la coloration venant avec les templates suivants (le « code coloré » d'ADR-0011 n'est donc pas encore fait) ; dépendance `expo-clipboard` acceptée ; templates du socle `generic`, `tech_article`, `tutorial` ; une seule entrée « Corriger… » au lieu de Type, Catégorie et Tags ; RG-102 ajoutée et RG-76 précisée ([métier](metier.md)).
- À montrer à la QA groupée : les textes absents des maquettes, listés dans [design.md, « Texts »](../openspec/changes/archive/2026-12-07-item-fiche/design.md#texts) et ses notes *As implemented* ; la plus grande taille de texte ; VoiceOver ; une image sans réseau ; le clavier au-dessus des feuilles Annotations et Tags ; « Reprendre à N % » en haut de la fiche, sous la barre de progression, au lieu d'un bouton flottant (maquette E3).
- Corrigé le 16 décembre 2026 (change `fix-fiche-title-and-resume`, [archive](../openspec/changes/archive/2026-12-16-fix-fiche-title-and-resume/proposal.md)) : le titre arrivait trop tard dans la barre, et « Reprendre à N % » s'arrêtait trop loin sur une fiche à peine plus haute que l'écran.
- Vu pendant ce change, corrigé le 16 décembre 2026 (change `fix-progress-bar-and-stale-resume`, [archive](../openspec/changes/archive/2026-12-16-fix-progress-bar-and-stale-resume/proposal.md)) :
  - la barre de progression disparaissait derrière la barre native dès qu'on défilait : elle reste maintenant collée dessous, posée par-dessus la vue qui défile ([conventions](dev/conventions-app.md#routes-et-navigation)) ;
  - « Reprendre à N % » restait affiché quand une synchronisation remplaçait la fiche ouverte par une nouvelle analyse (RG-62) : l'offre part maintenant avec l'ancienne fiche.

### E5-05 — Capture dans l'appli · M

✅ Terminé le 15 décembre 2026 par le change `app-capture` ([archive](../openspec/changes/archive/2026-12-15-app-capture/proposal.md)) : bouton ＋, feuille « Capturer » (lien, note, image), captures gardées sur l'iPhone puis envoyées par la file d'écritures (version 2), bloc « À envoyer » ; vérifié sur le simulateur (iPhone 18 Pro) avec un backend local — **QA iPhone différée** à la QA groupée.

RG-01 à RG-08
- Bouton Capture (＋) en haut de chaque onglet, affiché avec cette story seulement (décidé avec Ghislain le 3 décembre 2026).
- Coller une URL, écrire ou dicter une note, choisir une image dans la photothèque, interrupteur Privé.
- Hérité d'E2-04 (27 octobre 2026) : vérifier la taille de l'image (20 Mo, RG-02) avant l'envoi. Un `413` reçu en plein envoi peut arriver comme une erreur réseau, et une capture mise en attente hors ligne (RG-06) le rejouerait sans fin.
- Hors ligne : la capture est mise en file locale et envoyée au retour du réseau, avec un `client_id` généré à la capture, pour qu'un renvoi ne crée jamais de doublon (RG-08).
- Hérité d'E5-04 (change `item-fiche`, 7 décembre 2026) : la file d'écritures existe (`features/offline/queue`, fichier `hippo-writes.db`) avec son rejeu ([spec, « File d'écritures »](spec-v1.md#file-décritures)) ; la capture hors ligne la réutilise plutôt qu'une seconde file. Elle ne garde aujourd'hui que des écritures d'un élément existant (`PATCH`, `PUT /progress`) : une capture demande un nouveau genre de ligne et une montée de version de la file. Fait par le change `app-capture` : table `captures`, file en version 2.
- À montrer à la QA groupée (change `app-capture`) : l'état « Envoyée » d'une ligne, absent des maquettes ; les formats refusés (GIF, RAW : « Format non pris en charge ») ; les textes absents des maquettes ([design.md, « D11 »](../openspec/changes/archive/2026-12-15-app-capture/design.md#d11-the-sheet)) ; « Déjà dans Hippo » sans « Ouvrir » quand une feuille est ouverte ; la question d'iOS au collage, la dictée, VoiceOver et la plus grande taille de texte dans la feuille.

### E5-06 — Revue · M

✅ Terminé le 7 décembre 2026 par le change `review` ([archive](../openspec/changes/archive/2026-12-07-review/proposal.md)) : bloc « Revue de la nuit » dans Aujourd'hui, écran Revue, migration 2 de la copie locale ; vérifié sur le simulateur (iPhone 18 Pro) — **QA iPhone différée** à la QA groupée. « Corriger… » un élément depuis la revue ajouté le 8 décembre 2026 par le change `review-correct` ([archive](../openspec/changes/archive/2026-12-08-review-correct/proposal.md) ; appui long sur un élément, menu natif « Ouvrir » et « Corriger… », feuille « Corriger » de la Fiche, écritures par la file hors ligne, RG-102). À montrer à la QA groupée : l'appui long sur un élément de la revue, en ligne et hors ligne, et la carte après « OK » ; un élément que la copie n'a pas encore montre « Cet élément n'est plus dans ta bibliothèque. » dans la feuille jusqu'à la synchronisation ; l'heure « 08:12 » au lieu du « 8:12 » de la maquette ; le texte « Aucun élément rangé pour l'instant. » (avant une première revue).

RG-70 à RG-73
- Liste des éléments analysés depuis la dernière revue ; propositions mises en évidence ; accepter, renommer ou fusionner en un geste ; corriger un élément.
- Bloc « Revue de la nuit » dans Aujourd'hui, absent jusqu'à cette story et E4-06 (décidé avec Ghislain le 3 décembre 2026).
- Hérité d'E4-06 (change `morning-review`, 3 décembre 2026) : terminer la revue avec le `reviewed_until` répondu par `GET /api/review`, jamais l'heure du téléphone (un élément analysé entre la lecture et la fin serait marqué vu) ; puis synchroniser. La copie locale ne sert qu'à montrer le bloc « Revue de la nuit » : `last_review_at` de la dernière page, remplacée et non maximisée, comparée comme un instant, absente tolérée (serveur plus ancien). Une colonne `analyzed_ms` de la copie se déduit des lignes déjà présentes, sans resynchronisation complète. Montrer « Terminer » quand il ne reste que des propositions est un choix de cet écran.
- Hérité d'E5-07 (change `explore`, 7 décembre 2026) : les gestes de gestion sont dans `app/src/features/classification/`, à réutiliser par la revue : les hooks d'écriture (`useClassificationWrites`, `useClassificationActions`), les feuilles `category/new`, `category/[id]` et `merge/[kind]/[id]`, et `ui/ContextMenu`, dont l'enfant prend un style aplati ([conventions, « Écritures de gestion »](dev/conventions-app.md#écritures-de-gestion)). « Corriger un élément » : la feuille vient de la Fiche (change `item-fiche`), ouverte depuis la revue par le change `review-correct` (8 décembre 2026).

### E5-07 — Explorer · S

✅ Terminé le 7 décembre 2026 par le change `explore` ([archive](../openspec/changes/archive/2026-12-07-explore/proposal.md)), avec les gestes de gestion des catégories, des types et des tags (`features/classification/`), vérifié sur le simulateur (iPhone 18 Pro) — **QA iPhone différée** à la QA groupée. Reste ouvert : à la QA groupée, proposer à Ghislain une confirmation « Abandonner les modifications ? » quand la feuille d'une catégorie est fermée avec une saisie en cours (pas construite : la feuille se ferme et la saisie est perdue) ; le choix de couleur offre les neuf pastilles de la palette des catégories depuis le change `app-category-palette` (7 décembre 2026).

- Arborescence des catégories avec compteurs, liste des types, nuage de tags.
- Change `explore`, entre `library` et la fiche (E5-04) ; l'onglet Explorer s'affiche avec son contenu (décidé avec Ghislain le 3 décembre 2026).
- Hérité d'E4-07 (change `manage-categories`, 3 décembre 2026) : demander confirmation avant une fusion, qui ne s'annule pas (RG-98) ; synchroniser après une fusion (une synchronisation complète en cours pendant la fusion ne l'apporte pas) ; renvoyer une fusion dont la réponse s'est perdue, l'API répond alors la cible sans rien écrire ; le formulaire d'une catégorie ne renvoie que les membres changés : un nom ou une description venus de l'IA peuvent sortir des formes exigées de l'utilisateur (un saut de ligne dans un nom) et, renvoyés tels quels, sont refusés ; l'écran de création ou de modification dit que le nom et la description sont lus par l'IA (RG-52). Vaut aussi pour la revue (E5-06).
- Hérité d'E4-08 (change `manage-types-and-tags`, 4 décembre 2026) : mêmes gestes pour les types et les tags. Demander confirmation avant une fusion de type ou de tag, qui ne s'annule pas (RG-98) ; celle d'un type vaut pour tous les utilisateurs et laisse les fiches génériques jusqu'à E3-10. Synchroniser après une fusion. Une fusion renvoyée répond la cible sans rien écrire. Un tag renommé est normalisé par le serveur : afficher le nom répondu. Vaut aussi pour la revue (E5-06).

### E5-08 — Réglages · M

✅ Terminé le 7 décembre 2026 par le change `settings` ([archive](../openspec/changes/archive/2026-12-07-settings/proposal.md), [maquettes](../openspec/changes/archive/2026-12-07-settings/mockups.md)), avec le dernier point d'E3-08 : thème choisi, taille du texte, file de la nuit et coût du mois, alerte de budget (aussi dans Aujourd'hui), échecs avec « Relancer », export Markdown. Vérifié sur le simulateur (iPhone 18 Pro) — **QA iPhone différée** à la QA groupée : forcer chaque thème et relancer ; lire les chiffres en ligne et hors ligne ; « Relancer » un élément en échec ; exporter une archive et l'ouvrir dans Fichiers et dans Obsidian. Textes de session à valider (design, [« Implementation notes »](../openspec/changes/archive/2026-12-07-settings/design.md#implementation-notes-groups-4-to-6)) : « Chiffres lus il y a N min. » sans « Hors ligne. » (écart à la maquette S3) ; « L'export n'a pas abouti. » avec « Réessayer » et « Annuler » ; « Envoi… » pendant un « Relancer » ; la raison « Analyse en échec » ; « – » lu « en attente » par VoiceOver ; les indices VoiceOver « Ouvre l'élément » (ligne d'échec) et « Ouvre Réglages » (alerte d'Aujourd'hui) ; le libellé « Relancer <titre> ». À regarder aussi : après un « Relancer », la ligne « File de la nuit » garde le chiffre lu à l'ouverture de Réglages jusqu'à l'ouverture suivante.

Reste ouvert :
- **Séparateur des milliers** : les nombres affichés n'en ont pas (« 1234 éléments » au lieu de « 1 234 éléments »).
- L'alerte d'une clé d'API révoquée : voir [E3-08](#e3-08--respecter-le-budget-mensuel--m).

- Le change `library` (E5-03) pose un Réglages minimal : état du serveur, dernière synchronisation, nombre d'éléments, version, « Synchroniser maintenant » (décidé avec Ghislain le 3 décembre 2026). Cette story apporte le reste.
- Thème, taille du texte, état du serveur, file d'attente, coût du mois et alerte de budget, échecs avec bouton Relancer, export Markdown.
- Thème forcé clair ou sombre, en plus de l'automatique (venu d'E5-01 le 13 novembre 2026).
- Hérité d'E4-10 (change `markdown-export`, 7 décembre 2026 ; [spec](spec-v1.md#export-markdown)) :
  - **Avertissement avant l'export** (RG-92) : l'archive contient les éléments privés ; dire où elle sera enregistrée, iCloud compris (l'archive peut y finir).
  - **Téléchargement natif**, dans un fichier, avec le token en `Authorization: Bearer`, jamais par le client JSON généré (openapi-fetch) : le corps peut peser des centaines de Mo et n'a pas sa place en mémoire JavaScript ; ce que ferait openapi-fetch d'un tel corps n'est pas vérifié.
  - **Succès seulement si l'archive s'ouvre** : une erreur de transfert est un export échoué ; et comme la transmission de l'interruption par `tailscale serve` n'est pas vérifiée, l'appli vérifie que le zip enregistré s'ouvre avant d'annoncer un succès.
  - Progression indéterminée : la taille n'est pas connue d'avance (pas de `Content-Length`). L'export peut durer plusieurs minutes ; le serveur l'interrompt après 2 min sans octet accepté par le client.

### E5-09 — Hors ligne · M

✅ Terminé le 7 décembre 2026, en deux changes. Lecture et recherche : change `offline-cache`, 2 décembre 2026 ([archive](../openspec/changes/archive/2026-12-02-offline-cache/proposal.md)), vérifiées sur le simulateur ; QA iPhone avec la Bibliothèque (E5-03), lors de la QA groupée. Écritures hors ligne : change `item-fiche`, 7 décembre 2026 ([archive](../openspec/changes/archive/2026-12-07-item-fiche/proposal.md)) : épingle, annotations, position, Lu / Non lu, type, catégorie et tags, mis en file et rejoués (RG-102), vérifiées sur le simulateur (iPhone 18 Pro) — **QA iPhone différée** à la QA groupée. La capture hors ligne n'en fait pas partie : elle est venue avec [E5-05](#e5-05--capture-dans-lappli--m), le 15 décembre 2026.

RG-97 · ADR-0018
- Cache local synchronisé ; lecture et recherche sans réseau ; écritures rejouées au retour du réseau.
- Scindée avec Ghislain le 2 décembre 2026 : la copie locale, sa synchronisation, la lecture et la recherche hors ligne sont le change `offline-cache` ; les écritures hors ligne rejouées (capture, épingle, annotations, position de lecture) restent ouvertes et viennent avec les actions de la fiche (E5-04).
- Hérité d'E4-06 (change `morning-review`, 3 décembre 2026) : terminer une revue hors ligne rejoue le `reviewed_until` d'un `GET /api/review` gardé, jamais une valeur calculée depuis la copie locale : remplie en plusieurs pages, elle peut manquer un élément analysé plus tôt qu'un autre qu'elle contient. Le rejeu est sans risque : une date plus ancienne ne change rien.
- Hérité d'E5-06 (change `review`, 7 décembre 2026) : l'écran Revue est en ligne seulement (seul son bloc dans Aujourd'hui se lit hors ligne) ; terminer une revue hors ligne n'est pas construit : sans réseau, « Terminer » propose « Réessayer » et rien n'est gardé pour plus tard.
- Hérité d'E4-08 (change `manage-types-and-tags`, 4 décembre 2026) : une correction en attente qui donne à un élément un type fusionné entre-temps reçoit `400 unknown-content-type` ; elle est abandonnée, pas rejouée, et la synchronisation suivante apporte l'élément sous la cible.

### E5-10 — Animations et retour haptique · C

- Transition fluide de la carte vers la fiche, retour haptique sur les actions principales.
- Fait (change `app-display-touch-ups`, 19 décembre 2026) : retour haptique quand un glissé de ligne de l'édition passe le tiers.

---

## E6 — Mise en production

### E6-01 — Image et compose · M

✅ Terminé le 12 novembre 2026 par le change `deploy-nas` ([archive](../openspec/changes/archive/2026-11-12-deploy-nas/proposal.md), [runbook NAS](runbook-nas.md)), suivi par Ghislain sur le NAS : Hippo tourne en HTTPS sur le tailnet, un batch réel y est passé.

ADR-0019
- Image distroless publiée sur GHCR par la CI ; `infra/docker-compose.yml` avec le sidecar Tailscale ; `.env.example` documenté.
- Le même compose tourne sur le Mac et sur le NAS.

### E6-02 — HTTPS par Tailscale · M

✅ Terminé le 12 novembre 2026 par le change `deploy-nas` ([archive](../openspec/changes/archive/2026-11-12-deploy-nas/proposal.md), [runbook NAS](runbook-nas.md)), suivi par Ghislain sur le NAS : Hippo tourne en HTTPS sur le tailnet, un batch réel y est passé.

ADR-0015
- `tailscale serve` publie le backend en HTTPS sur le réseau Tailscale ; aucun port ouvert sur la box.

### E6-03 — Sauvegardes · M

✅ Terminé le 14 novembre 2026 par le change `nightly-backup` ([archive](../openspec/changes/archive/2026-11-14-nightly-backup/proposal.md), [ADR-0039](adr/0039-sauvegardes-sur-le-nas.md), [runbook NAS](runbook-nas.md#9-sauvegardes)) : sauvegarde et restauration testées sur le NAS par Ghislain le 13 novembre 2026, première sauvegarde de nuit réussie le 14.

RG-92 · RG-98 · ADR-0020 · ADR-0039
- Sauvegardes locales seulement, sur le NAS, dans le dossier partagé `Sauvegardes/hippo` : chaque nuit à 3 h et avant chaque mise à jour (`hippo backup`), base et images, 14 jours conservés. Aucune copie externe : décidé avec Ghislain le 12 novembre 2026 ([ADR-0039](adr/0039-sauvegardes-sur-le-nas.md), qui remplace la copie externe chiffrée de l'ADR-0020).
- Hérité d'E2-04 (27 octobre 2026) : copier la base (`VACUUM INTO`) puis les images de `DATA_DIR/assets`, en excluant les fichiers temporaires `.tmp-*`. Dans cet ordre, une image orpheline est possible, une ligne sans fichier ne l'est pas.
- Restauration testée une fois sur le NAS, procédure dans [`docs/runbook-nas.md`](runbook-nas.md).
- Change `nightly-backup`, cadré avec Ghislain le 12 novembre 2026.

### E6-04 — Exploitation · S

✅ Terminé le 12 novembre 2026 par le change `deploy-nas` ([archive](../openspec/changes/archive/2026-11-12-deploy-nas/proposal.md), [runbook NAS](runbook-nas.md)), suivi par Ghislain sur le NAS : Hippo tourne en HTTPS sur le tailnet, un batch réel y est passé.

- Logs JSON lisibles depuis l'interface Docker du NAS ; aucun secret ni contenu d'élément dans les logs.
- Procédure de mise à jour et de retour arrière dans `docs/runbook-nas.md`.

### E6-05 — Mise à jour automatique · S

✅ Terminé le 24 novembre 2026 par le change `nightly-update` ([archive](../openspec/changes/archive/2026-11-24-nightly-update/proposal.md), [ADR-0040](adr/0040-mise-a-jour-automatique-de-nuit.md), [runbook NAS](runbook-nas.md#11-mise-à-jour-automatique)) : QA d'avant fusion faite sur le NAS par Ghislain (script installé, frein à main, passage réel arrêté sans rien toucher, ACL d'UGOS retirée) ; la QA d'après fusion (première mise à jour de nuit) se fait sur le NAS après la fusion, ses résultats dans une PR de suivi.

RG-98 · RG-99 · ADR-0019 · ADR-0039 · ADR-0040
- Chaque nuit à 4 h, une ligne cron de root sur le NAS lance `infra/hippo-update.sh` : il installe l'image `latest` et les fichiers de déploiement du même commit, après une sauvegarde ; s'il n'y a rien de nouveau, rien ne se passe.
- Un échec est noté dans le journal de mise à jour et laissé tel quel, sans retour arrière automatique ; le retour arrière à la main est dans le [runbook NAS](runbook-nas.md#après-une-mise-à-jour-automatique).
- Un `sha-…` épinglé dans `HIPPO_IMAGE_TAG` suspend la mise à jour automatique (frein à main).
- Script testé dans `make check-infra`, donc en CI, avec `docker`, `curl`, `flock` et `ls` remplacés par des faux ; QA sur le NAS par Ghislain, avant puis après la fusion.
- Change `nightly-update`, cadré avec Ghislain du 14 au 24 novembre 2026 ([ADR-0040](adr/0040-mise-a-jour-automatique-de-nuit.md)).

---

## E7 — Des fiches plus riches et les reels (V1.5)

Cadrée avec Ghislain les 15 et 16 décembre 2026. Les reels sont une de ses premières sources : outils de développement et d'IA, et recettes. Règles réservées : RG-103 à RG-109.

### E7-01 — Analyse par Haiku 5.5, contrôlée · L

RG-12, RG-33, RG-35 à RG-37, RG-39, RG-80, RG-81 · ADR-0043

✅ Terminé le 16 décembre 2026 par le change `haiku-5-5` ([archive](../openspec/changes/archive/2026-12-16-haiku-5-5/proposal.md)). Haiku 5.5 avec réflexion, contrôle de la fiche et seconde passe, nouvelle demande immédiate d'une réponse rejetée, liens inventés retirés. Le modèle est fourni avec l'image : rien à faire sur le NAS. Jeu de test : 36 essais réussis sur 36.

### E7-02 — Sections libres dans chaque fiche · M

RG-35, RG-37, RG-39, RG-103 · ADR-0006, ADR-0011, ADR-0043

✅ Terminé le 16 décembre 2026 par le change `free-sections` ([archive](../openspec/changes/archive/2026-12-16-free-sections/proposal.md)). L'IA suit le format du type et peut ajouter jusqu'à quatre sections libres à la fin de six types de fiche. Un champ utile qu'elle écrit au mauvais endroit en devient une, et la seconde passe vaut aussi pour la fiche Ressource. Jeu de test, joué avec `proposal-depth` : 67 essais réussis sur 67. L'appli est à réinstaller : une version plus ancienne montre ces fiches avec l'affichage de secours.

### E7-03 — Légende d'un reel et coût d'une analyse · M

RG-104 · RG-105 · ADR-0045

Deux moitiés, séparées le 17 décembre 2026 :

- ✅ La légende entière d'un reel public est lue sans compte Instagram (RG-104, [ADR-0045](adr/0045-legende-des-reels-sans-compte.md)) : terminé le 17 décembre 2026 par le change `reel-caption` ([archive](../openspec/changes/archive/2026-12-17-reel-caption/proposal.md)). Essai sur 14 vrais reels : 14 légendes entières. Les publications (`/p/`) ne sont pas vérifiées.
- ✅ La fiche montre le coût de son analyse : terminé le 17 décembre 2026 par le change `analysis-cost` ([archive](../openspec/changes/archive/2026-12-17-analysis-cost/proposal.md)). L'appli est à réinstaller pour voir la ligne.

### E7-04 — Images et voix d'un reel · L

- Les images utiles de la vidéo vont à l'IA ; la voix est transcrite par Voxtral, jamais pour un élément privé (RG-12).
- ✅ La voix (RG-106, [ADR-0047](adr/0047-voix-des-reels-par-voxtral.md)) : terminé le 17 décembre 2026 par le change `reel-voice` ([archive](../openspec/changes/archive/2026-12-17-reel-voice/proposal.md)), en deux PR, le NAS puis l'appli. Essai sur 12 vrais reels : 11 voix lues, 7 des 10 fiches incomplètes complétées. Lu dans la console de Mistral le 20 décembre 2026 : 0,05 € en tout, donc une facturation à la seconde, comme Hippo la compte.
- ✅ Les images (RG-107, [ADR-0050](adr/0050-images-des-reels.md)) : terminé le 21 décembre 2026 par le change `reel-images` ([archive](../openspec/changes/archive/2026-12-21-reel-images/proposal.md)). L'écran de chaque reel public est lu juste avant son analyse ; seul le texte est gardé. Essais sur 14 vrais reels : l'adresse et les 11 commandes d'un reel de développeur, les étapes d'une recette sans parole. L'appli est à réinstaller, après la mise à jour de nuit du NAS. Limite connue : un reel long et chargé n'est lu que sur ses 150 premières secondes au pire.
- But de l'épic (Ghislain, 17 décembre 2026) : la fiche d'un reel est complète même quand l'information est seulement dite ou montrée. Vient juste après E7-03, dont la mention « contenu partiel » n'est qu'une étape.

### E7-05 — Portions et liste de courses · M

RG-108 · RG-109

Cadrée avec Ghislain le 17 décembre 2026, en deux moitiés :

- ✅ Changer le nombre de portions recalcule les quantités, dans la fiche, dans « Pas à pas » et dans les étapes, sans IA (RG-108) : terminé le 17 décembre 2026 par le change `recipe-portions` ([archive](../openspec/changes/archive/2026-12-17-recipe-portions/proposal.md)). L'appli est à réinstaller.
- ✅ Les ingrédients s'ajoutent à une liste de courses, ouverte depuis la Bibliothèque, rangée par rayon du magasin, lisible et modifiable sans réseau (RG-109) : terminé le 17 décembre 2026 par le change `shopping-list` ([archive](../openspec/changes/archive/2026-12-17-shopping-list/proposal.md)). L'appli est à réinstaller, après la mise à jour de nuit du NAS.

### E7-06 — La note de capture guide l'analyse · M

RG-03 · RG-37 · RG-39 · RG-41 · ADR-0043

✅ Terminé le 26 décembre 2026 par le change `capture-note` ([archive](../openspec/changes/archive/2026-12-26-capture-note/proposal.md)) ; règles RG-155 et RG-158, [ADR-0059](adr/0059-note-de-capture-consigne.md) et [ADR-0061](adr/0061-demandes-de-la-note.md). Le NAS se met à jour d'abord, sans batch en cours, puis l'appli se réinstalle. Demandé et cadré par Ghislain le 25 décembre 2026 : la note écrite au partage est une consigne pour l'IA. Elle peut écarter un sujet, insister sur un autre, ajouter ce que Ghislain sait déjà.

- Ce qui est écarté tient en une ligne dans la fiche et reste dans la transcription ; la seconde passe ne le ramène pas.
- Ce que Ghislain ajoute est marqué « Noté par toi ».
- Seule sa note commande, jamais un texte trouvé dans le contenu.
- Élargi par Ghislain le 26 décembre 2026 : la note peut aussi demander une recherche sur internet ou une comparaison avec d'autres fiches, et elle se modifie depuis la fiche. Chaque origine (la source, internet, ses autres fiches, sa note) se voit dans la fiche.
- Jeu de test d'abord ; essais payants : 0,80 $ sur 1,50 $ accordés.
- Reste pour la prochaine version du prompt : un résumé en trop à la fin de certaines recettes, et une perte vue dans un essai sur trois du cas 10 ([jeu de test](prompt/eval-set.md#lessai-de-la-note-de-capture)).

### E7-07 — Publications Reddit · M

RG-154 · RG-26 · RG-112

✅ Terminé le 27 décembre 2026 par les changes `reddit-posts` ([archive](../openspec/changes/archive/2026-12-26-reddit-posts/proposal.md)), `link-preview` ([archive](../openspec/changes/archive/2026-12-27-link-preview/proposal.md)) et `preview-note-requests` ([archive](../openspec/changes/archive/2026-12-27-preview-note-requests/proposal.md)).

Demandé par Ghislain le 26 décembre 2026 : une publication Reddit partagée ne donnait rien. En deux moitiés :

- Le titre abrégé et la communauté sont lus dans l'adresse, sans ouvrir la publication : change `reddit-posts`, ✅ le 26 décembre 2026.
- L'aperçu fait par l'iPhone au partage est montré dans la fiche et lu par l'IA, jamais pour un élément privé (RG-12) : change `link-preview`. Trois essais payants, 0,05 $ en tout.
- Une demande écrite dans la note (« cherche… », « compare… ») est suivie pour une publication qui a un aperçu, comme pour une photo (RG-158, décidé par Ghislain le 26 décembre 2026) : change `preview-note-requests`.

### E7-08 — Personnaliser une fiche · L

RG-03 · RG-41 · RG-44 · RG-60 · RG-63 · RG-78 · RG-102 · RG-145 · RG-163 · [ADR-0060](adr/0060-ecrire-par-dessus-l-ia.md)

Idée de Ghislain, 26 décembre 2026 : modifier une fiche, modifier son titre, l'annoter, et plus largement personnaliser ce que l'IA a écrit. Cadré avec lui le 28 décembre 2026, en deux livraisons. Le texte de Hippo est toujours gardé et peut être remis ; ce que l'utilisateur écrit ne part jamais à l'IA.

1. **Le titre** : ✅ 28 décembre 2026, change `item-title` ([archive](../openspec/changes/archive/2026-12-28-item-title/proposal.md)). Le NAS se met à jour d’abord, puis l’appli se réinstalle.
2. **Les passages** : ✅ 29 décembre 2026, change `fiche-passages` ([archive](../openspec/changes/archive/2026-12-29-fiche-passages/proposal.md)). Toucher un passage le soulève : le modifier, l'annoter, en ajouter un après, le retirer. « Remettre » rend le texte de Hippo, une annotation est dépliée sous son passage, et après une réanalyse ce que l'utilisateur a écrit descend dans « Noté par toi ». Décidé par Ghislain le 28 décembre 2026. Le NAS se met à jour d'abord, puis l'appli se réinstalle : un ancien serveur refuse la modification, et l'appli le dit.

Déjà possible avant cette story : corriger le type, les catégories et les tags (RG-60), écrire des annotations (RG-78).

### E7-09 — Une fiche entièrement en français · M

RG-39 · RG-40 · RG-108 · RG-109

Demandé par Ghislain le 29 décembre 2026 : les ingrédients de certaines recettes restent en anglais, ce qui gêne la recette et la liste de courses. C'est un écart à RG-40.

✅ Terminé le 29 décembre 2026 par le change `french-fiches` ([archive](../openspec/changes/archive/2026-12-29-french-fiches/proposal.md)), prompt 15. Une recette déjà gardée ne change que si elle est réanalysée.

- Tout le texte de la fiche est en français, jusqu'au nom d'un ingrédient ; les termes techniques restent en anglais.
- Une mesure garde le nombre et l'unité de la source, seul le mot est traduit (« 1 tasse de farine, 350 °F ») : choix de Ghislain, 29 décembre 2026. L'IA ne convertit rien.
- Jeu de test d'abord, avec les premières recettes en anglais ; [essai payant](prompt/eval-set.md#lessai-dune-fiche-entièrement-en-français) du 29 décembre 2026, sur accord.

### E7-10 — Les mesures américaines en grammes · M

RG-166 · RG-108 · RG-109 · RG-150

Demandé par Ghislain le 29 décembre 2026, après E7-09 : une recette en anglais garde ses tasses, ses « oz » et ses °F (RG-40).

✅ Terminé le 29 décembre 2026 par le change `metric-measures` ([archive](../openspec/changes/archive/2026-12-29-metric-measures/proposal.md)), dans l'appli seule : une recette déjà gardée a ses équivalents sans être réanalysée. Complété le même jour par `fluid-ounces` ([archive](../openspec/changes/archive/2026-12-29-fluid-ounces/proposal.md)) : une once d'un liquide courant est en millilitres.

- À droite de l'ingrédient, l'équivalent métrique : « 2 tasses farine … ≈ 240 g ». Dans une étape, entre parenthèses : « 350 °F (≈ 175 °C) ».
- Des grammes pour les ingrédients courants, des millilitres pour le reste. Un calcul de l'appli, sans IA ni coût.
- La liste de courses est en grammes d'abord : 250 g et 2 tasses de farine font une seule ligne.

## E8 — Veille (V2)

Cadré avec Ghislain les 15 et 16 décembre 2026 : sept changes, dans l'ordre (huit avec E8-07). E8-02 en compte deux. `news-today` donne la première version utilisable. E8-07 ajoutée le 18 décembre 2026, au retour d'usage de l'édition par Ghislain ; E8-08 le 19 décembre 2026, tirée du « Plus tard » (widget iOS) ; E8-09 le même jour.

| ID | Story | Change | Statut |
| --- | --- | --- | --- |
| E8-01 | Relever les sources de veille toutes les 2 heures, sans IA, et garder leurs articles 30 jours (RG-92, RG-110 à RG-113, [ADR-0041](adr/0041-articles-de-veille-a-part.md)) | `news-collect` | ✅ |
| E8-02 | Composer l'édition du matin, première moitié, sans IA : grouper les articles par événement, garder ceux que plusieurs médias annoncent, sept sources de plus (RG-114 à RG-116) | `news-edition` | ✅ |
| E8-02 | Composer l'édition du matin, seconde moitié, avec l'IA : tri par sujet suivi (cinq sujets de départ et leurs textes), pertinence et importance, réunion des groupes d'un même événement, aussi entre deux langues, phrases rédigées et vérifiées. Relire le `robots.txt` des médias avant tout envoi. Décidé le 15 décembre 2026 : Haiku 5.5 en appel direct le matin, 1 $ par mois au plus, pris dans les 5 $ du budget mensuel (RG-81, RG-117 à RG-121, [ADR-0044](adr/0044-edition-en-appels-directs.md)) | `news-writing` | ✅ |
| E8-03 | Lire l'édition du matin dans Aujourd'hui (première version utilisable). Idée de Ghislain du 3 décembre 2026 : l'actualité générale d'abord, l'actualité tech en dessous (RG-122 à RG-124) | `news-today` | ✅ |
| E8-04 | Garder un article de l'édition : il devient un élément et reçoit sa fiche ; celui d'un média qui refuse l'IA est gardé en lien seul (RG-112, RG-125). Une pastille marque les médias qui acceptent l'IA (RG-122) | `news-keep` | ✅ |
| E8-05 | Choisir ses thèmes et ses sources dans l'appli, sur une page « Ta veille » ouverte depuis l'édition et depuis Réglages : suivre un thème proposé avec ses sources, en changer les mots, en créer un, ne plus le suivre ; relier une source à plusieurs thèmes, en ajouter une par l'adresse de son site, couper n'importe laquelle ; distinguer une source en panne d'une source silencieuse, et voir ce que chacune apporte. La seconde section de l'édition devient « Ta veille », 10 événements au plus ; les éditions coûtent 1,50 $ par mois au plus (RG-92, RG-110, RG-111, RG-114, RG-116 à RG-118, RG-121, RG-122, RG-126, RG-127). Idée de Ghislain du 16 décembre 2026, décidée avec lui le 17 décembre 2026 | `news-sources` | ✅ |
| E8-06 | Suivre une actualité dans le temps : « Suivre », sous « Garder », fait d'un événement une nouvelle suivie, aussi pour les 7 derniers matins ; les matins où elle a du nouveau, sa suite vient en tête de l'édition, dans « Tu suis », hors des places des sections, avec ce sur quoi les médias ne sont pas d'accord ; son fil se lit sans réseau et reste 30 jours après son arrêt ; dix au plus, arrêt seul après 14 matins sans nouveauté, aucune notification (RG-92, RG-114, RG-115, RG-118, RG-121, RG-122, RG-124, RG-128, RG-129, [ADR-0048](adr/0048-copie-des-nouvelles-suivies.md)). Cadré avec Ghislain le 17 décembre 2026 sur maquettes, décidé avec lui le 18 décembre 2026 : l'IA reconnaît la suite pendant le tri du matin, essai payant de 0,20 $ au plus | `news-follow` | ✅ 18 décembre 2026 ([archive](../openspec/changes/archive/2026-12-18-news-follow/proposal.md)) |
| E8-07 | Lire l'édition en liste groupée et traiter chaque événement : le toucher ouvre l'écran de l'événement (qui a écrit le texte, les médias de chaque phrase, « Garder », « Suivre », ce que l'IA a lu de chaque article, « Précédente » et « Suivante ») et le marque lu ; « Pas pour moi » l'écarte, sur les deux iPhone ; un glissé vers la droite ou la gauche fait l'action choisie dans Réglages, que l'appui long et VoiceOver donnent aussi ; la pastille par média disparaît ; l'édition d'hier reste jusqu'à l'arrivée de celle du jour (RG-102, RG-122, RG-123, RG-125, RG-128, RG-129, RG-133, RG-134). Retour d'usage de Ghislain, décidé avec lui le 18 décembre 2026 sur maquettes | `edition-redesign` | ✅ 19 décembre 2026 ([archive](../openspec/changes/archive/2026-12-19-edition-redesign/proposal.md)) |
| E8-08 | Voir l'édition du matin sur l'écran d'accueil : un widget en petite et moyenne taille dit combien d'événements restent non lus et, en moyenne, les titres des trois premiers ; un toucher ouvre l'événement ou Aujourd'hui ; il lit le serveur lui-même, sans App Group (RG-122, RG-123, RG-133, RG-136, [ADR-0049](adr/0049-widget-de-l-edition-autonome.md)). Cadré avec Ghislain le 19 décembre 2026 sur maquettes | `ios-widget` || ✅ 19 décembre 2026 ([archive](../openspec/changes/archive/2026-12-19-ios-widget/proposal.md)) |
| E8-09 | « Pas pour moi » qui apprend : un événement écarté pèse 7 jours sur les éditions suivantes (sa suite, et dans Ta veille un sujet proche du même thème), ce que l'IA retire se voit sous « proches de ce que tu as écarté », chaque thème suivi a un poids (Plus, Normal, Moins : 3, 2 ou 1 place), Hippo propose « Moins » après 3 écarts d'un thème en 7 jours (RG-118, RG-121, RG-126, RG-133, RG-140, RG-141). Option B de la question Q3 d'`edition-redesign`, décidée avec Ghislain le 19 décembre 2026 | `dismiss-learns` | ✅ 20 décembre 2026 ([archive](../openspec/changes/archive/2026-12-20-dismiss-learns/proposal.md)) |

---

## E9 — Organiser la bibliothèque

Cadré avec Ghislain les 15 et 16 décembre 2026 : cinq changes (la Bibliothèque en deux fois ; E9-04, qui dépend du prompt, en dernier), E9-06 ajoutée au vu du jeu de test. Il déplace ses vraies catégories lui-même, dans l'appli : aucun change ne les réorganise à sa place.

| ID | Story | Change | Statut |
| --- | --- | --- | --- |
| E9-01 | Ranger ses catégories sans limite de niveaux : créer, déplacer avec tout ce qu'elles contiennent, fusionner, compter et filtrer à toute profondeur (RG-51, RG-55, RG-59, RG-74, [ADR-0042](adr/0042-categories-sans-profondeur-maximale.md)) | `category-levels` | ✅ 16 décembre 2026 ([archive](../openspec/changes/archive/2026-12-16-category-levels/proposal.md)) |
| E9-02 | Donner une icône à chaque catégorie : posée par Hippo, changée par l'utilisateur, jamais par l'IA. Revoir la liste de départ avec « Tech » (RG-130, [métier § 6](metier.md#6-catégories-de-départ)) | `category-icons` | ✅ 16 décembre 2026 ([archive](../openspec/changes/archive/2026-12-16-category-icons/proposal.md)) |
| E9-03 | Réunir Bibliothèque et Explorer dans un seul onglet : accès par état de lecture, catégories repliables, une page par catégorie (RG-77, RG-131) | `library-shelves` | ✅ 16 décembre 2026 ([archive](../openspec/changes/archive/2026-12-16-library-shelves/proposal.md)) |
| E9-05 | Ranger ses catégories dans l'ordre de son choix : « Organiser » en glissant, « Déplacer vers… » à l'appui long (RG-132) | `category-order` | ✅ 16 décembre 2026 ([archive](../openspec/changes/archive/2026-12-16-category-order/proposal.md)) |
| E9-04 | Laisser l'IA proposer des catégories jusqu'au troisième niveau (RG-55) : prompt version 6, trois cas du jeu de test sur une arborescence de quatre niveaux. Mesuré avec `free-sections`, en un seul passage | `proposal-depth` | ✅ 16 décembre 2026 ([archive](../openspec/changes/archive/2026-12-16-proposal-depth/proposal.md)) |
| E9-06 | Proposer une catégorie à côté d'une autre du même genre : « Bruges » quand « Lille » existe, au lieu de ranger au plus large (RG-53). Prompt version 9, mesurée sur 34 cas fictifs ; elle écrit aussi un fait une seule fois et une mesure par ligne | `sibling-proposals` | ✅ 17 décembre 2026 ([archive](../openspec/changes/archive/2026-12-17-sibling-proposals/proposal.md)) |
| E9-07 | Traiter un élément « À lire » d'Aujourd'hui d'un glissé : lu ou non lu, épingler, annoter, corriger, l'action de chaque côté choisie dans Réglages ; les mêmes actions à l'appui long (RG-137). Option B de la question Q5 du cadrage `edition-redesign`, cadrée avec Ghislain le 19 décembre 2026 | `reading-gestures` | ✅ 19 décembre 2026 ([archive](../openspec/changes/archive/2026-12-19-reading-gestures/proposal.md)) |
| E9-08 | Créer, décrire, fusionner et supprimer un type de contenu : un nom et une phrase « Quand l'utiliser » lue par l'IA, une fiche générique, la fusion ouverte à tout type sans format à lui, la suppression d'un type vide (RG-57, RG-72). Point B2 du cadrage du 22 décembre 2026 avec Ghislain | `content-type-create` | ✅ 22 décembre 2026 ([archive](../openspec/changes/archive/2026-12-22-content-type-create/proposal.md)) |
| E9-09 | Mettre un élément dans plusieurs catégories, une principale et des secondaires, et le ranger depuis sa fiche : toucher la catégorie ou le type ouvre « Ranger » (RG-50, RG-51, RG-60, RG-74, RG-91, [ADR-0052](adr/0052-categories-secondaires.md)). Points B1 et B4 du cadrage du 22 décembre 2026 avec Ghislain ; l'IA qui choisit plusieurs catégories viendra avec `analysis-prompt-13` | `secondary-categories` | ✅ 23 décembre 2026 ([archive](../openspec/changes/archive/2026-12-23-secondary-categories/proposal.md)) |
| E9-10 | Mieux classer et des fiches complètes : l'IA voit la phrase « Quand l'utiliser » de chaque type, le nombre d'éléments et trois titres de chaque catégorie, jamais ceux d'un élément privé ; elle donne jusqu'à deux catégories secondaires, suit le type et la catégorie corrigés à la main, et écrit autant de sections que le contenu en demande. Elle note aussi de quoi parle l'élément et une question à chercher sur internet, gardés pour E9-11 et E9-12 (RG-12, RG-34, RG-35, RG-50, RG-52, RG-53, RG-57, RG-60, RG-103). Points B3, B4, C5, C6 et D du cadrage du 22 décembre 2026 avec Ghislain. Prompt version 13, mesurée par un passage payant du jeu de test entier et deux rejeux des cas en échec | `analysis-prompt-13` | ✅ 2026-12-23 ([archive](../openspec/changes/archive/2026-12-23-analysis-prompt-13/proposal.md)) |
| E9-11 | Relier deux fiches qui parlent de la même chose : l'ancienne montre, en une phrase écrite par l'IA, ce que la nouvelle apporte de plus, avec son titre ; la nouvelle montre l'ancienne ; aucune n'est réécrite, et un lien retiré ne revient jamais (RG-144, RG-145, [ADR-0053](adr/0053-relier-deux-fiches.md)). Point C6 du cadrage du 22 décembre 2026 avec Ghislain ; demande les sujets de `analysis-prompt-13` (E9-10) | `related-items` | ✅ 23 décembre 2026 ([archive](../openspec/changes/archive/2026-12-23-related-items/proposal.md)) |
| E9-12 | Compléter une fiche par une recherche sur internet, quand l'IA la juge utile : la licence, le prix, la version ou l'adresse que le contenu ne donne pas, en quelques phrases qui nomment chacune leur site, avec la date, sous « Trouvé sur le web » ; la fiche n'est jamais réécrite, rien ne s'affiche quand rien n'est trouvé, et un complément retiré ne revient jamais. Le budget par défaut passe à 7 $ (RG-81, RG-143, RG-145, [ADR-0055](adr/0055-complement-web-a-part.md)). Points C5 et C7 du cadrage du 22 décembre 2026 avec Ghislain ; demande la question de `analysis-prompt-13` (E9-10) et vient après `related-items` (E9-11) | `web-supplement` | ✅ 24 décembre 2026 ([archive](../openspec/changes/archive/2026-12-24-web-supplement/proposal.md)) |

---

## E10 — Refonte visuelle

Validée par Ghislain sur maquette le 22 décembre 2026. La direction artistique (couleurs, polices, mascotte, icône, langage visuel) se fait hors du dépôt : rien de cela n'est codé avant son retour. Aucune fonction ne se perd.

| ID | Story | Change | Statut |
| --- | --- | --- | --- |
| E10-01 | Poser le mouvement : les bibliothèques, les courbes, une pression qui répond sur les boutons, cartes et lignes, une entrée qui ne joue qu'une fois, le défilement partagé, le mouvement réduit partout ([ADR-0051](adr/0051-reanimated-et-gesture-handler.md)) | `motion-foundation` | ✅ 22 décembre 2026 ([archive](../openspec/changes/archive/2026-12-22-motion-foundation/proposal.md)) |
| E10-02 | Appliquer la direction artistique : couleurs d'encre et de papier, titres en Instrument Serif, catégories dans ses tons, icône, mascotte en quatre poses, ligne et motifs d'encre, et le motif d'un élément sans image (RG-147, [ADR-0056](adr/0056-dessins-en-images-preparees.md)) | `art-direction` | ✅ 24 décembre 2026 ([archive](../openspec/changes/archive/2026-12-24-art-direction/proposal.md)) |
| E10-03 | Refaire l'accueil : une scène qui suit l'heure et dit la seule chose à faire, l'hippocampe qui plonge au défilement, l'édition du matin à plat, « À lire » avec le glissement et ses deux boutons (RG-137), un élément oublié qui remonte chaque jour (RG-151) | `today-scene` | ✅ 24 décembre 2026 ([archive](../openspec/changes/archive/2026-12-24-today-scene/proposal.md)) |
| E10-04 | Une image pour chaque lien, sa couverture : celle de la page, du reel ou de la vidéo, en une petite copie, montrée dans Aujourd'hui, la Bibliothèque et la fiche ; les liens déjà là la reçoivent peu à peu, la nuit, sans IA (RG-147, [ADR-0054](adr/0054-couverture-d-un-element.md)). Ce qui remplace l'image quand il n'y en a pas vient avec la direction artistique (E10-02). Décidé avec Ghislain le 22 décembre 2026 | `item-covers` | ✅ 22 décembre 2026 ([archive](../openspec/changes/archive/2026-12-22-item-covers/proposal.md)) |
| E10-05 | Refaire la fiche : un sommaire, l'essentiel d'abord dans chaque type, d'où vient chaque chose dite en mots, la couverture et les sections qui suivent le défilement (RG-145, RG-149). Le rangement depuis l'en-tête est fait par E9-09, « Pas à pas » par E10-10 | `fiche-redesign` | ✅ 23 décembre 2026 ([archive](../openspec/changes/archive/2026-12-23-fiche-redesign/proposal.md)) |
| E10-06 | Refaire la Bibliothèque : catégories en tuiles, page d'une catégorie sur un en-tête dans sa couleur (RG-131) | `library-tiles` | ✅ 24 décembre 2026 ([archive](../openspec/changes/archive/2026-12-24-library-tiles/proposal.md)) |
| E10-07 | Refaire la revue de la nuit en cartes : une carte par élément, qui suit le doigt et part vers sa catégorie, la fiche lisible en entier depuis sa carte, la liste d'avant dans « Tout voir », la reprise là où elle a été laissée (RG-148) | — | ✅ 2026-12-23 ([archive](../openspec/changes/archive/2026-12-23-review-deck/proposal.md)) |
| E10-08 | Refaire la capture, les états vides et le lancement : l'écran de lancement avec la mascotte, par `expo-splash-screen` (accepté par Ghislain le 24 décembre 2026) | `capture-and-states` | ✅ 24 décembre 2026 ([archive](../openspec/changes/archive/2026-12-24-capture-and-states/proposal.md)) |
| E10-09 | Ajouter l'écran « Plonger » : la mémoire par le temps, un palier par période, trois éléments tirés chaque jour dans chacun, l'eau qui s'assombrit avec les mois, la mascotte qui descend le long d'une ligne d'encre et s'endort au fond (RG-152) | `dive` | ✅ 24 décembre 2026 ([archive](../openspec/changes/archive/2026-12-24-dive/proposal.md)) |
| E10-10 | Refaire « Pas à pas », après E10-05 : un tutoriel aussi, les quantités des ingrédients que l'étape nomme, la reprise à l'étape quittée tant que la fiche est ouverte (RG-150) | `fiche-step-by-step` | ✅ 23 décembre 2026 ([archive](../openspec/changes/archive/2026-12-23-fiche-step-by-step/proposal.md)) |
| E10-11 | Montrer une image capturée dans les listes : une petite copie d'elle, sa couverture, à la place du motif d'encre, sur une ligne, une carte et une carte de la revue ; les images déjà là la reçoivent peu à peu, la nuit, sans IA (RG-147) | `image-covers` | ✅ 24 décembre 2026 ([archive](../openspec/changes/archive/2026-12-24-image-covers/proposal.md)) |

**Cartes et relief**, demandés par Ghislain le 25 décembre 2026 après l'usage, et choisis sur une maquette interactive :

| ID | Story | Change | Statut |
| --- | --- | --- | --- |
| E10-12 | Une seule barre en bas : les onglets s'effacent quand on lit ou trie, les actions flottent en verre sur un fondu, et la fiche a une barre de lecture qui dit la section où l'on est ([ADR-0057](adr/0057-barres-flottantes-en-verre.md)) | `glass-bars` | ✅ 25 décembre 2026 ([archive](../openspec/changes/archive/2026-12-25-glass-bars/proposal.md)) |
| E10-13 | Du relief : trois niveaux d'ombre à l'encre (ligne, carte, carte tenue), et l'ouverture qui grandit depuis chaque carte, si elle est assez rapide sur l'iPhone | `touch-and-depth`, puis `cards-that-open` | ✅ Les trois ombres faites le 25 décembre 2026 ([archive](../openspec/changes/archive/2026-12-25-touch-and-depth/proposal.md)), l'ouverture des cartes le 26 ([archive](../openspec/changes/archive/2026-12-26-cards-that-open/proposal.md)) |
| E10-14 | « Corriger » et « Ranger » en une seule feuille : un champ qui cherche ou crée une catégorie, un type, un tag ; dans la revue, seules les catégories qui viennent de recevoir une carte se montrent (RG-50, RG-60, RG-148) | `filing-sheet` | ✅ Fait le 26 décembre 2026 ([archive](../openspec/changes/archive/2026-12-26-filing-sheet/proposal.md)) |
| E10-15 | Les nouvelles en cartes : la liste reste, la nouvelle touchée grandit en carte, balayer mène à la suivante et marque lu, Garder, Suivre, Pas pour moi et Non lue sont dans une barre en bas, et l'édition a une fin (RG-122, RG-123) | `news-cards` | ✅ Fait le 26 décembre 2026 ([archive](../openspec/changes/archive/2026-12-26-news-cards/proposal.md)) |
| E10-16 | Le reste de l'audit : « À lire » en paquet, « Nouvelles suivies » et « Ta veille » refaites, les liens sous l'édition en tuiles, la carte d'une proposition, « À jour » seulement quand un envoi attend ou échoue | `today-pile`, `news-screens` | ✅ Fait le 27 décembre 2026 : « Nouvelles suivies », « Ta veille » et la carte d'une proposition ([archive](../openspec/changes/archive/2026-12-27-news-screens/proposal.md)) ; « À lire » en paquet, les tuiles et « À jour » ([archive](../openspec/changes/archive/2026-12-27-today-pile/proposal.md)) |
| E10-17 | Plus vivant, choisi sur deux maquettes interactives le 25 décembre 2026 ; rien de ce qui vit aujourd'hui ne part. Par étapes : Aujourd'hui (le corps de la mascotte ondule, elle répond au doigt et laisse des bulles, le ciel, la mer et la lumière suivent la minute, un fil d'encre dessiné par le défilement relie les blocs, un petit hippocampe à sa pointe) ; les textes, l'encre sous le doigt et les cartes qui s'ouvrent, avec E10-13 ; la revue ; la Bibliothèque ; la fiche ; un grand moment tous les cent éléments (RG-153) | `living-today`, puis un change par étape | 🚧 Aujourd'hui fait le 25 décembre 2026 ([archive](../openspec/changes/archive/2026-12-25-living-today/proposal.md)) ; l'encre sous le doigt, les titres et leur trait faits le même jour ([archive](../openspec/changes/archive/2026-12-25-touch-and-depth/proposal.md)) ; les cartes qui s'ouvrent faites le 26 ([archive](../openspec/changes/archive/2026-12-26-cards-that-open/proposal.md)) ; la revue faite le même jour ([archive](../openspec/changes/archive/2026-12-26-living-review/proposal.md)) ; la Bibliothèque aussi (change `living-library` : nombres à rouleaux, ressort et courbes au défilement, mer en bas des rayons ; [archive](../openspec/changes/archive/2026-12-26-living-library/proposal.md)) ; la fiche faite le 27 (change `living-fiche` : le texte qui prend son encre, la couverture qui s'assombrit, les blocs sous la fiche qui entrent, la coche et la mascotte à la fin ; [archive](../openspec/changes/archive/2026-12-27-living-fiche/proposal.md)) ; le grand moment tous les cent éléments fait le même jour (change `hundredth-item` ; [archive](../openspec/changes/archive/2026-12-27-hundredth-item/proposal.md)) ; la mer qui déferle d'Aujourd'hui à la revue faite le 28 (change `rising-sea` ; [archive](../openspec/changes/archive/2026-12-28-rising-sea/proposal.md)). « Plonger » fait le même jour (change `living-dive` : les rayons de lumière, la poussière et le halo de l'eau, la mascotte qui ondule sur sa ligne et laisse un sillage, « Remonter » ; [archive](../openspec/changes/archive/2026-12-27-living-dive/proposal.md)). Reste de la maquette pour « Plonger », dans un change à part : la mascotte endormie qui s'éveille sous le doigt, celle qui plonge qui se penche avec la pente de sa ligne, les cartes qui s'assombrissent loin du halo. Le ressort de la liste d'Aujourd'hui fait le 27 décembre 2026 avec E10-16 ([archive](../openspec/changes/archive/2026-12-27-today-pile/proposal.md)) |
| E10-18 | Une fiche ouverte est lue, et sa place est gardée : laissée avant sa fin, elle reste dans « Reprendre la lecture » et « En cours », et un glissé l'en retire (RG-75, RG-76, RG-101, RG-131). Décidé avec Ghislain le 26 décembre 2026 | `fiche-read` | ✅ 26 décembre 2026 ([archive](../openspec/changes/archive/2026-12-26-fiche-read/proposal.md)) |
| E10-19 | Trier sans se bloquer, retours d'usage de Ghislain du 28 décembre 2026, première livraison : dans la revue, « Plus tard » remet une carte en bas de la pile, les cartes repoussées se gardent pour demain, un élément supprimé ou envoyé à l'analyse de la nuit quitte la revue, trois actions lisibles sous une carte (RG-70, RG-71, RG-148) | `review-later` | ✅ 28 décembre 2026 ([archive](../openspec/changes/archive/2026-12-28-review-later/proposal.md)) |
| E10-20 | Deuxième livraison : choisir plusieurs catégories et en créer une se voit dans « Corriger », une seule carte pour créer, modifier et déplacer une catégorie, avec l'arbre dedans, et un « + » dans la Bibliothèque (RG-50, RG-51, RG-59, RG-74) | `category-card` | ✅ 28 décembre 2026 ([archive](../openspec/changes/archive/2026-12-28-category-card/proposal.md)) |
| E10-21 | Troisième livraison : le reste de l'audit des signes et des gestes (un « + » sur « Types » et « Ta veille », un menu ⋯ pour les types et les tags, où tout passe par l'appui long, le même menu sur les lignes de la Bibliothèque, l'horloge gardée pour ce qui attend) | `signs-and-gestures` | ✅ 28 décembre 2026 ([archive](../openspec/changes/archive/2026-12-28-signs-and-gestures/proposal.md)) |
| E10-22 | La fin d'une fiche, retours d'usage de Ghislain du 28 décembre 2026 : « J'ai lu » toujours à portée du pouce, la mascotte qui reste les yeux au ras de la barre, « Et maintenant ? » avec la prochaine fiche à lire, le trait sous les titres en vaguelettes, dessiné plus lentement et fini par un point (RG-75, RG-162) | `fiche-end` | ✅ 28 décembre 2026 ([archive](../openspec/changes/archive/2026-12-28-fiche-end/proposal.md)) |
| E10-23 | Retours d'usage de Ghislain du 29 décembre 2026 : le trait sous les titres d'une fiche se tire et se reprend à chaque passage, même dans une fiche déjà lue ou rouverte à sa place, et « Plus tard » est un quart plus court dans la revue (RG-75, RG-148) | `living-strokes` | ✅ 29 décembre 2026 ([archive](../openspec/changes/archive/2026-12-29-living-strokes/proposal.md)) |
| E10-24 | Retours d'usage de Ghislain du 29 décembre 2026, « Vérifie toutes les animations partout » : les boutons de « Pas à pas » pressés vite mènent à la bonne page, le trait d'une étape se tire à chaque passage, la fin de la revue joue son entrée quand on la voit, une ligne rattrapée en sortant ne fait plus son action, une barre ne remonte plus quand « Réduire les animations » s'éteint (RG-71, RG-134, RG-148, RG-150) | `steady-motion` | ✅ 29 décembre 2026 ([archive](../openspec/changes/archive/2026-12-29-steady-motion/proposal.md)) |
| E10-25 | Tout ce qui change se voit changer, demande de Ghislain du 30 décembre 2026, « rien ne doit être oublié » : ce qui se déplie pousse la suite, une ligne qui part se replie, un choix glisse, une coche se dessine, un message repart, une image s'ouvre depuis sa place et s'agrandit sous les doigts (ADR-0051) | `fluid-changes` | ✅ 30 décembre 2026 ([archive](../openspec/changes/archive/2026-12-30-fluid-changes/proposal.md)) |
| E10-26 | Les écrans nus, choisis par Ghislain le 30 décembre 2026 sur une maquette interactive : la liste de courses est une mer qui monte à chaque chose prise ; Réglages s'ouvre sur un carnet de bord (tout va bien ou non, le coût et la file de la nuit en deux cuves) ; chaque matin précédent est une aube, avec la durée de garde écrite dessous (RG-124) ; un trait d'encre sur une houle remplace la roue grise partout (RG-82, RG-109) | `bare-screens` | ✅ 30 décembre 2026 ([archive](../openspec/changes/archive/2026-12-30-bare-screens/proposal.md)) |
| E10-27 | Deux fantaisies de la même maquette : le dimanche, une bouteille à la mer rend un élément lu il y a longtemps (RG-167), sans doubler « Remonté à la surface » (RG-151) ; la nuit de la revue montre la vraie phase de la lune. Rien n'appelle l'IA | `sea-fantasies` | ✅ 30 décembre 2026 ([archive](../openspec/changes/archive/2026-12-30-sea-fantasies/proposal.md)) |
| E10-28 | « Supprimer » à l'appui long sur une ligne de la Bibliothèque, demande de Ghislain du 31 décembre 2026 : jusque-là, il fallait ouvrir la fiche. Même question que dans la fiche, avec le réseau seulement, jamais par un glissé (RG-79, RG-137) | `delete-from-list` | ✅ 31 décembre 2026 ([archive](../openspec/changes/archive/2026-12-31-delete-from-list/proposal.md)) |

---

## Après la V1

Sans détail pour l'instant ; chaque ligne deviendra un epic le moment venu. La veille (V2) a le sien : [E8](#e8--veille-v2).

| Version | Epic |
| --- | --- |
| V1.5 | Recherche sémantique (embeddings locaux) et recherche hybride |
| V1.5 | Éléments liés : story [E9-11](#e9--organiser-la-bibliothèque), par les sujets et non par des vecteurs ([ADR-0053](adr/0053-relier-deux-fiches.md)) |
| V1.5 | Extraction des reels Instagram ([ADR-0045](adr/0045-legende-des-reels-sans-compte.md)) : epic E7 |
| V1.5 | Transcription des vidéos YouTube (ADR-0037), avec l'outil des reels |
| V1.5 | Découpage des contenus très longs |
| V1.5 ou plus tard | Mémo vocal transcrit |
| V2 | Notification locale du matin (l'édition du matin est dans E8) — ✅ `morning-notification` (19 décembre 2026, RG-135) |
| V2 | Surlignage |
| V3 | Avis de pertinence |
| V3 | Questions de révision |
| V3 | Badge « peut-être obsolète » |
| V3 | Serveur MCP sur la base |
| Plus tard | Une IA dans l'appli, à qui l'on demande ce que l'on a gardé (« j'avais entendu parler de tel truc ») : elle cherche dans toute la base et répond en citant les fiches. À cadrer : le coût par question, les éléments privés (RG-12), le hors ligne, et sa place face à la recherche sémantique (V1.5). Demandé par Ghislain le 25 décembre 2026 |
| Plus tard | Suggestions de sujets, radar techno (le widget iOS est devenu E8-08) |
| Plus tard | « Creuser » une nouvelle, à la demande : un dossier de faits publiés, ce qui va dans son sens, ce qui la contredit, les sources de chaque point, sans conclusion ni conseil. Idée du 16 décembre 2026 avec Ghislain, née des prévisions de cours ; coût à mesurer avant |
| Plus tard | Faire remonter dans le bloc « À lire » d'Aujourd'hui (RG-100) les éléments proches des thèmes à Plus (RG-141) : demande de relier les catégories des éléments aux thèmes de la veille. Idée du 19 décembre 2026 avec Ghislain, laissée hors d'E8-09 |
| Plus tard | Revoir le rangement de toute la bibliothèque en une passe : l'IA lit les catégories et leurs éléments publics, puis propose de fusionner, de renommer ou de déplacer. À cadrer : le coût, et ce qui est montré avant d'appliquer. Idée du 22 décembre 2026 avec Ghislain, laissée hors d'E9-10 |
| Plus tard | Choisir dans les réglages la langue des fiches. Le français suffit aujourd'hui (RG-40), donc pas de réglage pour l'instant. Idée de Ghislain, 29 décembre 2026 |
| Plus tard | État de la mise à jour automatique du NAS visible dans l'appli (RG-99, ADR-0040) |
| Plus tard | Sortir le dossier du projet du partage `docker` d'UGOS, pour fermer la course sur les montages de la mise à jour automatique (ADR-0040, risque accepté le 24 novembre 2026) ; à reconsidérer si ce partage est monté sur un autre appareil |

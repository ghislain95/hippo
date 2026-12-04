# Conventions du backend Go

Le backend est un binaire Go unique, sans framework ([ADR-0003](../adr/0003-backend-go.md)) : API HTTP, stockage SQLite, extraction, planificateur nocturne. Ce document fixe l'organisation du code. Commandes : `backend/CLAUDE.md`.

## Organisation

```
backend/
├── cmd/
│   ├── hippo/              point d'entrée : config, logger, base, migrations, serveur, arrêt propre
│   └── schemabundle/       outil de build : assemble et valide les schémas de fiches
├── internal/
│   ├── config/             variables d'environnement → struct Config validée
│   ├── httpapi/            transport HTTP : serveur généré, handlers, middlewares, problem+json
│   │   └── api.gen.go      généré depuis api/openapi.yaml (jamais édité)
│   ├── store/              SQLite : ouverture, migrations, requêtes ; un fichier par table métier
│   │   └── migrations/     NNNNN_<nom>.sql (goose), embarquées dans le binaire
│   ├── assetfs/            fichiers des images sous DATA_DIR/assets ; feuille, sans HTTP ni base
│   ├── extraction/         téléchargement et lecture des liens (pages, PDF), dossier DATA_DIR/tmp
│   ├── childproc/          lancement et bornes des processus enfants (seul à lancer un sous-processus)
│   ├── imagecopy/          copie d'une image pour l'IA, dans l'enfant `hippo copy-image`
│   ├── schedule/           horaire quotidien à l'heure de Paris (BATCH_SCHEDULE, BACKUP_SCHEDULE)
│   ├── backup/             sauvegarde de la base et des images dans BACKUP_DIR ; ni réseau ni IA
│   ├── freespace/          espace libre d'un système de fichiers et marge commune ; feuille
│   ├── naming/             normalisation des tags et des noms de catégorie ; feuille
│   ├── library/            lecture pour l'API : liste, recherche, détail, synchronisation ; curseurs,
│   │                       jetons de synchronisation et leur expiration ; ni HTTP ni écriture
│   ├── editing/            règles des écritures d'un élément : corrections, lecture, suppression ;
│   │                       ni HTTP ni assetfs
│   ├── review/             lecture et fin d'une revue, règles de la date de revue ; ni HTTP ni IA
│   ├── classification/     gestion des catégories par l'utilisateur : formes, liste, création,
│   │                       modification, suppression, fusion ; ni HTTP, ni assetfs, ni IA
│   ├── analysis/           passe d'analyse : gardes, sélection, requêtes, soumission, réconciliation,
│   │                       suivi des batchs, validation et application des résultats, coût
│   │   ├── anthropic/      client de l'API Anthropic derrière analysis.Analyzer (seul importeur du SDK)
│   │   ├── analysistest/   fausse Analyzer des tests (envois, états de batch, fichiers de résultats)
│   │   ├── prompt/         partie fixe du prompt (prompt.gen.json, généré), embarquée
│   │   └── schema/         schéma classify_item assemblé (généré), embarqué ; validateur compilé au démarrage
│   └── <domaine>/          un package par domaine métier, créé par le change qui l'introduit
└── testdata/               fixtures (pages enregistrées, réponses de l'IA, jeu de test)
```

Les packages de domaine suivent le glossaire et naissent avec leurs stories : `capture` (E2), `extraction` (E2), `analysis` (E3, avec l'interface `Analyzer`), `library` (E4-01, E4-02, E4-09, change `read-api`), `editing` (E4-03 à E4-05, change `edit-and-delete`), `review` (E4-06, change `morning-review`), `classification` (E4-07, change `manage-categories` ; E4-08 l'étend aux types et aux tags), `export` (E4). Un nouveau package de premier niveau sous `internal/` se justifie dans le `design.md` du change.

### Dépendances entre couches

```
cmd/hippo ──► httpapi ──► <domaine> ──► store
                 │             │
                 └──► config   └──► analysis (Analyzer) ◄── analysis/anthropic ──► SDK Anthropic
```

- `httpapi` décode, appelle un domaine, encode. **Aucune règle métier dans un handler.**
- Un domaine ne connaît pas HTTP (pas d'import de `net/http`, sauf `extraction` qui télécharge des pages) ni le code généré.
- `internal/library` n'importe ni `net/http` ni `internal/httpapi` : règle `depguard` `library-knows-no-http` (E4-01). `httpapi` décode la requête, appelle `library` et traduit ses erreurs (`ValidationError`, `ErrBadCursor`, `ErrBadToken` → `400` ; `ErrSyncExpired` → `410 sync-expired` ; `store.ErrNotFound` → `404`). `library` lit par le store et n'écrit jamais ; aucun `Analyzer` ne lui est accessible.
- `internal/editing` porte les règles des écritures d'un élément par son utilisateur : corrections (E4-03), lecture (E4-04), suppression (E4-05). Il n'importe ni `net/http`, ni `internal/httpapi`, ni `internal/assetfs` : règle `depguard` `editing-knows-no-http`. `httpapi` décode, appelle `editing` et traduit ses erreurs (`ValidationError` → `400 about:blank` ; `ErrInvalidTag`, `ErrTooManyTags`, `ErrEmptyNote`, `store.ErrUnknownCategory`, `store.ErrUnknownContentType` → `400` de leur type ; `store.ErrNotFound` → `404`). Pour retirer les fichiers d'un élément supprimé, `editing` déclare l'interface `AssetRemover`, implémentée par `*assetfs.Dir` : `httpapi` la passe à chaque appel d'`editing.Delete`, comme il passe l'image reçue à `capture`.
- `internal/review` lit et termine les revues (E4-06). Il n'importe ni `net/http`, ni `internal/httpapi`, ni `internal/assetfs`, ni `internal/analysis` : règle `depguard` `review-knows-no-http`. Aucun chemin ne mène d'une revue à l'IA (RG-12). Il déclare l'interface du store dont il a besoin ; `httpapi` traduit ses erreurs (`ValidationError` → `400 about:blank`).
- `internal/classification` porte la gestion des catégories par leur utilisateur (E4-07) : les formes, qui n'ont pas besoin de la base ; ce qui lit la base est vérifié par le store, dans la transaction qui écrit. Il n'importe ni `net/http`, ni `internal/httpapi`, ni `internal/assetfs`, ni `internal/analysis` : règle `depguard` `classification-knows-no-http`. À l'inverse, `internal/analysis` ne peut pas l'importer (règle `analysis-manages-no-category`) : l'IA ne renomme, ne déplace, ne fusionne ni ne supprime aucune catégorie (RG-56, [ADR-0009](../adr/0009-ia-propose-utilisateur-dispose.md)). `httpapi` traduit ses erreurs (`ValidationError` → `400 about:blank` ; `store.ErrUnknownCategory`, `store.ErrCategoryTooDeep`, `store.ErrInvalidMergeTarget` → `400` de leur type ; `store.ErrNameTaken`, `store.ErrCategoryNotEmpty` → `409` de leur type ; `store.ErrNotFound` → `404`).
- Ce que deux domaines lisent d'une catégorie ou d'un type de contenu (compteurs, couleur à afficher) vit dans la ligne du `store` (`SyncCategory.DisplayColor`, `DefaultCategoryColor`), jamais dans l'un des domaines : aucun domaine n'importe un autre pour lire une catégorie.
- `store` ne connaît ni HTTP ni les domaines au-dessus de lui.
- Seul `internal/analysis/anthropic` importe `anthropic-sdk-go` ; il implémente l'interface `analysis.Analyzer`, branchée par `cmd/hippo` ([ADR-0005](../adr/0005-haiku-batch.md)). Règle `depguard` `anthropic-only-in-analysis`.
- Seul `internal/naming` importe `golang.org/x/text` (normalisation Unicode, pour retirer les accents des tags et des noms de catégorie, RG-54, RG-58) : règle `depguard` `text-normalisation-only-in-naming` (E3-02 à E3-05). `naming` est une feuille : il n'importe que la librairie standard et `golang.org/x/text/unicode/norm`.
- Seul `internal/imagecopy` importe les décodeurs d'images `golang.org/x/image` et `github.com/gen2brain` (HEIC), exécutés dans le processus enfant qui les borne : règle `depguard` `image-decoding-only-in-imagecopy` (E3-01).
- `internal/backup` ne lit et n'écrit que des fichiers locaux : la règle `depguard` `backup-stays-on-the-nas` lui interdit `net` (et ses sous-paquets), `internal/analysis` (et ses sous-paquets), `internal/extraction`, `internal/httpapi` et `database/sql`. Aucun chemin ne mène d'une sauvegarde au réseau ni à l'IA (RG-12, RG-92) ; SQLite reste dans `store` (`store.Snapshot`). `internal/freespace` est une feuille : il n'importe que la librairie standard.
- Ces règles sont vérifiées par `depguard` dans `backend/.golangci.yml` : une violation casse le lint.
- `assetfs` est une feuille, importée seulement par `httpapi` et `cmd/hippo` (les domaines `capture` et `editing` déclarent l'interface dont ils ont besoin) : elle ne connaît ni HTTP, ni la base, ni aucun autre package Hippo. Des règles `depguard` le vérifient : `assetfs-is-a-leaf` pour ce qu'elle importe, et celles des domaines `capture` (E2-04) et `editing`, qui leur interdisent d'importer `assetfs`.
- Seul `internal/extraction` importe Readability (`codeberg.org/readeck/go-readability/v2`), `golang.org/x/net` (`html`, `html/charset`) et le lecteur de PDF `github.com/ledongthuc/pdf` : règle `depguard` `page-reading-only-in-extraction` (E2-05, étendue par E2-08). Dans le package, le lecteur de PDF n'est appelé que par `pdf.go` et `pdflayout.go`, exécutés dans le processus enfant. Le générateur de PDF de test `internal/extraction/pdftest` n'est importé que par des tests : règle `pdf-generator-only-in-tests`. `capture` ne connaît pas `extraction` : il déclare une interface `Waker` (`Wake()`), branchée par `cmd/hippo`.

## Contrat d'API

- `api/openapi.yaml` fait foi ([ADR-0017](../adr/0017-contrat-openapi.md)) ; on le modifie **avant** le code, puis `make generate`.
- `oapi-codegen` génère l'interface stricte du serveur (`StrictServerInterface`) et le routage `net/http` ([ADR-0031](../adr/0031-generation-depuis-les-contrats.md)). Le handler implémente cette interface : une route oubliée ou un type faux ne compile pas.
- JSON en `snake_case`, dates ISO 8601 UTC (`time.Time` en UTC). Identifiants ([ADR-0035](../adr/0035-contrat-identifiants-et-synchronisation.md)) : ULID (`TEXT`) pour les éléments, les images et les batchs ; entiers pour les catégories et les tags ; clé (`key`) pour les types de contenu.
- **Nullabilité** : un scalaire nullable s'écrit `type: [T, "null"]` sur la propriété, une référence nullable `anyOf: [{$ref: …}, {type: "null"}]` ; la fiche est facultative plutôt que nullable. Jamais de schéma nullable nommé (oapi-codegen le rend non nullable), jamais `type: [object, "null"]` avec un `oneOf`. Dans un corps `PATCH`, un champ absent ne change rien et un `null` explicite efface (types `nullable.Nullable[T]`).
- **Corps JSON strict** : le décodeur généré (`encoding/json` par défaut) ignore les membres inconnus et les données après la valeur, accepte un nom de membre dans une autre casse, garde le dernier de deux membres de même nom, et ne vérifie ni `pattern` ni `enum`. Chaque opération implémentée inscrit donc son corps JSON dans le registre du middleware de corps strict de `httpapi` : membre non déclaré (un nom dans une autre casse en est un), membre répété ou données après la valeur → `400 about:blank`. Les noms déclarés se lisent dans les étiquettes `json` du type généré : un corps à champ anonyme (aplati par `encoding/json`) n'est pas géré, et un test le refuse. Ce middleware borne aussi tout corps `application/json` à 1 Mio (`413 about:blank`). Un second middleware de `httpapi`, `boundTransfers`, borne le corps `multipart/form-data` de `POST /api/items` à 21 Mio et pose par `http.ResponseController` les délais propres à une route, au lieu des 60 s globales du serveur : 5 minutes de lecture et d'écriture pour ce multipart (la réponse part après l'envoi), 5 minutes d'écriture pour `GET /api/assets/{asset_id}`. Les `pattern` et `enum` (`Ulid`, `CaptureSource`…) sont vérifiés dans le domaine.
- Les erreurs métier ont un type stable du catalogue de `api/openapi.yaml` ; une opération déclarée mais pas encore implémentée répond `501 not-implemented` (stub embarqué par `handlers`, remplacé par la story qui l'implémente).
- Pagination par curseur : paramètres `cursor` et `limit`, réponse `{ "items": [...], "next_cursor": "…" | null }`. Le curseur est opaque pour le client. Seule exception : la revue (`GET /api/review`), répondue en une fois ([spec](../spec-v1.md#revue)).

## Erreurs

- Toujours enveloppées avec le contexte : `fmt.Errorf("open database %s: %w", path, err)`. Jamais avalées (`_ = err` interdit hors `Close` en sortie de fonction de lecture, et commenté).
- Les domaines exposent des erreurs sentinelles ou typées (`ErrNotFound`, `ValidationError{Field, Reason}`), testées avec `errors.Is` / `errors.As`.
- `httpapi` traduit chaque erreur en **problem+json** (RFC 9457) : `type`, `title`, `status`, `detail`. Les erreurs métier ont un `type` stable `urn:hippo:problem:<slug>` (ex. `urn:hippo:problem:budget-exceeded`), que l'appli peut reconnaître ; les erreurs HTTP génériques ont `about:blank`. Le `detail` est affichable tel quel (en français).
- Une erreur inattendue → `500` avec un `detail` générique ; la cause va dans les logs, jamais dans la réponse.
- `panic` seulement pour une erreur de programmation au démarrage ; `log.Fatal` seulement dans `main`.

## Logs

- `log/slog`, handler JSON sur la sortie standard, niveau par `LOG_LEVEL` (`debug`, `info`, `warn`, `error`).
- Le logger est passé explicitement (champ de struct), pas de logger global hors `main`.
- Une ligne par requête HTTP : méthode, motif de route, statut, durée, identifiant de requête.
- **Jamais dans un log** : un token ou une clé, l'en-tête `Authorization`, un corps de requête ou de réponse, la chaîne de requête de recherche (`q`), un jeton de synchronisation ou un curseur (de liste ou de synchronisation), le contenu d'un élément (titre, note, fiche, contenu extrait), une URL capturée. On logue des identifiants (`item_id`), des compteurs et des durées.
- La ligne de requête logue le motif de la route, jamais la chaîne de requête. Une erreur de `library` ou du store ne contient donc jamais `q`, un jeton ni un curseur : la ligne `handler failed` logue `err.Error()`. Un échec de la recherche est enveloppé par le store en `search items: sqlite error <code>`, sans le message du driver, qui peut citer l'expression FTS5. Les erreurs de jeton, de curseur et de validation deviennent des réponses `400` ou `410`, sans log, et leur `detail` ne cite pas la valeur reçue.

## Stockage SQLite

- Driver `modernc.org/sqlite` (sans CGO), mode WAL, `foreign_keys` activé, `busy_timeout` de 5 s, transactions d'écriture en `BEGIN IMMEDIATE` ([ADR-0004](../adr/0004-sqlite.md)).
- **`modernc.org/libc` reste à la version qu'exige le `go.mod` du driver** : `modernc.org/sqlite` est du C traduit en Go, construit contre cette version précise ([ticket 177](https://gitlab.com/cznic/sqlite/-/issues/177) du driver). Un autre module peut la faire monter sans que rien ne casse à la compilation ; `TestLibcMatchesTheSQLiteDriver` échoue alors. On retient le module responsable (au 2026-12-02 : `github.com/pressly/goose/v3` reste en 3.29.0, ses versions 3.30 exigeant `libc` 1.80.2, et `modernc.org/sqlite` 1.63.0 la 1.80.1) jusqu'à ce qu'une version du driver exige la même. Une règle `ignore` de [`.github/dependabot.yml`](../../.github/dependabot.yml) écarte les montées mineures de `goose` (une majeure change le chemin du module, donc n'arrive pas par Dependabot) pour que sa PR ne revienne pas chaque lundi ; elle se retire quand une version du driver exige la `libc` que la dernière `goose` exige. Rien ne le signale seul : à chaque PR du groupe Go, l'agent compare la `libc` du `go.mod` du driver proposé à celle de la dernière `goose` (`go mod download -json github.com/pressly/goose/v3@latest`), et retire la règle quand elles concordent, car les correctifs des `goose` 3.30 et suivantes n'arrivent plus sinon. Si une autre dépendance fait monter `libc` et casse le test, l'agent remet sur la branche de la PR les versions retenues (`go get <module>@<version retenue> modernc.org/libc@<version du driver>`, puis `go mod tidy`).
- **Chaque requête sur une table métier filtre par `user_id`** (RG-90, [ADR-0022](../adr/0022-preparation-multi-utilisateur.md)). Le `user_id` vient du contexte authentifié (`httpapi` → paramètre explicite des fonctions du domaine et du store), jamais d'un champ de la requête. **Exception de maintenance** (change `edit-and-delete`) : `store.PurgeTombstones` et `store.AssetPaths` lisent tous les utilisateurs, comme les migrations et le remplissage de `name_key`. Elles ne lisent aucun contenu, ne répondent à aucun client et ne sont appelées que par `cmd/hippo` (démarrage, sauvegarde de nuit) ; leur commentaire le dit. Toute autre exception passe par la relecture.
- Tables déclarées `STRICT` : SQLite refuse une valeur du mauvais type au lieu de la convertir en silence.
- Requêtes paramétrées (`?`) uniquement ; aucune concaténation de valeur. L'expression de recherche aussi (`items_fts MATCH ?`) : seul le store écrit la syntaxe FTS5, chaque mot de `q` entre guillemets suivi de `*` ([spec](../spec-v1.md#lecture-recherche-et-synchronisation)).
- **Lectures en transaction lecture seule** : chaque page de liste, de recherche ou de synchronisation et chaque détail se lisent dans un `BeginTx(ctx, &sql.TxOptions{ReadOnly: true})`. Le driver ouvre alors un `begin` différé, sans le verrou d'écriture qu'impose `_txlock=immediate` à toute autre transaction : la lecture ne retarde jamais une écriture, et voit un seul instantané WAL pour toutes ses requêtes. Une page se charge en une requête par table (éléments, puis leurs images et leurs tags par `IN (…)`, 100 ids au plus), jamais une requête par élément.
- `defer rows.Close()` et vérification de `rows.Err()`.
- Les tables synchronisées (éléments, catégories, types de contenu, tags) portent `updated_at` et la séquence de modification `change_seq`, incrémentée à chaque écriture, qui ordonne la synchronisation ; les suppressions laissent une marque `deleted_at`, sans contenu, pendant 30 jours ([ADR-0018](../adr/0018-lecture-hors-ligne.md), [ADR-0035](../adr/0035-contrat-identifiants-et-synchronisation.md)).
- **La séquence n'avance que par la fonction dédiée du store** (`internal/store/sequence.go`), appelée dans la transaction de l'écriture : elle incrémente l'unique ligne de `sync_sequence` et renvoie la nouvelle valeur. Toute écriture d'une ligne synchronisée passe par elle ; aucun trigger ne la touche, pas de `MAX(change_seq) + 1`. C'est ce qui garantit l'invariant de l'écrivain unique dont dépend la synchronisation ([spec](../spec-v1.md#lecture-recherche-et-synchronisation)). Seule exception : une migration, qui n'est que du SQL ([ADR-0032](../adr/0032-migrations-goose.md)). `00006_analysis.sql` avance `sync_sequence` en SQL d'une valeur par type de contenu qu'elle insère, et son en-tête le dit. Les helpers de test de `storetest`, qui écrivent par SQL des états qu'aucune fonction du store n'écrit encore, font de même. Une table non synchronisée (par exemple `capture_ids`) n'a pas de `change_seq` : ses écritures n'avancent pas la séquence.
- **La séquence d'un élément suit ce que répond son `Item`** (change `edit-and-delete`, design D11b) : l'appli garde chaque élément tel que sa dernière synchronisation l'a répondu. Toute écriture qui change ce que répond un `Item` (tags, catégorie, type de contenu, images, état de lecture) avance le `change_seq` de l'élément lui-même dans la même transaction, même si elle écrit surtout une autre table (`item_tags`, `assets`). La fusion d'une catégorie le fait pour chaque élément déplacé (E4-07, `store.MergeCategory`) ; déplacer une catégorie n'écrit aucun élément, puisque son `category_id` ne change pas. Les fusions de types et de tags (E4-08, RG-72, RG-74) le feront. Un renommage de tag ne l'avance pas : `tag_ids` ne change pas.
- **Purge et horizon** ([spec](../spec-v1.md#supprimer-un-élément)) : `PurgeTombstones` supprime les marques de suppression de plus de `store.TombstoneRetention` (30 jours) ; chaque étape est un seul `DELETE … RETURNING change_seq` gardé par `NOT EXISTS`, pour qu'une marque encore référencée soit gardée au lieu de casser une clé étrangère (la cible d'une catégorie fusionnée comprise ; l'étape des catégories est rejouée jusqu'à ne plus rien supprimer). Elle n'avance pas la séquence ; elle relève `sync_sequence.purged_through` par `raisePurgeHorizon` (`sequence.go`, à côté de `nextChangeSeq`), qui ne le baisse jamais. `ReadSync` lit `value` et `purged_through` dans la première requête de sa transaction en lecture seule ; `library` compare la borne du jeton et du curseur à cet horizon après la lecture de la page, jamais à un horizon lu avant.
- **Catégorie supprimée ou fusionnée** (E4-07, change `manage-categories`, design D2, D7, D8) : sa marque n'a pas de contenu (`name` et `name_key` vides ; `name_key` jamais nul, sinon `fillCategoryKeys` la reprendrait à chaque démarrage ; ni description, ni raison, ni couleur). `merged_into_id` est écrit une seule fois, par la fusion, vers une catégorie lue vivante **pour le même utilisateur** dans la transaction : `ALTER TABLE` ne permet pas la clé étrangère composite, c'est le store qui tient RG-90. Une redirection se suit par `finalTarget` seulement, qui filtre **chaque saut** par `user_id`.
- **Pas de `secure_delete`** (décidé avec Ghislain le 2 décembre 2026, change `edit-and-delete`) : SQLite libère les pages d'un contenu supprimé sans les effacer, et l'index de recherche garde des mots jusqu'à la fusion de ses segments (la purge lance `optimize`). Ces restes ne se lisent qu'avec un accès aux fichiers du NAS, où les sauvegardes gardent déjà l'élément supprimé 14 jours (RG-98) : la suppression reste définitive au sens de RG-79.
- **La date d'analyse croît strictement par utilisateur** (change `morning-review`, design D3) : `store.writeAnalysis` est le seul écrivain de `items.analyzed_at`, par `nextAnalysisDate`, dans sa transaction. Aucune autre écriture ne pose ni n'efface cette date, pas même une suppression ou « Relancer » : la revue compare des dates, et une date écrite ailleurs lui ferait manquer un élément ([spec](../spec-v1.md#écriture-dune-réponse-valide)). La synchronisation reste ordonnée par `change_seq`, jamais par une date ([ADR-0035](../adr/0035-contrat-identifiants-et-synchronisation.md)).
- **`settings` n'est pas synchronisée** (E4-06) : une écriture n'avance pas la séquence. La date de revue y est écrite par `store.UpdateLastReview` seulement, et lue par `lastReviewAt` dans la transaction de l'appelant.
- `change_seq` est `NOT NULL` **sans défaut** : une insertion qui oublie la séquence échoue au lieu d'écrire une valeur fausse.
- **Les triggers de l'index de recherche sont les seuls triggers du schéma** (`00008_reading.sql`, [modèle](../spec-v1.md#modèle-de-données)). Ils tiennent `items_fts` à jour dans la transaction de chaque écriture, ne lisent ni n'écrivent `sync_sequence` ni `change_seq` (l'index n'est pas synchronisé), et un test du store le prouve. Seuls des tests posent d'autres triggers, sur leur base temporaire (`storetest.RefuseItemWrites`, `RefuseBatchWrites`, `RefuseSettingWrites`, `RefuseItemPurge`).

### Migrations

- Fichiers SQL `internal/store/migrations/NNNNN_<nom_snake_case>.sql`, annotés `-- +goose Up`, appliqués au démarrage par goose utilisé comme librairie ([ADR-0032](../adr/0032-migrations-goose.md)).
- **Une migration appliquée n'est jamais modifiée, supprimée ni renommée** : on en ajoute une. La CI le vérifie.
- Pas de migration descendante : un retour arrière passe par la restauration d'une sauvegarde ([ADR-0039](../adr/0039-sauvegardes-sur-le-nas.md), [runbook NAS](../runbook-nas.md#8-revenir-en-arrière)).

## Fichiers des images

Les images sont sur le disque, sous `DATA_DIR/assets`, référencées par la table `assets` ([ADR-0004](../adr/0004-sqlite.md), modèle dans la [spec](../spec-v1.md#modèle-de-données)). Seul `internal/assetfs` y touche.

- **Un fichier est écrit et renommé avant la transaction**, jamais après la validation : fichier temporaire `.tmp-<aléatoire>` dans `DATA_DIR/assets` (même système de fichiers que la destination), `fsync`, renommage en `<user_id>/<asset_id>.<ext>`, `fsync` du dossier. Une ligne ne pointe donc jamais vers un fichier absent.
- **Il est supprimé sur tout chemin d'échec** : vérification refusée après l'écriture, capture rejouée, erreur, transaction qui n'aboutit pas. Seul un nouvel élément validé garde son fichier.
- **À la suppression d'un élément, la transaction d'abord, les fichiers ensuite** (change `edit-and-delete`, choix de Ghislain au cadrage du 2 décembre 2026) : `store.DeleteItem` supprime les lignes `assets` et renvoie leurs chemins ; `editing.Delete` retire les fichiers après la validation, par `assetfs.Dir.Remove` (`os.Root` ; un fichier absent n'est pas une erreur). Un crash ou un échec entre les deux laisse un fichier sans ligne, jamais une ligne sans fichier. Un fichier non retiré est logué (`delete item: file not removed`) ; la réponse reste `204`.
- **Un fichier orphelin est retiré au démarrage** : laissé par un crash entre le renommage et la validation d'une capture, ou par une suppression qui n'a pas pu le retirer. Au démarrage, `cmd/hippo` crée `DATA_DIR/assets`, supprime les fichiers `.tmp-*`, puis, après la purge et avant que le serveur écoute, `removeOrphanImages` retire les fichiers qu'aucune ligne `assets` ne référence (`store.AssetPaths`). Gardes :
  - seulement au démarrage : un fichier renommé par une capture dont la transaction n'est pas encore validée n'est jamais vu ;
  - seulement les fichiers nommés comme une image (`assetfs.Dir.AssetFiles`) : fichiers ordinaires `<ULID>.<jpg|png|heic|webp>` d'un dossier d'utilisateur nommé comme un ULID. Le reste (`.DS_Store`, `@eaDir/`, liens symboliques, dossiers, fichiers inconnus) est laissé tel quel ;
  - une base sans aucune image alors que de tels fichiers existent ne retire rien : avertissement `orphan scan skipped` (`reason`, `files`). Une base neuve ou la mauvaise base ne vide jamais le dossier ; un fichier non retiré quand la seule image de la base a été supprimée attend donc qu'une autre image existe ;
  - aucun échec n'arrête le démarrage. Logs, des nombres seulement : `removed orphan images` en info (`count`) ; `orphan images not removed` en avertissement (`count`, `error`, qui ne nomme aucun fichier), retenté au démarrage suivant ; `orphan scan failed` en erreur (`error`), rien n'est retiré.
- Droits : fichiers `0640`, dossiers `0750`.
- Le chemin est construit à partir d'identifiants du serveur uniquement, jamais d'une valeur de la requête ; la lecture passe par `os.Root` sur `DATA_DIR/assets`.
- Le nom et le type déclarés par le client ne sont ni stockés ni logués.

## HTTP sortant

Seul `internal/extraction` contacte des sites (E2-05). Le comportement est dans la [spec](../spec-v1.md#extraction-dun-élément) ; ces règles fixent le code et se vérifient en relecture.

- **Un client propre.** Jamais `http.DefaultClient`, `http.Get` ni `readability.FromURL` (transport par défaut, sans contexte ni limite).
- **Politique d'adresses (RG-27)** dans `net.Dialer.Control` : chaque adresse réellement appelée est vérifiée, redirections et changement de résolution DNS compris. La politique est une `func(netip.AddrPort) bool` passée au worker : `PublicAddress` en production ; les tests passent la leur, qui accepte aussi `127.0.0.1` pour `httptest`.
- **Pas de proxy** : `Transport.Proxy = nil`, les variables `HTTP_PROXY` ne sont pas lues.
- **Limites** : un seul délai de 15 s pour tout le téléchargement, PDF compris, par le contexte de la requête ; `TLSHandshakeTimeout` ; `MaxResponseHeaderBytes` de 64 Kio ; 10 redirections au plus, `http` et `https` seulement ; corps lu par `io.LimitReader` sur le flux décompressé : 2 Mio pour une page HTML, 50 Mio (`MaxPDFSize`) pour un PDF ; un PDF annoncé plus gros par son `Content-Length` n'est pas lu du tout. La page ou le PDF est lu dans un processus enfant borné en mémoire et en temps (ci-dessous). Pas d'`Accept-Encoding` manuel, pour garder la décompression gzip de Go.
- **Format décidé avant de lire le corps** : les 512 premiers octets sont lus d'avance (`bufio.Reader` de 4 Kio). Un PDF est une réponse de type `application/pdf` ou dont le corps commence par `%PDF-`, quel que soit son type déclaré ; sinon une page HTML (type HTML ou absent) est lue en mémoire, et tout autre type n'est pas lu au-delà de ces octets. Le format est décidé aussi quand le corps cale avant 512 octets, d'après le type et ce qui est arrivé. Un PDF est copié par `io.Copy` dans un fichier temporaire sans nom (ci-dessous), jamais en mémoire : la mémoire du service ne grandit pas avec le PDF. Une erreur d'écriture du fichier (disque plein) est distinguée d'une erreur de lecture du réseau : la première laisse l'élément en file (`storage_unavailable`), la seconde est celle du site.
- **En-tête `Accept`** : `text/html,application/xhtml+xml,application/pdf;q=0.9`, pour qu'un site qui négocie le type serve un lien PDF au lieu de `406`, tout en préférant le HTML quand il a les deux.
- **Pas de cookie persistant** : un stock éphémère par élément. Les identifiants de l'URL (`user:mot-de-passe@`) sont retirés avant la requête, sinon `net/http` les enverrait en Basic Auth.
- **Jamais dans un log ni en base** : l'URL, l'hôte ou l'erreur de téléchargement (`*url.Error` affiche l'URL). Une ligne par extraction : `item_id`, mode, classe de raison (`ok`, `timeout`, `status`, `blocked`… ; liste dans le [glossaire](../glossary.md)), `format` (`pdf`) pour un PDF, statut HTTP, durée ; `last_error` reste nul. Pour un PDF, jamais non plus le nom de son fichier, le chemin du fichier temporaire ni une erreur de la librairie PDF.
- **Processus enfant** : la page est lue par `hippo extract-page`, lancé par `childproc` ([Processus enfants](#processus-enfants)), sortie bornée à 2 Mio.
- **PDF dans l'enfant** : la requête porte `format: pdf` et `deadline_ms` ; le PDF n'est pas sur l'entrée standard mais sur le **descripteur 3** (`exec.Cmd.ExtraFiles`), ouvert en lecture seule, le seul que l'enfant hérite (Go ouvre les autres en close-on-exec). Aucun chemin ne traverse la frontière du processus. L'enfant lit le PDF dans une goroutine et répond à `deadline_ms` (80 % de `ReadTimeout`) avec ce qu'il a lu ; il ne recopie jamais un message d'erreur de la librairie PDF (il cite des octets du fichier) : il le traduit en raison (`encrypted`, `damaged`…). Le parent n'accepte ces raisons que pour `format: pdf`.
- **Arrêt** : le worker a son propre contexte, annulé par `cmd/hippo`, qui attend sa fin avant de fermer la base. Les écritures après un téléchargement passent par `context.WithoutCancel`, bornées à 10 s.

**Client Anthropic** (`internal/analysis/anthropic`, E3-01, étendu par E3-02 et E3-06) : seul autre client HTTP sortant. Transport propre (jamais `http.DefaultClient`), pas de proxy, aucune redirection suivie, `x-api-key` posé par le client, aucune variable d'environnement lue par le SDK (`option.WithoutEnvironmentDefaults`). Une création de batch et un appel direct ne sont jamais retentés ; l'état d'un batch et ses résultats, des lectures, gardent les nouvelles tentatives par défaut du SDK.

- **Appel direct** (`Message`, analyse immédiate, E3-06) : **jamais retenté**, puisqu'un second envoi serait une seconde facture. Le corps est envoyé brut par `Post` vers `v1/messages`, avec `option.WithMaxRetries(0)` et sans `GetBody` (le SDK retente sinon 2 fois, y compris sans réponse). Un test le prouve : une seule requête reçue après un `500` et après une connexion fermée sans réponse. `Messages.New` du SDK n'est pas utilisé.
- La réponse est lue brute, **4 Mio au plus** (`MaxResultLine`, la borne d'une ligne de résultats) ; au-delà, ou si ce n'est pas un message JSON, elle est illisible (`analysis.ErrUnreadableAnswer`). Le message est décodé par le même code qu'une ligne de résultats.
- L'appel est borné à **3 minutes** par la passe (`analysis.DirectCallTimeout`), sous le délai d'attente des en-têtes du transport (5 minutes), qu'une réponse non diffusée attend en entier.
- Un statut 4xx donne `*analysis.RejectedError`, un 5xx `*analysis.ServerError`, avec le statut et le type d'erreur seulement. La classification vit dans `internal/analysis`, où est la règle : **seul un `400 invalid_request_error` hors facturation compte une tentative**. Un tel 400 dont le message parle de crédit, de limite de dépense ou de facturation (`RejectedError.Billing`, seule lecture du message de l'API, jamais gardé ni logué) répond `503` sans tentative ; tout autre refus, une erreur du service, l'absence de réponse ou une réponse illisible ne changent rien à l'élément ([spec, analyse immédiate](../spec-v1.md#analyse-immédiate)).

- **Résultats lus par le lecteur de Hippo** (`anthropic.ResultReader`), jamais par `ResultsStreaming` du SDK, qui s'arrête à la première ligne qu'il ne décode pas. Le corps est demandé brut (`Accept: application/x-jsonl`) et lu par un `bufio.Reader` de 64 Kio, **4 Mio par ligne au plus** (`MaxResultLine`) ; au-delà, le reste de la ligne est sauté et la ligne est illisible. Seuls les champs utiles sont décodés, dans des types de Hippo (`analysis.Result`) : le package `analysis` ne voit jamais un type du SDK.
- Un 404, ou un batch archivé, est `analysis.ErrResultsUnavailable`, y compris quand le corps d'erreur n'est pas le JSON de l'API (le statut de la réponse brute est relu).
- **Le message d'erreur de l'API n'est jamais gardé**, ni en log ni en base : il peut citer la requête. Seuls le statut HTTP et le type d'erreur sont gardés, le type passé par `anthropic.ErrorTypeClass` (gardé s'il est de la forme `[a-z_]`, 64 caractères au plus, `other` sinon). Une erreur de lecture du corps est réduite à sa classe (arrêt, délai, coupure), car une erreur de transport affiche l'URL.
- Ni l'erreur du SDK ni celle du transport n'atteignent un log. Comportement : [spec, envoi](../spec-v1.md#envoi-du-batch-de-la-nuit), [spec, suivi](../spec-v1.md#suivi-du-batch-et-résultats) et [spec, analyse immédiate](../spec-v1.md#analyse-immédiate).

## Processus enfants

Le travail qui peut exploser en mémoire tourne dans un processus enfant du même binaire : `hippo extract-page` (une page ou un PDF, `internal/extraction`) et `hippo copy-image` (la copie d'une image pour l'IA, `internal/imagecopy`). `cmd/hippo` aiguille ces deux sous-commandes avant de lire la configuration.

- **Seul `internal/childproc` lance un sous-processus** (exclusion `gosec` G204 ciblée sur `childproc.go` dans `.golangci.yml`). Côté parent, `childproc.Run` : environnement explicite (`childproc.Env()`, `GOMAXPROCS=2` seulement, jamais celui du service, qui porte les secrets), stderr ignoré (un message de panique peut citer le contenu), sortie bornée (`CappedBuffer`), délai, `Pdeathsig` sous Linux (l'enfant meurt avec le parent), descripteurs passés par `ExtraFiles`. Chaque issue enveloppe une seule erreur sentinelle : `ErrStopped` (contexte du parent fini), `ErrTimeout`, `ErrUnavailable` (lancement impossible), `ErrMemory` (sortie 86), `ErrFailed` (tout le reste). Les appelants les traduisent par `errors.Is`.
- Côté enfant, `childproc.Guard(hard, soft)` pose la limite souple (`debug.SetMemoryLimit`) et surveille la mémoire chaque milliseconde ; `childproc.GuardEvery(hard, soft, interval)` fixe un autre intervalle : 10 ms pour `copy-image` ([spec V1, « Copie de l'image »](../spec-v1.md#copie-de-limage)) ; au-delà de `hard`, sortie 86 (`ExitMemory`).
- L'enfant ne lit pas la configuration, n'ouvre pas la base et n'écrit pas de log. Aucun chemin ne traverse la frontière : les fichiers passent comme descripteurs (3, et 4 pour la copie de l'image).
- Bornes de mémoire, de temps et de sortie de chaque enfant : dans la spec, [extraction](../spec-v1.md#extraction-dun-élément) (« Limites ») et [copie de l'image](../spec-v1.md#copie-de-limage).

## Dossier temporaire

Les fichiers de passage sont dans `DATA_DIR/tmp`, géré par `internal/extraction` (`tempfile.go`), jamais dans `os.TempDir()` : `/tmp` du conteneur est la couche de l'image ou un tmpfs compté dans sa mémoire de 384 Mo ([ADR-0019](../adr/0019-deploiement-docker-nas.md), [ADR-0038](../adr/0038-limite-memoire-384-mo.md)). Il reçoit le PDF téléchargé (extraction) et, pendant la passe d'analyse, le fichier des segments, le corps du batch et la copie d'une image : tous **sans nom**.

- `cmd/hippo` l'ouvre au démarrage par `extraction.OpenTempDir` : créé en `0700`, accès par `os.Root`, **tout fichier régulier qui y reste est supprimé** (nombre logué), puis une sonde vérifie qu'on peut y écrire : le service échoue au démarrage plutôt qu'au premier PDF.
- Avant chaque PDF, l'espace libre du volume est lu par `freespace.Available` (`internal/freespace`, `syscall.Statfs`, un fichier `freespace_*.go` par système : Linux et macOS ; ailleurs il est inconnu et seule l'écriture échoue) : il faut la taille annoncée du PDF, ou 50 Mio quand elle est inconnue, plus une marge de 64 Mio (`freespace.Margin`, la même que celle des sauvegardes) laissée à la base, à son WAL et aux images ; sinon rien n'est écrit et l'élément reste en file (`storage_unavailable`).
- `(*TempDir).NewFile()` rend la paire de descripteurs : l'un en lecture-écriture, l'autre en lecture seule. Le fichier `.pdf-<aléatoire>` (préfixe gardé pour tous, le nom ne vit qu'un instant) est créé en `0600` (`O_EXCL`), rouvert en lecture seule, puis **son nom est supprimé avant le retour**, donc avant toute donnée. `analysis` le consomme par une interface d'une méthode.
- Par PDF : le fichier est créé ainsi avant le téléchargement. Les données vivent tant qu'un descripteur est ouvert (le service écrit, l'enfant lit) et disparaissent avec le dernier, crash compris. Seul l'instant entre la création et la suppression du nom peut laisser un fichier : le balayage du démarrage le supprime.
- Le worker ferme les deux descripteurs sur tous les chemins (lu, repli, laissé en file, arrêt) ; la passe d'analyse ferme les siens quand l'envoi revient. Un disque plein pendant la passe arrête la passe de l'utilisateur sans rien soumettre (`storage_unavailable`) ; l'espace libre n'est vérifié d'avance que pour un PDF. Les sauvegardes ([ci-dessous](#sauvegardes)) ne voient jamais un fichier sans nom, et ne lisent jamais `DATA_DIR/tmp`.
- Les erreurs du dossier ne nomment aucun fichier (comme `assetfs`) ; ni le chemin ni le nom n'atteignent un log.

## Sauvegardes

La sauvegarde copie la base et les images dans `BACKUP_DIR`, sur le NAS seulement ([RG-98](../metier.md#données-et-multi-utilisateur), [ADR-0039](../adr/0039-sauvegardes-sur-le-nas.md)). Comportement : spec OpenSpec `backup` ; procédures : [runbook NAS](../runbook-nas.md#9-sauvegardes).

- **Un seul chemin de code** : `backup.Run`, appelé la nuit par le service (`startBackup` dans `cmd/hippo`, à `BACKUP_SCHEDULE`) et à la demande par la sous-commande `hippo backup`, lancée dans le conteneur en marche (`docker compose exec`, jamais `run`). `hippo backup` n'est pas un processus enfant : elle lit la configuration du service, pose une limite souple de 32 Mio sur son tas Go ([ADR-0038](../adr/0038-limite-memoire-384-mo.md)), écrit sa ligne de log sur sa sortie standard et ne sort à 0 que si une sauvegarde complète existe.
- **Copie de la base en lecture seule** : `store.Snapshot` ouvre sa propre connexion `mode=ro`, sans migrations ni correction de démarrage, et fait `VACUUM INTO`. Le chemin de sauvegarde n'ouvre jamais la base par `store.Open` : il n'écrit jamais dans la base vivante.
- **La copie reçoit une nouvelle époque** (E4-09, change `read-api`) : entre `VACUUM INTO` et la synchronisation du fichier, `stampEpoch` ouvre la **copie** sur sa propre connexion (`mode=rw`, qui ne crée jamais de fichier ; ni `store.Open`, ni migration, ni WAL) et, si elle a la table `database_epoch`, y écrit une nouvelle valeur tirée de `crypto/rand`. Une copie sans la table (base en retard sur le binaire) reste sans époque : la migration lui en donnera une au démarrage. Le manifeste mesure la copie après cette écriture. Une sauvegarde restaurée refuse ainsi les jetons de la base vivante, et l'appli resynchronise tout (RG-98). Une erreur de `stampEpoch` ne nomme aucun fichier et fait échouer la sauvegarde.
- **Jamais de nettoyage du dossier de données** : ni balayage des `.tmp-*` des images, ni de `DATA_DIR/tmp` (ils appartiennent au service en marche). Les `.tmp-*` ne sont pas copiés ; les liens symboliques ne sont jamais suivis. `backup.Options` reçoit le chemin de la base et celui des images, jamais `DATA_DIR`.
- **Liens en dur entre sauvegardes seulement** : une image inchangée depuis la sauvegarde précédente y est liée ; sinon, ou si le lien échoue, elle est copiée par un tampon, sans la copie du noyau (`copy_file_range`) que `io.Copy` choisit entre deux `*os.File` et qui, sous Btrfs, pourrait partager ses blocs avec l'image vivante. Jamais de lien vers une image du dossier de données.
- **Complète ou absente** : verrou `flock` sur `.lock` du dossier des sauvegardes, écriture dans un dossier partiel `.partial-<nom>`, synchronisation, puis renommage ; espace libre vérifié avant d'écrire ; la conservation ne touche que des dossiers au format d'un nom de sauvegarde.
- **Purge avant la sauvegarde de nuit** (change `edit-and-delete`) : `startBackup` appelle `backupOptions.BeforeRun`, la purge des marques de suppression, juste avant chaque sauvegarde de nuit, pour que la copie ne garde pas ce que la purge retire ; son échec est logué et n'arrête pas la sauvegarde. `hippo backup` ne purge pas.
- **Élément supprimé pendant une sauvegarde** : la base est copiée avant les images. Une suppression entre les deux donne une sauvegarde dont la base garde l'élément vivant, sans son image (compté dans `images_gone`). Risque accepté au design du change `edit-and-delete` (2 décembre 2026).
- **Erreurs sans chemin** (comme `assetfs`) ; une ligne de log `backup` par sauvegarde, avec des compteurs, jamais un nom d'image ni un contenu d'élément.
- **Au démarrage**, `backup.CheckDir` vérifie que `BACKUP_DIR` existe, qu'on peut y écrire (un fichier sonde `.probe-*` créé en `O_EXCL` puis supprimé : un `.lock` déjà présent ne prouve pas que le dossier est encore inscriptible) et qu'on peut y ouvrir `.lock` ; il ne crée jamais le dossier : le service refuse de démarrer plutôt que de tourner sans sauvegardes.

## Configuration

- Uniquement par variables d'environnement, lues une fois dans `config.Load`, qui reçoit une fonction `getenv` (testable) et renvoie une erreur claire pour toute valeur manquante ou invalide. Le binaire refuse de démarrer sur une configuration invalide.
- La liste des variables et leur rôle est dans `infra/.env.example` ; toute nouvelle variable y est documentée dans le même commit.
- `BATCH_SCHEDULE` est lu par `schedule.ParseDaily` dans `config.Load` (`Config.BatchSchedule` est un `schedule.Daily`) : seule la forme quotidienne `M H * * *` passe, toute autre arrête le démarrage avec une erreur qui nomme la variable. `BACKUP_SCHEDULE` est lu de la même façon (`Config.BackupSchedule`, erreur qui nomme `BACKUP_SCHEDULE`). `ANTHROPIC_API_KEY` reste facultative : sans elle, la passe n'envoie rien.
- `DATA_DIR` et `BACKUP_DIR` sont fixées par l'image (`/data`, `/backups`) et par `make dev` (`../data/dev`, `../data/dev-backups`), jamais dans `infra/.env`. `config.Load` refuse un `BACKUP_DIR` égal à `DATA_DIR`, à l'intérieur ou autour de lui (comparaison lexicale des chemins absolus nettoyés) : une sauvegarde dans les données se copierait elle-même.
- Aucune heure du domaine ne suit `time.Local` : on passe `capture.LoadParis()` (fuseau embarqué). `TZ` ne règle que l'horodatage des logs.

## Style Go

- `gofumpt` + `goimports` (appliqués par le hook après édition, vérifiés par golangci-lint).
- Identifiants et commentaires en anglais, noms tirés du glossaire (`Item`, `Fiche`, `Category`, `ContentType`, `ReadStatus`). « fiche » reste `fiche`.
- `context.Context` en premier paramètre de toute fonction qui fait des entrées-sorties.
- Constructeurs `NewX(...)` qui reçoivent leurs dépendances ; pas de variable globale mutable, pas d'`init()` qui fait des entrées-sorties.
- Les interfaces sont déclarées par celui qui les consomme, petites (une à trois méthodes).
- Commentaire de documentation sur tout identifiant exporté ; un commentaire dans le code explique **pourquoi**, pas quoi.
- `misspell` (golangci-lint) lit les commentaires et les chaînes en anglais : un mot français du domaine ou d'un titre de scénario qu'il prend pour une faute est ajouté à `ignore-rules` dans `backend/.golangci.yml`, avec la raison en commentaire, plutôt que reformulé.
- Tests à côté du code (`x_test.go`), voir [testing.md](testing.md).

## Code généré

| Fichier | Source | Commande |
| --- | --- | --- |
| `internal/analysis/schema/classify-item.bundled.json` | `docs/prompt/schemas/` | `make generate` (schemabundle) |
| `internal/analysis/prompt/prompt.gen.json` (partie fixe et `prompt_version`, embarqués par `analysis/prompt`) | `docs/prompt/system-prompt.md` | `make generate` (schemabundle `-prompt`) |
| `api/fiches.gen.json` (composants OpenAPI des fiches) | `docs/prompt/schemas/fiches/` | `make generate` (schemabundle) |
| `api/openapi.bundled.gen.json` (contrat autonome) | `api/openapi.yaml` + `api/fiches.gen.json` | `make generate` (redocly bundle) |
| `internal/httpapi/api.gen.go` | `api/openapi.bundled.gen.json` | `make generate` (oapi-codegen) |
| `app/src/api/schema.gen.ts` | `api/openapi.bundled.gen.json` | `make generate` (openapi-typescript) |

`make generate` les produit dans cet ordre (l'ordre compte, il mêle Go et Node).

Jamais édité à la main (le hook `protect-files.sh` le refuse) ; la CI vérifie qu'il est à jour (`make check-generated`).

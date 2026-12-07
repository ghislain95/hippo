# Stratégie de test

Adaptée des playbooks de geomni et wifisense à la stack de Hippo ([ADR-0033](../adr/0033-strategie-de-test.md)). Les principes sont les mêmes : on teste le comportement observable, avec le vrai moteur de base de données, sans réseau, et chaque scénario de spec devient un test. La mécanique change : Go standard au lieu de Cucumber, SQLite sur fichier au lieu de Testcontainers, jest-expo au lieu de Vitest.

## Pyramide

| Couche | Outils | Périmètre | Quand |
| --- | --- | --- | --- |
| **Intégration backend (principale)** | `testing`, `net/http/httptest`, vraie base SQLite sur fichier temporaire, migrations réelles | Un scénario = un comportement observable par l'API : requête HTTP → réponse + état relu par l'API ou la base | Par défaut, pour tout ce que décrit un delta OpenSpec |
| **Unitaire backend** | `testing`, tests en tableau | Calcul pur : normalisation d'URL (RG-05) et de tags (RG-58), coût d'un batch, découpage, validation | Quand un test HTTP serait plus lourd que la règle testée |
| **Appli** | jest-expo, React Native Testing Library | Écrans et composants vus par l'utilisateur ; rendu de chaque template de fiche | Pour tout écran, template ou hook de l'appli |
| **Extension de partage** | `swift test` (Swift Testing) | Logique pure de `app/targets/share/Core` : forme de la capture, image, tailles, requêtes, réponses ([conventions](conventions-app.md#swift-de-lextension)) | Pour toute décision de l'extension ; la couche SwiftUI se vérifie par `make build-ios-sim` et la QA |
| **Jeu de test du prompt** | `/eval-prompt` ([eval-set.md](../prompt/eval-set.md)) | Fidélité des fiches, classement, coût, sur ~22 vrais contenus figés | À chaque changement du prompt ou d'un schéma ; **payant**, sur accord |
| **Non testé directement** | — | Code généré (`*.gen.go`, `schema.gen.ts`), `main.go` | Couvert par les tests d'intégration |

**Règle non négociable : jamais de mock de SQLite** ([ADR-0004](../adr/0004-sqlite.md)). Un test qui touche au stockage ouvre une vraie base. C'est rapide : SQLite est un fichier, sans conteneur.

## Backend

### Base de test

- Chaque test (ou sous-test qui écrit) ouvre sa base par le helper du store, sur un fichier de `t.TempDir()`, avec **toutes les migrations** appliquées. Aucune base partagée entre tests : pas de nettoyage à écrire, pas de dépendance à l'ordre.
- `storetest.Open` (et `OpenWithPath`, `OpenWithClock`) migre une seule base modèle par binaire de test, par `store.Open`, puis copie son fichier pour chaque test et lui donne une époque aléatoire à elle : la même base qu'une migration, sans rejouer les migrations à chaque test (180 ms sur 260 ms par sous-test d'`internal/httpapi` sous `-race`). Un test de `storetest` le prouve (schéma, lignes, version, époques distinctes). `OpenAt`, `CreateAtVersion` et `SeedBeforeSearch` migrent toujours leur fichier eux-mêmes.
- **Tests en parallèle** : les fonctions `Test…` d'`internal/httpapi`, d'`internal/analysis` et d'`internal/extraction` commencent par `t.Parallel()`, sauf les exceptions commentées décrites ici ; chacune a sa base, son serveur, son horloge et ses logs. Un nouveau test l'appelle aussi, sauf s'il touche un état du processus ou dépend du temps : il le modifie (`t.Setenv`, `time.Local`, `runtime.GOMAXPROCS`, `slog.SetDefault`, variable de package modifiée), le mesure (tas du processus par `heapPeak`, descripteurs sur un fichier sans nom par `unlinkedFiles`) ou dépend d'une borne de temps de quelques centaines de millisecondes (enfant, requête HTTP). Go refuse `t.Setenv` dans un test parallèle, les autres se repèrent en relecture ; un tel test porte en commentaire la raison qui le garde en série (les tests en série de premier niveau tournent tous avant les tests parallèles de leur paquet, jamais à côté ; `go test ./...` lance toutefois plusieurs paquets à la fois, et la charge des autres paquets reste possible). Si quelques sous-tests seulement sont dans ce cas, ils vont dans un test de premier niveau à eux (`TestPDFExtractionWorkerSerial`). Les sous-tests restent en série (ils partagent souvent une fixture).
- **Coût des fixtures sous `-race`** : tout le code Go du test est instrumenté, SQLite (modernc) comme `compress/flate`. Une connexion ouverte relit tout le schéma (environ 15 ms) : les assistants SQL de `storetest` en ouvrent une par appel, donc une fixture de centaines de lignes passe par un assistant groupé sur une seule connexion (`AddTagsCarriedBy`, 15 s → 3 s). Un PDF généré de 100 Mo coûte des secondes : `pdftest` compresse au niveau le plus rapide, un serveur de test qui envoie des dizaines de Mio en gzip aussi (`fastGzip`), et un même document lourd se construit une fois par binaire (`sync.OnceValue`, `hugeStringPDF`).
- Les données sont créées par les fonctions du store ou par l'API elle-même, jamais par du SQL recopié dans le test (le SQL suit les migrations, le test non). Seule exception : un test de migration amorce la version N-1 en SQL, puisqu'aucune fonction du store n'écrit plus ce schéma, figé par sa migration.
- Pour vérifier un état, on le relit par l'API quand c'est observable ; sinon par une requête du store, jamais par une copie du schéma.

### Serveur de test

Les tests d'intégration démarrent le vrai handler (`httpapi.NewServer(...)`) dans un `httptest.Server`, avec une configuration de test (token connu, base temporaire, fausses dépendances externes). Le token de test est une constante du package de test, jamais une vraie valeur.

**Export** (E4-10, change `markdown-export`) : le service d'export du serveur de test lit des pages de 2 éléments (la production en lit 50), pour que quelques éléments fassent plusieurs pages. Deux réglages servent aux scénarios du transfert (`internal/httpapi/export_transfer_test.go`) :

- **Durées courtes injectées** : `serverSetup` donne au serveur des `ReadTimeout` et `WriteTimeout` de 50 ms (le `ReadHeaderTimeout` reste à 10 s, comme en production : la requête n'échoue jamais avant la réponse), et à l'export un temps d'inactivité (`Options.ExportIdleTimeout`) d'au moins 1 s et une durée maximale (`Options.ExportMaxDuration`) de 1 s, au lieu de 2 min et 2 h ; la durée maximale est atteinte pendant que l'export est en pause après sa première page (`pauseAfterFirstPage`), donc après l'envoi du 200. Ces marges tiennent sous charge (48 processus de test en parallèle, change `markdown-export`). Les tampons des sockets sont petits des deux côtés (8 Kio : `SetWriteBuffer` sur les connexions acceptées, `SetReadBuffer` sur celles du client) : un client qui cesse de lire bloque le serveur après quelques kilooctets, sur toute machine. Seul le rythme d'un client lent est une durée (16 Kio toutes les 5 ms) ; toute autre attente porte sur une condition (`waitUntil`, bornée), jamais un `sleep` qui espère.
- **Crochet après une page** : `export.Config.AfterPage`, que seuls les tests posent, est appelé avec les ids de chaque page une fois lue et avant l'écriture de ses éléments. `pauseAfterFirstPage` y arrête l'export, le temps de supprimer un élément, puis le relance. Les fichiers d'images ouverts par l'export sont comptés (`countingFiles`), pour prouver qu'un client parti arrête la lecture.

### Dépendances externes

- **Aucun accès réseau en test.** Les pages web et transcriptions sont des fichiers fictifs dans `backend/testdata/` (servis par un `httptest.Server` local si le code fait une requête HTTP), jamais de vraies pages : le dépôt est public. Les pages dont la taille ou la forme compte (texte de 200 000 caractères, page de 2 Mo, pages hostiles des relectures, liste de cartes) sont construites par `internal/extraction/pagestest` au lieu d'être versionnées. Les PDF de test sont tous construits par `internal/extraction/pdftest` (E2-08) ; le PDF lu par l'enfant lui est passé comme descripteur 3, comme en production. Le processus enfant qui lit une page est, en test, le binaire de test lui-même : son `TestMain` exécute `extraction.RunChild` quand il est appelé avec `extract-page`, et d'autres modes simulent un enfant qui reste bloqué (il le signale par une FIFO, sans attente), qui plante ou qui répond n'importe quoi. L'extraction accepte `127.0.0.1` grâce à une politique d'adresses de test ([HTTP sortant](conventions-backend.md#http-sortant)). De même, l'enfant de copie d'image (`copy-image`) est le binaire de test de `internal/imagecopy` et de `internal/analysis` : les tests de la passe copient de vraies images par le vrai enfant ; d'autres modes simulent un enfant bloqué, à court de mémoire ou qui répond n'importe quoi.
- **IA** : le pipeline dépend de l'interface `analysis.Analyzer` ([ADR-0005](../adr/0005-haiku-batch.md)) ; les tests utilisent la fausse implémentation `internal/analysis/analysistest`, qui **enregistre chaque corps reçu** (relu en JSON) et joue des issues scriptées : batch accepté, refusé, issue inconnue, accepté mais réponse perdue, erreur du service (503), listes de batchs, liste en échec ou bloquée. Depuis E3-02, elle joue aussi le suivi : états d'un batch (`ScriptStates` : en cours, en annulation, terminé, archivé, introuvable, requête en erreur avec un statut), fichiers de résultats (`ScriptResults` : lignes construites à partir de `analysis.Result`, lignes illisibles, téléchargement coupé après N lignes, introuvable, erreur avec un statut), un crochet avant chaque ligne (`OnLine`, pour simuler un arrêt au milieu d'une lecture), et compte les appels de `GetBatch`, `Results` et `CreateBatch` (un suivi n'appelle jamais `CreateBatch`, RG-12). Depuis E3-06, elle joue aussi les **appels directs** de l'analyse immédiate : réponses scriptées (`ScriptMessages` : `Answered` pour un résultat, `Rejected` et `ServerFailure` avec un statut et un type, `NoAnswer`, `Unreadable` ; sans script, pas de réponse), un appel qui bloque jusqu'à ce que le test le libère ou que son contexte finisse (`HoldMessages`, pour un arrêt, un client qui part ou une modification pendant l'appel), chaque corps reçu gardé (`MessageBodies`) et le nombre d'appels (`Messages` ; `Calls` les compte aussi). Un crochet de test entre la construction et l'envoi (`WithBeforeSend`) coche Privé ou supprime l'élément à cet instant. Ce n'est pas un mock du stockage : c'est la frontière avec un service tiers. Le vrai client (`internal/analysis/anthropic`) est testé contre un `httptest.Server` : en-têtes, 404, ligne de 4 Mio + 1 octet, ligne qui n'est pas du JSON, corps coupé ; pour l'appel direct, corps reçu identique octet pour octet, statuts d'erreur, réponse de plus de 4 Mio ou qui n'est pas du JSON, et **une seule requête reçue** après un `500` ou une connexion fermée sans réponse. Les tests « client et passe » branchent ce vrai client sur une vraie passe. Son lecteur (`NewResultReader`) se teste aussi sur un corps sans serveur.
- **Horloge** : injectée (`func() time.Time`), jamais `time.Now()` dans le code testé quand le résultat en dépend (batch de 2 h, budget du mois, dates de revue). L'horaire du batch prend une horloge `schedule.Clock` (`Now`, `After`) ; en test, `schedule/scheduletest.Clock` avance et déclenche les minuteurs à la demande, sans attente. Les tests de l'horaire fixent `time.Local` à un autre fuseau (Asia/Tokyo) pour prouver qu'il ne compte pas : `TZ` posé par `t.Setenv` ne prouverait rien, `time.Local` étant lu une fois au démarrage.

### Tests obligatoires

Dès que le chemin existe, ces tests sont exigés par la relecture :

| Garantie | Test |
| --- | --- |
| RG-12 — un élément privé n'est jamais envoyé à l'IA | Avec des éléments privés à chaque statut, la fausse `Analyzer` ne reçoit aucune requête qui les contient, en batch comme en analyse immédiate. Batch : en place depuis E3-01 (`internal/analysis`, « Private items at every status are never sent » et les scénarios voisins) ; analyse immédiate : en place depuis E3-06 (`internal/httpapi` et `internal/analysis`, « Private items at every status are never sent », « An item made private while its request is built is not sent », « A private item is refused before the budget »). Élément supprimé, jamais envoyé (spec `item-analysis`, « A deleted item is never sent to the AI ») : en place depuis E4-05 (`internal/analysis/deleted_test.go`, `TestPassDeletedItems` : « An item deleted after submission and before the send is left out of the send », « When every item of the batch is deleted, nothing is sent », « A deleted item is not put back in the queue by a failed batch » ; analyse immédiate : « An item deleted while its request is built is not sent »). Revue, lue et terminée : en place depuis E4-06 (`internal/httpapi`, « The review sends nothing to the AI »). Gestion des catégories : en place depuis E4-07 (`internal/httpapi`, « Managing categories sends nothing to the AI »). Statistiques : en place depuis E4-11 (`internal/httpapi/stats_test.go`, « Reading the statistics sends nothing to the AI »). Export : en place depuis E4-10 (`internal/httpapi/export_transfer_test.go`, « An export calls no AI », éléments privés et non privés à chaque statut ; la règle `depguard` `export-knows-no-http` interdit au package `export` d'importer `internal/analysis` et le SDK) |
| RG-90 — isolation des utilisateurs | Avec deux utilisateurs, aucune route ne lit ni ne modifie les données de l'autre. Routes de lecture `GET /api/items` (filtres et `q`), `GET /api/items/{item_id}` et `GET /api/sync` (complète, incrémentale, jeton et curseur de l'autre) : en place depuis E4-01, E4-02 et E4-09 (`internal/httpapi/isolation_test.go`, `TestReadRoutesIsolateUsers`, avec pour seule exception nommée les types de contenu partagés ; `TestReadRoutesLogNothing` pour les logs). Revue, `GET /api/review` (mêmes tests) et `POST /api/review/done` : en place depuis E4-06 (`internal/httpapi`, « Another user's items are never listed », « Another user's proposed category is never listed », « Completing records nothing for another user », « The review logs no content »). Routes d'écriture `PATCH /api/items/{item_id}`, `PUT /api/items/{item_id}/progress` et `DELETE /api/items/{item_id}` : en place depuis E4-03 à E4-05 (`internal/httpapi/isolation_test.go`, `TestWriteRoutesIsolateUsers` : l'élément de l'autre répond `404` et reste inchangé, sa catégorie est refusée comme inconnue ; `TestWriteRoutesLogNothing` pour les logs). Catégories, les cinq opérations : en place depuis E4-07 (`internal/httpapi`, `TestReadRoutesIsolateUsers` pour la liste, `TestCategoryWritesIsolateUsers`, « Another user's category is not found », « Managing categories logs no content » ; chaque saut d'une redirection : `internal/store`, `TestFinalTarget`). Analyse immédiate et « Relancer » : en place depuis E3-06 et E3-07 (`internal/httpapi/analyze_test.go`, « Another user's item is not analysed », « Another user's item is not queued again » ; `internal/analysis`, « Another user's spend does not count for an immediate analysis »). Statistiques, `GET /api/stats` : en place depuis E4-11 (`internal/httpapi/stats_test.go`, « Another user's items and spend are not counted »). Export, `GET /api/export` : en place depuis E4-10 (`internal/httpapi/isolation_test.go`, `TestExportIsolatesUsers` : ni nom ni contenu d'entrée de l'archive ne porte le marqueur de l'autre utilisateur, aucune de ses images n'y est ; `internal/httpapi/export_transfer_test.go`, « The export logs no item content », à la fin et à l'interruption) ; balayage de toutes les routes : E4-12 |
| RG-81 — budget | Budget atteint : aucun envoi, ni batch ni immédiat. Batch : en place depuis E3-01 (« Budget reached, no send » et les bornes du mois de Paris), analyses immédiates comptées depuis E3-06 (« Immediate analyses count in the nightly guard ») ; analyse immédiate : en place depuis E3-06 (`internal/httpapi` et `internal/analysis`, « Budget reached, no immediate call », « Immediate analyses count in the spend », « The month of an immediate analysis follows Paris time ») |
| RG-35 — réponse invalide | Rien n'est écrit, une tentative est comptée. Batch : en place depuis E3-02 (`internal/analysis`, « A rejected response creates no proposal », « The third rejected response fails the item ») ; analyse immédiate : en place depuis E3-06 (`internal/httpapi` et `internal/analysis`, « An invalid response counts an attempt », « A rejected response creates no proposal », « The third invalid response fails the item ») |
| RG-61 — corrections manuelles | Une réanalyse ne modifie aucun champ de `user_edited`. Résultats du batch : en place depuis E3-02 (« A field corrected by hand is kept and proposes nothing », « Tags corrected by hand are kept ») ; réanalyse : en place depuis E3-06 et E3-07 (`internal/analysis`, « An immediate reanalysis keeps the user's fields », « A nightly reanalysis keeps the user's fields », « A correction made during the call is kept ») |

### Nommage

- Un scénario OpenSpec = un sous-test dont le nom reprend le titre du scénario : `t.Run("rejects a capture without token", …)`. Retrouver le test d'un scénario se fait par `grep`.
- Tests en tableau (`[]struct{ name string; … }`) quand seuls les cas varient.

### Commandes

```bash
make test-backend                                  # go test -race -cover ./...
cd backend && go test -race -run 'TestCapture/rejects' ./internal/httpapi/
cd backend && go test -race -coverprofile=coverage.out ./... && go tool cover -func=coverage.out
```

## Appli

- jest-expo + React Native Testing Library. On interroge l'écran comme l'utilisateur : `getByRole`, `getByText`, `getByLabelText`.
- Le réseau est simulé **au niveau du client généré** (réponse conforme au contrat), jamais par un vrai serveur.
- Le stockage local se teste sur une vraie SQLite, jamais un mock ([Copie locale](#copie-locale)).
- **Templates de fiches** : un test de rendu par template, sur l'exemple du type (`docs/prompt/schemas/examples/<type>.json`). Il vérifie que les informations de la fiche sont affichées (code recopié tel quel, ingrédients et quantités, adresse…), pas une capture d'écran.
- Pas de snapshot géant : il passe quand tout est cassé à l'identique, et casse à chaque espace.

```bash
make test-app            # jest
cd app && npx jest src/features/health
```

### Copie locale

Les tests de la [copie locale](conventions-app.md#copie-locale) (`src/features/offline/`, depuis le change `offline-cache`, 2 décembre 2026) :

- **Vraie SQLite, jamais de mock** : l'implémentation de `CacheDb` sur `node:sqlite` (`testing/nodeCacheDb.ts`), le SQLite intégré à Node 22 (`app/.nvmrc`, FTS5 compris, aucun paquet npm), sur un fichier d'un dossier temporaire, avec toutes les migrations locales. Une seconde connexion lit le même fichier, pour lire entre deux pages. Son `ExperimentalWarning` est masqué par `app/jest.globalSetup.js`, dans jest seulement ; `testing/node-sqlite.d.ts` déclare les quelques membres de `node:sqlite`, `node:fs`, `node:os` et `node:path` utilisés (le `tsconfig.json` de l'appli ne charge que les types de jest).
- **État posé par de fausses pages de synchronisation** : un test remplit la copie comme l'appli, en lui faisant appliquer des pages `GET /api/sync`, jamais par du SQL recopié. Une page porte `last_review_at` nulle par défaut ; `lastReviewAt` la donne, `withoutReviewDate` retire le membre, comme un serveur plus ancien (`__fixtures__/builders.ts`, change `review`).
- **Copie d'une version plus ancienne** (change `review`, 7 décembre 2026) : `__fixtures__/olderCopy.ts` (`asVersion1`) prend une copie remplie par des pages à la version courante et défait le schéma de l'entrée 2 seulement (`DROP COLUMN analyzed_ms` sur `items` et sur `next_items` quand elle existe, les deux colonnes de `sync_state`), puis pose `PRAGMA user_version = 1`. C'est le seul SQL de schéma des fixtures, et il n'écrit aucune donnée : l'état reste celui des pages. Son propre test compare la forme obtenue (`PRAGMA table_info`) à celle de l'entrée 1 seule (`MIGRATIONS`, exporté pour ces tests). Une migration se prouve sur la copie courante **et** sur la copie suivante d'une complète interrompue.
- **Faux serveur au niveau du client généré** : `createApiClient({ fetch })` reçoit un `fetch` qui répond des pages conformes au contrat, des statuts d'erreur, ou rien (pour le délai de 30 s, avec les minuteurs factices de jest).
- **Horloge injectée** (`now: () => number`) pour la date du dernier succès.
- **Pannes à la frontière `CacheDb`** : `__fixtures__/faultyDb.ts` enveloppe une vraie copie `node:sqlite` et fait échouer une instruction choisie (SQLite sans FTS5, écriture refusée) avant de la déléguer ; il ne simule jamais un résultat, comme `RefuseItemWrites` côté backend.
- **Aucun log** : `src/testing/captureConsole.ts` capte la console pendant un test, pour prouver qu'aucune sortie ne contient un jeton, un curseur ou un contenu ; il vit hors de `features/offline/` pour que `git grep -n console app/src/features/offline` reste vide.
- `expoCacheDb.ts`, sans logique, n'a pas de test jest : il se vérifie sur le simulateur, avant la PR du change qui le touche.
- **La file d'écritures sur un second fichier** (change `item-fiche`, 7 décembre 2026) : `__fixtures__/harness.ts` ouvre `hippo-writes.db` à côté de la copie, dans le même dossier temporaire, sur `node:sqlite` aussi ; le moteur reçoit `openQueue` et `writeClient` (un `FakeWrites`, `h.writes`). `h.queue` lit la file. L'état se pose par de fausses pages **et par les méthodes d'écriture de l'appli** (`createItemWrites(h.engine)`), jamais par du SQL. `h.engine.idle()` attend que ni synchronisation ni rejeu ne tourne : à appeler avant de lire le résultat d'un rejeu et avant de fermer les fichiers. `h.engine.requestReplay()` relance un rejeu.
- **Sans réseau** : `h.writes.networkOff = true` fait échouer toute requête d'écriture tout de suite, sans l'enregistrer, et garde le script pour la première qui passe (« sans réseau » des specs). « Le serveur ne répond pas » s'écrit `never`, avec les minuteurs factices de jest pour la borne de 15 s.
- **L'appli tuée** : une écriture de la file faite par `WriteQueue` seule, sans la copie (le seul cas où un test écrit la file sans passer par le moteur), puis un moteur rouvert sur le même dossier : la copie doit montrer l'écriture à l'ouverture.
- **Répliques des règles du serveur** : `reading.test.ts` et `tagName.test.ts` recopient, sous les mêmes noms, les tables de `TestNextReading` (`backend/internal/editing/progress_test.go`) et de `TestTag` et `TestIsTag` (`backend/internal/naming/naming_test.go`) ; la relecture vérifie que les deux côtés restent identiques.

### Écrans et navigation

Depuis le change `library` (3 décembre 2026) :

- **Vraies routes** : `src/testing/renderApp.tsx`, sur `renderRouter` (`expo-router/testing-library`), monte les routes de `src/app/`, avec un moteur de synchronisation injecté (copie `node:sqlite`, faux serveur). Un scénario de navigation se prouve ainsi, pas en montant un écran seul.
- **Minuteurs** : `renderRouter` active les minuteurs factices ; le délai de 30 s du moteur s'avance à la main.
- **Barres natives** : onglets, titres et recherche se lisent par leurs propriétés natives. Un bouton d'en-tête passe par `headerRight` ; jest ne rend pas `unstable_headerRightItems`.
- **Fuseau** : la configuration jest fixe `TZ=Europe/Paris`. Les tests de dates injectent « maintenant » et couvrent minuit et les deux changements d'heure.
- **`Intl.Segmenter`** : non vérifié dans Hermes ; le repli se teste aussi, avec et sans.

Depuis le change `explore` (7 décembre 2026), pour les [écritures de gestion](conventions-app.md#écritures-de-gestion) :

- **Faux serveur des écritures** : `src/testing/fakeWrites.ts` (`FakeWrites`), derrière le client généré comme `FakeSyncServer`, aussi pour les écritures rejouées de la file (`networkOff` : pas de réseau, [Copie locale](#copie-locale)). Réponses scriptées dans l'ordre : un statut avec un corps JSON (`ok`, `created`, `noContent`), un problem+json (`problem`), un corps qui n'est pas du JSON (`text`), pas de réponse (`noAnswer`), jamais de réponse (`never`, seule l'annulation la termine), une réponse retenue que le test libère (`hold`). Chaque requête est gardée avec sa méthode, son chemin, son corps relu en JSON et son `Authorization`. Une requête hors script répond `599`. Son propre test : `fakeWrites.test.ts`.
- **Un seul client** : dans `renderApp`, le client de l'appli envoie `/healthz` à `FakeHealth` et `/api/…` à `FakeWrites` (`app.writes`) ; les synchronisations restent sur le moteur et son `FakeSyncServer` (`app.server`). Un scénario scripte la réponse du serveur à l'écriture, puis la page de synchronisation qui porte le changement ; « une synchronisation demandée après la réponse » se prouve par une réponse retenue (`hold`) : aucune requête de synchronisation avant sa libération, une après.
- **Menu contextuel** : `Link.Menu` ne rend rien en jest, et la ligne qu'il porte disparaît avec lui (sa vue native n'existe que quand `global.RN$Bridgeless` vaut `true`, ce que le montage de React Native en jest ne permet pas). `renderApp` remplace donc `@/ui/ContextMenu` par son enfant seul, et les gestes passent par les actions d'accessibilité de la ligne, le vrai chemin de VoiceOver : `actionsOf(ligne)` les lit, `chooseAction(ligne, « Accepter »)` en déclenche une. Le mock garde les props de chaque enfant : `menuChildStyles()` rend le `style` qu'il a reçu, pour prouver qu'il est un seul objet ([conventions, « Écritures de gestion »](conventions-app.md#écritures-de-gestion)).
- **Alertes** : `Alert.alert` et `Alert.prompt` sont espionnés par `renderApp` (fonctions de React Native, non mockées par jest-expo) ; jest ne dessine pas de dialogue natif. `alertsShown()` et `promptsShown()` les lisent, `pressAlertButton(texte)` presse un bouton de la dernière alerte, `answerPrompt(valeur, texte)` répond à la dernière invite. La recherche d'une feuille ouverte au-dessus des onglets se tape par `typeSearch(texte, 'sheet')`.

Depuis le change `review` (7 décembre 2026) :

- **La revue** : `GET /api/review` et `POST /api/review/done` passent par `FakeWrites` comme les écritures de gestion. `renderApp({ writes })` scripte ses réponses avant le lancement, pour un écran qui lit dès son ouverture (`initialUrl: '/review'`). `src/testing/review.ts` construit la réponse (`aReview`, conforme au contrat, `items` donnés en `Item` et répondus en résumés par `asSummary`).
- **Date de revue du faux serveur** : dans `renderApp`, la synchronisation au lancement et `app.syncs` portent la date de revue du contenu, puis la dernière donnée à `app.syncs` ; sans cela, chaque synchronisation la remettrait à nulle.
- **Titres natifs** : `headerTitles()` lit le titre de chaque en-tête natif dessiné.
- `answerPrompt(valeur, texte)` presse le bouton dont le texte est donné : « Accepter » pour l'invite de la revue, « Renommer » ailleurs.

Depuis le change `item-fiche` (7 décembre 2026), pour la fiche :

- **Menu de la fiche** : jest ne dessine aucun élément de barre native ; `renderApp` remplace `@/features/fiche/FicheMenu` par des boutons simples : le bouton d'épingle (`fiche-pin-button`), puis une action par bouton dans `fiche-menu`, avec son titre, son sous-titre et `disabled`. `ficheMenu()` les lit, `chooseFromMenu(titre)` en presse une.
- **Frontières natives** : `expo-clipboard` est remplacé (`clipboardTexts()` rend ce qu'il a reçu) ; `@/config` répond l'URL et le token des faux serveurs (`TEST_SERVER_URL`, `TEST_TOKEN`), pour prouver la source d'une image.
- **Défilement et mise en page** : `layOutFiche({ templateBottom, height })` envoie le `layout` de la vue qui défile puis celui du template ; `scrollFiche(y, { insetTop, insetBottom, height, drag })` envoie un `scrollBeginDrag` puis l'évènement de défilement avec `contentOffset`, `contentInset` et `layoutMeasurement`, comme iOS ; `ficheProgress()` lit le pourcentage de la barre, cachée à VoiceOver (`includeHiddenElements`). `goBack()` revient en arrière comme le bouton de la barre.
- **Textes** : `screenText(racine)` rend les textes dessinés, un par ligne, morceaux en ligne compris (`textOf`) ; un test de template vérifie que chaque texte de la fiche (les lignes de `searchText`, sans leurs marques) y figure. Un code se compare tel quel : `getDefaultNormalizer({ trim: false, collapseWhitespace: false })`.
- **Serveur qui suit les écritures** : une écriture acceptée quitte la file à la synchronisation suivante ; sans page qui porte le changement, la copie reviendrait à l'état d'avant. Un scénario qui lit le résultat après coup fait répondre au faux serveur l'élément tel que le serveur l'a écrit (`server.fallback`).

| Ne se prouve pas en jest | Vérifié par |
| --- | --- |
| Marges, repli du grand titre, place de la recherche, crans des feuilles, effet verre, SF Symbols | simulateur iPhone 18 Pro, avant la PR du change qui y touche, puis QA sur l'iPhone |
| VoiceOver, taille de texte maximale | simulateur ou QA sur l'iPhone |
| Le menu contextuel natif (appui long, ligne soulevée, titre, icônes, rouge de « Supprimer », gestes désactivés pendant une écriture) et son toucher, qui ouvre la Bibliothèque | simulateur iPhone 18 Pro, puis QA |
| `Alert.prompt` et `Alert.alert` dessinés | simulateur, QA |
| Actions VoiceOver sur l'appareil, nuage de tags à la plus grande taille de texte | simulateur ou QA |

## Jeu de test du prompt

Décrit dans [eval-set.md](../prompt/eval-set.md) ; lancé par `/eval-prompt`. Les cas sont figés dans `backend/testdata/eval/<nn-nom>/` (contenu extrait, attendus) et ne dépendent pas d'Internet. Un échec sur la validité du schéma, `must_contain`/`must_not_contain` ou `code_verbatim` bloque le changement. Le passage coûte quelques dizaines de centimes : **accord de Ghislain avant chaque passage**. Il ne tourne pas en CI.

## Fixtures et données de test

| Où | Quoi |
| --- | --- |
| `backend/testdata/` | Pages HTML et transcriptions fictives, réponses `classify_item` |
| `backend/testdata/images/` | Les seules images versionnées, dans les formats qu'aucun encodeur de Go n'écrit : `rotated.heic` (propriété `irot`), `grid.heic` (image en grille de 12 tuiles), `quadrants.webp`. Synthétiques (quatre quadrants de couleur, dessinés par `synthetic.go`), sans métadonnées, moins de 4 Ko chacune ; faites sur macOS par `sips` et `cwebp`, commandes dans le [README du dossier](../../backend/testdata/images/README.md). Un test relit leurs dimensions |
| `backend/internal/capture/imagetest` | Images construites en code : JPEG et PNG simples, JPEG avec un EXIF (orientation, position GPS et appareil fictifs), JPEG dont l'en-tête annonce plus de 50 Mpx (jamais construit en entier), JPEG coupé, PNG transparent, quadrants de couleur. Les images de plusieurs dizaines de mégapixels des mesures ne sont jamais versionnées |
| `backend/internal/store/storetest` | Bases de test, et états qu'aucune fonction du store n'écrit encore, posés par SQL jusqu'à la story qui les écrira : résultat d'analyse, élément ou catégorie supprimés, catégorie proposée, batch dans un statut et avec un coût donnés, `incomplete_retried`, version d'enveloppe d'un batch, champ listé dans `user_edited`, `last_error`, tag, tag supprimé ou attaché à un élément (E3-02 à E3-05, jusqu'à E4). `RefuseItemWrites`, `RefuseBatchWrites` et `RefuseSettingWrites` (E4-06) posent un trigger qui refuse les écritures d'un élément, d'un batch ou des réglages : une vraie base SQLite qui échoue, pour tester une écriture refusée, sans mock. `SetFicheJSON` écrit une fiche telle quelle, pour tester une fiche enregistrée qui ne se décode pas. Pour les sauvegardes (`nightly-backup`) : `IntegrityCheck` et `MigrationVersion` lisent une copie de base, `CreateAtVersion` crée une base arrêtée à une version de migration (une base « en retard » sur le binaire), `HoldItemInsert` laisse une écriture d'élément ouverte dans une transaction, ce qu'aucune fonction du store ne fait, pour prouver qu'une copie ne voit jamais une écriture non validée. Pour la lecture et la synchronisation (`read-api`, E4-01 à E4-09) : `SetPinned`, `SetAnnotations`, `SetItemCategory` (même la catégorie d'un autre utilisateur), `SetItemType`, `SetReadStatus`, `SetCategoryColor`, `SetTitle`, `SetSearchText`, `SetCreatedAt`, `RenameTag`, `DetachTag`, `DeleteContentType`, `AddProposedType` (type proposé pour l'élément d'un utilisateur) écrivent un état ; `DropSearchIndex` supprime l'index de recherche, une vraie base sur laquelle toute recherche échoue ; `SearchRowids`, `DatabaseEpoch` et `HasDatabaseEpoch` lisent l'index et l'époque d'une base ; `ExecWithoutSequence` écrit sans avancer la séquence, pour les seuls tests des triggers de l'index ; `SeedBeforeSearch` crée une base arrêtée à la migration 7 avec ses lignes, et `OpenAt` ouvre un store sur un fichier existant (service démarré sur cette base, ou redémarré). Pour l'analyse immédiate et « Relancer » (`analyze-and-retry`) : `SetReading` écrit le statut et la position de lecture tels quels, sans les règles de RG-75 de `store.UpdateReading`, `InsertAnalysisCall` et `AnalysisCalls` écrivent et lisent une ligne `analysis_calls` à une date et un coût donnés, `RefuseAnalysisCalls` pose un trigger qui refuse l'enregistrement du coût d'un appel ; l'épingle et les annotations viennent des helpers de `read-api`. Pour les écritures et la suppression (`edit-and-delete`, E4-03 à E4-05) : `SetReadProgressAt` écrit la date de dernière lecture ; `TombstoneOf` lit l'état de traitement que garde un élément supprimé (statut, `batch_id`, `change_seq`, `deleted_at`), que `store.Item` ne répond jamais ; `HasItem` dit si une base (ou une copie de sauvegarde) a encore une ligne de l'élément, vivant ou supprimé, pour prouver une purge ; `RefuseItemPurge` pose un trigger qui refuse la suppression d'une ligne d'élément, pour une purge qui échoue sur une vraie erreur de base. Pour les catégories (`manage-categories`, E4-07) : `DeleteCategory` supprime une catégorie qui peut encore tenir un élément ou une sous-catégorie, ce que le store refuse ; `MergeCategory` écrit une redirection que le store n'écrit jamais (vers la catégorie d'un autre utilisateur, en boucle) ; `CategoryRows` lit toutes les colonnes de toutes les catégories, supprimées comprises, pour prouver qu'une marque n'a pas de contenu ; `RivalCategory` pose un trigger qui insère une catégorie de même nom pendant l'écriture, le seul moyen d'atteindre l'index unique derrière la vérification du store. Pour les types et les tags (`manage-types-and-tags`, E4-08) : `MergeContentType`, `MergeTag` et `AddFormerTagName` écrivent une fusion ou un ancien nom à une date passée, pour les scénarios datés et la purge ; `FormerTagNames`, `ContentTypeRows` et `TagRows` lisent les anciens noms d'un utilisateur et toutes les lignes des types et des tags, supprimées comprises, pour prouver qu'une marque n'a pas de contenu. Pour les statistiques (`stats`, E4-11) : `InsertBatch` prend aussi une date de fin (`Batch.EndedAt`, `ended_at` nul sans elle), pour un batch envoyé un mois et fini le suivant |
| `backend/internal/extraction/pagestest` | Pages HTML construites en code quand leur taille ou leur forme compte (page de 2 Mo, pages hostiles) |
| `backend/internal/extraction/pdftest` | PDF fictifs construits en code (E2-08) : police simple ou à deux octets, placement glyphe par glyphe, ligatures, chiffrements, PDF abîmés et hostiles, corps de plus de 50 Mio diffusés sans être construits. **Aucun fichier PDF n'est versionné** ([ADR-0027](../adr/0027-depot-public.md)) : ni contenu réel, ni programme de police, ni fichier hostile qu'un antivirus signalerait ; un test le vérifie |
| `backend/testdata/eval/` | Cas du jeu de test et rapports |
| `backend/internal/export/testdata/fiches/` | Le Markdown attendu de chaque exemple de fiche (`<template>.md`, 8 fichiers), lu par le test unitaire du rendu et par le scénario HTTP de chaque template (E4-10) |
| `docs/prompt/schemas/examples/` | Un exemple de réponse `classify_item` par type de fiche, validé contre le schéma assemblé ; réutilisé par les tests de templates et d'export |
| `app/src/**/__fixtures__/` | Réponses d'API pour les tests de l'appli |

- Données **fictives** uniquement : le dépôt est public. Aucun contenu personnel, aucun vrai token.
- Une fixture qui doit prouver un tri arrive **dans le désordre**.

## Ce qui bloque en CI

Chaque job alimente la porte `ci-ok` ([ADR-0029](../adr/0029-workflow-git-autonome.md)) :

| Job | Bloquant |
| --- | --- |
| backend | golangci-lint, `go test -race ./...`, build |
| app | ESLint, `tsc --noEmit`, jest, `expo-doctor` sans le contrôle des versions du SDK ; ce contrôle seulement sur une PR où `app/package.json` ou `app/package-lock.json` change ([workflow.md](workflow.md#dépendances-dependabot)) |
| swift | `swift format lint --strict` et `swift test` sur un runner macOS, quand `app/targets/` ou `api/` change ; ne construit pas la cible de l'extension |
| api | lint Redocly, code Go et TypeScript générés à jour |
| schemas | exemples valides, schéma assemblé à jour |
| openspec | `openspec validate --all`, garde « specs modifiées à la main » |
| migrations | aucune migration existante modifiée, supprimée ou renommée |
| docs | liens internes valides |
| tooling | suites de tests des hooks, `make check` couvre les cibles `make` de la CI, état local des agents ignoré par git, shellcheck, actionlint |
| secrets | gitleaks sur l'historique de la PR |
| image | l'image Docker se construit |

## Couverture

Mesurée et affichée (`go test -cover`, `jest --coverage`), **sans seuil bloquant** : un seuil pousse à tester ce qui est facile plutôt que ce qui compte. La relecture vérifie qu'aucun scénario n'est orphelin et que les tests obligatoires existent.

## Anti-patterns

- ❌ Mock du store, base en mémoire partagée, ou SQL recopié pour préparer l'état.
- ❌ Appel réseau réel (site web, API Anthropic) dans un test automatique.
- ❌ `time.Sleep` pour attendre un traitement en arrière-plan : synchroniser (canal, attente bornée sur une condition) ou injecter l'horloge.
- ❌ Test sans assertion utile, ou qui affirme deux choses sans lien.
- ❌ Assertion d'ordre que le contrat n'impose pas ; tri prouvé sur une fixture déjà triée.
- ❌ `t.Skip`, `it.skip`, assertion affaiblie, seuil relevé « pour faire passer » (relecture : 🛑).
- ❌ Test qui dépend de l'ordre d'exécution, de l'heure réelle ou du fuseau de la machine.
- ❌ Snapshot d'écran à la place d'assertions sur ce qui est affiché.

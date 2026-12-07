# Proposal

## Why

Réglages is minimal today (change `library`): the server state, the last sync, the number of items on the iPhone, the version and « Synchroniser maintenant ». The user cannot force the theme, see the nightly queue or what the AI costs this month, learn that the monthly budget is reached (analyses then stop until the 1st of next month, RG-81), queue a failed item again from one list (RG-35), nor export the library (RG-91). The server answers all of it: `GET /api/stats` (E4-11), `POST /api/items/{id}/retry` (E3-07) and `GET /api/export` (E4-10, contract 0.8.0).

## What Changes

Framing decided with Ghislain on 7 December 2026 (Q1 to Q6, every recommendation accepted); mockups S1 to S5 validated the same day (`mockups.md`).

- **Theme** (Q1): « Automatique », « Clair » or « Sombre », in a segmented control of Réglages. The choice applies at once to the whole app, its native bars, sheets and alerts included, and is kept across launches in a small key-value store of its own (`expo-sqlite/kv-store`, file `hippo-settings.db`), outside the local copy: erasing the copy never resets it. « Automatique » follows iOS, as today.
- **Text size** (Q2): an informative line, « Taille du texte · Suit le réglage d'iOS ». The app keeps following Dynamic Type; nothing is set in the app.
- **Analysis** (Q3): « File de la nuit » (`queue_size`, « 1 élément », « 7 éléments ») and « Coût du mois » (« 1,24 $ sur 5 $ », rounded to the cent, with a gauge that has a visible rail), read from `GET /api/stats` each time Réglages opens. The last answer stays in memory for the session: without network, Réglages shows it with its age (« Chiffres d'il y a 12 min. Hors ligne. »); without any answer since launch, « Disponible avec le réseau ».
- **Budget alert** (Q5, RG-81, E3-08): when `budget_reached`, an alert « Budget du mois atteint » — « Plus aucune analyse jusqu'au 1er janvier. Les éléments restent dans la file. » — heads Réglages **and** Aujourd'hui. Aujourd'hui reads the statistics when it opens; offline or without an answer it shows nothing. Pressing the alert of Aujourd'hui opens Réglages. The month named is the next one in Paris time.
- **Failures** (Q4, RG-35): « Échecs · N » lists the items of the local copy whose processing status is `failed`, newest first, with the category path (or « À trier ») and the reason of `last_error` in the words of the fiche (« Fiche trop longue », « Réponse de l'IA refusée », « Erreur du service d'analyse », « Enregistrement impossible », else « Analyse en échec »). A row opens the item. « Relancer » queues it again through the fiche's own network action (`useFicheActions`, online only, never queued, one at a time, a sync after); offline it is replaced by « Disponible avec le réseau ». A private failed item shows « Privé · jamais relancé » and never sends anything (RG-14). Without failure: « Aucun échec. ».
- **Export** (Q6, RG-91, RG-92): « Exporter en Markdown » asks first « Exporter toutes les fiches ? » — « L'archive contient aussi les éléments privés. Si tu l'enregistres dans iCloud Drive, elle quitte le NAS. » —, then downloads `GET /api/export` natively with the token into the app's caches (excluded from the iPhone's backups), showing the megabytes received, then opens the iOS share sheet; the file is deleted when the sheet closes, or when the download fails. The app never keeps a copy (decided with Ghislain, export Q3). A failure says « L'export n'a pas abouti. » with « Réessayer »; offline the row is disabled with « Disponible avec le réseau ».
- **Order of Réglages** (mockups): budget alert (when reached), Serveur, Analyse, Échecs, Apparence, Export, Application (version).

## Capabilities

### New Capabilities
- `settings-screen`: what Réglages shows and does beyond the server and the copy: the theme choice, the text size line, the analysis figures, the budget alert, the failures with « Relancer », and the export (RG-14, RG-35, RG-81, RG-82, RG-91, RG-92).

### Modified Capabilities
- `app-shell`: the theme follows the iOS appearance unless Réglages forces it; Réglages' state of the server and of the copy is the first section of the full screen.
- `today`: the budget alert heads Aujourd'hui while the budget is reached.

## Impact

- **Story**: E5-08 (Réglages), and the last point of E3-08 (« Réglages affiche une alerte quand le budget est atteint »).
- **Rules**: RG-12, RG-14, RG-35, RG-36, RG-81, RG-82, RG-91, RG-92, RG-97, RG-102. **ADR**: ADR-0012, ADR-0017, ADR-0018, ADR-0021, ADR-0031.
- **Business rules**: none new. RG-81 says Réglages shows the alert; showing it also in Aujourd'hui is a screen choice decided by Ghislain (Q5), written in the `today` spec and `docs/spec-v1.md`.
- **AI cost**: none. Reading the statistics sends nothing; « Relancer » sends nothing to the AI (the item waits for the nightly batch, at the batch price, RG-35) and is not refused by the budget (the item stays in the queue, RG-81).
- **Private items**: « Relancer » is never offered for a private item, and jest proves no retry request is sent for one (RG-14). The export holds the private items, sent only to the user's iPhone on request, after a warning (RG-92 as made precise by E4-10).
- **Persisted data**: on the iPhone only, `hippo-settings.db` (one key, the theme choice) in the app's default SQLite folder (`Documents/SQLite`, part of the iPhone's backups: it holds a preference, no item data, RG-92 unaffected). The export zip lives in `Library/Caches` for the time of the share sheet. No migration of the local copy. Nothing on the server.
- **API contract**: none. The export is downloaded natively, outside the generated JSON client (as the contract 0.8.0 says); the statistics and « Relancer » use the generated client.
- **Prompt or fiche schemas**: none.
- **Dependencies**: `expo-file-system` declared (accepted by Ghislain, Q6); it is already in the app through `expo` (58.0.x), installed with `npx expo install`. No other.
- **Code**: `app/src/features/settings/` (screen, sections, statistics, theme choice, export), `app/src/features/today/` (budget alert), `app/src/ui/theme/` (theme choice applied), `app/src/app/_layout.tsx` (theme applied before the first screen), `app/src/features/offline/queries.ts` (failed items read), `app/src/api/` (native download of the export).
- **Docs**: `docs/spec-v1.md` (Application mobile: Réglages, theme), `docs/dev/conventions-app.md` (theme choice store, the export's native download as the one HTTP call outside `client.ts`, a second importer of `expo-sqlite`), `docs/glossary.md` (« Thème », « Alerte de budget » if needed), `docs/backlog.md` (E5-08 and E3-08 done).

User QA: yes — at the grouped QA session (the merge does not wait for it): force each theme and relaunch; read the figures online and offline; « Relancer » a failed item; export an archive and open it in Files and Obsidian.

## Non-goals

- A text size set in the app (Q2): the app follows iOS only.
- Statistics kept on disk, or read in the background (Q3).
- A list of failures from the server: the copy has them (Q4).
- The count of pending offline writes in Réglages: the fiche says it (« Hors ligne · N modifications en attente »).
- An alert for a revoked or wrong AI key (spec-v1, « Suivi »): the API does not expose it; a later change with a contract change.
- A badge on the « Réglages » button (Q5, option C).
- Keeping an export on the iPhone, a partial export, or a resumed download.
- Any server or contract change.

# Tasks

Before starting: pull request #95 is merged and the branch `feat/news-today` starts from the updated `main`; `graphify check-update .` (then `graphify update .` if stale); read RG-90, RG-97, RG-100 to RG-102, RG-110 to RG-121, ADR-0018, ADR-0035, ADR-0041, `docs/dev/conventions-backend.md`, `docs/dev/conventions-app.md`, `docs/dev/testing.md`. Each scenario of the deltas is one test named after it, seen failing before the code: in Go on a real SQLite with every migration, in jest on `node:sqlite`. Every title in a test is fictional (ADR-0027). D1 to D10 are the decisions of `design.md`. One pull request, two slices reviewed apart: groups 1 to 3, then 4 to 8. The agent of each group is in its title; a scenario is written by the agent of its group, `tester` takes those named « tester ».

## 1. Rules and vocabulary (`doc-keeper`)

- [x] 1.1 Commit the artifacts as `docs(news-today)`. Verify `openspec validate news-today --strict`.
- [x] 1.2 `docs/metier.md`: RG-122 to RG-124 added, RG-100, RG-102, RG-113, RG-114 completed, the light trace removed from § 8, in the wording of « Rules to write », dated « avec Ghislain ». Verify `make check-docs`.
- [x] 1.3 `docs/glossary.md`: the terms of « Vocabulary », « Trace de lecture » removed. `docs/spec-v1.md`, « V2 : décisions déjà prises »: the light trace and « le temps de lecture affiché » removed. `docs/backlog.md`: E8-03 in progress, without the light trace. Verify that `git grep -n "trace légère\|edition_trace" docs` is empty, and `make check-docs`.

## 2. Contract and migration (`backend-dev`)

- [x] 2.1 `api/openapi.yaml` (D2): three operations, seven schemas, the parameter, the tag, the exception to the pagination, the next minor version; `make generate`. The new operations answer `501` through the stubs until group 3; `pathValues` of the test gets `{date}`. Verify `make lint-api check-generated` and « Every declared operation answers 501 until implemented ».
- [x] 2.2 `00021_edition_read.sql` (D3), after checking the number against `main` and the open pull requests; the tests that pin the last migration. Test: an edition made before the migration is kept, not read. Verify `go test ./internal/store/...`.

## 3. Server (`backend-dev`, then `tester`)

- [x] 3.1 Store: `EditionHeads`, `KeptEdition`, `MarkEditionRead` (D3). Tests: the order of the events, articles and sentences, another user's edition of the same day neither read nor marked, the first date kept by two marks at once.
- [x] 3.2 `edition.Reader` and `TopicName` (D2, D3). Scenarios of `edition-reading`: « The seven days follow the date in Paris », « An event without a title of its own takes the one of its first article », « A topic the service no longer knows is not named », « The reading time follows the words shown ».
- [x] 3.3 `httpapi/editions.go`, the wiring in `cmd/hippo`, with the watch on or off; the stubs removed, `implementedOperations` completed. Scenarios: « The list holds seven days at most, the latest first », « A day without edition is not filled », « A user without edition gets an empty list », « A written edition is answered whole », « An empty edition says why », « A day without edition answers 404 », « A day that is not a date answers 400 », « An edition marked read is read everywhere », « A second mark changes nothing », « An edition no longer listed can still be marked », « Marking an edition leaves the review as it was », « The answers forbid storing ».
- [x] 3.4 `tester`: guarantees (D9). Scenarios: « Two users have their own edition of the same day », « A day that only another user has answers 404 », « A deleted edition leaves no trace », « Reading the editions logs no content »; of `news-edition`: « The routes of the items answer nothing of an edition » (the test renamed, its checks unchanged), « The nightly analysis sends nothing of an edition ». Three entries in `sweepEntries`, an edition of the same day for both users with their markers, the editions in the other user's state; the suite of `user-isolation` passes.
- [x] 3.5 `doc-keeper`: `docs/spec-v1.md` (« Modèle de données »: `read_at`; « Édition du matin », which says that no route answers an edition, and « API REST »: the three routes and why they are apart from the sync, D1), `docs/dev/conventions-backend.md` (layers), the two lists of mandatory tests of `docs/dev/testing.md`. Verify `make check-docs`.
- [x] 3.6 First slice: `make check` green, `code-reviewer` on the uncommitted diff, findings settled, commit `feat(news-today)`.

## 4. The copy and the queue (`mobile-dev`)

Nothing changes on screen in this group.

- [x] 4.1 The fake server of the tests answers `/api/editions…` by path, an empty list by default, and counts these requests apart (D4); builders of editions; `renderApp` takes editions. Verify that the whole existing suite passes unchanged.
- [x] 4.2 `ui/dates.ts`: the edition day and the first of the seven days, in Paris (D7, D8). Unit tests: 04:59 and 05:00, midnight, both clock changes, a phone in Tokyo and one in UTC.
- [x] 4.3 `schema.ts`, entry 3, and the fixture of the older copies (D4). Scenarios of `offline-cache`: « A copy of the former version gains the editions », « A full resync keeps the editions », « Another token empties the editions », « An old copy loses its editions without network ».
- [x] 4.4 `editions.ts` and the refresh in `sync.ts` (D4). Scenarios: « A first sync brings the editions », « A later sync asks only for what is new », « An edition made again replaces the one held », « An edition no longer listed leaves the copy », « An edition read on another iPhone is read here », « A failure of the editions keeps the sync up to date », « An edition cut by the network comes at the next sync », « An edition the server cannot give does not hold back the others », « The library does not wait for the editions », « A failed library still brings the edition », « A server without editions changes nothing », « An answer that is not an edition is not stored », « Going to the background stops the editions ».
- [x] 4.5 `queueSchema.ts`, entry 3, `EditionReads`, `finishEdition`, the replay (D5). Scenarios of `offline-writes`: « An edition finished without network is sent later », « A refresh does not undo an edition just finished », « An edition finished twice is sent once », « A finish cut between the queue and the copy is shown at the next opening », « The finish goes after the item writes and before the captures », « An edition deleted meanwhile drops its finish », « A server that fails keeps the finish », « A finish the server fails on does not hold back the captures », « A queue of the former version keeps its writes », « Another token empties the finishes ».
- [x] 4.6 `doc-keeper`: `docs/dev/conventions-app.md` (« Copie locale »: the table, the refresh, the queue, the second way to add a table), `docs/spec-v1.md` (« Hors ligne »), `docs/dev/testing.md` (the fake server). Verify `make check`.

## 5. An edition on screen (`mobile-dev`)

- [x] 5.1 `ui/links.ts`, taken by `OpenOriginal` and `FicheLink`; their tests pass unchanged (D6).
- [x] 5.2 `features/edition`, pure modules: `stories.ts`, `texts.ts`, `shown.ts`. Unit tests: media counted once, articles cited by no sentence, surplus of 0, 1 and 2, plurals, every cell of the table of D7.
- [x] 5.3 `StoryRow` and `SourceLinks` (D6). Scenarios of `edition-screen`: « Two articles of one media count for one », « Each sentence opens its articles », « Two articles of one media are told apart », « An event without text shows its titles and links », « Unfolding an event leaves the others », « Only the two highest levels are written », « A tech event shows its topic », « A tech watch without topics has no front page », « Another kind of link is not a link », « A link that cannot be opened says so ».
- [x] 5.4 `EditionView`: header, sections, surplus, empty sections, end. Scenarios: « A busy day folds its surplus », « One event more is shown », « A poor day is short and says so », « An edition of titles says so », « An empty edition has nothing to finish ».
- [x] 5.5 `tester`: accessibility. Scenarios: « An event is one button that tells its state », « A link says where it goes », « A long title is whole where it is read ».
- [x] 5.6 `doc-keeper`: `docs/dev/conventions-app.md` (organisation, the one test of a web link, the title of four lines among the exceptions to Dynamic Type). Verify `make check`.

## 6. Aujourd'hui (`mobile-dev`)

- [x] 6.1 `ReviewBlock` on one line. Scenario of `today`: « The review is one row with its whole text »; the scenarios of its two requirements still pass.
- [x] 6.2 `EditionBlock` in `TodayScreen` (D6, D7). Scenarios: « Aujourd'hui is in order », « Nothing to read », « Nothing to read under the review block », « An edition to read is something to read » (`today`); « An edition is shown by its titles », « Midnight does not take the edition away », « From five o'clock the new edition is awaited », « An unreachable server does not say there is no edition », « A day without edition says so after noon », « The day of the edition is the one of Paris », « Without any edition nothing is shown » (`edition-screen`).
- [x] 6.3 « J'ai terminé », the folded line, the return to the top, the focus of VoiceOver (D5, D6). Scenarios: « The readings move up once the edition is finished », « Reaching the end does not make the edition read », « An edition read on the other iPhone is one line », « An edition read can be opened again », « The end of the reading is told once ».

## 7. The previous mornings (`mobile-dev`)

- [x] 7.1 Routes `editions/index.tsx` and `editions/[date].tsx` in the stack of Aujourd'hui, their two screens, the line « Matins précédents » (D8). Scenarios: « A previous morning is read offline », « Without another morning there is no line », « A morning that is gone says so », « Every control of the edition is tall enough ».
- [x] 7.2 `doc-keeper`: `docs/spec-v1.md` (« Application mobile »: Aujourd'hui, the two screens, the states; « Édition du matin », which says that no screen shows the editions yet), `docs/dev/conventions-app.md` (routes), `app/CLAUDE.md`, section 12 of `docs/runbook-nas.md` (« Rien n'est visible dans l'appli » is no longer true). Verify `make check-docs`.

## 8. Integration checks

- [x] 8.1 `make check` is green. `git grep -n "console\." app/src/features/edition app/src/features/offline` holds no log, and `git diff infra/ app/package.json backend/go.mod` is empty.
- [x] 8.2 On the simulator (iPhone 18 Pro), against a local backend with fictional editions: a typical, a poor, a busy and an empty day, an edition of titles; light, dark, the largest text size, reduced motion; « J'ai terminé » from the bottom of the page, its return to the top and where VoiceOver then is; the backend stopped, then started again; a second simulated copy that learns that the edition was read. Real deletion with `expo-sqlite` (D4), which jest proves on `node:sqlite` only: two editions in the copy, one deleted on the backend, a sync, the app killed then opened again (the simulator follows the date of the Mac, so its seven days are not waited for), then `grep -a` of a deleted title and of a deleted link in `hippo-cache.db`, `-wal` and `-shm` (`Library/Caches/SQLite` of the app's container) finds nothing, while a title still kept is found. **Done on 2026-12-16 and 17**, with the finish from another device and the passing of midnight besides. **Not seen there**: VoiceOver, reduced motion and a stopped backend, which only jest covers.
- [x] 8.3 `code-reviewer`, `/web-design-guidelines` and `/review-animations` on the uncommitted diff, findings settled, then `/opsx:verify`.
- [x] 8.4 At the archive: the Purpose of `news-edition` (« Nothing of it goes through the API yet »), `today`, `offline-cache`, `offline-writes` and `user-isolation` (the other user's state) follow the change; E8-03 done in `docs/backlog.md`.
- [x] 8.5 Just before merging: `main` merged into the branch, `00021` and the version of the contract changed if taken, `make generate`, the CI green again; no deferred merge while another open pull request carries a migration.
- [x] 8.6 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

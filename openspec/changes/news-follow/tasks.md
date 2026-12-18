# Tasks

Tests first: each scenario is one test, written, seen failing, then made to pass, and bears its name. D1 to D17 are the decisions of `design.md`. Every title, medium and link in a test is fictional (ADR-0027). Each group ends with its module's checks green. The numbers (migration 00027, contract 0.18.0, ADR-0048, prompt versions, copy 6, queue 5) are those of `main` on 18 December 2026 and are settled again in 9.4.

## 1. Rules, vocabulary, decision, contract and migration

- [x] 1.1 `docs/metier.md`: RG-128 and RG-129 added, RG-92, RG-114, RG-115, RG-118, RG-121, RG-122 and RG-124 completed, in the wording of « Rules to write » (the previous mornings as Ghislain answers Open Question 1); `docs/glossary.md`: the terms of « Vocabulary », through `domain-modeling`; ADR-0048 written by `/new-adr` (D2), and listed in `docs/adr/README.md`; E8-06 in progress in `docs/backlog.md`. Verify `make check-docs`.
- [x] 1.2 `api/openapi.yaml` (D3 to D5): the tag `follows`; `listFollows`, `getFollow`, `followEvent`, `changeFollow` with their statuses; `FollowList`, `FollowHead`, `FollowOrigin`, `Follow`, `FollowStep`, `NewFollow`, `FollowChange`, `EditionFollow`; `Edition.followed` and `followed_quiet`, `EditionStory.follow`, `EditionSentence.kind`; the conventions (a follow is a ULID chosen by the app); the meaning of `news-limit` and `ai-refused`; version 0.18.0. `make generate`, `make lint-api`, `make check-generated`.
- [x] 1.3 `00027_news_follow.sql` (D2, D11) and `latestVersion`. Tests on the pinned driver: `json_valid` refuses a body that is not JSON; the composite keys refuse a step and a link of another user; `NO ACTION` refuses deleting a follow that an edition links; the editions kept answer `followed_quiet` 0 and their sentences `fact` (« An edition without follows has no next step »).

## 2. Backend: following

- [x] 2.1 `store/follows.go`: create from an event of an edition (D3, D4), the step copied (D2), the count of 10 and the refusals in the writing transaction; `Follows`, `Follow`. Scenarios of `news-following`: the three of « An event of an edition is followed by its place », the three of « Following is applied once », the two of « An event that no medium lets the AI read cannot be followed », the two of « Ten events are followed at most », the three of « An event that is not there is not found ».
- [x] 2.2 The stop and the taking up again (D4). The three scenarios of « A follow is stopped and taken up again ».
- [x] 2.3 `httpapi/follows.go`, `problem.go` (`news-limit`, `ai-refused` for the follows). The three scenarios of « The follows and their threads are read », the two of « The follows of another user are out of reach »; the isolation sweep gains the four operations.
- [x] 2.4 `PurgeFollows`, called by `cmd/hippo/maintenance.go` right after `PurgeEditions` (D11). The three scenarios of « A stopped follow is deleted thirty days later, after its editions », « The routes of the items answer nothing of a follow », « Following and reading log no content ».
- [x] 2.5 `docs/spec-v1.md` (data model, API, the follows), `docs/dev/conventions-backend.md` if a rule appears, the mandatory tests of `docs/dev/testing.md` (isolation and RG-12 for the follows).
- [x] 2.6 `code-reviewer` on the slice, then the commit.

## 3. Prompts and their schemas (through `prompt-engineer`)

- [x] 3.1 `docs/prompt/edition/sort-prompt.md` version 2 and its history, `sort-general.schema.json`, `sort-tech.schema.json`: `followed` in the request, `follows` on an event (D6, D7). The fixed part stays under 8,000 bytes (`make check-schemas`).
- [x] 3.2 `write-prompt.md` version 4 and its history, `write-events.schema.json`: `previous`, which is never a source, what is new first, `disagreement` for a next step only, who affirms what, two media (D8). The fixed part stays under 8,000 bytes: what is trimmed elsewhere is listed in the history.
- [x] 3.3 `docs/prompt/edition/README.md`: the two requests and their answers with fictional examples, the table of the checks (next step, disagreement), the trial and its criteria (D15). `make generate`, `make check-generated`.

## 4. Backend: the edition

- [x] 4.1 `store.ActiveFollows`, read at the start of the try (D10); `edition.Store` gains it. Scenario « A follow made during the edition counts from the next one ».
- [x] 4.2 `followed` in both sorting requests, the titles of a step without text checked by the `Sites` of the try, the tech watch without the follows the general news continued (D6). The four scenarios of « The sorting is told the last step of each followed event ».
- [x] 4.3 `readSorting` reads `follows`; `tie`, `hasNews`, `generalNews`, `techWatch` and the steps (D7). The seven scenarios of « A next step enters on its own terms ».
- [x] 4.4 `Keep` for both sections when the user follows something (D12). The three scenarios of « A request stays under its size limit ».
- [x] 4.5 `previous` in the writing request; `disagreement` read and checked, the facts first (D8). The scenario of « The writing of a next step is told its previous step », the four of « A disagreement is told for a next step, from two media ».
- [x] 4.6 `shorten` over the steps last (D9). The two scenarios of « An edition reads in six minutes at most ».
- [x] 4.7 `SaveEdition`: the steps after the other events of their section, their link, their copy, the head of their follow, the quiet mornings, the stop at 14, `followed_quiet`, `kind`, in its one transaction (D10, D11). The two scenarios of « A next step is added to its thread with the edition », the five others of « A follow stops by itself after fourteen quiet mornings », the two of « An edition is saved whole or not at all ».
- [x] 4.8 `KeptEdition` and `getEdition`: `followed`, `follow` with `previous`, `kind`, `followed_quiet` (D5). The three scenarios of « The next steps of the followed events are answered apart », the one of « A sentence tells whether it is a disagreement », the three of « An edition tells how many followed events had nothing new ».
- [x] 4.9 The log lines (D10, D16). The two scenarios of « The logs of the edition hold no content »; the reason `disagreement` in the log of the writing.
- [x] 4.10 `docs/spec-v1.md` (« Édition du matin »: the follows, the next steps, the purge), `docs/prompt/edition/README.md` if the code deviates from it.
- [x] 4.11 `code-reviewer` on the slice, then the commit.

## 5. The trial

- [x] 5.1 `cmd/tryedition -follow N`: the follows after the first morning, the report of « Tu suis », of the follows without step and of their near events (D15). Unit tests on fictional articles: the follows chosen, the report, the dry run.
- [x] 5.2 The dry run (`make try-edition DRY_RUN=1 … -follow 3`) on 15 and 16 December 2026, the base of articles ending on 16 December at 17:36 UTC: 0.049 $ likely, 0.147 $ at most, under the 0.2035 $ the ledger leaves.
- [x] 5.3 The paid run, agreed on 18 December 2026 within 0.20 $ (Q6); Ghislain reads the report. A false next step, a disagreement its sources do not support or anything of the trap sends the prompts back to 3.1 or 3.2. The figures, without any real title, in the table of `docs/prompt/edition/README.md`.

## 6. App: the copy and the queue

- [x] 6.1 `schema.ts` version 6 (D13) and the fixture of the older copies. The three scenarios of « The follows follow the life of the copy ».
- [x] 6.2 `offline/follows.ts`, the refresh after the editions, `useFollows`. The four scenarios of « The copy holds the followed events and their threads », the two of « The follows never prevent the library from syncing ».
- [x] 6.3 `queueSchema.ts` version 5, `queue/FollowWrites.ts`, the replay after the finishes, the overlay (D13). The four scenarios of « The gestures on the followed events are queued and shown at once », the four of « A gesture the server refuses is dropped and said once », the two of « The queue keeps what waits when it learns the follows ».
- [x] 6.4 What is followed, read and never stored (D13). Unit tests: the origin, a step, a creation waiting, a stop waiting, an edition made again.

## 7. App: the edition

- [x] 7.1 `FollowRow` in `features/follow`, drawn by `StoryText` under `KeepRow` (D14). The five scenarios of « An event is followed from its unfolded text », the three of « « Suivre » says when it cannot follow », the three of « « Ne plus suivre » stops at once, and the follow can be taken up again ».
- [x] 7.2 « Tu suis » in `EditionView`, the count of the events (D14). The scenario « The next steps come first and are counted » and the two others of « The edition is scanned by its titles and has an end », the five of « « Tu suis » holds the next steps and says what stayed quiet ».
- [x] 7.3 `StepText` and `Disagreement` (D14). The two scenarios of « An unfolded next step shows what the media disagree on and what came before ».
- [x] 7.4 The line « Nouvelles suivies · N » in `EditionBlock`. Its two scenarios.
- [x] 7.5 The other session of « Aujourd'hui » told of the files touched (design, « What it touches »).

## 8. App: the list and the thread

- [x] 8.1 Routes `(today)/follows/index.tsx` and `follows/[id].tsx`, `FollowsScreen` (D14). The two scenarios of « The list of the followed events tells what moved ».
- [x] 8.2 `ThreadScreen` (D14). The three scenarios of « The thread is read without network ».
- [x] 8.3 Accessibility: the two scenarios of « Following is usable with VoiceOver and at any text size ».
- [x] 8.4 `docs/spec-v1.md` (« Application mobile », « Hors ligne »), `docs/dev/conventions-app.md` (the copy and the queue gain the follows).

## 9. Integration checks

- [x] 9.1 `make check` is green; no log in the app's folders touched; `git diff` of `infra/`, `app/package.json` and `backend/go.mod` is empty.
- [x] 9.2 On the simulator (iPhone 18 Pro), against a local backend with fictional editions and follows: follow, stop, take up again, without network then with it; « Tu suis » with a step, a disagreement and the quiet line; the list and the thread; light, dark, the largest text size.
- [x] 9.3 `code-reviewer`, `/web-design-guidelines` on the diff, findings settled, then `/opsx:verify`.
- [ ] 9.4 Just before merging: `main` merged into the branch, the numbers of the migration, the contract, the ADR, the prompts, the copy and the queue settled against `main` and the open pull requests, the CI green again.
- [ ] 9.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

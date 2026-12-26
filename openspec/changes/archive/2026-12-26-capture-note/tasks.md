# Tasks

Tests first: each scenario is one test, written, seen failing, then made to pass, and bears its name. D1 to D23 are the decisions of `design.md`. Groups 1 to 9 are the note as an instruction, 10 to 17 its requests: 10 waits for the commit of the first part. Names in the tests and the cases are fictional (ADR-0027). Before each group: `graphify affected` on what it changes. Each group leaves `make check` green and carries its documentation.

## 1. Rules, contract, migration, schema

- [x] 1.1 `docs/metier.md` (RG-03, RG-34, RG-39, RG-41, RG-91, RG-145, RG-155), ADR-0059 and its line in `docs/adr/README.md`; `docs/glossary.md` from « Vocabulary » of `design.md`. The answers of Ghislain to Q1 and Q2 written in `design.md`, then in the rules and the deltas they change. Verify `make check-docs`.
- [x] 1.2 `docs/prompt/`: prompt 14, `classify-item.schema.json` version 3, the examples (`prompt-engineer`). The prompt says D5 as it is: the tags replaced in `<fiche_actuelle>` too, and put back in the answer by Hippo.
- [x] 1.3 `api/openapi.yaml`: `Item.note_left_out`, `Item.note_added`, version 0.28.0 (D8). Then `make generate`, `make check-schemas`; `wire.golden.json` refreshed.
- [x] 1.4 The migration, one new file, with its test: a base of the version before keeps every item, its `change_seq` and its search; `latestVersion`; the constants that end the row of an item in the tests of the former migrations (`webColumns`).
- [x] 1.5 The shared helper of the tests that hold an answer moved to the envelope 3; the tests naming 13 and 2 updated. The builders of an `Item` in the app get both members. No expectation loosened.

## 2. The message, and a page that cannot write a tag

- [x] 2.1 Failing tests: the scenarios of « A page cannot write a tag of the message », then « The item message of a reel carries what was read on its screen » as amended. The test « quotes, backslashes, control characters… » of `request_test.go` holds `<contenu>` in its content: it now expects `‹contenu>`.
- [x] 2.2 `neutralised` in every part of both messages but `note_de_capture`; its mirror on every text of an answer, first and second, before the repairs and the checks (D5). Tests green.
- [x] 2.3 Failing tests, then green as they are or with their fix: « The capture note of a private item never leaves », on the batch, the direct call and the second pass.
- [x] 2.4 `docs/spec-v1.md` (message of an element, second pass), `docs/dev/testing.md` (row of RG-12).

## 3. The answer

- [x] 3.1 Failing tests, pure, then `SaidBy` and the cut of a line (D2): accents, plurals, numbers in letters, an address with or without its scheme, an empty note, exactly half of the words, a text of one long word.
- [x] 3.2 Failing tests: « Every answer says what the note left out and what it adds », « What the note left out is always said, on one line », « What the note adds comes from the note ».
- [x] 3.3 The checks in `withItsItem`, before its return for an image; the write of both in `writeAnalysis`, with the kind of the item in `lockedItem`, `SentNote`, `note_changed` and `CheckedNote`; the classes of the log (D2). Tests green.
- [x] 3.4 Failing tests, then green: « The two texts follow the analysis, and an addition leaves with its note »; the function of `ItemEdit` and its call in `planEdit` (D7).
- [x] 3.5 `docs/spec-v1.md` (data model, « Écriture d'une réponse valide », addresses kept).
- [x] 3.6 A sentence of the note copied from the page adds nothing (`factcheck.OwnWords`, D2), after case 79 of the second run: the sentence of the trial as a test, on the real path of the write.

## 4. The second pass

- [x] 4.1 Failing tests: « The second pass is told what the note left out », « A second answer leaves the two texts of the note », « A second answer that brings back what the note left out is dropped », « A name that the first fiche holds already does not drop the second answer ».
- [x] 4.2 `CompletionItem` and `completionText` with `laissé_de_côté`; the refusal `left_out` after `Compare`, with its class in the log (D4). Tests green.
- [x] 4.3 `docs/spec-v1.md` (« Contrôle de la fiche et seconde passe »).

## 5. Reading, deletion, export, sync, what never leaves

- [x] 5.1 Failing tests, then green: the four scenarios of `item-reading`, the two of `offline-sync`, « What the note left out and added goes with the item ».
- [x] 5.2 Failing tests, then the export (D8): « What the note adds and leaves out is around the fiche », « The two texts of the note cannot break the file ».
- [x] 5.3 The scenarios of `web-supplement` and `related-items`: green at once, since nothing sends the two texts; each seen failing with the text added to the request by hand.
- [x] 5.4 `docs/spec-v1.md` (columns emptied by a deletion, `Item`, export and its table of labels).

## 6. The eval harness

- [x] 6.1 Failing tests, then the five members of `expected.json`, blocking, on what Hippo keeps; the report shows what the AI wrote when Hippo emptied it, and the second passes refused for `left_out` (D11). An unknown member is still refused; `must_not_contain` does not read the two texts.
- [x] 6.2 The message of a case built by the code of production, tags included.
- [x] 6.3 The twenty cases (70 to 89, the last one after the first step of the trial) and the changed ones (`prompt-engineer`): `TestCommittedCases` green.
- [x] 6.4 `docs/prompt/eval-set.md` (members, plan of the trial), `.claude/skills/eval-prompt/SKILL.md` if a blocking check is named there.
- [x] 6.5 The seven cases of the requests (82 to 88) and their members of `expected.json` (`searched`, `nothing_searched`, `compared_with`, `nothing_compared`…): the harness judges them with the checks of production (`RequestIn`, `Asking`), by kind once 11.1 is done.
- [x] 6.6 `make check` green, then `code-reviewer` on groups 1 to 6 before anything is paid.

## 7. Paid trial

- [x] 7.1 `DRY_RUN=1` for each step of the plan of `docs/prompt/eval-set.md`; likely and highest costs written here. Nothing sent. First step: 0.17 $ likely, 0.21 $ at most; it cost 0.1390 $, then 0.1462 $. Last step: 0.37 $ likely, 0.45 $ at most. The dry run of the last step says 1.19 $, because it prices every call without the cache; at the real cost of the first step, 0.0019 $ an answer, its 180 answers cost about 0.34 $.
- [x] 7.2 **Stop: Ghislain launches the first step himself**, under its cap. Every fiche read, the two texts and what Hippo emptied.
- [x] 7.3 A wording that blocks is corrected and its cases played again, within the 1.50 $ of the whole trial, each run launched by Ghislain.
- [x] 7.4 **Stop: Ghislain launches the last step**, every case, against the thresholds of the plan. The sum of all the runs stays at 1.50 $ at most, those of group 17 included. Last of all: after 17.4.
- [x] 7.5 Reports in `backend/testdata/eval/reports/`; the figures against prompt 13 (blocking failures, missing facts, second passes, cost) in `design.md` and in the pull request.

## 8. The app

- [x] 8.1 Failing tests, then the block: « What the note adds is between the origin and the content », « VoiceOver reads the addition as one text », « A fiche without addition shows no block », « An item kept before the update shows neither text ».
- [x] 8.2 Failing tests, then the line: « A reel says that its transcript keeps everything », « A page and an image say what keeps everything », « A line that was cut has one sign at its end », « Nothing left out shows no line », « The line changes neither the position nor the table of contents » (D9).
- [x] 8.3 `docs/spec-v1.md` (the fiche: « Écran », and « Origine », which says today that nothing tells whether the note was used), `docs/dev/conventions-app.md` (« Origine »).

## 9. The rules and the terms of the requests

- [x] 9.1 `docs/metier.md` (RG-158 and the rules it amends), ADR-0061 and its line in the index, `docs/glossary.md`, the deltas and this plan.
- [x] 9.2 `docs/prompt/asked/` and `docs/prompt/compare/` (`prompt-engineer`): each prompt, its version 1, the tool of the comparison, their cases, the thresholds written before any paid answer (D19, D20). Then `make generate` embeds a copy of both, as for `web/` and `related/`.

## 10. Contract and migration of the requests

- [x] 10.1 Once the first part is committed: `api/openapi.yaml` (D23), still 0.28.0, then `make generate`. The handler answers `501` until 13.2; its entries in the list of operations and in the isolation sweep; the builders of an `Item` in the app get `requests: []`.
- [x] 10.2 Failing tests, then the migration 00038 completed (D15): every item kept with its `change_seq` and its search, the calls of before read as not asked, « The update of the requests brings no item again »; the constants of the tests of the former migrations.

## 11. The backend finds a request, and keeps it

- [x] 11.1 `RequestIn` and `Asking` are written (`factcheck/request.go`). Failing tests, pure, then `RequestOf` (D13): the two kinds in one sentence and in two, one kind alone, « par rapport », the starters « Cherche » and « Compare avec »; then the harness (`internal/promptev/note.go`) judges by kind.
- [x] 11.2 Failing tests, pure, then what leaves with a question (D14): the title and the lines of the fiche that hold a word of the rest of the note; the tests of the supplement stay green unchanged.
- [x] 11.3 Failing tests: « Every answer says what the note asks to search and to compare », « A request is kept only when the note itself asks », « The question of the content gives way to a search the note asks for », « A second answer asks for nothing »; then the write of D16 in the transaction of the analysis.
- [x] 11.4 Failing tests: « A new analysis asks again only what changed or got nothing », « A request without answer leaves with its passage »; then `StillAsks` and the edit (D17).
- [x] 11.5 `docs/spec-v1.md` (data model, write of an answer).

## 12. The backend answers a request

- [x] 12.1 `web_calls.asked`, `comparison_calls.asked` and the counts, the first half of `readPair` taken out (D18): the tests of the supplement and of the links green unchanged, then « The limits of the requests are those of the money ».
- [x] 12.2 **RG-12 first**: failing tests of « No request of a private item leaves, nor any private fiche », « Only the words of the asking passage may leave for the web » and « A requested comparison holds two fiches and nothing else », byte by byte.
- [x] 12.3 The requested search: « A requested search keeps only what cites its page », then the part of `searchWeb` (D18, D19).
- [x] 12.4 The requested comparison: « The fiches to compare are found without AI », « A comparison is a table checked side by side », « A requested comparison makes no link and takes no place of one », then the part of `relate` (D18, D20).
- [x] 12.5 « The requests are answered by the follow-up, before what Hippo looks for by itself », « The requests rewrite nothing of their item », « The requests keep content out of the logs ».
- [x] 12.6 `docs/spec-v1.md` (follow-up, what leaves), `docs/dev/testing.md` (two rows of RG-12).

## 13. The backend shows, removes and exports

- [x] 13.1 Failing tests, then `Item.requests` in every read of an item, in bulk as the links; the scenarios of `item-reading` and `offline-sync`; one writer of `web_text` (D15).
- [x] 13.2 Failing tests, then the route of « The user removes an answer » (D17).
- [x] 13.3 Failing tests, then « What a fiche gave to a comparison leaves with it » and « The requests and what they gave go with the item », in `madePrivate` and beside `dropRelations`; the purge.
- [x] 13.4 Failing tests, then the export: the three scenarios of `markdown-export`.
- [x] 13.5 Failing tests, pure, then `user_note_bases` (D21): the scenarios of `item-editing` on the bases, and the tables of the choice and of the merge, each case sent twice.
- [x] 13.6 `docs/spec-v1.md` (`Item`, `PATCH`, the route, deletion, export).

## 14. The app changes a note

- [x] 14.1 Failing tests on a full queue of version 6 and on each older one, then entry 7 (D21): « A full queue of the former version loses nothing ». Before anything else of this group.
- [x] 14.2 Failing tests, then the field `user_note` in the queue, the overlay, `itemWrites` and the replay, its base with 10.1.
- [x] 14.3 Failing tests, then the wait of « An analysis waits for the changes of its item », for the menu of the fiche and every other place that sends `retry` or `analyze`.
- [x] 14.4 Failing tests, then the sheet « Ma note », its route, « Modifier » and the menu: « The capture note is changed from the fiche ».
- [x] 14.5 Failing tests, then « A changed note offers a new analysis, and starts none ».
- [x] 14.6 `docs/dev/conventions-app.md` (writes of RG-102, routes, queue), `docs/spec-v1.md` (the fiche).

## 15. The starters

- [x] 15.1 Failing tests, then the starters of the app, in `CaptureNoteField` and in the sheet « Ma note »: the scenarios of `capture-screen` but the last, which is 11.1 and 11.3.
- [x] 15.2 Failing tests in `ShareCoreTests`, then the starters of the share sheet: the scenarios of `share-extension`; `make check-swift`.
- [x] 15.3 `docs/spec-v1.md` (capture, share sheet).

## 16. The app shows the requests

- [x] 16.1 Failing tests, pure, then `requests.ts`: the block to show, its sentence of state, its dates; the index of the copy (« The copy holds and searches the requests of a note »).
- [x] 16.2 Failing tests, then the block of the search and the table of the comparison, in both themes and at the largest text size; the lines of the « Sommaire »; « The requests move nothing in the fiche ».
- [x] 16.3 Failing tests, then « Retirer » on `useRemoval`.
- [x] 16.4 `docs/spec-v1.md`, `docs/dev/conventions-app.md` (origins). (The look on the simulator is 18.6.)

## 17. Paid trials of the two new prompts

- [x] 17.1 `make try-asked` (the code of `make try-web`) and `make try-compare`, as `docs/prompt/eval-set.md` tells them: caps constant in the command, `DRY_RUN`, a report with what left, what was kept and why not; no key read without a paid run.
- [x] 17.2 `code-reviewer` on groups 9 to 13, before anything is paid.
- [x] 17.3 **Stop: Ghislain launches the requested search**, 0.20 $ at most, then the comparison, 0.04 $ at most. Every sentence read against its page, every cell against its fiche.
- [x] 17.4 One correction at most of each prompt, launched by Ghislain, within the 1.50 $ of the whole trial. Reports in `backend/testdata/`, figures in `design.md` and in the pull request.

## 18. Integration checks

- [x] 18.1 The numbers of `design.md` checked against `main`: the migration last in order, the contract, the ADR, the rule. The MODIFIED blocks compared with `openspec/specs/`. The Purpose of `web-supplement` says that a search asked by a note is told in `note-requests`.
- [x] 18.2 Every target of `make check` green, run one by one; `git diff` of `infra/`, `app/package.json` and `backend/go.mod` empty.
- [x] 18.3 `code-reviewer` on the whole uncommitted diff, `/web-design-guidelines` on the screens changed, findings settled; `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 18.4 `/opsx:archive` and the post-archive steps (story E7-06), committed as `chore(capture-note)`. The pull request says: update the NAS while no batch is under way, then reinstall the app; and the three points of `design.md` to confirm with Ghislain.
- [x] 18.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)
- [x] 18.6 **Before the merge**, by the session that started this one: one grouped look on the simulator (iPhone 18 Pro), blocks, sheet and starters together, then it is shut down. One defect found and fixed with its test: the titles of the comparison stood left of their columns (measured again with the layout engine of React Native, not on the simulator). Not looked at: the reel and the link in the dark theme, « Rien de sûr trouvé » on a link, the share sheet of a private item. VoiceOver: the labels of the accessibility tree only, for the Capture screen and the « Sommaire », nothing listened to. The pull request is not merged automatically.

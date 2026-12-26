# Tasks

Tests first: each scenario is one test, written, seen failing, then made to pass, and bears its name. D1 to D12 are the decisions of `design.md`. Names in the tests and the cases are fictional (ADR-0027). Before each group: `graphify affected` on what it changes. Each group leaves `make check` green and carries its documentation.

## 1. Rules, contract, migration, schema

- [ ] 1.1 `docs/metier.md` (RG-03, RG-34, RG-39, RG-41, RG-91, RG-145, RG-155), ADR-0059 and its line in `docs/adr/README.md`; `docs/glossary.md` from « Vocabulary » of `design.md`. The answers of Ghislain to Q1 and Q2 written in `design.md`, then in the rules and the deltas they change. Verify `make check-docs`.
- [ ] 1.2 `docs/prompt/`: prompt 14, `classify-item.schema.json` version 3, the examples (`prompt-engineer`). The prompt says D5 as it is: the tags replaced in `<fiche_actuelle>` too, and put back in the answer by Hippo.
- [ ] 1.3 `api/openapi.yaml`: `Item.note_left_out`, `Item.note_added`, version 0.28.0 (D8). Then `make generate`, `make check-schemas`; `wire.golden.json` refreshed.
- [x] 1.4 The migration, one new file, with its test: a base of the version before keeps every item, its `change_seq` and its search; `latestVersion`; the constants that end the row of an item in the tests of the former migrations (`webColumns`).
- [ ] 1.5 The shared helper of the tests that hold an answer moved to the envelope 3; the tests naming 13 and 2 updated. The builders of an `Item` in the app get both members. No expectation loosened.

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

- [ ] 6.1 Failing tests, then the five members of `expected.json`, blocking, on what Hippo keeps; the report shows what the AI wrote when Hippo emptied it, and the second passes refused for `left_out` (D11). An unknown member is still refused; `must_not_contain` does not read the two texts.
- [ ] 6.2 The message of a case built by the code of production, tags included.
- [ ] 6.3 The twelve cases and the changed ones (`prompt-engineer`): `TestCommittedCases` green.
- [ ] 6.4 `docs/prompt/eval-set.md` (members, plan of the trial), `.claude/skills/eval-prompt/SKILL.md` if a blocking check is named there.
- [ ] 6.5 `make check` green, then `code-reviewer` on groups 1 to 6 before anything is paid.

## 7. Paid trial

- [ ] 7.1 `DRY_RUN=1` for each step of the plan of `docs/prompt/eval-set.md`; likely and highest costs written here. Nothing sent.
- [ ] 7.2 **Stop: Ghislain launches the first step himself**, under its cap. Every fiche read, the two texts and what Hippo emptied.
- [ ] 7.3 A wording that blocks is corrected and its cases played again, within the 1 $ of the whole trial, each run launched by Ghislain.
- [ ] 7.4 **Stop: Ghislain launches the last step**, every case, against the thresholds of the plan. The sum of all the runs stays at 1 $ at most.
- [ ] 7.5 Reports in `backend/testdata/eval/reports/`; the figures against prompt 13 (blocking failures, missing facts, second passes, cost) in `design.md` and in the pull request.

## 8. The app

- [x] 8.1 Failing tests, then the block: « What the note adds is between the origin and the content », « VoiceOver reads the addition as one text », « A fiche without addition shows no block », « An item kept before the update shows neither text ».
- [x] 8.2 Failing tests, then the line: « A reel says that its transcript keeps everything », « A page and an image say what keeps everything », « A line that was cut has one sign at its end », « Nothing left out shows no line », « The line changes neither the position nor the table of contents » (D9).
- [x] 8.3 `docs/spec-v1.md` (the fiche: « Écran », and « Origine », which says today that nothing tells whether the note was used), `docs/dev/conventions-app.md` (« Origine »).

## 9. Integration checks

- [ ] 9.1 The numbers of `design.md` checked against `main`: the migration last in order, the contract, the ADR, the rule. The MODIFIED blocks compared with `openspec/specs/`.
- [ ] 9.2 `make check` green; `git diff` of `infra/`, `app/package.json` and `backend/go.mod` empty.
- [ ] 9.3 `code-reviewer` on the whole uncommitted diff, `/web-design-guidelines` on the screens changed, findings settled; `/opsx:verify`: every scenario of the deltas named by a test.
- [ ] 9.4 `/opsx:archive` and the post-archive steps (story E7-06), committed as `chore(capture-note)`. The pull request says: update the NAS while no batch is under way, then reinstall the app.
- [ ] 9.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

# Tasks

Tests first: each scenario is one test, written, seen failing, then made to pass, and bears its name. D1 to D12 are the decisions of `design.md`; its appendices A and B hold the exact texts. Names in the tests and the cases are fictional (ADR-0027). The change is written on the server of `secondary-categories`, merged into this branch, and is itself merged once `content-type-create`, `item-covers` and `secondary-categories` are on `main`.

## 1. Rules, migration, prompt and schemas

- [x] 1.1 `main` merged into the branch; numbers of the migration, the prompt and the envelope checked; the MODIFIED blocks of the deltas compared with `openspec/specs/`.
- [x] 1.2 `docs/metier.md`: the rules and the two tables, word for word from `design.md`. `docs/glossary.md`: section « Vocabulary ». `docs/backlog.md`: E9-10, and the review of the whole library as a story to frame. Verify `make check-docs`.
- [x] 1.3 `00035_analysis_subjects.sql` (D7, D8) (« Numbers to verify at the merge » of `design.md`) and `latestVersion`; failing tests first: the three scenarios of « The starting descriptions reach the users who have none », the migration and `startingTree` compared text by text, a base of version 34 that keeps every item.
- [x] 1.4 `docs/prompt/`: apply appendix A (command in `design.md`), then `make generate`, `make check-schemas`; `wire.golden.json` refreshed.
- [x] 1.5 Fixtures of the tests that hold an answer moved to the envelope 2 through one shared helper; the tests naming the versions 12 and 1 updated. No expectation loosened.

## 2. The message and the format of a corrected type

- [x] 2.1 Failing tests: the new scenarios of « The item message describes the item by its form », « A response is validated in a fixed order… », « An item changed during the call… », « A reanalysis keeps what the user set », « An answer naming a merged type… » and « A type without a format of its own… ».
- [x] 2.2 `elementText` and the reads of the batch, the immediate analysis, the answer asked again and the second pass (D3); `checkType` on the corrected type (D4). Tests green.

## 3. The référentiel

- [x] 3.1 Failing tests, privacy first: « A private item is in no category line » on the four paths, then every scenario of « The référentiel shows what each category holds » and « A title that became private never leaves ».
- [x] 3.2 The query of the numbers and titles, filtered by `user_id`, `is_private`, `link_only`, `deleted_at` and the presence of a fiche; the lines (D1); the ids kept with the référentiel and read again in the transaction of the batch and before each direct call (D2). Tests green.
- [x] 3.3 The changed scenarios of « The référentiel lists types and categories… », « The starting content types… » and « Every user starts with the tree… »; `startingTree` with its 15 descriptions.

## 4. The answer

- [x] 4.1 Failing tests: « Every answer gives… », « An answer files an item in three categories at most », « An analysis keeps one to three subjects… », « An analysis keeps the question to search… », « The second pass changes neither… », the deletion scenario.
- [x] 4.2 The filing, in `writeAnalysis`, in the order of D5: the lock; the main category final (merge followed, proposal matched by its name); each other id resolved, then filtered, then cut to two; `newFiling` on the final ids; `replaceSecondaryCategories` even with an empty list; one transaction, one `change_seq`. No bound added to `newFiling` nor to `replaceSecondaryCategories`; the comment of `filing` corrected. Tests green.
- [x] 4.3 The subjects, with `naming.CategoryKey` (D6); the question and the words of the capture note alone, one exported function with its own table test, that `web-supplement` will use again: accents, case, numbers, short words, an empty note, the title that is no source. Deletion and purge; the counter of the log. Tests green.
- [x] 4.4 `maxExtraSections` removed from `schema/move.go`, its test replaced by the two new scenarios of the free sections (D9). A template of the app and the Markdown export are tested with a fiche of nine sections.
- [x] 4.5 The note is compared in one number (D6). The scenarios of the main specs that the starting descriptions and D4 make false have their delta (D8), and the test of each says the same thing.
- [x] 4.6 Review of groups 1 to 4: the question is dropped when the capture note is no longer the one sent, or when it repeats a title of the AI; changing the note clears it; `OnlyInNote` has its own grammatical words (D6).

## 5. The eval harness

- [x] 5.1 Failing tests, then the new members of `input.json` and `expected.json`, the checks 9 and 10 and the figures of the report (D11). An unknown member is still refused. A case that uses none of them sends the same message as before.
- [x] 5.2 Descriptions of the starting types and sub-categories in both frozen trees, pinned again once.
- [x] 5.3 The ten cases of appendix B, the six extended ones; `TestCommittedCases` green. Ghislain agreed on 22 December 2026 that they go into the public repository.
- [x] 5.4 `docs/spec-v1.md` (data model, sending, « Écriture d'une réponse valide », tags of the référentiel, second pass), `.claude/skills/eval-prompt/SKILL.md` (point 9 is blocking). `make check` green, `code-reviewer` on the whole diff. The documents are written (2026-12-23); `make check` and the review are left.

## 6. Paid trial

- [x] 6.1 `make eval-prompt DRY_RUN=1` for both steps; the figures written here. 2026-12-23, nothing sent, no key read: step 1, 16 plays, 0.0927 $ likely and 0.4935 $ at most; step 2, 198 plays, 1.1793 $ likely and 6.2421 $ at most, with the titles of cases 60, 61, 65 and 66. The caps of D12 stop a run long before.
- [x] 6.2 **Stop: Ghislain's yes on step 1**, 0.10 $ at most. Sixteen cases once (command in `design.md`, D12). Read every fiche, the secondary categories, the subjects and the questions, the empty ones too. Launched by Ghislain on 2026-12-23: 16 valid answers out of 16, no blocking failure, 0.0463 $; the result is in D12.
- [x] 6.3 The wordings changed after step 1 (D12) have no trial of their own: step 2 plays every case, and Ghislain launches one command less. A wording that step 2 blocks is corrected, then its cases are played again, within 0.20 $, with his yes. A new field that breaks answers is removed and the rest goes on (D12). First replay launched by Ghislain on 2026-12-23, 0.0462 $: one fault of the type left, step 1 reworded; second replay the same day, 0.0665 $: 36 valid fiches out of 36, no blocking failure.
- [x] 6.4 **Stop: Ghislain's yes on step 2**, 0.60 $ at most. All the cases, three plays each, once. Launched by Ghislain on 2026-12-23: 0.3809 $, gate not met; the result, case by case, is in D12.
- [x] 6.5 Reports in `backend/testdata/eval/reports/`; figures against the gate of D12 and against prompt 12 written in `design.md` and cited in the pull request.

## 7. Integration checks

- [x] 7.1 `make check` green; `git diff` of `infra/`, `app/package.json` and `backend/go.mod` empty.
- [x] 7.2 `code-reviewer` on the whole diff, findings settled; `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 7.3 `/opsx:archive` and the post-archive steps, committed as `chore(analysis-prompt-13)`. The pull request says to update the NAS while no batch is under way.
- [x] 7.4 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

# Tasks

## 1. Prompt, schema, cases

- [x] 1.1 Failing tests: « Every text of an ingredient is asked for in French », « Translated measure is no lost fact » (green at once: it proves RG-39 is no cause).
- [x] 1.2 Prompt 15 and the descriptions of the recipe schema, the measures kept (`prompt-engineer`). `wire.golden.json` refreshed.
- [x] 1.3 Cases 94 to 97, `docs/prompt/eval-set.md`, `TestCommittedFrenchRecipe`, `TestCommittedEnglishContentsInFrench`, `TestCommittedTechnicalTermsStayEnglish`.
- [x] 1.4 `docs/backlog.md`: E7-09, and for later the language of the fiches and a conversion by code.
- [x] 1.5 `make generate`, `app/src/api/schema.gen.ts` included.

## 2. Decisions of Ghislain

- [x] 2.1 The measures: decided by Ghislain on 2026-12-29, the words translated and the measure of the source kept.
- [x] 2.3 Tags and subjects in French too: decided on 2026-12-29. Prompt, envelope descriptions, RG-40, RG-58, tests.
- [x] 2.2 RG-40 made precise in `docs/metier.md`.

## 3. Paid trial

- [x] 3.1 `DRY_RUN=1` for each step, costs written in D5. Nothing sent.
- [x] 3.2 Step 1, agreed on 2026-12-29: played and replayed twice (0.307 $), every fiche of the last replay read. Ghislain accepted the deviations of 96 and 97 (`design.md`, D5).
- [x] 3.3 Step 2, 0.60 $ at most, 1 $ in all: played (0.4563 $) and compared with prompt 14. Cases 55, 68 and 90 played ten more times (0.0519 $), agreed by Ghislain: the rule written before holds. 0.815 $ in all.

## 4. Checks

- [x] 4.1 `make check`, `code-reviewer` on the final diff, `/opsx:verify`. 14 suites of the app ran out of time on a busy Mac in the full run and passed alone (236 tests).
- [x] 4.2 /dod-check passes (make check green, definition of done in docs/dev/workflow.md).

# Tasks

## 1. Prompt, schema, cases

- [x] 1.1 Failing tests: « Every text of an ingredient is asked for in French », « Translated measure is no lost fact » (green at once: it proves RG-39 is no cause).
- [x] 1.2 Prompt 15 and the descriptions of the recipe schema, the measures kept (`prompt-engineer`). `wire.golden.json` refreshed.
- [x] 1.3 Cases 94 to 97, `docs/prompt/eval-set.md`, `TestCommittedFrenchRecipe`, `TestCommittedEnglishContentsInFrench`, `TestCommittedTechnicalTermsStayEnglish`.
- [x] 1.4 `docs/backlog.md`: E7-09, and for later the language of the fiches and a conversion by code.
- [ ] 1.5 `make generate`: the server and the bundled contract are done; `app/src/api/schema.gen.ts` is not, since this preparation may not write under `app/`. `make check-generated` fails until then.

## 2. Decisions of Ghislain

- [x] 2.1 The measures: decided by Ghislain on 2026-12-29, the words translated and the measure of the source kept.
- [x] 2.2 RG-40 made precise in `docs/metier.md`.

## 3. Paid trial

- [x] 3.1 `DRY_RUN=1` for each step, costs written in D5. Nothing sent.
- [ ] 3.2 **Stop**: step 1, on Ghislain's yes. Every fiche read.
- [ ] 3.3 **Stop**: step 2, on Ghislain's yes. Reports compared with prompt 14.

## 4. Checks

- [ ] 4.1 `make check`, `code-reviewer` on the final diff, `/opsx:verify`.
- [ ] 4.2 /dod-check passes (make check green, definition of done in docs/dev/workflow.md).

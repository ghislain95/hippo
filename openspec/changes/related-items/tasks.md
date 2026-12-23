# Tasks

Tests first: each scenario is one test, written, seen failing, then made to pass, and bears its name. D1 to D14 are the decisions of `design.md`, its appendices hold the exact texts. Every name, figure and text of a test or a pair is fictional (ADR-0027). No test reaches Anthropic. The change starts once `analysis-prompt-13` is on `main`; it is not implemented at the same time as `web-supplement`, which touches the same place of the follow-up.

## 1. Rules, decision, contract, migration

- [x] 1.1 `main` merged into the branch; the migration, the contract version, ADR-0053, RG-144, RG-145 and E9-11 checked against `main` and the open pull requests; the MODIFIED blocks compared with `openspec/specs/`; `item_subjects` on `main` as D1 expects it, else D1 says what to do and Ghislain is told
- [x] 1.2 `docs/metier.md` and `docs/glossary.md`, word for word from `design.md`; `docs/spec-v1.md` (scope table). Verify `make check-docs`
- [x] 1.3 `api/openapi.yaml` (D10): `Item.related`, its schema, `removeRelatedItem`, the descriptions of `month_cost_usd` and `analysis_cost_micro_usd`, version 0.26.0; `make generate`, `make lint-api`, `make check-generated`
- [x] 1.4 The least that keeps both sides compiling: `related` answered as an empty list, the operation answered `501`, the complete items of the app's tests carry the member
- [x] 1.5 `000NN_related_items.sql` (D3) and `latestVersion`. Failing tests first: the order of a pair, a link without sentence, a sentence without link and a pair across two users refused by the database; « The update of the links brings no item again ». Docs: the data model of `docs/spec-v1.md`

## 2. The links in the store and the API, without AI

- [x] 2.1 Failing tests, then `WriteRelation` and the reads of one item and of a page (D9, D10): the scenarios of « The detail of an item carries its links », « The sentence of a link is not searched », « A link rewrites neither of its items », and « A new link comes with the next sync »
- [x] 2.2 `RemoveRelation` and `DELETE …/related/{other_id}` through `internal/editing`: the scenarios of « The user removes a link for good » but « A removed link never comes back » and « A link removed while the pair is compared again stays removed »; the operation added to the isolation sweep of RG-90
- [x] 2.3 The one helper of D7 in the three writers of privacy and in the deletion: « A link disappears when one item becomes private », « Sharing a linked item again as private removes its links », « A link goes with a deleted item », « The purge of a deleted item that was linked succeeds »
- [x] 2.4 The export (D12): the scenarios of « An item's file follows a fixed order », private items included. Docs: `docs/spec-v1.md` (routes, export, deletion)

## 3. The candidates

- [x] 3.1 Failing tests on a real SQLite, then `RelatedCandidates` (D2): every scenario of « An analysed item is compared with the fiches that share its subject », « A subject too broad does not link by itself », « Three pairs at most are compared for an analysis, the closest first » and « Links stay within one user », at the level of the store first; a subject with quotes, an operator of FTS5 or only signs is never read as a syntax
- [x] 3.2 The plan of the query on 5,000 items with 15,000 subjects: indexes used, under 50 ms on the Mac; the figure written in design.md

## 4. The guards of a call

- [x] 4.1 Failing tests, then `ReserveComparison`, `SettleComparison` and the sixth part of `monthSpend` (D6): each refusal of the transaction, the budget reached to the micro-dollar, the bounds of 24 hours and of an analysis; « The comparisons are added », « A comparison counts at its real cost », « A comparison without answer keeps its highest cost », « A comparison the service refuses costs nothing »; the nightly guard and the immediate analysis counting the comparisons
- [x] 4.2 Docs: `docs/spec-v1.md` (« Coûts et garde-fous », tables), `docs/dev/conventions-backend.md` (the writers of the total)

## 5. The prompt and the request

- [x] 5.1 `docs/prompt/related/` (D13, appendix A) through `prompt-engineer`; `cmd/schemabundle` assembles it into `internal/analysis/prompt`; `make generate`, `make check-generated`; `docs/prompt/README.md` names it
- [x] 5.2 The body of the request and the reading of the answer (D6, D8): « The notes and the address of the items do not leave », the numbers with their names, no address, the newer text cut at 8,000 characters on a whole line and the older one never, a hostile title that cannot close the frame, the highest cost never under the real one of the pairs of appendix B; every scenario of « The sentence of a link is checked before it is kept »

## 6. The step in the follow-up

- [x] 6.1 **The mandatory test of RG-12 first**, `TestPrivateItemIsNeverCompared` (D6): every scenario of « A private item is never compared » and « The sentence of a link never leaves », seen failing with the last reading taken out; its row in `docs/dev/testing.md`
- [x] 6.2 `relate.go` and its place in `Follow` (D4): the scenarios of « The comparisons follow the analyses, a few at a time », « A service that does not answer is left alone », « The budget is checked and the highest cost reserved before each comparison » and « A link is one sentence that says what the newer item brings »
- [x] 6.3 What changes a link (D7): « A new analysis keeps the links that still hold », « An item public again is linked at the next analysis », « An item deleted during its comparison gets no link », « A removed link never comes back », « A link removed while the pair is compared again stays removed », « A comparison without link does not bring the older item »
- [x] 6.4 The log line (D14): « A follow-up logs figures only ». `make test-backend` with `-race`. Docs: `docs/spec-v1.md` (the follow-up, the related items), `docs/runbook-nas.md` (the line `related items`)

## 7. The trial, with Ghislain's agreement

- [x] 7.1 The first 14 pairs of appendix B with their expected words, a test that loads them (`cmd/tryrelated`) and builds their requests (`TestHighestRelateCost`); a sentence without any of the expected words counts as a missed link; `cmd/tryrelated`, `make try-related` (`DRY_RUN=1`, `PAIRS`, `RUNS`, `MAX_USD`), the cap a constant; `docs/prompt/eval-set.md`. **Ghislain can read the pairs in the pull request; nothing in them is real**
- [x] 7.2 `code-reviewer` on the prompt, the pairs and the command before any paid call; `make try-related DRY_RUN=1`, its figures written in design.md
- [x] 7.3 **Stop: Ghislain's yes on the trial**, 42 plays, 0.02 $ at most. Read every sentence; the gate of D13, the results in design.md, the report committed. Played on 23 December 2026: gate missed, 0.0134 $ (D13)
- [x] 7.4 Gate missed: one correction, version 2 (the facts compared before the sentence, 4 new pairs, a reserve at 1.5 bytes a token), 54 plays, 0.04 $ at most, **with his yes**. Missed again: stop and tell him. Played on 23 December 2026: gate missed by one link on each side, 0.0270 $ (D13). His decision the same day: « Corriger encore »
- [x] 7.5 Last correction, version 3 (what is new first, the same version compared, pairs 19 and 20), 60 plays, 0.04 $ at most, **launched by him**. The gate and what follows are written in D13 before the run; no fourth run. Results in design.md, `prompt.md` and its history, the report committed. Played on 23 December 2026: gate missed by one link on each side, 0.0337 $; version 3 kept by the rule written before, and a check added in the code for a figure the older fiche gives too (D8, D13)

## 8. The app

- [x] 8.1 `related.ts` (pure): the relation, the fold, the absent member, the missing item. Scenarios of « The fiche shows what the other fiches bring »
- [x] 8.2 `RelatedFiches` in the fiche and the titles read by `getFicheEntry` (D11): scenarios of « A link opens the other fiche » and « The links move nothing in the fiche »
- [x] 8.3 The removal: scenarios of « A link is removed from the fiche, with the network »
- [x] 8.4 Docs: `docs/spec-v1.md` (the fiche screen), `docs/dev/conventions-app.md` if a pattern is new. The list « À vérifier sur l'appareil » kept with the next grouped check of the redesign

## 9. Integration checks

- [x] 9.1 `make check` green; `git diff` of `infra/`, `app/package.json`, `backend/go.mod`, `docs/prompt/system-prompt.md` and `docs/prompt/schemas/` empty
- [x] 9.2 `code-reviewer` and `/web-design-guidelines` on the uncommitted diff, findings settled; `/opsx:verify`: every scenario named by a test
- [ ] 9.3 Just before the merge: `main` merged; the reserved numbers settled; `/opsx:archive` and the post-archive steps, committed as `chore(related-items)`
- [ ] 9.4 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

# Tasks

Tests first: each scenario is one test, written, seen failing, then made to pass, and bears its name. D1 to D16 are the decisions of `design.md`, its appendices hold the exact texts. Every name, figure and text of a test is fictional (ADR-0027); only the cases of the paid trial name public products and places. No test reaches Anthropic nor the web. The change starts once `analysis-prompt-13` and `related-items` are on `main`.

## 1. Rules, decision, contract, migration

- [x] 1.1 `main` merged into the branch; the migration, the contract version, ADR-0055, RG-143, E9-12 and the version of the local copy checked against `main` and the open pull requests; the MODIFIED blocks compared with `openspec/specs/`; `items.web_question` on `main` as D1 expects it, else stop and tell Ghislain; the facts of the web search tool read again at the addresses of the design
- [x] 1.2 `docs/metier.md` (RG-143, RG-145, the nine rules amended, section 3) and `docs/glossary.md`, word for word from `design.md`; the scope and the objective of cost in `docs/spec-v1.md`; the status line of ADR-0021 and its row of the index. Verify `make check-docs`
- [x] 1.3 `api/openapi.yaml` (D12): `Item.web_supplement`, its schemas, `removeWebSupplement`, the descriptions of `month_cost_usd` and `analysis_cost_micro_usd`, version 0.27.0; `make generate`, `make lint-api`, `make check-generated`
- [x] 1.4 The least that keeps both sides compiling: `web_supplement` answered null, the operation answered `501`, the complete items of the app's tests carry the member
- [x] 1.5 `000NN_web_supplement.sql` (D10, D11) and `latestVersion`. Failing tests first: « The update of the supplements brings no item again », « The items of before the update are still found », « A change of tag keeps the supplement searched » at the level of the store; the triggers compared with the last ones of `main`, not with those of 00008. Docs: the data model of `docs/spec-v1.md`

## 2. The supplement in the store and the API, without AI

- [x] 2.1 Failing tests, then `WriteWebSupplement` and the reads of one item and of a page (D9, D12): the scenarios of « The detail of an item carries its supplement », « The supplement rewrites nothing of its item », and « A supplement comes with the next sync »
- [x] 2.2 The search (D11): the scenarios of « The supplement is searched »; a test that `items.search_text` never holds a sentence of a supplement
- [x] 2.3 `RemoveWebSupplement` and `DELETE …/web-supplement` through `internal/editing`: the scenarios of « The user removes the supplement for good » but « A removed supplement never comes back » and « A supplement removed during a search stays removed »; the operation added to the isolation sweep of RG-90
- [x] 2.4 `DeleteItem` and the purge: « The supplement goes with its item », « The purge of an item that was searched succeeds »
- [x] 2.5 The export (D14): the scenarios added to « An item's file follows a fixed order ». Docs: `docs/spec-v1.md` (routes, export, deletion, search)

## 3. The cost, the cap, the budget

- [x] 3.1 Failing tests, then the cost of a search: the price of the searches, five times the tokens above 100,000 (D7); « A search counts at its real cost », « A real cost above the highest one is recorded whole »
- [x] 3.2 Failing tests on a real SQLite, then `ReserveWebSearch`, `SettleWebSearch` and one more part of `monthSpend` (D6): each refusal of the transaction, the cap and the last dollar to the micro-dollar, the bounds of 24 hours and of an analysis; every scenario of « The web has its own cap and leaves the end of the budget to the analyses », of « Each user has their own searches », and « The web searches are added »
- [x] 3.3 The default budget of 7 $ (D7): `config.go`, both compose files, the example of `infra/`, the runbook, `docs/spec-v1.md`; the scenarios of « The budget is 7 dollars unless configured ». Verify `make check` on `infra/`
- [x] 3.4 Docs: `docs/spec-v1.md` (« Coûts et garde-fous », tables), `docs/dev/conventions-backend.md` (the writers of the total)

## 4. The prompt, the request, the answer

- [x] 4.1 `docs/prompt/web/` (D15, appendix A) through `prompt-engineer`; `cmd/schemabundle` assembles it into `internal/analysis/prompt`; `make generate`, `make check-generated`; `docs/prompt/README.md` names it
- [x] 4.2 The reading of a message (D16): the citations, the error of the search and the number of searches, from recorded bodies shaped as the documentation shows them; the answers of the analyses, the reels, the comparisons and the editions read as before
- [x] 4.3 The words of the note alone (D5): one function for the question and for the lines of the fiche, shared with the check of `analysis-prompt-13`; accents, case, numbers, words of three letters, an empty note
- [x] 4.4 The body of the request (D4, D5): the scenarios of « Only the title, the question and the fiche leave for a web search » and « The capture note never reaches the web » at the level of the request, the cut at 8,000 characters on a whole line, a title that cannot close the frame
- [x] 4.5 The reading of the answer (D8): every scenario of « A sentence is kept only when it cites its page » and « The address of a page comes from its citation »; a sentence cut into several blocks, a line whose uncited part only links words, a hostile page that gives orders, addresses and a false name

## 5. The step in the follow-up

- [x] 5.1 **The mandatory test of RG-12 first**, `TestPrivateItemIsNeverSearched` (D6): every scenario of « A private item is never searched », « The rest of the item does not leave », « A supplement never leaves » and « A line of the fiche that repeats the note stays home », seen failing with the last reading taken out; its row in `docs/dev/testing.md`
- [x] 5.2 `ItemsToSearch`, `web.go` and its place in `Follow` (D3): the scenarios of « A public link that left a question is searched once after its analysis », « The web searches follow the analyses, a few at a time » and « A web search that fails leaves the fiche alone »
- [x] 5.3 What changes a supplement (D9): the scenarios of « A new analysis keeps the supplement, and searches again an old one », « A removed supplement never comes back », « A supplement removed during a search stays removed », « An item deleted during its search gets nothing »
- [x] 5.4 The log line (D16): « A follow-up logs figures only ». `make test-backend` with `-race`. Docs: `docs/spec-v1.md` (the follow-up, the web supplement), `docs/runbook-nas.md` (the line `web supplement`, a shared private document, the steps of appendix E)

## 6. The trial, with Ghislain's agreement

- [x] 6.1 The 10 cases of appendix B with what is expected of each, a test that loads them and builds their requests; `cmd/tryweb`, `make try-web` (`DRY_RUN=1`, `STEP`, `CASES`), the caps constants of the command; `docs/prompt/eval-set.md`. **Ghislain can read the cases in the pull request; nothing in them comes from his library**
- [x] 6.2 `code-reviewer` on the prompt, the cases and the command before any paid call; `make try-web DRY_RUN=1`, its figures written in design.md
- [x] 6.3 **Stop: Ghislain checks the web search in the Console (appendix E, 1) and says yes to step 1**, 0.08 $ at most. The unverified facts of the design filled in; above 0.03 $ a case, stop and tell him
- [x] 6.4 The reading of D8 after step 1 (Ghislain, 24 December 2026): the passage copied after a sentence, names, versions, prices; the recorded answers of version 2 as a test; `code-reviewer` before step 2
- [x] 6.5 **Stop: Ghislain's yes on step 2**, 0.18 $ at most, given on 24 December 2026; he launches it. Every sentence read against its page; the gate of D15; no other correction of the prompt, one case played again at most, 0.04 $, with his yes. The results in design.md, the report committed. Gate missed: stop and tell him. **Played on 24 December 2026, 0.1013 $: 6 useful cases of 7, one sentence of 16 false on its object, so the gate is missed by its letter; Ghislain decides (D15)**

## 7. The app

- [x] 7.1 `supplement.ts` (pure) and `WebSupplement.tsx` (D13): the scenarios of « The fiche shows what was found on the web, apart » and « A site opens its page »
- [x] 7.2 « A supplement that comes while reading moves nothing »
- [x] 7.3 The removal: the scenarios of « The supplement is removed from the fiche, with the network », with the pattern of `related-items`
- [x] 7.4 The copy (D11): its next version and the scenarios of « The copy searches the supplement »
- [x] 7.5 Docs: `docs/spec-v1.md` (the fiche screen, the local copy), `docs/dev/conventions-app.md` if a pattern is new. The list « À vérifier sur l'appareil » kept with the next grouped check of the redesign
- [x] 7.6 The « Sommaire »: « Trouvé sur le web » has its line, first of the parts below the fiche (`Anchor` and `BELOW`), written from the present text of `openspec/specs/fiche-contents` as a MODIFIED block with its scenario; the proposal names the capability

## 8. Integration checks

- [x] 8.1 `make check` green; `git diff` of `app/package.json`, `backend/go.mod`, `docs/prompt/system-prompt.md` and `docs/prompt/schemas/` empty; that of `infra/` holds the default budget only
- [x] 8.2 `code-reviewer` and `/web-design-guidelines` on the uncommitted diff, findings settled; `/opsx:verify`: every scenario named by a test
- [x] 8.3 Just before the merge: `main` merged; the reserved numbers settled; `/opsx:archive` and the post-archive steps, committed as `chore(web-supplement)`. The message to Ghislain holds the steps of appendix E whole
- [x] 8.4 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

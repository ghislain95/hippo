# Tasks

Tests first: each scenario is one test, written, seen failing, then made to pass, and bears its name. D1 to D11 are the decisions of `design.md`. Every title, medium and link in a test is fictional (ADR-0027). Each group ends with its module's checks green.

## 1. Rules, vocabulary, contract and migration

- [x] 1.1 `docs/metier.md`: RG-125 added, RG-06, RG-14, RG-23, RG-26, RG-33, RG-79, RG-92, RG-112, RG-113, RG-122 and RG-124 completed, in the wording of « Rules to write »; `docs/glossary.md`: the terms of « Vocabulary », « Source de capture »; E8-04 in progress in `docs/backlog.md`. Verify `make check-docs`.
- [x] 1.2 `api/openapi.yaml`: `rss`, `link_only` three times, `link-only-item`, the next minor version. `make generate`, `make lint-api`, `make check-generated`.
- [x] 1.3 `00023_news_keep.sql` (D2) and `latestVersion`. Tests: the `CHECK` on the pinned driver (« A text of a link-only item is refused by the database »), « The editions already kept are marked by their sources ».

## 2. Backend: the edition

- [x] 2.1 `EditionArticle.LinkOnly` saved, read and answered (D4). Scenario: « The articles the AI could not read are marked ».
- [x] 2.2 `askSites` puts its marks back (D4). Scenario: « An edition made while the sites are unreachable marks the sources only ».

## 3. Backend: keeping

- [x] 3.1 The source `rss` and the title (D1), `store.KeptArticle`. Scenarios of `item-capture`; of `news-keeping`: « A kept page that no edition holds is titled by its host », « A page already captured is answered as it is », « A kept item outlives its edition ».
- [x] 3.2 `SiteReader.verdict` and the worker (D3). Scenarios: the twelve of « The refusal of a medium is checked before its page is read », « A link-only item is kept with what the edition said », « A kept article leaves no content in the logs ».
- [x] 3.3 The one condition of the queue, the two builders, the immediate analysis (D2). Scenarios: « An article kept from the edition gets its fiche the next night », « A link-only item stays out of the batch », « Nothing the user does sends a link-only item », « The waiting items are counted without it », the two of `item-analysis`.
- [x] 3.4 The isolation sweep (D10). `docs/spec-v1.md` (tables, capture, extraction, analysis, API, problem types), `docs/dev/conventions-backend.md`, the mandatory tests of `docs/dev/testing.md`.
- [x] 3.5 `code-reviewer` on the slice, then the commit.

## 4. App: what the copy knows

- [x] 4.1 `normalize.json` read by the Go and the app suites; `normalizeUrl.ts` (D6).
- [x] 4.2 `schema.ts`, entry 4 (D11), and the fixture of the older copies. Scenario of `offline-cache`.
- [x] 4.3 The capture of source `rss`, `kept.ts`, what `capturesToSend` leaves out (D6). Scenario of `capture-screen`; unit tests of every row of the table of D6.

## 5. App: the edition

- [x] 5.1 `keep.ts` and the texts (D5). Unit tests: equality, no sentence, all refusing, `link_only` absent.
- [x] 5.2 `AiMark`, its meaning, the line of the text (D8). Scenarios: « The mark tells the media that accept the AI », « A server that does not tell it shows no mark », « A text of the AI says so, titles of the media too ».
- [x] 5.3 `KeepRow` (D5, D6). Scenarios: the four of « A news item is kept from its unfolded event », the three of « The article kept is named before the gesture », « An event told only by media that refuse the AI », the three of « An event says that it is in the library ».
- [x] 5.4 « Annuler » (D7). Its six scenarios.
- [x] 5.5 Accessibility: « The focus follows the gesture », « Every control to keep is tall enough ».

## 6. App: the item

- [x] 6.1 The fiche screen and the standing (D9). Scenarios of `item-fiche`, of `library` and of `today`.
- [x] 6.2 `docs/spec-v1.md` (« Application mobile », « Hors ligne »), `docs/dev/conventions-app.md`.

## 7. Integration checks

- [x] 7.1 `make check` is green; no log in the app's folders touched; `git diff` of `infra/`, `app/package.json` and `backend/go.mod` is empty.
- [x] 7.2 On the simulator (iPhone 18 Pro), against a local backend with fictional editions: keep, undo, another medium, a refusing one, the item of each, without network then with it; light, dark, the largest text size; the page does not move when an item is kept.
- [x] 7.3 `code-reviewer`, `/web-design-guidelines` on the diff, findings settled, then `/opsx:verify`.
- [x] 7.4 Just before merging: `main` merged into the branch, the number of the migration and the version of the contract settled against `main` and the open pull requests, the CI green again.
- [x] 7.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

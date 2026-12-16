# Tasks

Before starting: `graphify check-update .` (then `graphify update .` if stale); read RG-12, RG-27, RG-80, RG-81, RG-90, RG-92, RG-99, RG-110 to RG-121, ADR-0005, ADR-0006, ADR-0021, ADR-0027, ADR-0041, ADR-0043, `docs/dev/conventions-backend.md`, `docs/dev/testing.md`. Every scenario of the deltas is one Go sub-test named after it, seen failing before the code, on a real SQLite with every migration; the AI service and the sites are `httptest` servers, the clock is `scheduletest.Clock`, no test reaches the network. Every title in a test is fictional (ADR-0027). Numbers D1 to D16 are those of `design.md`. One pull request for the whole change, in two slices reviewed apart: groups 1 to 3, then groups 4 to 9 (« Where to cut »).

## 1. Rules, vocabulary, contract

- [x] 1.1 Commit the artifacts as `docs(news-writing)`. Verify `openspec validate news-writing --strict`.
- [x] 1.2 `docs/metier.md` (French): RG-81, RG-92, RG-114 to RG-116 completed, RG-117 to RG-121 added, in the wording of the proposal, dated 15 and 16 December 2026 « avec Ghislain »; § 8: the 2 places for each topic, the 6 minutes in place of the 30. Verify `make check-docs`.
- [x] 1.3 `docs/glossary.md`: the terms of « Vocabulary ». The ADR of « ADR to write » (`/new-adr`) and its line in `docs/adr/README.md`. Verify `make check-docs`.
- [x] 1.4 `api/openapi.yaml`: the description of `month_cost_usd` names the calls of the editions; `make generate`. Verify `make check-generated`.

## 2. Calls and spend

- [x] 2.1 `00019_edition_calls.sql` (D4) and the tests that pin the last migration. `ReserveEditionCall`, `SettleEditionCall`: each guard refuses at its limit and writes nothing, a cost of zero does not count among the sends, two reservations at once never pass the cap, another user's call is neither read nor settled. Verify `go test ./internal/store/...`.
- [x] 2.2 `monthSpend` adds the calls. Scenarios: « The calls of the editions are added » (`statistics`), « The calls of the editions count in the nightly guard », « The calls of the editions count for an immediate analysis » (`item-analysis`); the other scenarios of the three requirements still pass.
- [x] 2.3 Docs: « Modèle de données » and « Coûts et garde-fous » of `docs/spec-v1.md`, « Stockage SQLite » of `docs/dev/conventions-backend.md`. Verify `make check-docs`.

## 3. Sites and figures

- [x] 3.1 `extraction/robots.go`: the rules of RFC 9309 (D3), pure; check its section numbers first. Table tests: merged groups, `*` when the agent is absent, longest rule, tie, `*`, `$`, percent-encoding, 512 KiB, hostile files in bounded time.
- [x] 3.2 `extraction.SiteReader`: `Allowed` and `Text`, one answer for each host, the bounds of time. Tests on local servers for each status, a redirect to a refusing host, a local address, a page cut at 10,000 characters, a stop.
- [ ] 3.3 `factcheck.Invented` (D8), after `feat/haiku-5-5` is merged; otherwise this task moves to group 6. Tests: scales in both languages, numbers in letters, every writing that `scan` already takes as the same, any text in bounded time. Verify that no existing test of the package changes. **The only wiring left for the texts** (everything else is in place, and no `Writer` is given until then):
  - `backend/cmd/hippo/main.go`: `Invented: factcheck.Invented` in place of `Invented: nil`;
  - `backend/internal/newswriting/invented_test.go` removed, and `factcheck.Invented` given to the writer of `ledger_test.go`: every test of the package must pass as it is, « A figure that its sources do not hold removes the sentence » above all;
  - `TestStartNews` of `cmd/hippo` checks that the service gives the function.
- [x] 3.4 Docs: « HTTP sortant » and the layers in `docs/dev/conventions-backend.md`. Verify `make check-docs`.
- [ ] 3.5 First slice: `make check`, `code-reviewer`, findings settled.

## 4. Prompts and schemas

- [x] 4.1 `prompt-engineer` writes the two prompts and the three schemas (D5, D12), and `docs/prompt/edition/README.md`: requests, answers, checks, versions, trial. Verify that each fixed part is under 8,000 bytes.
- [x] 4.2 `schemabundle` writes `internal/newswriting/prompt/prompt.gen.json`; `Makefile` (`GENERATED`). Verify `make check-generated` fails on a prompt changed without it.
- [x] 4.3 **Stop**: Ghislain reads the two prompts. Approved on 2026-12-16: version 1 of both, then version 2 of the writing (`told`).

## 5. Storage and rules

- [x] 5.1 `00020_edition_text.sql` (D11); `SaveEdition` with texts, `ToldStories`, the summary and the link-only mark in `EditionCandidate`; `storetest` reads a written edition. Tests: a source of another event is refused, the cascade, a second user. Scenarios of `news-edition`: « An old edition is deleted before the nightly backup », « The cost of a deleted edition still counts ».
- [x] 5.2 `edition` takes `Store`, `Writer` and `Sites` as interfaces (D1), nil `Writer` first: every test of `news-edition` passes unchanged but for its options. Scenario: « An edition made without the AI holds no written text ». The comment of `edition-knows-no-ai`.
- [x] 5.3 General news (D6), with a fake `Writer`. Scenarios: « Articles in two languages become one event », « An article named in two events stays in the first », « A link-only title follows its group », « An article the answer forgets joins the only event of its group », « New pages that repeat an event do not bring it back », « A new fact brings an event back », « An event that comes back is told with its new fact », « An important event of one media enters », « The general news are ordered by importance », « An event of link-only sources ranks with the notable ones, without text », « An event the answer forgets is kept as info », « A forecast alone does not bring an event in ».
- [x] 5.4 Tech watch and its topics (D7). Scenarios: « A topic holds two events at most », « A day without anything relevant leaves the tech watch empty », « An unknown topic keeps its event out », « An event of both sections is told once ».
- [x] 5.5 Length (D10). Scenario: « An edition too long loses its last sentences ».

## 6. Requests, answers and checks

- [x] 6.1 `newswriting`: the sorting request, its order and its limit; the depguard rule `newswriting-reads-no-item`, seen failing. Scenarios: « Too many articles keep the most covered, then the latest », « An unknown number is ignored ». The same valid and invalid answers through the Go checks and the JSON schemas.
- [x] 6.2 Reservation, send, settlement (D4). Scenarios: « Each call records its tokens and its cost », « A call without an answer keeps its highest cost », « An answer without its tokens keeps its highest cost », « A refused call costs nothing », « The cap of the editions is never passed », « The monthly budget stops the editions too », « A new month starts again from zero », « The editions ignore the model of the captures ».
- [x] 6.3 The writing and the checks of a text (D8). Scenarios: « Each sentence keeps its sources », « A sentence without a source of its event is removed », « A figure that its sources do not hold removes the sentence », « A figure held by another article only removes the sentence », « A sentence with a link is removed », « A title with an unknown figure is removed », « An event without any valid sentence shows its titles ».
- [x] 6.4 Forecasts and advice (D9). Scenarios: « A forecast quoted by two media is told with its author », « A forecast quoted by one media is removed », « A forecast of nobody in particular is removed », « Advice and targets never reach a title nor a plain sentence ».
- [x] 6.5 Unusable answers (D5). Scenarios: « A second answer is used », « A section that cannot be sorted is made without the AI », « A section that cannot be written keeps its events ».

## 7. The whole try

- [x] 7.1 `Maker` with the real `Writer` and `SiteReader` on local servers (D2, D3). Scenarios: « Nothing of a link-only source is sent », « A page a link-only source announced is not sent from another one », « A site that refuses the AI this morning becomes link-only », « A refusal of one folder leaves the other pages », « A site without robots.txt refuses nothing », « A robots.txt that cannot be read counts as a refusal », « A page announced by an aggregator follows its own site », « A local address is never contacted », « The text of a chosen article is sent », « A page that cannot be read leaves the summaries », « A page that redirects to a site that refuses is not sent ».
- [x] 7.2 Silence, restarts and late mornings, through the loop of the collector. Scenarios: « An AI silent at 5:00 writes the edition later », « A silent request does not cost the others their text », « An AI silent until 6:00 gives an edition without it », « A late edition does not wait », « Restarts do not repeat a request without end »; the scenarios of « One edition is made each morning after the 5:00 reading » still pass.
- [x] 7.3 Private items, users, logs (D15, D16). Scenarios: « An edition sends nothing of the items », « Another user's articles and spend do not count », « The log lines count and hold no content » of `news-writing` and « The log line counts and holds no content » of `news-edition`.
- [x] 7.4 Docs: « Édition du matin » of `docs/spec-v1.md` (the try, what is sent, the checks, the bounds, the logs); the layers of `docs/dev/conventions-backend.md`. Verify `make check-docs`.

## 8. Trial

- [ ] 8.1 `cmd/tryedition`: replay, dry run, report (D14), `make try-edition`, with a fake AI in its tests: two mornings where the second knows the first, only the tables of the watch read, a folder inside a repository refused.
- [ ] 8.2 The ledger: a run cut between its two lines counts in full, two runs add up, the cap stops before the send, an unreadable ledger and a second run at once stop the command.
- [ ] 8.3 The trap, and its place in the report.
- [ ] 8.4 Dry run on the saved articles; compare with D13. Then the paid mornings, 0.50 $ at most in all, agreed on 2026-12-16; Ghislain reads the report. The figures without any title in `docs/prompt/edition/README.md`; D13 corrected. Each change of prompt increments its version.
- [ ] 8.5 **Stop**: the gate of D14, with Ghislain.

## 9. Wiring and integration checks

- [x] 9.1 `cmd/hippo` gives the writer and the sites to the maker when a key is set. Scenarios: « Without an API key, the edition is made without the AI », « An analysis under way does not hold the edition back ». `docs/runbook-nas.md`, section 12: the new lines, what `cap` and `silent` mean, how to stop the texts. Verify `git diff infra/` is empty.
- [ ] 9.2 `make check` is green.
- [ ] 9.3 `code-reviewer` on the uncommitted diff, findings settled, then `/opsx:verify`.
- [ ] 9.4 Just before merging: `main` merged, `00019` and `00020` renumbered if taken, CI green again, no deferred merge while another open pull request carries a migration.
- [ ] 9.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

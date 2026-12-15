# Tasks

Before starting: `graphify check-update .` (then `graphify update .` if stale); read RG-05, RG-12, RG-27, RG-90, RG-92, RG-98, RG-99, ADR-0004, ADR-0022, ADR-0032, ADR-0038, ADR-0040, `docs/dev/conventions-backend.md`, `docs/dev/testing.md`, `infra/CLAUDE.md`. No API contract, prompt nor fiche schema changes: « contract first » means here the rules, the ADR and the migration. Every scenario of `specs/news-collection/spec.md` is one Go sub-test named after it, seen failing before the code, on a real SQLite with every migration; the sites are `httptest` servers behind an address policy that accepts them, the clock is `scheduletest.Clock`, and no test reaches the network. Feeds in the tests are fictional (public repository). Numbers D1 to D13 are those of `design.md`.

## 1. Rules, vocabulary and ADR

- [x] 1.1 Commit the artifacts of the change as `docs(news-collect)`. Verify `openspec validate news-collect --strict` and that the commit holds only `openspec/changes/news-collect/`.
- [x] 1.2 `docs/metier.md` (French): a section « Veille » with RG-110 to RG-113 in the wording of the proposal, dated and marked « avec Ghislain »; RG-92 gains its third exception; § 8: « même pipeline » holds for a kept article only, the light trace is settled with `news-today`. Verify `make check-docs` and that the diff touches nothing else.
- [x] 1.3 `docs/glossary.md`: the terms of « Vocabulary », the class `not_feed` beside the other classes of reason, and « article de veille » as the exception in « Mots à éviter ». Verify `make check-docs`.
- [x] 1.4 The ADR « Les articles de veille sont à part des éléments » (content in `design.md`, next free number) and its line in `docs/adr/README.md`; replace « a new ADR » by its number in `proposal.md`. Verify `make check-docs`.
- [x] 1.5 `docs/backlog.md`: epic E8 « Veille (V2) » with E8-01 and the five next changes as one line each, and the V2 lines of « Après la V1 » that it takes over. Verify `make check-docs`.

## 2. Migration and store

- [x] 2.1 `00015_news.sql` (D2), and the three `!= 14` of `migrations_palette_test.go`. Tests: the migration applies to a database that holds data and changes no existing row; the database refuses a summary of a link-only source, an article whose `link_only` or user differs from its source's, and a cascade to link-only while a summary remains. Verify `go test ./internal/store/...`.
- [x] 2.2 `store.SyncFeeds` (D3). Tests at the store: insert, change of address, change to link-only and back, key gone, `active` left alone, a second user untouched.
- [x] 2.3 `store.ActiveFeeds`, `store.SaveReading` and the recording of a failure (D9). Tests at the store: articles and facts saved together or not at all, title and summary updated only where they differ, dates never rewritten, validators stored, cleared or left as D9 says, another user's source refused.
- [x] 2.4 `store.PurgeFeedEntries` (D10) with its test, and the `storetest` helpers the next groups need (insert and read sources and articles, refuse the writes of `feed_entries`).
- [x] 2.5 Docs: the two tables in « Modèle de données » of `docs/spec-v1.md`; in « Stockage SQLite » of `docs/dev/conventions-backend.md`, the copy of `link_only`, the dates written once and the second exception to RG-90. Verify `make check-docs`.

## 3. Feed reader

- [x] 3.1 Parsing (D8) in `internal/extraction/feedparse.go`, on bytes, without network. Scenarios: « An RSS 2.0 feed is read », « An RSS 1.0 feed is read », « An Atom feed is read », « A feed in another character set is read », « A publication date with a time zone name is read at the right time », « An HTML summary is kept as plain text », « A long summary is cut on a whole word », « An entry without summary gives the beginning of its content ». Also: a nesting beyond 100 elements stops the parsing, with the memory it allocates bounded by the test.
- [x] 3.2 `modeFeed`, the validators and `FeedReader` (D1, D7). Scenarios: « A source that leads to a local address is never read », « A request carries nothing about the user ». Also: validators sent and returned, `304`, each class of `FeedError` with `Answered`, and no address nor host in its message. Verify that the existing tests of `fetch.go` pass unchanged.
- [x] 3.3 Docs: the feeds in « Extraction » of `docs/dev/conventions-backend.md` (the mode, the limits, the class of reason alone leaves the package). Verify `make check-docs`.

## 4. Collector

- [x] 4.1 `internal/news`: the reading times and what is due (D4), on the clock alone. Scenarios: « The reading times follow the clock changes of Paris »; table tests of the three conditions and of their bounds (24 hours, 22 h 30). depguard rule `news-knows-no-http`, seen failing on a forbidden import.
- [x] 4.2 `Collect`, one round (D5, D9): filters, saving, due sources one by one. Scenarios: « An entry without title, link or date is ignored », « An article older than 7 days is ignored », « A future publication date becomes the time of the reading », « The same article read twice is kept once », « A changed title updates the article and not its dates », « The same link in two sources is kept for each », « A link-only source keeps titles and links only », « A deleted article still announced is not collected again », « An inactive source is not read », « Two users keep their own sources and articles ».
- [x] 4.3 Failures and network (D6). Scenarios: « An error status is a failed reading », « A site too slow is a failed reading », « A connection cut in the middle of an answer is a failed reading », « A page that is not a feed is a failed reading », « A silent site among others is a failed reading », « A feed broken halfway keeps the articles before the break », « An entry left open is dropped and the feed asked again in full », « A feed over 2 MB keeps the articles of its beginning », « A feed of more than 5,000 entries keeps the first 5,000 », « A feed with a tag beyond reason keeps the articles before it », « A feed nested beyond reason is a failed reading », « An unchanged source is a successful reading », « A feed read in part is asked again in full ».
- [x] 4.4 `Run`, the loop (D5). Scenarios: « Every source is read at each reading time », « A restart between two reading times reads nothing », « A missed reading time is caught up at once », « A source read in the future is read again », « Articles deleted by a wrong clock come back », « A source failing for more than 24 hours is asked once a day », « A source that answers again is read at every reading time », « Without network, no source is failing », « A reading whose articles are not saved is asked again in full », « A stop during a reading leaves the source to read ».
- [x] 4.5 `StartingSources`, the 37 sources of D3, and their synchronisation at start. Scenarios: « The first start gives the starting sources », « A restart neither duplicates nor reactivates a source », « A new address in the starting list replaces the old one », « A source gone from the starting list is no longer read », « A source that becomes link-only loses its summaries ». Also: unique keys, `https` addresses.
- [x] 4.6 Logs (D12). Scenario: « The log lines name sources by key and hold no content ».
- [x] 4.7 Docs: a section « Relevé des sources de veille » in `docs/spec-v1.md` (reading times, what is due, failures, what is kept, logs), its V2 decisions aligned with § 8 of `metier.md`; `internal/news` in the tree and the layers of `docs/dev/conventions-backend.md`. Verify `make check-docs`.

## 5. Service, switch and deletion

- [x] 5.1 `Config.NewsEnabled` (D11) and `startNews` in `cmd/hippo`, stopped before the store closes. Scenarios: « Without the switch, no source is created nor read », « An invalid switch refuses the start-up ».
- [x] 5.2 The deletion in `maintenance.go`, at start-up and before the nightly backup (D10). Scenarios: « An old article is deleted before the nightly backup », « Old articles are deleted while the reading is turned off ».
- [x] 5.3 An article is not an item. Scenarios: « The API answers nothing of an article » in `internal/httpapi`, « The nightly analysis sends nothing of an article » in `internal/analysis`. No production code is expected.
- [x] 5.4 `NEWS_ENABLED` as a literal in both compose files, in `PROD_SET_VARS` and `LOCAL_SET_VARS`, and as a comment in `infra/.env.example` (D11). Verify `make check-infra`, that it fails on a copy where the production value is `false`, and that `git diff infra/.env.example` adds no uncommented line.
- [x] 5.5 Docs: `infra/CLAUDE.md` (the exceptions of the script), `docs/spec-v1.md` (« Déploiement sur le NAS »), `docs/runbook-nas.md` (how to see the readings in the logs, a source that fails, how to turn the reading off). Verify `make check-docs`.

## 6. Integration checks

- [x] 6.1 One real round on the Mac, on a temporary data folder, with `NEWS_ENABLED=true`: 37 sources read, a second start within the same reading time asks nothing. Note in the pull request the sources that fail, the entries ignored, the duration, the size of the database and the peak memory of the process.
- [x] 6.2 `make check` is green.
- [x] 6.3 `code-reviewer` on the uncommitted diff, findings settled, then `/opsx:verify`.
- [x] 6.4 Just before merging: `main` merged into the branch, the migration renumbered if its number is taken, the CI green again, no deferred merge while another open pull request carries a migration (Migration Plan).
- [x] 6.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

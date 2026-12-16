# Tasks

Before starting: `graphify check-update .` (then `graphify update .` if stale); read RG-12, RG-90, RG-98, RG-99, RG-110 to RG-113, ADR-0004, ADR-0022, ADR-0027, ADR-0032, ADR-0041, `docs/dev/conventions-backend.md`, `docs/dev/testing.md`. No API contract, prompt nor fiche schema changes: « contract first » means here the rules and the migration. Every scenario of the two deltas is one Go sub-test named after it, seen failing before the code, on a real SQLite with every migration; the sites are `httptest` servers, the clock is `scheduletest.Clock`, no test reaches the network. Every title in a test is fictional: the real articles used to measure the grouping never enter the repository (ADR-0027). Numbers D1 to D11 are those of `design.md`.

## 1. Rules and vocabulary

- [x] 1.1 Commit the artifacts of the change as `docs(news-edition)`. Verify `openspec validate news-edition --strict` and that the commit holds only `openspec/changes/news-edition/`, and `docs/backlog.md` if its pending line goes with it.
- [x] 1.2 `docs/metier.md` (French): RG-114 to RG-116 in section « Veille », in the wording of the proposal, dated 15 and 16 December 2026 « avec Ghislain »; « édition » for « digest » in § 1 and § 3; § 8: 10 events at most in each section, the 2 places per topic and the relevance left to `news-writing`. Verify `make check-docs`.
- [x] 1.3 `docs/glossary.md`: the terms of « Vocabulary »; « digest » and « l'essentiel du jour » in « Mots à éviter ». Verify that `git grep -n -i "digest\|essentiel du jour" -- docs` finds only that section, the ADRs, dated history and image digests.
- [x] 1.4 `docs/backlog.md`: E8-02 split between `news-edition` and `news-writing`, the order of the seven changes. Verify `make check-docs`.

## 2. Migration and store

- [x] 2.1 `00017_editions.sql` (D6), and the tests that pin the last migration. Tests: it applies to a database that holds sources and articles and changes no other row, each source takes its name as media; the database refuses a second edition of the same day, a story or an article of another user's edition; deleting an edition deletes all it holds. Verify `go test ./internal/store/...`.
- [x] 2.2 `store.FeedSource.Media` in `SyncFeeds`: a new media alone rewrites the source and keeps its validators. Test at the store.
- [x] 2.3 `store/editions.go`: the facts of D2 (edition of a date, last edition, last attempt and last success of the sources), the articles of a window (D3), `SaveEdition` (D7), `PurgeEditions` (D8). Tests at the store, with a second user for each, and the `storetest` helpers the next groups need (read an edition, add one, refuse its writes).
- [x] 2.4 Docs: « Modèle de données » of `docs/spec-v1.md`; « Stockage SQLite » of `docs/dev/conventions-backend.md`: the copy without key, the cascade, the purge across users. Verify `make check-docs`.

## 3. Grouping and order

- [x] 3.1 The match of two titles and the groups (D4) in `internal/edition`, pure functions, with the depguard rule `edition-knows-no-ai` seen failing on a forbidden import. Scenarios: « Two titles about the same event form one group », « A name of several words counts once », « The usual words of the news do not make an event », « A group does not grow from one neighbour to the next », « Two sections never share a group ». Also: the same groups whatever the order the articles are read in.
- [x] 3.2 Media, order and caps (D5). Scenarios: « Two sources of one media count for one », « A link-only source counts as a media », « One page announced by two sources is one article », « An event told by one media is left out », « A page announced in both sections stays in the general news », « The ten events told by the most media are kept in order », « Announcements of one source fill the tech watch after the shared ones ».
- [x] 3.3 Measure the Go code on the real articles, outside the repository: 31 groups of 2 media or more in general news and 3 in the tech watch over 24 hours on the first day, 31 and 5 on the second, or each difference explained and the figures of D4 corrected. Verify `git status` shows no file of the measure.

## 4. Making the edition

- [x] 4.1 `Maker.Make`: window, storage, empty edition (D3, D6, D7). Scenarios: « An article is in one edition only », « A page already given does not come back from another source », « An event announced on both sides of an edition enters the next one », « An event without anything new does not come back », « Several days without edition give 48 hours », « An old article announced for the first time stays out », « A group lists its articles », « An edition does not change with its articles », « A day with nothing to tell gives an empty edition », « Two users have their own editions ».
- [x] 4.2 `news.Options.AfterRound` and when an edition is due (D1, D2), tested through the loop. Scenarios: « The edition is made after the 5:00 reading », « A restart the same morning makes no second edition », « A service that wakes up in the morning makes the edition then », « A service that wakes up after noon makes no edition that day », « A change of clock gives one edition that day », « The edition waits for a network that comes back », « Without network, the edition is made from the articles of the night », « An edition whose sources could not be read says so », « A service that wakes up late without network still makes the edition before noon », « An edition that cannot be saved is made again ».
- [x] 4.3 Logs (D10). Scenario: « The log line counts and holds no content ».
- [x] 4.4 Docs: a section « Édition du matin » in `docs/spec-v1.md` (when, window, grouping, order, logs) and its V2 decisions aligned with § 8 of `metier.md`; `internal/edition` in the tree and the layers of `docs/dev/conventions-backend.md`. Verify `make check-docs`.

## 5. Service, sources and deletion

- [x] 5.1 The seven sources of D9 and the media of every source in `StartingSources`, and the tests that count 37 sources. Scenarios of `news-collection`: « The first start gives the starting sources »; the three others of that requirement still pass: « A restart neither duplicates nor reactivates a source », « A new address in the starting list replaces the old one », « A source gone from the starting list is no longer read ». Docs: the list in « Relevé des sources de veille » of `docs/spec-v1.md`.
- [x] 5.2 `cmd/hippo` gives the maker to the collector (D1). Scenario: « Without the switch, no edition is made ».
- [x] 5.3 The deletion in `maintenance.go` (D8). Scenarios: « An old edition is deleted before the nightly backup », « Old editions are deleted while the reading is turned off ».
- [x] 5.4 An edition is neither an item nor sent. Scenarios: « The API answers nothing of an edition » in `internal/httpapi`, « The nightly analysis sends nothing of an edition » in `internal/analysis`. No production code is expected.
- [x] 5.5 Docs: `docs/runbook-nas.md`, how to see in the logs that the edition of the morning was made, and what `unread` means. Verify `make check-docs` and that `git diff infra/` is empty.

## 6. Integration checks

- [x] 6.1 One real edition on the Mac, on a temporary data folder outside the repository, with `NEWS_ENABLED=true`, started between 5:00 and noon: 44 sources read, one edition, a restart makes none. Read every group; note in the pull request the numbers of groups and of wrong ones, without any title.
- [x] 6.2 `make check` is green.
- [x] 6.3 `code-reviewer` on the uncommitted diff, findings settled, then `/opsx:verify`.
- [x] 6.4 Just before merging: `main` merged into the branch, the migration renumbered if its number is taken, the CI green again, no deferred merge while another open pull request carries a migration (Migration Plan).
- [x] 6.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

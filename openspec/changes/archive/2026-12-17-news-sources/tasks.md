# Tasks

Before starting: read RG-12, RG-27, RG-81, RG-90, RG-92, RG-110 to RG-124, ADR-0041, ADR-0044, `docs/dev/conventions-backend.md`, `docs/dev/conventions-app.md`, `docs/dev/testing.md`. Each scenario of the deltas is one test named after it, seen failing before the code: in Go on a real SQLite with every migration, in jest on the real routes. Names and titles in tests are fictional, the names of the catalogue aside (ADR-0027). D1 to D13 are the decisions of `design.md`. One pull request, three slices reviewed apart: groups 1 to 4, 5 and 6, 7 to 9. The agent of each group is in its title; it writes the scenarios of its group, but for those marked « tester ».

`news-keep` is made in parallel (design, « Beside news-keep »): never touch `StoryRow.tsx` nor the creation of an item; in the files both change, only the lines the design names.

## 1. Rules and vocabulary (`doc-keeper`, `prompt-engineer`)

- [x] 1.1 Merge `main` into the branch (00022 and contract 0.13.0 are there), `make generate`, `graphify update .`. Verify `make check` and `openspec validate news-sources --strict`; commit the artifacts as `docs(news-sources)`.
- [x] 1.2 `docs/metier.md`: RG-126 and RG-127, the nine rules completed and § 8, in the wording of « Rules to write ». RG-92 and RG-122: the sentences added to the text then in force, `news-keep` changes them too. Verify `make check-docs`.
- [x] 1.3 `docs/glossary.md`: the terms of « Vocabulary ». `docs/backlog.md`: E8-05 in progress, in the words of the proposal; one line in « Après la V1 »: « Plus tard | Garder l'édition de la veille affichée jusqu'à l'arrivée de la nouvelle, au lieu de la remplacer par une ligne à 5 h (RG-122). Idée du 17 décembre 2026 avec Ghislain ». Verify `make check-docs`.
- [x] 1.4 `prompt-engineer`: read the eleven texts of the design again against the two prompts as they are (nothing a check would remove, nothing that asks for an opinion). `docs/prompt/edition/README.md`: « Les cinq sujets » becomes the sixteen topics of the catalogue, with their keys, and says that the user's own words replace them, how `theme-1` is made, and that the cap is 1.50 $. The two prompts and the three schemas do not change. Verify that `git diff --stat docs/prompt/edition` names the README alone and that `make check-generated` passes.

## 2. Contract and migration (`backend-dev`)

- [x] 2.1 `api/openapi.yaml` (D6): ten operations, their schemas, eight new problem types, `invalid-url` and `name-taken` completed, `Edition.tech` and `EditionStory.topic` described anew, the next minor version; `make generate`. The operations answer `501` until groups 5 and 6. Verify `make lint-api check-generated` and « Every declared operation answers 501 until implemented ».
- [x] 2.2 The migration (D2), next free number; the tests that pin the last one. Tests on a base of the version before, with 44 sources, articles, a failure, an inactive source and editions of the five topics and of an unknown key: nothing deleted, names copied, validators cleared, a link across two users refused, the cascade of a topic. Scenario: « A topic the service no longer knows is not named ». Verify `go test ./internal/store/...`.

## 3. The choices in the store and at the start (`backend-dev`)

- [x] 3.1 `news/catalogue.go` (D1, D2): the 44 sources with their topics, site and language, the 61 others, the sixteen topics. Tests: unique keys and addresses, every source of the second section serves a topic, the starting links, keys never in the form `own-` nor `theme-`, one media for BFM and one for the BBC, names and words within the limits of the table.
- [x] 3.2 `store.ApplyCatalogue` beside `SyncFeeds` (D1), then the collector, `cmd/tryedition` and the harnesses moved to it, then `SyncFeeds` removed; `make check` green at each step. Scenarios of « Each user is given the starting sources once », all of them.
- [x] 3.3 `readFeeds` in `ActiveFeeds` (D4), `last_article_at` at each reading, the key of an added source in the logs. Scenarios of `news-collection`: « A source without a followed topic is not read », « An inactive source is not read » (unchanged), « A source added by the user is logged without its site ».
- [x] 3.4 `doc-keeper`: `docs/spec-v1.md` (« Relevé des sources de veille », « Modèle de données »), `docs/dev/conventions-backend.md` (layers, storage, `AddFeedEntry`), `docs/dev/testing.md` (harnesses). Verify `make check-docs`.

## 4. The edition follows the choices (`backend-dev`)

- [x] 4.1 `store/editions.go` and `editions_read.go`: the condition of D4, `topic_name` saved and read; `edition.TopicName` and `startingTopics` removed, the topics read by the `Store` of the maker. Scenarios of `news-edition`, all four; « An edition keeps the name of a topic renamed or stopped » (`edition-reading`). The existing scenario « A written edition is answered whole » still passes.
- [x] 4.2 `edition/turns.go` (D5), the limit of ten in `techWatch`, `lastCall` at 45 minutes (D7). Scenarios of `news-writing`: « A source that publishes little is not left out of a full request », « The section holds ten events at most », « The words of the user are the ones sent », « An article goes to a topic its source is not tied to ». Test: a round of 120 sources that all time out, started at 11:15, still gives an edition before noon.
- [x] 4.3 `newswriting`: the cap at 1.50 $, exported for the page. Scenarios: « The cap of the editions is never passed » and « A new month starts again from zero » with their new figures.
- [x] 4.3b `newswriting/checks.go`: the check of advice on shares (RG-120) fits the new topics. Kept: « Le jeu est disponible à l'achat sur Steam. », « Les joueurs pourront acheter le jeu dès mars. », « L'agence recommande de garder Windows à jour. », « Le gouvernement maintient la subvention à l'achat pour les ménages modestes. ». Removed: « La Banque du Lac passe Octelis à l'achat. » and the other ways to name who is rated. Every sentence the present tests keep or remove stays so.
- [x] 4.4 `tester`: « Words that ask for advice change no check »; « Nothing of a link-only source is sent » and « An edition sends nothing of the items » still pass with topics of the user.
- [x] 4.5 `make try-edition DRY_RUN=1` on the articles kept outside the repository, before and after: same topics, same words, same articles sent. Nothing is paid.
- [x] 4.6 `doc-keeper`: `docs/spec-v1.md` (« Édition du matin »: topics, order when full, cap), `docs/dev/conventions-backend.md`, section 12 of `docs/runbook-nas.md` if it names the cap. First slice: `make check` green, `code-reviewer` on the uncommitted diff, findings settled, commit `feat(news-sources)`.

## 5. Reading and changing the choices (`backend-dev`, then `tester`)

- [x] 5.1 Store: the choices read in one transaction, the counts of D8; follow, change, forget, link, unlink, cut, each with its checks in the transaction that writes. Tests of two writers at once on the limit and on a name.
- [x] 5.2 `news/choices.go` and `httpapi/news.go`: `getNewsChoices`, the topics, the links, `updateFeed` with `active`; bodies in the strict registry; wired with the reading on or off. Scenarios of `news-choices`, requirements « The choices are read in one answer » to « A source is cut everywhere and turned on again ».
- [x] 5.3 `tester`: the entries of `sweepEntries`, a topic and a source of its own for each user with their markers, the choices in the other user's state. Scenarios: « Another user's topics and sources are unknown », « The choices need the token ».

## 6. Finding a feed (`backend-dev`, then `tester`)

- [x] 6.1 `feedparse.go`: name, site and language of the channel; the existing scenarios of `news-collection` pass unchanged. Unit tests: RSS 2.0, RSS 1.0, Atom, `xml:lang`, nothing said, a hostile channel.
- [x] 6.2 `extraction.FeedFinder` (D7). Scenarios of « The address of a site is enough to find its feed », « Looking for a feed reaches the public internet only, for a bounded time » and « The user is told whether the AI may read a source ». The test of the policy runs with the one of production.
- [x] 6.3 `lookupFeed`, `addFeed`, `updateFeed` with `address`, `retryFeed`; the media by domain. Scenarios of « A source is added once, as its own site gives it » and « A failing source is retried or given another address »; « A source added between two reading times is read at once ».
- [x] 6.4 `tester`: « Changing the choices sends nothing to the AI », « Changing the choices logs no content ».
- [x] 6.5 `doc-keeper`: `docs/spec-v1.md` (« API REST »: the routes, the search of a feed, its limits), `docs/dev/conventions-backend.md` (« HTTP sortant », depguard), `docs/dev/testing.md` (mandatory tests of RG-12 and RG-90), `backend/CLAUDE.md` and `api/CLAUDE.md` if they list the routes. Second slice: `make check` green, `code-reviewer` with the safety of D7 as its first point, findings settled, commit `feat(news-sources)`.

## 7. The page (`mobile-dev`)

- [x] 7.1 Merge `main` into the branch, with `news-keep` if it is merged: the migration takes the next free number, the contract its next version, `make generate`; settle `features/edition`, `store/editions.go`, `try.go`, `sweepEntries`. Verify `make check`.
- [x] 7.2 `features/news`, pure modules first: `choices.ts` (proposals, what a topic may still take, groups of Sources, « Tes 5 thèmes »), `texts.ts` (paces, « depuis 3 jours », reasons of a failure, plurals), `looks.ts` (symbol and colour by key), with unit tests. `useNewsChoices` and `useNewsWrites` (D11); builders and the fake server.
- [x] 7.3 The routes, the two sides. Scenarios of « The page shows the same links from two sides » and « The choices are changed online only ».
- [x] 7.4 A topic, the general news, a source. Scenarios of « The page of a topic ties and unties its sources », « The page of a source ties it to topics and cuts it », « The sources of the general news are chosen too », « A failure and a silence are told apart ».

## 8. The sheets and the ways in (`mobile-dev`, then `tester`)

- [x] 8.1 The form of a topic. Scenarios of « A proposed topic is seen before it is followed » and « The user creates a topic and changes its words ».
- [x] 8.2 The sheet of a source: add, tie one of the others, change an address. Scenarios of « A source is added from the address of its site ».
- [x] 8.3 `EditionBlock` (one line), `features/edition/texts.ts` (two strings), the section of Réglages. Scenarios of `edition-screen` and `settings-screen`; those of `edition-screen` that name the section follow. Verify that `git grep -n "Veille tech\|tes sujets" -- app/src` is empty.
- [x] 8.4 `tester`: « A source is read with its state », « Every control of the page is tall enough », « The page logs no address nor name ».
- [x] 8.5 `doc-keeper`: `docs/spec-v1.md` (« Application mobile »: the page, its states; the new name of the section everywhere), `docs/dev/conventions-app.md` (organisation, routes, « Écritures de gestion »), `docs/dev/testing.md`, `app/CLAUDE.md`. `cmd/tryedition` (`backend-dev`): its report says « Ta veille ». Verify that `git grep -n "Veille tech" -- docs backend/cmd` gives the history only, the prompts aside, and `make check`.

## 9. Integration checks

- [x] 9.1 `make check` is green; `git diff main -- infra/ app/package.json backend/go.mod docs/prompt/edition/*-prompt.md docs/prompt/edition/*.json` is empty; `git grep -n "console\." app/src/features/news` is empty.
- [x] 9.2 A copy of a base of the version before, kept outside the repository, opened by the new backend on the Mac: the choices at the start, the articles and editions still there.
- [x] 9.3 On the simulator (iPhone 18 Pro), against a local backend and local sites: every screen of the mockups, light, dark, the largest text size, reduced motion; the backend stopped in the middle of a change; the page opened from the edition and from Réglages. Then three real sites looked for by their name, one that refuses the AI and one without a feed.
- [x] 9.4 `code-reviewer`, `/web-design-guidelines` and `/review-animations` on the uncommitted diff, findings settled, then `/opsx:verify`. Third slice committed.
- [x] 9.5 At the archive: the Purpose of `news-collection` (« Nothing of it goes through the API yet »), `news-writing`, `edition-screen`, `settings-screen` and `user-isolation` follow the change; the Purpose of the two new capabilities; E8-05 done in `docs/backlog.md`.
- [x] 9.6 Just before merging: `main` merged again, the numbers of the migration and of the ADR and the version of the contract taken, the ADR written by `/new-adr` from the brief of the design, with its line in `docs/adr/README.md`; the pull request says that going back needs the backup; the CI green again; no deferred merge while another open pull request carries a migration. User QA: no checklist.
- [x] 9.7 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

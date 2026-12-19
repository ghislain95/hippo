# Tasks

Tests first: each scenario is one test, written, seen failing, then made to pass, and bears its name. D1 to D13 are the decisions of `design.md`. Every title, medium, topic and link in a test is fictional (ADR-0027). Each group ends with its module's checks green. The numbers (migration 00029, contract 0.20.0, copy 8, prompt 3) are those of `main` on 19 December 2026 and are settled again in 9.4. The rules of `docs/metier.md` (RG-118, RG-121, RG-126, RG-129, RG-133, RG-140, RG-141) are already written, 19 December 2026.

## 1. Contract and migration

- [x] 1.1 `api/openapi.yaml` (D7, D8, design « What it touches »): `TopicWeight`, `NewsTopic.weight`, `TopicPatch.weight` and `decline_less`, `LessProposal`, `EditionList.less_proposals`, `DismissedRef`, `EditionCloseStory`, `Edition.general_close` and `tech_close`, the descriptions of `updateTopic`, `Edition.tech`, `listEditions`; version 0.20.0 (0.21.0 after the merge of `main`, 9.4); `docs/glossary.md`: the terms of « Vocabulary » of `design.md`, and the line « Événement écarté » rewritten (no longer a mask). Verify `make generate`, `make lint-api`, `make check-generated`, `make check-docs`.
- [x] 1.2 `00029_dismiss_learns.sql` (D6; `00030` after the merge of `main`, 9.4) and `latestVersion`. Tests on the pinned driver in `migrations_dismiss_learns_test.go`: the `CHECK` refuses a weight `double`; a topic of the catalogue gets `topic_id` on its events of an edition kept, a `theme-1` gets none; deleting an edition deletes its close stories and articles. Verify `make test-backend`.

## 2. Backend: the store

- [x] 2.1 `store/dismissals.go` `WeighingDismissals` (D1): failing tests first, then the query. Store-level tests of the window (E-7 to E-1), put back, the three cases of « A followed event does not weigh », the order, `user_id`. Verify `go test ./internal/store/...`.
- [x] 2.2 `store/editions.go` (D4): `SaveEdition` writes the close events in its transaction; `EditionCandidates` excludes their pages; `store/editions_read.go` reads them for `KeptEdition`; `topic_id` written with each event. Tests: the scenario « A page close to a dismissal does not come back » (`news-edition`), « Close events are deleted with their edition », « An edition that cannot be saved keeps no close event », « A close event whose dismissed event is deleted shows no resemblance » (the join on `dismissed_story_id` and `user_id`, `dismissed` null once the key is set to null).
- [x] 2.3 `store/topics.go` (D5, D7): weight read with each topic, `SetTopicWeight`, `DeclineLess`; `store.LessProposals`. Tests: the seven scenarios of « The list proposes less room for a topic » at the store level, the two of « A followed topic has a weight » at the store level.
- [x] 2.4 `docs/spec-v1.md` (« Modèle de données »: `topics.weight`, `less_declined_at`, `edition_stories.topic_id`, `edition_close_*`). `code-reviewer` on the slice, then the commit.

## 3. Backend: the making of the edition

- [x] 3.1 `edition/topics.go`, `edition/events.go` (D5): `Topic.ID`, `Topic.Places`; `techWatch` by places. Tests: the modified scenarios « A topic holds two events at most », « The weight of a topic gives its places », « The section holds ten events at most », « A next step of the tech watch takes no place of its topic ».
- [x] 3.2 `edition/dismissals.go`, `edition.go`, `try.go` (D1, D2): read the dismissals with the follows when the try starts, build `dismissed` (title or 3 allowed titles, topic key of the morning, 40, then 6,000 bytes), ask their sites with the others. Tests: the nine scenarios of « The sorting is told the events dismissed in the seven days before », the five of « A dismissed event is sent by its title, or by titles the AI may read », « Long titles leave out the oldest dismissed events ».
- [x] 3.3 `edition/events.go` (D3): `dismissed_like` applied after `nextSteps`; close events by section, 10 at most; `withoutAny` reads no dismissal. Tests: the six scenarios of « The next step of a dismissed event is set aside », the four of « An event close to a dismissal of Ta veille is set aside for its topic only », the one of « A followed event wins over a dismissal », the one of « Without the AI no dismissal weighs », the six of « The events close to a dismissal are kept with their edition » that are not store-only.
- [x] 3.4 Replace `edition/dismissed_test.go` (the removed requirement of `edition-reading`) by the tests above; the log of the edition counts `close_general`, `close_tech` (D11). `code-reviewer` on the slice, then the commit.

## 4. Backend: the requests and the answers

- [x] 4.1 `newswriting/request.go` (D2, D9): `dismissed` in `sortMessage`, measured by `sortBody`. Tests: « The request keeps its limit with the dismissed events », « Two weights send the same requests », « Nothing of an item reaches a dismissal » (in `privacy_test.go`, with an item made private).
- [x] 4.2 `newswriting/answer.go`, `checks.go` (D3): `dismissed_like` read, an unknown `id` or `how` dropped; the log line of each sorting counts `dismissed` and `close` (D11). Tests: « An unknown dismissed event is ignored », « The log counts the dismissals ».
- [x] 4.3 `code-reviewer` on the slice, then the commit.

## 5. Backend: the API

- [x] 5.1 `internal/news/choices.go`, `httpapi/news.go` (D5, D7): `weight` in the answers, `weight` and `decline_less` taken by `updateTopic`. Tests: the two scenarios of « A followed topic has a weight », the three of « The weight of a topic is changed by the user only », the three of « A proposal of less room is declined for thirty days », the two of « The weight and the refusal of another user are out of reach » (the isolation sweep gains both members).
- [x] 5.2 `httpapi/editions.go` (D4, D7): `less_proposals` in `listEditions`, `general_close` and `tech_close` in `getEdition`. Tests: the four scenarios of « An edition answers its events close to a dismissal apart », the seven of « The list proposes less room for a topic » through the API.
- [x] 5.3 `docs/spec-v1.md` (« API REST »: the members; « Édition du matin »: the dismissals weigh, the close events, the weight). `code-reviewer` on the slice, then the commit.

## 6. Prompt version 3 and its trial

- [x] 6.1 Through `prompt-engineer` (D10): `docs/prompt/edition/sort-prompt.md` version 3 and its history, `sort-general.schema.json` and `sort-tech.schema.json` (`dismissed_like`), the fixed part under 8,000 bytes (its test). Verify `make check` (schemas bundled and tests of the fixed part).
- [x] 6.2 `docs/prompt/edition/README.md`: `dismissed` in « Trier », `dismissed_like` in « Réponses », the rows « Écarts » and « Événements » (3, 2 or 1 by weight) of « Ce que le code contrôle ». Verify `make check-docs`.
- [x] 6.3 `cmd/tryedition` (D12): `-dismiss N` and `DISMISS` in the Makefile, disjoint from `-follow`; the report's sections; `capUSD` 0.70 with its test and comments; `backend/CLAUDE.md` and the Makefile's help say 0.70 $. Tests in `cmd/tryedition` with the fake service. Verify `go test ./cmd/tryedition/...`.
- [x] 6.4 Dry run: `make try-edition DRY_RUN=1 MORNINGS="…" FOLLOW=3 DISMISS=6` on three saved mornings. It must estimate 0.35 $ at most and fit within what the ledger leaves under 0.70 $; otherwise stop and ask Ghislain.
- [x] 6.5 Paid run (agreement of Ghislain, 19 December 2026, Q4): once with `DISMISS=6`, plus one morning without dismissal to compare with version 2. Read the report: wrong removals and missed next steps counted; more than one wrong removal in five sends the prompt back to 6.1. Write the outcome and the cost in `design.md` (« Trial »). Then the commit.

## 7. App: the copy

- [x] 7.1 Copy version 8 (D8; version 9 after the merge of `main`, 9.4): table `less_proposals`; `openCopy` empties it for another fingerprint, a full resync keeps it; `refreshEditions` replaces it from the list. Tests: the four scenarios of « The copy holds the proposals of less room », the two of « The copy holds the close events with their edition », and « The copy's schema is versioned » still green.
- [x] 7.2 `docs/dev/conventions-app.md` (« Copie locale »: the proposals). `code-reviewer` on the slice, then the commit.

## 8. App: the screens

- [x] 8.1 `features/edition/CloseLine.tsx` in `EditionSection` (D8): the five scenarios of « A section shows what the AI set aside as close to a dismissal », the three of « A dismissal is put back from its close event while its edition is on the iPhone ».
- [x] 8.2 `features/edition/LessProposal.tsx` (D8): the six scenarios of « Hippo proposes less room under Ta veille ».
- [x] 8.3 `features/edition/storyActions.ts`, `texts.ts` (D8): the two toasts; the modified scenarios of « Each action says what it did, with « Annuler » » (`edition-gestures`).
- [x] 8.4 `features/news/TopicScreen.tsx`, `useNewsWrites.ts` (D8): the three scenarios of « The page of a topic sets its weight ».
- [x] 8.5 `features/news/NewsScreen.tsx` (D8): the four scenarios of « The page Ta veille lists the dismissed events of the last seven days ».
- [x] 8.6 `docs/spec-v1.md` (« Application mobile »: Aujourd'hui, Ta veille). `code-reviewer`, `/web-design-guidelines` on the slice, then the commit.

## 9. Integration checks

- [x] 9.1 `make check` is green; `git diff` of `infra/`, `app/package.json` and `backend/go.mod` is empty; no title in the logs of a local run of the edition.
- [x] 9.2 On the simulator (iPhone 18 Pro; done on the iPhone 17, the 18 Pro being in use; the toasts, offline, the largest text size and VoiceOver announcements left to the tests, see design « Simulator check »), against a local backend with fictional editions: dismiss (both toasts), the close line and « Remettre », the proposal line (« Moins », « Non merci », offline), the weight on a topic's page, « Écartés ces 7 jours » offline then online; light, dark, the largest text size, VoiceOver on the new lines.
- [x] 9.3 `code-reviewer` and `/web-design-guidelines` on the whole diff, findings settled, then `/opsx:verify`.
- [x] 9.4 Just before merging: `main` merged into the branch, the numbers of the migration, the contract, the copy and the prompt settled against `main` and the open pull requests (D13). Main merged, numbers settled on 19 December 2026 (D13: `00030`, 0.21.0, copy 9, story E8-09), local `make check` green.
- [ ] 9.4.1 The CI green again after the merge of `main` (9.4).
- [x] 9.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

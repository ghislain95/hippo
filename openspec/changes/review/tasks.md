# Tasks

No contract, server migration, prompt or fiche schema change. The work starts with the copy's migration 2 (its contract on the phone), then the sync, the block, and the screen. Every scenario of the deltas has one jest test with its exact title: the copy a real `node:sqlite` file filled by fake sync pages (never mocked), the screens on the real routes (`renderApp`, `await render`), the review, completion and management routes answered by `FakeWrites`, the syncs by `FakeSyncServer` (design D13). Before coding: `graphify check-update .`, read RG-70 to RG-74, RG-97, RG-98, RG-100, ADR-0018, ADR-0035, and the « Hérité de… » lines of E5-06 in `docs/backlog.md`. Never use the names `CategorySheet.tsx`, `ContentTypeSheet.tsx`, `TagsSheet.tsx`, `index.ts` in `features/classification/` (reserved for the Fiche session). No new dependency: stop and say so if one seems needed.

## 1. Copy migration 2

- [x] 1.1 `features/offline/__fixtures__/olderCopy.ts`: `asVersion1(db)` reverses entry 2's schema only (design D13), with its own test comparing `PRAGMA table_info` of `items`, `next_items` and `sync_state` to a copy created by entry 1 alone; verify the test passes once 1.3 exists
- [x] 1.2 Tests first, see them fail: offline-cache « A new copy is created at the current version » (version 2), « A copy of an unknown version is dropped and refilled », « A copy of version 1 is migrated without a full sync », « A migrated copy does not know its review date before its next sync », « A full sync interrupted under version 1 resumes after the migration », « A copy filled for another token forgets its review date »
- [x] 1.3 `schema.ts`: `SCHEMA_VERSION = 2`, entry 2 appended (entry 1 untouched), `addAnalysisColumn` (fill from `items.item` in JS, an unreadable date left null), the next copy migrated when present, `createNextCopy` calling the column step, the comment that `dataTables` and `createIndexes` are frozen, the fingerprint reset of the review date (design D2); verify 1.1 and 1.2 pass and the existing `schema.test.ts`, `sync.*.test.ts` stay green
- [x] 1.4 `docs/dev/conventions-app.md` « Copie locale » (a migration adds a step shared by its entry and `createNextCopy`, never edits `dataTables` nor `createIndexes`; the next copy of an interrupted full sync is migrated too) and `docs/dev/testing.md` « Copie locale » (`asVersion1`, the only schema SQL of the fixtures, no data); verify `make check-docs`

## 2. Analysis date and review date in the sync

- [x] 2.1 Tests first: `reviewDateOf` table test (member absent, `null`, `garbage`, `.1` and `.100`, an offset)
- [x] 2.2 Tests first, see them fail: offline-cache « An analysed item keeps its analysis date », « A reanalysis replaces the analysis date », « A full sync keeps the analysis dates it brings », « The review date of the last page is kept », « An earlier review date replaces a later one », « A null review date replaces a date », « A page without review date leaves it unknown », « An unreadable review date leaves it unknown », « A sync cut before its last page keeps the review date »
- [x] 2.3 Tests first, see them fail: offline-cache « Items analysed after the review date are counted with the proposals », « Dates written differently are the same instant », « A deleted item no longer counts », « An unknown review date gives no counts »
- [x] 2.4 `apply.ts` (`analyzed_ms` in `upsertItem`, `reviewDateOf`), `sync.ts` (the review date written with the last page's token; `applied()` when it changed, even on an empty page), `queries.ts` (`reviewCounts`) (design D3, D4); verify 2.1 to 2.3 pass, the whole `features/offline` suite is green and `git grep -n console app/src/features/offline` is empty
- [x] 2.5 `docs/spec-v1.md` « Hors ligne » (the copy keeps each item's analysis date and the review date of the last page, replaced, unknown when absent; the block reads it offline; the review itself is online only); verify `make check-docs`

## 3. The block in Aujourd'hui

- [x] 3.1 Tests first: `texts.ts` table tests for `blockLine` and the block's accessibility label (every agreement of the today scenario « The counts agree in number », zero proposals)
- [x] 3.2 Tests first, see them fail: today « The block counts the items filed and the proposals », « The counts agree in number », « Before any review every analysed item counts », « Proposals alone show no block », « An item analysed at the very instant of the review date does not count », « A private item that kept its result counts », « A copy that does not know the review date shows no block », « The block is shown offline », « A sync that brings only a later review date removes the block », « A sync that brings an earlier review date shows the block again », « Nothing to read », « Nothing to read under the review block »
- [x] 3.3 `features/review/texts.ts` (block texts), `features/today/ReviewBlock.tsx`, `useToday` with `review`, `TodayScreen` with the block first (design D5); the block's `onPress` navigates to `/review` (route added in 4.2); verify 3.1 and 3.2 pass and the existing today tests stay green

## 4. Review screen: reading and showing

- [x] 4.1 Tests first: `formatReviewDate` table test (today, yesterday, two and six days before, seven days before, another year, both changes of hour, midnight), `texts.ts` subtitle (singular, plural, first review), proposal lines (subcategory with root, root, root not in the copy, type), item row accessibility label; `aReview` builder in `src/testing/` with its use in one test
- [x] 4.2 Tests first, see them fail: review-screen « Pressing the block opens the review and reads it », « Opening the review again reads it again », « The count and the date of the last review are said », « The date of the last review follows the calendar day », « A first review says so », « A proposed subcategory is shown with its root, count and reason », « A proposed type is shown with its count and generic fiche », « A proposed root category and a proposal without reason », « Categories come before types, in the order answered », « Without any proposal there is no Propositions section », today « The block is a button that opens the review »
- [x] 4.3 Tests first, see them fail: review-screen « Items are listed in the order of the review with their names », « A proposed category or type carries its badge », « An item not in the copy yet is listed as the review answered it », « A private item with a result is listed », « Touching an item opens it in the Aujourd'hui tab »
- [x] 4.4 Tests first, see them fail: review-screen « The review offline says so and can be read again », « A review without answer within 15 seconds is offline », « A refused token is shown on the screen », « A server error is shown with its status », « Nothing new is said and Terminer stays », « Proposals without item are shown alone »
- [x] 4.5 Route `(tabs)/(today)/review.tsx` and its `Stack.Screen` in `(today,library)/_layout.tsx`; `useReview` (one read per opening, 15 s bound, a sync at opening, design D7), `queries.ts` `reviewEntries` and `useReviewEntries` (design D8), `ReviewScreen` with `FlatList`, header, states of design D12, `ProposalCard` (untreated), `ReviewItemRow`, `ui/dates.ts` `formatReviewDate` (design D6); verify 4.1 to 4.4 pass and `git grep -n console app/src/features/review` is empty
- [x] 4.6 `docs/dev/conventions-app.md` « Routes et navigation » (`(tabs)/(today)/review.tsx`, in the Aujourd'hui stack; « Terminer » replaces « Réglages » in its header), `docs/glossary.md` (« Revue de la nuit » block `ReviewBlock`; the review screen `ReviewScreen`, route `review` of `(today)`; `analyzed_ms` of the copy under the analysis date), `docs/spec-v1.md` « Application mobile » (Aujourd'hui row with the block; Revue row: reached from the block, online only, proposals first, cards from the copy); verify `make check-docs`

## 5. Proposal gestures

- [x] 5.1 Tests first: `proposalRename.ts` table tests (blank, unchanged, unchanged with a stored line break, 50 and 51 code points for a category, 40 and 41 for a type, a new name trimmed), `treated.ts` table tests (each treatment, both genders, one and several items, the last treatment wins), `renamePrompt` with and without a verb
- [x] 5.2 Tests first, see them fail: review-screen « A gesture does not read the review again », « Coming back from an item keeps the review as shown », « Accepting a proposed category marks it accepted », « Accepting a proposed type marks it accepted », « A treated proposal stays after the sync », « The cards follow the copy after a gesture »
- [x] 5.3 Tests first, see them fail: review-screen « Renaming a proposed category sends its name and accepts it », « Renaming a proposed type has no sentence about the AI », « The name unchanged accepts only », « A blank name or a cancelled prompt sends nothing », « A name too long is said before sending », « A name already taken is said and changes nothing »
- [x] 5.4 Tests first, see them fail: review-screen « Merging a proposed type shows where it went », « Merging a proposed category shows where it went », « A cancelled merge leaves the proposal as it was », and a test that mounts the review twice and gets one treatment per merge (design Risks, `mergeEvents`)
- [x] 5.5 Tests first, see them fail: review-screen « A gesture without network is refused and changes nothing », « A proposal removed meanwhile is said », « Gestures wait for the write in progress »
- [x] 5.6 `askName` verb (`dialogs.ts`, `renamePrompt.ts`; Explorer unchanged), `mergeEvents.ts` and its announcement in `MergeTargetSheet` on `done`, `useProposalGestures`, `proposalRename.ts`, `treated.ts`, `ProposalCard` treated state, `WritePending` on the review (design D9, D10); `answerPrompt` of `renderApp` presses the prompt's confirming verb; verify 5.1 to 5.5 pass, the whole `classification-actions` and `explore` suites stay green, and `git grep -n console app/src/features/classification` is empty
- [x] 5.7 `docs/dev/conventions-app.md` « Écritures de gestion » (the review reuses the writes; `mergeEvents` tells a screen that a merge was done; `askName`'s confirming verb) and `docs/dev/testing.md` (`aReview`, `answerPrompt` with a verb); verify `make check-docs`

## 6. Terminer

- [x] 6.1 Tests first: `completionAlertOf` table test (`noAnswer`, `401`, `400` with and without detail, `404`)
- [x] 6.2 Tests first, see them fail: review-screen « Terminer sends the date the review answered », « Terminer la revue below the items does the same », « Terminer leaves untreated proposals untouched », « The block disappears once the sync brings the new review date », « An item analysed during the review keeps the block », « A review without any date goes back without sending »
- [x] 6.3 Tests first, see them fail: review-screen « A lost completion is sent again with the same date », « Terminer offline stays on the review », « A refused completion is said », « A refused token is said », « The review logs no content »
- [x] 6.4 `sendBounded` exported from `useClassificationWrites`, `useCompleteReview` (key `['review']`, the answered string sent as is, one write at a time with the gestures, sync after each attempt, back by `useCloseSheet`), `askRetryCompletion` in `dialogs.ts`, both « Terminer » (design D11); verify 6.1 to 6.3 pass and the whole app suite is green
- [x] 6.5 `docs/dev/conventions-app.md` « Écritures de gestion » (the completion: its own key, one write at a time with the gestures, the answered string sent as is, a lost answer sent again) and `docs/spec-v1.md` « Application mobile » (Terminer: the answered borne, never the phone's clock; back to Aujourd'hui; the block goes with the sync); verify `make check-docs`

## 7. Device check

- [x] 7.1 `make build-ios-sim`, then the iPhone 18 Pro simulator with a local backend and fictitious items analysed after a review, a proposed category and a proposed type: items 1 to 10 of the design's QA checklist, light and dark, largest text size; light and dark screenshots for the grouped QA; any deviation recorded in design.md

## 8. Checks

- [ ] 8.1 `make check` green
- [x] 8.2 `code-reviewer` on the uncommitted diff, plus `/web-design-guidelines` on the app UI files; findings fixed or answered
- [ ] 8.3 `/opsx:verify` passes
- [ ] 8.4 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)

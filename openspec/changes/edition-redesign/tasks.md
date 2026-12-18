# Tasks

Tests first: each scenario is one test, written, seen failing, then made to pass, and bears its name. D1 to D16 are the decisions of `design.md`. Every title, medium and link in a test is fictional (ADR-0027). Each group ends with its module's checks green. The numbers (migration 00028, contract 0.19.0, copy 7, queue 6) are those of `main` on 18 December 2026 and are settled again in 8.4.

## 1. Rules, vocabulary, contract and migration

- [x] 1.1 `docs/metier.md`: RG-122 and RG-123 rewritten, RG-133 and RG-134 added, RG-125, RG-128 and RG-129 retouched, dated 18 December 2026; `docs/glossary.md`: the terms of « Vocabulary », and « Pastille « accepte l'IA » » marked removed by this change; E8-07 in `docs/backlog.md`. Verify `make check-docs`.
- [x] 1.2 `api/openapi.yaml` (D1, D3, D4, D9): `EditionStory.id`; `EditionStoryState`; `EditionHead.story_states`, `Edition.story_states`; parameter `StoryId`; `markEditionStory` with `EditionStoryChange` and its statuses; the description of `markEditionRead`, `listEditions` and `Edition`; `getEditionGestures`, `setEditionGestures`, `EditionGestures`, `EditionGestureAction`; version 0.19.0. `make generate`, `make lint-api`, `make check-generated`.
- [x] 1.3 `00028_edition_redesign.sql` (D2) and `latestVersion`. Tests on the pinned driver: the `CHECK` refuses a `read` of 2 and an unknown action; the scenario « The update reads the events of a finished edition ».

## 2. Backend: the state of the events

- [x] 2.1 `store/editions_read.go`: `story_states` in `EditionHeads`, `KeptEdition`, and the id of each event (D1, D3). The two scenarios of « Each event of an edition is named and tells its state ».
- [x] 2.2 `store.MarkEditionStory` (D1, D4): the six scenarios of « An event is marked read, unread, dismissed or put back », the two of « Dismissing an event marks it read », the two of « A mark names an event of the edition as it was made ».
- [x] 2.3 `store.MarkEditionRead` reads the unread events at the first finish only, in its transaction (D5): the six scenarios of « An edition is marked read once ».
- [x] 2.4 `httpapi/editions.go`: `markEditionStory`, `story_states` in the three answers. The scenario of « A mark that breaks the contract is refused », the two of « An unknown edition is not found », the three of « The editions of another user are out of reach » (the isolation sweep gains `markEditionStory`), the one of « Nothing is left of a deleted edition », the two of « No cache and no log keeps an edition ».
- [x] 2.5 `internal/edition` test (D6): « The next edition is made as if nothing were dismissed », with the fake analyzer.
- [x] 2.6 `docs/spec-v1.md` (« Modèle de données », « API REST », « Édition du matin »: the state of the events), the mandatory isolation test listed in `docs/dev/testing.md` if it names the operations. `code-reviewer` on the slice, then the commit.

## 3. Backend: the swipe setting

- [x] 3.1 `store/edition_gestures.go` (D2, D13): read with the defaults, write in one statement. `httpapi`: `getEditionGestures`, `setEditionGestures`. The scenario of « The swipe setting is read from the server », the two of « The swipe setting is changed whole », the one of « The swipe setting of another user is out of reach » (the isolation sweep gains both operations).
- [x] 3.2 `docs/spec-v1.md` (API, model: `edition_gestures`). `code-reviewer` on the slice, then the commit.

## 4. App: the copy and the queue

- [x] 4.1 Copy version 7 (D14): column `states`, table `gesture_setting`, `made_at` emptied; `openCopy` empties both for another fingerprint. The scenario of « The editions of an older copy are asked again for their identifiers », and « Another token loses the setting ».
- [x] 4.2 `refreshEditions` stores `story_states` without asking an edition again (D3); `refreshGestures` in the same follow-up (D13). The two scenarios of « The copy holds the state of the events of each edition », the two others of « The copy holds the swipe setting ».
- [x] 4.3 Queue version 6: `queue/StoryMarks.ts` (D4), `dropUnread` at the finish (D5), the replay after the finishes and before the follows, the overlay `laidOverStates`. The four scenarios of « The marks of an event are queued and shown at once », the three of « The marks go after the finishes… », the two of « A mark the server refuses is dropped silently », the two of « The queue keeps what waits when it learns the marks ».
- [x] 4.4 `useEditions.ts` gives the states; `useStoryMarks()`, `useGestures()`; `docs/dev/conventions-app.md` (« Copie locale »: the states, the marks, the setting). `code-reviewer` on the slice, then the commit.

## 5. App: the list and the swipes

- [x] 5.1 Spike on the iPhone 18 Pro simulator (D8): `useSwipe` on one `StoryRow` in Aujourd'hui's `ScrollView`; horizontal swipe without vertical drift, vertical scroll untouched, no swipe during momentum. Write the outcome in `design.md` D8. If neither shape holds: stop and ask Ghislain (new dependency).
- [x] 5.2 `shown.ts` and `MorningEdition`, `EditionBlock` (D7): the seven scenarios of « The screen says what it knows of the edition of the day », the four of « The previous mornings stay readable », the three of « Another edition brings the screen back to its top ».
- [x] 5.3 `StoryRow` as a line, `MediaInitials`, `summaryOf` (D12); `StoryText`, `SourceLinks`, `AiMark` and their tests removed. The four scenarios of « The edition is scanned by its titles and has an end », the two of « A line tells whether its event is read », the three of « An event says that it is in the library », the five of « Tu suis… », the four of « What is missing is said without filling », the five of « J'ai terminé… », and « The importance is told soberly » still green.
- [x] 5.4 `EditionSection` and `DismissedLine` (D12): the three scenarios of « A surplus is folded, never thrown away », the four of « A dismissed event leaves the list and can be put back ».
- [x] 5.5 `storyActions.ts` (pure) and `useStoryActions` (D9): unit tests of each action and reason.
- [x] 5.6 `ui/Toast.tsx`, `ToastProvider` (D10): the four scenarios of « Each action says what it did, with « Annuler » ».
- [x] 5.7 `SwipeRow` on the lines, `ContextMenu`, `menuAccessibility` (D8, D9): the four scenarios of « A swipe beyond a third of the line… », the four of « Each action toggles… », the four of « An impossible action… », the two of « A long press gives every action », the one of « VoiceOver reaches every action… », the three of « Swipes are offered in the list of an edition only ».
- [x] 5.8 Accessibility of the list: the four scenarios of « The list of the edition is usable with VoiceOver and at any text size ».
- [ ] 5.9 `docs/spec-v1.md` (« Application mobile »: Aujourd'hui), `docs/dev/conventions-app.md` (« Glisser une ligne »: the swipe of a row). `code-reviewer`, `/web-design-guidelines`, `/review-animations` on the slice, then the commit.

## 6. App: the screen of the event

- [ ] 6.1 Routes `editions/[date]/index.tsx` (moved) and `editions/[date]/[story].tsx`, `(today,library)/_layout.tsx`; `StoryScreen`, `navigation.ts` (D11). The two scenarios of « Touching a line opens the screen of its event », the three of « Opening the screen marks the event read », the two of « Précédente and Suivante… ».
- [ ] 6.2 `WrittenBy`, `StoryBody`, `SourceTag`, `MediaList`, `ArticleRow` (D11): the scenario of « The screen says who wrote the text », the two of « Each sentence names its first medium… », the two of « The articles of the event are listed… », the two of « Only web links are opened from the screen », the two of « The screen of a next step… ».
- [ ] 6.3 `KeepRow` and `FollowRow` on the screen, « Pas pour moi » (D9, D11): the scenario of « The screen gives Garder, Suivre and Pas pour moi », the three of « A news item is kept from the screen of its event », the three of « The article kept is named before the gesture », the one of « A medium that refuses the AI is kept as a link », the three of « The screen says that the event is in the library », the six of « Keeping can be undone… »; in `follow-screens`, the four of « An event is followed from its screen », the three of « Suivre says when it cannot follow ».
- [ ] 6.4 Accessibility: the three scenarios of « The screen is usable with VoiceOver… », the two of « Keeping is usable with VoiceOver… » (`story-screen`), the two of « Following is usable with VoiceOver… » (`follow-screens`).
- [ ] 6.5 `docs/dev/conventions-app.md` (« Routes et navigation »: the two routes), `docs/spec-v1.md`. `code-reviewer`, `/web-design-guidelines` on the slice, then the commit.

## 7. App: Réglages

- [ ] 7.1 `GesturesSection`, the sheet `gesture-side.tsx` (D13): the two scenarios of « Réglages sets the swipes of the edition », the two of « A swipe setting is changed online only », the two of « Réglages shows its sections in order ».
- [ ] 7.2 `docs/spec-v1.md` (Réglages). `code-reviewer`, `/web-design-guidelines` on the slice, then the commit.

## 8. Integration checks

- [ ] 8.1 `make check` is green; no log in the app's folders touched; `git diff` of `infra/`, `app/package.json` and `backend/go.mod` is empty.
- [ ] 8.2 On the simulator (iPhone 18 Pro), against a local backend with fictional editions: swipe each action both ways, the long press, VoiceOver actions, the screen with « Précédente » / « Suivante », dismiss and « Revoir », yesterday's edition before 5:00 and after, offline then online; light, dark, the largest text size, reduced motion.
- [ ] 8.3 `code-reviewer` and `/web-design-guidelines` on the whole diff, findings settled, then `/opsx:verify`.
- [ ] 8.4 Just before merging: `main` merged into the branch, the numbers of the migration, the contract, the copy and the queue settled against `main` and the open pull requests, the CI green again.
- [ ] 8.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

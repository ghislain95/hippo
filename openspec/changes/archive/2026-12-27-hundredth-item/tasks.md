# Tasks

Before each group: `graphify check-update .`, then `graphify affected` on what it changes. Each test is named after its scenario, written first and seen to fail. On the Mac, only the tests of the files changed; the full suites run once, in group 5. Groups 1 and 2 make one commit, 3 and 4 another: between 3 and 4 the app would drop a name without having shown its hundred.

## 1. Contract and migration

- [x] 1.1 `api/openapi.yaml`: header `Completion-Id` of `completeReview` (optional, schema `Ulid`), member `hundred` of `ReviewDone` (`[integer, "null"]`, required, minimum 100, multiple of 100), the descriptions, version 0.30.0; then `make generate` (design D2, D5).
- [x] 1.2 Failing test on a database at version 38 with two users, then `00039_celebrated_hundred.sql` and `latestVersion` (D4): « The first review after the update is silent », its part on the rows and the sequences. The items are made by one SQL statement.
- [x] 1.3 Documentation: `docs/spec-v1.md` (the keys of `settings`, the table of the routes), `docs/glossary.md` (« Centaine », « Nom d'une fin de revue »).

## 2. The server

- [x] 2.1 Failing tests, pure, a table, then `nextCelebration` in `internal/review` (D1): 99, 100, 104, 250; a last one equal, greater, unreadable; the same name, another.
- [x] 2.2 Failing tests on a real database, then `Celebration` and the last argument of `UpdateLastReview`, nil in its eight test callers (D1): the row read and written in its two forms, the date alone, the hundred alone, neither, both rolled back together (`storetest.RefuseSettingWrites`), another user's items not counted.
- [x] 2.3 Failing tests through the API, then `review.Service.Complete` and the handler, `isULID` on the header (D2). `completedAs` reads both members. « A hundred is answered to the review completed after it », « Every item that has a category counts, and no other », « Several hundreds at once answer the highest », « Deletions do not bring a hundred back », « A review with nothing new celebrates too », « Each user has their own hundreds ».
- [x] 2.4 Failing tests, then what they ask: « The same completion sent again is answered the same hundred », « Two iPhones at once share one moment » (with `-race`), « An app that does not name its completion leaves the hundred », « A name that is no ULID is refused », « An unreadable record does not stop a review », and the end of « The first review after the update is silent ».
- [x] 2.5 Failing test, then nothing to change if it passes: « The hundred sends nothing to the AI and is not logged ».
- [x] 2.6 Documentation: `docs/spec-v1.md` (« Terminer »: the header, the hundred, one transaction), `docs/dev/conventions-backend.md` (who writes `settings`).

## 3. The app: the name, and when the review closes

- [x] 3.1 `completionId`, optional, in what `FakeWrites` records; `docs/dev/testing.md` says it.
- [x] 3.2 Failing tests, then `hundred/completionName.ts` on `ulid`, and `useCompleteReview`, which sends the header and answers `{ hundred }` or null instead of closing; the screen forgets the cards, then closes (D3, D6): « Without a hundred the review closes at once ». The tests of `complete.test.tsx` stay as they are.
- [x] 3.3 Failing test, pure, a table, then `hundred/hundredWords.ts` (D9): « The hundreds are spelled as French does ».

## 4. The moment

- [x] 4.1 `useAppActive` out of `useAmbient`, its tests unchanged; `flood` and `crossing`, `floodOf` and `crossOf` in `movements.ts`, with pure tests; the title size `display` in `tokens.json` and `Title` (D7 to D10).
- [x] 4.2 Failing tests with a fake clock, then `hundred/useMoment` (D7): the three phases, a touch in each, reduced motion, VoiceOver, the app put aside in each phase.
- [x] 4.3 Failing tests with the real engine, then `ui/motion/InkFlood` and `ui/motion/Words` (D8, D9): unseen before the engine plays, the plain surface after, the wait of each word. « The ink is seen over the night and read ».
- [x] 4.4 Failing tests on the screen, then `hundred/HundredMoment` in its `Modal`, the clock of the iPhone, and the closing after it (D6): « The ink says the hundred, then the review closes », « A touch closes the moment », « A second tap on Terminer la revue does not close the moment », « A moment put aside is still there », « A hundred lost on its way is shown at the next try », « A review left before its answer keeps its hundred ».
- [x] 4.5 Failing tests, then `ui/art/Crossing` and the night that rests, `covered` through `ReviewDeck` and `Night` (D10): « The mascot crosses the ink alone », « The night rests under the ink, and little moves over it ».
- [x] 4.6 Failing tests, then what they ask (D7, D9): « With reduced motion the ink and its text are there at once », « VoiceOver reads the moment and closes it », « The largest texts are whole ».
- [x] 4.7 Documentation: `docs/dev/conventions-app.md` (« Mouvement »: the three movements and the bricks; « Dessins »: `Crossing`, the places of the mascot; « Titres »: `display`; « L'heure et la batterie »: a transparent `Modal` leaves the clock to the screen under it), `docs/glossary.md` (« Centième élément »), `docs/spec-v1.md` (the end of the review, « Terminer »), `docs/backlog.md` (E10-17, at the archive), and in `docs/metier.md` the mention that RG-153 is not in the app yet, its rule untouched.

## 5. Integration checks

- [x] 5.1 `code-reviewer` on the uncommitted diff, `/web-design-guidelines` and `/review-animations`, findings settled.
- [x] 5.2 No simulator in this session: the list at the end of `design.md` goes to the pull request, which the mother session looks at before it is merged.
- [x] 5.3 `make check` is green.
- [x] 5.4 `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 5.5 `/dod-check` passes (`make check` green, definition of done in `docs/dev/workflow.md`).

## 6. After the first look on the simulator (27 December 2026)

- [x] 6.1 Failing test on the review held as it closes, then `covered`, `HeldInk` and the emptied bar (D6): « The review is not seen again once the ink is there ».
- [x] 6.2 Failing tests, then `clockOnInk` (D6) and `balancedWidth` (D9).
- [x] 6.3 The specs `hundredth-item` and `ink-drawings`, `docs/dev/conventions-app.md`, `docs/spec-v1.md` and `docs/glossary.md` say it.

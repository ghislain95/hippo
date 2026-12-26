# Tasks

No contract, no migration, nothing to generate: `createCategory`, `createContentType` and `updateItem` are used as they are. Before each group: `graphify affected` on what it changes. Each group leaves `make check` green and is a commit of its own. Each test is named after its scenario.

## 1. Finding, moving, adding, without any screen

- [x] 1.1 The cases of a normalised name in `backend/internal/naming/testdata/category_keys.json`, read by the Go suite; failing on the app side, then `categoryNameKey` (design D4).
- [x] 1.2 Failing tests, pure, then `found` in `fileSearch.ts`: the order (same name, starts, holds), a name held in the text from 4 letters, any level, an empty text.
- [x] 1.3 Failing tests, pure, then `moveTo` in `filing.ts` (D3): in place of the main one, exchanged, the same one touched again. `toggle`, `isFull`, `carriedOver` as they are.
- [x] 1.4 Failing tests, pure, then `withCreated`, the places offered (a taken one left out, the first one chosen) and the colour of a root (D5): inheritance, order beside the arranged and the others, forgotten once held by the copy.
- [x] 1.5 Documentation: `docs/dev/conventions-app.md` (the twin of the normalised name), `docs/glossary.md` (« Nom normalisé »: the app has it too).

## 2. The sheet files in what exists

The new sheet takes the route `/filing/<id>` at once, in new files. `/correct/<id>` and `/item-type/<id>` stay as they are, with their row and their tree, until group 4.

- [x] 2.1 Failing tests, then the row with its three targets, beside `FilingRow` (D3): « A category that has subcategories is chosen by its name », « VoiceOver has every gesture on one element ».
- [x] 2.2 Failing tests, then the draft and its writes (`useFilingDraft`, from `CorrectSheet`): « Only what changed is written », « Annuler and an unchanged draft write nothing », « What could not be kept leaves the sheet open with its draft », « A category of the draft deleted meanwhile leaves the others », « A draft left without any category goes back to those of the item », « A category merged meanwhile gives its place in the draft », « Ranger opened again at once starts from the last filing ».
- [x] 2.3 Failing tests, then the sheet on its route, one height, its three kinds and its head (D6): « The sheet shows the three values of the item », « An item gone from the copy is said », « The branches of the item are unfolded, the others folded », « The shelves stay as they were », « A proposed category is marked and can be chosen », « A touch on a name moves the item », « A touch on another category of the item exchanges the two », « The box adds and takes out », « Taking out the main category makes the first of the others the main one », « An item taken out of everything goes to À trier », « One category more than the server takes is refused in words ».
- [x] 2.4 Failing tests, then the field and what it finds: « A category is found whatever its accents and its depth », « A category is found however the iPhone types its name », « Two categories of the same name are told apart », « The return key chooses only what has this very name ».
- [x] 2.5 Failing tests, then the types and the tags: « The types are listed with their proposals », « A typed tag is normalised », « An invalid, duplicate or sixth tag is not added », « Existing tags are filtered while typing ».
- [x] 2.6 Failing tests, then the layout: « Nothing is hidden by the keyboard nor by the button », « At the largest text sizes everything scrolls », « With reduced motion the sheet does not move ».
- [x] 2.7 Failing tests, then the message: « Annuler brings back the categories, the type and the tags », « A first type is said without Annuler », « Annuler brings back the categories and leaves a first type », « A category deleted meanwhile is not brought back ».
- [x] 2.8 Documentation: `docs/dev/conventions-app.md` (a view laid over the list of a sheet, « Écritures d'un élément »: one draft, one button).

## 3. The sheet creates

- [x] 3.1 Failing tests, then the block « Où la mettre ? » and `POST /api/categories` through `useClassificationWrites` (D5): « A near name is shown before a creation », « A category is created under the one of the item », « A category of the first level gets a colour », « A category is created at any level », « A name taken in one place can be created in another », « A category created for a private item sends its name only », « A name too long is refused before it is sent », « A category just created stays in the draft until the copy holds it ».
- [x] 3.2 Failing test, then the type: « A type is created and given ».
- [x] 3.3 Failing tests, then what fails (D2): « Without network an item is filed, and a creation says why not », « A name taken meanwhile is said, then found », « Nothing is written while a creation waits », « A category created then left stays and is said », « A filing not kept after a creation does not create again », « The network lost after a creation leaves the filing waiting ». As it is: « Managing logs no name », run over the sheet too.
- [x] 3.4 Documentation: `docs/dev/conventions-app.md` (« Écritures de gestion »: a creation inside a sheet that files), `docs/dev/testing.md` if a brick of test is added.

## 4. One sheet everywhere

- [x] 4.1 Failing tests on the fiche: « Each way in opens the sheet on its kind », « An item in À trier is filed without network », « A type is chosen from the header », « An item without a type is given one », « A message stands above what floats over a fiche ».
- [x] 4.2 The kind as a parameter of the route; `filingHref` in `FicheHeader`, `FicheScreen`, `ReviewScreen`, `ReviewItemRow`, `useItemActions`, by `navigate` (D1).
- [x] 4.3 The deletions of `design.md`; the tests that still hold follow the sheet. Every scenario of the requirements that name it still passes, adapted: `item-fiche` (« A fiche opened from a card of the review can be settled there »), `review-screen` (« An item of the review can be corrected from its context menu », « A card follows the finger and a gesture never writes »), `item-gestures` (« A swipe opens the correction sheet »), `app-shell` (« Every list of categories shows the same icons »), `category-arrangement` (« Every list follows the order of the user »).
- [x] 4.4 Documentation: `docs/glossary.md` (« Ranger » as the one sheet, « Corriger » as the gesture), `docs/dev/conventions-app.md` (the table of the routes, « Écritures »), `docs/spec-v1.md` (the fiche, the sheets, the writes).

## 5. In the review, the card leaves by itself

- [x] 5.1 Failing tests: « A card filed in the sheet goes to its new category by itself », « The sheet closed without its button keeps the card », « An item filed from its fiche keeps its card », « Corriger works without network »; the two waits, 420 and 800 ms, with a fake clock.
- [x] 5.2 `filed` in `filedEvents.ts`, the card remembered by `ReviewScreen`, the wait in `useDeck.ts` (D7).
- [x] 5.3 Failing tests, then `unfiled`: « Annuler of the message brings the card back », « Annuler of the message brings back no other card ».
- [x] 5.4 As they are: « Bien rangé shows the next card and sends nothing », « Plus tard leaves the proposal untreated », « A treated proposal stays until Suivante », « A quick second press passes a second card ».
- [x] 5.5 Documentation: `docs/spec-v1.md` (the review), `docs/dev/conventions-app.md` (events between a sheet and a screen).

## 6. The row shows what received a card

- [x] 6.1 Failing tests, pure, then `dockOf`, `goalOf` and `present` (D8): what is shown, those that received last, the goal of a card not in the row yet, the room that does not depend on the tiles.
- [x] 6.2 Failing tests on the screen, then the row: « Only the categories that received a card are shown », « A category arrives without moving a card », « The last ones that received a card are kept when there is no room », « The category a card would go to appears and stands out », « Précédente takes the card back from its category », « A corrected item goes to its new category ». As they are: « A write that waits moves nothing », « The row leaves its room to the card », « The row of categories stays over the fade ».
- [x] 6.3 Failing tests with the real engine, then `across` of `Slide` and the arrival of a tile: « With reduced motion a category is there at once », « What was alive in the review still is ».
- [x] 6.4 Documentation: `docs/glossary.md` (« Rangée des catégories »), `docs/spec-v1.md` (the review), `docs/dev/conventions-app.md` (« Mouvement »), `docs/backlog.md` (E10-14).

## 7. Integration checks

- [x] 7.1 `make check` is green. Here, all but `lint-api` and `check-generated`, whose tools are not in this worktree: the contract is not touched, the CI runs them.
- [x] 7.2 `code-reviewer` on the uncommitted diff, `/web-design-guidelines` and `/review-animations`, findings settled.
- [x] 7.3 One pass on the simulator, iPhone 18 Pro, over the eight points of `design.md`; then it is shut down.
- [x] 7.4 `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 7.5 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)

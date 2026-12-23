# Tasks

Tests come first in each group and carry the names of their scenarios. No contract, no migration of the server, no `make generate`: nothing of the server changes; the copy of the app goes to version 12. No simulator before the grouped look of the redesign.

## 1. Base and rule

- [x] 1.1 `secondary-categories` merged into the branch; its deltas of `review-screen` and `item-fiche` compared with those of this change, the names of design.md (« Base and numbers ») checked against its code; `graphify update .`; `openspec validate review-deck --strict`
- [x] 1.2 `docs/metier.md`: RG-148, word for word from design.md; its number checked against every open branch
- [x] 1.3 `docs/glossary.md`: « Vocabulary » of design.md, « Écran Revue » rewritten

## 2. What decides, without a screen

- [x] 2.1 `deckOf` (D2): table tests on the order, the flags and a correction that moves nothing
- [x] 2.2 `passedCards` (D4) and the table `passed_cards` of the copy, version 12 (`offline/passedCards`, `asVersion11`): same `last_review_at`, another one, null, a new item, an item analysed again, a copy behind the answer, an analysis fixed at the pass, cards gone, another server or token, a full sync, a copy of version 11. Scenarios of « The copy holds the cards passed of a review ». `reviewEntries` also reads `analyzed_ms` and `updated_ms`
- [x] 2.3 `outlineOf` (D5): one table line per template, the recipe, the fallback, empty lists, free sections. Scenario: « The number of sections is the one of the opened fiche », on every example fiche
- [x] 2.4 `typeLine` gives the count alone; its test and the fixtures

## 3. The cards

- [x] 3.1 `ReviewScreen` split into the screen, `ReviewList` (today's list, moved as it is) and `ReviewDeck`; « Tout voir » and « En cartes »; the existing tests moved to the list or the card (design, « Tests »). Scenarios of « The whole review can be seen as a list », « The items are listed latest analysis first… », « The review screen reads the review from the server, once per opening »
- [x] 3.2 `ReviewCard` and the place `review` of `CoverImage`. Scenarios of « The card of an item shows its filing… », and « A card of the review shows the cover on top »
- [x] 3.3 The deck with its buttons: place, « Précédente », « Bien rangé », « Corriger », « Plus tard », « Suivante ». Scenarios of « The review opens card by card… », « Bien rangé goes to the next card and records nothing », « The card before comes back », « The proposals come first, each with its reason, its count and three gestures »
- [x] 3.4 The last page. Scenarios of « The last page says what is left… », « Terminer completes the review… », « An empty review says… »
- [x] 3.5 The cards passed kept, wired: a row written at each pass, dropped by « Précédente », all erased by « Terminer », with or without a date to send; a copy busy, unavailable or erased. Scenarios of « A review left before Terminer loses nothing… », « The review read before the network was lost… »; the scenario « The review logs no content » still green
- [x] 3.6 `docs/spec-v1.md` (écran Revue, copie locale, couvertures), `docs/dev/conventions-app.md` (`features/review`, the table of the copy)

## 4. The whole fiche from a card

- [x] 4.1 `ui/ZoomLink` and its mock in `renderApp` (D6); the card is a link with `from=review`. Scenarios of « Touching a card opens the whole fiche… »
- [x] 4.2 The `bar` of `FicheScreen`, its height in `useReadingPosition`, `ReviewBar`, the event « passed » (D7). Scenarios of « A fiche opened from a card of the review can be settled there »
- [x] 4.3 `docs/dev/conventions-app.md`: `ZoomLink` and why it may become a push, the bar of a fiche; `docs/spec-v1.md`, the fiche
- [x] 4.4 Findings of the review of groups 1 to 4: the cards passed moved from the settings file to the copy (2.2, 3.5); « Bien rangé » pressed while « Corriger » opens; two presses that opened two sheets, on the card and for every sheet of the fiche; the bar at the end of the fiche with the largest texts; the tests that were missing on `openSheet`, the room under the card, the write that waits, the return to the top and the card passed from its fiche

## 5. Gestures

- [x] 5.1 `ui/motion/GestureRoot` in the root layout; the jest setup of Gesture Handler; the whole suite of the app still green
- [x] 5.2 `outcomeOf` (D8): table tests on distance, speed, direction and kind of card
- [x] 5.3 `useCardPan` on the front card, `fullScreenGestureEnabled: false` on `review`. Scenarios of « A card follows the finger and a gesture never writes »
- [x] 5.4 `docs/dev/conventions-app.md` (« Mouvement »: the first pan, its root, the back gesture), `docs/dev/testing.md` (driving a pan in jest)

## 6. Movement, large texts, VoiceOver

- [x] 6.1 Read first what D9 says of `ScrollToTop`, `Card` and `NextFiche`. The card that leaves, the next one that comes, « Précédente » backwards (D9), by the right for now. Scenarios: « A quick second press passes a second card », « A thousand items draw three cards at most », « With reduced motion a card fades in place »
- [x] 6.2 Large texts, actions and focus (D11). Scenarios: « Nothing is cut at the largest text size », « VoiceOver has every gesture as an action », « VoiceOver follows the card shown »

## 7. The row of categories (can be dropped alone, with its requirement)

- [x] 7.1 `dockOf` (D10): table tests on order, counts, six at most, À trier, a corrected item
- [x] 7.2 `CategoryDock` and the flight to its tile. Scenarios of « A card passed goes to its category »
- [x] 7.3 `docs/spec-v1.md`: the row under the cards

## 8. End

- [x] 8.1 « À vérifier sur l'appareil » of design.md copied into the list of the grouped look of the redesign; nothing of it said as seen
- [x] 8.2 `make check` green; `code-reviewer`, `/web-design-guidelines` and `/review-animations` on the uncommitted diff, findings settled; `/opsx:verify`
- [x] 8.3 `/opsx:archive` and post-archive: Purpose of `review-screen` (cards, list), E10-07 in `docs/backlog.md`, graph
- [x] 8.4 Just before the merge: `main` merged into the branch, RG-148 settled against `main` and the open pull requests
- [x] 8.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

# Tasks

Tests come first in each group and carry the names of their scenarios. No contract, no migration, no `make generate`: nothing of the server changes. No simulator before the grouped look of the redesign.

## 1. Base and rule

- [ ] 1.1 `secondary-categories` merged into the branch; its deltas of `review-screen` and `item-fiche` compared with those of this change, the names of design.md (« Base and numbers ») checked against its code; `graphify update .`; `openspec validate review-deck --strict`
- [ ] 1.2 `docs/metier.md`: RG-148, word for word from design.md; its number checked against every open branch
- [ ] 1.3 `docs/glossary.md`: « Vocabulary » of design.md, « Écran Revue » rewritten

## 2. What decides, without a screen

- [ ] 2.1 `deckOf` (D2): table tests on the order, the flags and a correction that moves nothing
- [ ] 2.2 `passedCards` (D4) and its store in `deviceSettings`, mocked in `testing/deviceMocks.ts`: same `last_review_at`, another one, null, a new item, an item analysed again, a copy behind the answer, a key fixed at the pass, keys gone, unreadable value. `reviewEntries` also reads `analyzed_ms` and `updated_ms`
- [ ] 2.3 `outlineOf` (D5): one table line per template, the recipe, the fallback, empty lists, free sections. Scenario: « The number of sections is the one of the opened fiche », on every example fiche
- [ ] 2.4 `typeLine` gives the count alone; its test and the fixtures

## 3. The cards

- [ ] 3.1 `ReviewScreen` split into the screen, `ReviewList` (today's list, moved as it is) and `ReviewDeck`; « Tout voir » and « En cartes »; the existing tests moved to the list or the card (design, « Tests »). Scenarios of « The whole review can be seen as a list », « The items are listed latest analysis first… », « The review screen reads the review from the server, once per opening »
- [ ] 3.2 `ReviewCard` and the place `review` of `CoverImage`. Scenarios of « The card of an item shows its filing… », and « A card of the review shows the cover on top »
- [ ] 3.3 The deck with its buttons: place, « Précédente », « Bien rangé », « Corriger », « Plus tard », « Suivant ». Scenarios of « The review opens card by card… », « Bien rangé goes to the next card and records nothing », « The card before comes back », « The proposals come first, each with its reason, its count and three gestures »
- [ ] 3.4 The last page. Scenarios of « The last page says what is left… », « Terminer completes the review… », « An empty review says… »
- [ ] 3.5 The cards passed kept, wired: written at each pass, erased by « Terminer », with or without a date to send. Scenarios of « A review left before Terminer loses nothing… », « The review read before the network was lost… »; the scenario « The review logs no content » still green
- [ ] 3.6 `docs/spec-v1.md` (écran Revue, réglages gardés par l'iPhone, couvertures), `docs/dev/conventions-app.md` (`features/review`, the key of `deviceSettings`)

## 4. The whole fiche from a card

- [ ] 4.1 `ui/ZoomLink` and its mock in `renderApp` (D6); the card is a link with `from=review`. Scenarios of « Touching a card opens the whole fiche… »
- [ ] 4.2 The `bar` of `FicheScreen`, its height in `useReadingPosition`, `ReviewBar`, the event « passed » (D7). Scenarios of « A fiche opened from a card of the review can be settled there »
- [ ] 4.3 `docs/dev/conventions-app.md`: `ZoomLink` and why it may become a push, the bar of a fiche; `docs/spec-v1.md`, the fiche

## 5. Gestures

- [ ] 5.1 `ui/motion/GestureRoot` in the root layout; the jest setup of Gesture Handler; the whole suite of the app still green
- [ ] 5.2 `outcomeOf` (D8): table tests on distance, speed, direction and kind of card
- [ ] 5.3 `useCardPan` on the front card, `fullScreenGestureEnabled: false` on `review`. Scenarios of « A card follows the finger and a gesture never writes »
- [ ] 5.4 `docs/dev/conventions-app.md` (« Mouvement »: the first pan, its root, the back gesture), `docs/dev/testing.md` (driving a pan in jest)

## 6. Movement, large texts, VoiceOver

- [ ] 6.1 The card that leaves, the next one that comes, « Précédente » backwards (D9), by the right for now. Scenarios: « A quick second press passes a second card », « A thousand items draw three cards at most », « With reduced motion a card fades in place »
- [ ] 6.2 Large texts, actions and focus (D11). Scenarios: « Nothing is cut at the largest text size », « VoiceOver has every gesture as an action », « VoiceOver follows the card shown »

## 7. The row of categories (can be dropped alone, with its requirement)

- [ ] 7.1 `dockOf` (D10): table tests on order, counts, six at most, À trier, a corrected item
- [ ] 7.2 `CategoryDock` and the flight to its tile. Scenarios of « A card passed goes to its category »
- [ ] 7.3 `docs/spec-v1.md`: the row under the cards

## 8. End

- [ ] 8.1 « À vérifier sur l'appareil » of design.md copied into the list of the grouped look of the redesign; nothing of it said as seen
- [ ] 8.2 `make check` green; `code-reviewer`, `/web-design-guidelines` and `/review-animations` on the uncommitted diff, findings settled; `/opsx:verify`
- [ ] 8.3 `/opsx:archive` and post-archive: Purpose of `review-screen` (cards, list), E10-07 in `docs/backlog.md`, graph
- [ ] 8.4 Just before the merge: `main` merged into the branch, RG-148 settled against `main` and the open pull requests
- [ ] 8.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

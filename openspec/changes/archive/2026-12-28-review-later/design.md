# Design

## Context

- The cards of the review: `features/review/useDeck.ts` (state), `deck.ts` (order), `ReviewDeck.tsx` (page), `ui/motion/CardDeck.tsx` (movement, shared with « À lire » of Aujourd'hui), `ReviewBar.tsx` and `passedEvents.ts` (the bar of the fiche, and what it tells the review).
- **The bug**: `useDeck` makes `cards` once per read; `useFicheActions` deletes the item, drops it from the copy and closes the fiche without telling anyone; `reviewEntries` then falls back to the answered summary (`copied: null`), so the card and the row of the list stay.
- Mock-up accepted on 28 December 2026 (movement « Par le côté »).

**Touched**: `app/src/features/review/`, `features/fiche/` (`useFicheActions.ts`, one module of events, `menu.ts` for an icon), `ui/motion/` (`CardDeck.tsx`, `DeckEdge.tsx`, one pure module, `movements.ts`), `ui/glass/` only if `BarAction` needs it. **No change** to the contract, the server, the schema of the copy, a prompt or a fiche schema; no migration, no dependency. No query is added (RG-90), nothing new is sent (RG-12, RG-81), nothing is logged.

Conventions followed: conventions-app, « Mouvement », « Barres du bas », « Écritures d'un élément »; testing, « Mouvement », « Un écran entier avec le vrai moteur ».

Versions: React Native 0.88.2, Reanimated 4.7.1.

## Goals / Non-Goals

**Goals:** one is never stuck on a card; what left the review is gone from it; one sees where the card goes.
**Non-Goals:** those of the proposal.

## Decisions

### D1 — The pile is an order, a mark and a history

`Pile` (`cardSteps.ts`) holds, for one read: `cards` (the passed ones first, then the one in front and those behind), `passed` (what is kept, as today, parallel to the start of `cards`), `marked` (keys of the cards put off), `aside` (cards laid aside, out of `cards`), `steps`, what « Précédente » undoes, last at the end, `left` (keys of the items that left the review), `asked` (what is kept of those to be analysed again tonight) and `last`, the last thing done, for the movement and the messages.

| Done | `cards` | `marked` | `aside` | step |
| --- | --- | --- | --- | --- |
| passed | same | same | same | `passed` |
| put off, others behind it, not marked | the front card goes last | + key | same | `later` |
| put off, marked or alone behind the passed ones | − card | same | + card | `aside` |
| left the review | − card | − key | − card | every step of that card goes |

« Précédente » reverses the last step: LIFO, so the card put off is the last one of `cards`, and the one laid aside the last of `aside`. A start with cards kept as passed starts with as many `passed` steps. The number of cards said is `cards.length + aside.length`. A filing undone (`usePassedOnceFiled`) calls back only when the last step is the passing of that very card.

The transitions are pure functions in a module of their own, tested without React. The hook keeps the state, the kept cards, the events.

*Rejected*: rotating an index over an array that does not move: the place said, the last card and « Précédente » would each need a rule.

### D2 — What is kept does not change

A card put off is not passed: nothing is written, and the review opened again shows it among the cards to see, in the first order. An item asked again tonight is written as passed with the analysis it showed (`cardToKeep`): the next analysis has another date, and the card is to see again. The table and its rules are those of today. `useKeptPassed` compares by index: it now compares by key, since a passed card may leave.

*Rejected*: keeping the marks. A mark that outlives the review would need a rule for a new analysis, a completion, a deletion; what is lost is a word on a card.

### D3 — A deletion and an analysis asked are told, as « Bien rangé » is

`features/fiche/itemEvents.ts`, on the model of `passedEvents.ts`: `announceItem({ itemId, kind: 'deleted' | 'analysisAsked' })` and `onItem(listener)`. `useFicheActions` announces `deleted` where it calls `onDeleted` (`itemGone`: a `404` counts), and `analysisAsked` when a `retry` is `done`, wherever it was asked from: the fiche, its note, the failures of Réglages. The review listens; `features/fiche` still imports nothing from `features/review`.

`ReviewBar` listens too: `analysisAsked` for its item closes the fiche (`useCloseSheet`, only while it is the screen shown). A deletion already closes it.

The review takes the card away once the fiche is closed: `usePassedInFiche` becomes `useSettledInFiche`, the one place where what was settled in a fiche waits for `transitionEnd` or 800 ms, for four outcomes: `passed`, `later`, `deleted`, `analysisAsked`. Told later than that, the fiche left before the server answered, it is done at once: each time the review gets the focus back, it waits for that same end, whether something is already told or not. By item, the last outcome is kept, but `passed` and `later` never replace `deleted` nor `analysisAsked`: an analysis may be accepted under the sheet of « Corriger », where the fiche does not close, and « Bien rangé » pressed after.

*Rejected*: reading it from the copy (« held before, no longer held »): right for a deletion, impossible for an analysis asked, and it says nothing of the moment. *Rejected*: reading the review again: it would lose the order and the proposals treated.

While its fiche closes, the card keeps the last face the copy gave it: `ReviewCard` keeps its last entry and outline once `copied` becomes null. Without it the essential would vanish just before the card does, under the eyes.

`ReviewScreen` filters the rows of the list and the count by what left. « Rien de neuf » stays for a review **answered** empty; one emptied here shows its last page.

### D4 — The deck is told what was done to the card

`CardDeck` gets `move: { key: string; way: 'under' | 'over' | 'out' | 'in' } | null`, another object at each gesture: put under, brought back over, gone from `cards`, back into them. It is told, not guessed: with two cards, going under and coming back give the same two orders. Without `move`, `CardDeck` behaves as today: « À lire » does not change.

`out` and `in` use what exists: the card leaves (`leaving`, which becomes a card instead of an index, since it is no longer in `cards`) or comes back by its goal. `goalOf` answers for it: laid aside, up and a little smaller; asked again tonight, up, smaller, to the right; deleted, dissolved: 72 % of its size, 40 points lower, fading all the way (a goal says from which part of its way it fades, 0.85 today). With reduced motion, `under` and `over` are a card that fades, as a card passed.

`ScrollToTop` follows the number of times another card came in front, not `front`, which a card put off does not change, and which a card gone from behind it does.

At the accessibility sizes too, where the pile does not step aside, a card put off fades in its place.

### D5 — The pile that steps aside

One shared value `t` goes from 0 to 1, linear, in 1 050 ms (`movements.shuffle`), from 1 to 0 in 800 ms for « Précédente », in 0.64 of it when the last one started less than 4 s before. Every card drawn has a **seat**: 0 for the one put off, 1 for the new front, 2, 3 for those behind. Its pose is a pure function of its seat, of the number of cards seen `n` (4 at most) and of `t`, in `ui/motion/shuffle.ts`:

```
ease(x)      = cubic, in and out
seg(a, b)    = ease((t - a) / (b - a)), from 0 to 1
open         = seg(0, .26) × (1 - seg(.76, 1))            how much the pile is aside
up           = seg(.46, .74)                              the others move up one place
others       : depth = seat - up,  aside at(depth), turned [0, 2.4, -1.8, 1.6]° by seat
the card     : out = seg(.08, .46), in = seg(.48, .78)
               aside = at(0) → drawn out → at(n - 1);  depth 0 until t = .47, then n - 1
at(depth)    = x .23 W,  y .11 H + 17 depth,  size .62     W, H: the deck; from its top centre
drawn out    = x -.41 W, y .12 H, size .64, turned -7°
drawn        = the pose of the pile at `depth`, mixed with the one aside by `open`
mark         = out;  edge = open
over / under : t < .475
```

`H` is the height of the deck, capped at what is seen of it: a card longer than the screen steps aside as one that fits. At `t` = 0 and 1 the pose is exactly the one of the resting pile at that depth (`behindAt`, `scaleAt`), so nothing jumps when the seats are given and taken back.

- **Drawn**: the new front and the next are cards; the seats 2 or 3 left are empty sheets (`DeckEdge`), as at rest; the card put off is drawn whole until the end, then only if it is the next one (a pile of two). Each has, over its lower edge, a strip of 14 points in the colour of its category (`edgeColourOf`), seen as much as `open`.
- **Over, then under**: `zIndex`, by the clock at 0.475 of the duration. The card and the pile barely touch then, so an image late is not seen.
- **By the clock**: the seats are taken back by a timer, as the leaving card is today: whatever stops the movement, the cards are at their place.
- **Something else done meanwhile**: the state changes at once. A card passed: `t` goes to its end in the time of `enter`, and the card leaves from where it is; three cards at most being drawn, the next one stays an edge until then. The same card called back: it turns round from where it is. Another put off: a new movement starts with the pile already aside (its first part starts from where `open` was, the last one is the same); the card on its way is dropped. A card still on its way out as one is put off, or brought back, goes on to its goal: the next one stays an edge until then, so that no more than three are drawn. « Réduire les animations » or the size of the text changed meanwhile: the movement is forgotten, and does not go on if the setting comes back.
- **With the styles, not before**: `useAnimatedStyle` gives a style its new function in a `useEffect` (`react-native-reanimated/src/hook/useAnimatedStyle.ts`, 4.7.1: `startMapper` in the effect on `dependencies`), and after a timer React may let iOS draw between the effects of layout and that one. What a pose reads with its seat, the clock (`useShuffle`, back to 0 at the end included) and the depth a card ends at (`DeckSlot`, `DeckEdge`), is therefore set in a `useEffect` too: all of it goes to the UI thread in one batch (`react-native-worklets/src/threads.native.ts`, `flushUIQueue`). Only the scroll is read in the effect of layout, before the screen goes back to its top.
- **A card that left keeps its goal**: once it is `leaving`, `DeckSlot` holds the goal it left for, whatever is done to the next card, so one that dissolves never flies off with another. A front card without a seat (called back while the pile is still aside) is over the pile, at the top level.
- **No finger** on the cards while it lasts: a card at 62 % of its size, on the move, would be caught by accident. The buttons answer.

*Rejected*: an overlay with copies of the cards: every card would be drawn twice, and the covers with them. *Rejected*: blocking the buttons for a second (`app-motion`, « A movement never holds an action »).

### D6 — The bar

`ItemButtons`: a `FloatingBar` with a `Glass` pill holding two `BarAction` (« Plus tard » `clock`, « Corriger » `pencil`), then the ink `BarButton` « Bien rangé », of the same width as the pill, beside the ring too: with the width of its text first, it would leave under 40 points to each word of the pill at 375 points. At the accessibility sizes, three `Button`, « Bien rangé » last. In the fiche, the ring of the reading bar stays at the right. The two words stay on one line (`oneLine` of `BarAction`): each action takes the width of its word, and where the pill is short of room, at the largest standard text size beside the ring, both words get smaller by about as much, down to 0.7, rather than touch the glass or each other (seen on the simulator: « Corriger » cannot go to a second line).

`TextAction` gets an icon: « Liste » `list.bullet`, « Cartes » `rectangle.stack`. « Corriger » is `pencil` in every menu.

### D7 — The last page

`EndTexts` gets `waiting` (how many cards were laid aside) and `onKeep`. Above zero: « Une fiche t'attend » / « 2 fiches t'attendent »; « Elle reste dans la revue. Demain, tu la retrouves avec celles de la nuit. » / « Elles restent dans la revue. Demain, tu les retrouves avec celles de la nuit. »; the proposals left; « Garder pour demain », then « Terminer quand même », secondary. « Tout est juste par défaut… » is not said: here it would be false comfort. `onKeep` closes the review as its back button does. VoiceOver goes to the title in both.

### D8 — The messages

« Remise en bas de la pile. » and « Mise de côté jusqu'à la fin. » with « Annuler » (`undoAfter: UNDO_AFTER_MS`, the bar being near), `about: 'review-later'`: any other gesture on the cards takes it away (`useToastBack`), so « Annuler » always undoes the last step. The second is not shown when it leads to the last page, which says it. The message leaves with the cards too: the review left, another screen over it, or the list, where nobody would see what « Annuler » undoes. « Analyse cette nuit. Elle reviendra demain. » has no « Annuler », and stays its time. A deletion says nothing more: it was confirmed, and the card is seen to go; VoiceOver goes to the next card.

## Risks

- **A pose written in 3 places** (`DeckSlot`, `DeckEdge`, the strip): all read `shuffle.ts`; its ends are tested against the resting pile.
- **Fluidity**: four views moved by one value on the UI thread, no layout. To judge in a production build only.
- **`CardDeck` is shared**: the tests of « À lire » and of the review stay as they are, but for the words changed here.
- **Two gestures on one item**: put off, then filed or deleted from the list. The transitions are by key, never by place.

## To see on the simulator, once

The movement and « Précédente », on 5 cards, 2 cards and a card longer than the screen; light and dark; the three gestures in the fiche with the ring; the last page with two cards laid aside; a deletion and « Réanalyser cette nuit » from the fiche of a card.

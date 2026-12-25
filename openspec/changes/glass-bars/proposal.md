# Proposal

Backlog: E10-12 (epic « Refonte visuelle »), first change of « cards and depth ».

Rules: RG-75, RG-76, RG-122, RG-148, RG-149, none of which changes · ADRs: ADR-0051, ADR-0012; a new one, ADR-0057, for the bars in glass and the tabs that leave.

## Why

Ghislain uses the redesign every day and wrote on 25 December 2026: the bars right above the glass tab bar are poor, and the content is seen scrolling on both sides of the glass, under an opaque band of buttons.

The cause is one pattern, written four times: a band laid at `bottom: insets.bottom`, filled with the colour of the page. In a tab, that inset counts the floating tab bar, so the band stops above it: what scrolls is hidden by the band, then seen again beside the glass. Two bars are also stacked there, one of iOS and one of Hippo.

## What Changes

- **The tabs leave where one reads or sorts**: a fiche, the review, an event of the edition. They come back with the screen one navigates from.
- **One floating bar in their place**, in the glass of iOS, over a fade into the page: no opaque band is left.
- **The fiche gets a reading bar**: a ring says how far it is read, beside the name of the section one is in; touching it opens the « Sommaire ». It replaces the round button that covered the text, and the thin bar under the native bar. From the review, « Corriger » and « Bien rangé » stand beside the ring.
- **The review and the event screen** keep their controls and what they do, drawn as floating glass.

Nothing alive leaves: the scene of Aujourd'hui, « Plonger », the mascot of the end of a review and of « Rien de neuf », the cards that fly to their category, the cover and the sections that follow the scroll are untouched, and their tests are kept as they are.

## Capabilities

### New Capabilities

- `floating-bars`: where the tabs leave, what floats at the bottom of a screen, and over what.

### Modified Capabilities

- `fiche-contents`: the « Sommaire » opens from the reading bar, which names the section reached.
- `item-fiche`: the progress is the ring of the reading bar, or the thin bar without one; « Reprendre à N % » stands above it.
- `app-shell`: a tab keeps its place, seen from a screen that has the tabs.
- `edition-gestures`: on an event, the message is above its floating bar.
- `story-screen`: « Précédente » and « Suivante » are in the floating bar, by their arrows alone with a very large text.

## Non-goals

- Shadows and depth on cards (E10-13), « Ranger » with its search and its creation, and the row of categories of the review (E10-14), the news as cards (E10-15): the next changes. The row and the pager only lose their opaque ground here.
- The bars of the other screens: « Capturer », Réglages, « Ta veille », « Pas à pas », « Plonger ».
- A bar that shrinks on scroll, the `BottomAccessory` of iOS 26.

## Impact

- **AI cost, private items, persisted data, API contract, migration, prompt and fiche schemas**: none.
- **Dependencies**: `expo-glass-effect`, already compiled in the app through `expo-router`, becomes a declared one. Accepted by Ghislain on 25 December 2026. No new native code, the version does not move.
- **What is lost**: from a fiche, changing tab takes one more touch, « back » first. Said to Ghislain, who chose it.
- **User QA: yes**, by daily use.

## Decided by Ghislain

On 25 December 2026, on an interactive mock-up: the tabs leave when one reads or sorts, one glass bar at a time (turned down: tabs always there, with the actions moved into the page).

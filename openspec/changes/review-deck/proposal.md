# Proposal

Backlog: E10-07 (epic « Refonte visuelle »).

Rules: RG-148 is new; RG-50, RG-60, RG-70, RG-71, RG-72, RG-73, RG-75, RG-76, RG-97, RG-102, RG-147 apply unchanged · ADRs: ADR-0012, ADR-0018, ADR-0027, ADR-0035, ADR-0051, ADR-0054, none contradicted, none added.

## Why

The review is a long list of rows that all look alike. A row gives a title and a category, so checking an item means opening it, coming back and finding the place again. On 22 December 2026 Ghislain approved the review as cards, on one condition: the fiches stay readable whole and complete. The card shows the essential and the number of sections; touching it opens the whole fiche, with « Corriger » and « Bien rangé ».

The review also says something wrong: « 4 éléments · fiche générique » for a proposed type whose items may have been given that type by hand and kept the fiche of another (leftover of `content-type-create`).

## What Changes

- **The review opens card by card**: the proposals first, then every item, those that ask for a look first. One card at a time, its place said (« 3 sur 12 »).
- **The card of an item** shows its cover, where it is filed, its title, the essential of its fiche and how many sections the fiche has. Touching it opens the whole fiche; coming back finds the same card.
- **« Bien rangé »** goes to the next card and records nothing: everything is right by default (RG-71). **« Corriger »** opens the sheet « Corriger ». Both are at the bottom of the card and at the bottom of the fiche opened from it.
- **A card follows the finger**: to the right « Bien rangé », to the left « Corriger ». Each gesture has its button and its VoiceOver action; none writes, deletes nor closes anything. « Précédente » brings the last card back.
- **A card that is passed flies to the category it is filed in**, in a row of the root categories under the card.
- **The list stays**, one touch away (« Tout voir »), with everything it does today.
- **A review left before « Terminer »** loses nothing and starts again at the first card not passed, kept on the iPhone until « Terminer ». An item new or analysed again meanwhile is a card to see; the others stay passed.
- **The line of a proposed type** gives its count alone: « 4 éléments ».

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `review-screen`: the cards, their gestures, the last page, the list one touch away, the line of a proposed type.
- `item-fiche`: « Corriger » and « Bien rangé » at the bottom of a fiche opened from a card of the review.
- `item-covers`: a cover is also shown on a card of the review.
- `offline-cache`: the copy holds the cards passed of a review not completed.

## Non-goals

- Colours, type, mascot, icon, decorative drawing, Skia, the tilt sensor: they come with the art direction (E10-02), over this structure.
- A state « checked » per item, on the server or shown anywhere else than in the review: see design D3.
- Changing the sheets « Corriger » and « Fusionner dans… », the fiche itself (E10-05), the block « Revue de la nuit » of Aujourd'hui (E10-03).
- A review without network (RG-97 unchanged).

## Impact

- **AI cost, private items, API contract, database of the server, prompt and fiche schemas**: none. No request is added; a private item is shown as today and nothing of it leaves the iPhone.
- **Persisted data**: one table more in the local copy of the iPhone (version 12), out of its backups and emptied for another server or token: for each card passed, its key, the date of its analysis and the date of the last review. Identifiers and dates, no content. A copy of version 11 is migrated, nothing is synced again. Nothing on the server.
- **Dependencies**: none new. This is the first use of a gesture of `react-native-gesture-handler` (declared by `motion-foundation`, ADR-0051) and of `Link.AppleZoom` (`expo-router`, installed).
- **Order of merge**: after `item-covers` and `secondary-categories`; the deltas start from their text.
- **User QA: no** (go-ahead for the whole redesign on 22 December 2026, checked by daily use). One grouped look on the simulator comes with the redesign.
- **Open question for Ghislain**: none that blocks. The choices taken alone are listed in design.md, to be told to him.

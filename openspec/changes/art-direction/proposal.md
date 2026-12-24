# Proposal

Backlog: E10-02 (epic « Refonte visuelle »).

Rules: RG-59, RG-76, RG-130; RG-147, made precise with what Ghislain decided on 22 December 2026 · ADRs: ADR-0012, ADR-0018, ADR-0027, ADR-0036, ADR-0049, ADR-0051, ADR-0054; a new ADR-0056 for the way the app draws.

## Why

Ghislain chose the art direction: a palette of ink and paper, titles in Instrument Serif, a seahorse as mascot, curves drawn in ink. The next stories of the epic (home, Library, capture and launch, « Plonger ») all stand on it. This change lays it down once, under today's screens, so that each of them only has to compose.

## What Changes

- **Colours**: new light and dark shades, each checked for contrast by a test; the main button in ink, links and selection in teal, vermilion kept for what is unread.
- **Category colours**: the nine colours are drawn in the tones of the art direction, in both themes. What the server stores and what the app sends do not change. A colour outside the palette keeps its hue and is made readable.
- **Titles** in Instrument Serif, embedded in the app, following the iOS text size, native large titles included. Everything else stays in the iPhone's font.
- **Drawings**: the mascot in four poses, with its small movements; the ink line that ends a surface of colour; an ink pattern of its own for each item.
- **An item without an image** shows its ink pattern on the colour of its category, with the icon of its kind, where an image would stand (decided by Ghislain on 22 December 2026: colour and pattern, without insisting).
- **Icon** redrawn, in light, dark and tinted; a **launch screen** with the mascot.

## Capabilities

### New Capabilities
- `ink-drawings`: the mascot and when it moves, the ink line, the ink pattern of an item.

### Modified Capabilities
- `app-shell`: the shades of the theme and their contrast, the category colours, the title font, the icon and the launch screen.
- `item-covers`: what a card, a row, a card of the review and a fiche show without an image.
- `classification-actions`: the swatches are drawn in the new shades and still send the stored colour.

## Non-goals

- Recomposing a screen: home (E10-03), Library (E10-06), capture, empty states and animated launch (E10-08), « Plonger » (E10-09). The mascot is on the launch screen and the icon; no screen shows it yet.
- Changing a stored colour, the palette of the server or the name of a swatch.
- The title font in the share extension and the widget: they take the new colours only.
- An illustration made for an item, by an AI or not.

## Impact

- **AI cost, private items, persisted data, API contract, prompt and fiche schemas**: none. The pattern of an item is drawn on the iPhone from its identifier; nothing is asked nor sent, for a private item as for another.
- **What changes for the user beyond colours**: every card and row now has a picture place, so a title has less width there, as it already does for an item with a cover; the fiche of a link without image and of a note starts some 150 to 175 points lower.
- **Dependencies**: none for the drawings nor the font. One for the launch screen, `expo-splash-screen` (see below).
- **App**: one new build and install (font, icon, launch screen).
- **User QA: yes**, by daily use.

## Open question for Ghislain

- **`expo-splash-screen` is a new npm package** (official, MIT, same version line as the SDK): it is the way Expo 58 offers to draw a launch screen, and it keeps it up until the first screen is ready. Recommended: yes. It is alone in the last slice; if the answer is no, that slice and its requirement are dropped, and the launch stays plain as today.

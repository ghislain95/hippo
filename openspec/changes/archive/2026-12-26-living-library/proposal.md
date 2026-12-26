# Proposal

Backlog: E10-17 (epic « Refonte visuelle »), the step « la Bibliothèque » of « more alive ».

Rules: RG-131, made precise by the sea that ends the shelves; RG-152, which does not change · ADRs: ADR-0051, ADR-0056, ADR-0057. No new ADR.

## Why

On 25 December 2026 Ghislain agreed to an interactive mock-up of a livelier app and asked that nothing alive ever leave it. Aujourd'hui, the texts, the ink under the finger and the cards that open are done. The Bibliothèque has only the first part of its step: a tile that opens while its neighbours make room (`cards-that-open`).

The rest of the screen is still. The curves of the tiles glide so little (4 points for a scroll of 200) that nobody sees it. The shelves scroll as one block, whatever the speed. The numbers are printed. The page of a category has a header that only leaves. And the bottom of the library ends with a line of help.

## What Changes

- **The numbers roll**: each digit turns as on a counter, when the tiles first come, when the page of a category opens, and whenever the number changes.
- **The shelves have some spring**: scrolled fast, their blocks spread by a few points, as if the list were stretched, and come back together as it slows down.
- **The curves of the tiles glide three times more**, up to 52 points over a screen, the share of the mock-up.
- **The curves of a category's page leave slower than its header**, by three tenths of the scroll.
- **The library ends in the sea**: under the last shelf three waves rise as one gets there, the mascot swims across, « 347 choses dorment là-dessous. » and a button « Plonger dans ta mémoire ». Only when « Plonger » has something to show, as its row above, which stays.
- **A drop of ink is dark for a moment only**: a leftover of `cards-that-open`. It takes its whole circle in 120 ms and then only fades, where it stayed dark some 400 ms.

**What stays alive, unchanged**: the page that grows from a tile, the neighbours that make room, the tile that settles with its outline of ink, the ink line of a header and its strip, the drop of ink on every control that has one, the shadows, the mascot of an empty library and of « Aucun résultat », « Plonger » with its line, its diver and its sleeper, everything in Aujourd'hui. Their tests are kept as they are, but the ones that say how far the curves glide, how the drop fades, those that read a number that now rolls, which find it by what VoiceOver reads, and the one that counts the mascots of « Aucun résultat », which starts its count once the sea has left.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `library-shelves`: the order of the shelves, which the sea ends, and the glide of the curves; the spring of the shelves, the numbers of the tiles and the sea are added.
- `library`: the header of a category's page moves with the scroll, and its number rolls.
- `app-motion`: numbers that roll, and what is read meanwhile; what follows the speed of a scroll, not only its distance; the shape of a drop of ink.
- `app-shell`: the sentence of the sea is in the title font, as on the mock-up.
- `ink-drawings`: the mascot has one more place, the sea of the library, which it swims across.

## Non-goals

- **The light of « Plonger »** (rays, dust, halo, the mascot that wakes under the finger and undulates along its line): the mock-up has it, the step as the backlog names it does not. It is a screen of its own, with its own cost and its own tests: a next change, noted in the backlog.
- The spring of the list of Aujourd'hui: with E10-16, which draws its cards again.
- Numbers that roll in the review: that change does it, with a brick of its own (`design.md`, D1).
- Lines of a category's page that enter one after the other, tiles that rise when first scrolled to: screens opened all day long (`design.md`, « What is not as on the mock-up »).
- A new dependency, a new drawing, a sound, a haptic.

## Impact

- **AI cost, private items, persisted data, API contract, migration, prompt and fiche schemas**: none. The number of the sea counts private items, as « Tous les éléments » does (RG-131): it is read in the copy and never leaves the iPhone.
- **Dependencies**: none, npm or native. No image is added: the sea uses the waves of Aujourd'hui.
- **Battery**: while a finger scrolls, one transform more for each block in sight. The sea moves only while it is seen, for a minute at most, as every drawing.
- **What is lost**: some 380 points of scroll at the very bottom of the library, under the last shelf.
- **Easy to take back**: the spring is one brick around the blocks. Ghislain said of it on the mock-up: if the iPhone loses its fluidity, it goes.
- **Order of merges**: none. `living-review` works in `features/review/`, which this change does not touch, and has its own brick for its numbers.
- **User QA: yes**, by daily use, after a pass on the simulator.

## Decided by Ghislain

On 25 December 2026, on the mock-up « Hippo vivant » (`maquette-vivante/`), agreed to with its tables of effects: numbers that roll in the categories and at the bottom of the library, a list with some spring in the Bibliothèque (« if the iPhone loses its fluidity, I take it away »), a sea under the categories where the mascot swims, and the rule « the mascot keeps to a few places » opened to the places of that table.

## Decided here, to confirm by use

- The words added to RG-131 for the sea (`docs/metier.md`): Ghislain agreed to the sea on the mock-up, not yet to the sentence of the rule.
- « N choses dorment là-dessous. » is the sentence of the mock-up, and N the number of « Tous les éléments », not of the fiches « Plonger » draws from: two different totals on one screen would look like a mistake.
- The row « Plonger dans ta mémoire » stays at its place among the shelves (RG-131): the sea is a second door, not a shelf.

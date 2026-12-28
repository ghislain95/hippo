# Proposal

Backlog: E10-22 (epic « Refonte visuelle »), the end of a fiche.

Rules: RG-162 added (« La fin d'une fiche »); RG-75, RG-76, RG-77, RG-78, RG-100, RG-102, RG-148 and RG-149 applied, not reworded · ADRs: ADR-0051, ADR-0056. No new ADR.

## Why

After days of use, Ghislain finds that a fiche ends too fast and says nothing of what to do next. The mascot greets the reader, then leaves within three seconds. Saying « lu » takes the menu, far from the thumb. The stroke of ink under each title is whole after a quarter of the screen, before it was seen being drawn.

## What Changes

- **« J'ai lu », always at hand at the bottom of a fiche**, at the right of the reading bar: a round button with a check while one reads, that opens into « J'ai lu », in ink, at the end. It marks the item read, forgets its place and closes the fiche. A message says it, with « Annuler ».
- **The mascot stays**: it comes up whole at the end, greets, then sinks until its crest and its eye alone are above the bar, and blinks. It jumps for joy, with bubbles, when « J'ai lu » is pressed there.
- **« Et maintenant ? », at the bottom of the fiche**: « Épingler », « Annoter », « Garder à lire », and the next fiche « À lire ».
- **The stroke under a title is redrawn**: small even waves instead of one uneven one. It is drawn over most of its way up the screen, and ends with a dot of ink, last.

**What stays alive**: the ring and its check, the entrance of the blocks, the strokes that go back with the finger.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `item-fiche`: « J'ai lu », « Et maintenant ? », and the mascot that stays.
- `ink-drawings`: the shape of the stroke, its pace and its dot.

## Non-goals

- **When an item is read does not change** (RG-75): opening a fiche reads it, 95 % is its end.
- « J'ai lu » and « Et maintenant ? » in a fiche opened from a card of the review: « Bien rangé » and « Plus tard » play that part there (RG-148).
- « Et maintenant ? » in the « Sommaire »: it is not something to read.
- A mascot with reduced motion or at the accessibility text sizes, where it does not come today either.

## Impact

- **AI cost**: none. **Prompt, fiche schemas, API contract, server, migration, persisted data**: none; the writes are those of the menu and of Aujourd'hui, and work without network (RG-102).
- **Private items**: shown as in Aujourd'hui, the next fiche included; nothing new is sent nor logged (RG-12).
- **Dependencies**: none.
- **User QA: yes**, by daily use, after a look on the simulator.

## Decided by Ghislain

On 28 December 2026, on the interactive mock-up « La fin d'une fiche »: the mascot with its eyes just above the bar; « J'ai lu » always there; the block « Et maintenant ? »; the slower wave, that ends with a dot. The same day, on the same mock-up: « Les vaguelettes », out of five shapes, the wave of today being found not clean enough.

## Decided here, to confirm by use

- The second button says « Annoter », not « Écrire une note »: in Hippo « la note » is the one of the capture, which the AI reads; what one writes after reading is an annotation (glossary).
- « Annuler » gives back the place the fiche had; without one, an item that was « À lire » when its fiche was opened, or was kept so since by « Garder à lire », is « À lire » again. The second case was found by the review of the code, on 28 December 2026.
- The next fiche takes the place of the one just read: going back leads to where the reading started.

## Open questions

None.

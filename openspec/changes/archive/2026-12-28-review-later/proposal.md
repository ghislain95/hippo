# Proposal

Backlog: E10-19 (epic « Refonte visuelle »), first of three deliveries of « Trier sans se bloquer ».

Rules: RG-148 completed (« Plus tard », the cards put off, what leaves the review); RG-70, RG-71, RG-73, RG-33 and RG-90 applied, not reworded · ADRs: ADR-0012, ADR-0018, ADR-0051, ADR-0057. No new ADR.

## Why

After days of use, Ghislain found two ways of being stuck in the review. A card he cannot decide on yet can only be corrected or declared « Bien rangé ». And an item deleted from its fiche keeps its card, which then has to be declared « Bien rangé » although it no longer exists: a bug, against RG-70 (« un élément supprimé n'y figure pas »).

The cause of the bug, read in the code: the cards are made once from the answer of the server, nothing tells them of a deletion, and an item the copy no longer holds is drawn from that answer. The first test of this change reproduces it.

## What Changes

- **« Plus tard » on the card of an item, and in its fiche opened from the card**: the card goes to the bottom of the pile and comes back at the end, marked « Remise à plus tard ». The pile steps aside, the card is drawn out on the left, seen whole, and goes in under the others. « Précédente » and « Annuler » undo it.
- **A card put off a second time, or the last one of the pile, is laid aside** until the last page.
- **When only cards laid aside are left, the last page says so**, « 2 fiches t'attendent », and offers « Garder pour demain », which leaves the review as it is, or « Terminer quand même ».
- **An item deleted while the review is open leaves it**: its card dissolves once its fiche is closed, its row leaves the list, the count goes down.
- **« Réanalyser cette nuit » takes the card out of the review**: its fiche closes, the card rises and leaves, « Elle reviendra demain ».
- **The three gestures under a card**: « Plus tard » and « Corriger », an icon over a word, share one pill of glass; « Bien rangé » keeps the ink. The two swipes do not change.
- **Clearer signs**: « Corriger » has a pencil everywhere, instead of the sliders that also mean the settings of « Ta veille »; « Tout voir » and « En cartes » of the review become « Liste » and « Cartes », each with its icon.

**What stays alive**: the cards, their spring, their gestures, the row of categories and its ink, the night and its mascot.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `review-screen`: the above, but the bar of the fiche.
- `item-fiche`: the bar of a fiche opened from a card has « Plus tard », and that fiche closes when it is to be analysed again tonight.

## Non-goals

- **« Plus tard » on the card of a proposal does not change**: it passes the card, and the proposal comes back at the next review (RG-73).
- « Réanalyser maintenant »: the card stays and shows the new fiche, as today.
- Keeping which cards were put off once the review is left: they are cards to see again, in their first order.
- A swipe for « Plus tard ».
- Filing in several categories, creating a category, and the rest of the audit: the next two deliveries.

## Impact

- **AI cost**: none; « Réanalyser cette nuit » sends what it sends today. **Prompt, fiche schemas, API contract, server, migration, persisted data**: none.
- **Private items**: shown and put off as the others; nothing new is sent nor logged (RG-12).
- **Dependencies**: none.
- **User QA: yes**, by daily use, after a look on the simulator.

## Decided by Ghislain

On 28 December 2026, on the interactive mock-up « Trier sans se bloquer »: « Plus tard » at the bottom with the two others; the last page that offers to keep what was put off; the card that leaves by itself after « Réanalyser cette nuit »; the whole audit in three deliveries; the movement « Par le côté ».

## Decided here, to confirm by use

- The only card left of a pile, put off, is laid aside at once: there is no pile to put it under.
- An item to be analysed again tonight is kept as passed: the review left then opened again the same day counts it among the cards already passed, not among those to see.
- While the pile moves, 1.05 s, the buttons answer and the cards take no finger.

## Open questions

None that stops the work. For later: should « Plus tard » on a proposal send it to the bottom of the pile too?

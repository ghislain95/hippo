# Proposal

Backlog: E10-17 (epic « Refonte visuelle »), the step « la fiche » of « more alive ».

Rules: RG-41, RG-75, RG-76, RG-145, RG-147, RG-149, RG-150, RG-155, RG-158, none of which changes · ADRs: ADR-0051, ADR-0056, ADR-0057. No new rule, no new ADR.

## Why

On 25 December 2026 Ghislain agreed to an interactive mock-up of a livelier app, then to its second version, asking for more still « sur les animations des textes, titres ». Aujourd'hui, the texts, the ink under the finger, the cards that open, the review and the Bibliothèque are done. The fiche is where one stays the longest, and it has only a first part of its step: its first screen arrives, its sections rise, their titles too, with a stroke of ink.

What is missing is in the text itself: a section comes as one block, and what is read in it does not take any ink. The cover only leaves a little slower. Under the fiche, what was searched, compared, found or noted is still, as are its titles. And its end says nothing.

## What Changes

- **A paragraph takes its ink the first time it is reached**: each text, row of a list, block of code or box of a fiche is pale as it comes in at the bottom, and whole a moment later. Once, in a fiche never read; nothing moves under the eyes, no height changes, and nobody waits for a text.
- **The essential takes its ink at the opening**, from its first line to its last.
- **The cover answers the scroll more**: it darkens as it goes under the bar, and the curves of an item without a cover leave slower than the rest.
- **What is under the fiche comes as its sections do**: « Cherché à ta demande », « Comparé à ta demande », « Trouvé sur le web », « Dans tes autres fiches », « Noté par toi », « L'original ». Their titles rise, with their stroke, and their rows take their ink.
- **The end is told**: the ring of the reading bar draws a check as it closes, and the mascot looks over the bar, once a fiche, then goes.
- **A step of « Pas à pas » has its stroke**, drawn as its page is first shown.

**What stays alive, unchanged**: the first screen that arrives in turn, the sections that rise, the titles that rise from their line, the strokes drawn by the scroll, the cover that stretches and leaves slower, the ring, the title that slides in the reading bar, the drops of ink. Their tests are kept.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `item-fiche`: paragraphs, the essential, the cover, the blocks under the fiche, its end.
- `ink-drawings`: one more place for the mascot; the stroke of the blocks under a fiche and of a step.
- `step-by-step`: the stroke of a step.

## Non-goals

- **A cover that folds into a band with the title of the fiche**, as on the mock-up: the native bar already takes the title (`item-fiche`, ADR-0057), and two bands would say it twice.
- **The first paragraph word by word**: each word would be a view of its own, and the text could no longer be selected, nor read at once by VoiceOver.
- A paragraph that rises by itself: its section already does, and a text one is about to read must not move.
- The sea that surges from Aujourd'hui to the review, the rest of « Plonger », the hundredth item (RG-153): other steps of E10-17.
- A new drawing, a new pose, a sound, a haptic, a new dependency.
- The bricks used by Aujourd'hui, « Nouvelles suivies » and « Ta veille », where two other changes work at the same time: new ones are added beside them.

## Impact

- **AI cost, private items, persisted data, API contract, migration, prompt and fiche schemas**: none. Nothing new is read, sent, kept or logged.
- **Dependencies**: none, npm or native. The app is not rebuilt natively.
- **Reading**: the position kept, « Reprendre », « Revenir à N % », the « Sommaire » and its jumps are measured on layouts, which nothing here changes but under the fiche, where the strokes of the titles add 13 points each, past the end of the reading (RG-75, RG-76, RG-149).
- **Battery**: what follows the finger stops with it. What plays by itself is short, seen once, and nothing loops in a fiche. Only what is on the screen is worked out.
- **User QA: yes**, by daily use, after one grouped pass on the simulator by the main session.
- **Order of merges**: none. `today-pile` and `news-screens` work on other screens; whoever archives second takes in the other's words in `ink-drawings`.

## Decided

By Ghislain, 25 December 2026, on the mock-up « Hippo vivant »: the paragraph that takes its ink, the cover and its patterns that follow the finger, the mascot that looks over the bar at the end of a fiche, once a fiche. Nothing alive leaves.

Taken here, to say in the report: what differs from the mock-up, listed in `design.md`.

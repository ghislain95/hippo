# Proposal

Backlog: E10-17 (epic « Refonte visuelle »), step « la mer qui déferle d'Aujourd'hui à la revue ».

Rules: RG-70, RG-71 and RG-148 (what the review shows and records), none reworded. No rule is added nor changed: `docs/metier.md` says nothing of the way a screen appears · ADRs: ADR-0012, ADR-0018, ADR-0051, ADR-0057. No new ADR: 0060 and RG-162, kept for this change, are not used.

## Why

On Aujourd'hui, the mascot lives on a sea and says what it filed. « Faire la revue » then slides a screen in, and the sea is gone at once. On 25 December 2026, Ghislain chose, on the mock-up « Hippo vivant », that the sea rises, covers the screen, and leaves the review as it falls.

## What Changes

- **From the scene of Aujourd'hui, « Faire la revue » makes the sea rise** from under the bottom of the screen until it covers all of it, bars included, in the colours of the hour, with the mascot that dives and its bubbles. The review opens under it, without its slide; then the sea falls and the cards come up out of the water.
- **The review is read from the server as soon as the button is touched**, while the sea rises, and no longer once its screen is there.
- **Opening the review does not become slower to use.** The review takes a touch as soon as the sea starts to fall: 0.4 s after the button in the usual case, 0.65 s at most by the clock. Should iOS show it later still, it is as iOS shows it, and never after the sea is gone. Today it is after the slide of iOS, some 0.35 to 0.5 s, and then the read. What takes longer is the picture: with a server that answers fast, the first card is seen 0.2 to 0.4 s later than today, once the water has gone down over it. These times are computed from the curves, not measured.
- **The way back does not change**: the back button and the swipe from the left edge leave the review as today, without the sea.
- **Nothing holds the sea up.** It falls by the clock: an answer that comes late, or not at all, shows what the review shows today.
- **Nothing opens twice, nor over something else.** While the sea rises it takes every touch. If a notification or a link has brought another screen meanwhile, the review does not open.
- **With reduced motion, and with VoiceOver, the review opens as today**, without the sea.

**What stays alive**: the scene of Aujourd'hui, whole; the cards of the review, their spring and their gestures.

## Capabilities

### New Capabilities

- `rising-sea`: when the sea rises, what it covers, what it holds back and for how long, and when it is not shown.

### Modified Capabilities

- `today`: what « Faire la revue » does. (The button is specified there, not in `today-scene`, which does not change.)
- `review-screen`: the review read from the touch on, once per opening still.
- `app-motion`: « An action SHALL run as soon as the finger lets go, whatever moves » gets its one exception, bounded: the screen waits for the sea, the read does not.
- `ink-drawings`: one more place for the mascot, and the moment when that of the scene and that of the sea are seen together.

## Non-goals

- The sea on the way back, or towards any other screen (« Reprendre », an edition, « Plonger »).
- The review opened by a link, the widget or a notification: as today.
- What remains of the mock-up for « Plonger ».
- A new dependency, a new drawing, a sound, a haptic.

## Impact

- **AI cost, prompt, fiche schemas, API contract, server, migration, persisted data**: none.
- **Private items**: nothing shown nor sent that is not today; nothing is logged (RG-12).
- **The server**: the same single `GET /api/review`, some 0.4 s sooner. One more in one case: the button touched, then another screen brought by a notification before the sea covers. That read is aborted; it records nothing (RG-71).
- **Dependencies**: none.
- **Battery**: some 25 views moved for 1.4 s at most, nothing left mounted after.
- **User QA: yes**, by daily use, after the mother session has looked at it on the simulator.

## Decided by Ghislain

On 25 December 2026, on the mock-up « Hippo vivant » (`toReview`): the sea of the hour that rises, covers the screen and leaves the review, the mascot that dives through it, its bubbles, the cards that come up out of the water, the plain opening with reduced motion.

## Decided here, to confirm by use

- **It is shorter than the mock-up**: 1.35 s in all at most instead of 1.7 s, and the cards take a touch from 0.4 s instead of 1.3 s. The mock-up opened nothing real, and this is seen every day.
- With VoiceOver there is no sea: it would only hold the reading back.
- The cards come up together, as a pile, without the tilt of the mock-up.
- The whole list of differences is in `design.md`, D11.

## Open questions

None for Ghislain.

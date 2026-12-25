# Tasks

Ghislain chose on the mock-up on 25 December 2026 (`proposal.md`, « Decided by Ghislain »). No contract, no migration, nothing to generate but one drawing. Starts from `main` once `glass-bars` is merged.

## 1. The body undulates

- [x] 1.1 Failing tests. Pure, on `swayOf` and the description of the poses: « The strips meet at every moment », « The strips cover the whole drawing », « The body starts and rests without a jump ». On the brick with the real engine (`Mascot.test.tsx`): « The body undulates and the head does not », then the ones written again because they look at the body: « The awake mascot moves and blinks », « The asleep mascot breathes without blinking », « The mascot rests when another screen is shown », « The mascot rests while the app is in the background », « The mascot rests once scrolled out of sight », « The mascot rests after a minute », « The mascot is still with reduced motion »; the diving pose undulates too.
- [x] 1.2 `swayOf` in `ui/motion/movements.ts`, `body` in `ui/art/mascotPoses.ts`, the head and the strips in `Mascot` (D1). `asleep` and `moves={false}` keep one block or stand still. Kept as they are: « The mascot is in its four places », « No error shows the mascot », « At the accessibility text sizes the text comes alone », « « Plonger » has one mascot », « A drawing follows the scroll by its share », « Under a native bar, a drawing is at rest at the top of the screen ».
- [x] 1.3 A first measure on the iPhone, release build, of this alone (D9, step 1 of the list of `design.md`): go on, or go down a step before the rest is laid over it. Needs the iPhone plugged in: Ghislain is asked once.
- [x] 1.4 The pieces of a body cut by `make art`, nothing that clips in `Mascot` (D1, D9); the pieces against `stripsOf`, in a test.

## 2. The sky and the light of the minute

- [x] 2.1 Failing tests: « The scene has the look of the hour », « The colours go from one hour to the next without a jump », « The sun sets and the moon rises », « Every hour is readable in both themes » over 1,440 minutes, « Night falls while the scene is shown », « The clock and the buttons are readable wherever the page rests » at the two jumps too, « The scene follows the phone, the edition follows Paris ». As they are: « The mascot sleeps, wakes and reads », « The dark theme keeps a dark sky in the morning », « The status bar and the buttons follow the sky », « Another screen takes the status bar back ». And: the bar is not built again by a minute that changes neither `ground` nor `written`.
- [x] 2.2 `lookAt`, `sunAt`, `starsAt` in `moments.ts`; `Sky`, `TodayScene`, `SceneBar`, `SceneStrip` (D2). « Plonger » keeps its water: `light.test.ts` as it is.
- [x] 2.3 Failing tests: « The glitter follows the sun », « The shade takes nothing from the texts », « The light moves with the waves », « The waves drift », then, with all that moves: « The waves rest when they are not seen », « The waves rest after a minute », « The waves are still with reduced motion ».
- [x] 2.4 Stars, glitter, bands of shade (D3).
- [x] 2.5 The opacity of the whole path of light, and of the shade, in what they are made of (D9): the same look.

## 3. An answer to the finger

- [x] 3.1 Failing tests: « Four touches give four answers », « A touch during an answer does not cut it », « A finger that scrolls gets no answer », « The mascot does not answer once it goes under », « The mascot asleep, reading or awake answers the same way », « With reduced motion a touch does nothing »; « VoiceOver reads the date, the sentence, then the button » as it is.
- [x] 3.2 `ScenePress`, `useAnswers`, `across` (D4), `Bubbles` with its rings and `bubbleAt` (D5).

## 4. Bubbles where it goes under

- [x] 4.1 Failing tests: « Bubbles rise as the mascot goes under », « No bubbles with reduced motion »; « The scroll draws nothing again » and « The mascot dives » as they are.
- [x] 4.2 The passage under the water in the scene (D5).
- [x] 4.3 « Nothing that lived has left Aujourd'hui », on the whole screen with the real engine.
- [x] 4.4 Room for the answers and the hop over the mascot (D4); two sets of bubbles in turn (D5).

## 5. The ink thread

- [x] 5.1 Failing tests: on `tipOf` and `drawnOf`, « The tip stops with the finger and goes back with it », « The whole thread is there at the end of the page »; `app/art/thread.test.js`, the drawing against `crossing`.
- [x] 5.2 `app/art/ink-thread.svg`, `make art`, `ui/motion/thread.ts`, `usePlaceInPage` in `ui/motion/Reveal.tsx`, its tests as they are (D6, D7).
- [x] 5.3 Failing tests on the screen: « The thread crosses from side to side », « A block that is not there leaves no thread », « The thread is never behind a text », « The previous mornings have no thread », « VoiceOver does not meet the thread », « The scroll draws no room again », « With reduced motion the thread is whole and still », « At the accessibility text sizes there is no thread »; « Aujourd'hui is in order » and those of « The blocks under the scene enter once » as they are.
- [x] 5.4 `InkThread` (`ThreadScope`, `ThreadGap`), `TodayScreen`, `usePageScroll`, `EditionView` (D6).
- [x] 5.5 Failing tests: « The mascot is on the thread », « The mascot of the thread waits for the one of the scene », « The mascot of the thread rests with the page », « Aujourd'hui never shows two mascots at once », « Thrown, the page has no mascot on its thread », « A page that grows under its end takes the tip back gently »; « Aujourd'hui has one mascot » as it is.
- [x] 5.6 The swimmer (D8).
- [x] 5.7 Less to go through at each image, nothing changed on screen: a room out of the page off the screen, a block that keeps its content to itself (D9).

## 6. Documentation

- [x] 6.1 `docs/glossary.md` (« Fil d'encre », « Moment », « Mascotte »), `docs/spec-v1.md` (the scene, the page of Aujourd'hui), `docs/dev/conventions-app.md` (« Interface »: a body in strips, a thread between blocks, what a loop costs), `docs/dev/testing.md` (strips, a loop read at a moment), `app/art/README.md`, `app/CLAUDE.md` if a rule is new, `docs/backlog.md` (E10-17 and its changes).

## 7. Integration checks

- [x] 7.1 `make check` is green.
- [x] 7.2 `code-reviewer` on the uncommitted diff, `/web-design-guidelines` and `/review-animations`, findings settled.
- [x] 7.3 The check of `design.md` (« To measure and to look at on a device »), once, its figures written in D9.
- [x] 7.4 `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 7.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

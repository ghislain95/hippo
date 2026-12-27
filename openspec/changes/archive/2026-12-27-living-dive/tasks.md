# Tasks

Ghislain chose on the mock-up on 25 December 2026 (`proposal.md`, « Decided »). No contract, no migration, nothing to generate. Before each group: `graphify affected` on the brick it changes. Each group leaves the checks of the app green and is a commit of its own, read by `code-reviewer` first.

## 1. The light

- [x] 1.1 Failing tests, `light.test.ts`: « The texts are readable at every depth » with the rays, the halo and the grains; the table of the months on the new water.
- [x] 1.2 `light.ts`: `waterOf`, the strengths of the rays, of the halo and of the dust (D1); `useLight` in place of `useNight` (D2). The tests of the light pass.
- [x] 1.3 Failing tests, `water.test.tsx`: « The rays fade on the way down », « The rays are still with reduced motion », two rays that never add up to more than one, no gradient under an opacity that moves, the rays of « What is no longer seen costs nothing ». Then `Rays` and their veil, in the page and in the strip (D2).

## 2. The dust

- [x] 2.1 Failing tests: `useCarried` (« What floats is not shaken by a list sent elsewhere », a stream added, nothing at rest); « The nearer the dust, the faster it goes », « The dust never runs out », « A jump does not shake the dust », « Without dust with reduced motion ».
- [x] 2.2 `useCarried`, `Dust` (D3). The tests pass.

## 3. The mascot, its halo and its wake

- [x] 3.1 `SwimmingBody` taken out of `ThreadMascot`: the tests of Aujourd'hui's thread and `app/art/thread.test.js` pass, unchanged.
- [x] 3.2 Failing tests: `useSwim`; « The scroll makes the mascot swim », « On a line the body stops as it is »; the strips meet at the size of « Plonger ». Then `useSwim` and `DiveMascot` (D5).
- [x] 3.3 Failing tests: « The halo grows with the dark », « The halo leaves with the mascot », « With reduced motion the halo waits with the mascot ». Then `Halo` (D4).
- [x] 3.4 Failing tests: `useWake`; « The wake stays behind », « The wake is on the other side on the way up », « No wake where the eye does not follow ». Then `useWake`, `WakeBubbles` (D5).
- [x] 3.5 « Everything rests after a minute », « What is no longer seen costs nothing », « Everything rests behind a fiche and in the background », and the views that move, counted (D7).

## 4. « Remonter »

- [x] 4.1 Failing test: « Over dark water the glass is dark in both themes »; `ground` on `Glass`, `BarControl`, `BarButton`. The tests of the other bars pass, unchanged.
- [x] 4.2 Failing tests: « The tabs leave on « Plonger » », « A fiche closed over « Plonger » does not bring the tabs back »; `useSeen({ under })`, `useWithoutTabs` and `useBottomInset` in « Plonger ».
- [x] 4.3 Failing tests: « « Remonter » is there once the surface is out of sight », « « Remonter » is at the bottom of a short library », « A message is above « Remonter » », « The bottom names the oldest item », « At an accessibility size nothing is cut », « VoiceOver meets « Remonter » alone ». Then `SurfaceButton`, `DiveBottom`.
- [x] 4.4 Failing tests: « The water clears on the way up », « « Remonter » at once with reduced motion », « Back to the surface »; the light during a leap to a period keeps its test. Then the climb (D6).

## 5. Documentation

- [x] 5.1 `docs/glossary.md` (« Mascotte », « Plonger »), `docs/spec-v1.md` (« Plonger », the tab bar), `docs/dev/conventions-app.md` (« Mouvement »: table of movements and bricks; bars at the bottom), `docs/dev/testing.md` if a helper is added: each with the group that calls for it, read again here.
- [x] 5.2 `docs/backlog.md` (E10-17, what the mock-up still has) at the archive only.

## 6. Integration checks

- [x] 6.1 The whole suite of the app once, then what is left of `make check`.
- [x] 6.2 `code-reviewer`, `/web-design-guidelines` and `/review-animations`, findings settled.
- [x] 6.3 `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 6.4 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)

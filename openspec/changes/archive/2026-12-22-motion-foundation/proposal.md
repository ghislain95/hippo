# Proposal

Backlog: E10-01 (new epic « Refonte visuelle », to add to `docs/backlog.md`).

Rules: none changed · ADRs: ADR-0012; a new ADR-0051 for the motion and gesture libraries.

## Why

On 22 December 2026 Ghislain approved a redesign of the app and gave the go-ahead to build it. The art direction (colours, type, mascot, icon) is being chosen outside this repository and will come later. What does not depend on it can be laid down now: the libraries that move things under the finger, and the few bricks every redrawn screen will use. Today the app moves with `Animated` alone, on the JavaScript thread for a swipe, and nothing answers a press.

## What Changes

- **Dependencies**, accepted by Ghislain on 22 December 2026 (workflow stop case 3): `react-native-reanimated`, `react-native-gesture-handler` and `react-native-worklets` become declared dependencies; today they are only there through `expo-router`, and forbidden by ESLint.
- **Motion** (`ui/motion`): the curves, durations and springs of the app in one place; a press that gives way; an entrance that plays once; the scroll position shared between a screen and what follows it. Reduced motion is part of each brick.
- **Existing controls** take the press: `Button`, the cards and the rows that open something.

## Capabilities

### New Capabilities
- `app-motion`: what moves, when it does not (reduced motion, frequent gestures), and that no information is carried by a movement alone.

### Modified Capabilities
- none

## Non-goals

- Colours, type, mascot, icon, decorative drawings and Skia: they wait for the art direction, in their own change.
- Redrawing a screen.
- Rewriting the swipe of a row, which works and is tested.

## Impact

- **AI cost, private items, persisted data, API contract, prompt and fiche schemas**: none.
- **App**: the native modules are already in the build through `expo-router`; one install is asked for the whole redesign, not one by change.
- **User QA: no** (Ghislain gave the go-ahead for the whole redesign on 22 December 2026 and checks by daily use).

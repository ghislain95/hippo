# Tasks

Tests first: each scenario of `specs/app-motion/spec.md` is one test that bears its name. D1 to D8 are the decisions of `design.md`.

## 1. Dependencies and rules

- [x] 1.1 `npx expo install` of the three packages (D1); `npm ls` shows one copy of each; ADR-0051 and its line in `docs/adr/README.md`.
- [x] 1.2 `eslint.config.js` (D7): the ban lifted for `ui` and the features, kept for the routes, `api` and `offline`; `expo-glass-effect` still refused; reduced motion read from one file. Checked with `eslint --stdin`.
- [x] 1.3 Jest (D8): `src/testing/motionMocks.ts`, the resolver, helpers `src/testing/motion.ts` and `press.ts`; every existing test still green, none changed. `docs/dev/testing.md`, `docs/dev/conventions-app.md` (« Dépendances »), `app/CLAUDE.md`.

## 2. The bricks

- [x] 2.1 `ui/useReducedMotion.ts` on one store (D6), with its unit tests.
- [x] 2.2 `ui/motion/movements.ts` (D2); unit test: the spring never goes past its place.
- [x] 2.3 `ui/motion/Pressable.tsx` (D3). Scenarios: « A button gives way under the finger », « A scroll that starts on a control does not make it give way », « A quick tap is still seen », « A disabled button does not move », « A pressed control keeps its size with reduced motion », « The setting is followed while the app runs », « An action does not wait for the movement ». On the real engine: a ref that changes follows its row.
- [x] 2.4 `ui/motion/EntranceScope.tsx`, `Entrance.tsx` (D4). Scenarios: the four of « Content enters once », « Content fades in without moving with reduced motion », « What enters is there before it has finished entering ».
- [x] 2.5 `ui/motion/scroll.ts`, `TrackedScrollView.tsx`, `Screen` (`position`) (D5). Scenarios: the two of « What follows the scroll moves with it », « A drawing that follows the scroll stays still with reduced motion ».
- [x] 2.6 `docs/dev/conventions-app.md` (« Mouvement »), `docs/backlog.md` (epic E10).

## 3. The existing controls

- [x] 3.1 `Button`, `ValueRow` and the cards, rows and full buttons of the features take `ui/motion/Pressable` (D3). Scenarios: « A card and a row that open something give way », « What is ticked does not move ».

## 4. Integration checks

- [x] 4.1 `make check` is green.
- [x] 4.2 `code-reviewer` on the uncommitted diff, twice, findings settled. The motion read against `emil-design-eng` (curves, durations, scale, reduced motion). No `/web-design-guidelines`: no screen is drawn here.
- [x] 4.3 `/opsx:verify`: every scenario of the delta named by a test.
- [x] 4.4 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

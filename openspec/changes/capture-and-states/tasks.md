# Tasks

No contract, no migration, no schema, no prompt. Groups 1 to 3 need nothing from `today-scene`, `library-tiles` nor `web-supplement`, and share two files with them: `tokens.json` and `features/review/texts.ts`. Group 4 is the only one that needs a native rebuild. Groups 4 and 5 touch files those branches change: they come after their merge.

## 1. One form for the screens with nothing to show

- [ ] 1.1 Failing tests: « The same cause has the same icon everywhere », « No error shows the mascot », « VoiceOver reads the title then the text », « At the accessibility text sizes the text comes alone » (its part on the library and the empty review).
- [ ] 1.2 `StateMessage` with `mascot` and an optional `text`, `ui/stateIcons.ts` (D6).
- [ ] 1.3 `CopyGate`, `NewsGate` with its line above the choices, `ReviewScreen`, `ShoppingScreen` on the icons by cause; « A refused token is shown on the screen » changed first, then « Réessayer » after a refused access in the review.
- [ ] 1.4 Failing tests: « A search alone is cleared by its name », « A page without item says so » (its new text), then `LibraryEmpty`, with the mascot.
- [ ] 1.5 « An empty list says how to follow » changed first, then the empty list of the followed events, the followed event, the previous mornings, a previous edition, an event and a source that are gone, in the brick.
- [ ] 1.6 Failing test: « The mascot is in its four places », then the review with nothing new and the last page of the cards; « The last page enters once a review, with one vibration » stays green.
- [ ] 1.7 `docs/dev/conventions-app.md` (« Interface »: a whole screen uses `StateMessage`, a part of it `Notice`; the icon by cause; where the mascot may be).

## 2. What is said after a capture

- [ ] 2.1 Failing tests on the engine: `capture` answers its identifier; `settled` told once by capture accepted or refused, never for a duplicate nor an answer that stops the sending.
- [ ] 2.2 `captures.ts`, `captureReplay.ts`, `sync.ts` (D4); the tests of « Garder » stay green unchanged.
- [ ] 2.3 Failing tests: « A capture the server accepts is said », « A private capture is said without the filing of the night », « A capture without answer is said kept on the iPhone », « A refused capture sends to its reason », « A duplicate has one message only », « Two captures in a row have each their message ».
- [ ] 2.4 `sayCapture` and its texts, called by the sheet (D5); the tests « The capture logs nothing » stay green.
- [ ] 2.5 `docs/spec-v1.md` (« Capture » and « Application mobile »: the message), `docs/dev/conventions-app.md` (« Copie locale »: the notice `settled`).

## 3. The Capture sheet

- [ ] 3.1 Failing test: « A tall screenshot is seen whole ». Every other test of the sheet stays green without a change of what it asserts.
- [ ] 3.2 `ChoiceSegment` with an optional icon; Réglages unchanged.
- [ ] 3.3 The content and its note in one card, « Coller » as a pill, « Privé » with its lock (D3).
- [ ] 3.4 The photo whole, token `sizes.photoPreview`.
- [ ] 3.5 `docs/dev/conventions-app.md` (« Interface »: the card of a form).

## 4. The launch (native rebuild; after `today-scene`)

- [ ] 4.1 The time from the touch to the first screen written down on the present release build (`design.md`, « To check on a device », 1).
- [ ] 4.2 The two drawings at 1,320 pixels: `build.mjs`, `make art`, `manifest.json`; `app/art/README.md`.
- [ ] 4.3 Failing test: « The launch screen has the colours of the page » (`plugins/app-config.test.js`), then `npx expo install expo-splash-screen` and the plugin in `app.config.ts` (D2). `make doctor-app` green.
- [ ] 4.4 Failing tests, the native module replaced in `testing/`: « The launch screen leaves with the first screen readable », « The launch screen does not wait for the server », « The first sync is not hidden by the launch screen », « A copy that cannot be opened is said at once », « The launch screen has a limit », « Opened on an event, the app waits for that event », « The launch screen fades with reduced motion too ».
- [ ] 4.5 `features/launch/launchScreen.ts`, its call first in `index.ts`, `LaunchEnd` in `_layout.tsx` (D1).
- [ ] 4.6 `make build-ios-sim`: the storyboard has the drawing and both colours; the folders of the share extension and of the widget are the same as before, and their targets do not have the pod.
- [ ] 4.7 The same time written down after; the limit of 1.5 s kept or changed in `design.md` and in the spec.
- [ ] 4.8 `docs/dev/conventions-app.md` (« Dépendances »: `launchScreen.ts`, only importer; « Configuration au build »), `app/CLAUDE.md`, `docs/glossary.md` (« Écran de lancement »), `docs/spec-v1.md` (« Application mobile »).

## 5. The screens shared with the other branches

- [ ] 5.1 Failing tests: « What is no longer there is said in the same form » (whole, the fiche included), « An unknown link offers to go to Aujourd'hui » (its new texts), « Aujourd'hui has one mascot ».
- [ ] 5.2 `FicheScreen` and `NotFoundScreen` in the brick, the status bar of the latter kept.
- [ ] 5.3 `docs/backlog.md` (E10-08).

## 6. Integration checks

- [ ] 6.1 `make check` is green.
- [ ] 6.2 `code-reviewer` on the uncommitted diff and `/web-design-guidelines`, findings settled.
- [ ] 6.3 The grouped check of `design.md` (« To check on a device »), once.
- [ ] 6.4 `/opsx:verify`: every scenario of the deltas named by a test.
- [ ] 6.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

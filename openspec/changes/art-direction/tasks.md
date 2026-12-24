# Tasks

Tests first: each scenario of the deltas is one test that bears its name. D1 to D8 are the decisions of `design.md`. ADR-0056 is written with this change, « Proposé »: once Ghislain has agreed, its status, its line in `docs/adr/README.md` and the status line of ADR-0051 (« complété par l'ADR-0056 ») are set in 4.4.

Order: 1 first. Then 2, 3 and 4 can go in parallel (no file in common but `docs/dev/conventions-app.md` and `docs/glossary.md`). 5 needs 2 and 4, and comes after 3, which touches `ReviewCard` too. 6 needs 4. 7 needs 1 and 4, and Ghislain's answer. 8 last. Each group leaves `make check` green and can be reviewed alone.

## 1. Shades of the theme

- [x] 1.1 Failing tests: « Every text colour is readable on every surface », « What is written on a filled control is readable », « Any tinted surface keeps its texts readable », « The main button is in ink », « What is unread is marked in vermilion ». `tokens.test.ts`: the new names reach the extension and the widget.
- [x] 1.2 `tokens.json` (D3): the values, `soft`, `action`, `signal`; `theme.ts`: `onAction`, the colours a text may take; `MAX_TINT` at 8 %.
- [x] 1.3 `Button` in `action`; the unread dots of `ItemRow` and `StoryRow` in `signal`; `ShareView.swift`: « Réessayer » in `action`, its comment on contrasts recomputed. The scenarios of « The theme follows the iOS appearance » stay green.
- [x] 1.4 `docs/dev/conventions-app.md` (« Interface »: roles of the colours).

## 2. Category colours

- [x] 2.1 Failing tests: the eight scenarios of « A category colour is drawn in the shade of the theme »; « A swatch is sent as its stored colour in both themes »; the two other scenarios of the swatches stay green; the 3:1 of each mark on its own tint (`CategoryIcon.test.tsx`).
- [x] 2.2 `categoryPalette.ts` (D4): `stored`, `light`, `dark`, the fill of the ochre; `ColourSwatches` and `news/looks.ts` read `stored`.
- [x] 2.3 `colour.ts`: the light theme's shade, the darkening of a colour outside the palette, `categoryFill`.
- [x] 2.4 `docs/dev/conventions-app.md` (« Couleurs de catégorie »).

## 3. Titles

- [x] 3.1 Failing tests: « The build embeds the title font with its licence » (`plugins/app-config.test.js`), « A title without its font is still a bold title », « Titles and texts have each their font », « The large title of a tab follows the text size »; « Texts of the home screen scale » takes the title sizes in.
- [x] 3.2 `assets/fonts/` with `OFL.txt`, the `expo-font` plugin in `app.config.ts`; `titleSizes` and `fonts.title` (D5).
- [x] 3.3 `ui/Title.tsx`, then the titles listed in D5 move to it, by feature.
- [x] 3.4 `ui/largeTitle.ts`, `TabStack` and the stacks of `src/app/`.
- [x] 3.5 `docs/dev/conventions-app.md` (« Interface »: which text is a title), `app/CLAUDE.md`.

## 4. Drawings

- [x] 4.1 `app/art/` (D2): sources, `patterns.mjs`, `render.swift`, `build.mjs`, `README.md`; `make art`; the PNG files and the manifest committed. Failing first: the test that compares the manifest with the files. No private path nor link in the sources.
- [x] 4.2 `InkPattern` and `patternOf` (D6). Scenarios: « Items side by side do not look alike », « A pattern fills its frame ».
- [x] 4.3 `InkLine`. Scenario: « The ink line follows the theme ».
- [ ] 4.4 ADR-0056 « Accepté »; `docs/glossary.md` (motif, ligne d'encre), `docs/dev/conventions-app.md` (« Interface »: drawings), `docs/dev/testing.md`. **Left: the ADR, which waits for Ghislain's answer; the docs are done.**

## 5. Items without an image

- [x] 5.1 Failing tests: « An item without cover shows its ink pattern », « An item without category shows its pattern on teal », « A captured image keeps its own image on its fiche », « The same item has the same pattern everywhere »; the scenarios of `item-covers` whose text changes (« The fiche of a link shows its cover on top », « Thumbnails leave their room to the largest texts », « A cover that comes during the reading waits for the next opening », « A card of the review shows the cover on top », « Offline, a cover never seen leaves an icon », « VoiceOver reads a card as before »); the five others stay green.
- [x] 5.2 `CoverPicture`, `CoverImage`, `FicheCover` (D7) and their callers: `ItemCard`, `ItemRow`, `ReviewCard`, `FicheScreen`.
- [x] 5.3 `docs/metier.md`: RG-147 made precise and dated (what stands in the place of an image, decided on 22 December 2026).

## 6. Mascot

- [x] 6.1 Failing tests on the real engine of Reanimated: the nine scenarios of « The mascot has four poses and says nothing » and « The mascot moves only while it is seen ».
- [x] 6.2 `mascotPoses.ts`, `useAmbient`, `Mascot` (D6).
- [x] 6.3 `docs/glossary.md` (mascotte, pose), `docs/dev/conventions-app.md` (« Mouvement »: a decoration rests when it is not seen).

## 7. Icon and launch screen

- [x] 7.1 Failing test, then `ios.icon` and `assets/icon/` (D8); the former `icon.png` and `splash-icon.png` removed. Scenario: « The icon has its three appearances ».
- [ ] 7.2 **Only once Ghislain has accepted `expo-splash-screen`** (workflow stop case 3): failing test, `npx expo install`, the plugin, the screen held until the first one is drawn. Scenario: « The launch screen has the colours of the page ». `docs/dev/conventions-app.md` (« Dépendances »). Refused: this task and its requirement leave the change.
- [ ] 7.3 `make build-ios-sim` succeeds; the size of the app noted in `design.md`, before and after.

## 8. Integration checks

- [ ] 8.1 `make check` is green.
- [ ] 8.2 `code-reviewer` on the uncommitted diff and `/web-design-guidelines`, findings settled.
- [ ] 8.3 The grouped check of `design.md` (« To check on a device »), once, on the simulator, light and dark.
- [ ] 8.4 `/opsx:verify`: every scenario of the deltas named by a test.
- [ ] 8.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

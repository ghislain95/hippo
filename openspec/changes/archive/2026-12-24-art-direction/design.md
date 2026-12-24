# Design

## Context

See `proposal.md` for the why. Today (`main` at 27f7275):

- `ui/theme/tokens.json` holds nine colours by theme, read by the app, the share extension and the widget (`targets/*/expo-target.config.js` loop over the names of `colors.light`). `onAccent` is derived in `theme.ts`.
- `ui/categoryPalette.ts` holds nine pairs whose light colour is the stored one; `ui/colour.ts` draws it as is in the light theme.
- `ThemedText` writes every text; about twenty places write a title, as `size="heading"` or `"subheading"` with `weight="bold"`.
- An item without cover has no place for one (`CoverImage`, `FicheCover`).
- `ui/motion/` has the press, the entrance, the scroll and the parallax (ADR-0051). Nothing draws.
- `graphify affected`: `useTheme` 519 nodes, `ThemedText` 337, `categoryColour` 42, `CoverImage` 13. The names of the tokens and the signature of `categoryColour` therefore stay; only values change, and callers move to what is added.

## Goals / Non-Goals

**Goals:** shades, type, drawings and icon under today's screens, checked by tests; bricks that are enough for E10-03, E10-06, E10-08 and E10-09.

**Non-Goals:** a screen recomposed; the mascot on a screen of the app; new radii and control sizes (they come with the screens that need them); the title font in the extension and the widget.

## What it touches

- **App**: `src/ui/theme/` (`tokens.json`, `theme.ts`), `src/ui/` (`colour.ts`, `categoryPalette.ts`, `ThemedText.tsx`, new `Title.tsx`, `Button.tsx`), new `src/ui/art/`, `src/features/covers/`, the titles of the features (D5), `src/features/navigation/TabStack.tsx` and the stacks of `src/app/`, `app.config.ts`, `assets/`, new `art/` (sources), `targets/share/ShareView.swift` (one colour name).
- **Contract, migration, prompt, fiche schemas**: none; no eval run. No query, no `user_id`, no budget. Nothing leaves the iPhone for a drawing, so a private item is treated as another (RG-12 not concerned).
- **Docs**: ADR-0056, `docs/metier.md` (RG-147), `docs/glossary.md`, `docs/dev/conventions-app.md` (« Interface », « Couleurs de catégorie »), `docs/dev/testing.md`, `app/CLAUDE.md`, `docs/backlog.md`.

## Vocabulary

To add to the glossary with the slice that brings each:

| Term | Code | Meaning |
| --- | --- | --- |
| **Mascotte** | `Mascot` | The seahorse of Hippo, in one of four **poses** (`awake`, `asleep`, `reading`, `diving`) |
| **Motif** (d'un élément) | `InkPattern` | The curves drawn for an item from its identifier, where it has no image. Never a **couverture**, which is an image kept by the server |
| **Ligne d'encre** | `InkLine` | The line that ends a surface of colour or an image |

« Courbe d'encre » stays the name of the art direction: the pattern does not take it, one term having one meaning.

## Decisions

### D1. The drawings are images made beforehand (ADR-0056)

The traces are rendered to PNG once, on a Mac, and committed. The app shows them with React Native's `Image`: in their own colours (mascot), or as a mask that takes the colour of the theme (`tintColor`, a template image for iOS: `React/Fabric/Mounting/ComponentViews/Image/RCTImageComponentView.mm:64-73`). What moves is a `transform` or an `opacity`, by Reanimated. Compared:

| | Images | react-native-svg 15.16.0 | Skia 2.14.0 |
| --- | --- | --- | --- |
| Enough for this change and the next stories | yes, see « What the next stories draw » | yes | yes, and far more |
| In a list | one shared texture by drawing, a window by row | one drawing rasterised by row, on the main thread | one `CAMetalLayer` by canvas |
| While it moves | compositor only | a path that changes redraws its whole layer | a frame drawn by the app each time |
| Sharpness | at 3x, the size chosen beforehand | any size | any size |
| Weight | under 2 MB in all, measured on a prototype | not measured | about 6 MB on iOS |
| Native part | none | new dependency | new dependency, whose successor `react-native-skia` 3 is already out under another name |
| jest | an `Image` like another | needs its mocks | needs CanvasKit in the test environment |
| Offline | in the app | in the app | in the app |

Sources: `expo/bundledNativeModules.json` of SDK 58 for the versions; Skia's [bundle size](https://wcandillon.github.io/react-native-skia/v2/docs/getting-started/bundle-size/) and [migration](https://wcandillon.github.io/react-native-skia/docs/getting-started/migration) pages. The behaviour of react-native-svg in a list is read from its sources, not measured.

Skia stays accepted. What would reopen the choice: a drawing that changes shape under the finger, a stroke that draws itself along a loop, a shader.

### D2. Sources in `app/art/`, results in `app/assets/`, `make art` between them

- `app/art/`: the traces of the mascot as one SVG by pose, the line, the eyelid, the icon and the launch drawings as SVG; `patterns.mjs`, which writes the curves; `render.swift`, which turns an SVG into pixels of a given size, opaque or not; `png.mjs`, which writes them as a PNG with a palette; `build.mjs`, which runs all of it; `README.md` (how to change a drawing). The icon sources, already redrawn from the trace, are copied as they are.
- `app/assets/art/` and `app/assets/icon/`: the PNG files. Nothing in `app/art/` is imported, so nothing of it enters the app.
- `make art` needs a Mac (AppKit), is run by hand when a source changes, and is in neither `make generate` nor the CI. It writes `app/art/manifest.json`: the SHA-256 of each source and of each result, with its size in pixels. A test compares the manifest with the files: a source changed without `make art`, or a PNG edited by hand, fails on Linux too.
- One file by drawing, without `@2x` or `@3x`: every caller gives a size in points, and the file has three pixels a point at the largest use, two for the patterns.
- To change the mascot for another animal: its SVG files, then `ui/art/mascotPoses.ts` (proportions, place of the eye). Nothing else knows its shape.

| Drawing | Largest size, points | Files | Measured |
| --- | --- | --- | --- |
| Mascot, 4 poses, each for the light theme and with its slate edge for the night | awake 158 × 268, asleep 212 × 250, reading 160 × 268, diving 307 × 200 | 8 | 260 KB in all, eyelid included |
| Eyelid | the eye | 1 | 1 KB |
| Ink line: what is under it, its stroke | 440 × 52 | 2 | 9 KB |
| Patterns | 640 × 480 | 4 | 308 KB in all |

### D3. Shades and roles

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `background` | `#F5F2EB` | `#14191F` | the page |
| `surface` | `#FFFFFF` | `#1C232B` | a card |
| `soft` (new) | `#EBE6DB` | `#262F39` | a quiet surface |
| `text` | `#1C232B` | `#F5F2EB` | |
| `textMuted` | `#53616B` | `#94A1AB` | |
| `border` | `#DDD6C8` | `#303A45` | hairlines, pressed rows |
| `action` (new) | `#1C232B` | `#F5F2EB` | the main button |
| `accent` | `#2F6F6D` | `#7DBDB8` | links, selection |
| `success` | `#3F6B34` | `#9CC08A` | |
| `warning` | `#7D5A12` | `#E0B65A` | |
| `danger` | `#B23E26` | `#EE7B62` | |
| `signal` (new) | `#D95338` | `#D95338` | what is unread; a mark, never a text |

- Computed (WCAG): the least text contrast on the page, a card or a quiet surface is 4.67:1 (`accent` and `danger` on `soft`, light); `signal` has 3.2:1 at least. The test recomputes them all.
- `onAction` is `background` in both themes: derived in `theme.ts` beside `onAccent`, no token. The token is not named `primary`: SwiftUI has a colour of that name. The share extension's « Réessayer » takes `action` and already writes with `background`. The three new names reach the extension and the widget by the loop: « Réessayer » takes `action`, the unread dot of the widget `signal`, and `soft` has no use there.
- `soft` has no caller in this change: it is drawn and checked with the others, because a shade added later would have to be balanced again. The colour type of `ThemedText` leaves out `signal`, `soft` and `action`.
- **`MAX_TINT` goes from 12 % to 8 %.** With these shades, a card tinted at 12 % with any colour takes the muted text down to 4.15:1 in the dark theme; at 8 % the least is 4.70:1. Tinted squares are a little paler.
- `signal` replaces `accent` on the unread dot of a row, of an event and of the widget. The other uses planned for it (« Garder », the progress of the review) come with their screens.

### D4. Category colours: stored value, two marks, one fill

`categoryPalette.ts` keeps the names, the order and the stored value, and gains the shades. A filled surface is the light mark, but for the ochre:

| Name | Stored | Light mark | Dark mark | Fill | Written on it |
| --- | --- | --- | --- | --- | --- |
| Bleu | `#3F71D3` | `#34587C` | `#8FB3D6` | light mark | white |
| Violet | `#895FC9` | `#5E4B7D` | `#B6A4D9` | light mark | white |
| Bleu canard | `#088187` | `#2F6F6D` | `#7DBDB8` | light mark | white |
| Ardoise | `#667789` | `#53636F` | `#A3B1BC` | light mark | white |
| Ocre | `#946F04` | `#86661B` | `#D9B25F` | `#C89B3C` | ink, 6.2:1 |
| Orange | `#BC5805` | `#96562A` | `#DDA06B` | light mark | white |
| Vert | `#32851B` | `#4B6A3B` | `#A0C08B` | light mark | white |
| Orchidée | `#AD52A7` | `#7C3E5B` | `#D79AB6` | light mark | white |
| Corail | `#C64955` | `#B0492F` | `#EE8C70` | light mark | white |

- `light` becomes `stored`: what is sent and compared. `categoryColour(colour, scheme, fallback)` keeps its signature and gives the mark; a new `categoryFill(colour)` gives `{ fill, on }`.
- **Each stored colour goes to the nearest tone of the art direction.** The mock-up showed Cuisine in ochre; its stored colour is the orange, so it becomes copper here, and Maison, stored ochre, becomes ochre. Swapping two lines of the table would give the mock-up back; keeping the hue means a colour the user chose stays the one he chose, and « Orange » read by VoiceOver stays near what is drawn.
- **Outside the palette**: the same 5 % steps as today, towards white in the dark theme, and now towards black in the light one, until 4.5:1 on the card. `#FFFF00` gives `#737300` in the light theme. The light result is also the fill, since white then reads on it at 4.5:1. No category: the fill is the light `accent`.
- The nearest pair is blue and slate (ΔE 16 in light, 14 in dark). The name and the icon of a category are always beside its colour.

### D5. The title font is a file in the repository

- `app/assets/fonts/InstrumentSerif-Regular.ttf` (70 KB, from Google Fonts' repository, SIL OFL 1.1) with its `OFL.txt` beside it. Rejected: the npm package `@expo-google-fonts/instrument-serif`, 440 KB with an italic and previews we do not use; a new dependency for one file that will not change.
- Embedded by the config plugin of `expo-font`, already a dependency: `['expo-font', { fonts: [...] }]` adds the file to the target and to `UIAppFonts` (`expo-font/plugin/build/withFontsIos.js`). No loading at start, no flash. iOS knows it by its family, `Instrument Serif` ([doc](https://docs.expo.dev/versions/v58.0.0/sdk/font/)): `theme.fonts.title`.
- **`ui/Title.tsx`** wraps `ThemedText`: `size` `heading` (36), `subheading` (26) or `body` (22), from a new `titleSizes` in the tokens, which also holds the `large` one of the native bars (44). Instrument Serif is narrower than the bold font of iOS by 1.32 on average (`i`, `l`, `I` are not), measured on twenty titles: at 1.3 times the size of today a title never takes more width, so none is cut more than before.
- **Height**: the font's own line is 1.30 of its size. `Title` gives 1.15 and adds the 0.11 that É needs above the first line as top padding, taken back by a negative margin, both times `fontScale`: React Native writes the baseline from the bottom of a line shorter than the font (`RCTAttributedTextUtils.mm:378`) and draws in the whole view, padding included (`RCTParagraphComponentView.mm`, `drawRect:`). To check on a device.
- **Missing font**: the style keeps `fontWeight: '700'`. The family has one weight, and iOS gives the nearest without thickening it; if the family is not there, React Native takes the system font at that weight (`RCTFontUtils.mm`, « Failback to system font »). The test of the configuration guards against it.
- **Who takes it**: the texts now written `heading` or `subheading` with `bold` (`EditionSection`, `EditionView`, `FollowedSection`, `StoryHeader`, `ThreadScreen`, `ItemTitle`, `RelatedFiches`, `SectionTitle`, `stepPages`, `CategoriesHeading`, `NotFoundScreen`, `FoundSource`, `PageTitle`, `ProposalCard`, `ReviewCard`, `ReviewDeck`, `ReviewList`, `ReadingBlock`, `StateMessage`). **Who does not**: the title of an item on a card or a row, the text of a step, an ingredient, the word on a swiped card.
- **Native bars**: `headerLargeTitleStyle` and `headerTitleStyle` take a family and a size (`expo-router/build/react-navigation/native-stack/types.d.ts:249-254,375-377`). `react-native-screens` then draws it at that size whatever the text setting (`RNSScreenStackHeaderConfig.mm:455-508`): `ui/largeTitle.ts` computes it from `fontScale` as iOS does for its own large title, 34 to 40 points over the standard sizes and up to 60 at the largest, here from 44: `44 × (1 + 0.5 × (min(s, 1.353) − 1) + 0.266 × max(s − 1.353, 0))`. The small title is 22, which iOS does not scale either. Its colour is left to iOS, which adapts it to the glass; the title of the back button is not touched, a font there changes its native menu.

### D6. `ui/art/`: three bricks and one hook

- **`Mascot`** `({ pose, height, scroll? })`. `mascotPoses.ts` holds for each pose its two images, its proportions, the place of its eye, and its movement. Movements are CSS animations of Reanimated on `transform`, going and coming: awake ±4 points in 3.5 s, asleep 1 to 1.03 in 4.5 s, reading ±2° in 3 s, diving none (its screen moves it). Blink: a timer shows the eyelid 130 ms every 5.4 s, so nothing is scheduled between two.
- **`useAmbient`** says whether a decoration may move: screen focused (`useIsFocused`), app active, on screen, no reduced motion, less than a minute since it was last shown. False: the animation is taken away, which puts the mascot at its rest; it ends by itself there a little before the minute, so that it never jumps. A paused or absent loop is not scheduled (`react-native-reanimated/Common/cpp/reanimated/CSS/core/CSSLoopAnimation.cpp:27,61,113`); a running one keeps the display link at its full rate (`apple/reanimated/apple/READisplayLink.h:32`): hence the minute, a choice of this design. `scroll` is the position of the screen (`ui/motion/scroll.ts`): the mascot measures its place, and only a crossing goes back to React. It is measured when it is laid out only: under a block whose height changes, `scroll` is not given, and the minute is enough.
- **`InkPattern`** `({ id, on, scale })` fills its frame. `patternOf(id)` hashes the identifier into one of four drawings, two mirrors and a centre; each place shows the same drawing around the same centre, at half size on a card and a row. The centre is kept far enough from the edges for the largest frame at 440 points; on a wider screen (a folding iPhone) the drawing grows with the window. At 34 % of `on`.
- **`InkLine`** `({ below? })`: two masks, one tinted with the page, the other with `text`, at the bottom of its parent, over its last points.

### D7. Without an image: the pattern, where the cover stands

- `CoverPicture` becomes: fill of the category, `InkPattern`, icon of the kind in `on`, and the image over them when there is one. A cover not loaded, a cover being loaded and no cover are the same drawing.
- `CoverImage` and `FicheCover` take the item's `id` and category colour, and no longer give `null`. Frames: card and row unchanged; review 2:1 with a cover, 4:1 without; fiche up to 16:9 with a cover, 5:2 without. A lower band because it says nothing the title does not: « sans insister ».
- `FicheCover` ends with `InkLine`, outside the frame that cuts the picture, so that the parallax passes behind it. The line covers about 50 points of the lower edge of an image, half of which stay visible.
- An item of kind image has no `FicheCover`: `ItemImage` stands there. `useSteadyCover` keeps deciding which cover is shown; the band without cover is as steady as one (RG-76).
- Nothing at the accessibility sizes on cards, rows and review, as today: `CoverImage` is not drawn there.

### D8. Icon, and the launch screen of E10-08

- `ios.icon: { light, dark, tinted }`, read by `@expo/prebuild-config` (`build/plugins/icons/withIosIcons.js`, [doc](https://docs.expo.dev/versions/v58.0.0/config/app/)); `icon` points to the light one. `assets/icon.png` and `assets/splash-icon.png` go away.
- **The launch screen is not in this change**: it needs a package, accepted by Ghislain on 24 December 2026, and E10-08 redraws the launch. What was found for it stands: `expo-splash-screen` ~58.0.16. `splash` in the configuration is for the web only in SDK 58; without the package the launch storyboard is empty. The plugin takes `image`, `imageWidth`, `backgroundColor` and `dark`; the package keeps the screen until the first one is drawn. The colours of the plugin are read from `tokens.json`. Rejected: a plugin of ours that writes the storyboard. No dependency, but iOS removes the launch screen before React has drawn anything, and the root view behind is plain white or black (`RCTRootViewFactory.mm:193`): the mascot would blink off. E10-08 needs the package too, to start its animation from the still drawing.
- The launch follows iOS, not a theme forced in Réglages: iOS draws it before the app runs.

## What the next stories draw

Checked against each, so that no story has to choose another way:

| Story | Needs | With |
| --- | --- | --- |
| E10-03 home | a sea whose tint follows the hour, waves that drift, the mascot on it | gradients of React Native 0.88 (`backgroundImage`, `StyleSheetTypes.js:724,894`), two skies crossed by `opacity`; wave strips as periodic masks tinted and translated, under `useAmbient`; `Mascot`, `InkLine` |
| E10-06 Library | tiles in the colour of a category | `categoryFill`, `InkPattern` with the category's id |
| E10-08 capture, empty states, launch | the line that draws itself, then the page that slides | a clip that opens over the still drawing, `transform` only; `Mascot` asleep |
| E10-09 « Plonger » | parallax, the thread that draws itself, the mascot that follows it | `useParallax`; the thread always goes down, so a clip that opens downwards draws it; a table of its places for the mascot, read from the scroll |

A wave strip and the thread are new sources in `app/art/`, not a new way.

## Tests

- jest: scenarios of the four deltas; contrasts computed from `tokens.json` and the palette; `patternOf` on forty identifiers and on the frames of 375, 440, 466 and 669 points; the manifest. `Mascot` runs the real engine of Reanimated (`docs/dev/testing.md`, « Écrans et navigation »).
- Tests that hold the former values change with them: `colour.test.ts`, `categoryPalette.test.ts`, `CategoryIcon.test.tsx`, `appearance.test.tsx`, `covers.test.tsx`, `FicheCover.test.tsx`. None is deleted.

## To check on a device

One grouped check, light and dark, once every slice is there:

- Titles: É not cut on the first line, two lines not touching, the large title folding in the bar; the largest text size.
- The pattern on a row, a card, a card of the review and a fiche; the ink line under a photograph.
- The three icons, small.
- Scrolling a list of a hundred rows without cover.
- Scrolling a list of rows whose covers are already in the cache: the coloured surface under each may blink before the image is drawn.
- The mascot has no screen here: its movement and its cost in battery are checked with E10-03.

### Seen on 24 December 2026

On the simulator (iPhone 18 Pro, iOS 27.0), on a library of 29 invented items, light and dark, then at the first and the last accessibility sizes:

- Titles, large title and its fold, patterns, ink line, widget and light icon: as drawn. No blink before a cached cover, on a list scrolled fast and on a fiche opened, frame by frame.
- **Fixed**: the frame on top of a fiche was 442 points wide on a screen of 402, 430 with a cover, so the icon stood 20 points off its middle. Its ratio was worked out with the margin above; it now has a height.
- Accepted: at the largest accessibility size, a long large title (« Tous les éléments ») ends with an ellipsis, as iOS does with its own font. If the text size changes while the app is open, the large title touches the buttons of the bar until the next launch.
- Not seen: the dark and tinted icons on the home screen, a list of a hundred rows, a real iPhone.
- The app built for the simulator weighs 271 MB, as before this change.

## Objections raised against this design

- **« Images are a step back from vectors. »** They cost a render by hand and a size chosen beforehand. They are enough for what is planned, add nothing native, and the sources stay vector: another way would start from them.
- **« Every row now has a picture, so titles are cut sooner. »** True: 56 points less on a row, 76 on a card. It is what an item with a cover already has, and what was decided on 22 December. No title is lost: it is whole on the fiche, and at the accessibility sizes the picture goes away.
- **« Copper and coral, blue and slate look alike. »** They are the closest pairs. No screen tells a category by its colour alone.
- **« The mascot is built before its first screen. »** Yes, in a slice of its own: not imported, its images stay out of the app until E10-03. The icon needs the same sources now.
- **« Four patterns for a thousand items. »** A row shows a window of about a fortieth of a drawing, mirrored or not. Two items may look close; none is confused, the title being beside.

## Risks

- **Memory**: a pattern takes 4.9 MB once decoded, 20 MB for the four. iOS loads a bundled image once for the whole app (`RCTLocalAssetImageLoader.mm:39`). If a list of a hundred rows shows it on a device, the patterns go down to 480 × 360 points.
- **A test per screen reads colours**: the change of values touches many files. It is one slice, values only, so that a red test has one possible cause.
- **`web-supplement`** may merge before: no file in common but the docs and `docs/adr/README.md`; ADR-0055 is its own.
- **A short fiche without cover** starts some 150 to 175 points lower. One that just fitted on the screen no longer does: it is « Lu » once scrolled to its end, no longer by being left (RG-76). Its rule does not change.

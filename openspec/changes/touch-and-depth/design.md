# Design

## Context

- `ui/motion/Pressable` is what gives way under the finger, in 43 files: 50 ms after the touch (130 since this change, D1), a CSS transition of Reanimated to 0.97. It already keeps `pressed`, and is drawn again at each press.
- One shadow in the app: `DragCopy` (`features/classification/arrange/`), a `boxShadow` written there.
- `Reveal` (`ui/motion/Reveal.tsx`) brings in what the scroll reaches: `entered` goes from 0 to 1 on the UI thread, 1 by default. `Entrance` plays the first screen of a fiche by a CSS animation, visible by default.
- `ui/motion/thread.ts` and `ui/art/InkThread.tsx` draw a line by the scroll: a frame that slides and clips, its content that slides as much the other way.
- `sunAt(now)` (`features/today/scene/moments.ts`) gives the place of the sun or of the moon at each minute; `SceneClock` is the one clock of the scene, around the page, whose blocks it does not draw again.
- Mock-up: `plus.js` and `style.css` of « Hippo vivant », second version.

**Touched**: `app/src/ui/theme/` (`tokens.json`, `theme.ts`), `app/src/ui/` (`relief.ts` new, `Title`, `SwipeRow`), `app/src/ui/motion/` (`Pressable`, `InkDrop` new, `movements`, `Reveal`, `stroke.ts` new), `app/src/ui/art/` (`InkStroke` new, `InkThread`), `app/art/` (`ink-stroke.svg` new), `app/assets/art/`; then the callers named in D6: `features/today/`, `features/edition/`, `features/fiche/`, `features/library/`, `features/classification/arrange/`, `features/follow/`, `features/capture/ToSendBlock`, `features/settings/BudgetAlert`. **No change** to `api/openapi.yaml`, the backend, the schema of the copy, a prompt or a fiche schema; no migration; no dependency. No request is added or changed: `user_id` (RG-90), private items (RG-12) and the budget (RG-81) are not on the paths touched, and nothing here logs.

Conventions followed: conventions-app, « Interface » (movement, colours, drawings, bars at the bottom), testing, « Mouvement », « Doigt posé » and « Un écran entier avec le vrai moteur ».

Versions: React Native 0.88.2, Reanimated 4.7.1, expo-router 58.1.2, react-native-screens 4.31.0. Paths below are under `app/node_modules/`.

## Goals / Non-Goals

**Goals:** a touch that shows where it fell, a page with depth, titles that arrive; nothing more that moves by itself; every limit counted by a test, since nothing is measured on the iPhone.

**Non-Goals:** those of the proposal.

## Decisions

### D1 — The drop lives in `Pressable`

Forty-three callers have the brick already: the drop is on by default, and a caller says otherwise.

```ts
/**
 * What spreads from the finger: the ink of the theme by default; the colour written on a filled surface;
 * null for what answers by fading, and on a bar.
 */
drop?: string | null;
```

- **Mounted with the press.** `onPressIn` already draws the control again (`setPressed`); the drop comes in the same drawing. It is therefore as late as the shrink is, and a scroll shows none (`react-native/Libraries/Pressability/Pressability.js:766-771`, called after the delay). **That wait goes from 50 to 130 ms**, for the colour and the shrink too: on the simulator, a thumb that rested 70 ms before it moved, as thumbs do, lost its touch to the scroll some 110 ms after it was put down, and the whole card darkened each time the page was scrolled. iOS too makes what scrolls wait before it shows a press. A shorter tap is seen as the finger is lifted (`:744-748`), for 130 ms at least. Seen again after: the same scrolls leave the card as it was; a thumb that rests some 150 ms before it moves still shows the press, as motion-foundation accepts. **The release is told by us when React Native forgets it**: it keeps a press for 130 ms at least, by a timer that the next touch cancels (`:456`), and a scroll that takes that next touch before it shows says nothing: the control stayed pressed until it was touched again. `onTouchStart`, told in the same event as the responder is granted, lets it go, and tells the caller (`onPressOut`), who may keep a colour of its own; a second finger on a held control changes nothing. A timer takes the drop away once over; a new press gives it another key, so there is one at most.
- **Two views**: a layer (absolute, `overflow: 'hidden'`, the corner radii read from the flattened style of the control, `pointerEvents="none"`, `DECORATION`), and in it a circle. An absolute child is out of the flow and takes no `gap` (`react-native/ReactCommon/yoga/yoga/algorithm/FlexLine.cpp:47`): nothing moves in the control. In a group that clips (a row of the shelves), the group cuts it too.
- **Over what the control holds, not behind it**: behind, a cover would hide it, and a grey text would lose more (5.04 instead of 5.64:1 on a card at rest).
- **Its movement**: a CSS animation of Reanimated, `dropOf()` in `movements.ts`, `transform` and `opacity` alone, filled at both ends. In 480 ms, `OUT` on each part: the scale from 0.05 to 1 at 60 %, the opacity from 0.28 to 0.12 meanwhile, then to 0. It is dark where the finger is and light once spread, as on the mock-up, which takes 680: too long for what is touched all day.
- **Its place.** `locationX/Y` count from the deepest view under the finger, `pageX/Y` from the root (`react-native/React/Fabric/RCTSurfaceTouchHandler.mm:60-68`); neither counts from the control. The place is `location + (rect of the target − rect of the control)`, both by `getBoundingClientRect()`, synchronous (`react-native/src/private/webapis/dom/nodes/ReadOnlyElement.js:190`): one difference in one frame of reference, that a native header or a scroll does not shift. No target, no rect: the middle. Radius: to the furthest corner. **A text inside another** (« Source : orane.example », a title with a word in bold) is the target iOS names, but it has no place of its own: its rect is empty, and iOS counts `locationX/Y` from the paragraph around it. So the place is counted from the closest view around the target that has a rect (`parentElement`). A control without a rect has no drop.
- **Its strength**: 0.28 under the finger, 0.12 once spread, whatever its colour. Darker than 0.12, it is still smaller than the control and weakens no text for more than a tenth of a second. Computed once spread, over what a control already does when pressed: a title on a card 8.8:1 in light and 7.3 in dark; a grey text there 3.96 and 3.48 (4.42 and 4.37 today); the main button 5.6; the weakest tile 3.17 (3.80 today). Half a second is why a small text may go under 4.5; none goes under 3.
- **Unseen until it is played**: the circle has an opacity of 0 of its own, which the animation is laid over. The engine starts it a moment after React has drawn the view, which would otherwise show a full disc.
- **With reduced motion** nothing is measured nor mounted.

**What answers by fading has no drop.** Some controls have no pressed colour and go to an opacity of 0.6: a text alone, an icon alone, or a row whose caption would not stand a darker ground. A drop over that would take their text under 3:1. They keep their answer, with `drop={null}`: `StoryPager`, `AddedBlock`, `ArticleLink`, `ArticleRow`, `WebSupplement`, `StepMode`, `StepsHeader`, `ResumeOffer`, `FailureRow`, `RecipeShopping`, `FollowRow`, the rows of `FollowsScreen`, « Coller » of `LinkForm`. So does `BarControl`, on glass as on ink: a bar is one material of iOS (ADR-0057), nothing of ours spreads in it, and its controls answer alike.

A colour of its own: the main `Button` (`onAction`), `CategoryTile` (`on`), `ItemImage` (ivory; it fades, but nothing is written on it). The controls that keep React Native's `Pressable` (what is ticked or unfolds) have none, as they have no shrink.

### D2 — Three levels in the theme, one layer each

`tokens.json` gets a `shadows` key **beside `colors`**, not in it: `colors` feeds the share extension and the widget (`targets/*/expo-target.config.js`, `tokens.test.ts`), which draw no shadow.

| Level | y | blur | spread | light, `#1C232B` at | dark, `#000000` at |
| --- | --- | --- | --- | --- | --- |
| `row` | 5 | 7 | −2 | 10 % | 30 % |
| `card` | 8 | 22 | −2 | 12 % | 40 % |
| `held` | 16 | 40 | −4 | 22 % | 55 % |

**What is written under a surface, in `accent`.** Right under a surface, at its darkest, `text` and `textMuted` keep 4.5:1 (4.53 under a card in light, 4.70 under a row) and an icon in `accent` 3:1, but a text in `accent` does not: 4.12 and 4.28. Five follow a surface, none right under it: « Nouvelles suivies · n », 8 points at least under the line of a read edition; « Tout voir (n) », 16 under « Reprendre la lecture »; « Organiser » and « Tout replier », 16 under the group above « Catégories »; « Retirer les cochés », 16 under the last aisle of « Courses ». The test reads that distance on each screen (the gap of the column that holds both) and takes the ink left there at the darkest minute of the day: all keep 4.5, and a gap of 2 fails it. A new text in `accent` that follows a surface goes in that list.

In dark a shadow hardly shows: the hairline and the lighter surface, there today, tell the surface apart, and stay.

**One layer, not three.** The mock-up lays two or three shadows at each level. In React Native each entry of a `boxShadow` is a `CALayer` **with a mask** that cuts the box out of it (`react-native/React/Fabric/Utils/RCTBoxShadow.mm:67-100`, one per entry in `RCTViewComponentView.mm:1351-1367`): deduced from that, one pass off the screen for each, at each image that is composed. The hairline does what the closest shadow of the mock-up did.

**A view that clips keeps its own shadow.** With `overflow: 'hidden'` and a `boxShadow`, React Native clips the content in an inner view and leaves the outer one free (`RCTViewComponentView.mm:955-963`, `:739`, `:1022`). What cuts a shadow is a **parent** that clips. So:

- `ResumeCard`, `ForgottenBlock`, `CategoryTile`, `ShelfSection`, `ToSendBlock` carry theirs themselves, though they clip. The three groups that were the same view (`ToSendBlock`, `FollowsScreen`, `PastEditionsScreen`) are now one, `ui/RaisedGroup`. So does what a tile unfolds (`Panel` of `CategoryTiles`), a group of rows too: `row`. « Courses » is made of `ShelfSection`s: its groups are raised with those of the shelves.
- `ItemCard` is inside `SwipeRow`, which clips the colour of the swipe: the shadow is on `swipe-row`, which has the radius of the card. It stays there while the card slides, around the colour.
- **What casts the shadow is what gives way.** Seen on the simulator: with the card alone at 0.97, a light edge of the page showed between it and its shadow. So `swipe-row` gives way, for a `card`, and the `Pressable` in it keeps its size (`givesWay={false}`). The two sizes and their transition are written once, in `ui/motion/useGivingWay.ts`, which gives none with reduced motion. A `line` has no shadow: what is in it gives way by itself, as before.
- **A view that clips never goes from a shadow to none**: its content would change parents under the finger (`RCTViewComponentView.mm:1022-1040`). What clips is at the level of a card, or is not pressed itself.

**What is pressed goes down one level**: a card to `row`, a row to nothing. At once: a shadow is never animated. The shrink, which takes 140 ms, covers the change.

```ts
// ui/relief.ts
export type Light = { across: number; up: number };
/** What lights a page; without it, the light comes from straight above. */
export const LightScope: Provider<Light | null>;
/** The shadow of a level under a light, pure. */
export function castBy(shadow: Shadow, light: Light | null): BoxShadowValue;
/** The style of a surface at a level; `pressed`, one level less. */
export function useShadow(level: ShadowLevel | null, pressed?: boolean): Pick<ViewStyle, 'boxShadow'> | null;
```

`Pressable` gets `raised?: 'row' | 'card'` and reads the light itself; a surface that is not pressed calls `useShadow`.

### D3 — The sun of Aujourd'hui

`SceneClock` gives `LightScope` the answer of `sunAt`. With `low = 1 − clamp(up, 0, 1)` and `side = clamp((0.5 − across) / 0.43, −1, 1) × min(1, 1 + up)`:

- `x = side × y₀ × (0.6 + 1.2 × low)`, `y = y₀ × (1 + 0.8 × low)`, `blur = blur₀ × (1 + 0.5 × low)`; spread and colour do not change.
- **`min(1, 1 + up)` is not on the mock-up.** The sun goes under on the right at 20:05 and the moon comes up on the left in the same minute: without it the shadow would jump from one side to the other. With it, a shadow is straight down whenever nothing is in the sky.
- Computed over the 1,440 minutes: a card goes from 8 to 14.4 points down and from −6.7 to +8.4 aside; 0.28 point at most from one minute to the next, 0.20 for the blur.
- **A minute draws the raised surfaces only.** They read the context; their children are the same elements, which React leaves alone. The light is kept while neither `across` nor `up` changes: from 21:35 to 03:00 the moon does not move, and a minute draws nothing of them. The line of a read edition is a component of its own for that (`ReadLine`), as `MorningEdition` draws the edition under it. The texts, the covers and the thread are not drawn again.
- One light for a page, as on the mock-up: not one angle for each card.
- Both themes. The mock-up has no shadow in dark; here the same function serves both.
- With reduced motion too: a third of a point a minute is not a movement, and the colours of the scene do the same.

### D4 — A title rises as one text

The mock-up brings the words one by one, leaning by 7°. Here **the whole title rises at once**, straight: one `Text` keeps its line breaks, Dynamic Type, its copy by a long press, its accents and one element for VoiceOver. Cut in words, each title would be a row of texts that wraps by itself.

`Title` gets `rises?: 'part' | 'opening'`. It then draws a frame that clips, a view that moves, and the same `Text` in it.

- **The accents.** `Title` draws them in a padding that a negative margin takes back (`ui/Title.tsx`). The frame takes that margin, the text keeps the padding: the frame is as high as the text with its accents, and the title does not move by a point. `rises` and `style` exclude each other. A frame without round corners costs no pass.
- **`'part'`**: `Reveal` gives what is under it its `entered` by a context. The title is `(1 − entered)^0.5` of its height below its place: no state nor timer of its own, and where `entered` is 1, the default, it is there. The square root is what makes it seen: with the curve of the part itself, 78 % would be done in 100 ms; with it, half is left then and a fifth at 200 ms. It ends with its part, at 400.
- **`'opening'`**: a CSS animation, `titleRiseOf()` in `movements.ts`, 520 ms with `OUT`, filled backwards: not played, the title is there. Given only when an `EntranceScope` around it plays, read once (`useEntranceName`). For « L'édition du matin », `EditionView` puts one around its head; for the item, the one of the fiche.
- Outside both, and with reduced motion, `Title` draws what it draws today: no frame.
- **« À lire »**: its head, the title with « Tout voir », was a plain view. It becomes a `Reveal`, and so does the head of the edition.
- Scrolling fast, VoiceOver, a scroll by the app: `Reveal` already puts `entered` at 1, and the title follows.

**As built** (groups 4 and 5, 25 December 2026):

- **The first image.** Reanimated 4.7.1 gives a CSS animation in `componentDidMount`, and its first keyframe reaches the screen only with the next commit of React: drawn once, a title would show at its place, then jump down. The frame is therefore drawn twice in the same turn of JavaScript, by a layout effect that turns its `overflow` from `visible` to `hidden`. Nothing is hidden by a style of our own: if the engine never plays, the title is at its place. Read in the sources and held by a test on what is given; what iOS shows is for the simulator.
- **The keyframes are in per cent** (`'100%'` to `'0%'`), so no height has to be measured.
- **The edition under the launch screen.** Its title would rise unseen. It is at its place meanwhile, then is mounted again when the launch screen leaves, and waits behind its line for the 200 ms of that fade (`wait`).
- **The title of the edition is « L'édition du matin »** (or « L'édition d'hier »): « Ce matin » was the text of the mock-up. No text of the interface changes.
- **An opening title in a part further down** follows its part too, so that it is not already up when the scroll reaches it.
- **A `minor` title of a fiche does not rise**, as it has no stroke: it is inside a section, not at its head.
- **Once for an edition.** A title keeps its opening once given, whatever the text size becomes. « J'ai terminé » that cannot be kept draws the edition anew: `MorningEdition`, which holds it, remembers that it came back, and its title is there (`wasShown`). An edition made again in the day is another one, and its title rises.

### D5 — The stroke

- **The drawing**: `app/art/ink-stroke.svg`, 74 × 9 points, a mask tinted `accent`. **Not the vermilion of the mock-up**: conventions-app gives `signal` one role, what waits to be read, and `accent` is the ink of the thread. One ink for what the scroll draws.
- **How**: as a crossing of the thread, on its side: a frame that slides to the left and clips, its content that slides as much to the right. `transform` alone.
- **Where it is in the page**: its title is at the head of a part, so the place of the part is its place. `Reveal` gives `showsAt` with `entered`. Not `usePlaceInPage`: its ranks say on which side each room of the thread is, and a stroke among them would turn a crossing over.
- **How much**: `ui/motion/stroke.ts`, pure, on the UI thread, the shape of `tipOf`:

```ts
/** How far down the page the ink of the strokes is; at the end of the page, beyond all of them. */
function strokeTipOf(distance: number, visible: number, end: number): number;
```

  From 97 % of what is seen to 73 %, the figures of the mock-up; over the last 300 points of the page the tip goes beyond the end, so that every stroke is whole there. `drawnOf` holds it between 0 and 1: nothing is written for one that is whole or not started.
- **Who gives it**: `StrokeScope`, by the screen: `usePageScroll` on Aujourd'hui, with the end the thread already follows gently; `FicheScreen` at a first reading, with what it already knows of its size. No scope: whole.
- **Where**: `SectionTitle` of a fiche, but for a `minor` one; the heads of « L'édition du matin », « À lire », « Remonté à la surface ». The sections of the edition have none: five strokes in one block would be a pattern, no more a mark.
- 9 points high, 4 under its title. Hidden from VoiceOver.

**As built**:

- **Under a `StrokeScope`, a stroke waits for its measure**: as long as the page or its part is not laid out, it is not started. Whole by default, as first built, it was seen whole for an image, then went back, at the opening of a fiche, at the launch, and for a block that a sync brings. Without a scope, in no part or with reduced motion, it is whole at once.
- **What makes the measure come**: React Native tells its layout to every view that listens, the first time it is laid out, seen or not (`uimanager/LayoutEventEmitter.cpp`); the height of the content is the layout of its container (`ScrollView.js`, `_handleContentOnLayout`). A stroke waits only for views drawn with it: the scroll view, its content, its part and the columns around it. A stroke in a part not laid out is thus in a part that is not on the screen.
- **`StrokeScope` works the tip out**, from the `page` it is given: with none, in a fiche already read, nothing is worked out at each image.
- **The end of the page is followed gently, on both screens** (`ui/motion/usePageEnd.ts`, taken out of `usePageScroll`): a block that unfolds under the end takes the strokes back in 280 ms, as it does the thread. Not at the top of the page: that is where it opens, and what comes there is counted at once, so a block that unfolds in a page as short as the screen takes them back in one image. `useMeasuredPage`, there too, is for a page whose size JavaScript is told, a fiche.

Beside a control (« À lire » with « Tout voir », « Étapes » with « Pas à pas »), as much room goes above the title as the stroke takes under it (`STROKE_ROOM`), so that the two stay level: those rows are about 7 points higher. In « Pas à pas », the title of the « En cas de problème » block is in no part: at its place, its stroke whole.

### D6 — Where each effect applies

« Opening » is for the next change; it is here so that the whole can be judged.

| Screen | Drop | Relief | Title that rises | Stroke | Opening (next change) |
| --- | --- | --- | --- | --- | --- |
| Aujourd'hui, scene | its button | flat: it is the sky | no: liked as it is | no | — |
| Aujourd'hui, edition | events, « Garder », buttons | flat: lines written on the page | « L'édition du matin » at the opening; « Tu suis », « Actualités », « Ta veille » with their part | « L'édition du matin » | push; the news as cards is E10-15 |
| Aujourd'hui, read edition, captures to send, budget | what opens | `row` | no | no | push |
| « Reprendre la lecture » | yes | `card` | no title | no | zoom, there today |
| « À lire » | card and its two buttons | `card`; the buttons flat | yes | yes | to decide: a card leaves the list once opened (RG-75) |
| « Remonté à la surface » | yes | `card` | yes | yes | the same question |
| Bibliothèque, shelves | accesses, tiles, rows that open, tags | tiles `card`; accesses and groups `row`; tags flat | no: opened all day | no | a tile that opens a page grows from its place, its neighbours part; one with sub-categories unfolds, as today (RG-131) |
| A list, a category, a search | rows | `row`, the last row of a band only | no | no | push: the most frequent, and the longest lists |
| « Plonger » | cards | flat: in the water | no: its light is its arrival | no | zoom, there today |
| « Organiser » | no: it is dragged | the copy `held` | no | no | — |
| A fiche | what opens | flat: a page to read | at its first reading: the item, then each section | each section | — |
| An event, followed news, past mornings | what has a pressed colour | groups `row` | « L'édition du matin » of a past morning, at its opening; the others with E10-15 | whole and still | push |
| Review | card (after its 200 ms), rows | flat until `living-review` | no | no | zoom, there today |
| « Courses » | the buttons of its messages; none on what is ticked | groups `row`, as on the shelves: the same component | no | no | — |
| Sheets, Réglages, « Ta veille », capture | rows, buttons | flat: forms | no | no | sheet of iOS |
| Bars on glass | no | no: the glass has its own | — | — | — |

**As built**: a past morning has no title on its page, the bar names it, and its sections have no stroke. So nothing rises nor is underlined there, against the row above; « whole and still » is proven on a fiche already read.

### D7 — What it costs, and what holds it

Nothing is measured on the iPhone. What is known is from `living-today` D9: the cost at rest follows the number of views that move and of their parents; the passes off the screen follow what clips round corners and what has a shadow. So the limits are numbers that a test counts.

| | Limit | Held by |
| --- | --- | --- |
| Moves by itself | not one view more | « Nothing more moves by itself »: the 18, 20 and 10 views of the scene |
| A drop | two views, 480 ms, one a control | « Nothing of a drop is left at rest » |
| A shadow | one layer a surface | « Each surface casts one shadow » |
| Aujourd'hui | 7 cards and 3 rows at most on the whole page (`READING_LIMIT` is 5) | the same |
| Shelves | 9 tiles, 4 accesses, the groups (3, and one for each tile unfolded): some 16 on the page, about 12 in sight | the same |
| A list | one a band, whatever its length | « A long list casts one shadow a band » |
| Titles and strokes | four views for each, that move only while they are drawn | « The scroll draws no stroke again » |

- **`ItemList` stays one row, one button**: a group would have to hold all its rows. Only the last row of a band casts; `y − spread` is as much as the blur, so that nothing goes up on the row above.
- **`ReviewItemRow` stays flat**: one card a row, in a list that may hold the whole library.
- **If it is heavy in daily use**, in this order: the shadows of the accesses, those of the tiles, the strokes of the fiche. Never what lived before.

### D8 — The thread passes under the shadows

A room of the thread fades into the page at its two ends by a gradient, opaque where it meets a block: drawn after the block above, it would cover its shadow. The rooms go **behind their neighbours**, `zIndex: -1`: siblings are ordered by it, by a stable sort, in their own parent (`react-native/ReactCommon/react/renderer/components/view/ConcreteViewShadowNode.h:108-113`, `mounting/internal/sliceChildShadowNodeViewPairs.cpp:26,191`). Their place, their height and their content do not change; the shadow of a block falls on the thread, which is what « passes behind the blocks » says.

## The next change

`cards-that-open`, framed after this one. What is known, so as not to look for it twice:

- **The source of a zoom is a component, not a name.** `Link.AppleZoom` makes its own identifier; its source is registered when it is mounted and taken away when it is not (`expo-router/ios/LinkPreview/LinkZoomTransition.swift:27-43`, `:171`, `:186`). The provider then answers `nil` (`:327`); what UIKit does with that at the return is not documented: **unverified**.
- **So the cards of « À lire » and « Remonté à la surface » have no place to come back to**: opened, their item is « En cours » (RG-75) and leaves the block (RG-100, RG-151) while the page is covered. Three ways: the push of today; a zoom to open only; the card kept in the list until the return, which would leave under the eyes. A question for Ghislain, then.
- **A zoom is for a press of the link with its `href`**, not for `router.navigate`. The tile opens by `useOpenLibrary`, which first empties the stack of the Bibliothèque: to do in `onPress`, before the link goes.
- **A menu and a zoom can share a link**: `Link.Trigger withAppleZoom` (`expo-router/build/link/elements.d.ts:250-259`), never tried in the app. The slot throws on an array style.
- **The page of a category pulls to refresh, the zoom pulls to close**: `usePreventZoomTransitionDismissal` with `unstable_dismissalBoundsRect` limits where.
- **A bar left transparent after a zoom that is called off**, on iOS 26.5 and 27.0: worked around in react-native-screens (`react-native-screens/ios/RNSScreenStackHeaderConfig.mm:548-599`).
- **The card that settles**: at `transitionEnd`, with a timer in case it does not come, as `useDeck` does; 1 → 0.982 → 1 in 300 ms, one ring for 620 ms. **The neighbours of a tile**: whole lines and the tile beside, by `transform` and `opacity`, 460 ms, back when the screen is shown again.

## What is not as on the mock-up

- A title rises whole and straight, not word by word and leaning (D4).
- The stroke is teal, not vermilion (D5).
- One shadow a level, not three laid over one another (D2); in dark they follow the sun too (D3), which is not seen as well.
- The drop takes 480 ms, not 680. Its strength is that of the mock-up, or nearly: 0.28 then 0.12, for 0.30 then 0.13.
- The opening and the return of the cards come next.

## Vocabulary

To `docs/glossary.md`, with the group that brings each:

- **Goutte d'encre** (`InkDrop`): what spreads from the finger in what opens something. Not the « bulles » of the mascot.
- **Relief** (`useShadow`, `ShadowLevel`: `row`, `card`, `held`): the three levels of shadow of a surface. « Ombre » is also the shade in the water (`Shade`, « bandes d'ombre »): the code keeps `shade` for the sea and `shadow` for a surface.
- **Trait d'encre** (`InkStroke`): the short stroke under the title of a block. Not the **fil d'encre**, which goes from one block to the next, nor the **ligne d'encre**, which ends a surface. The entry « Fil d'encre » calls the thread « le trait que le défilement dessine »: to be written « la ligne », so that « trait » has one meaning.

## Risks

- **The cost of the shadows is deduced, not measured**: one pass for each is read in the code of React Native. Limits in D7, and an order in which to take away.
- **A drop on a card that zooms or lifts** (`ResumeCard`, `DiveCard`, `ReviewCard`, the menus): iOS takes a picture of the card while the drop fades. To look at; otherwise `drop={null}` there.
- **The shadow of a card whose menu is open**: the one of `ItemCard` is around it, not on it, and may stay on the page when iOS lifts the card. To look at.
- **Forty-three callers change at once**: the default is safe (a drop cut by the control), and the exceptions are listed. The tests of each caller stay as they are.
- **A control without a surface that gets a drop by default**: a test goes through the list of D1; a new caller has the rule in conventions-app.
- **A title in a frame that clips**: a descender or an accent cut. Computed for the room of the accents; to look at with « Ça », « À », « g » at the largest size.
- **A fiche of thirty sections** follows thirty strokes at its first reading: each is one comparison an image, and writes only while it is drawn.
- **`make art` runs on a Mac only**: the PNG is committed, as the others.

## Migration

None. The groups are in an order that keeps each commit shippable: drop, relief, sun, titles, stroke. `shadows` is added to the theme, the surfaces take it one screen at a time, then the shadow written in `DragCopy` goes. If the review finds the whole too large, groups 4 and 5 leave as a PR of their own: nothing before them needs them.

## To look at on the simulator

Once, at the end, iPhone 18 Pro, light then dark. No measure, no iPhone plugged in. What jest cannot say:

1. The drop: on a card with a cover, a tile, a row in the middle and at the end of a band, the main button, whose answer is not felt late for its 130 ms; on a card that zooms; at a long press that opens a menu.
2. The three levels, on the page and on the tiles; the last row of a band; a card swiped; the card lifted by its menu.
3. Aujourd'hui with the clock at 06:00, 12:00, 19:30 and 23:00: the shadow against the sun of the scene, and over the thread.
4. The titles: accents and descenders at the standard size and at the largest; « L'édition du matin » at the opening, « À lire » by the scroll, a fiche at its first reading.
5. The stroke at the bottom of the page, half drawn, then at the end; the scene and the thread as before.

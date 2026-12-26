# Design

## Context

- `ui/motion/CardDeck.tsx` draws the card in front, the next one and the one leaving; `useCardPan.ts` follows the finger on the UI thread; `ReviewCard` gives way and turns grey under it (`pressDelay` 200 ms). The next card is clipped (`overflow: 'hidden'`), so it can cast nothing.
- `ReviewDeck.tsx` puts the last page in the deck, in the scroll view, over the row of categories (`CategoryDock`), which then goes down where the buttons were.
- Mock-up accepted on 25 December 2026: the tab « La revue » of the interactive one. Its numbers are quoted below as « mock-up ».

**Touched**: `app/src/ui/motion/` (`CardDeck`, `useCardPan`, `cardPan`, `movements`, `EntranceScope`, new `held`, `HeldLight`, `pile`, `DeckEdge`, `RollingNumber`, `InkSpread`, `Grown`; `Slide`, `Entrance`), `app/src/ui/` (`HeaderButton`, `followSetting`, new `useScreenReader`, `glass/Glass`), `app/src/features/review/`, `features/classification/WritePending.tsx`, `features/covers/CoverImage.tsx`, `features/today/scene/Sky.tsx` (its stars become `Stars`). **No change** to `api/openapi.yaml`, the backend, the schema of the copy, a prompt or a fiche schema; no migration; no dependency; no image. No query is added (`user_id`, RG-90), nothing is sent (RG-12, RG-81), nothing is logged.

Conventions followed: conventions-app, « Routes et navigation » (first child of a screen), « Interface » (Mouvement, Relief, Dessins, L'heure et la batterie, Barres du bas); testing, « Un écran entier avec le vrai moteur ».

Versions: React Native 0.88.2, Reanimated 4.7.1, Gesture Handler 3.3, react-native-screens 4.31.0, expo-router 58.1.2. Library paths are under `app/node_modules/`.

## Goals / Non-Goals

**Goals:** the card feels held; what receives something says so; finishing the review is a moment. Nothing waits for a movement, but the button of the night, which moves.

**Non-Goals:** those of the proposal.

## Decisions

### D1 — The card leans in a view of its own, inside the one that travels

The slot of a card keeps the pose it has (where it is, turned around the finger, its size, its opacity). Inside it, one view leans: `perspective`, `rotateX`, `rotateY`, `scale`, around the middle of the card. All that is in the card is in it: its shadows (D3), its content, the words of its sides.

Why two views: iOS sorts sibling layers by depth. Leaning in the slot, half of the card would go behind the next one, which is its sibling. Alone in its parent, it is flattened into it (Core Animation: only `CATransformLayer` does not flatten its sublayers). *Unverified in jest*: first point of the simulator pass.

| | Value | Mock-up |
| --- | --- | --- |
| Towards the finger | 6.5° at an edge, 0 in the middle, both ways: what is under the finger goes down | same (13° from edge to edge) |
| With the drag | + 0.05° a point across, 0.04° up or down; 16° and 14° at most | same |
| Closer | 1.025, seen from 900 points | same |
| In, out | `enter`, 240 ms | 240 ms, 500 ms |

A tall or wide card leans less: no edge comes nearer by more than 56 points (`leanTowards`, pure). A card with large texts can be three screens tall, and would otherwise be cut by the perspective. Before its size is known, it does not lean.

**When.** 130 ms after the touch, the delay every press of the app has: a scroll that starts on the card takes the touch before, and nothing shows. At once when the finger takes it sideways. It comes back when the finger lifts, when the scroll or iOS takes the touch, and when the card leaves, by a finger or by its button (`onFinalize`, `leave`, `settle`). With reduced motion it never leans: `held` stays at 0.

**A button inside keeps its press.** The buttons of a proposal are React Native's: their region is measured once, when the finger lands (`Pressability.js:724`), before the card leans, and only a finger that moves is compared to it (`:510`), with 20 to 30 points around. The card leans at most by a few points under a finger that rests. The pan does not take the touch before 12 points sideways, as today. A test holds a button of a leaning card, then lets it go.

`ReviewCard` no longer gives way (`givesWay={false}`): two sizes would fight. The drop of ink stays. The grey stays for reduced motion alone, where the pressed colour answers alone (`app-motion`).

*Rejected*: leaning with the gyroscope (it moves by itself, and costs a sensor); leaning at the touch itself (each scroll would shake the card).

### D2 — The light and the curves

On the picture only, as on the mock-up. `CardDeck` gives its cards what the finger does through a context (`ui/motion/held.ts`); `CoverImage`, at its place `review`, draws from it:

- **a light**, a round gradient (`radial-gradient` is drawn by React Native, `Shade.tsx:42`), moved with the finger by `transform`, seen by `opacity` while the card is held. White at 0.3 in its middle, 0.34 on the mock-up: past 0.32 the white icon of the kind falls under 3:1 on the ochre-brown of the palette. A test computes it on every colour;
- **the curves** slide against the drag, by 0.12 of it, 24 points at most: the margin the drawing already keeps for the tiles (`InkPattern`, `glide`). A cover does not slide: its edge would show.

A colour out of the palette, which an old category may have kept, can go under 3:1 for as long as a finger holds the card: the kind is also written on it.

Nothing of it is drawn at the accessibility text sizes, where a card has no picture.

### D3 — Relief

A card of the review is now at the level of a **card**, the next one too. Held, it goes up to **held**.

Two layers behind the content, in the leaning view: one casts the shadow of a card, the other that of what is held, its opacity following `held`. A shadow is still never animated: only an opacity is, which costs nothing to iOS. The rule « one surface, one shadow » gets this one exception, for the time a finger holds a card, one card at a time.

The content is in a view of its own that clips, for the next card (longer than the one in front, it would show under it): the shadow is outside it.

What is written over the card, « Précédente » and the place, 12 points above it, is under both shadows for that time: they start lower than its top, and a test keeps 4.5:1 there.

With reduced motion the card stays at its level: its grey answers.

### D4 — The rest of the pile

Behind the next card, `DeckEdge`: an empty sheet, with the surface and the edge of a card, no content, no shadow, silent. It is there when there is a card after the next one. So three cards at most are still drawn, and one plain view.

Each is 8 points lower than the one before, and 5 % smaller: 8 and 16 points of edge show, the bottom margin of the page. It was 12 for one. The whole pile moves with the finger: `deep = max(0, depth − lift)` for all, where it was `depth × (1 − lift)`, the same thing for a card at depth 1. The next card, once the one in front has gone, comes from the depth its edge had. « Précédente » pushes the pile back the same way: the edge that was there goes one place deeper and fades, for the time of the return. An edge that comes from deeper always comes out of nothing, by an opacity of its own: after a finger took the pile up, it starts in its place already. All are drawn with the size of the deck until iOS tells theirs, so that none is a moment out of its place.

Not with reduced motion (the cards are then exactly one over the other, as today), nor at the accessibility text sizes, where the buttons follow the card closely.

### D5 — `RollingNumber`

`<RollingNumber value={3} after=" sur 12" … />`, with the props of `ThemedText`.

- **One text, always**: « 3 sur 12 », in the flow. It gives the size, and it is what VoiceOver and the tests read. Nothing waits for the roll.
- **While it rolls**, its digits are transparent and columns of digits are laid over them, each in a frame as high as its line: the old one leaves, the new one comes, up when the number grows, down otherwise. Only the digits that change roll, the units first, 60 ms apart. From 10 to 9 the text closes up at once: the 1 goes with its place, and the 0 leaves from where the 9 comes, not over « sur ». Then the columns are taken away.
- `roll`: 600 ms, `OUT`. The mock-up has 800 and 80: a card can be passed every half second, and the number must be there. A change during a roll starts another one from the number shown last.
- `wait`: for the tile, `LANDS_MS`, as `Swell` does: it rolls as the card lands.
- The start of each column comes from a shared value, whose first style is in the first drawing: a CSS animation would show the new digit at its place for an image (`Title`, `Frame`).
- Reduced motion: the text changes, nothing else. Digits are of one width (`tabular-nums`).

*Rejected*: ten digits per column, as on the mock-up (thirty texts for one number); `Relay`, which moves the whole line.

### D6 — The tile

- **Aimed at**, its plate is drawn at 1.08 (1.1 on the mock-up, whose pills have more room between them), by a transition of `press`. On the plate, inside `dock-swell`: the two sizes multiply, and none is lost.
- **Receiving**, `InkSpread`: a round of the colour of the category grows from the icon to the corners, under the icon and the number, and fades. It starts as the card lands, lasts `ring` (620 ms), is drawn for that time only. Its strength is 0.5 at most, 0.95 on the mock-up: past 0.52 the number falls under 4.5:1 in the dark theme (computed on the nine colours, both themes, both grounds of a tile; a test keeps it).
- A finger that aims the next card at another tile takes the ink away at once: under a number that fades, it would cost its contrast. « Précédente » takes it away too, before it has spread or while it does.
- The swell, the arrival, the fading of the others do not change.

### D7 — The night rises: where it is drawn

First in the content of the scroll view, before the count and the cards, so under them all: no `zIndex`, nothing measured, and a card that comes back comes over it. It is absolute, from under the native bar (`top: -headerHeight`), from side to side, at least as high as the window. The scroll view stays the first child of the screen. Its content takes the height the night measures, less the bar and what iOS keeps at the bottom, which the night goes under: a night that fits the window scrolls by nothing.

| From the top | |
| --- | --- |
| Native bar, count, « Précédente », « Tout voir » | those of the page, over the night: the same controls before and after, never two |
| Sky | `lookOf('night')`, no moon; sixteen stars in three groups, from under the two actions to the horizon |
| Mascot | in the middle, 27 % of the window high (170 to 236), a fifth of it under the front wave, as on Aujourd'hui; asleep, 12 % smaller |
| Water | three `Wave`s, the two behind 88 and 50 points over the front one, as on Aujourd'hui; the texts and the button on the nearest, centred, in ivory |
| Under the button | the room of the floating buttons, empty |

What is left of the window is shared in two, over the mascot and over the texts. On a window of 667 points, or with the largest standard texts and proposals left, nothing is left: the night is taller than the window, and scrolls.

- **« Terminer la revue » is not where « Bien rangé » was**, at the standard text sizes, once the night is in place: that room is empty, when the night fits the window. Taller, it scrolls, and its button may be there from the start. As the night rises, too, its button passes there. So **it takes no touch while it moves**, up or down, **nor for 520 ms when it is there at once** after a card, with reduced motion: a second tap on « Bien rangé » must not complete a review, which never goes back (RG-71). A finger that goes on pressing meets the floating buttons that leave, then nothing.
- The message of an action (« Rangé dans… · Annuler ») is in that same empty room: `useToastRoom` keeps nothing once the night rises.
- What is written: « Tout est vu », nothing new or the proposals left, the help, « Terminer la revue ». The texts do not change. « Trois éléments à leur place », on the mock-up, is not taken: an item in À trier has no place, and the count is at the top of the screen.
- `hundredth-item` will add its line and its button between the title and « Terminer la revue ».
- **At the accessibility text sizes**, the last page is the one of today, in the page (`renderEnd` of `CardDeck`), without scene nor mascot.
- Pulled down, the sky goes on above; at the bottom, the water. Both are drawn once the night is there only: above it, the sky would cover the page while the night waits below.

`Look` comes from `features/today/scene`, as for « Plonger ». The stars of `Sky` become `Stars`, which takes their places. `news-cards` moves `Wave` to `ui/art`: whichever merges second changes one import.

*Rejected*: a sheet over the whole screen, beside the scroll view (a second scroll view, and two « Précédente »); the scene behind a transparent page (the texts of the top would be ivory on ivory while the night rises); the night inside the deck (it would need its place in the page, unknown at the first drawing).

### D8 — The night rises: when

`useNightfall` holds the state, by the clock; `Slide`, which takes a `pace`, the movement, on the UI thread.

| | After the last card was passed | |
| --- | --- | --- |
| `lands` | 0 | The card flies, its tile answers. The night is drawn, under the edge of the screen. The buttons and the fade go down, the row of categories takes their place, where the card aims: as today |
| `rises` | 520 ms (`leave` + `enter`) | It rises: `tide`, 760 ms, the curve of `sheet`. The row goes under the edge with `leave` |
| `page` | about 710 ms | Its edge has passed the count and the two actions: they take the colours of the night |
| `bar` | about 790 ms | It is halfway up the native bar: the bar and the clock take them |
| `there` | 1,280 ms | It can be touched, and its sky and its water go on past its ends |

The moments of `page` and `bar` depend on the height of the window and of the bar: `whenOf` reads them on the curve of the movement, which is pure and tested. The wait is 760 ms on the mock-up, whose card flies for 460 ms instead of 280.

- **« Précédente »** is there all along. Pressed, the night goes down in `sheet`, 420 ms, from wherever it is, still drawn, under the card, which comes out of its tile as today; the colours of the top come back at once. The night is taken away once down, by the clock, as a card that leaves. The fade, which is over the page, comes back only then: before, it would draw a band of ivory over the night.
- **« Tout voir » and « Terminer » of the bar** answer all along too.
- **Reached by a card**, the night rises each time. **The first time since the review was opened**, its texts also enter in a cascade as it rises, the iPhone vibrates once (at the last card, as today), and the mascot is awake. `EntranceScope` takes a `wait` for that.
- **Shown at once**, at its place, when the review opens on its last page or comes back from the list.
- **Reduced motion**: there at once, in a fade (`fade`), the mascot asleep, nothing moves; it takes a touch 520 ms later (D7). « Précédente » takes it away at once.
- **VoiceOver on**: there at once too, at its place, and « Tout est vu » takes the focus. It takes a touch from the start: VoiceOver touches only what it has reached, and React Native disables a view that takes none, where a focus could be lost. While it waits under the edge its texts are out of the screen, and iOS reads none of them. `useScreenReader` follows the setting, as `useReducedMotion` does (`ui/followSetting`).

**The mascot falls asleep.** Awake, 1,300 ms after the night starts to rise, it stretches (0.95 wide, 1.1 tall, 10 points up, 3° to the left; `yawn`, 1,100 ms, the curve of the swell), then `asleep` takes its place in a `turn`. Any other time it is asleep from the start. One `useAmbient` for the whole scene, a minute at most, none before the night rises.

### D9 — The colours of the top belong to the screen

`setOptions` keeps what it is given after the component that gave it is gone. So `ReviewScreen`, which stays, holds `night` and always says every key (`headerTitleStyle` whole, or the title loses its font; `headerTintColor`, `headerUserInterfaceStyle`, `scrollEdgeEffects`); the deck tells it, and takes it back when it is taken away (« Tout voir », « Terminer »). It also tells when the night is taller than the window: the lines of the top then scroll under the bar, whose edge effect stays, dark, or they would be read through its title. `ScreenStatusBar ground="dark"` as long as it is night.

What is written at the top takes a `ground`, as `Button` and `Mascot` do: `dark`, the colours of the dark theme, whatever the theme. « Terminer » (`HeaderButton`), the two `TextAction`s, and the count or « Envoi au serveur… » in its place (`WritePending`), which would be at 2.8:1 in the light theme.

Where iOS has no glass (before 26), the native bar is opaque and the night stays under it: the bar and the clock then keep the colours of the theme. `ui/glass/Glass`, the only importer of expo-glass-effect, says so (`hasGlass`).

### D10 — What it costs

| When | Views that move |
| --- | --- |
| A finger holds a card | the slot, the lean, the held shadow, the light, the curves, the next card, the edge: 7, only as the finger moves |
| A card lands | the tile (swell, ink, digits), for less than 0.8 s |
| The night | 3 waves, 3 groups of stars, the mascot: 18 while it is awake (3 s), 7 asleep, a minute at most |

As many as Aujourd'hui has at the most, measured there on the iPhone (`living-today` D9). A test counts them. Aujourd'hui, under the review, rests: it is not focused.

### D11 — What differs from the mock-up

| Mock-up | Here | Why |
| --- | --- | --- |
| The card follows the finger up and down | Sideways only; it leans with the finger up and down | The scroll of the page |
| Flight of 460 ms that bends | Today's: 280 ms, with the push of the finger | Nothing alive changes |
| The number rolls 800 ms | 600 ms | D5 |
| Ink at 0.95, light at 0.34 | 0.5 and 0.3 | Contrast |
| The last button is « Le centième élément » | « Terminer la revue » | RG-71; RG-153 comes later |
| « Trois éléments à leur place » | Not taken | D7 |

## Risks / Trade-offs

- [The card would be cut by the next one as it leans] → D1; simulator.
- [The fiche grows from a card that is still leaning, after a long touch] → it comes back in 240 ms as the finger lifts; simulator. If it shows, `held` goes to 0 as the link opens.
- [A finger that rests on a card to read moves it] → by a few points, towards the finger, once.
- [The night takes 1.3 s, and « Terminer la revue » waits for its end] → « Tout est vu » is readable at 0.8 s, « Précédente », « Tout voir » and « Terminer » of the bar answer all along, and it is once a review.
- [The row of categories is over the page without its fade for 240 ms] → the page is empty there: the last card has left.
- [Two layers of shadow on a large card] → static bitmaps, one opacity. No list has them.
- [The row of categories, seen at the end until now, goes] → on the mock-up; « Précédente » brings it back, the list has every category.

## What to look at on the simulator

1. A finger on each corner of a card, then taken sideways: it leans whole, over the next one, no part of it cut.
2. The light and the curves, on a picture and without one; both themes.
3. A long touch, let go: the fiche grows from the card without a jump, and goes back into it.
4. The pile: two edges, that move up with the finger; near the last cards.
5. The numbers: no flash, no shift at the end of a roll; 9 to 10.
6. The tile as a card lands: ink, number, size.
7. The end: the row goes down as the night rises, the count and the actions turn as the edge passes, then the bar and the clock, the mascot stretches then sleeps; « Précédente » during it and after; no band of ivory over the night.
8. « Tout voir » from the night: the bar and the clock are those of the theme.
9. Reduced motion, VoiceOver, then the largest standard text size and the largest of all.
10. The drop of ink on a card that is already leaning (it comes 200 ms after the touch, the lean after 130).

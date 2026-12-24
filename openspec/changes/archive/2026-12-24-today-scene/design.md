# Design

## Base and numbers

Written on 24 December 2026 from `main` (27f7275) and from the change `art-direction`, read while it was being coded and not merged yet. **Nothing here is implemented before `art-direction` is merged.** Task 1.1 compares the deltas with what it leaves: `app-shell` « Titles are in the title font », `item-covers` « The app shows the cover, or the pattern of the item, in one place » and `ink-drawings` « The mascot has four poses and says nothing » are modified here from its text.

Numbers: rule **RG-151** (RG-150 is the last one used on `main`; RG-142 and RG-146 stay free). No ADR: the way the app draws is ADR-0056, the way it moves is ADR-0051, and nothing here is hard to undo.

## Context

- `TodayScreen` is a `Screen` with independent blocks: date and `SyncLine`, `BudgetAlert`, `ToSendBlock`, then behind `CopyGate`: `ResyncNotice`, `ReviewBlock`, `EditionBlock`, `ResumeCard`, `ReadingBlock`, or « Rien à lire ». `useToday` reads the copy once for all.
- `graphify affected`: `TodayScreen` has one caller, its route. `ItemCard` is used by `ReadingBlock` only (and three test files). `StoryRow` is used by `EditionSection` and `FollowedSection`, both shared with a previous morning. `SwipeRow` is shared by `ItemCard` and `StoryRow`. The blast stays inside `features/today` and `features/edition`.
- `art-direction` gives the tokens, `Title`, `Mascot`, `useAmbient`, `InkLine`, `InkPattern`, `categoryFill` and `make art`. Its design leaves the scene to this change: gradients of React Native, waves as tinted masks, drawings only from `app/art/`.

## Goals / Non-Goals

Goals: the mock-up approved, readable by calculation at every hour and in both themes; one thing to do first; no function lost; nothing that runs while it is not seen. Non-goals: in proposal.md.

## Folders touched

`app/` only: `features/today` (most of it, with a new `features/today/scene/`), `features/edition` (`EditionView`, `EditionSection`, `FollowedSection`, `StoryRow`), `features/offline/queries.ts` (one read), `features/covers` (one place), `features/navigation/TabStack`, `features/settings` (one note, slice 6), `features/fiche/FicheScreen` (its arrival, slice 7), `ui/art` (`Mascot`, one more edge of the ink line), `ui/motion/movements.ts`, `ui/dates.ts`, `app/art/` and its images, `src/app/_layout.tsx` (order of the status bar). No Go package.

**No OpenAPI operation nor schema changed, no `make generate`, no migration of the server nor of the copy, no prompt nor fiche schema.** RG-90, RG-12 and RG-81 are on no path touched: no request is added, nothing is sent, the copy holds one user. The button of a card of « À lire » sends what its swipe sends: a test proves it for a private item (« A private item marked read by its button sends only its reading write », `item-gestures`).

## Decisions

### D1. Six moments, not a sky that changes at every minute

The mock-up blends its colours all day long. The app does not: what is written on the sky is ink over a light sky and ivory over a dark one, and ink on ivory is 14.2:1, so on the colour where both are equally readable each has √14.2 = 3.8:1 at best. A sky that goes smoothly from ivory to slate crosses that colour twice a day, and nothing written on it reaches 4.5:1 there.

So the day has six moments, by the clock of the phone (`moments.ts`, pure):

| Moment | From | Mascot |
| --- | --- | --- |
| night | 21:30 | asleep |
| dawn | 6:00 | awake |
| morning | 7:30 | awake |
| afternoon | 11:00 | reading |
| evening | 18:00 | awake |
| dusk | 20:00 | awake |

The clock is the one of the phone, not of Paris: the light is the one the user sees. The edition keeps the day of Paris (RG-122). The change of moment is a cut, without a crossfade: it happens six times a day, mostly while nobody looks, and a crossfade would draw both skies.

One table gives the colours, one row for each moment and theme. The dark theme never shows a light sky: it keeps the slate of the page and lets the hour tint the horizon. The last three columns are contrasts, computed with the formula of `contrast` (`ui/colour.ts`):

| Theme | Moment | Written on the sky | Sky, top | Sky, horizon | Far sea | Middle sea | Near sea | Sun or moon | On the sky | On the near sea | Same, over the mascot |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| light | night | ivory | `#14191F` | `#1C232B` | `#2A4A50` | `#223E45` | `#1B333A` | `#F5F2EB` | 15.8 | 11.9 | 10.3 |
| light | dawn | ivory | `#4A5660` | `#D9B8A0` | `#4E7F7D` | `#3A6C6B` | `#2A5657` | `#E8C58A` | 6.7 | 7.3 | 6.5 |
| light | morning | ink | `#F5F2EB` | `#F5F2EB` | `#6FA59E` | `#478985` | `#2F6F6D` | `#C89B3C` | 14.2 | 5.2 | 4.7 |
| light | afternoon | ink | `#F5F2EB` | `#F0E4CE` | `#79AFA6` | `#4C908A` | `#2F6F6D` | `#C89B3C` | 14.2 | 5.2 | 4.7 |
| light | evening | ink | `#F0DFC2` | `#F5F2EB` | `#4F8580` | `#397370` | `#2B6260` | `#D95338` | 12.1 | 6.2 | 5.6 |
| light | dusk | ivory | `#2F3843` | `#9A6A5C` | `#35656A` | `#29545A` | `#20474B` | `#E8A96B` | 10.6 | 9.1 | 7.9 |
| dark | night | ivory | `#14191F` | `#1C232B` | `#2A4A50` | `#223E45` | `#1B333A` | `#F5F2EB` | 15.8 | 11.9 | 10.3 |
| dark | dawn | ivory | `#1C232B` | `#5C4A48` | `#2F5558` | `#274A4E` | `#1F3D42` | `#E8C58A` | 14.2 | 10.4 | 9.1 |
| dark | morning | ivory | `#1C232B` | `#2F4A4E` | `#34605F` | `#2A5152` | `#214345` | `#C89B3C` | 14.2 | 9.6 | 8.4 |
| dark | afternoon | ivory | `#1C232B` | `#3A5254` | `#376664` | `#2C5656` | `#224748` | `#C89B3C` | 14.2 | 9.1 | 7.9 |
| dark | evening | ivory | `#1C232B` | `#5A3F38` | `#2F5759` | `#274B4F` | `#1F3F43` | `#D95338` | 14.2 | 10.2 | 8.8 |
| dark | dusk | ivory | `#171D24` | `#4A3634` | `#2C5055` | `#24464B` | `#1D393E` | `#E8A96B` | 15.2 | 11.0 | 9.6 |

- **The date is on a flat colour.** The top colour is held down to the lower edge of the date; the gradient starts below it. The contrast of the table is therefore the one on screen, not an average.
- **The deep water is opaque at 95 %.** The mock-up lets the mascot show through at 90 %. At 95 % the worst case, ivory text over the ivory belly of the mascot, is still 4.7:1.
- **One word for the sky**, `ground`: dark wherever ivory is written on it. The mascot takes its slate edge from it, and the waves their edge: ink on a light ground, ivory at 55 % on a dark one, where ink melts into the night (looked at on the twelve rows).
- The dawn of the mock-up (`#2B3641` to `#C9A98F`) is kept in spirit; its horizon is never under a text.
- A test computes the last three columns for the twelve rows. These colours are those of a drawing, not of the theme (`app-shell`, « The theme follows the iOS appearance »); what is written uses the tokens ink and ivory.

The sun and the moon are plain round `View`s with two rings; their place is a function of the minute (`useNow('minute')`, read by the drawing only): `sunAt` keeps the arc of the mock-up, where the sun is on the horizon from 19:35 and the moon keeps its place, at 0.72 of the size of the sun. Neither goes behind the date: ivory is 3.6:1 at best on the sun of the dark theme and 1:1 on the moon, and in the mock-up the outer ring touches it in the afternoon. A few stars at night, dawn and dusk when the sky is dark.

### D2. Three waves from one drawing

One new source, `app/art/wave.svg` (640 × 60 points, a period of 200), gives three masks by `make art`: the water, its ink edge, its thin lines. The far, middle and front waves use the same three images, tinted (`tintColor`), at three heights, phases and speeds (19, 27 and 23 s for one period, the middle one the other way, as in the mock-up). 640 points cover 440, the widest iPhone that does not fold, plus one period. An iPhone that folds is 466 points wide closed and 669 open: beyond 440 the wave grows with the window, as the patterns do (`InkPattern`), and its period with it.

Each wave fills the frame it is given, water down to its bottom: the 60 points of the drawing alone would leave a gap between two waves further apart. The near one can therefore be the background of the panel of D4.

Decoded, the three masks take about 4 MB whatever the number of waves (640 × 60 points at 3 pixels a point, 4 bytes a pixel). They are never drawn again: they are only moved.

The image of the sleeping mascot was made for 250 points, less than the 268 of D4: it is now made for 268 like the two others.

The sky is `backgroundImage: linear-gradient(...)`, a style of React Native 0.88 (`react-native/Libraries/StyleSheet/StyleSheetTypes.js:772,894`); no image, no library.

### D3. What moves, and when it stops

- **Drift.** `driftOf` in `ui/motion/movements.ts`: one CSS animation of Reanimated, `translateX` over one period, linear, without end. One `useAmbient` for the whole scene says whether it plays; the same answer goes to the mascot (`moves`), which then follows nothing itself. The scene tells it when its waves have passed under the strip of D5 (`covered`), so nothing is measured. So the sea rests when another screen is shown, when the app leaves the foreground, once the scene is scrolled past, after one minute, and with reduced motion. At rest the animation is `paused` rather than removed, so the sea stops where it is without a jump. A paused loop is not ticked any more (`react-native-reanimated/Common/cpp/reanimated/CSS/core/CSSLoopAnimation.cpp:27,61-70,113`; `animationPlayState`, `src/css/types/animation.ts:80`).
- **Scroll.** Transforms on the UI thread, from the position of the screen: the mascot goes down by 0.62 of the distance and leans by 0.17° a point, 46° at most; the sun goes down by 0.34, the far sea by 0.2, the middle one by 0.1; the front wave and the texts follow the page. All read one value, `depth`, the distance from the top held between 0 and the end of the scene: further down it does not change any more, and Reanimated wakes nothing for a value that is the same (`valueSetter.ts`). The text does not fade: at half opacity it would no longer be readable.
- **What the movement uncovers.** The horizon goes on behind the far sea, which goes down. The mascot goes deeper than a scene whose text is short: the scene cuts what goes past its edges, and the block that a pull uncovers is beside it, not in it.
- **The mascot answers « J'ai terminé »**: the screen goes back to its top, and once it is there the mascot hops once (6 points, the curve `move`: the drawing has 6.6 points of air above the crest on the smallest iPhone, and the top of the scene cuts what goes past it). A finger on the page, or the page at rest anywhere else than at its top, takes the hop away: it never comes later. Never at the opening, never for an edition read elsewhere, never with reduced motion.
- **The blocks below** enter once when the scroll reaches them (`Reveal`, `app-motion` « What is further down enters once »): the sections of the edition, « Reprendre la lecture », the cards of « À lire » (D11), the forgotten item. Not the lines, one by one. The sections of the edition are three views deep in the page: `RevealColumn`, one view each, tells where it is, and a part is counted from the column of the page.

With reduced motion the scene is a still picture of the hour: no drift, no dive, no hop. The strip of D5 still turns, at once.

### D4. The scene is a page header, not a fixed frame

From top to bottom, in the normal flow of the page: the sky with the date, the far and middle waves, the mascot; the front wave; then a panel of near water holding the sentence, its second line and the button; the ink line ends it. The panel is as tall as its text, so nothing is ever cut, at any text size.

The date is laid in the flow, and the drawing begins under it: that is what holds the flat colour of D1, and keeps the sun away at any text size. The path of the sun starts one outer ring lower than the drawing, so at its highest the ring touches the date and never goes behind it; the waves behind and the sun shrink with the air. The mascot is beside the date, whose width stops before it, or under it: at the accessibility sizes, and asleep, when it is wider (32 points lower and smaller than awake).

Only the air above the water has a computed height, `sceneSizes(window, accessibility)`: 26 % of the height of the window, between 170 and 212 points, and 120 at the accessibility sizes. The mascot is that height plus 56 points (268 at most, the height its image is made for), its tail behind the front wave.

The heights of the last column were measured on the rendered screen laid out by a browser engine, with the review of the night and its proposals (a first estimate said 430 and 500):

| | Air under the bar | Mascot | Scene, bar included |
| --- | --- | --- | --- |
| 375 × 667 | 173 | 229 | 464, 70 % of the screen |
| 402 × 874 | 212 | 268 | 548, 63 % |
| 375 × 667, accessibility | 120 | 176 | as tall as its text |

So the sync line and the title of the first block are on the first screen even on the smallest iPhone, at the standard text size (to be checked on a device, « To check on a device »).

The scene goes to the edges of the screen by negative margins, as `FicheCover` does, and under the bar. The automatic insets of `Screen` are kept: `ScrollToTop` and « go back to the top » keep working as they are. A block of the colour of the sky, above the scene, fills what a pull uncovers.

### D5. The sea stays at the top

Under the native bar there is one thing at every scroll: a strip, over the page. First it is the top of the sky, and the scene dives under it; then it turns to the near water, ended by the ink line, and the news slide under its drawn edge.

- It is a view **over** the scroll view, not a sticky header, always mounted. At rest nobody sees it: the scene has that very colour there, held down to under the date (D1).
- **Why there from the start** (corrected after review): as first written, the strip came by its opacity as the page was scrolled. Before it was whole, the clock and the icons were on the horizon, the sun and the waves, at 1.66:1 at dawn, 2.28:1 in the evening and 2.73:1 by day in the light theme, and a finger can stop anywhere. The property is now: **wherever the page rests, at the six hours and in both themes, the clock and the icons are at 4.5:1 at least on what is under them.** They are only ever on the top of the sky or on the near water, whose contrasts `moments.test.ts` holds.
- **The sky fades out over the last 12 points of the bar**, so that no hard line cuts the waves. Inside the bar, under its icons, and not below it: the date is written right under the bar, and a fade there would be on it at rest.
- **It turns once the last of the waves has passed under the bar** (`passageOf`): all the page shows below it is then water, of the same colour. The turn is a movement of its own, `turn`, 200 ms, opacity only (`ui/motion/useTurn`), started by a threshold and not tied to the scroll: no place of the page is halfway. Back up, it turns 8 points further, so that a finger that trembles at the border does not make it flicker. The title, the icons, their glass and the status bar turn at the same threshold. At once with reduced motion.
- **Its ink line comes later, in one frame, where the line of the scene is** at that very point: same colour, same drawing, so there is no jump to hide. It is inside what turns: thrown past the whole scene, the page never shows the line before its water.
- Its lower edge needs the reverse mask of `InkLine` (water above the line, nothing below): a fourth image, `ink-line-above`, from the same source.
- The native bar is transparent for this screen: `headerTransparent: true` (`expo-router/build/react-navigation/native-stack/types.d.ts:278`), `headerLargeTitleEnabled: false` (`:223`), `scrollEdgeEffects: { top: 'hidden' }` (`:804`, iOS 26 and later) so that iOS lays no blur of its own over it.
- The title stays « Aujourd'hui » at all times and only its colour changes: transparent over the scene, ivory over the strip (`headerTitleStyle.color`, `useHeaderConfigProps.js:188,357`, then `RNSScreenStackHeaderConfig.mm:460`). An empty title, as in the fiche, would leave the back button of the next screen without its « Aujourd'hui » (`RNSScreenStackHeaderConfig.mm:881` takes the title of the screen before).
- « Capturer » and « Réglages » stay native items (`headerIcon`), with one more parameter, their colour: the one written on the sky, then ivory. A tint over the glass of iOS 26 is to be checked on a device. The glass itself follows the sky by `headerUserInterfaceStyle`: white in the light theme, it would hide ivory icons at night. The types of expo-router say it does not change while the screen is shown; `RNSScreenStackHeaderConfig.mm:669` sets it at each update. At worst the glass is late by one visit when the moment changes.
- The status bar follows the same colour. The entries of React Native are merged in the order they were mounted, the last one wins (`react-native/Libraries/Components/StatusBar/StatusBar.js:140`): the root `<StatusBar style="auto" />` moves **before** the navigator in `src/app/_layout.tsx`, and the scene mounts its own while Aujourd'hui is seen: on top of its stack, in the tab shown, behind a sheet included, since the sky is still there. Leaving the screen gives the bar back to the theme. The page of an unknown link, over the tabs, mounts one too.

React is told twice only: when the bar turns to the water, and when it turns back. The bar changes its colours, and the scene rests: it is drawn again once then, and never by the scroll otherwise. The first thin lines of the swell still show below the bar for some 30 points; they stop where they are.

### D6. What the scene says: one thing, from what already exists

`sceneText.ts` (pure), first match:

1. **A review waits** (RG-70: at least one item analysed since the last one): « Revue de la nuit » in small, « J'ai rangé 22 éléments. » as the title, then « 1 catégorie et 1 type proposés » when there are some, and « Faire la revue ».
2. **An item is in progress** (RG-101): « Tu en étais à 42 % de « Spring Boot ». » and « Reprendre », which opens it (read « Reprendre, Spring Boot, en cours, 42 % »). Just opened, its share rounds to 0: « Tu as commencé « Spring Boot ». », without a share, in the label neither. A private item has its lock beside the sentence, as on a card; the button says it for VoiceOver.
3. **Otherwise** the date is the title, alone, without a button. So too while there is no copy yet.

**While the copy opens or has not answered**, nothing of this is known: the date is in the sky, and the panel keeps the room of the small title, a sentence of one line and its button, which are drawn but unseen and silent, so at the right height at any text size. A review that waits, the likely case of the morning, then moves nothing below it but the line of its proposals; with nothing to do, the date goes down to the water once.

In cases 1 and 2 the date is on the sky. The mock-up says « Cette nuit, j'ai rangé… »: left out, because the count goes back to the last review, which may be several nights ago. It also chooses the sentence by the hour; the app does not, or a review would be hidden from 11:00.

The first person is the mascot's, and the sentence is written by the app from counts, not by the AI. The title is whole at the accessibility sizes, four lines at most below them; its label is always whole.

`ReviewBlock` goes: the scene is the block « Revue de la nuit ». `blockLine` and `blockLabel` (`features/review/texts.ts`) are split into the sentence and the proposals.

### D7. Covers

Two drawings, and each says nothing of how it is touched:

- **Large**, `CoverCard`: the picture with the title written on it, then a foot. « Reprendre la lecture » (208 points of picture at least, title of 26) and **the first card of « À lire »** (160 points at least, title of 22, no line above it: the title of the block already says why it is there).
- **Beside**, `SmallCard`, what `ItemCard` draws today: the text, and a cover of 64 points at its right. **The four other cards of « À lire »**, without a change, and the forgotten item with its own words.

`CoverCard` gives its `ZoomLink` and its `Pressable` to `ResumeCard`, the only one that zooms, and draws only. It is simpler than a drawing for each card would have been: `ItemCard` keeps its swipe, its menu, its button, its border and its label, and only what is inside the button changes with `lead`. The foot of the large one is made of the two lines `ItemCard` already has, the path with the badges, then the kind, the site, the type and the minutes. So every information of `today` « A card tells what the item is » stays, in both.

- **The title is written on the picture**, in ivory and in the title font, over ink laid behind the text itself: it grows with the title, cut after three lines at the standard sizes as on every card (`today`, « A card is one accessible button ») and always whole in the label. Ivory over ink at 72 % on a white picture is 5.6:1; 66 % is the least that gives 4.5:1. The ink is at 72 % at least wherever a letter is, and fades only above the first line.
- **The foot is on the surface of the theme**: the icon and the whole path of the category, never cut; the kind, the site, the type, the minutes; the badges, the pin, the lock. Nothing to press in it: the buttons of « À lire » are under the card (D11).
- **At the accessibility sizes** there is no picture: title and path whole, as today.
- `ResumeCard` keeps its words (« encore ~7 min », 45 %) and its bar of progress. Its badges, pin and lock are under the path; its label says them only when they exist.
- **Only « Reprendre la lecture » opens by the zoom** (`ZoomLink`, iOS 18 and later, an ordinary push before). A card of « À lire » and the forgotten item open by an ordinary push: opening a fiche « À lire » makes it « En cours » (RG-75), so their card is gone, or shows another item, when the fiche closes, and the zoom would shrink the fiche into it.
- **A fiche opened by the zoom knows it** by a route parameter of its own (`opened=zoom`): pulling it down closes it, so its cover does not stretch, as from a card of the review. It has not the bar of the review. Its first screen does not arrive either (D8).

### D8. An item forgotten comes back up (RG-151)

No rule of `docs/metier.md` spoke of it. This one, **confirmed by Ghislain on 24 December 2026**, is written there under RG-101, word for word:

> - **RG-151** — **Élément oublié.** Tout en bas, Aujourd'hui montre chaque jour un élément oublié : un élément « À lire » qui a une fiche, capturé il y a plus de 30 jours, comptés en jours de l'iPhone, et que le bloc « À lire » ne montre pas déjà. L'iPhone le tire au sort dans sa copie, hors ligne aussi, sans IA : le même toute la journée, sauf si un élément entre dans le tirage ou en sort, et le même sur tous les iPhone de l'utilisateur. Dès qu'il n'est plus « À lire », ou qu'il monte dans le bloc, un autre prend sa place. Sans élément de ce genre, rien ne s'affiche (RG-100). *(Ajoutée le 24 décembre 2026 avec Ghislain. Précisée le même jour avec Ghislain : les jours de l'iPhone, et l'élément qui change dans la journée.)*

- **Drawn without storing anything**: of all the candidates, the one whose hash of its identifier and of the date of the phone is the lowest. Same day, same copy: same item, on every iPhone. An item that arrives or leaves changes the choice only when it is itself the lowest: the item shown stays while any other leaves, which « the n-th of the list » would not give. So it is the same all day, **unless an item enters the draw or leaves it**. During the day one enters when a newer one pushes it out of the five of « À lire », when it is marked « Non lu », when its fiche is received; the one shown leaves it when it is read, opened, deleted, or climbs into « À lire ». Nothing is stored to prevent it. The hash is `hashOf` of `ui/art/patternOf.ts`, moved to a module of its own, `ui/hashOf.ts`.
- **One read** in `queries.ts` (`forgottenItem`), the identifiers of the candidates only, then the item: `read_status = 'to_read'`, with a fiche, `created_ms` before the day of the phone minus 30 days, not one of the five of « À lire ». The index of the dates serves it, without a sort.
- **The 30 days are counted from midnight, not to the minute** (corrected while coding): an item that became old enough at noon could be the lowest, and take the place of the one of the morning; two iPhones opened at two hours would not agree. Its age alone lets no item in before the next day, as every date of the app counts in days of the phone.
- It shows « Remonté à la surface », its picture, its title, « Capturé il y a 2 mois, toujours à lire », its reading time, and what every card of Aujourd'hui tells (`today`, « A card tells what the item is », « A card tells where the item stands »): its path, its site, its type, its badges, its pin, its lock. It opens its fiche; it has neither swipe, button nor menu.
- **Opening it is enough to give its place**: the fiche becomes « En cours » (RG-75), so the item goes to « Reprendre la lecture » and another one is drawn. That is why it opens by an ordinary push and not by the zoom (D7).
- **Its fiche arrives as any first reading**: never read, opened by a push, its first screen comes in turn (`item-fiche`, « What a fiche opens on arrives once »).
- **`opened=zoom` skips that arrival**, as a card of the review does: the fiche already grows out of what was touched, and two movements at once are one too many. It can happen from « Reprendre la lecture », with a fiche opened then closed at 0 %. The parts further down still enter. One condition more in `FicheScreen`: `plays && Bar === undefined && !zoomed`.
- « Rien à lire » cannot be shown with it: a forgotten item means that « À lire » is full.
- **It shows nothing while the library is young**: it needs an item captured more than 30 days ago that « À lire » does not already show.

Left out: a memory of what was already shown (a table for a comfort), a choice by theme or by the AI (a cost, and a rule), « the oldest first » (the same item every day until it is read).

### D9. Where everything goes

| Today | After |
| --- | --- |
| Date | On the sky; the title of the scene when there is nothing to do |
| « Revue de la nuit », its counts | The scene, first |
| Sync line, in all its states | Right under the ink line, unchanged |
| « Budget du mois atteint » | Under the sync line, unchanged |
| « À envoyer » and its lines | Under the alert, unchanged |
| Empty copy, first sync, server unreachable (`CopyGate`) | Same place as « À envoyer », under it; the scene above is dated only |
| The notice of a whole copy made again (`ResyncNotice`) | Before the edition, unchanged |
| Edition: awaited, yesterday's, empty, gone, read, « J'ai terminé », « Moins de place », « Nouvelles suivies », « Matins précédents », « Régler ta veille » | The edition, same order, same words (D10) |
| « Reprendre la lecture » | A large cover under the edition; its shortcut in the scene when no review waits |
| « À lire », « Tout voir (n) » | Same column, same five, same order; the first card is a large cover |
| Swipes, long press, « Annuler » of « À lire » | Unchanged; two buttons under each card do what its swipes do (D11) |
| Reels, images, notes, links | Cards like the others: cover or pattern, icon of the kind, badges « En attente », « Échec », « À trier », pin, lock |
| « Rien à lire » | Same words, same conditions, under the edition |
| — | « Remonté à la surface », last |
| « Capturer », « Réglages » | The native bar, same place |
| Messages with « Annuler », alerts of the queue | Unchanged, above the tab bar |

Order of the page: scene, sync line, budget alert, « À envoyer », resync notice, edition, « Reprendre la lecture », « À lire » or « Rien à lire », forgotten item.

« À envoyer » was above the review; it is now under the scene that says the review. A capture that waits leaves by itself, while the review waits for the user.

### D10. The edition, flat on the page

- `EditionSection` and `FollowedSection` lose their card: the lines are on the page, separated by hairlines, the title of the section in `Title`. `SwipeRow` draws the background of its line in the colour of the page.
- `StoryRow`: the title goes to the title font (`body`, 22 points), on three lines. Instrument Serif has one weight, so « semibold » no longer tells what is unread: the vermilion dot and the colour of the title do, and the label still says « non lue » (RG-123: « son titre passe en gris »).
- **The first event shown of « Actualités » leads**: a band twice and a half as wide as tall with the ink pattern of the event, then its title in `subheading` (26 points). An edition has no picture, and none is asked for: the pattern is drawn from the identifier of the event, or from its place when an older server gives none. It is of ink in both themes, its curves in ivory, so that it does not repeat the sea. The band says nothing and is hidden from VoiceOver. Not at the accessibility sizes. If the event is dismissed, the next one leads.
- Everything else stays: overlines, initials of the media, « Gardée », « Suivie », chevron, folding, dismissed and close lines, gestures, focus of VoiceOver. A previous morning is drawn the same, by the same components.

RG-122 says that the review « tient sur une ligne » above the edition and that the edition is a « liste groupée ». Written in `docs/metier.md`, a precision that follows the mock-up approved, **confirmed by Ghislain on 24 December 2026**: « Aujourd'hui montre l'édition du jour sous la scène du haut de l'écran, qui dit la revue de la nuit quand elle attend, et au-dessus des lectures » in place of « … sous la revue de la nuit, qui tient sur une ligne, et au-dessus des lectures », and « Elle se parcourt en liste » in place of « Elle se parcourt en liste groupée ».

### D11. « À lire » stays a column: the swipe, and two buttons that do the same

Decided by Ghislain on 24 December 2026, in place of the row of the mock-up: « On peut pas avoir les gestes de glisser gauche ou droite, avec les boutons en dessous qui font les mêmes actions ? (personnalisables dans les paramètres) ». One setting, two ways to do it.

- **The column.** The five cards one under the other, as today. **The first is large, the four others are the cards of today** (D7), as the first event leads « Actualités ». No sideways row. At the accessibility sizes, the five have the shape of today, without a picture.
- **Its height**: some 1 000 points, a little more than a screen (997 at 402 points wide, 1 013 at 375: measured on the rendered block, laid out by a browser engine at the default text size), against some 700 today (an estimate). The title of the block takes 56, the large card 232, the others 109 to 125 each, the buttons 44 under each card, 12 between two. The buttons alone take 220 of them; a setting with « Aucune » on both sides gives those back, and the cards are then as far apart as today.
- **The swipe does not change**: same engine, same third, same colours and words, same requirements of `item-gestures`.
- **Two buttons under each card**, large or not, for the two sides of the setting. The first, on the leading side, does what the swipe to the right does, since that swipe uncovers the leading side; the second does what the swipe to the left does. A side set to « Aucune » has neither swipe nor button; with both, there is no row of buttons. The same action may be on both sides: a button is known by its side, never by its action.
- **What they look like**: the quiet foot of the card, which stays the object. Framed as a `Button` (first drawn so), ten of them weighed more than the cards, and the block read as fifteen boxes. So the icon and the word are written on the page, without surface nor border (`CardButtons`): the icon in `textMuted`, the word in `text`, `callout`, semibold; pressed, a `soft` fill with the radius of a button, and the give of `Pressable`. They are those the swipe shows (`actionFor`): « Lu », « Épingler », « Ne plus épingler », « Annoter », « Corriger ». One exception: on a pinned item, the pin is filled, in the accent colour, so that the state is seen; the swipe keeps the pin struck out, which says what it does.
- **Their place**: side by side from the leading edge, the first icon under the text of the card (its inner margin: 16 points on the large one, 12 on the others), each as wide as its icon, its word and that margin, never stretched. 44 points high at least, no limit of lines; the row wraps, so the second passes under the first when both do not fit. No space between the card and its row, whose 44 points already give the air, and 12 before the next card, so that nobody wonders whose they are.
- **Where they are**: after `SwipeRow`, not in it. `SwipeRow` and `useSwipe` are not touched, the card alone slides, and nothing shows between a card and its buttons while it moves. Nor are they in the link of the card (`ContextMenu`): **a button can never open the item**, and a long press on it opens no menu.
- **What they do**: `done(action)` of `ItemCard`, the function the swipe and the menu already call. Same write, same message with « Annuler », same departure from the block, same move of the focus. Marked read by its button, a card leaves as from the menu, without sliding.

**A button and a drag.** The buttons do not swipe: a finger put on one either presses it or scrolls the page. While a card is dragged, a second finger on a button, of that card or of another, does nothing. The card holds the touch and never gives it back (`useSwipe`, `onResponderTerminationRequest`), and React Native then asks only what is around both the card and the button, never the button itself (`react-native/Libraries/Renderer/implementations/ReactFabric-prod.js:811-840`). No code is needed for it, and jest cannot show it: it is on the list to check on a device.

**When the first card leaves** (« Lu », by its button, its swipe, its menu or VoiceOver), the next one takes its place and becomes large **in one drawing**, when the copy is read again:

- One change, at the moment the user acts. To wait for the message with « Annuler » to go would move the page a second time, 5 seconds later, under a finger busy elsewhere.
- Nothing above moves. The large card keeps its height from one item to the next, since 160 points hold three lines of title at the default text size; its buttons stay where they were, unless the path of a category takes one line more. What follows goes up by one small card, not by a large one.
- The title, the foot and the buttons are there at once. **Only the picture fades in**, by its opacity, in 160 ms (`fade`), under the ink that carries the title, which is readable from the first frame. It is the image of its small cover, at the same address, so already in the cache of the system. With reduced motion, it is there at once. No height is ever animated (`movements`: `transform` and `opacity` only).
- « Annuler » is the same the other way: the card that comes back leads, at once, and the other one is small again. An item that a sync brings leads the same way.
- **The card is not made again**: same `ItemCard`, same key, `lead` for the first of `ReadingBlock`. Its swipe, its `round` and the focus of VoiceOver are kept. A card that was not first when it was made, and becomes so, is the one whose picture fades.

**A second touch.** A button invites a double touch, which a swipe does not, and the card that comes brings its buttons right under the finger: « Lu » touched twice would read two items, « Épingler » would pin then unpin, « Annoter » would open two sheets. One guard for all: **once a button is pressed, the block takes no touch for 400 ms**, longer than a double touch and shorter than two wanted ones. `ReadingBlock` holds it, `pointerEvents="none"` on its own view: a touch then goes to what is behind (`react-native/React/Fabric/Mounting/ComponentViews/View/RCTViewComponentView.mm:833-839`), so the screen still scrolls. That view has `collapsable={false}`, or iOS would make it and take it away each time (`react-native/ReactCommon/react/renderer/components/view/ViewShadowNode.cpp:44-46`). **The « Annuler » of its message waits as long**: it comes just above the tab bar, so sometimes under the finger, and the second touch would undo the first. `ui/Toast` takes `undoAfter` for it, which `CardButtons` alone gives, through `done` and `run` (the same `REST_MS`); the message takes the touch meanwhile and does nothing. Neither a swipe, the menu nor VoiceOver starts any of this, and their « Annuler » answers at once.

**VoiceOver: the card stays the only element.** Its four actions already are custom actions of the card, whatever the setting. Two buttons more would say two of them again, and make fifteen stops of five items. So the row of buttons is hidden from VoiceOver (`accessibilityElementsHidden`), and the card says and offers what it does today. Voice Control and Switch Control should reach the custom actions of the card too (unverified, to check on a device). In the tests, a button is found with `includeHiddenElements`.

**Réglages** keeps its two rows, « Glisser vers la droite » and « Glisser vers la gauche ». Its note becomes: « Les boutons sous chaque carte font les mêmes actions. Vaut pour tes iPhone. Toutes les actions restent dans l'appui long et dans la fiche. » The server keeps `right` and `left`: no contract, no migration.

**For the entrances (D3, group 4)**: the block is taller than the screen, and a part taller than the visible area never enters (`app-motion`, `Reveal`). The part is therefore a card with its buttons, in a `RevealColumn`, not the whole block; the key of the item is on the part.

RG-137 is completed in `docs/metier.md`, one sentence more and nothing else changed: « Sous chaque élément, deux boutons font les mêmes actions : le premier celle du glissé vers la droite, le second celle du glissé vers la gauche ; un côté réglé sur « aucune » n'a pas de bouton. »

Left out: five large covers (two screens before the forgotten item); a row that slides sideways with buttons only (it loses the swipe Ghislain keeps); buttons inside the card that slides (the colour of the swipe would show between the card and its buttons, and `SwipeRow` would change for the edition too); a setting of their own for the buttons.

### D12. Accessibility

- **Order of VoiceOver**: « Aujourd'hui » (title of the bar), « Capturer », « Réglages », the date, the sentence (a header), the button, then the page. Sea, sky, sun and mascot are not elements. The button says the whole sense alone: « Faire la revue, 6 éléments rangés, 1 catégorie et 1 type proposés ».
- **Text sizes**: the panel of the scene grows; at the accessibility sizes the air is lower, the covers lose their picture, the two buttons of a card pass one under the other.
- **Contrast**: computed (D1, D7), not judged by eye.
- **Nothing by colour or movement alone**: unread is a dot and « non lue »; the hour says nothing the date does not.
- **One element for an item of « À lire »**: the card, with its four custom actions; its buttons are hidden from VoiceOver (D11).
- Targets of 44 points at least; reduced motion in D3.

## Tests

- Pure tables: `moments.ts` (borders of the six moments, contrasts), `sceneText.ts`, `sceneSizes.ts`, `forgottenItem` on a real SQLite copy.
- Bricks with the real engine of Reanimated (`docs/dev/testing.md`, « Mouvement » and « Mouvement qui dure »): `Wave`, the dive, the strip.
- Screens through the real routes (`renderApp`), the clock injected. The existing tests of `features/today` keep their names where the scenario is unchanged.
- « The scroll draws nothing again » counts the renders of the drawing during a scroll.

## Slices

Each is a PR that can be read and shipped alone, `make check` green.

| | Slice | Needs | Can go beside |
| --- | --- | --- | --- |
| 2 | Drawings and colours: waves, moments, edge of the mascot | 1 | 5 |
| 3 | The scene on Aujourd'hui, still: words, bar, order of the page | 2 | 5 |
| 4 | It moves: drift, dive, strip, hop, entrances | 3 | 5, 7 |
| 5 | The edition, flat | 1 | 2, 3, 4, 6, 7 |
| 6 | Covers: « Reprendre la lecture », then « À lire » with its buttons | 3 | 4, 5 |
| 7 | The forgotten item | 6.2 (the card) | 4, 5 |

In common between slices that go together: a few lines of `TodayScreen.tsx`, `docs/spec-v1.md`, `docs/dev/conventions-app.md`.

## Vocabulary

To write in `docs/glossary.md` with the slice that brings each:

- **Scène d'Aujourd'hui** (`TodayScene`): « Le haut d'Aujourd'hui : la mer, le ciel et la mascotte selon l'heure, avec la date et une seule chose à faire. »
- **Moment** (`Moment`: `night`, `dawn`, `morning`, `afternoon`, `evening`, `dusk`): « L'une des six parties de la journée dont la scène prend les couleurs, à l'heure du téléphone. Purement visuel. »
- **Élément oublié** (`ForgottenBlock`, `forgottenItem`): RG-151. On screen: « Remonté à la surface ».
- **Revue de la nuit** (bloc) is rewritten: it is what the scene says first.
- The mock-up says « Gardé il y a un an ». « Garder » is for a news item in the glossary; an item is **captured**: « Capturé il y a un an ».

## Risks

- **The scene pushes the news down**, by some 300 points compared with today (an estimate). It is the point of the mock-up; the height is bounded (D4) and the strip gives the screen back after one scroll. Daily use will say whether 26 % is too much: one number to change.
- **Glass of iOS 26** over a transparent bar: the tint of the two buttons, the blur of the edge. If iOS lays its own colours, the buttons stay readable by the glass itself; to be seen on a device.
- **Fluidity**: some ten views moved by transforms, three images shared. To be checked on the oldest iPhone in use, not on the simulator.
- **`art-direction` is not merged**: names of components or texts of requirements may still move. Task 1.1.
- **Many existing tests** look for « 6 éléments rangés · … », a date in a caption. They change with the words, not with the behaviour.
- **« À lire » is longer**: some 1 000 points against some 700 today (D11), and the forgotten item is under it. Most of it is the buttons, which a setting takes away.
- **A review never done hides « Reprendre » from the scene**, not from the page: the large cover is still there.

## To check on a device

**Looked at on 24 December 2026**, on the simulator of an iPhone 18 Pro, in the light and the dark theme: the dive and the turn of the bar (no flash of the two buttons; the clock ends its turn some 200 ms after the bar), the return to the top and the hop, the zoom both ways, the two buttons and « Annuler », the forgotten item, the largest standard and accessibility text sizes. Found there: VoiceOver said « lien » for a card, corrected. **Left to daily use**: the smoothness at 120 images a second, the six moments on their hour, an iPhone of 375 points, Voice Control, a second finger during a drag.

Once, grouped, at the end of slice 7, on the simulator (iPhone 18 Pro, then an iPhone of 375 points), light and dark; then by daily use:

1. The two buttons of the bar and the status bar, readable at night in the light theme, and after the strip has come.
2. The strip that turns from the sky to the water, slow and fast, with the title, the icons and the clock at the same moment; the fade over the waves; a pull below the top; the dive at 120 images a second; whether iOS draws the two buttons anew, with a flash, when the bar changes its colours.
3. Heights of D4 at 375 × 667, at the standard size and at the largest.
4. Back button « Aujourd'hui » on the screens pushed from it.
5. « À lire »: a vertical scroll that starts on a card or on a button; the swipe and the long press; a second finger on a button while a card is dragged, which must do nothing; « Lu » touched twice; the next card that becomes large, its buttons at the same place, by the button and by the swipe; the actions of a card by Voice Control.
6. The six moments, by changing the clock of the simulator.
7. The page under the eyes when one comes back from a fiche that fits on the screen, opened from « À lire » or from « Remonté à la surface »: it is « Lu » at once, so « Reprendre la lecture » may go, another item takes its place, and everything under it climbs.

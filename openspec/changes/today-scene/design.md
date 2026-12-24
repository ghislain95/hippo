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

`app/` only: `features/today` (most of it, with a new `features/today/scene/`), `features/edition` (`EditionView`, `EditionSection`, `FollowedSection`, `StoryRow`), `features/offline/queries.ts` (one read), `features/covers` (one place), `features/navigation/TabStack`, `features/settings` (labels, slice 6), `ui/art` (`Mascot`, one more edge of the ink line), `ui/motion/movements.ts`, `ui/dates.ts`, `app/art/` and its images, `src/app/_layout.tsx` (order of the status bar). No Go package.

**No OpenAPI operation nor schema changed, no `make generate`, no migration of the server nor of the copy, no prompt nor fiche schema.** RG-90, RG-12 and RG-81 are on no path touched: no request is added, nothing is sent, the copy holds one user. The existing test of a private item in « À lire » follows the action to its button (« A private item marked read by its button sends only its reading write », `item-gestures`).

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
- The dawn of the mock-up (`#2B3641` to `#C9A98F`) is kept in spirit; its horizon is never under a text.
- A test computes the last three columns for the twelve rows. These colours are those of a drawing, not of the theme (`app-shell`, « The theme follows the iOS appearance »); what is written uses the tokens ink and ivory.

The sun and the moon are plain round `View`s with two rings; their place is a function of the minute (`useNow('minute')`, read by the drawing only). A few stars at night, dawn and dusk when the sky is dark.

### D2. Three waves from one drawing

One new source, `app/art/wave.svg` (640 × 60 points, a period of 200), gives three masks by `make art`: the water, its ink edge, its thin lines. The far, middle and front waves use the same three images, tinted (`tintColor`), at three heights, phases and speeds (19, 27 and 23 s for one period). 640 points cover the widest iPhone (440) plus one period.

Decoded, the three masks take about 4 MB whatever the number of waves (640 × 60 points at 3 pixels a point, 4 bytes a pixel). They are never drawn again: they are only moved.

The sky is `backgroundImage: linear-gradient(...)`, a style of React Native 0.88 (`react-native/Libraries/StyleSheet/StyleSheetTypes.js:772,894`); no image, no library.

### D3. What moves, and when it stops

- **Drift.** `driftOf` in `ui/motion/movements.ts`: one CSS animation of Reanimated, `translateX` over one period, linear, without end. One `useAmbient` for the whole scene says whether it plays; the same answer goes to the mascot. So the sea rests when another screen is shown, when the app leaves the foreground, once the scene is scrolled past, after one minute, and with reduced motion. At rest the animation is `paused` rather than removed, so the sea stops where it is without a jump. A paused loop is not ticked any more (`react-native-reanimated/Common/cpp/reanimated/CSS/core/CSSLoopAnimation.cpp:27,61-70,113`; `animationPlayState`, `src/css/types/animation.ts:80`).
- **Scroll.** Transforms on the UI thread, from the position of the screen: the mascot goes down by 0.62 of the distance and leans by 0.17° a point, 46° at most; the sun goes down by 0.34, the far sea by 0.2, the middle one by 0.1; the front wave and the texts follow the page. Every one is clamped at the height of the scene, so nothing is computed further down. The text does not fade: at half opacity it would no longer be readable.
- **The mascot answers « J'ai terminé »**: the screen goes back to its top, and it hops once (12 points, the curve `move`). Never at the opening, never for an edition read elsewhere, never with reduced motion.
- **The blocks below** enter once when the scroll reaches them (`Reveal`, `app-motion` « What is further down enters once »): the sections of the edition, « Reprendre la lecture », « À lire », the forgotten item. Not the lines, one by one.

With reduced motion the scene is a still picture of the hour: no drift, no dive, no hop. The bar of D5 still comes, at once.

### D4. The scene is a page header, not a fixed frame

From top to bottom, in the normal flow of the page: the sky with the date, the far and middle waves, the mascot; the front wave; then a panel of near water holding the sentence, its second line and the button; the ink line ends it. The panel is as tall as its text, so nothing is ever cut, at any text size.

Only the air above the water has a computed height, `sceneSizes(window, accessibility)`: 26 % of the height of the window, between 170 and 212 points, and 120 at the accessibility sizes. The mascot is that height plus 56 points (268 at most, the height its image is made for), its tail behind the front wave.

| | Air under the bar | Mascot | Scene, bar included, two lines of title |
| --- | --- | --- | --- |
| 375 × 667 | 173 | 229 | about 430, 64 % of the screen |
| 393 × 852 | 212 | 268 | about 500, 59 % |
| 375 × 667, accessibility | 120 | 176 | as tall as its text |

So the sync line and the first block are on the first screen even on the smallest iPhone (figures to be checked on a device, « To check on a device »).

The scene goes to the edges of the screen by negative margins, as `FicheCover` does, and under the bar. The automatic insets of `Screen` are kept: `ScrollToTop` and « go back to the top » keep working as they are. A block of the colour of the sky, above the scene, fills what a pull uncovers.

### D5. The sea stays at the top

Once the end of the scene passes under the bar, a strip of near water, ended by the ink line, stays at the top, and the news slide under its drawn edge.

- It is a view **over** the scroll view, not a sticky header: always mounted, its opacity goes from 0 to 1 when the position passes the end of the scene, on the UI thread. Same colour and same edge as the end of the scene at that very point, so there is no jump to hide.
- Its lower edge needs the reverse mask of `InkLine` (water above the line, nothing below): a fourth image, `ink-line-above`, from the same source.
- The native bar is transparent for this screen: `headerTransparent: true` (`expo-router/build/react-navigation/native-stack/types.d.ts:278`), `headerLargeTitleEnabled: false` (`:223`), `scrollEdgeEffects: { top: 'hidden' }` (`:804`, iOS 26 and later) so that iOS lays no blur of its own over it.
- The title stays « Aujourd'hui » at all times and only its colour changes: transparent over the scene, ivory over the strip (`headerTitleStyle.color`, `useHeaderConfigProps.js:188,357`, then `RNSScreenStackHeaderConfig.mm:460`). An empty title, as in the fiche, would leave the back button of the next screen without its « Aujourd'hui » (`RNSScreenStackHeaderConfig.mm:881` takes the title of the screen before).
- « Capturer » and « Réglages » stay native items (`headerIcon`), with one more parameter, their colour: the one written on the sky, then ivory. A tint over the glass of iOS 26 is to be checked on a device.
- The status bar follows the same colour. The entries of React Native are merged in the order they were mounted, the last one wins (`react-native/Libraries/Components/StatusBar/StatusBar.js:140`): the root `<StatusBar style="auto" />` moves **before** the navigator in `src/app/_layout.tsx`, and the scene mounts its own while Aujourd'hui is focused. Leaving the screen gives the bar back to the theme.

React is told twice only: when the scene is passed, and when it comes back.

### D6. What the scene says: one thing, from what already exists

`sceneText.ts` (pure), first match:

1. **A review waits** (RG-70: at least one item analysed since the last one): « Revue de la nuit » in small, « J'ai rangé 22 éléments. » as the title, then « 1 catégorie et 1 type proposés » when there are some, and « Faire la revue ».
2. **An item is in progress** (RG-101): « Tu en étais à 42 % de « Spring Boot ». » and « Reprendre », which opens it.
3. **Otherwise** the date is the title, alone, without a button. So too while there is no copy yet.

In cases 1 and 2 the date is on the sky. The mock-up says « Cette nuit, j'ai rangé… »: left out, because the count goes back to the last review, which may be several nights ago. It also chooses the sentence by the hour; the app does not, or a review would be hidden from 11:00.

The first person is the mascot's, and the sentence is written by the app from counts, not by the AI. The title is whole at the accessibility sizes, four lines at most below them; its label is always whole.

`ReviewBlock` goes: the scene is the block « Revue de la nuit ». `blockLine` and `blockLabel` (`features/review/texts.ts`) are split into the sentence and the proposals.

### D7. Covers

`CoverCard` draws one item three ways: large (« Reprendre la lecture »), in the row of « À lire », and small (the forgotten item). It reuses what `ItemCard` knows (`cardLabel`, `categoryPath`, `metaParts`, `StandingBadges`, `CoverImage`), so every information of `today` « A card tells what the item is » stays.

- **The title is written on the picture**, in ivory and in the title font, over ink laid behind the text itself: it grows with the title. Ivory over ink at 72 % on a white picture is 5.6:1; 66 % is the least that gives 4.5:1. The ink is at 72 % at least wherever a letter is, and fades only above the first line.
- **The foot is on the surface of the theme**: the icon and the whole path of the category, never cut; the kind, the site, the type, the minutes; the badges, the pin, the lock. In the row, every foot is as tall as the tallest.
- **At the accessibility sizes** there is no picture and no row: the cards are one under the other, over the whole width, title and path whole, as today.
- `ResumeCard` keeps its words (« encore ~7 min », 45 %) and its bar of progress.
- The large and the small card open the fiche with `ZoomLink` (iOS 18 and later, an ordinary push before). In the row the card already carries the native menu; both together on one link are unverified, so the row keeps the ordinary push unless the check on a device says otherwise.

### D8. An item forgotten comes back up (RG-151)

No rule of `docs/metier.md` speaks of it. The simplest one, **decided alone, to be confirmed by Ghislain**, to write word for word under RG-101:

> - **RG-151** — **Élément oublié.** Tout en bas, Aujourd'hui montre chaque jour un élément oublié : un élément « À lire » qui a une fiche, capturé il y a plus de 30 jours, et que le bloc « À lire » ne montre pas déjà. L'iPhone le tire au sort dans sa copie, hors ligne aussi, sans IA : le même toute la journée, et le même sur tous les iPhone de l'utilisateur. Dès qu'il n'est plus « À lire », un autre prend sa place. Sans élément de ce genre, rien ne s'affiche (RG-100). *(Ajoutée le JJ décembre 2026 avec Ghislain.)*

- **Drawn without storing anything**: of all the candidates, the one whose hash of its identifier and of the date of the phone is the lowest. Same day, same copy: same item, on every iPhone. An item that arrives or leaves changes the choice only when it is itself the lowest. The hash is `hashOf` of `ui/art/patternOf.ts`, moved to a module of its own.
- **One read** in `queries.ts` (`forgottenItem`), the identifiers of the candidates only, then the item: `read_status = 'to_read'`, with a fiche, `created_ms` before now minus 30 days, not one of the five of « À lire ».
- It shows « Remonté à la surface », its picture, its title, « Capturé il y a 2 mois, toujours à lire », its reading time. It opens its fiche; it has neither button nor menu.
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
| « À lire », « Tout voir (n) » | A row of covers, same five, same order |
| Swipes, long press, « Annuler » of « À lire » | Two buttons, long press, « Annuler » (open question 1) |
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
- **The first event shown of « Actualités » leads**: a band twice and a half as wide as tall with the ink pattern of the event, then its title in `subheading` (26 points). An edition has no picture, and none is asked for: the pattern is drawn from the identifier of the event, or from its place when an older server gives none. The band says nothing and is hidden from VoiceOver. Not at the accessibility sizes. If the event is dismissed, the next one leads.
- Everything else stays: overlines, initials of the media, « Gardée », « Suivie », chevron, folding, dismissed and close lines, gestures, focus of VoiceOver. A previous morning is drawn the same, by the same components.

RG-122 says that the review « tient sur une ligne » above the edition and that the edition is a « liste groupée ». To write in `docs/metier.md`, a precision that follows the mock-up approved, **to be confirmed with the change**: « Aujourd'hui montre l'édition du jour sous la scène du haut de l'écran, qui dit la revue de la nuit quand elle attend, et au-dessus des lectures » in place of « … sous la revue de la nuit, qui tient sur une ligne, et au-dessus des lectures », and « Elle se parcourt en liste » in place of « Elle se parcourt en liste groupée ».

### D11. « À lire » slides, its two actions are buttons (open question 1)

A horizontal `ScrollView` that stops on each card (`snapToInterval`), cards 240 points wide at most, so that the next one always shows its edge; the neighbours are drawn at 95 %, by a transform that follows the drag.

RG-137 gives a sideways drag to the action of each side. Both cannot be on the same finger movement. **Recommended**: the two actions chosen in Réglages become two buttons of 44 points at the foot of the card, in the order of its sides: what a drag to the right did comes first. « Aucune » shows no button. `useItemActions` stays as it is: same writes, same messages, same « Annuler », same long press, same actions for VoiceOver. The server keeps `right` and `left`: no contract, no migration. In Réglages the rows read « Premier bouton » and « Second bouton », under the same section title.

If yes, RG-137 becomes, dated: « **Gestes sur un élément « À lire ».** Dans le bloc « À lire » d'Aujourd'hui (RG-100), chaque carte porte deux boutons, qui font l'action choisie pour chacun dans Réglages, parmi : lu ou non lu (RG-75), épingler ou ne plus épingler (RG-77), annoter (RG-78), corriger le type, la catégorie et les tags (RG-60), ou aucune : le bouton n'est alors pas montré. Au départ : lu, puis épingler. » The sentence on the third of the line goes; the rest of the rule stays word for word, « geste » reading « bouton ».

If no: the deltas of `item-gestures`, `edition-gestures` and `settings-screen` are dropped, with the words on the row in `today` (« À lire » shows the newest items ready to read) and its scenario « The cards of À lire slide sideways »; « À lire » stays a column, each card being a `CoverCard` inside `SwipeRow`; nothing else of this change moves.

### D12. Accessibility

- **Order of VoiceOver**: « Aujourd'hui » (title of the bar), « Capturer », « Réglages », the date, the sentence (a header), the button, then the page. Sea, sky, sun and mascot are not elements. The button says the whole sense alone: « Faire la revue, 6 éléments rangés, 1 catégorie et 1 type proposés ».
- **Text sizes**: the panel of the scene grows; at the accessibility sizes the air is lower, the covers lose their picture, the row becomes a column.
- **Contrast**: computed (D1, D7), not judged by eye.
- **Nothing by colour or movement alone**: unread is a dot and « non lue »; the hour says nothing the date does not.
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
| 6 | Covers: « Reprendre la lecture », then the row of « À lire » (its second half waits for question 1) | 3 | 4, 5 |
| 7 | The forgotten item | 6.2 (the card), RG-151 confirmed | 4, 5 |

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
- **Many existing tests** look for « 6 éléments rangés · … », a date in a caption, a card that swipes. They change with the words, not with the behaviour.
- **A review never done hides « Reprendre » from the scene**, not from the page: the large cover is still there.

## To check on a device

Once, grouped, at the end of slice 7, on the simulator (iPhone 18 Pro, then an iPhone of 375 points), light and dark; then by daily use:

1. The two buttons of the bar and the status bar, readable at night in the light theme, and after the strip has come.
2. The passage from the scene to the strip, slow and fast, and a pull below the top.
3. Heights of D4 at 375 × 667, at the standard size and at the largest.
4. Back button « Aujourd'hui » on the screens pushed from it.
5. The row of « À lire »: a vertical scroll that starts on a card; the long press.
6. The six moments, by changing the clock of the simulator.

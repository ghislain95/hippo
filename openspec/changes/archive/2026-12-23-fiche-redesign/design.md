# Design

## Base and numbers

Written on `item-covers`, on `main` since PR 124 (E10-04), to be implemented **after `secondary-categories` and `review-deck`**, and before `fiche-step-by-step` (E10-10), whose deltas start from the specs this change leaves. What is taken from their result:

- `secondary-categories`: the header (`FicheHeader`, `HeaderLine`), where touching the category opens « Ranger » and touching the type opens its sheet. **Filing is done there: this change does not touch it.**
- `review-deck`: `features/fiche/templates/outline.ts` (`outlineOf`), the `bar` of `FicheScreen` with its height counted in `insetBottom`, `ui/ZoomLink`. The table of contents is built on that same `outlineOf`, not on a second list.

None of the five requirements modified here is modified by a change in progress. Two of them (« Annotations are written from the fiche », « Opening a fiche to read starts its reading ») change no behaviour: they write down what PR 126 delivered without its delta, and their tests already exist. Before group 1: compare again, and `openspec validate fiche-redesign --strict` on the new base.

Numbers: **RG-149**, free on every branch on 22 December 2026, checked again just before the merge (RG-150 is the one of `fiche-step-by-step`). **RG-145** (« Origine de ce que montre une fiche ») is shared with `related-items` and `web-supplement`: whichever is merged first creates it, the others add their sentence. Story **E10-05**. No ADR: nothing here is hard to undo, and ADR-0051 already accepts the libraries.

## Context

- `FicheScreen` is one `ScrollView`: resume strip, image or cover, header, notices, template, « Lu ✓ », annotations, note, original, transcript, sources, cost. The template is measured as a whole (`onTemplateLayout`); its sections are not.
- `useReadingPosition.onScroll` calls `setMeasured` with a new object at every scroll event after a drag: `FicheScreen`, `FicheContent` and every template are drawn again up to 60 times a second. The strip « Reprendre » is in the content: when it leaves at the first scroll, the text jumps up by its height.
- `CookingMode` already is « Pas à pas » for a recipe: full screen, ingredients then steps, portions and ticks shared, the screen kept awake by `expo-keep-awake` (`~58.0.4`, already in `app/package.json`). **This change does not modify it**: it only opens it from a second button.
- `ui/motion` (ADR-0051) gives `Entrance`, `useParallax`, `movements`; no screen shares its scroll with a drawing yet.

## Goals / Non-Goals

Goals: the important first, everything there, one touch to any part, the origin of each thing in words, no loss of what the screen does today, nothing that moves under the eye. Non-goals: in proposal.md.

## Folders touched

`app/` only: `features/fiche` (most of it), `features/covers` (the cover of the fiche), `features/review` (its bar, and the card of a proposal), `features/offline` (what an address is the address of), `ui/motion` (four bricks), `ui/` (nothing new but the round button), the root layout and the route `contents/[id]`, `testing/`. **No OpenAPI operation nor schema changed, no migration, no version of the copy, no prompt nor fiche schema, no dependency.** RG-90, RG-12 and RG-81 are on no path touched: no request is added.

`graphify affected`: `useReadingPosition` and `FicheTemplate` reach `FicheScreen` and its route only; `SectionTitle` reaches the eight templates. `TrackedScrollView` reaches ten screens: it is **not** modified (D6).

## Decisions

### D1. The table of contents: one list, one button, one sheet

**The list** is `outlineOf(templateFor(fiche))`. Its `sections` become `{ key, title }[]` instead of `string[]`: a title is not an identity (two sections may be called « Installation »). `key` is stable inside one fiche: the field of the template (`pitfalls`), or its rank (`section:3`, `extra:0`). The card of the review only reads `sections.length`. The order of the list follows the new order of the templates (D2).

What is below the template comes from a second pure function, `belowOf(entry): { key, title }[]`: today `annotations`, then `note`. **A neighbour adds one line there (`BELOW`, in `contents.ts`) and one `Anchor` around its block**, see D3.

**From how many sections**: three titled sections of the template. With one or two, the eye finds them alone; the button would cost more than it gives. The essential and the parts below do not count. A fiche shown by the fallback has no titles, so no table.

**The button** is round, 52 points (an existing symbol, `list.bullet`, `subheading` size, `lg` around it, so that it grows with the text), at the bottom right, above the tab bar, always there: hiding it on scroll would hide the only way to know where one is. VoiceOver reads « Sommaire, 6 sections, lu à 42 % ». **The spiral ring of the mockup is left to E10-02**: the button already receives the percentage, the drawing will only have to use it. Until then the neutral trace is the thin progress bar, unchanged.

**The footer** (`FicheFooter`) is laid over the scroll view, as `StoryPager` is: at the right the button; at its left the bar of the review when the fiche comes from a card, else « Reprendre à N % » when offered; with both, « Reprendre » goes above. The height of the button is left free under the content once and for all. The button is a corner, not a band: it does not count in the reading measure, the bar of the review does (its own design, D7). At the accessibility sizes the bar of the review ends the content, as before: the button stays alone in its corner, « Reprendre » above it. Drawn after the whole fiche, the two are also actions of the title of the item for VoiceOver, each only while its button is there: on a view around the title, since a text of React Native 0.88 gives VoiceOver none of its actions (`RCTParagraphComponentAccessibilityProvider.mm`).

**The sheet** is the route `contents/[id]`, as the other sheets of the fiche (`formSheet`, detents 0.5 and 1, « OK »). It reads the copy itself and receives in its address the section being read and the percentage to come back to, never a title. It is opened by `position.openSheet()`: going there is not leaving. The choice comes back by a module-level emitter, as `savedPortions.ts` does, since a route has no result; the fiche acts at its next focus.

**What it marks**: « Tu es ici », in words, on the last title that reached the top. The mockup marks the titles already passed. Not kept: passing is not reading, and after a jump the mark would be false.

Alternatives left out: a native menu (`Stack.Toolbar.Menu`): no place for long titles nor for « Tu es ici ». A list in the page itself, at the head: it pushes the essential down and cannot be reached from the middle. The current section as the title of the native bar (mockup): the bar already gives the title of the item, a function of today that would be lost.

### D2. One frame, eight layouts

The frame, for every type: cover, header, origin (D4), notices, **essential, facts, main gesture, sections**, « Lu ✓ », found on the web, other fiches, « Noté par toi », « L'original », sources, cost.

Bricks (`features/fiche/templates/`): `Lead` replaces `LeadBox` (small accent title, text in `subheading` up to 240 characters, else `body`; no box); `Facts` keeps its two layouts, without a box around the rows, separated by hairlines; `Part`, `FicheSection`, `NumberedList`, `TextList`, `WarningList`, `CodeBlock` stay. Each template returns its sections as direct children of one column (`gap: xl`): one level, so that a place is one addition (D5). Boxes remain where the box is the meaning: code, a warning.

| Template | Today | Changes | Stays |
| --- | --- | --- | --- |
| `tech_article` | TL;DR in a box, versions, « Ce qui change », sections, « Pièges », « Liens » | TL;DR as `Lead`; « Pièges » drawn as warnings, as « Précautions » are | Order, badges, code, links |
| `tutorial` | « Objectif », « Prérequis », « Étapes », « Résultat attendu », « Dépannage », free sections | `Lead`; no main gesture until `fiche-step-by-step` | Order, numbers, code of each step, all unfolded |
| `generic`, **and any type he created** | Summary, sections, « Points clés » | Summary as `Lead`; « Points clés » right after it | Sections with their code. A created type gets the very same frame: header with its name, table of contents, origin |
| `tip` | « Astuce » in a box, « Étapes », « Matériel », « Précautions » | `Lead`; « Précautions », « Matériel », then « Étapes » | Numbers, warnings with their icon |
| `recipe` | Portions, times, « Ingrédients », courses, « Étapes » with « Pas à pas », « Conseils » | « Pas à pas » also as main gesture, under the times | Everything on portions, ticks, colours, shopping list. No total time: nobody wrote it |
| `place` | Facts, « Ouvrir dans Plans », « À faire », « Infos pratiques », « Meilleur moment », « Site » | « À faire » as `Lead`, then the facts, then « Ouvrir dans Plans » | All facts, the address selectable, the failure said under the button |
| `resource` | Facts, « C'est quoi », « Cas d'usage », « Quand l'utiliser », « Alternatives » | « C'est quoi » as `Lead`, then the facts | Link outside the app, notes of the alternatives |
| `note` | « L'idée » in a box, « Points clés », « Pistes » | `Lead` | The text of the note, whole, below |
| fallback | Every text and number in order | More air only | Everything: no table, no essential guessed |

**With one section or with fifteen**: spacing is the same, nothing is reserved for what is absent, nothing is folded. Reading width: the screen (393 points on the iPhone 18 Pro) less two margins of 16, about 45 to 50 characters a line in `body`, never less but for the column of the number, which goes above the text at the accessibility sizes (`useAccessibilityTextSize`).

### D3. Where the neighbours plug in

| Change | Its block | What it adds here |
| --- | --- | --- |
| `web-supplement` | « Trouvé sur le web », after « Lu ✓ » | `<Anchor id="web">` around the block; `web` first in `belowOf` when there is a supplement |
| `related-items` | « Dans tes autres fiches », after the web | `<Anchor id="related">`; `related` second in `belowOf` when a link is shown |
| `review-deck` | bar at the bottom | nothing: the footer already has its place |

If they are merged before this change, task 1.1 adds the two lines here, and the requirement « The table of contents lists what the fiche really shows » gets their two titles before « Mes annotations ». Their blocks carry their own origin in words (RG-145). They stay below the template, so they never move the text nor count in the reading.

### D4. Where each thing comes from

`originOf(item)`, pure, in `features/fiche/origin.ts`. It says what the AI really read, from fields the copy already holds:

| Item | « Écrit par l'IA d'après … » |
| --- | --- |
| note / image | « ta note » / « ton image » |
| reel or post, parts named by `sourcesText` | « le reel : légende, voix, écran » (« la publication Instagram : … » for `/p/`) |
| reel read (`full`), never listened to nor looked at | « la légende du reel » (« de la publication » for `/p/`, here and below) |
| reel, nothing read | « l'aperçu du reel » |
| YouTube video (`isYouTubeVideo`, the forms of `videoID` in `backend/internal/extraction/youtube.go`) | « la description de la vidéo »: the transcript is never read (RG-22, ADR-0037). A channel, a list or the home page is a page |
| link, `extraction_mode` `fallback` | « l'aperçu de la page » |
| link, `tech_article` fiche / any other | « l'article » / « la page » |

The site is not repeated: it is in the line of the header just above. For a link the line is a button that opens the original (`OpenOriginal`'s own opening and failure, shared). The capture note is sent to the AI as a hint (RG-03), but nothing tells whether it was used: it is not claimed. The line « Sources : … » at the end is unchanged, with its reasons.

« Écrit par l'IA » is about the text. « Son site refuse l'IA » (an item kept as a link, RG-125) is about the site, on an item that has no fiche: the two never meet, and a test checks it.

Below: « Noté par toi » above the annotations and the note, « L'original » above « Ouvrir l'original » and the transcript, whose sheet already says that a machine wrote it.

### D5. Going to a section

`Anchor` (`features/fiche/Anchor.tsx`) wraps each section and each part below. Its `onLayout` writes `{ y, height }` under its key in a ref of the screen (`useAnchors`): no React state, no `measureLayout`. In Fabric `onLayout` is sent again when the layout changes (`ReactCommon/react/renderer/components/view/YogaLayoutableShadowNode.cpp`, `affectedNodes`; `BaseViewEventEmitter.cpp:37`), so a change of text size updates the places. **Everything is mounted (D7), so everything is measured**; a long section is only a large number.

`offsetOf` (pure): `templateY + sectionY − barHeight − thinBar − sm`, kept between the top (`−barHeight`) and the end of the content (`contentHeight + insetBottom − height`). **The upper bound is ours to compute**: the fiche sets `scrollToOverflowEnabled`, and iOS then clamps nothing (`react-native` 0.88.2, `RCTScrollViewComponentView.mm`, `scrollTo:y:animated:`), so a short last section would leave a hole under it.

A line pressed: the sheet announces the key and closes; at its focus the fiche puts every section at rest (D6), scrolls (`animated: !reducedMotion`), then puts VoiceOver on the title (`focusLater`, `ui/useFocusWhen`). A key not measured yet waits in a ref and is served by its `onLayout`; a key that no longer exists is dropped.

**The reading (RG-75, RG-76)** must not be distorted: a jump to the last section would mark « Lu » a fiche never read. `useReadingPosition` gets a third state beside « not touched » and « dragged »: **away**, entered by a jump. While away, `onScroll` measures but changes nothing: neither percentage, nor position, nor « Lu ». It leaves this state when the position has moved, by the finger, by `min(viewport, span / 2)` points since the jump (`readsAgain`, pure). The position stops at the end of the template, so reading the annotations never counts. `current` keeps the last position read by hand: the timer and the leaving still record it.

« Revenir à N % » is that same last position, kept by the hook at the first jump and dropped once used, at another analysis, or with the screen. It scrolls by the code of « Reprendre » (`goBackTo`): on its way back, the state is **returning**, and the scroll events are not read until the fiche is there.

Alternatives left out: count at the first finger move after a jump, as today after any scroll by the app (one touch at the end marks « Lu »); record nothing at all until the user comes back (someone who jumps then reads five sections would lose his place).

### D6. What moves on scroll

| | Standard | Reduced motion | Largest texts | VoiceOver |
| --- | --- | --- | --- | --- |
| Cover pulled | grows from its lower edge | still | same as standard | same as standard |
| Cover scrolled | leaves by a quarter slower, in its frame | moves with the text | same | same |
| Title | goes to the native bar once the header is passed, as today | same | same | same |
| Header and origin, essential, facts at the opening | enter in turn (`Entrance`) | fade | same | same, readable at once |
| The same, in a fiche already read | there at once | same | same | same |
| A section below the fold, in a fiche never read | enters once when first seen | there at once | there at once when taller than the screen | there at once |
| A jump, « Reprendre », « Revenir » | animated scroll, every section at rest first | at once | same | same, then the focus on the title |

**Four bricks in `ui/motion`**, tokens of `movements`:

- `useFollowedScroll(viewRef, from)`: how far the screen is from its top, `from`, computed from the native event that `useScrollOffset(animatedRef, position)` reads, of Reanimated 4.7.1 (`react-native-reanimated/src/hook/useScrollOffset.native.ts`), on an `Animated.ScrollView` that keeps its JavaScript `onScroll`: the event is not consumed (`ReanimatedModuleProxy.cpp`, `handleRawEvent`: `handleEvent` always returns false). `TrackedScrollView` takes the `onScroll` for itself and is left as it is. The distance is zero until iOS tells a position, and is never negative before a finger takes the screen (`take`): `useHeaderHeight` first guesses the native bar some 15 points short, and the cover would be drawn stretched by as much while the fiche opens.
- `useStretch(position, height)`: `scale((height + pulled) / height)` with `transformOrigin: 'bottom'` on the frame; `useParallax` on the image inside, at rest when pulled, or the image would leave the lower edge of its frame. `transform` only: the layout never changes, so nothing below can move.
- `Entrance`, the one of `motion-foundation`, rewritten: **visible by default**. It is a CSS animation of Reanimated laid over the final style (`entranceOf`), not a value that React must bring from 0 to 1 once the page is drawn. A long fiche keeps JavaScript busy at its opening: with the first version, its text would have stayed hidden all that time. There is one brick for both its uses, this one and the last page of the review; `EntranceScope` says how they come (`entrance`).
- `RevealScope` / `Reveal`, `useReveals`: the entrance of a section. **Visible is the default state.** A section is hidden only when, at the opening, it was measured entirely below the screen, what shows through the glass of the bars at the bottom included, and is no taller than the visible area, the user has not scrolled yet, and neither reduced motion nor VoiceOver is on. It then plays when its top comes into view, on the UI thread; above 1 500 points a second (25 points in a frame at 60 images a second, 12.5 at 120) it is put at rest instead. `settle()` puts everything at rest and is called before any scroll by the app, when the app leaves the foreground, and when the fiche changes. A fiche already read gives `null` to `RevealScope`: its sections are plain views, which listen to no scroll. A fault of this brick can therefore show a section without its entrance, not hide it for good.

**If iOS tells Reanimated nothing of the scroll**, a hidden section would never know that it was reached. JavaScript is told on its own path: where the finger lets the fiche go (`onScrollEndDrag`) and where the momentum ends (`onMomentumScrollEnd`), the screen calls `stopped(distance)`. It is one write into one shared value a gesture, with no loop over the sections and nothing at each frame; each section that still waits compares it with its own place on the UI thread, and is at rest at once when it was passed. One that is entering no longer waits: it is not cut. What is left of the fault: a section stays empty until the finger lets go, or until the momentum ends. A press on the status bar tells neither of the two events, and needs none: what is hidden was wholly below the first screen, so nothing hidden shows at the top, and the next gesture catches up the rest.

**The values** (decided at the review of this group, 23 December 2026: 8 points in 240 ms were too discreet). What a first reading brings, first screen and sections, rises by 24 points in 400 ms, with the curve of the other entrances; the first screen, 60 ms apart. It is a setting of its own (`entrances.firstReading`, `movements.firstReading`): no other movement of the app changes, the last page of the review included (8 points, 240 ms, 40 ms apart). 400 ms is over the 300 ms that a movement of the interface keeps to, on purpose: it plays at the first opening of a fiche not read yet, and not again while the app runs (`openedFiches.ts`, beside the query client: nothing is written, so an unread fiche plays once more after the app was closed); it holds nothing, the text being there, scrolled and pressed all along; and its curve does 78 % of the way in the first 100 ms, the rest being a soft landing.

**Resuming in the middle: nothing moves under the eye.** « Reprendre » is over the content, so its leaving changes no layout; `settle()` comes before the scroll; a cover brought by a sync waits for the next opening (`useSteadyCover`, unchanged); web and links arrive below the template.

**The zoom of `review-deck`**: a fiche opened from a card is closed by pulling it down. Its cover does not stretch and its first screen does not enter: one gesture, one effect. Its sections further down do enter, on a scroll that does nothing else.

**A fiche already read plays nothing**: neither its first screen nor its sections. « Already read » is what « Reprendre » means by it, 1 % or more, or « Lu ». Decided once, when the item comes: the position recorded while reading changes nothing of it.

### D7. A fiche of 40,000 characters

- **Mounted**: everything, as today. No list that recycles: a recycled text cannot be selected across, is missing for VoiceOver, has no measured place, and changes the position of what follows.
- **Measured**: the template, plus one `onLayout` per section, into a ref.
- **Drawn again on scroll**: nothing of the fiche. The percentage leaves React state for a small store (`live.ts`, `useSyncExternalStore`), told only when the rounded percentage changes, read by three small components: the bar, the « Lu à N % » of the header, the button. Whether the title is in the native bar is in such a store too (`BarTitle`). `FicheContent` and `FicheTemplate` are memoised, on stable callbacks.
- **Animated**: the cover, and the few sections that come into view, by `transform` and `opacity`, on the UI thread. A section taller than the screen is never faded, which would make iOS compose it off screen.

The time of the first drawing of such a fiche is not measured (no simulator here). If the grouped look finds it slow: draw the first screen, then the rest in a transition. Not done in advance: it delays the measures on which « Reprendre » and the table of contents rest.

### D8. « Pas à pas » between the two changes

`CookingMode` stays as it is on `main`: ingredients, steps, ticks, portions, screen awake, each opening on the ingredients. What changes is around it: `RecipeTemplate` opens the same instance from two buttons, one state `cooking`, one `Modal`, so one tag keeps the screen awake. The scenario « Both buttons open the whole Pas à pas » drives it from one end to the other, and the present tests of `CookingMode.test.tsx` stay unchanged. The two requirements of `item-fiche` on « Pas à pas » are not touched here; `fiche-step-by-step` moves them.

## Left aside: would need the contract, the prompt or a schema

- A difficulty or a total time of a recipe.
- The figure strip of the mockup for types that hold no figure (« 3 chiffres clés »).
- What the extraction really read (PDF, video): D4 deduces it from the address. **A video read by oEmbed gave its title and its channel alone, no description**: nothing in the copy tells it from the others, so its fiche says « d'après la description de la vidéo » too. To say it, the item would have to carry the reason of its extraction.

## What happens to each function of today

Inventory, sections 12, 13 and 15, and « Facile à perdre » 9 to 14. Nothing is removed. Section 14 (« Pas à pas ») is untouched here; its table is in `fiche-step-by-step`.

| Function | Where | Fate |
| --- | --- | --- |
| Icon and path of the category, « À trier », « Aussi dans », title, « site · type · N min » and its choice of the type, pinned, private, tags | header | kept (`secondary-categories`) |
| Bar « Corriger » / « Bien rangé » of the review | laid over the bottom | kept (`review-deck`), « Sommaire » at its right |
| The copy being made, or unreadable | in place of the fiche | kept |
| « Hors ligne · N modifications en attente » | header | kept |
| Title in the native bar | D6 | kept |
| Image of an item, full screen, « Image disponible avec le réseau » | under the bar | kept, does not stretch |
| Cover | D6 | kept, now edge to edge |
| Four notices | under the origin line | kept |
| Every « no fiche » state, its reason, its buttons, « Analyse en cours… » | place of the template | kept |
| « Cet élément n'est plus dans ta bibliothèque. » | screen, and the new sheet | kept |
| Progress bar under the native bar | D1 | kept |
| « Reprendre à N % », ✕, first scroll, analysis | D1, D6 | **moved** from the content to over its bottom |
| « Lu ✓ » | under the template | kept |
| Annotations, « Modifier », « ＋ Ajouter une annotation » | under « Noté par toi » | kept, labelled |
| « Note de capture », « Texte de la note », whole and selectable | under « Noté par toi » | kept, labelled |
| « Ouvrir l'original » and its failure | under « L'original », and the line of the head | kept, and nearer (RG-45) |
| « Lire la transcription… », sources and reasons, cost | after the original | kept |
| Pin, menu « ⋯ » and its eight actions, refusals, « Suppression impossible… » | native bar | kept |
| Bold and code, code block, « Copier », selection, empty list, free sections, links | D2 | kept |
| Parts of each template | D2, table | kept; **moved**: « Points clés » (`generic`), « Précautions » and « Matériel » (`tip`), facts (`place`, `resource`) |
| Portions, « Revenir à », recalculated colours and their VoiceOver, ticks, groups, shopping list | recipe | kept |
| « Pas à pas » beside « Étapes » | D2, D8 | kept, and at the top |
| Everything inside « Pas à pas » (section 14) | D8 | unchanged, proved by a scenario |
| Fallback | D2 | kept |
| Sheets annotations, « Corriger », transcription | unchanged | kept |
| Easy to lose 9: nothing cut at the accessibility sizes | D2 | kept, tested on the eight examples |
| 10, 11: position on the fiche alone, every 5 s, « Reprendre » never marks read; a short fiche is read when left; a sheet is not leaving | D5 | kept; the new sheet is one of them |
| 12: ticks shared and forgotten | D8 | unchanged |
| 13: screen awake in the mode only | D8 | unchanged |
| 14: the fallback hides nothing | D2 | kept |

## Tests

- Each scenario is a jest test of the same name, on the real routes (`openFiche`, `layOutFiche`, `scrollFiche`), next to the screen it drives. Pure functions by table: `outlineOf`, `belowOf`, `originOf`, `offsetOf`, `readsAgain`.
- One test ties the list to the screen: on every example, the keys of the `Anchor`s drawn are the keys of `outlineOf`, in order. A template that adds a part without its line fails.
- `useScrollOffset` answers `{ value: 0 }` in the mock of Reanimated (`src/mock.ts:120`): the three bricks are tested alone, with `jest.unmock` and fake timers, as `ui/motion/scroll.test.tsx` does. In a screen test every section is visible, which is also the default of D6. Its `useAnimatedRef` gives a new object at each drawing (`src/mock.ts:68`): the fiche keeps its own `scrollRef` and hands the view to both, or the scroll commands of the existing tests are lost.
- « Scrolling redraws no section » counts the drawings of a probe put in the template by the test.
- Existing tests that change: `readingPosition.test.tsx` (the height of the offer is no longer subtracted), the order in the tests of `generic`, `tip`, `place`, `resource`.

## À vérifier sur l'appareil

Nothing below is seen by jest; none of it was checked while writing this.

1. The cover pulled: no gap under the bar, no blur, in light and dark; the thin progress bar over it. From a card of the review: pulling closes the fiche, and the cover stays still.
2. The footer: the button, « Reprendre », the bar of the review and a message with « Annuler », together, on the smallest iPhone supported and at the largest text size.
3. A jump to a short last section, to a very long one, from one end to the other of a long fiche.
4. Entrances: a slow scroll, a strong fling, a scroll back; no section seen empty.
5. A fiche of 40,000 characters: time to open, fluidity of the scroll (release build), selection of a paragraph.
6. The largest text size, on each of the eight types.
7. VoiceOver: the focus after a jump; the scroll with three fingers. Whether it sends `onScrollBeginDrag`, on which the reading measure already rests, is unverified.
8. Reduced motion, switched while a fiche is open.
9. The focus after a jump again: iOS gives its own focus back when a sheet closes, and may do so after ours.
10. The bar of the review with « Sommaire » at its right: the two buttons keep their labels whole on the smallest iPhone.
11. The sheet « Sommaire » at half height with fifteen sections, and « Tu es ici » below its fold.
12. VoiceOver on the title of the item: « Reprendre à N % » and « Sommaire » in its actions, and its text still selectable by touch.

13. The first screen of a fiche never read: whether its arrival is seen at all under the push of iOS (it is over in 520 ms), and no text flashing before it (the CSS animation is laid at the first drawing, by its code; not seen).
14. A section that enters: 24 points and 400 ms, noticed at a reading pace and not tiring by the fifth; the empty place it leaves above the tab bar just before. One setting (`entrances.firstReading`, `movements.firstReading`).
15. The cover at the opening, before any touch: not stretched, not shifted, at the right height under the bar.
16. The cover scrolled: 25 % slower, and nothing of its frame seen through the glass of the native bar.
17. A strong fling on a 120 Hz screen: sections there at once above 1 500 points a second, none half transparent.
18. The app left then opened again in the middle of a fiche, and a section reached after it: there.
19. « Énoncer l'écran » of iOS (two fingers down from the top) on a fiche never read: it is not VoiceOver, and React Native does not tell the app that it is on. It could skip a section that has not entered yet, which is at opacity 0. If it does, the entrance must keep some opacity, or go.
20. The native link itself, **once on the simulator before the merge**: that the scroll of iOS does reach Reanimated on the `Animated.ScrollView` of the fiche. A section starts to enter while the finger is still down; if it only appears when the finger lets go, the link is broken and only the safety net plays.

## Seen on the simulator (iPhone 18 Pro, iOS 27, 23 December 2026)

Development build, invented items, films cut into pictures. Seen right: 13 (the arrival shows under the push of iOS, and no text flashes before it), 15, 16 after the correction below, 20 (sections enter while the finger is still down); the cover pulled in light; the « Sommaire », and going to a section; the bar of the review with the fiche opened by the zoom; the fiche in dark; two fiches at `accessibility-extra-large`. Corrected:

- A band of the colour behind the cover showed above the picture, through the native bar, at the first points of a scroll. The colour now leaves with the picture.
- In the review (`review-deck`, already merged), the card of a proposal was only as high as its text: the text and the buttons of the next card showed under it. It now fills the deck, as the card of an item does, its buttons at its bottom.

Left as it was: at the largest text sizes a long word of the title is cut in two (« domestiqu-e »), since every size of the app grows by the same factor. To be looked at for the whole app with the text sizes of E10-02.

Everything else of the list above is still to be seen: 1 in dark and from a card of the review, 2, 3 from one end to the other, 4 and 17 (a strong fling, 120 Hz), 5, 6 on six of the eight types, 7, 9 and 12 (VoiceOver), 8 (reduced motion), 10, 11, 14 (at a reading pace), 18 and 19 (« Énoncer l'écran »). The two corrections above were not looked at again.

## Rules, exact text for docs/metier.md

> - **RG-149** — **Sommaire d'une fiche.** Une fiche de trois sections ou plus a un sommaire, ouvert par un bouton toujours visible en bas de la fiche. Il donne, dans l'ordre et en entier, le titre de chaque section que la fiche montre, puis ce qui est dessous (les annotations, la note), et dit où l'utilisateur se trouve. Toucher une ligne y mène. Aller à une section n'est pas la lire : ni la position gardée (RG-76) ni le statut de lecture (RG-75) ne changent. La lecture compte de nouveau, de là où elle est, quand l'utilisateur a fait défiler la fiche d'un écran, ou de la moitié si elle est courte. Le sommaire propose alors de revenir à l'endroit lu avant. *(Ajoutée le 22 décembre 2026.)*

`related-items` and `web-supplement` add their own block to the parenthesis of RG-149 when they bring it.

RG-145, added at its end, or creating the rule with this text if this change comes first (`docs/metier.md` holds this text alone here; the common part, with RG-144, comes with `related-items`):

> La fiche dit en tête que l'IA l'a écrite, et d'après quoi : l'article, la page, le reel et ce qui en a été lu, la description d'une vidéo (RG-22), la note ou l'image ; quand seul l'aperçu de la page a pu être lu (RG-23), elle le dit. Ce que l'utilisateur a écrit est à part, sous « Noté par toi », et l'original, avec ce qu'une machine en a tiré, sous « L'original ». Qui a écrit le texte ne dit rien de ce que le site accepte (RG-112, RG-125). *(Ajoutée le 22 décembre 2026.)*

## Vocabulary

- New, **Sommaire** (`contents`, `ContentsSheet`, route `contents/[id]`): the list of the sections of a fiche. In the code never « summary », which is a field of the generic fiche (« résumé »).
- New, **Origine d'une fiche** (`origin`, `originOf`): what the AI read to write it. Not **Sources** (`reel_sources`), the parts of a reel, nor a **source** of the watch.
- Changed, **Fiche (écran)**: the footer, the origin.
- « Section » alone means a section of a fiche here, and of the edition in the watch: the glossary says it at both.

## Decisions taken alone

To be told to Ghislain; each can be undone without touching the rest.

1. A table of contents from three sections; the parts below do not count.
2. No mark « déjà vu » in the table, against the mockup: it would say read what was only passed.
3. The title of the bar stays the one of the item, against the mockup, which shows the current section.
4. Going to a section is not reading, and it takes one screen of scrolling for the reading to count again (RG-149).
5. « Points clés » before the sections of an ordinary fiche; warnings and material before the steps of a tip. The Markdown export keeps its own order.
6. « Écrit par l'IA d'après la description de la vidéo » for YouTube, and « l'aperçu de la page » when the page could not be read: less pleasant than « la vidéo » or « l'article », and true.
7. The ring of the button left to E10-02.

Taken while coding (23 December 2026):

8. At the accessibility sizes, a number, a bullet and the icon of a warning go above their text, not the number alone. The circle of an ingredient stays beside its name: it is a control, shared with « Pas à pas ».
9. The button at the top of a recipe is « Pas à pas »; the one beside « Étapes » keeps its label « Suivre la recette pas à pas ».
10. « Noté par toi » is always there, above « ＋ Ajouter une annotation » when nothing is written. « L'original » is there only with a link to open or a text a machine read.
11. A YouTube channel, list or home page is « la page », or « l'aperçu de la page » when it could not be read. A reel of which nothing was read: « l'aperçu du reel ».
12. The fiche acts on a line only when it opened the sheet itself: the same item may be open in both tabs. The line carries the date of its analysis: the third section of another fiche is another section.
13. « Revenir » and « Reprendre » move the fiche by one same path (`goBackTo`): what it passes by is not read, and a finger that stops it on the way keeps the place, which the « Sommaire » then offers. Before, leaving a fiche while « Reprendre » was scrolling recorded the place it was passing by. Both are at once when iOS reduces motion.
14. The place to come back to is the last position read by hand, or the one of an item « En cours » not scrolled yet. A fiche already « Lu » and just opened has none.
15. After a jump to a last section shorter than the screen, « Tu es ici » is on an earlier title: it did not reach the top. This is what the requirement says; to be judged on the device.
16. The movements belong to the first reading. A fiche already read, even at 1 %, opens still, sections included.
17. The origin line arrives with the header; the portions of a recipe take the turn of the essential, which a recipe does not have.
18. The cover has no rounded corner any more: it touches both edges of the screen and the native bar. Its colour behind and its ratio (16:9 at the tallest) do not change. The image of an item stays in its margins, still.
19. Only the sections of the template enter. What is below it (« Noté par toi », « L'original ») is there at once: headings stand between these blocks, and would be left alone above an empty place.
20. Nothing is free any more for the progress bar at the top of the content: it covers 3 of the 16 points of air above the header, or the top of the cover.
21. A finger that stops « Reprendre » or « Revenir » on the way: the reading counts from there after a screen, as after a jump.
22. The net under the entrance of the sections catches up at the end of a gesture only. The press on the status bar has no handler of its own: nothing hidden can show at the top (D6).
23. The values of the first reading, 24 points in 400 ms, 60 ms apart: an opinion of the review; the arrival and the entrances were then seen on the simulator, not yet judged at a reading pace. One setting to change (`firstReading`).
24. A fiche opened once does not arrive again while the app runs, even left unread. This is remembered beside the query client and never written: after the app was closed, an unread fiche arrives once more. Another analysis is another fiche.

## Risks

- **Three changes write in `FicheScreen`** → this one starts after the two others, and D3 gives the exact line of the next two.
- **A section hidden by a fault of its entrance** → visible by default, `settle()` at every way out, no entrance with VoiceOver, « Reprendre », « Revenir », a jump, the background and another analysis; the brick can be removed alone (task 5.3).
- **The table and the page drift apart** → the test on every example.
- **The first drawing of a very long fiche** → unchanged by this change; measured at the grouped look, with a way out (D7).
- **Reading after a jump that never counts** (a last section shorter than a screen, read to its end): the fiche stays « En cours » → « Marquer comme lu » is in the menu, and the opposite fault, a fiche marked read by one touch, loses the place.

# Design

## Context

- `CorrectSheet.tsx` keeps a draft and writes each changed kind alone at « OK »; `FilingSheet.tsx` (with `ItemTypeSheet`) writes each touch at once through `useItemFiling.ts` and `useChoice.ts`, and says it once closed, with « Annuler ». Both draw `FilingTree`, `ContentTypeList`; the tags are `TagsSheet`.
- Management writes are online only, one at a time, bounded to 15 s, followed by one sync (`useClassificationWrites.ts:16`, `:51-81`). The writes of an item go through the queue (`offline/itemWrites.ts:43`, RG-102).
- In the review, `useDock.ts` places the row, `dock.ts:28` makes it with every root the review files in, zeros included; `useDeck.ts` passes a card once the fiche it was settled in is closed.
- Mock-up accepted on 25 December 2026: « Les cartes », the sheet « Ranger ailleurs ».

**Touched**: `app/src/features/classification/` (the sheet), `features/review/` (the card that leaves, the row), `features/fiche/` (`FicheHeader`, `FicheScreen`), `features/today/useItemActions.ts`, `app/src/app/` (`filing/[id].tsx`, `_layout.tsx`; `correct/[id].tsx` and `item-type/[id].tsx` go), `ui/motion/Slide.tsx`. **No change** to `api/openapi.yaml` (`createCategory`, `createContentType` and `updateItem` are used as they are), the code of the backend (one file of test cases is added there, D4), the schema of the copy, a prompt or a fiche schema; no migration; no dependency.

**What must hold**: no query is added, on the server or in the copy (`user_id`, RG-90). A creation sends a name, a place and a colour, never anything of the item (RG-12), and a test reads the body. Nothing here asks for an analysis (RG-81). Nothing logs: outcomes keep a status and a problem type only (`problems.ts:1`).

Conventions followed: conventions-app, « Routes et navigation » (sheets, keyboard, first child of a screen), « Écritures de gestion », « Écritures d'un élément », « Interface » (movement, bars at the bottom, flat sheets); testing, « Clavier », « Un écran entier avec le vrai moteur ».

Versions: React Native 0.88.2, react-native-screens 4.31.0, expo-router 58.1.2, Reanimated 4.7.1. Library paths are under `app/node_modules/`.

## Goals / Non-Goals

**Goals:** one sheet to learn; an item moved in two touches; what is missing created without leaving the review; nothing written by surprise.

**Non-Goals:** those of the proposal.

## Decisions

### D1 — One route, `/filing/<id>`, and gestures that keep their names

`filingHref(id, 'type')` opens it on the type. `/correct/<id>` and `/item-type/<id>` go: no notification, widget nor share extension holds them. « Corriger » stays the name of the gesture (Réglages stores `correct`), « Ranger » is the title of the sheet, as both are in the glossary. Every caller opens it with `router.navigate`: `ReviewItemRow` and `useItemActions` still `push`, which would stack two sheets on a double touch. « Annoter » goes through the same function of `useItemActions` and is opened the same way; its sheet does not change.

*Rejected*: keep `/correct` for the review with a parameter; two names for one screen.

### D2 — A draft, one button, two different writes

The draft of `CorrectSheet` is kept: `{ filing, contentType, tags }`, `carriedOver` when a category leaves the copy, `Promise.allSettled` over the kinds that changed, the sheet left open for what was not kept. The message of `useItemFiling` is kept too, said when the sheet is unmounted (it would be under it before), with the tags added. `useChoice`, and the guard against a change from elsewhere between two touches, are no longer needed: there is one write, right before the sheet closes.

| Order | What | Where it goes |
| --- | --- | --- |
| 1 | The category or the type is created | the server, at « Créer », answer awaited: its `201` gives the identifier or the key |
| 2 | It enters the draft | nowhere |
| 3 | The item is filed | the queue, at the button, with or without network |

**When the first works and not the second**:

- *« Annuler » after a creation*: the category stays, without any item. A message says so. No undo: deleting it would be a second write online, which can fail, and it is deleted from the shelves in one gesture (RG-74).
- *The iPhone cannot keep the filing*: the sheet stays open with its draft; the button again sends the filing only.
- *The network leaves after the creation*: the filing waits in the queue. Until the next sync the copy may lack the category, and the item then shows « À trier » (`offline/overlay.ts:43`). Rare: a sync follows each creation. Not worked around.
- *The category is removed elsewhere before the filing leaves the queue*: the server refuses, the filing is dropped and said once, as today (RG-102).

**When the first has no answer**: « Pas de réseau », the draft and the text kept. The category may exist: the sync that follows brings it, and the sheet then shows it first among what is found, to be touched; it is not chosen by itself. **Once a name was tried in a place, no place is chosen for the user any more** (`placesShown`, `tried`): the name being taken there, the first place left would be another one, and « Créer » pressed again, as the alert invites to, would make a second category elsewhere. « Créer » waits for a place to be touched. The same after a `409`. While the name is still free there, the place tried stays the one chosen; if the category exists and the copy lacks it, trying again answers `409 name-taken`, said under the field. No identical request is ever sent by itself.

*Rejected*: creating at the final button (two writes in one gesture, whose failure in the middle cannot be told in words); creating offline with a temporary identifier (an identifier to replace in every waiting write, against RG-102).

### D3 — What is touched does one thing

| Touch | Does |
| --- | --- |
| The name | puts the item there: it replaces the main category; exchanged with it if the item was already in |
| The box, at the left | adds or takes out another category |
| The arrow, at the end | unfolds, folds |

A new pure function in `filing.ts`:

```ts
/** The item goes there: in place of the main one, or exchanged with it when it was already in. */
export function moveTo(filing: Filing, id: number): Filing;
```

Today moving an item takes three touches (check, « En principale », uncheck). The mock-up has the first line only; the two others keep what Ghislain chose on 22 December (as many categories as wanted, a tree that unfolds). A new row, with three targets of 44 points, takes the place of `FilingRow`; « En principale » is left to VoiceOver. One line above the tree says it: « Touche un nom pour y ranger l'élément, la case pour l'y mettre aussi. ».

*Rejected*: boxes alone; a switch « Aussi dans », a mode one forgets.

### D4 — The search, pure

`fileSearch.ts`, tested alone:

- `categoryNameKey(name)`, in `arrange/categoryKey.ts` already: the twin of `naming.CategoryKey` (`backend/internal/naming/naming.go:32`), for categories and types. Both suites read the same cases, in a new `backend/internal/naming/testdata/category_keys.json`, as they do for `instagram.json`. It only orders and offers: the server alone refuses a name (RG-54).
- `found(query, choices, nameOf)`: the name holds the text, or the text holds the name (4 letters at least: « Recettes » finds Recette). Same name first, then those that start with it, then the rest in their order. A search takes « ’ » for « ' », « œ » for « oe » and « æ » for « ae »: the keyboard of the iPhone types them otherwise than the names do. The server tells them apart, and still decides whether a name is taken. `isSameName` compares the same way, for the return key.
- Tags: `normaliseTag` and `tagToAdd`, there already.

No distance between words: « Recette » and « Recettes », « cuisine » and « Cuisine du monde » are what happens; a false neighbour would only be noise.

With a text, the tree gives way to flat rows with their path. Choosing one empties the field, closes the keyboard and shows the row in the tree.

### D5 — What exists first, then the creation

Under what is found comes the row « Créer « … » », which opens the block « Où la mettre ? ». When nothing is found, the block is there at once. The mock-up puts it above the results as soon as no name is the same: it would come and go at each letter, and offer a duplicate before what exists.

- **Places**: one line of chips that scrolls sideways, the first one chosen until another is; one under the other at the accessibility sizes. « Premier niveau », the item's category and the root of its branch, the other roots, « Ailleurs… » which shows `PlacePicker`, a view of the same sheet, with every category (RG-51). Places where the name is taken are left out (`categoryNameKey` among siblings).
- **Body**: `creationBody` as it is. At the first level, a colour is sent, the first of `CATEGORY_PALETTE` that no root has, else the least used: without it, the server gives « Bleu » to each (`backend/internal/store/sync.go:90`). Under another, nothing: it inherits (RG-59, RG-130).
- **The new one is in the tree before the copy holds it**: `withCreated(tree, created)`, pure, puts the answered category under its parent by `bySiblingOrder`, with what it inherits. Forgotten once the copy has held it, so that a later deletion is followed. The same for a type.
- **What VoiceOver hears**: the focus goes to the new row, read in its place with « nouvelle »; nothing is announced on top of it. A type has no row that takes the focus: « Type Podcast créé » is announced.
- **The place**: a chosen one is kept while the name is typed, until the name is taken there or the field is emptied. The last one brought from « Ailleurs… » is first on the line and stays there, even if the line had it already and whatever is touched next: nothing slides under the finger.
- **The look**: the block is flat, as every group of a sheet (`touch-and-depth`), where the mock-up gives it a shadow.
- **A type** is created with its name alone. **A tag** has no creation: `PATCH` makes the unknown ones.
- **The return key** chooses what has the very name typed, adds a valid tag, and otherwise closes the keyboard. It never creates: a category lasts, and the key is hit without looking.
- **While it waits** (15 s at most): « Envoi au serveur… », the button and « Créer » off, « Annuler » on. While the item is written instead, « Créer » and the places are off too once it lasts, without that text: no server is waited for. For 400 ms after what was created arrives, nothing is chosen: the second of a double touch would land on the list that came back. A sheet closed meanwhile says the answer by an alert when it is a refusal, and by « … existe maintenant, sans élément. » when it is done.
- **Offline**: the state of the last sync (`useSyncSelector`) shows the sentence in the block; « Créer » still tries, since that state may be old.

### D6 — The head and the button over the list

One height, `sheetAllowedDetents: [1]`, as Capture: a keyboard over half a sheet leaves no list.

The list is the first child of the screen (conventions-app). The three kinds and the field are a view laid over it, after it, under the bar of the sheet, and the list has their measured height as its top margin; the button is a `FloatingBar` with its `PageFade`, as in the fiche. While the keyboard is up, the button is under it, and the bottom margin is the keyboard's (`useKeyboardHeight`); choosing or creating closes it. The kinds are three controls that hold their value on one line; the one open has an edge of ink. They become a column at the accessibility sizes, where everything scrolls and « Ranger » is in the bar.

*Rejected*: a sticky header, whose place counts only the `contentInset` prop and not what iOS adds under a translucent bar (`react-native/Libraries/Components/ScrollView/ScrollView.js:849`, `:911-918`): it would hide under it. The native footer of a sheet: Android only (`react-native-screens/src/types.tsx:699`). The native search bar (`MergeTargetSheet`): it goes above the kinds it depends on.

**Seen on the simulator** (26 December 2026): the height of the bar of a sheet as `useHeaderHeight` gives it and `FloatingBar` in a sheet are right. Four things were not, and are corrected:

- the fade under the head was drawn over the kinds: `top: '100%'` counts the height of the parent without its padding, so the padding is on a view inside the head;
- it made the first line of the list pale at rest: the list starts under the fade, which counts in the height of the head;
- a category just created stayed half behind the button: what covers the bottom counts the home indicator, and the space kept above the button;
- the label of the button on two lines reached its round ends: a `BarButton` that is `alone` in its bar has wider sides.

### D7 — The card leaves by itself

`filedEvents.ts` has two events: the sheet tells `filed(itemId)` when its button has written all, a message undone tells `unfiled(itemId)`. It stands in `features/classification`, beside the sheet, as `mergeEvents` and `moveEvents` do: the review already imports the classification, which would import the review back from `passedEvents.ts`.

- `ReviewScreen` remembers the card whose « Corriger » opened the sheet (button, swipe or VoiceOver). Another way in, from the fiche or from the list, leaves nothing to remember: no card passes.
- The card waits for **both**: 420 ms by the clock (`movements.sheet`) once the review has the focus again, and the copy read again with the new filing, so that it leaves for the right category. 800 ms at most, as for the fiche (`CLOSING_TIMEOUT_MS`, `useDeck.ts`). By the clock: iOS does not tell a screen that the sheet over it has gone (seen for the fiche; for a sheet, unverified).
- Whatever else is done meanwhile ends the wait, a finger laid on the card included, before it is known whether it scrolls, presses or takes it: a card never leaves under a finger.
- A sheet pulled down while it writes still passes its card once all is written (`late`), unless another screen was opened over the review since: a second sheet of the same card decides alone.
- `unfiled` calls « Précédente » only if this card is the last one passed, and if the filing undone was made from it: from the list or from the fiche, « Annuler » moves no card.
- Nothing is recorded (RG-71): the write is the filing, by the button of the sheet.

VoiceOver hears « Rangé dans… », then goes to the next card, as when one is passed.

### D8 — The row shows what received a card

`dockOf` changes, still pure and still made from what the cards say now, so that a correction and « Précédente » are right by themselves:

- a root is shown when a card before `front` is filed in it, or when it is the one of the card that aims at it; with more than there is room for, those that received one last;
- `goalOf(card)` counts the row **with that card in it**, shown or not yet: a card thrown before the third has no tile when it leaves, and one that comes back has just lost its own;
- `present`, apart from `tiles`: whether the row has its room, decided by the review, the screen and the text size alone. An empty row keeps its height, its fade and the room of the message.

A tile is placed by `goalIn`, the function that sends the cards, and slides there: `Slide` learns to go `across`. A new one grows in as its card lands (`Arrival`, with the curve and the time of `enter`, `transform` and `opacity`). It waits for that landing only when a card has just been passed: aimed at by a finger, or back in the place of another, it comes at once. At once with reduced motion.

## What stays alive

| Alive today | After |
| --- | --- |
| A card thrown, that bends towards its category | the same, and by itself after the sheet |
| The category that grows as it receives (`Swell`) | the same; the first time, it arrives |
| The next card that rises under the finger, the words on the sides, the vibration of the threshold | the same |
| The mascot of « Tout est vu » and « Rien de neuf », its entrance | the same |
| The drop of ink under the finger | on the kinds and « Créer »; none on the chips, on what is ticked nor on glass, as today |

One test holds the list with the real engine: « What was alive in the review still is ».

## What is not as on the mock-up

1. The row stays under the cards, above the buttons, where the second mock-up has it (« Hippo vivant »); this one had it above. The cards fly down to it already.
2. No group « Proposées par l'IA »: what the AI proposed is where the item already is, checked and unfolded when the sheet opens. The app keeps no other suggestion.
3. The tree unfolds instead of being all open (22 December), and a box adds categories.
4. What exists comes before « Créer », and the return key never creates (D5).
5. A name keeps the capitals typed.
6. The title is « Ranger », not « Ranger ailleurs ».

## What is deleted

`CorrectSheet.tsx`, `FilingSheet.tsx`, `TagsSheet.tsx`, `ContentTypeList.tsx` (its list of types stays, as `sheet/TypeChoices.tsx`, without its title nor « Nouveau type »), `FilingTree.tsx`, `tree/FilingRow.tsx`, `useItemFiling.ts`, `useChoice.ts`, `correctTexts.ts`, `app/correct/[id].tsx`, `app/item-type/[id].tsx`, `correctionHref`, `itemTypeHref`, and `readAt` of `useOpenedItem` (nobody else reads it). Their tests move to the new sheet when what they say still holds. `CategoryForm`, `TypeForm` and « Modifier… » stay.

## What jest proves, what only the simulator shows

- **jest**: every scenario; the bodies sent and their order; the search and the row as pure functions; the room left under and over the list; the 420 and 800 ms with a fake clock; what moves, with the real engine.
- **The simulator** (iPhone 18 Pro, one pass, last group):
  1. the head under the bar of the sheet, at rest and pulled; the list that passes under it;
  2. the keyboard: up, down on a choice, with the block « Où la mettre ? » above it;
  3. the button at the bottom of a sheet, with the home indicator;
  4. the sheet that closes, then the card that leaves: neither too early nor too late;
  5. the largest text size, both themes;
  6. the order in which VoiceOver reads the sheet: the kinds and the field are drawn after the list, and may be read after it;
  7. VoiceOver, a card filed from « Corriger »: « Rangé dans… » is not cut by the focus given to the next card 420 ms later;
  8. a review all in À trier: the fade and the room of the row, empty, on « Tout est vu ».

Done on 26 December 2026: 1 to 5 and 8 are right, after the corrections of D6. 6 and 7 could not be heard, the simulator having no VoiceOver. For 6, the accessibility tree gives the list before the kinds and the field; every control is there, with its name and its state. Accepted: the list has to stay the first child of the screen.

## Risks / Trade-offs

- **A category created by mistake** → it takes a touch on « Créer « … » » with its place written, what is near is shown first, and it is deleted when empty.
- **The names the user types go to the AI** (RG-52), those made for a private item too → said in the block, as on the shelves.
- **A touch on a name used to unfold** in « Ranger » → a line says what it does; nothing is written before the button.
- **An item filed elsewhere while its sheet is open** → nothing touched yet, the sheet follows it. After a first touch, the draft keeps what the item was then: « Annuler » in the message writes that category back, not the one given elsewhere since; and when the draft started in IA and the item is now in Maison, « Ranger dans IA » writes no category, and it stays in Maison. Rare with one user; accepted.
- **A tag merged elsewhere while the sheet is open** → the draft keeps tags by their names. When the tags are changed here, the old name is sent with the others, and the server makes this tag again. As before this change (`CorrectSheet`); accepted.
- **A card that leaves by itself may surprise** → « Annuler » in the message, « Précédente » above the card. Confirmed by Ghislain on 26 December 2026 (RG-148).
- **`FicheScreen.tsx` is changed by `cards-that-open` too** → two lines here; the second to merge takes the other in.
- **The largest test files of the app move** (`FilingSheet.test.tsx`, `correct.test.tsx`) → groups 2 and 3 add the sheet in new files, group 4 moves the callers and deletes: the build is green between.

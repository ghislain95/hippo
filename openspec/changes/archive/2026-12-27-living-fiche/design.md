# Design

## Context

- `FicheScreen` is one `Animated.ScrollView`. `useFollowedScroll` gives how far it is from its top, on the UI thread. `plays` is decided once, when the item comes: nothing of it was read, and it was not opened since the app started.
- `useReveals` (`ui/motion/Reveal.tsx`) is told what shows of the fiche (`measure`), when a finger takes it (`touch`), where it stops (`stopped`) and before each scroll of the fiche itself (`settle`). Each `Reveal` is a part: hidden only if it was laid out wholly below what shows, before any scroll, no taller than it, without reduced motion nor VoiceOver. Its context gives what is in it `showsAt` and `entered`: the title (`Title rises="part"`) and the stroke (`InkStroke`) follow them.
- Every section goes through `Anchor enters` (`templates/Part.tsx`), a `Reveal`. What is under the template is a child of the content of the scroll view, through `Anchor` without `enters`.
- The place read is measured on the layout of the template and of the scroll view alone (`useReadingPosition`).
- `today-pile` and `news-screens` use `Reveal`, `Title`, `InkStroke`, `Entrance` at the same time.

**Touched**: `app/src/ui/motion/` (`Inked`, `Unrolled`, `InkFall`, `useCoverLeaving` new; `movements`: four entries; `Reveal`: names exported, nothing else), `app/src/ui/art/MascotPeek` (new), `app/src/features/covers/FicheCover`, `app/src/features/fiche/` (screen, blocks, templates, `Pas à pas`). **No change** to `api/openapi.yaml`, the backend, the copy, a prompt or a fiche schema; no migration; no dependency. No request is added or changed: `user_id`, private items and the budget are not on the paths touched, and nothing here logs.

Conventions followed: conventions-app, « Interface » (movement, reduced motion, bars at the bottom); testing, « Mouvement ».

## Goals / Non-Goals

**Goals:** a text that lives as it is reached, and that one can always read; as cheap as today away from what is on the screen.

**Non-Goals:** those of the proposal.

## Decisions

### D1 — A paragraph is a part of its own, with another movement

`Inked` (`ui/motion/Inked.tsx`) is a view around a paragraph. It registers itself with `useReveals` exactly as a `Reveal` does: who is hidden, when nothing is any more, and every net (`settle`, `stopped`, reduced motion, VoiceOver, the app in the background) are the same code, not a second copy of the rules. Only what it draws differs: its opacity, from 0.16, the one of the mock-up, and no transform.

`ink = max(entered, how far its top is above the lower edge ÷ a fifth of the window)`

- `entered` goes from 0 to 1 by itself, in 520 ms (`ink`), from the moment the top comes into view. The curve is gentle at its start: with `OUT`, 80 % would be there after 130 ms and nobody would see any ink. 4.5:1 is passed after some 170 ms.
- The second term follows the finger, as on the mock-up. Alone it would leave pale what is at the bottom of the screen when the finger rests: on the mock-up, a text at 90 % of the screen stays at half its ink. With both, a slow finger sees each paragraph take its ink, a fast one finds it whole by the last quarter of the screen.
- No limit of speed of its own, as `Reveal` has: past 1 500 points a second the second term takes 7 images at most.

**The scroll takes no ink back.** What it follows is not the scroll but how far down the page has ever been shown (`farthest`), which only grows. Nothing plays again on the way up, by construction. One case is left: a block above that unfolds while a paragraph takes its ink moves it down, and the second term with it. For what remains of the 520 ms it may be a little paler than it was, then it is whole. Keeping the most each paragraph ever had would cost a value a paragraph for it.

*Discarded*: a veil in the colour of the page over the bottom of the screen (one view, but it would cover the titles and the boxes); 26 points of rise a paragraph, as on the mock-up (the section already rises by 24, and a paragraph that moves alone moves under the eyes); words that come one by one (a text is no longer selected, nor read, as one).

### D2 — Only the paragraphs on the screen listen

A mapper of Reanimated runs each time a value it reads changes. Two hundred paragraphs that read the scroll are two hundred functions an image, at 120 images a second.

- `InkedReveal` is a `Reveal` that holds paragraphs. It works out `reached` for its own: the distance shown so far, held between the moment its top comes into view and the moment its last paragraph is whole. Outside these points the value does not change, so none of its paragraphs is called (the rule `InkStroke` already lives by).
- An image therefore costs one function a section, as the strokes do, and those of the one or two sections being crossed. Once a section is passed, its paragraphs are never called again.
- `InkedColumn` is a view between the two (a list, a box): a paragraph is laid out in its parent, and its place is the sum. It tells its own section alone when it moves, where `RevealColumn` has the whole screen looked at again: a fiche has thirty of them, laid out at the same time.
- Where no ink is to be taken, `InkedReveal` is a `Reveal`, `InkedColumn` a plain view, and `Inked` gives back its children: a fiche already read has the tree it has today.

`Reveal.tsx` only exports its two contexts, their types and `createColumn`: what the other screens use does not change.

### D3 — What a paragraph is

A text of a section; a row of a list, its bullet with it; a step, whole; an ingredient; a warning, its box with it; a link; a block of code. Under the fiche: a sentence with its sites, the head of a table and each of its rows, a linked fiche with its « Retirer », what the note asked, the text of the annotations and of the note.

Never pale by themselves: the titles of the sections and of the blocks, the buttons that stand alone, the box around a list, « Retirer » under a whole block, and the first screen, which arrives.

`FallbackTemplate` has no section: each member of the root is an `InkedReveal`, without a title.

*Discarded*: `FicheText` that takes its ink by itself, wherever it is: its bullet would be dark beside it, and it does not know how deep in its section it is.

### D4 — One column for the whole fiche

The parts are counted from the top of the template (`measure({ top: templateY })`), which what is under it is not in. The content of the scroll view becomes the column of the screen (`top: 0`), and the template a `RevealColumn` in it. Each block under the template stays a direct child of the content: its place is what the « Sommaire » reads (`Anchor`), and a view around several of them would move it.

- `AddedBlock`, the annotations and the note go through `Anchor enters`; « Noté par toi » and « L'original » through a `Reveal` of their own.
- The heading of an `AddedBlock` stays the view VoiceOver goes to; its title rises in it, and the stroke is after it, out of what is read.
- What a sync brings after the first scroll is not hidden: `useReveals` hides nothing then.

What the strokes add, 13 points a title, is under the template: `positionOf` reads the layout of the template and does not see it.

### D5 — The essential, from its first line to its last

`InkFall` (`ui/motion/`) lays over a text a veil of the colour of the page, whose upper edge fades, and lets it go down in 620 ms: the lines come one after the other. A transform, on one view, in a frame of its own beside the text and not around it: iOS draws the handles of a selection past the edge of a text.

- Visible by default, as `Entrance` whose rule it takes (`useEntranceName`, decided once): the veil rests under its frame, and only its animation puts it over the text. It starts with the turn of the essential, 60 ms.
- Under `EntranceScope` only: not from the review, not in a fiche already read, not with reduced motion.

### D6 — The cover that leaves

`useCoverLeaving(position, height)` (`ui/motion/`) gives two styles, both held once the cover has left:

- `shade`, the opacity of a dark sheet over the picture, from 0 to 0.28, the share of the mock-up;
- `glide`, for the curves alone (`CoverPicture glide`), 0.17 of the scroll. With the 0.25 of the picture they are in, that is the 0.42 of the mock-up.

A cover whose image does not load shows the curves of the pattern without their glide: they leave with the picture they replace.

The room: a band is at most 176 points high (440 / 2.5) and its curves glide by 30 at most; the drawing is made for 248 (`LARGEST`), so 36 points are free above it. On a wider window `InkPattern` makes the drawing larger by as much.

### D7 — A drawing that unrolls

`Unrolled` (`ui/motion/`) shows a small drawing from its left end to its right when `there` turns true, and takes it back when it turns false: a frame that slides one way, the drawing the other, by a CSS transition (`trace`, 360 ms). A state, not a story: drawn for the first time already `there`, it is whole, and nothing has to be remembered. It has two users.

- **The check of the ring.** `ReadingBar` gives it to `ProgressRing` as its child, which it already takes; `there` is 100 %. Not in the round bar, whose middle has the icon of the « Sommaire ».
- **The stroke of a step.** `StepMode` keeps which pages it has left, and says around each page whether it is or was the one shown; the pages two away are not drawn, so the page itself could not remember.

### D8 — The mascot looks over the bar

`MascotPeek` (`ui/art/`): a frame of 104 by 76 points that cuts, 32 points from the right (its middle is the one of the mock-up, whose 80 points would cut its lean), its foot on the upper edge of what floats; in it the mascot `awake`, 150 high, given one CSS animation (`peekOf`, 2 600 ms after 260), the five stops of the mock-up. Its rest is out of the frame, below: if the animation does not start, nothing is seen. `moves` is false: its body does not undulate and its eye does not blink, for a head seen two seconds.

- **Who knows the end.** `useReadingPosition` tells it by `ended`, beside the percentage and not from it: a sync may also bring the percentage to 100, a jump never does. It turns true once, when a scroll that counts as reading reaches 100 %, only in a fiche that was not « Lu » when it was opened, or when another analysis came (it keeps the status, RG-62), and only while the reading is recorded: an item opened before its analysis, or marked « Non lu » while it is open, would have its end again later.
- `FichePeek` (`features/fiche/`) listens to it, shows `MascotPeek`, and takes it away once it has gone. It is drawn again alone: the fiche is not.
- « Once a fiche » needs no memory of its own: the end of a fiche makes it « Lu » (RG-75), which the copy holds at once, and a fiche « Lu » when it is opened has no mascot, today or after a restart. Forced « Non lu », it is read again, and so is its end.
- Its place is the height `FloatingBar` tells, the one the offer to resume and the messages already stand on. The offer has gone by then: the first scroll takes it away.

### D9 — « Pas à pas » has nothing pale

Its text is read at arm's length, with flour on the fingers: it is whole as soon as its page shows. `StepMode` is not in an `InkedReveal`, so the same lists are whole there without knowing it.

## What is not as on the mock-up

| Mock-up | Here | Why |
| --- | --- | --- |
| A paragraph rises by 26 points | It does not move | Nothing moves under the eyes; its section rises |
| Its ink follows the finger alone | It also ends by itself | A text at the bottom of the screen would stay pale |
| The first paragraph comes word by word | Line by line | One text: selected and read as one |
| The cover folds into a band with the title | It leaves under the native bar, which takes the title | Already so, on glass (ADR-0057) |
| The mascot at every end | At the first end of a fiche, not at the largest texts | « Une fois par fiche » |

## Risks / Trade-offs

- **[A pale text that stays]** → five nets: visible by default, `entered` by itself, `stopped`, `settle`, and a term that follows the scroll. Each has its test on the real engine.
- **[Some hundred animated views at the opening of a long fiche]** → a view and a style each, in a fiche never read only. To look at in the grouped pass: the opening of a fiche of forty sections.
- **[A mapper that runs for nothing]** → a test counts what is worked out in a fiche of forty sections (D2).
- **[Two movements over each other]**: a paragraph at the head of a section fades with it and by itself. The section takes 400 ms, the ink starts some 45 points later: seen as one. To look at in the grouped pass.
- **[`opacity` on a view around a block of code or a row]** → iOS draws it apart for half a second. None is around glass (ADR-0057).

## Migration Plan

None. Way back: `Inked` that gives back its children makes every paragraph whole; `FichePeek`, `InkFall` and `useCoverLeaving` are each one line where they are used.

## Open Questions

None for Ghislain.

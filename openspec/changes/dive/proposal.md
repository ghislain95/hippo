# Proposal

Backlog: E10-09 (epic « Refonte visuelle »), the last screen of the redesign.

Rules: RG-11, RG-12, RG-13, RG-75, RG-90, RG-95, RG-96, RG-97, RG-100, RG-147, RG-151, none of which changes; RG-131, made precise on one more row of the shelves; RG-152, written for this change · ADRs: ADR-0018, ADR-0051, ADR-0056. No new ADR.

## Why

Hippo finds an item again by its words, its category, its type or its tag: each time, one must know what one looks for. « Tous les éléments » goes by date, but 50 compact rows at a time, the pinned items first, and with no way to reach a month but to scroll all that came since. Nobody comes across last spring there.

« Plonger » is for what one no longer thinks of: going down through the months, a few covers at each, about a screen a month. Ghislain asked for it on 22 December 2026, after a mock-up, to come after the other screens.

## What Changes

- **« Plonger dans ta mémoire »**, a row of the Bibliothèque under « Tous les éléments », opens a new screen, from the most recent to the oldest.
- **One stop by period**, the ones a list is already cut in: « Cette semaine », « Plus tôt en décembre », « Novembre », « Octobre 2025 ». A stop says how many items it holds and shows three of them at most, as covers, drawn for the day among those that have a fiche. « Tout voir » opens the list of that period, with its search and its filters.
- **A menu in the bar goes straight to a period**, and back to the surface. Two years are 22 screens to scroll, not 2,000 rows.
- **The light falls with the months**, and is out at the bottom. The mascot swims down along an ink line, behind the covers, and falls asleep at the bottom, where the screen says the date of the oldest item.
- **A list can be opened on a period**: `ListScope` and the filters of the copy learn a start and an end.

What was cut from the mock-up, and why, is in `design.md` (« What is cut »).

## Capabilities

### New Capabilities

- `dive`: the screen « Plonger », its stops, its draw, its light and its mascot.

### Modified Capabilities

- `library-shelves`: the row that opens it.
- `library`: a list opened on a period, over « Plonger ».
- `app-motion`: a drawing may keep to a line of the page instead of moving by a share of the scroll.

`ink-drawings` will be modified too, by one sentence, once `capture-and-states` is merged: its requirement « The mascot keeps to a few places » does not exist yet in the specs (task 1.1).

## Non-goals

- All the items in large cards: 2,000 of them are 488 screens, and the rows of « Tous les éléments » do it better.
- A way in from Aujourd'hui, a notification, a « one year ago today ».
- Search and filters on the screen itself: they are in the list of a period.
- A draw that learns from what is opened: it would need a history the app does not keep.

## Impact

- **AI cost**: none. **Private items**: shown as everywhere in the app, with their lock (RG-11); nothing about them is sent but the request for a cover, to the NAS, as on any card. **Persisted data, API contract, migration, prompt and fiche schemas**: none.
- **Dependencies**: none, npm or native. One new drawing, made by `make art`. The app is not rebuilt natively.
- **Order of merges**: `today-scene`, `library-tiles` and `capture-and-states` first. The code starts from the three of them.
- **User QA: yes**, by daily use.

## Decided by Ghislain

On 24 December 2026, before any code:

1. **What a month shows**: three items, others the next day, and « Tout voir » for the whole month. All of them in large cards was turned down: two years would be 488 screens.
2. **The items already read are among them**, with « Lu »: it is a memory, not a second list of what is to be read. Opening an item never takes it out of the screen.

RG-152 and the precision of RG-131 are written in `docs/metier.md`. What the rule says beyond these two answers (the bands, the draw of the day, private items shown, no stop without a fiche) follows RG-11, RG-131 and RG-151, and was told to him.

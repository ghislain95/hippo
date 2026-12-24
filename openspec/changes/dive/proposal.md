# Proposal

Backlog: E10-09 (epic « Refonte visuelle »), the last screen of the redesign.

Rules: RG-11, RG-12, RG-13, RG-75, RG-90, RG-95, RG-96, RG-97, RG-100, RG-147, RG-151, none of which changes; RG-131, made precise on one more row of the shelves; **RG-152, proposed below, not decided** · ADRs: ADR-0018, ADR-0051, ADR-0056. No new ADR.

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

## Open questions for Ghislain

RG-152 is missing from `docs/metier.md`. The text below is a proposal: nothing is coded before his answer to the two questions, and it is written into `metier.md` with that answer.

1. **What does a month show?**
   - **A (recommended)**: three items, others the next day, and « Tout voir » for the whole month. Example: October 2025 holds 34 items; today it shows a recipe, a tutorial and an article, tomorrow three others.
   - B: its 34 items, in large cards, one under the other. Nothing is hidden, but a month is then 8 screens, and two years are 488.
2. **Are the items already read among them?**
   - **A (recommended)**: yes, with « Lu ». It is a memory: a recipe made last winter is worth finding again. Opening an item then never takes it out of the screen.
   - B: only those never opened. The screen becomes « Remonté à la surface » in larger, and a month read whole disappears.

> **RG-152** — **Plonger.** *(Proposition du 24 décembre 2026, à confirmer par Ghislain.)* Depuis ses rayons, la Bibliothèque ouvre « Plonger » : la mémoire par le temps, du plus récent au plus ancien, par paliers. Un palier est une tranche de liste (« Cette semaine », « Plus tôt en décembre », puis mois par mois, RG-131), les épinglés à leur date. Il dit son nombre d'éléments et en montre trois au plus, parmi ceux qui ont une fiche, lus ou non, privés compris (RG-11). L'iPhone les tire au sort dans sa copie, hors ligne aussi, sans IA : les mêmes toute la journée, et les mêmes sur tous les iPhone de l'utilisateur. « Tout voir » ouvre la liste de la période, avec tous ses éléments, en attente et en échec compris. Une période sans aucune fiche n'a pas de palier ; sans aucune fiche dans la bibliothèque, « Plonger » n'est pas proposé.

> **RG-131**, precision: after « « Tous les éléments » ; », add « « Plonger dans ta mémoire », dès qu'un élément a une fiche (RG-152) ; ».

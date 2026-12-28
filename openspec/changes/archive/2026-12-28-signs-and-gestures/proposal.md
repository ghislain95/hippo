# Proposal

Backlog: E10-21 (epic « Refonte visuelle »), third and last delivery of the usage feedback of 28 December 2026.
Rules: RG-12, RG-56, RG-57, RG-60, RG-72, RG-74, RG-75, RG-77, RG-78, RG-79, RG-91, RG-92, RG-96, RG-102, RG-131, RG-148, RG-162 applied; RG-101 and RG-137 completed (the long press in the library) · ADRs: ADR-0018 (the queue of item writes), ADR-0022 (cited by the requirement of the types). No new ADR.

## Why

The audit of the signs and gestures (28 December 2026, validated by Ghislain, « Tout, en trois livraisons ») set two principles: an icon stands alone only when everybody knows it (plus, search, delete, « ⋯ », close), otherwise it comes with a word; an action is never hidden in a gesture alone. What is left breaks them. The gestures of a type or a tag exist only behind a long press, that a grey line has to explain. The rows of the library, where most items are, have no gesture at all, while the cards of Aujourd'hui have them. The clock means both « waits » and « being read ». « Corriger » opens a sheet called « Ranger ».

## What Changes

- **Types**: a plus on the line « Types » while it is unfolded, like the one of « Catégories »; the last row « Nouveau type » goes.
- **Ta veille**: a plus beside « Ce que tu suis » and beside « Tes sources » (a new heading), in place of the rows « Créer un thème » and « Ajouter une source ». A side with nothing says what the plus does.
- **Rows of the library**, in the lists and in the results of the shelves: the long press opens the menu of the cards of Aujourd'hui, with the same actions, messages and « Annuler », and VoiceOver has them too. No swipe, never deleting nor analysing again.
- **The clock** stays on what waits. What is being read has a circle filled by half; « Ne plus reprendre » a circle with a cross; « Garder à lire » the book of « À lire ».
- **Menu « ⋯ »** on the list of a type and of a tag, as on the page of a category. The grey line of the shelves goes.
- **The sheet that files an item** is titled « Corriger » when « Corriger » opened it, « Ranger » when the category or the type was touched. Same sheet, same button.
- **Réglages**: an icon before « Synchroniser maintenant » and « Exporter en Markdown », whose place the wheel takes meanwhile.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `library`: the long press of a row, a row that leaves its list, the menu « ⋯ » of a type and of a tag.
- `library-shelves`: the plus of « Types », no more grey line.
- `news-choices-screen`: a plus on each side.
- `filing-sheet`: its title follows what was touched.
- `item-gestures`, `item-fiche`, `review-screen`: « Corriger » opens « Corriger ».
- `app-shell`: what the clock and the half-filled circle mean; the icon of « Synchroniser maintenant ».
- `settings-screen`: the icon of the export.

## Non-goals

- « Organiser », the cards of « Plonger », and any swipe on a row of the library.
- The pencil of « Corriger », « Liste » / « Cartes » in the review: done by the first delivery.
- « Ajouter une source » in « L'actualité générale » and on the page of a topic: these rows stay.
- Several items changed at once.
- Deleting or analysing an item from a row: the fiche does it (RG-79).

## Impact

- **API contract, server, migration, prompt, fiche schemas, dependencies**: none.
- **AI cost**: none.
- **Private items**: no new path. A row writes through the queue of item writes, as the fiche and the cards; a test proves that a private item sends nothing else (RG-12).
- **Persisted data**: none.
- **Code**: `app/` only: `features/{library,classification,news,settings,today,fiche}`, a new `features/item-actions`, `ui/`.
- User QA: yes, by daily use, after one look on the simulator.

## Decided by Ghislain

28 December 2026: the principles and the seven points above; the plus of « Ta veille » beside the titles, not in the native bar, which has the one of « Capturer »; no swipe in the library. The audit gives the rows of the library « le même menu à l'appui long, avec les mêmes actions »: RG-137, which spoke of « À lire » only, now says it, and RG-101 for « Ne plus reprendre ».

## Decided here, to confirm by use

- The plus of « Types » stands right after the word, away from the arrow: tapping twice to fold must not create a type.
- « Tes sources » is the heading of the side « Sources ».
- « Ne plus reprendre » is a circle with a cross, and « Garder à lire » the book: neither waits.
- The list of a type or a tag takes its new name after « Modifier… » or « Renommer… ».
- The sheet opened by its address is « Ranger ».

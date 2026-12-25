# Proposal

Backlog: E10-14 (epic « Refonte visuelle »).

Rules: RG-12, RG-13, RG-50, RG-51, RG-52, RG-54, RG-57, RG-58, RG-59, RG-60, RG-63, RG-71, RG-73, RG-74, RG-90, RG-97, RG-102, RG-130, RG-131, RG-132, RG-148. One sentence to add to RG-148 (below) · ADRs: ADR-0017, ADR-0018, ADR-0035, ADR-0042, ADR-0051, ADR-0052, ADR-0057. No new ADR.

## Why

On 25 December 2026, Ghislain said of the review: « Corriger quand on fait la revue d'une fiche est pas encore assez bien. On devrait pouvoir créer des catégories à ce moment là etc. »

Today two sheets do almost the same thing. « Corriger » shows three rows, each opening a step, saved by « OK ». « Ranger » shows a tree and the types, each touch saved at once. Neither can search, and a category that does not exist is created elsewhere, on the shelves. In the review, the row under the cards shows every category at zero.

## What Changes

- **One sheet, « Ranger »**, for the categories, the type and the tags. « Corriger » opens it, on a card, in a fiche and on Aujourd'hui; so do the category and the type in the header of a fiche. It keeps its name as a gesture.
- **One field that searches or creates.** With nothing typed, the tree of the library. Typed, what exists first, then « Créer « … » ».
- **A category is created where it is wanted**: its place is chosen, then the item goes there. A type is created too, by its name. A tag needs no server.
- **One touch moves an item.** Touching the name of a category puts the item there in place of its main one. The box keeps adding others. The arrow unfolds.
- **One button writes**: « Ranger dans Électricité ». Nothing of the item changes before it. The message that follows has « Annuler », for the tags too.
- **In the review, the card then goes to its category by itself**, as on the mock-up. « Annuler » brings it back.
- **The row under the cards shows only the categories that received one**, plus the one a card is going to.

**What stays alive**: the flight of a card to its category, the tile that grows when it receives it, the next card that rises under the finger, the vibration of the threshold, the mascot of « Tout est vu » and of « Rien de neuf », the drops of ink. A test holds the list. Nothing of it leaves; a tile now arrives with its first card.

**What is lost**: « Corriger » with its three rows, and « Ranger » that saved each touch. The type given from the header takes three touches instead of two. The button « En principale » goes: a touch on the name does it.

## Capabilities

### New Capabilities

- `filing-sheet`: the one sheet that files an item, searches and creates.

### Modified Capabilities

- `item-fiche`: what opens the sheet; the two former sheets leave for `filing-sheet`.
- `review-screen`: the card that leaves once filed, « Annuler » that brings it back, the row that shows only what received a card.
- `item-gestures`, `app-shell`, `category-arrangement`: they name one sheet instead of two.

## Non-goals

- The card that leans, its relief, the numbers that roll, the end of the review: `living-review`.
- A category created without network, kept and sent later: it needs the server (RG-102).
- Its description, its icon and its colour, a sentence for a type: they stay in « Modifier… » on the shelves.
- The card of a proposal; undoing a creation; recent categories; any new suggestion by the AI.
- « Annoter », and the sheets that create or edit a category or a type.

## Impact

- **AI cost**: none. A new category or type is a few words more in the next prompts, as when created on the shelves.
- **Private items**: nothing of an item is sent to the AI. The *name* of a category or a type is read by the AI even if it holds only private items (RG-12, RG-52): the sheet says it where the name is created, and a test holds the body sent.
- **Persisted data, migration, API contract, prompt, fiche schemas**: none. The three writes used exist: `POST /api/categories`, `POST /api/content-types`, `PATCH /api/items/{id}`.
- **`user_id`** (RG-90): no query is added or changed, on the server or in the copy.
- **Dependencies**: none, npm or native. The app is not rebuilt natively.
- **Order of merges**: `cards-that-open` is coded at the same time and touches `FicheScreen.tsx` too; the second to merge takes the other in. No requirement is changed by both.
- **User QA: yes**, by daily use.

## Decided by Ghislain

On 25 December 2026, with the mock-up of the cards that he accepted:

1. **« Corriger » and « Ranger » are one sheet**, validated by a button.
2. **Without network one files in what exists**; creating a category needs the server, and the app says it.
3. **In the review, only the categories that just received a card are shown.**
4. **A card filed from the sheet leaves by itself, and « Annuler » brings it back**: shown on the mock-up, not in RG-148 yet (« To confirm », below).
5. **Nothing alive leaves.** Still true from 22 December: the tree unfolds as in the library, and an item goes in as many categories as wanted.

What differs from the mock-up is in `design.md`.

## To confirm by Ghislain

**The sentence for RG-148.** The rule says what « Bien rangé » does, not what happens after « Corriger ». Proposed, to add to `docs/metier.md` before group 5: « Ranger un élément depuis sa carte la fait passer aussi, une fois la feuille fermée ; « Annuler » la ramène. Sous les cartes, seules les catégories qui ont reçu une carte se montrent. »

- **A (recommended, coded unless he says otherwise)**: the card leaves by itself, as on the mock-up. One touch less for each item.
- B: the card stays, with its new filing, and « Bien rangé » passes it, as today.

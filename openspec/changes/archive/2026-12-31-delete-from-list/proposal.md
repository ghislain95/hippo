# Proposal

## Why

Ghislain, 31 December 2026: « Quand on est dans bibliothèque et qu'on voit les fiches, Supprimer devrait pouvoir faire partie des actions ».

An item can be deleted today, but only from the « ⋯ » menu of its open fiche. The long press on a row of the library leaves it out on purpose (RG-137, change `signs-and-gestures`): to delete, the fiche has to be opened first, and an item opened is read.

## What Changes

- The long press on a row of the library, in a list as in the results of a search, ends with « Supprimer », in red. VoiceOver has it too.
- It asks the question of the fiche, then deletes for good, with the network only. Offline, it is grey and says why.
- It is still never a swipe, and the rows still do not swipe.

## Capabilities

### Modified Capabilities
- `library`: the menu of a row has « Supprimer »; a new requirement says what it does.

## Impact

- **Story**: E10-28. **Rules**: RG-137, completed with Ghislain; RG-79 and RG-102, unchanged. **ADR**: none.
- **AI cost**: none. **Private items**: deleted like the others; no new path to the AI.
- **Persisted data**: a new way to a deletion that is for good, behind the same confirmation. **API contract**, **prompt or fiche schemas**: none.
- **Code**: `app/src/features/library/`, `app/src/features/item-actions/`, `app/src/features/fiche/`, `app/src/ui/`.

User QA: yes, by daily use (visible in the app); it does not hold the merge.

## Non-goals

- The cards of Aujourd'hui: Ghislain asked for the library. Their menu is unchanged.
- Deleting several items at once.
- « Annuler » after a deletion: it is for good (RG-79), the question is what protects.

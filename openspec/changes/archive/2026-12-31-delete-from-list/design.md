# Design

## Context

`useFicheActions` deletes the item of an open fiche: it asks, sends `DELETE /api/items/{id}` alone among the network writes, takes the item out of the copy (`forgetItem`), then closes the screen. A row has no screen to close, and a list has many items for one hook.

## Decisions

### D1. The line comes from the fiche's menu, outside `itemActions`

`itemActions` is what the swipes, the buttons under the pile and the cards of Aujourd'hui read: « Supprimer » in it could become a swipe. It stays out. `deleteAction(item, …)` takes the line of `ficheActions` (word, icon, red, grey offline with its reason), and the row adds it last to its menu.

*Rejected*: an option of `itemActions`, that every caller would have to refuse.

### D2. `useItemDeletion`, one for the list

In `features/item-actions`, it asks, sends, and tells the list just before the item leaves the copy. It shares with the fiche the question, the sending (`deleteItem`), the reading of the answer (`itemGone`, `actionAlertOf`) and what follows a deletion (`leaveCopy`: the screens told, then `forgetItem`). A 404 counts as deleted.

- One network write at a time (`useNetworkBusy`), read before the question and again after it. The fiche says nothing then, because it shows what waits; a row shows nothing, so the refusal is said: « Une autre action est en cours. Réessaie dans un instant. », the words of « Annuler » of a kept news item.
- Done, it says « Supprimé. », without « Annuler ». The message also takes the place of the one of an earlier action, whose « Annuler » would write on an item that is gone.

### D3. The row leaves as the others do

`forgetItem` takes the item out of the copy at once: the row folds without waiting for the sync, and `useRowFocus` moves the focus of VoiceOver to the row that took its place. The list tells it only then, never at the gesture as for the other actions: the question and the answer may take seconds, during which a sync, or another action refused, would make it forget the row. A question given up, or a deletion that failed, has thus nothing to undo.

### D4. Grey offline, said in the menu

`ContextMenu` takes a `subtitle`, that iOS writes under the title. VoiceOver reads its actions as plain names: the reason is added to the name. The row reads one boolean of the sync (`useSyncSelector`), not its whole state: online, a sync draws no row again. Offline, each attempt does, twice: the state is no more « offline » while it tries, and the line is then offered; a deletion asked there has its answer, or says that the server is out of reach.

## Risks

- A deletion by mistake, now two touches from a list. The question says that it is for good; the line is last and red, never under a swipe. The backups keep the item 14 days (RG-98).

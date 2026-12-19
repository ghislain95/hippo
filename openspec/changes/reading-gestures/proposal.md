# Proposal

Backlog story: **E9-07 — Traiter un élément « À lire » d'un glissé** (epic E9 — Organiser la bibliothèque). Framed with Ghislain on 2026-12-19 from option B of question Q5 of the `edition-redesign` framing, with clickable mockups (private design canvas, light and dark); every behaviour below is his answer or was accepted with the text of the rule.

Rules: RG-60, RG-75, RG-76, RG-77, RG-78, RG-79, RG-90, RG-100, RG-102, RG-134 · **RG-135 (new)** · ADRs: ADR-0017, ADR-0022, ADR-0026, ADR-0027, ADR-0031, ADR-0032, ADR-0033. No new ADR expected: the change repeats, for the items, the mechanism RG-134 settled for the editions.

## Why

Since `edition-redesign`, an event of the morning edition is dealt with by a swipe; the items of « À lire », just below it on Aujourd'hui, still have to be opened to be marked read or pinned. Ghislain wants the same gesture on them, with his own choice of action on each side, picked from a list.

## What Changes

- **Swipes on « À lire »** (RG-135): each card of the block « À lire » of Aujourd'hui swipes to the right or to the left; released beyond a third of its width, it does the action chosen for that side; before, nothing. Under the card, the colour, the icon and the name of the action show while it moves; a side set to « Aucune » does not move.
- **The actions of an item**: « Lu » or « Non lu » (RG-75, toggles the forced read status), « Épingler » or « Ne plus épingler » (RG-77), « Annoter… » (opens the annotations sheet, RG-78), « Corriger… » (opens the correction sheet, RG-60), « Aucune ». Read and pin go through the queue of the item writes (RG-102), offline too, and say what they did with « Annuler » (« Lu. », « Épinglé. », « Plus épinglé. »; « Non lu. » is the message of the toggle on a read item, which the block never shows: every item of « À lire » is to read); an item marked read leaves the block, the next one comes up (RG-100), and « Annuler » brings it back as it was, to read, without position nor reading date (design D10). Annotate and correct open their sheet, without a message. Deleting is never a gesture (RG-79).
- **Every action without the gesture**: a long press on a card gives « Ouvrir » and every action, in the native iOS menu, with the titles and the order of the fiche's menu; VoiceOver gives them as custom actions on the card, and its focus goes to the card that takes the place of one that left. The fiche keeps its own menu.
- **The setting of the sides** (RG-135): a section « Gestes de « À lire » » in Réglages, under « Gestes de l'édition », one row per side, each opening the list of the five choices. Default: « Lu » on the right, « Épingler » on the left. The setting is the user's, on the server, the same on all his iPhones; changed online only; an iPhone offline keeps the last one it knows. Distinct from the setting of the editions (RG-134).
- **Shared swipe**: `useSwipe` and `SwipeRow` move from `features/edition/` to `src/ui/`, since two features use them (app/CLAUDE.md), with `useLineFocus` (VoiceOver's focus after a line leaves); `useSwipe` keeps its signature and options; `SwipeRow` takes a generic action (word, icon, colour, whether the row leaves) instead of an action of an event, and draws a rounded card as well as a line of a grouped list.
- **One stack for both settings**: the copy, the hooks, the section and the sheet of Réglages that hold the setting of the editions take « which setting » (`edition` or `item`) instead of being copied (design D4, D5).

## Non-goals

- Swipes anywhere else: « Reprendre la lecture » (« Annuler » after « Lu » could not bring back « En cours » and its position), the lists of the Bibliothèque (a `FlatList` outside `Screen`, to be done in a change of its own after daily use), the review.
- Deleting, reanalysing or retrying by a swipe or from the long-press menu of a card (they need the network and, for deletion, a confirmation: they stay on the fiche).
- More than one action per side; changing the setting offline.
- Any change to the swipe of the editions or to its setting.

## Capabilities

### New Capabilities

- `item-gestures`: the swipes on a card of « À lire », the long-press menu and the VoiceOver actions of a card, what each action does and how it is undone, and the per-user setting of the two sides, through the API and on the iPhone.

### Modified Capabilities

- `today`: a card of « À lire » keeps its label and offers the actions of its menu to VoiceOver; the swipes, the menu and what each action does are in `item-gestures`.
- `settings-screen`: the section « Gestes de « À lire » » and its sheet.
- `offline-cache`: the copy holds the swipe setting of the items, asked after each sync the server answered, as the setting of the editions, and an older copy keeps the setting of the editions it holds.
- `edition-gestures`: « Swipes are offered in the list of an edition only », whose scenario « À lire has no swipe » no longer holds, is replaced by « The setting of the edition swipes the lines of an edition only »: « À lire » follows its own setting, never the edition's.

## Impact

- **AI cost**: none. No call added or changed.
- **Private items**: none read or sent (RG-12). The writes are the existing item writes.
- **Data leaving the NAS**: none.
- **Persisted data**: one migration (number taken from `main` just before the merge, `00029` today): a table `item_gestures`, one row per user who changed the setting, none for the defaults. Not synced; nothing to backfill. On the iPhone, copy version 8: one table `gesture_settings` keyed by setting, which takes over the row of `gesture_setting` (the setting of the editions held is kept) and holds the setting of the items. The queue does not change version.
- **API contract**: `getItemGestures` and `setItemGestures`, `GET` and `PUT /api/item-gestures` (not under `/api/items/`, design D1), schemas `ItemGestures` and `ItemGestureAction` (`read`, `pin`, `annotate`, `correct`, `none`); next minor version (0.20.0 today). No new problem type.
- **Prompts and fiche schemas**: none.
- **Dependencies, environment variables, `infra/`**: none. The haptic tick of `useSwipe` comes with the session `ui-touch-ups` (`expo-haptics`), merged first; this change does not add it.
- **Coordination**: `ui-touch-ups` edits `features/edition/useSwipe.ts` without changing its options; its PR merges first, then this branch is rebased and moves the file.
- **User QA: no** (Ghislain checks by daily use, then sends his feedback).

# Tasks

Before starting: read proposal.md, design.md (D1 to D4) and the delta of `library`.

## 1. The rule

- [x] 1.1 `docs/metier.md`: RG-137 completed, with the date and the change.

## 2. The app

- [x] 2.1 Tests first, one per scenario, named after it, seen failing: `rowDeletion.test.tsx`; `rowMenu.test.tsx`, `itemActions.test.ts` and `menuAccessibility` follow the menu.
- [x] 2.2 `deleteAction` (D1), `subtitle` of `ContextMenu` and of VoiceOver (D4).
- [x] 2.3 `leaveCopy` shared with the fiche, `useItemDeletion` (D2), the row and the focus (D3).

## 3. Integration

- [x] 3.1 Docs: `docs/spec-v1.md` (long press on a row), `docs/dev/conventions-app.md`, `docs/backlog.md` (E10-28).
- [x] 3.2 Simulator iPhone 18 Pro: the menu of a row, online and offline, the question, the row that folds. Done, 31 December 2026, with 2,319 fictional items: the line is last and red, grey with its reason offline; the row folds about half a second after « Supprimé. ». The results of a search are the same rows, held by a test.
- [x] 3.3 `make check`, `code-reviewer` on the uncommitted diff, `/opsx:verify`. Done, 31 December 2026: 9,130 app tests green, the other targets too; six findings of the review, none blocking, all corrected, the focus of VoiceOver first (D3).
- [x] 3.4 `/dod-check` passes.

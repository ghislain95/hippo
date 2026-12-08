# Tasks

## 1. Corriger from the review

- [x] 1.1 Write `app/src/features/review/correct.test.tsx`, one failing test per scenario of the delta `review-screen` (menu and VoiceOver actions, Ouvrir, Corriger opens the sheet, Annuler, correction online, correction offline, private item); verify they fail for the missing actions
- [x] 1.2 Add the texts `Ouvrir` and `Corriger…` to `features/review/texts.ts` and the context menu on `ReviewItemRow` (design D1 to D3: `ui/ContextMenu`, `menuAccessibility`, `role`, flattened style, pressed state); verify the tests of 1.1 and the existing review tests pass, and `menuChildStyles()` holds one plain object per card
- [x] 1.3 Update the docs the gesture touches: `docs/backlog.md` E5-06 (« Corriger… » done, QA points), the code comments of the review naming the gesture; verify no doc still says « Corriger… » is missing from the review

## 2. Integration checks

- [x] 2.1 `make check` green
- [x] 2.2 `code-reviewer` pass on the uncommitted diff, plus `/web-design-guidelines` on the review files; findings fixed
- [x] 2.3 Simulator check on the iPhone 18 Pro: long press on a card of the review, menu, « Corriger… », sheet, card after « OK »
- [x] 2.4 `/opsx:verify` passes
- [x] 2.5 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)

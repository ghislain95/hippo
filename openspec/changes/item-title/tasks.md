# Tasks

Each test is named after its scenario, written first and seen to fail. On the Mac, only the tests of the files changed, one jest at a time, `--maxWorkers=2`; the full suites run once, in group 5.

## 1. The contract

- [ ] 1.1 `api/openapi.yaml` (D4), then `make generate`; `make lint-api`, `make check-generated`.

## 2. The server

- [ ] 2.1 Migration `00040_item_title.sql` and its test (D1).
- [ ] 2.2 Failing tests, then `EditItem` and `internal/editing` (D2): every scenario of « The title can be corrected and put back ».
- [ ] 2.3 Failing tests, then the extraction, the analysis, the changed note and the deletion (D2).
- [ ] 2.4 Failing canary tests, then `hippoTitle` in every read that leaves (D3): the scenarios of `item-analysis`.
- [ ] 2.5 The export and the search: their test.

## 3. The queue of the iPhone

- [ ] 3.1 Failing tests, then the kind `title`: queue, its new version, overlay, `setTitle`, `isUndoable` (D5).

## 4. The fiche

- [ ] 4.1 Failing tests, then `useLift`, `LiftedPassage`, `PassageActions` and `EditBar` (D6).
- [ ] 4.2 Failing tests, then the title of the fiche, its mark and « Remettre » (D7), « Modifier le titre » in the menu.
- [ ] 4.3 Failing tests, then the mascot, the drawn stroke, reduced motion, VoiceOver and the largest sizes (D8, D9).

## 5. Integration checks

- [ ] 5.1 The simulator, iPhone 18 Pro, in production mode: light, dark, reduced motion, largest text, offline, a title of 300 characters, a fiche scrolled half past its title.
- [ ] 5.2 Whole suites, `make check`.
- [ ] 5.3 `code-reviewer`, then `/opsx:verify`.
- [ ] 5.4 Documentation: glossary, `docs/spec-v1.md`, `docs/dev/conventions-app.md`, backlog.
- [ ] 5.5 `/dod-check`, archive, post-archive.

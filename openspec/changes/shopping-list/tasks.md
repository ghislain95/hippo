# Tasks

## 1. Rules

- [x] 1.1 Add RG-109 to `docs/metier.md`; complete RG-79, RG-98, RG-102, RG-108, RG-131; the vocabulary in `docs/glossary.md`

## 2. Server, contract first

- [ ] 2.1 The two operations and their schemas in `api/openapi.yaml`; `make generate`
- [ ] 2.2 The migration (D1), its test, and the shared cases `shopping-changes.json`
- [ ] 2.3 `internal/store/shopping.go`: read and change the list (D1, D2)
- [ ] 2.4 `checkNested` goes down an object, with a test per refused body (D2)
- [ ] 2.5 The handlers, with the scenarios of `shopping-list`, and the sweep (RG-90, RG-12)
- [ ] 2.6 `docs/spec-v1.md` (routes, tables), `docs/dev/conventions-backend.md` if a convention changes

## 3. The list in the copy and the queue

- [ ] 3.1 The migrations of the copy and of the queue, `openCopy` and `openQueue` (D3)
- [ ] 3.2 `applyChange`, on the shared cases; `ShoppingQueue`
- [ ] 3.3 The sending and the reading, with the scenarios of `offline-writes`
- [ ] 3.4 `docs/dev/conventions-app.md` (« Copie locale ») and `docs/spec-v1.md` (« File d'écritures »)

## 4. Screens

- [ ] 4.1 `rows.ts` (D4) and `aisles.ts` (D5), on tables
- [ ] 4.2 The list, its field, its gestures, its empty states (D7)
- [ ] 4.3 The sheet and the button of the fiche; the portions of the list (D6)
- [ ] 4.4 The row of the library
- [ ] 4.5 `docs/spec-v1.md` (« Bibliothèque », « Fiche », « Liste de courses »), `docs/dev/conventions-app.md`

## 5. End

- [ ] 5.1 Check on the iPhone 18 Pro simulator with a local backend: light and dark, large text, without network, a long list
- [ ] 5.2 `make check`; `code-reviewer` on the uncommitted diff and `/web-design-guidelines`; `/opsx:verify`
- [ ] 5.3 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)

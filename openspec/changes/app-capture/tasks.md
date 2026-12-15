# Tasks

Each scenario of the deltas has one test named after it (docs/dev/testing.md). Tests first in each group. No contract, migration of the server nor generated code changes.

## 1. Queue version 2

- [x] 1.1 Failing tests: the v1 queue keeps its pending pin and takes a capture; newer version and failed migration recreate; another token empties the captures
- [x] 1.2 `queueSchema.ts`: migration list, `captures` table (D1), captures emptied with the fingerprint (D8)
- [x] 1.3 `ulid.ts` with its tests (D2): shape, extension's example, two ids in one millisecond
- [x] 1.4 `CaptureQueue`, beside `WriteQueue`: insert, list, mark attempted, accept with the item id, refuse, remove, drop accepted captures
- [x] 1.5 Docs: `spec-v1.md` « File d'écritures » (version 2, table, migration), `conventions-app.md` « Copie locale »

## 2. Files and upload

- [x] 2.1 Fakes: `expo-file-system` gains `copy`, `size`, listing and `upload` (recorded with its parts, scriptable answers); `expo-image-picker`
- [x] 2.2 Failing tests then `captureFiles.ts` (D7): copy, size, delete, launch sweep, picker folder emptied
- [x] 2.3 Failing tests then `api/upload.ts` (D4): parts, token, neutral name, abort, status and body answered
- [x] 2.4 `app.config.ts`: the picker's plugin without any permission; `expo-image-picker` in the mocks of jest
- [x] 2.5 Docs: `conventions-app.md` « Données » and « Dépendances », `app/CLAUDE.md`

## 3. Replay and engine

- [x] 3.1 Failing tests of the `offline-writes` delta: order, bodies, lost answer, replay after a deletion, refusals kept, kept for later, bounds of 15 s and 330 s, accepted image's file, private capture, logs
- [x] 3.2 `replay.ts`: captures after writes, answers of D3, `attempted` before sending (D5), in-flight id (D9)
- [x] 3.3 `sync.ts`: `capture`, `removeCapture`, notices, accepted captures dropped, launch sweep
- [x] 3.4 Docs: `spec-v1.md` « File d'écritures » (rejeu des captures, tableau des réponses)

## 4. The Capture sheet

- [ ] 4.1 Failing tests then `captureForm.ts` (pure): validity, sizes, formats, what is captured
- [ ] 4.2 Failing tests of the sheet's scenarios (`capture-screen` delta) on the real routes (`renderApp`)
- [ ] 4.3 `CaptureScreen` and its three forms, « Coller », the picker, « Privé », « Abandonner la capture ? », the route and its header (D11)
- [ ] 4.4 « Capturer » before « Réglages » in `TabStack`, with the two scenarios of the `app-shell` delta
- [ ] 4.5 Docs: `spec-v1.md` « Capture », glossary (the Capture sheet), `conventions-app.md` « Routes et navigation »

## 5. « À envoyer » and the notices

- [ ] 5.1 Failing tests of the block, the line's choices, the duplicate, the lost image, and the `today` and `library` deltas
- [ ] 5.2 `ToSendBlock` with its four states and its choices (copy, remove)
- [ ] 5.3 The block in Aujourd'hui (outside the copy's gate) and in the library (without search nor filter)
- [ ] 5.4 `CaptureNotices`: duplicate with « Ouvrir », lost image
- [ ] 5.5 Docs: `spec-v1.md` (Aujourd'hui, Bibliothèque), backlog notes for the grouped QA (« Envoyée », formats refused)

## 6. Integration

- [ ] 6.1 `make check` green; `make doctor-app-versions` green
- [ ] 6.2 `code-reviewer` on the uncommitted diff and `/web-design-guidelines` on the screens; findings fixed
- [ ] 6.3 `make build-ios-sim`, then on the iPhone 18 Pro simulator with a local backend: the three forms, the picker and its original HEIC, a real multipart upload, offline then back, a refusal, a duplicate, the swipe over a started capture, light and dark
- [ ] 6.4 `/opsx:verify`
- [ ] 6.5 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)

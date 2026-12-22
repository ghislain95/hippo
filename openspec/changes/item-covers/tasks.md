# Tasks

Tests come first in each group and carry the names of their scenarios. No test asks a real site.

## 1. Contract, migration, generated code

- [ ] 1.1 `api/openapi.yaml` `0.25.0` (D8): `Cover`, `cover` on `Item` and `ItemSummary`, the description of `getAsset`; `make generate`; the names generated checked (`ScreenOutcome` has a value `cover`); `make lint-api`
- [ ] 1.2 `00034_item_covers.sql` (D1) with its migration test. Scenario: « The update of the covers brings no item again »

## 2. Store and API

- [ ] 2.1 `store`: `KeepCover`, `WriteNoCover` (`none`, `later` and its tries), `LinksWithoutCover`, `ServedImage`; `Cover` without path on `Item` and `ItemSummary`, loaded one query per page. `user_id` everywhere
- [ ] 2.2 `httpapi`: `cover` in list, detail and sync; `GetAsset` through `ServedImage`. Scenarios of « An item carries its cover » and « A cover is served to its owner only »; the isolation sweep gets a cover
- [ ] 2.3 `DeleteItem`, `editing.Delete`, `AssetPaths`, `removeOrphanImages` (D6). Scenarios: « Deleting an item removes its cover », and the modified « Orphan image files are removed at start-up »
- [ ] 2.4 Backup and export, no code expected. Scenarios of « Covers are backed up and not exported »

## 3. The cover of a new link

- [ ] 3.1 The address in the reading child (D2): `readMeta`, `readInstagram`, the YouTube player data; `childResult.cover`. Table tests on fictional pages, hostile addresses included
- [ ] 3.2 The look after `WriteExtraction` (D3, D4): download, copy, 200-pixel rule, file, row; the interfaces `CoverFiles` and the copier, wired in `cmd/hippo` with the limits of D5. Scenarios of « The cover of a link is the image its page gives », « A cover never delays nor fails an extraction », « The address of an image follows the network policy », « One small copy is kept and never the original », « An item deleted during the download keeps no cover »
- [ ] 3.3 The log line. Scenario: « Cover logs hold no content »
- [ ] 3.4 Measured on fictional photos and written in design.md: the weight of a copy, and the memory of the child at 8 million pixels (JPEG, progressive JPEG, PNG), with a test that a refusal by memory gives `none`

## 4. No cover to an AI

- [ ] 4.1 `internal/httpapi`, from the capture to the services (D10): scenarios of « No cover ever reaches an AI »; the test seen failing once with a cover put in `assets`
- [ ] 4.2 The scenario modified in `reel-screen`: « No file remains after a screen reading »

## 5. The links already there

- [ ] 5.1 `Worker.CatchUp` (D7): order, bounds, pause, captures first, Instagram's turn, three failures; the injected clock. Scenarios of « Links already there are looked at once by night »
- [ ] 5.2 `cmd/hippo`: 00:30 Paris by `schedule.Run`, stopped with the service

## 6. The app

- [ ] 6.1 `coverOf`, `summaryOf`, the builders of the copy; a copy without the member
- [ ] 6.2 `CoverImage` (D9). Scenarios of « A cover that is not loaded says nothing »
- [ ] 6.3 `ItemCard`, `ItemRow`, `FicheScreen`. Scenarios of « The app shows the cover where the item already stands »; the reading position restored under a cover
- [ ] 6.4 One grouped look on the simulator (iPhone 18 Pro), local backend, fictional data: lists and fiche, light and dark, largest text, offline; then shut down

## 7. Docs

- [ ] 7.1 `docs/metier.md`: RG-147 and the amendments of RG-23, RG-63, RG-91, RG-92, RG-107, word for word from design.md
- [ ] 7.2 `docs/glossary.md`: « Couverture » (« Vocabulary » of design.md), « Copie de l'image » (a second use), the outcomes of a cover
- [ ] 7.3 `docs/spec-v1.md`: data model (`item_covers`, and the sentence on `assets` and RG-23), extraction (« L'image d'aperçu de RG-23 n'est pas récupérée » replaced, the catch-up and its bounds), écran des reels, API (reading an image, orphan files), sync, export, app (cards, rows, fiche, offline), nightly schedule, risks
- [ ] 7.4 `docs/dev/conventions-backend.md` (outgoing HTTP, image files, `depguard` note, `AssetPaths`), `docs/dev/conventions-app.md` (Images, `features/covers`), `docs/dev/testing.md` (the mandatory test of RG-12 for covers), `docs/backlog.md` (E10-02)
- [ ] 7.5 `docs/adr/0054-couverture-d-un-element.md`, its row in the index and the status lines of ADR-0008 and ADR-0050: written with this design; read again against the code

## 8. End

- [ ] 8.1 `make check` green; `code-reviewer` and `/web-design-guidelines` on the diff, findings settled; `/opsx:verify`
- [ ] 8.2 Purpose of `item-covers` written at the archive; `/opsx:archive` and post-archive
- [ ] 8.3 Just before the merge: `main` merged into the branch; migration, contract version, ADR, RG and story numbers settled against `main` and the open pull requests
- [ ] 8.4 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

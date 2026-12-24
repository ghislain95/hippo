# Tasks

Failing tests first in each group (« Write each scenario's test first and see it fail »). Test images are drawn by the code or are those of `backend/testdata/images`: nothing personal.

## 1. The words

- [ ] 1.1 `docs/metier.md`: the precision of RG-147 (text in `proposal.md`). `docs/glossary.md`: « Couverture » and « Copie de l'image ».
- [ ] 1.2 `api/openapi.yaml`: descriptions of `Cover` and of the two `cover` properties (D7), then `make generate`.

## 2. One large child at a time

- [ ] 2.1 Failing tests in `cmd/hippo`: a second large copy starts once the first has ended, a grab waits for a copy, a wait stops with its context and gives `ErrStopped` of the right package, the turn is given back after a failure.
- [ ] 2.2 `turn.go`; the copiers and the grabber of the analysis take their turn (`main.go`, `analysis.go`: a copier instead of `CopierCommand`) (D4).
- [ ] 2.3 `docs/dev/conventions-backend.md` (« Processus enfants »: which children are large, and their turn).

## 3. The copy after the capture

- [ ] 3.1 Failing store tests: `KeepCover` and `WriteNoCover` accept an image and refuse a note, a deleted or a queued one; `ImageToCopy` gives the first image; neither answers for another user (RG-90); `LinksWithoutCover` still gives links only. Then `coverable` and `ImageToCopy`.
- [ ] 3.2 Failing worker tests: « A captured photo has its small copy », « Each format captured has its copy », « A capture does not wait for its copy », « An image without a usable copy keeps none ». Adapt « What has no page image asks for none ».
- [ ] 3.3 `CapturedLimits`, `CoverFiles.Open`, `CoverOptions.Captured`, `coverOf` for an image, `keepCopy` with its copier (D1 to D3); the assembly in `main.go`, in the turn. The log test « Cover logs hold no content » gets a captured image.
- [ ] 3.4 `docs/spec-v1.md`: the section and the table of the covers, `item_covers`, the assets route. `docs/dev/conventions-backend.md` (« Fichiers des images », the covers).

## 4. The images already there

- [ ] 4.1 Failing store test of `NextImageWithoutCover`: order, tries, two users, deleted and queued items; then the query.
- [ ] 4.2 Failing worker tests: « A night copies the twenty newest images », « The images of before need no network », « A night cut short goes on the next one », « An image the NAS fails to copy does not hold back the others », « A stop during the copy leaves the image to the night », « The first image of an item is the one copied ».
- [ ] 4.3 `NightImages` and the images before the links in `catchUp` (D5).
- [ ] 4.4 `docs/spec-v1.md` (the night), `docs/runbook-nas.md` (« Couvertures de la nuit »: up to 40 lines, and what `none` means for an image).

## 5. What must hold from the capture to the app

- [ ] 5.1 Tests in `httpapi`: « The analysis of a captured image does not hold its cover », « A private image has its cover », « Only the cover of an image changes », « Deleting a captured image removes its two files », « The export holds no cover ». The first is seen red with the cover put in `assets`.
- [ ] 5.2 App tests: « A captured image keeps its own image on its fiche », with and without a cover; one card of Aujourd'hui and one of the review with an image that has a cover. No app code; if some is needed, `design.md` D6 is wrong: stop and correct it.
- [ ] 5.3 `docs/dev/testing.md` (the RG-12 line of the covers), `docs/dev/conventions-app.md` (the covers), `docs/spec-v1.md` (« Couverture d'un lien dans l'appli »), `docs/backlog.md` (E10-11).

## 6. Integration checks

- [ ] 6.1 `make check` is green.
- [ ] 6.2 `code-reviewer` on the uncommitted diff, findings settled.
- [ ] 6.3 `/opsx:verify`: every scenario of the deltas named by a test. At the archive, the Purpose of `item-covers` and its definition of a cover name the captured image.
- [ ] 6.4 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)

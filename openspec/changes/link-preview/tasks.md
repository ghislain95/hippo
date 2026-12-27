# Tasks

Before starting: read RG-154, RG-12, RG-38, RG-147, ADR-0058, proposal.md and design.md. Every scenario gets one test named after its title. Nothing asks Reddit, in a test or by hand: fictional addresses and pictures only. `make generate` after the contract; the contract comes first.

## 1. Backend

- [x] 1.1 `PUT /api/items/{item_id}/share-preview`: contract, generated code, transfer bounds (D1).
- [x] 1.2 The transaction that keeps a preview and queues an analysed item once (D1, D2); the scenarios of `share-preview`.
- [x] 1.3 The picture in the request of a link (D4); the scenarios of `item-analysis`, those of a private item first.
- [x] 1.4 The cover made from the preview, at once and by night (D5); the scenarios of `item-covers`.
- [x] 1.5 A case of the eval set may hold a picture on a link (`internal/promptev`).
- [x] 1.6 A preview that comes after its request was made waits for the next night (D2); its two scenarios.

## 2. App

- [x] 2.1 The preview on top of the fiche, the origin and the advice (D6); the scenarios of `item-fiche`.

## 3. Share extension

- [x] 3.1 `RedditAddress`, from the trial branch, with the cases of the backend (D8).
- [x] 3.2 What is sent, to whom and when, in `Core` with its tests: the id answered, the request, the refusals (D8); the scenarios of `share-extension`.
- [x] 3.3 The preview and its request outlive the sheet (D8).

## 4. Docs

- [x] 4.1 ADR-0058; RG-12, RG-38, RG-63, RG-91, RG-92, RG-145, RG-147 and RG-154 in `docs/metier.md`; the glossary.
- [x] 4.2 `docs/spec-v1.md`, `docs/prompt/system-prompt.md` outside the prompt itself, `docs/prompt/eval-set.md`, `docs/dev/conventions-backend.md`, `docs/dev/conventions-app.md`.

## 5. Integration

- [ ] 5.1 `code-reviewer`, `/opsx:verify`, the targets of `make check` one by one, `make build-ios-sim`.
- [x] 5.2 The paid trial on fictional pictures (cases 90 to 93 of the eval set), $0.05 at most, once `capture-note` is merged (agreed by Ghislain on 26 December 2026): $0.0076, one fiche takes « 0 commentaires » for a fact.
- [x] 5.2a The line `aperçu_de_partage` of the message (choice of Ghislain, design D4), with its test, and the lists of forbidden words of the four cases.
- [x] 5.2b The second paid trial, launched by Ghislain on 27 December 2026: $0.0193, one fiche of twelve still takes « 0 commentaires » for a fact, every other threshold holds.
- [x] 5.2c The line of the votes and the comments out of the copy of a preview (choice of Ghislain, design D4), its scenarios first; the two expectations that refused good fiches loosened (his choice too).
- [x] 5.2d The third paid trial, launched by Ghislain on 27 December 2026: $0.0192, no blocking failure, every threshold holds.
- [ ] 5.3 `/dod-check`; the pull request without auto-merge, seen on the simulator before the merge.

# Tasks

Before starting: read RG-154, RG-12, RG-38, RG-147, ADR-0058, proposal.md and design.md. Every scenario gets one test named after its title. Nothing asks Reddit, in a test or by hand: fictional addresses and pictures only. `make generate` after the contract; the contract comes first.

## 1. Backend

- [ ] 1.1 `PUT /api/items/{item_id}/share-preview`: contract, generated code, transfer bounds (D1).
- [ ] 1.2 The transaction that keeps a preview and queues an analysed item once (D1, D2); the scenarios of `share-preview`.
- [ ] 1.3 The picture in the request of a link (D4); the scenarios of `item-analysis`, those of a private item first.
- [ ] 1.4 The cover made from the preview, at once and by night (D5); the scenarios of `item-covers`.
- [ ] 1.5 A case of the eval set may hold a picture on a link (`internal/promptev`).

## 2. App

- [ ] 2.1 The preview on top of the fiche, the origin and the advice (D6); the scenarios of `item-fiche`.

## 3. Share extension

- [ ] 3.1 `RedditAddress`, from the trial branch, with the cases of the backend (D8).
- [ ] 3.2 What is sent, to whom and when, in `Core` with its tests: the id answered, the request, the refusals (D8); the scenarios of `share-extension`.
- [ ] 3.3 The preview and its request outlive the sheet (D8), after the second trial.

## 4. Docs

- [x] 4.1 ADR-0058; RG-12, RG-38, RG-63, RG-91, RG-92, RG-145, RG-147 and RG-154 in `docs/metier.md`; the glossary.
- [ ] 4.2 `docs/spec-v1.md`, `docs/prompt/system-prompt.md` outside the prompt itself, `docs/prompt/eval-set.md`, `docs/dev/conventions-backend.md`, `docs/dev/conventions-app.md`.

## 5. Integration

- [ ] 5.1 `code-reviewer`, `/opsx:verify`, the targets of `make check` one by one, `make build-ios-sim`.
- [ ] 5.2 The paid trial on fictional pictures, $0.05 at most, once `capture-note` is merged (agreed by Ghislain on 26 December 2026).
- [ ] 5.3 `/dod-check`; the pull request without auto-merge, seen on the simulator before the merge.

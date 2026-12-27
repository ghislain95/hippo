# Tasks

Ghislain chose on the mock-up on 25 December 2026 (`proposal.md`, « Decided by Ghislain »). No contract, no migration, nothing to generate. Each group is a commit of its own, read by `code-reviewer` first.

## 1. The two warnings

- [x] 1.1 Failing tests: « The card of a failure is seen on the page », « The card of a disagreement is seen on the page ».
- [x] 1.2 `FeedTrouble`, `Disagreement` (D7).

## 2. « Nouvelles suivies »

- [x] 2.1 `story-thread.svg`, `make art`, its test against `mornings.ts`.
- [x] 2.2 Failing tests, pure: the window, the dots, a stopped story, a story not read, the change of hour.
- [x] 2.3 Failing tests on the screen: the scenarios of « Each story shows its mornings on a thread of ink ».
- [x] 2.4 `mornings.ts`, `StoryThread`, `FollowCard` (D1, D2).

## 3. « Ta veille »

- [x] 3.1 Failing tests, pure: `placeAt`, the weights and their places.
- [x] 3.2 Failing tests on the screen: the scenarios of « The topics are cards in their colour » and « The weight of a topic is set by the finger on its card ».
- [x] 3.3 `useWeight`, `gauge.ts`, `useGaugePan`, `InkGauge`, `WeightGauge`, `FilledCard`, `ProposedCard` (D3, D4).

## 4. The card of a proposal

- [x] 4.1 Failing tests: the scenarios of « The card of a proposal shows the items it is about » and « The name of a proposal is changed on its card ».
- [x] 4.2 `useProposalItems`, `ProposalFan`, `ProposalName`; `locked` in `CardDeck` (D5, D6).

## 5. Documentation

- [x] 5.1 `docs/metier.md` (RG-141, dated), `docs/glossary.md`, `docs/dev/conventions-app.md`, `docs/spec-v1.md`, `app/art/README.md`.
- [x] 5.2 `docs/backlog.md` (E10-16) at the archive only.

## 6. Integration checks

- [x] 6.1 The whole suite of the app once, then what is left of `make check`.
- [x] 6.2 `code-reviewer`, `/web-design-guidelines` and `/review-animations`, findings settled.
- [x] 6.3 `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 6.4 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)

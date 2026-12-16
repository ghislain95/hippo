# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Merging a proposal goes through Explorer's merge sheet and stays shown`
- TO: `### Requirement: Merging a proposal goes through the library's merge sheet and stays shown`

## MODIFIED Requirements

### Requirement: Merging a proposal goes through the library's merge sheet and stays shown
« Fusionner » SHALL open the merge sheet of the proposal, with the targets and the confirmation that the shelves of the library offer; once the merge is answered `200`, the proposal SHALL stay in place, in green, with « ✓ Fusionnée » or « ✓ Fusionné », « {source} → {target} » and « {n} éléments passés dans {target} », n being the count the review answered (RG-72, RG-74, RG-98).

#### Scenario: Merging a proposed type shows where it went
- **GIVEN** a copy holding the proposed type `video_guide` named Guide vidéo and the type `tutorial` named Tuto, and the review screen showing Guide vidéo with `item_count` 4
- **WHEN** « Fusionner » is pressed on it, Tuto chosen, « Fusionner » confirmed, and the server answers `200` with Tuto
- **THEN** the server received `POST /api/content-types/video_guide/merge` with the body `{"target_key":"tutorial"}`, the sheet is closed, and the review shows « ✓ Fusionné », « Guide vidéo → Tuto » and « 4 éléments passés dans Tuto »

#### Scenario: Merging a proposed category shows where it went
- **GIVEN** a copy holding the proposed subcategory Kubernetes, id 7, and the root Infra & DevOps, id 3, and the review screen showing Kubernetes with `item_count` 3
- **WHEN** « Fusionner » is pressed on it, Infra & DevOps chosen, « Fusionner » confirmed, and the server answers `200` with Infra & DevOps
- **THEN** the server received `POST /api/categories/7/merge` with the body `{"target_id":3}`, and the review shows « ✓ Fusionnée », « Kubernetes → Infra & DevOps » and « 3 éléments passés dans Infra & DevOps »

#### Scenario: A cancelled merge leaves the proposal as it was
- **GIVEN** the review screen showing the proposed type Guide vidéo
- **WHEN** « Fusionner » is pressed, Tuto chosen, then « Annuler » in the confirmation, then the sheet closed
- **THEN** nothing was sent and Guide vidéo still shows its three buttons

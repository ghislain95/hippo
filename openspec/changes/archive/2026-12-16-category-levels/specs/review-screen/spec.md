# review-screen Specification (delta)

## MODIFIED Requirements

### Requirement: The proposals come first, each with its reason and three gestures
The screen SHALL show, in a section « Propositions » before the items, every proposed category then every proposed content type the review answered, in its order: « Catégorie proposée » or « Type proposé », the name, a line with the path of the category it is under and its count (« Sous Infra & DevOps · 3 éléments », « 4 éléments · fiche générique »), the AI's reason in quotes when it has one, and the buttons « Accepter », « Renommer », « Fusionner » (RG-70, RG-72, RG-73).

#### Scenario: A proposed subcategory is shown with its root, count and reason
- **GIVEN** a copy holding the root Infra & DevOps, and a review answering the proposed subcategory Kubernetes under it, with `item_count` 3 and the reason « Plusieurs éléments portent sur l'orchestration de conteneurs. »
- **WHEN** the review screen is shown
- **THEN** « Propositions », « Catégorie proposée », « Kubernetes », « Sous Infra & DevOps · 3 éléments », « « Plusieurs éléments portent sur l'orchestration de conteneurs. » » and the three buttons « Accepter », « Renommer », « Fusionner » are visible

#### Scenario: A proposed type is shown with its count and generic fiche
- **GIVEN** a review answering the proposed type `video_guide` named Guide vidéo with `item_count` 4 and the reason « Vidéos pas à pas, différentes d'un tuto écrit. »
- **WHEN** the review screen is shown
- **THEN** « Type proposé », « Guide vidéo », « 4 éléments · fiche générique » and « « Vidéos pas à pas, différentes d'un tuto écrit. » » are visible, with the three buttons

#### Scenario: A proposed root category and a proposal without reason
- **GIVEN** a review answering the proposed root category Jardin with `item_count` 1 and no reason
- **WHEN** the review screen is shown
- **THEN** « Jardin » and « 1 élément » are visible, and no reason line is shown for it

#### Scenario: Categories come before types, in the order answered
- **GIVEN** a review answering the proposed categories Kubernetes then Jardin, and the proposed type Guide vidéo
- **WHEN** the review screen is shown
- **THEN** the proposals are shown in the order Kubernetes, Jardin, Guide vidéo, before the section « Rangés cette nuit »

#### Scenario: Without any proposal there is no Propositions section
- **GIVEN** a review answering two items and no proposal
- **WHEN** the review screen is shown
- **THEN** « Propositions » is absent and the two items are shown

#### Scenario: A proposed category under a subcategory shows the path above it
- **GIVEN** a copy holding Tech and its subcategory Infra & DevOps, and a review answering the proposed category Kubernetes under Infra & DevOps, with `item_count` 3
- **WHEN** the review screen is shown
- **THEN** « Sous Tech › Infra & DevOps · 3 éléments » is visible

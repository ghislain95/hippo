## MODIFIED Requirements

### Requirement: The recipe template shows every part of its fiche
A fiche of template `recipe` SHALL show its portions in the control of `recipe-portions`, « Préparation » and « Cuisson » (in minutes, « N min ») when not null, « Ingrédients » with each quantity, name and note, the « Étapes » numbered and « Conseils », every text and number as written until the portions are changed, an empty list or a null time without its label (RG-40, RG-41, RG-42, RG-43, RG-108, ADR-0011).

#### Scenario: A recipe fiche is shown whole
- **GIVEN** an item whose fiche is the `recipe` example
- **WHEN** its fiche is opened
- **THEN** « Portions » « 2 personnes », « Préparation » « 5 min », « Cuisson » « 10 min », every ingredient with its quantity and its note, the steps numbered 1 to 3 and « Conseils » with its text are visible

#### Scenario: Unknown times are left out
- **GIVEN** the `recipe` example with `servings`, `prep_minutes` and `cook_minutes` null and no tip
- **WHEN** its fiche is opened
- **THEN** neither « Préparation », « Cuisson » nor « Conseils » is visible, and « Portions non précisées » is

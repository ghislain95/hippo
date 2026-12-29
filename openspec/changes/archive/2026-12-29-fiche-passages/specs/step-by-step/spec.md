## ADDED Requirements

### Requirement: Pas à pas follows the steps of the user
« Pas à pas » SHALL go through the steps and the ingredients as the user changed, added or removed them, and SHALL NOT let a passage be changed. A change of the user SHALL NOT forget the page left (RG-150, RG-164).

#### Scenario: The steps are those of the user
- **GIVEN** the `recipe` example with its first step changed, one added after it and the last removed
- **WHEN** « Pas à pas » is gone through
- **THEN** its three steps are the first as changed, the added one, then the second of Hippo

#### Scenario: A change keeps the page
- **GIVEN** « Pas à pas » closed on « Étape 2 sur 3 »
- **WHEN** the third step is changed
- **THEN** « Reprendre à l'étape 2 » is still offered

#### Scenario: Fewer steps than the page left
- **GIVEN** « Pas à pas » closed on « Étape 3 sur 3 »
- **WHEN** a step is removed, then « Pas à pas » opened
- **THEN** « Étape 2 sur 2 » is shown

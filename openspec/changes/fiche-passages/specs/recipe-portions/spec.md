## ADDED Requirements

### Requirement: The portions follow the ingredients of the user
The quantities shown at other portions SHALL be computed from the ingredients as the user changed, added or removed them, and a quantity typed by the user SHALL be read as one of Hippo. While other portions are shown, the field of a quantity SHALL hold the one written for the portions of the recipe, and say for how many it is (RG-108, RG-164).

#### Scenario: A quantity of the user is recalculated
- **GIVEN** the `recipe` example for two, « spaghetti » changed to 250 g
- **WHEN** « 4 personnes » is chosen
- **THEN** « 500 g » is visible

#### Scenario: The field says for how many
- **GIVEN** the `recipe` example shown for « 4 personnes », « 400 g » of spaghetti
- **WHEN** « Modifier » is pressed on it
- **THEN** the field holds « 200 g », with « Pour 2 personnes »

#### Scenario: A quantity that is not read keeps its text
- **GIVEN** an ingredient changed to « une belle poignée »
- **WHEN** the portions are raised
- **THEN** it reads « une belle poignée », as a quantity of Hippo that is not read

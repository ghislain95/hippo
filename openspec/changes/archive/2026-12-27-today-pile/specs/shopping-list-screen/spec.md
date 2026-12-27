## MODIFIED Requirements

### Requirement: The list says what it is worth
The list SHALL show the sync line when it has something to say, and how many changes wait for the network; empty, « Rien à acheter » with « Voir les recettes » when the copy holds a recipe; never received, « Liste pas encore reçue » instead, and lines can be typed all the same (RG-97, RG-102, RG-109).

#### Scenario: Changes that wait are counted
- **GIVEN** a list and no network
- **WHEN** two rows are ticked
- **THEN** « 2 changements à envoyer » is shown, and gone once the server accepted them

#### Scenario: An empty list leads to the recipes
- **GIVEN** an empty list received and a recipe in the copy
- **WHEN** the list is opened and « Voir les recettes » pressed
- **THEN** « Rien à acheter » was shown, and the list of the type Recette is open

#### Scenario: A list never received does not say that there is nothing to buy
- **GIVEN** a copy that never received the list, and no network
- **WHEN** the list is opened, then « café » typed
- **THEN** « Liste pas encore reçue » was shown without « Rien à acheter », and Café is shown

#### Scenario: A list up to date starts with its field
- **GIVEN** a list received, up to date, without any change that waits
- **WHEN** it is opened
- **THEN** neither the state of the sync nor a count is shown, and no room is kept for them above the field

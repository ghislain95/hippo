# Spec delta: shopping-list-screen

## ADDED Requirements

### Requirement: The sea of the list rises as things are taken
The list SHALL open on a sea, under the sky of the hour, whose level is the share of its rows that are ticked. On the water SHALL be written how many are left, « à prendre », and for how many recipes when there are some; « Tout est pris » once all are ticked, « Rien à acheter » when the list is empty, « Liste pas encore reçue » when it was never received. A tick SHALL make the sea rise in 900 ms and the number roll, and taking it back SHALL make it go down, from where it is. Once all is taken, the mascot SHALL come out of the water. What is written SHALL be readable at 4.5:1 at every level, hour and text size. The level SHALL be there at once when the screen is drawn, and with reduced motion (RG-109, ADR-0051).

#### Scenario: The sea rises with each thing taken
- **GIVEN** a list of six rows of two recipes, none ticked
- **WHEN** it is opened, then a row is pressed
- **THEN** the water said « 6 à prendre » and « pour 2 recettes », then says « 5 à prendre », and its level goes up by a sixth of its way

#### Scenario: The mascot comes out once all is taken
- **GIVEN** a list of two rows, one ticked
- **WHEN** the other is pressed, then pressed again
- **THEN** « Tout est pris » is written and the mascot is out of the water, then « 1 à prendre » and it is under it again

#### Scenario: A list half taken opens at its level
- **GIVEN** a list of four rows, two ticked
- **WHEN** it is opened
- **THEN** the sea is halfway from its first image

#### Scenario: The sea changes at once with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** a row is pressed
- **THEN** the sea is at its new level at once, and the mascot, once all is taken, is simply there

### Requirement: Each aisle has its look
The title of an aisle SHALL have its own icon on its own colour, and the number of its rows; the icon SHALL be silent to VoiceOver.

#### Scenario: An aisle is told by its icon
- **GIVEN** a list with oignon and éponges
- **WHEN** it is opened
- **THEN** « Fruits et légumes » and « Maison » each have an icon of their own, and VoiceOver reads their titles alone

## MODIFIED Requirements

### Requirement: A row is ticked and goes to the basket
Pressing a row SHALL tick every line of it and move it to « Dans le panier · N », at the bottom, its name struck by a stroke of ink drawn from its left; pressing it again SHALL bring it back under its aisle; a ticked row SHALL stay until « Retirer les cochés » removes them all, or « Vider la liste », after a confirmation, removes everything shown (RG-102, RG-109).

#### Scenario: Ticking moves a row to the basket and back
- **GIVEN** a list with oignon of two recipes
- **WHEN** Oignon is pressed, then pressed again
- **THEN** it is announced checked under « Dans le panier · 1 », then not checked under « Fruits et légumes »

#### Scenario: What is in the basket is not bought twice
- **GIVEN** « 2 » oignons of a curry, ticked
- **WHEN** a tart with « 1 » oignon is added
- **THEN** Oignon reads 1 under « Fruits et légumes », with « Tarte », and 2 under « Dans le panier · 1 »

#### Scenario: The ticked rows are removed together
- **GIVEN** a list of three rows, two of them ticked
- **WHEN** « Retirer les cochés » is pressed
- **THEN** the third alone is left, and « Dans le panier » is gone

#### Scenario: Emptying the list asks first
- **GIVEN** a list of three rows
- **WHEN** « Vider la liste » is chosen, cancelled, then chosen and confirmed
- **THEN** the three rows were still there after the first, and « Rien à acheter » is shown after the second

### Requirement: The list says what it is worth
The list SHALL show the sync line when it has something to say, and how many changes wait for the network; empty, « Rien à acheter » on its sea, and under it « Voir les recettes » when the copy holds a recipe; never received, « Liste pas encore reçue » instead, with « Réessayer », and lines can be typed all the same (RG-97, RG-102, RG-109).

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
- **THEN** neither the state of the sync nor a count is shown, and no room is kept for them between the sea and the field

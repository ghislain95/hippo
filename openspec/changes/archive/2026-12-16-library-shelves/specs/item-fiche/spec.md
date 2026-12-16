# Spec Delta

## MODIFIED Requirements

### Requirement: Opening a fiche to read starts its reading
Opening an item « À lire » that has a fiche SHALL record the position 0, so that it becomes « En cours »; opening an item « En cours » or « Lu » SHALL record nothing at opening; opening an item without fiche SHALL never record a position (RG-75, RG-76).

#### Scenario: Opening a fiche to read puts it in progress
- **GIVEN** an item to read with a fiche
- **WHEN** its fiche is opened
- **THEN** the server received `PUT /api/items/{id}/progress` with `{"read_progress":0}`, and its row in the library is read « en cours »

#### Scenario: Opening a fiche in progress or read records nothing
- **GIVEN** an item in progress at 40 % and a read item, both with a fiche
- **WHEN** each is opened and left without scrolling
- **THEN** no progress request was sent for them

#### Scenario: Opening an item without fiche records nothing
- **GIVEN** an item to read without fiche
- **WHEN** it is opened and left
- **THEN** no progress request was sent and it is still to read

### Requirement: The position is recorded while reading and when leaving
While a fiche is shown, its position SHALL be recorded every 5 seconds when it changed by 1 % or more since the last one recorded, at once when it reaches 95 %, and when the fiche is left; an item read stays read when its position goes back (RG-75, RG-76).

#### Scenario: The position is recorded every five seconds while it changes
- **GIVEN** an item in progress at 10 % with a fiche, opened
- **WHEN** it is scrolled to 40 %, 5 seconds pass, then 5 more seconds pass without scrolling
- **THEN** the server received one progress request with `{"read_progress":0.4}` and no other

#### Scenario: Leaving the fiche records its position
- **GIVEN** an item in progress with a fiche, opened and scrolled to 62 %
- **WHEN** the back button is pressed before 5 seconds
- **THEN** the server received `{"read_progress":0.62}`, and its row in the library shows « 62 % »

#### Scenario: Reaching 95 % reads the fiche at once
- **GIVEN** an item in progress with a fiche, opened
- **WHEN** it is scrolled to 96 %
- **THEN** the server received `{"read_progress":0.96}` before 5 seconds passed, and « Lu ✓ » is visible below the template

#### Scenario: A fiche whose end shows without scrolling is read when left
- **GIVEN** an item to read whose template ends within the visible area
- **WHEN** its fiche is opened, then left
- **THEN** the server received `{"read_progress":0}` then `{"read_progress":1}`, and the item is read

#### Scenario: A read item stays read when scrolled back
- **GIVEN** a read item with a fiche, opened at its end
- **WHEN** it is scrolled back to 30 % and left
- **THEN** the server received `{"read_progress":0.3}` and its card still reads « Lu »

### Requirement: The Corriger sheet corrects the category, the type and the tags
« Corriger… » SHALL open the sheet « Corriger » with the rows Catégorie, Type and Tags showing their current value; each opens its choice, where VoiceOver SHALL read where a subcategory is after its name, as the shelves of the library do; « OK » writes each changed field alone, with or without network, and « Annuler » writes nothing. The sheet SHALL open for any item of the copy by its id (RG-58, RG-60, RG-73, RG-102).

#### Scenario: Corriger shows the current values
- **GIVEN** an item in Dev › Java & Spring, of type Article technique, tagged `java`
- **WHEN** « Corriger… » is chosen
- **THEN** the sheet shows « Java & Spring », « Article technique » and `java`

#### Scenario: OK writes only the field that changed
- **GIVEN** the Corriger sheet of an item in Dev
- **WHEN** the category Cuisine is chosen and « OK » pressed
- **THEN** the server received exactly one `PATCH /api/items/{id}` with `{"category_id":<Cuisine>}`, and the fiche shows « Cuisine »

#### Scenario: Two changed fields are written apart
- **GIVEN** the Corriger sheet of an item
- **WHEN** another type and another category are chosen and « OK » pressed
- **THEN** the server received two `PATCH /api/items/{id}`, one with `content_type` only and one with `category_id` only

#### Scenario: À trier comes first and clears the category
- **GIVEN** the Corriger sheet of an item in Dev
- **WHEN** the category choice is opened, « À trier » chosen and « OK » pressed
- **THEN** « À trier » was the first choice, and the server received `{"category_id":null}`

#### Scenario: A proposed category is marked and can be chosen
- **GIVEN** a proposed category Kubernetes in the copy
- **WHEN** the category choice is opened and Kubernetes chosen
- **THEN** it carried « Proposée », « Une correction n'est jamais défaite par une réanalyse. » was visible, and « OK » sends it

#### Scenario: The type choice lists the types with their proposals
- **GIVEN** a copy holding the 7 starting types and a proposed type Guide vidéo
- **WHEN** the type choice is opened
- **THEN** the 8 types are listed, Guide vidéo with « Proposé »

#### Scenario: Annuler and an unchanged value write nothing
- **GIVEN** the Corriger sheet of an item
- **WHEN** a category is chosen and « Annuler » pressed, then the sheet is opened again and « OK » pressed without change
- **THEN** no write was sent nor queued

#### Scenario: The sheet opens by an item id
- **GIVEN** an item of the copy and an id the copy does not hold
- **WHEN** the Corriger sheet is opened by the item's id, then by the unknown id
- **THEN** the first shows the item's values, the second « Cet élément n'est plus dans ta bibliothèque. »

#### Scenario: The category choice tells apart two categories of the same name
- **GIVEN** a copy holding Tech, Dev under it and Outils under Dev, and Maison, with its own subcategory Outils, and an item
- **WHEN** « Corriger… » is chosen on the item and the category choice opened
- **THEN** one is read « Outils, dans Tech › Dev » and the other « Outils, dans Maison », both show « Outils » only, and Maison is read without a place

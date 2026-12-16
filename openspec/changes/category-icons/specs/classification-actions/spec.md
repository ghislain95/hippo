## ADDED Requirements

### Requirement: An icon is chosen in a grid
The sheet SHALL offer, under « Icône », every icon of the app's list in one grid, in a fixed order, each a target of 44 points at least with a French name read by VoiceOver, the one chosen marked by a frame and read as selected; a subcategory SHALL also offer « Icône de la catégorie parente », which sends no icon of its own. A root created without a choice sends none (RG-130).

#### Scenario: The grid offers every icon, and the parent's for a subcategory
- **GIVEN** a copy holding the root Voyages
- **WHEN** « Nouvelle catégorie » is opened, then « Nouvelle sous-catégorie » on Voyages
- **THEN** the first offers every icon of the contract's list once, each with a different French name, none selected, and no « Icône de la catégorie parente »; the second the same icons and « Icône de la catégorie parente », selected

#### Scenario: A category is created with its icon
- **WHEN** « Nouvelle catégorie » is opened, « Jardin » typed, the icon « Arbre » chosen and « Créer » pressed, and the server answers `201`
- **THEN** the server received `POST /api/categories` with the body `{"name":"Jardin","icon":"tree"}`

#### Scenario: Only the icon is sent when it alone changes
- **GIVEN** a copy holding the category Cuisine, id 2, with the icon `cutlery`
- **WHEN** « Modifier… » is chosen, « Couverts » is selected, « Carotte » is chosen and « Enregistrer » pressed
- **THEN** « Carotte » alone was selected, and the server received `PATCH /api/categories/2` with the body `{"icon":"carrot"}`

#### Scenario: A subcategory takes the icon above it again
- **GIVEN** a copy holding the subcategory Lille, id 5, with the icon `map_pin`
- **WHEN** « Icône de la catégorie parente » is chosen and « Enregistrer » pressed
- **THEN** the server received `PATCH /api/categories/5` with the body `{"icon":null}`

#### Scenario: An icon the app does not know is kept
- **GIVEN** a copy holding the category Cuisine, id 2, with an icon key the app does not know
- **WHEN** « Modifier… » is chosen, the description changed and « Enregistrer » pressed
- **THEN** no icon was selected, and the server received a body with `description` only

#### Scenario: Every icon of the grid can be touched
- **WHEN** « Nouvelle catégorie » is opened at a standard text size, then at the largest accessibility size
- **THEN** each icon is a target of 44 by 44 points at least, and the symbol in it has the same size each time

## MODIFIED Requirements

### Requirement: A category is created in a sheet that tells the AI reads it
« Nouvelle catégorie » and « Nouvelle sous-catégorie » SHALL open a sheet with Nom, Description (facultative), Emplacement, Couleur and Icône, saying « Le nom et la description sont lus par l'IA pour ranger tes éléments. »; « Créer » SHALL stay disabled while the name is blank, and SHALL send only the members filled in (RG-51, RG-52, RG-59, RG-74, RG-130).

#### Scenario: Créer is disabled while the name is blank
- **WHEN** « Nouvelle catégorie » is opened and the name is left blank, then holds spaces only
- **THEN** « Créer » is disabled each time, and « Le nom et la description sont lus par l'IA pour ranger tes éléments. » is visible

#### Scenario: A root is created with its swatch
- **WHEN** « Nouvelle catégorie » is opened, « Jardin » typed, the swatch « Vert » chosen and « Créer » pressed, and the server answers `201`
- **THEN** the server received `POST /api/categories` with the body `{"name":"Jardin","color":"#32851B"}`, the sheet is closed and one sync was requested

#### Scenario: A subcategory is created under its root with the root's colour
- **GIVEN** a copy holding the root Voyages, id 4
- **WHEN** « Nouvelle sous-catégorie » is chosen on Voyages, the emplacement reads « Sous Voyages » and « Couleur de la catégorie parente » is selected, « Lille » is typed and « Créer » pressed
- **THEN** the server received `POST /api/categories` with the body `{"name":"Lille","parent_id":4}`

#### Scenario: A taken name is said under the field with the way to merge
- **WHEN** a root « Jardin » is created and the server answers `409` `urn:hippo:problem:name-taken`
- **THEN** « « Jardin » existe déjà à la racine. Pour réunir les deux, fusionne-les. » is shown under the name, and the sheet stays open with what was typed

#### Scenario: A name too long is refused before sending
- **WHEN** a name of 51 characters is typed in « Nouvelle catégorie »
- **THEN** « 50 caractères au plus. » is shown under the name, « Créer » is disabled, and nothing was sent

#### Scenario: A subcategory is created under a subcategory
- **GIVEN** a copy holding Tech and its subcategory Dev, id 1
- **WHEN** « Nouvelle sous-catégorie » is chosen on Dev, « Rust » typed and « Créer » pressed
- **THEN** the emplacement read « Sous Tech › Dev », and the server received `POST /api/categories` with the body `{"name":"Rust","parent_id":1}`

### Requirement: A category is edited in one sheet that sends only what changed
« Modifier… » SHALL open one sheet to rename, describe, move and recolour a category and to change its icon, starting from the copy; « Enregistrer » SHALL stay disabled while nothing changed, and SHALL send only the members changed, so that a name or description the AI wrote and the user did not touch is never sent back (RG-52, RG-72, RG-74, RG-130).

#### Scenario: Only the changed member is sent
- **GIVEN** a copy holding the category Cuisine, id 2, described « Recettes »
- **WHEN** « Modifier… » is chosen, the description changed to « Recettes et astuces » and « Enregistrer » pressed
- **THEN** the server received `PATCH /api/categories/2` with the body `{"description":"Recettes et astuces"}` only

#### Scenario: Nothing changed keeps Enregistrer disabled
- **GIVEN** a copy holding the category Cuisine
- **WHEN** « Modifier… » is chosen, the name changed and changed back
- **THEN** « Enregistrer » is disabled and nothing was sent

#### Scenario: A name with a line break is shown on one line and not sent untouched
- **GIVEN** a copy holding a proposed category whose name holds a line break between « Infra » and « cloud », and whose description is 250 characters long
- **WHEN** « Modifier… » is chosen, the colour changed and « Enregistrer » pressed
- **THEN** the name field reads « Infra cloud », and the server received a body with `color` only

#### Scenario: A cleared description is sent as null
- **GIVEN** a copy holding the category Cuisine, id 2, described « Recettes »
- **WHEN** its description is emptied and « Enregistrer » pressed
- **THEN** the server received `PATCH /api/categories/2` with the body `{"description":null}`

#### Scenario: The sheet of a proposal says what accepts it
- **GIVEN** a copy holding the proposed category Kubernetes
- **WHEN** « Modifier… » is chosen on it
- **THEN** « Proposée par l'IA. Renommer l'accepte ; changer la description, l'emplacement, la couleur ou l'icône, non. » is visible

#### Scenario: A taken name under the parent is said under the field
- **GIVEN** a copy holding the root Infra & DevOps and its subcategory Kubernetes
- **WHEN** Kubernetes is renamed « Conteneurs » and the server answers `409` `urn:hippo:problem:name-taken`
- **THEN** « « Conteneurs » existe déjà sous Infra & DevOps. Pour réunir les deux, fusionne-les. » is shown under the name, and the sheet stays open

#### Scenario: A subcategory takes its root's colour again
- **GIVEN** a copy holding the subcategory Lille, id 5, coloured `#B3366B`
- **WHEN** « Couleur de la catégorie parente » is chosen and « Enregistrer » pressed
- **THEN** the server received `PATCH /api/categories/5` with the body `{"color":null}`

#### Scenario: A description too long is refused before sending
- **GIVEN** a copy holding the category Cuisine
- **WHEN** its description is replaced by 201 characters
- **THEN** « 200 caractères au plus. » is shown under it, « Enregistrer » is disabled, and nothing was sent

### Requirement: Colours are chosen among the swatches of the category palette
The colour SHALL be chosen among the nine swatches of the category palette, each with a French name read by VoiceOver, drawn in the shade of the theme and always sent as its light colour; a subcategory SHALL also offer « Couleur de la catégorie parente », which sends no colour of its own; a root created without a swatch takes the server's default colour (RG-59).

#### Scenario: Nine swatches, and the root's colour for a subcategory
- **GIVEN** a copy holding the root Voyages
- **WHEN** « Nouvelle catégorie » is opened, then « Nouvelle sous-catégorie » on Voyages
- **THEN** the first offers the swatches « Bleu », « Violet », « Bleu canard », « Ardoise », « Ocre », « Orange », « Vert », « Orchidée » and « Corail », in that order, and no « Couleur de la catégorie parente », the second the same nine swatches and « Couleur de la catégorie parente », selected

#### Scenario: A swatch is sent as its light colour in the dark theme
- **GIVEN** iOS in dark appearance
- **WHEN** « Nouvelle catégorie » is opened, « Jardin » typed, the swatch « Vert » chosen and « Créer » pressed
- **THEN** the swatch « Vert » is drawn `#76B668`, and the server received the body `{"name":"Jardin","color":"#32851B"}`

#### Scenario: A colour stored in lower case selects its swatch
- **GIVEN** a copy holding the category Cuisine coloured `#bc5805`
- **WHEN** « Modifier… » is chosen on it
- **THEN** the swatch « Orange » is selected

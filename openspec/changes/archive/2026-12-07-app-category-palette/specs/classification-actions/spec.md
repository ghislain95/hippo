# Spec Delta

## MODIFIED Requirements


### Requirement: A category is created in a sheet that tells the AI reads it
« Nouvelle catégorie » and « Nouvelle sous-catégorie » SHALL open a sheet with Nom, Description (facultative), Emplacement and Couleur, saying « Le nom et la description sont lus par l'IA pour ranger tes éléments. »; « Créer » SHALL stay disabled while the name is blank, and SHALL send only the members filled in (RG-51, RG-52, RG-59, RG-74).

#### Scenario: Créer is disabled while the name is blank
- **WHEN** « Nouvelle catégorie » is opened and the name is left blank, then holds spaces only
- **THEN** « Créer » is disabled each time, and « Le nom et la description sont lus par l'IA pour ranger tes éléments. » is visible

#### Scenario: A root is created with its swatch
- **WHEN** « Nouvelle catégorie » is opened, « Jardin » typed, the swatch « Vert » chosen and « Créer » pressed, and the server answers `201`
- **THEN** the server received `POST /api/categories` with the body `{"name":"Jardin","color":"#32851B"}`, the sheet is closed and one sync was requested

#### Scenario: A subcategory is created under its root with the root's colour
- **GIVEN** a copy holding the root Voyages, id 4
- **WHEN** « Nouvelle sous-catégorie » is chosen on Voyages, the emplacement reads « Sous Voyages » and « Couleur de la catégorie racine » is selected, « Lille » is typed and « Créer » pressed
- **THEN** the server received `POST /api/categories` with the body `{"name":"Lille","parent_id":4}`

#### Scenario: A taken name is said under the field with the way to merge
- **WHEN** a root « Jardin » is created and the server answers `409` `urn:hippo:problem:name-taken`
- **THEN** « « Jardin » existe déjà à la racine. Pour réunir les deux, fusionne-les. » is shown under the name, and the sheet stays open with what was typed

#### Scenario: A name too long is refused before sending
- **WHEN** a name of 51 characters is typed in « Nouvelle catégorie »
- **THEN** « 50 caractères au plus. » is shown under the name, « Créer » is disabled, and nothing was sent

## ADDED Requirements

### Requirement: Colours are chosen among the swatches of the category palette
The colour SHALL be chosen among the nine swatches of the category palette, one per starting root, each with a French name read by VoiceOver, drawn in the shade of the theme and always sent as its light colour; a subcategory SHALL also offer « Couleur de la catégorie racine », which sends no colour of its own; a root created without a swatch takes the server's default colour (RG-59).

#### Scenario: Nine swatches, and the root's colour for a subcategory
- **GIVEN** a copy holding the root Voyages
- **WHEN** « Nouvelle catégorie » is opened, then « Nouvelle sous-catégorie » on Voyages
- **THEN** the first offers the swatches « Bleu », « Violet », « Bleu canard », « Ardoise », « Ocre », « Orange », « Vert », « Orchidée » and « Corail », in that order, and no « Couleur de la catégorie racine », the second the same nine swatches and « Couleur de la catégorie racine », selected

#### Scenario: A swatch is sent as its light colour in the dark theme
- **GIVEN** iOS in dark appearance
- **WHEN** « Nouvelle catégorie » is opened, « Jardin » typed, the swatch « Vert » chosen and « Créer » pressed
- **THEN** the swatch « Vert » is drawn `#76B668`, and the server received the body `{"name":"Jardin","color":"#32851B"}`

#### Scenario: A colour stored in lower case selects its swatch
- **GIVEN** a copy holding the category Cuisine coloured `#bc5805`
- **WHEN** « Modifier… » is chosen on it
- **THEN** the swatch « Orange » is selected

## REMOVED Requirements

### Requirement: Colours are chosen among eight swatches
**Reason**: The eight provisional swatches are replaced by the nine swatches of the category palette chosen by Ghislain on 7 December 2026.
**Migration**: See « Colours are chosen among the swatches of the category palette »; a colour stored from a provisional swatch stays as it is, drawn as a colour outside the palette.

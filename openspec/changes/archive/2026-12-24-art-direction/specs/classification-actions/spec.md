# Delta for classification-actions

## REMOVED Requirements

### Requirement: Colours are chosen among the swatches of the category palette
**Reason**: a swatch was sent as the colour drawn in the light theme; the colour stored and the shade drawn are now two things.
**Migration**: replaced by « The colour of a category is chosen among nine swatches », which keeps the other scenarios.

## ADDED Requirements

### Requirement: The colour of a category is chosen among nine swatches
The colour SHALL be chosen among the nine swatches of the category palette, each with a French name read by VoiceOver, drawn in the shade of the theme and always sent as the colour the palette stores, whatever the shade drawn; a subcategory SHALL also offer « Couleur de la catégorie parente », which sends no colour of its own; a root created without a swatch takes the server's default colour (RG-59).

#### Scenario: Nine swatches, and the root's colour for a subcategory
- **GIVEN** a copy holding the root Voyages
- **WHEN** « Nouvelle catégorie » is opened, then « Nouvelle sous-catégorie » on Voyages
- **THEN** the first offers the swatches « Bleu », « Violet », « Bleu canard », « Ardoise », « Ocre », « Orange », « Vert », « Orchidée » and « Corail », in that order, and no « Couleur de la catégorie parente », the second the same nine swatches and « Couleur de la catégorie parente », selected

#### Scenario: A swatch is sent as its stored colour in both themes
- **GIVEN** iOS in light appearance, then in dark appearance
- **WHEN** « Nouvelle catégorie » is opened, « Jardin » typed, the swatch « Vert » chosen and « Créer » pressed
- **THEN** the swatch « Vert » is drawn `#4B6A3B`, then `#A0C08B`, and the server received the body `{"name":"Jardin","color":"#32851B"}` each time

#### Scenario: A colour stored in lower case selects its swatch
- **GIVEN** a copy holding the category Cuisine coloured `#bc5805`
- **WHEN** « Modifier… » is chosen on it
- **THEN** the swatch « Orange » is selected

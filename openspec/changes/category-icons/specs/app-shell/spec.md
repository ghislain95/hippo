## ADDED Requirements

### Requirement: A category is shown with its icon
Wherever the app lists categories (Explorer, the category step of « Corriger », the filter « Catégorie » of the library, the targets of a merge) and wherever it shows the category of an item (its card, its fiche, the review, « Échecs » of Réglages), it SHALL draw the icon the category displays, in the colour the category displays, in place of a coloured dot. In a list, a root's icon SHALL be in a rounded square tinted with that colour, and a subcategory's bare and smaller; beside the category of an item it SHALL be bare, at the size of the path. An icon the app does not know SHALL be drawn as the folder. The icon SHALL follow the text size, without the square at the accessibility text sizes, and MUST NOT be read by VoiceOver: the name of the category is always written beside it (RG-59, RG-130).

#### Scenario: Explorer shows the icon of each category
- **GIVEN** a copy holding Tech with the icon `computer`, Dev under it with `code`, Go under Dev without icon, and a root Photo without icon
- **WHEN** Explorer is shown
- **THEN** Tech has the computer in a tinted square, Dev and Go the code icon, bare and smaller, and Photo the folder in a tinted square, each in the colour of its category

#### Scenario: Every list of categories shows the same icons
- **GIVEN** the same copy, with an item in Photo
- **WHEN** the category step of « Corriger », the filter « Catégorie » and the targets of the merge of Photo are shown
- **THEN** Tech and Dev have in each the icon, the square or its absence, and the colour they have in Explorer

#### Scenario: The category of an item is shown with its icon
- **GIVEN** an item in Dev, with the icon `code`, listed by the library and the review, and a failed item in Dev
- **WHEN** its card, its fiche, the review and Réglages are shown
- **THEN** the code icon is beside « Tech › Dev » in each, bare, and an item without category has none

#### Scenario: An icon the app does not know is drawn as the folder
- **GIVEN** a copy holding a category whose icon is `hologram`, a key a newer server added, and one named after a member every object has, `constructor`
- **WHEN** Explorer is shown
- **THEN** both have the folder, and nothing fails

#### Scenario: The icon follows the text size
- **GIVEN** a copy holding Tech and Dev under it
- **WHEN** Explorer is shown at a standard text size, at a larger standard one, then at the largest accessibility size
- **THEN** both icons grow each time, and at the accessibility size no icon is in a square

#### Scenario: VoiceOver reads no icon
- **GIVEN** a copy holding Tech with the icon `computer`, and an item in it
- **WHEN** Explorer and the card of the item are shown
- **THEN** each row is one button with the same label as without an icon, and no icon is an accessible element

#### Scenario: Every palette colour is readable in its tinted square
- **WHEN** the nine pairs of the category palette are checked on their own tint
- **THEN** each colour has a contrast of 3:1 at least on it, in the light and the dark theme

## MODIFIED Requirements

### Requirement: A category colour is drawn in the shade of the theme
In the light theme, a category colour SHALL be drawn as the server sends it. In the dark theme, a colour of the category palette SHALL be drawn as the dark colour of its pair, case ignored, and any other colour SHALL be lightened towards white until it reaches a contrast of 4.5:1 at least on the dark surface. A value that is not a colour SHALL be drawn as the theme's accent (RG-59).

#### Scenario: A palette colour keeps its light shade in the light theme
- **GIVEN** iOS in light appearance and an item of Dev coloured `#3F71D3`
- **WHEN** its card is shown in the library
- **THEN** its icon is drawn `#3F71D3`

#### Scenario: A palette colour takes its dark pair in the dark theme
- **GIVEN** iOS in dark appearance and an item of Dev coloured `#3F71D3`
- **WHEN** its card is shown in the library
- **THEN** its icon is drawn `#7BA7F8`

#### Scenario: A colour outside the palette is lightened in the dark theme
- **GIVEN** iOS in dark appearance and an item of a category coloured `#3A5BC7`, outside the palette
- **WHEN** its card is shown in the library
- **THEN** its icon is drawn lighter than `#3A5BC7` and has a contrast of 4.5:1 at least on the dark surface

#### Scenario: A colour already readable in the dark theme is kept
- **GIVEN** iOS in dark appearance and a category coloured `#FFFF00`, outside the palette
- **WHEN** its colour is drawn
- **THEN** it is `#FFFF00`

#### Scenario: Every pair is readable in its theme
- **WHEN** the nine pairs of the category palette are checked
- **THEN** each light colour has a contrast of 4.5:1 at least on the light surface, and each dark colour one of 4.5:1 at least on the dark surface

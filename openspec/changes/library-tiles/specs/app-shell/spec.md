## MODIFIED Requirements

### Requirement: The icon of a category is shown wherever the category is
Wherever the app lists categories (the shelves of the library, « Ranger » and the category step of « Corriger », the filter « Catégorie », the targets of a merge, the places of « Déplacer vers… », « Organiser ») and wherever it shows the main category of an item (its row in a list of the library, its card, its fiche, the review, « Échecs » of Réglages), it SHALL draw the icon the category displays, in the colour the category displays, or, on a surface filled with that colour (its tile, the header of its page), in the colour written on it, in place of a coloured dot (RG-59, RG-130).

#### Scenario: The shelves show the icon of each category
- **GIVEN** a copy holding Tech with the icon `computer`, Dev under it with `code`, Go under Dev without icon, and a root Photo without icon
- **WHEN** Tech and Dev are unfolded on the shelves
- **THEN** Tech has the computer and Photo the folder, bare, each on its tile in the colour written on it, and Dev and Go have the code icon, bare and smaller, in the colour of their category

#### Scenario: Every list of categories shows the same icons
- **GIVEN** the same copy, with an item in Photo
- **WHEN** « Ranger » and the category step of « Corriger », Tech unfolded in each, the filter « Catégorie », the targets of the merge of Photo, the places where Photo can be moved, and « Organiser » with Tech unfolded, are shown
- **THEN** in each, Tech has the computer in a tinted square and Dev the code icon, bare and smaller, both in the colour of their category

#### Scenario: The category of an item is shown with its icon
- **GIVEN** an item in Dev, with the icon `code`, shown by Aujourd'hui, a list of the library and the review, and a failed item in Dev
- **WHEN** its card, its row, its fiche, the review and Réglages are shown
- **THEN** the code icon is beside « Tech › Dev » in each but the row, bare, it is in a tinted square at the left of the row, and an item without category has none

### Requirement: The icon of a category has one form by place
In a list of categories, a root's icon SHALL be in a rounded square tinted with that colour, and a subcategory's bare and smaller; on a tile and on the header of a page it SHALL be bare, at the size of a root's; beside the category of an item it SHALL be bare, at the size of the path, except at the left of a row of a list, where it is in the tinted square at any level. An icon the app does not know SHALL be drawn as the folder. The icon SHALL follow the text size, without the square at the accessibility text sizes, and MUST NOT be read by VoiceOver: the name of the category is always written beside it (RG-59, RG-130).

#### Scenario: An icon the app does not know is drawn as the folder
- **GIVEN** a copy holding a category whose icon is `hologram`, a key a newer server added, and one named after a member every object has, `constructor`
- **WHEN** the shelves are shown
- **THEN** both have the folder, and nothing fails

#### Scenario: The icon follows the text size
- **GIVEN** a copy holding Tech and Dev under it
- **WHEN** Tech is unfolded on the shelves at a standard text size, at a larger standard one, then at the largest accessibility size
- **THEN** both icons grow each time, and at the accessibility size no icon is in a square

#### Scenario: VoiceOver reads no icon
- **GIVEN** a copy holding Tech with the icon `computer`, and an item in it
- **WHEN** the shelves, the card and the row of the item are shown
- **THEN** each row is one button with the same label as without an icon, and no icon is an accessible element

#### Scenario: Every palette colour is readable in its tinted square
- **WHEN** the nine pairs of the category palette are checked on their own tint
- **THEN** each colour has a contrast of 3:1 at least on it, in the light and the dark theme

### Requirement: Titles are in the title font
The titles of the screens, of the fiches, of their sections, of the cards of the review and of the messages, and the name of a category on its tile, SHALL be in Instrument Serif, embedded in the app, never downloaded; every other text, the title of an item in a list, card or row, included, SHALL stay in the iPhone's font. Without that font a title SHALL still be written in full, in bold, in the iPhone's font.

#### Scenario: Titles and texts have each their font
- **WHEN** Aujourd'hui, the shelves of the library, a fiche with its sections, the review and an empty state are shown
- **THEN** their titles and the names on the tiles are in Instrument Serif, and their other texts are not

#### Scenario: A title without its font is still a bold title
- **WHEN** a title is drawn
- **THEN** it asks for the bold weight, which iOS gives in its own font when Instrument Serif is missing

#### Scenario: The build embeds the title font with its licence
- **WHEN** the configuration of the app is evaluated
- **THEN** it embeds a font file that is in the repository, whose family is the one the titles ask for, with its licence beside it

#### Scenario: The large title of a tab follows the text size
- **WHEN** Aujourd'hui is shown at the standard text size, at the largest standard one, then at the largest accessibility one
- **THEN** its large title is in Instrument Serif, at 44, 52, then 78 points

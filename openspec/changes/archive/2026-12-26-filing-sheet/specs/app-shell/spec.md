# app-shell

## MODIFIED Requirements

### Requirement: The icon of a category is shown wherever the category is
Wherever the app lists categories (the shelves of the library, « Ranger », in its tree and in what its field finds, the filter « Catégorie », the targets of a merge, the places of « Déplacer vers… », « Organiser ») and wherever it shows the main category of an item (its row in a list of the library, its card, its fiche, the review, « Échecs » of Réglages), it SHALL draw the icon the category displays, in the colour the category displays, or, on a surface filled with that colour (its tile, the header of its page), in the colour written on it, in place of a coloured dot (RG-59, RG-130).

#### Scenario: The shelves show the icon of each category
- **GIVEN** a copy holding Tech with the icon `computer`, Dev under it with `code`, Go under Dev without icon, and a root Photo without icon
- **WHEN** Tech and Dev are unfolded on the shelves
- **THEN** Tech has the computer and Photo the folder, bare, each on its tile in the colour written on it, and Dev and Go have the code icon, bare and smaller, in the colour of their category

#### Scenario: Every list of categories shows the same icons
- **GIVEN** the same copy, with an item in Photo
- **WHEN** « Ranger » with Tech unfolded, then with « dev » typed, the filter « Catégorie », the targets of the merge of Photo, the places where Photo can be moved, and « Organiser » with Tech unfolded, are shown
- **THEN** wherever each is, Tech has the computer in a tinted square and Dev the code icon, bare and smaller, both in the colour of their category

#### Scenario: The category of an item is shown with its icon
- **GIVEN** an item in Dev, with the icon `code`, shown by Aujourd'hui, a list of the library and the review, and a failed item in Dev
- **WHEN** its card, its row, its fiche, the review and Réglages are shown
- **THEN** the code icon is beside « Tech › Dev » in each but the row, bare, it is in a tinted square at the left of the row, and an item without category has none

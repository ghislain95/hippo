## ADDED Requirements

### Requirement: A category's icon is its own, else that of the nearest category above
The copy SHALL give each category the icon to show: its own icon; else that of the nearest category above it in the copy that has one; else the `display_icon` the server sent for the highest category above it in the copy, itself when there is none; else `folder`. A category stored before the server had icons SHALL be given by the same rule, without a new full sync and without dropping the copy (RG-97, RG-130).

#### Scenario: A subcategory takes the new icon of the category above
- **GIVEN** a root with the icon `book`, its subcategory without icon and one without icon under that one, synced
- **WHEN** a sync answers the root with the icon `film` and nothing else
- **THEN** the three have the icon `film`

#### Scenario: A subcategory keeps its own icon
- **GIVEN** a root with the icon `book` and its subcategory with the icon `film`
- **WHEN** the categories are read
- **THEN** the subcategory's icon is `film`

#### Scenario: A category whose parent is not in the copy takes the icon the server sent
- **GIVEN** a category without icon, sent with `display_icon` `book`, whose parent the copy does not hold, and one without icon under it
- **WHEN** the categories are read
- **THEN** both icons are `book`

#### Scenario: A copy filled before the icons shows folders, then the icons
- **GIVEN** a copy whose categories were stored by a server without icons
- **WHEN** the categories are read, then an incremental sync answers one of them with the icon `book`, and they are read again
- **THEN** every icon is `folder`, then that category and those below it without icon have `book`, the items and the sync token of the copy were kept, and no full sync was sent

## MODIFIED Requirements

### Requirement: An item is read with the names the copy holds
The copy SHALL give an item by its id with its category (name, those above it, colour, icon), its content type name and its tags as the list gives them, and nothing for an id it does not hold (RG-130, ADR-0035).

#### Scenario: An item is read with its category and type names
- **GIVEN** a recipe in Cuisine
- **WHEN** it is read with its names
- **THEN** its category is Cuisine with its colour and its icon, and its type name is « Recette »

#### Scenario: An unknown id has no names
- **WHEN** an id the copy does not hold is read with its names
- **THEN** there is none

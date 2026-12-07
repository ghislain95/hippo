# Delta: offline-sync

## MODIFIED Requirements

### Requirement: Categories and tags carry their counts and colours
A category's `item_count` SHALL count the user's live items in it and in its subcategories; a tag's `item_count` the user's live items carrying it. A category's `display_color` SHALL be its own colour, else its root's, else the default category colour `#3F71D3`, the Dev blue of the category palette (RG-51, RG-58, RG-59, ADR-0035).

#### Scenario: A category counts the items of its subcategories
- **GIVEN** a root category with one live item, its subcategory with two live items and one deleted item
- **WHEN** the user sends a full sync
- **THEN** the root is answered with `item_count` 3 and the subcategory with `item_count` 2

#### Scenario: A tag counts the user's live items
- **GIVEN** a tag carried by two live items and one deleted item of the user
- **WHEN** the user sends a full sync
- **THEN** the tag is answered with `item_count` 2

#### Scenario: A subcategory inherits the colour of its root
- **GIVEN** a root category with colour `#3A7D44`, a subcategory without colour and a subcategory with colour `#AA0000`
- **WHEN** the user sends a full sync
- **THEN** the first subcategory has `color` null and `display_color` `#3A7D44`, the second `display_color` `#AA0000`

#### Scenario: A category without any colour takes the default colour
- **GIVEN** a root category without colour and its subcategory without colour
- **WHEN** the user sends a full sync
- **THEN** both have `color` null and `display_color` `#3F71D3`

### Requirement: A category whose displayed colour changes comes with it
When the displayed colour of a category changes, the category SHALL be answered by the next incremental sync with the new `display_color` and a later `updated_at`: a root recoloured or uncoloured with its live subcategories without a colour of their own, a subcategory moved, and, when a database is migrated from version 13 to the category palette, every live category without colour whose root had none either, each user's, active or proposed. A category whose displayed colour does not change MUST NOT be answered for it: a subcategory with its own colour, one under a root coloured by the user, a tombstone. The migration advances the modification sequence by one value per category it changes, in the order of their ids, and writes nothing else. A copy does not need the subcategories: it derives the colour from the root it holds (RG-59, RG-90, ADR-0032, ADR-0035).

#### Scenario: A recoloured root comes with the subcategories that inherit
- **GIVEN** a root with a subcategory without colour, one coloured `#AA0000` and a deleted one, and a full sync done
- **WHEN** the user recolours the root `#3A7D44`, then sends a sync with the token
- **THEN** the answer holds the root, then the first subcategory with `color` null and `display_color` `#3A7D44`, and no other row

#### Scenario: A root that loses its colour comes with the subcategories that inherit
- **GIVEN** a root coloured `#3A7D44` with a subcategory without colour, and a full sync done
- **WHEN** the user edits the root with the colour null, then sends a sync with the token
- **THEN** the answer holds both with `display_color` `#3F71D3`

#### Scenario: A colour that displays the same brings the root only
- **GIVEN** a root without colour with a subcategory without colour, and a full sync done
- **WHEN** the user edits the root with the colour `#3F71D3`, then sends a sync with the token
- **THEN** the answer holds the root only

#### Scenario: A subcategory moved under a coloured root comes with its colour
- **GIVEN** a subcategory without colour, another root coloured `#3A7D44`, and a full sync done
- **WHEN** the user moves the subcategory under that root, then sends a sync with the token
- **THEN** the answer holds the subcategory with `display_color` `#3A7D44`, and no other row

#### Scenario: The palette comes with every category whose displayed colour changes
- **GIVEN** a database at version 13 where the user's starting tree has « Infra & DevOps » coloured `#AA0000`, « Modèles » coloured `#123456`, « Jeux vidéo » merged and a category deleted by hand, plus a root of the user with its subcategory and a proposed root
- **WHEN** the backend migrates it and the user sends an incremental sync from the sequence the database had before
- **THEN** the answer holds every live category of the user without colour whose root had none, the roots of the palette with their colour and the others with `display_color` `#3F71D3`, and neither « Infra & DevOps », its subcategories, « Modèles », a tombstone, nor any item, type or tag

#### Scenario: The palette advances the sequence once per category it changes
- **GIVEN** the same database at version 13, with a second user holding its starting root « Cuisine » and a root of its own
- **WHEN** the backend migrates it
- **THEN** the categories changed, both users', take the values following the previous sequence, one each, strictly increasing in the order of their ids; the sequence advanced by their count; the epoch and the purge horizon are unchanged; and every other row of every table, and every other member of these categories, is as before

#### Scenario: Another user's palette never comes
- **GIVEN** the same database at version 13 with a second user
- **WHEN** the backend migrates it and the user sends an incremental sync from the sequence the database had before
- **THEN** none of the second user's categories is answered

#### Scenario: A database without categories migrates without writing
- **GIVEN** a database at version 13 without any category
- **WHEN** the backend migrates it
- **THEN** the sequence is unchanged and no row is written

# offline-sync Specification (delta)

## MODIFIED Requirements

### Requirement: Categories and tags carry their counts and colours
A category's `item_count` SHALL count the user's live items in it and in every category below it; a tag's `item_count` the user's live items carrying it. A category's `display_color` SHALL be its own colour, else that of the nearest category above it that has one, else the default category colour `#3F71D3`, the Dev blue of the category palette (RG-51, RG-58, RG-59, ADR-0035).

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

#### Scenario: A category counts the items of every level below
- **GIVEN** a root, a category under it and one under that one, with one live item in each
- **WHEN** the user sends a full sync
- **THEN** they are answered, from the root down, with `item_count` 3, 2 and 1

#### Scenario: A category inherits from the nearest category above that has a colour
- **GIVEN** a root coloured `#3A7D44`, a category without colour under it, and one without colour under that one
- **WHEN** the user sends a full sync
- **THEN** the last is answered with `color` null and `display_color` `#3A7D44`

### Requirement: A merge is answered after what left the category
The rows a merge moves or makes active SHALL come, in the order of a sync, before the tombstones it leaves, the tombstone of a category before that of the one it was under, so that a copy that applied some pages only does not lack the category of a row it holds, as long as nothing wrote these rows again since the merge (RG-97, ADR-0035).

#### Scenario: The tombstones of a merge come last
- **GIVEN** a full sync done, then a root with two items, a subcategory moved and one reunited, with an item, merged into a proposed root
- **WHEN** the user sends a sync with the token and `limit=1`, following `next_cursor` until it is null
- **THEN** the pages hold the target, then the moved subcategory, then the items, then the tombstone of the reunited subcategory, then that of the root

#### Scenario: The tombstones of a merge reunited on two levels come deepest first
- **GIVEN** a full sync done, then « Photo » holding « Outils », which holds « Tests », merged into « Dev », which holds both names, with one item in each of the six
- **WHEN** the user sends a sync with the token and `limit=1`, following `next_cursor` until it is null
- **THEN** the last three pages hold the tombstones of the « Tests », the « Outils » and « Photo », in that order

### Requirement: A category whose displayed colour changes comes with it
When the displayed colour of a category changes, the category SHALL be answered by the next incremental sync with the new `display_color` and a later `updated_at`: a category recoloured, uncoloured, moved or given another parent by a merge, with every live category below it that inherits its colour, at any level, each after the one above it, and, when a database is migrated from version 13 to the category palette, every live category without colour whose root had none either, each user's, active or proposed. A category whose displayed colour does not change MUST NOT be answered for it: a category with its own colour and those that inherit from it, one under a root coloured by the user, a tombstone. The migration advances the modification sequence by one value per category it changes, in the order of their ids, and writes nothing else. A copy does not need them: it derives the colour from the categories it holds (RG-59, RG-90, ADR-0032, ADR-0035).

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

#### Scenario: A recoloured category comes with every level that inherits from it
- **GIVEN** a root, a category without colour under it and one without colour under that one; another under the root coloured `#AA0000`, with one without colour under it; and a full sync done
- **WHEN** the user recolours the root `#3A7D44`, then sends a sync with the token
- **THEN** the answer holds the root, then the two that inherit from it, the upper one first, with `display_color` `#3A7D44`, and no other row

#### Scenario: A moved category brings the levels below whose colour changes
- **GIVEN** a category without colour holding one without colour and one coloured `#AA0000`, a root coloured `#3A7D44`, and a full sync done
- **WHEN** the user moves the first under that root, then sends a sync with the token
- **THEN** the answer holds the category, then the one without colour under it, both with `display_color` `#3A7D44`, and no other row, item included

#### Scenario: A category moved with its own colour comes alone
- **GIVEN** a coloured « Dev » with its subcategories and their items, a root « Tech », and a full sync done
- **WHEN** the user moves « Dev » under « Tech », then sends a sync with the token
- **THEN** the answer holds « Dev » only

#### Scenario: A merge brings the levels below whose colour changes
- **GIVEN** « Photo » coloured `#AA0000`, « Argentique » without colour under it and « Labo » without colour under « Argentique », and a full sync done
- **WHEN** the user merges « Photo » into « Dev », then sends a sync with the token
- **THEN** the answer holds « Argentique » and « Labo » with the `display_color` of « Dev », the tombstone of « Photo », and no other row

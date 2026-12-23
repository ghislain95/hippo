## MODIFIED Requirements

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
- **WHEN** the migration of the palette alone is applied, to version 14
- **THEN** the rows past the sequence the database had before are every live category of the user without colour whose root had none, the roots of the palette with their colour, and neither « Infra & DevOps », its subcategories, « Modèles », a tombstone, nor any item, type or tag; and once every migration is applied, an incremental sync from that sequence answers them, the roots of the palette with their colour and the others without a coloured root with `display_color` `#3F71D3`

#### Scenario: The palette advances the sequence once per category it changes
- **GIVEN** the same database at version 13, with a second user holding its starting root « Cuisine » and a root of its own
- **WHEN** the migration of the palette alone is applied, to version 14
- **THEN** the categories changed, both users', take the values following the previous sequence, one each, strictly increasing in the order of their ids; the sequence advanced by their count; the epoch and the purge horizon are unchanged; and every other row of every table, and every other member of these categories, is as before

#### Scenario: Another user's palette never comes
- **GIVEN** the same database at version 13 with a second user
- **WHEN** the backend migrates it and the user sends an incremental sync from the sequence the database had before
- **THEN** none of the second user's categories is answered

#### Scenario: A database without categories migrates without writing
- **GIVEN** a database at version 13 without any category
- **WHEN** the backend applies every migration before that of the starting descriptions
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

### Requirement: A category whose displayed icon changes comes with it
When the displayed icon of a category changes, the category SHALL be answered by the next incremental sync with the new `display_icon` and a later `updated_at`: a category given another icon, or none, moved, or given another parent by a merge, with every live category below it whose displayed icon changes, at any level, each after the one above it; a category whose displayed icon and colour both change is answered once. A category whose displayed icon and colour do not change MUST NOT be answered for it. When a database is migrated from version 15, every live category of each user that then displays another icon than `folder`, its own or inherited, SHALL be answered, and no other row but those the starting descriptions change (RG-52): the migration of the icons advances the modification sequence by one value per such category, in the order of their ids (RG-90, RG-130, ADR-0032, ADR-0035).

#### Scenario: A new icon comes with every level that inherits it
- **GIVEN** a root, a category without icon under it and one without icon under that one; another under the root with the icon `film`, with one without icon under it; and a full sync done
- **WHEN** the user gives the root the icon `book`, then sends a sync with the token
- **THEN** the answer holds the root, then the two that inherit from it, the upper one first, with `display_icon` `book`, and no other row

#### Scenario: An icon that displays the same brings the category only
- **GIVEN** a root without icon with a subcategory without icon, and a full sync done
- **WHEN** the user gives the root the icon `folder`, then sends a sync with the token
- **THEN** the answer holds the root only

#### Scenario: A moved category brings the levels below whose icon changes
- **GIVEN** a category without icon holding one without icon and one with the icon `film`, a root with the icon `book`, all displayed in the same colour, and a full sync done
- **WHEN** the user moves the first under that root, then sends a sync with the token
- **THEN** the answer holds the category, then the one without icon under it, both with `display_icon` `book`, and no other row, item included

#### Scenario: A merge brings the levels below whose icon changes
- **GIVEN** « Photo » with the icon `camera`, « Argentique » without icon under it and « Labo » without icon under « Argentique », « Cuisine » with the icon `cutlery`, all displayed in the same colour, and a full sync done
- **WHEN** the user merges « Photo » into « Cuisine », then sends a sync with the token
- **THEN** the answer holds « Argentique » and « Labo » with `display_icon` `cutlery`, the tombstone of « Photo », and no other row

#### Scenario: A category whose icon and colour change comes once
- **GIVEN** a root with a subcategory that has neither icon nor colour, and a full sync done
- **WHEN** the user gives the root an icon and a colour in one edit, then sends a sync with the token
- **THEN** the answer holds the root, then the subcategory, once each, with both

#### Scenario: The starting icons come at the update
- **GIVEN** a database at version 15 where the user created « Desserts » under « Cuisine », a root « Tech » and « Cloud » under it, and merged « Jeux vidéo »
- **WHEN** the backend migrates it and the user sends an incremental sync from the sequence the database had before
- **THEN** the answer holds each starting category still live with its icon and « Desserts » with the `display_icon` of « Cuisine », the seven starting types with their description, and neither « Tech », the « Cloud » under it, a tombstone, nor any item, other type or tag

#### Scenario: The starting icons advance the sequence once per category
- **GIVEN** the same database at version 15, with a second user holding its starting « Cuisine » and a root of its own
- **WHEN** the backend applies every migration before that of the starting descriptions
- **THEN** the categories that display an icon other than the folder, both users', take the values following the previous sequence, one each, in the order of their ids; the sequence advanced by their count; the epoch and the purge horizon are unchanged; and every other row of every table, and every other member of these categories, is as before

#### Scenario: The starting icons end on a loop of categories
- **GIVEN** a database at version 15 where a starting category and another one were each written under the other by a test fixture
- **WHEN** the backend migrates it
- **THEN** the backend starts, and both are answered once by the next incremental sync

#### Scenario: A database without categories gets its icons without writing
- **GIVEN** a database at version 15 without any category
- **WHEN** the backend applies every migration before that of the starting descriptions
- **THEN** the sequence is unchanged and no row is written

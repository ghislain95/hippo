## ADDED Requirements

### Requirement: A category has an icon of its own or the nearest one above
Every answer that holds a category SHALL give its `icon`, a key of the closed list of the contract or null, and its `display_icon`: its own icon, else that of the nearest category above it that has one, else `folder`. Creating and editing SHALL accept a key of the list; null, or no icon at a creation, takes the icon of those above again. Any other value MUST answer `400 about:blank` and write nothing. Choosing an icon MUST NOT accept a proposal, and a category the AI proposes SHALL be created without an icon of its own (RG-72, RG-90, RG-130).

#### Scenario: An icon is chosen
- **WHEN** the user edits « Cuisine » with the icon `carrot`
- **THEN** the answer is `200` with `icon` and `display_icon` `carrot`, and its name, colour and description unchanged

#### Scenario: A category is created with an icon
- **WHEN** the user creates « Photo » with the icon `camera`, then « Argentique » under it without an icon
- **THEN** the answers are `201`, the first with `icon` and `display_icon` `camera`, the second with `icon` null and `display_icon` `camera`

#### Scenario: The list gives the icon of the nearest category above that has one
- **GIVEN** a root with the icon `book`, a category without icon under it, one with the icon `film` under that one, and one without icon under the third
- **WHEN** the user lists the categories
- **THEN** their `display_icon` are, from the root down, `book`, `book`, `film` and `film`, and their `icon` `book`, null, `film` and null

#### Scenario: A category without any icon shows the folder
- **GIVEN** a root without icon and its subcategory without icon
- **WHEN** the user lists the categories
- **THEN** both have `icon` null and `display_icon` `folder`

#### Scenario: A null icon inherits again
- **GIVEN** a root with the icon `book` and its subcategory with the icon `film`
- **WHEN** the user edits the subcategory with the icon null
- **THEN** it is answered with `icon` null and `display_icon` `book`

#### Scenario: The folder can be chosen against the icon above
- **GIVEN** a root with the icon `book` and its subcategory without icon
- **WHEN** the user edits the subcategory with the icon `folder`
- **THEN** it is answered with `icon` and `display_icon` `folder`

#### Scenario: An icon outside the list is refused
- **WHEN** the user edits « Cuisine » with the icons `fork.knife`, `Carrot`, an empty text and a number, then creates a category with the icon `fork.knife`
- **THEN** each answer is `400 about:blank`, the icon of « Cuisine » is unchanged and no category is created

#### Scenario: Sending the current icon writes nothing
- **GIVEN** « Cuisine » with the icon `carrot`
- **WHEN** the user edits it with the icon `carrot`
- **THEN** the answer is `200` with `updated_at` unchanged, and it writes nothing

#### Scenario: Choosing an icon does not accept a proposal
- **GIVEN** a proposed root « Photo »
- **WHEN** the user edits it with the icon `camera`
- **THEN** it has the icon and is still `proposed`

#### Scenario: A proposed category takes the icon above it
- **GIVEN** « Infra & DevOps » with the icon `server`, and a valid response proposing « Kubernetes » under it, applied
- **WHEN** the user lists the categories and reads the review
- **THEN** both answer « Kubernetes » with `icon` null and `display_icon` `server`

#### Scenario: A merge keeps the icon of the target
- **GIVEN** « Photo » with the icon `camera`, holding « Argentique » without icon, and « Cuisine » with the icon `cutlery`
- **WHEN** the user merges « Photo » into « Cuisine »
- **THEN** « Cuisine » has the icon `cutlery`, and « Argentique » is under it with `icon` null and `display_icon` `cutlery`

#### Scenario: A deleted or merged category keeps no icon
- **GIVEN** a category with an icon deleted by hand, and another one merged
- **WHEN** their rows are read in the database
- **THEN** neither has an icon

#### Scenario: Another user's icons are never answered nor inherited
- **GIVEN** another user's root with the icon `book`
- **WHEN** the user edits it with the icon `film`, then lists their own categories
- **THEN** the first answer is `404` and the root still has `book`, and no category of the list has the `display_icon` of the other user's root

### Requirement: The starting categories carry their icon
Each category of the starting tree of `metier.md` §6 SHALL carry the icon of that table, a key of the contract's list. A database migrated from version 15 SHALL give its icon to each live, active category of each user that was seeded with the starting tree and still bears exactly its starting name, « Actu tech » the icon `newspaper`, at whatever place the user moved it. A category the user or the AI created, even under a starting name, one renamed (case included), deleted or merged MUST get none; and the migration MUST NOT change any member of a category but its icon, its `updated_at` and its modification sequence: no name, parent, colour, description nor status. It runs once: an icon the user changes or clears afterwards MUST NOT be given back (RG-56, RG-90, RG-130, ADR-0032).

#### Scenario: A new user's starting categories carry their icon
- **GIVEN** a user just created
- **WHEN** the user lists the categories
- **THEN** each of the 25 has `icon` and `display_icon` the icon of the table of `metier.md` §6, each one in the contract's list

#### Scenario: An existing starting tree gets its icons
- **GIVEN** a database at version 15 whose user has the 24 starting categories of before, untouched
- **WHEN** the backend migrates it and the user lists the categories
- **THEN** each of the 24 has the icon a new user's category of the same name has, « Actu tech » `newspaper`, and the same name, parent, colour and description as before

#### Scenario: A starting category keeps its icon where the user moved it
- **GIVEN** a database at version 15 where the user created a root « Tech », moved « Dev », « IA », « Infra & DevOps » and « Actu tech » under it, and « Cloud » to the root
- **WHEN** the backend migrates it and the user lists the categories
- **THEN** the five moved categories have their icon and the parent the user chose, and « Tech » has `icon` null and `display_icon` `folder`

#### Scenario: A category created, renamed or proposed gets no icon of its own
- **GIVEN** a database at version 15 where the user renamed « Plantes » to « plantes » and created « Cloud » under « Dev » and « Desserts » under « Cuisine », and the AI proposed a root « Photo »
- **WHEN** the backend migrates it and the user lists the categories
- **THEN** the four have `icon` null, « plantes » and « Photo » with the `display_icon` `folder`, the new « Cloud » `code` and « Desserts » `cutlery`, while the starting « Cloud » has the icon `cloud`

#### Scenario: A deleted or merged starting category gets no icon
- **GIVEN** a database at version 15 where « Jeux vidéo » was merged into « IA » and « Lille » deleted by hand
- **WHEN** the backend migrates it
- **THEN** neither tombstone has an icon, and neither is listed

#### Scenario: Every user's starting categories get their icon
- **GIVEN** a database at version 15 with two users, the second with its starting « Cuisine » and a root « Dev » created on the date of the first user's seeding
- **WHEN** the backend migrates it and each user lists the categories
- **THEN** the second user's « Cuisine » has `cutlery` and its « Dev » `icon` null, and each list holds only its user's categories

#### Scenario: The icons are given once
- **GIVEN** a database migrated from version 15, where the user then edits « Cuisine » with the icon null and « Plantes » with `tree`
- **WHEN** the backend starts again and the user lists the categories
- **THEN** « Cuisine » has `icon` null and `display_icon` `folder`, and « Plantes » `tree`

## MODIFIED Requirements

### Requirement: The categories are listed flat
`GET /api/categories` SHALL answer every live category of the user, active and proposed, in creation order, flat with `parent_id`, each as the sync answers it: its own and displayed colours, and the count of the user's live items in it and in every category below it, private ones included. A category without a colour of its own SHALL be displayed in the colour of the nearest category above it that has one and, when none has, in the default category colour `#3F71D3`, the blue of the category palette. Another user's categories MUST NOT be answered (RG-51, RG-59, RG-90).

#### Scenario: The starting tree is listed
- **GIVEN** a user just created
- **WHEN** the user lists the categories
- **THEN** the answer is `200` with the 25 starting categories in creation order, each under the parent `metier.md` §6 gives it, « Java & Spring » under « Dev », itself under « Tech », and each without a colour of its own with `color` null and the `display_color` of the nearest one above that has one

#### Scenario: A proposed category is listed with its reason
- **GIVEN** a proposed category « Kubernetes » under « Infra & DevOps », with a reason
- **WHEN** the user lists the categories
- **THEN** it is answered `proposed` with its `proposal_reason` and its `parent_id`

#### Scenario: A deleted or merged category is not listed
- **GIVEN** a category deleted by hand and a category merged into another
- **WHEN** the user lists the categories
- **THEN** neither is answered

#### Scenario: The list counts live items, private ones included
- **GIVEN** a root with a private item and a deleted item, and its subcategory with a public item
- **WHEN** the user lists the categories
- **THEN** the root has `item_count` 2 and the subcategory 1

#### Scenario: The list gives the colour to display
- **GIVEN** a root coloured `#3A7D44`, its subcategory without colour, a root without colour and its subcategory without colour
- **WHEN** the user lists the categories
- **THEN** the first subcategory has `color` null and `display_color` `#3A7D44`, and the other root and its subcategory `color` null and `display_color` `#3F71D3`

#### Scenario: Another user's categories are never listed
- **GIVEN** another user with a category « Jardin secret »
- **WHEN** the user lists the categories
- **THEN** no category « Jardin secret » is answered

#### Scenario: The list counts every level below
- **GIVEN** a root, a category under it, one under that one and a fourth under the third, with one item in each, the deepest one private
- **WHEN** the user lists the categories
- **THEN** their `item_count` are, from the root down, 4, 3, 2 and 1

#### Scenario: The list gives the colour of the nearest category above that has one
- **GIVEN** a root coloured `#3A7D44`, a category without colour under it, one coloured `#AA0000` under that one, and one without colour under the third
- **WHEN** the user lists the categories
- **THEN** their `display_color` are, from the root down, `#3A7D44`, `#3A7D44`, `#AA0000` and `#AA0000`

### Requirement: The starting roots carry the colours of the category palette
Nine categories of the starting tree of `metier.md` §6 SHALL each carry their own colour of the category palette: Tech `#3F71D3`, IA `#895FC9`, Infra & DevOps `#088187`, Actus `#667789`, Maison & quotidien `#946F04`, Cuisine `#BC5805`, Plantes `#32851B`, Jeux vidéo `#AD52A7`, Voyages & sorties `#C64955`; the others, Dev included, have no colour of their own and inherit the nearest one above. A new user SHALL get them with the starting tree. A database migrated from version 13 SHALL give its palette colour to each live root of each user that was seeded with the starting tree of before (nine roots, Dev `#3F71D3` and Actu tech `#667789` in place of Tech and Actus), still has no colour of its own and still bears exactly the name of one of these roots; a root the user or the AI created, a root renamed (case included), moved under another root, deleted, merged or already coloured MUST keep its colour, and this migration MUST NOT change any member of a category but its colour, its `updated_at` and its modification sequence. The migration runs once: a colour the user changes afterwards MUST NOT be given back (RG-59, RG-90, ADR-0032).

#### Scenario: A new user's starting roots carry their palette colour
- **GIVEN** a user just created
- **WHEN** the user lists the categories
- **THEN** each of the nine categories of the palette has `color` and `display_color` its colour; « Dev » and its subcategories have `color` null and `display_color` `#3F71D3`, the colour of « Tech »; and each other category `color` null and the `display_color` of the one it is under

#### Scenario: An existing starting tree gets the palette
- **GIVEN** a database at version 13 whose user has the 24 starting categories of before, untouched, without colour
- **WHEN** the backend migrates it and the user lists the categories
- **THEN** each root has its palette colour and each subcategory `color` null and the `display_color` of its root

#### Scenario: A starting root renamed, moved or coloured by the user is left as it is
- **GIVEN** a database at version 13 where the user renamed « Actu tech » to « actu tech » and « Plantes » to « Plantes vertes », moved « Cuisine » under « Maison & quotidien », coloured « Infra & DevOps » `#AA0000` and its subcategory « Modèles » of « IA » `#123456`
- **WHEN** the backend migrates it and the user lists the categories
- **THEN** « actu tech », « Plantes vertes » and « Cuisine » have `color` null, « Cuisine » the `display_color` `#946F04` of « Maison & quotidien », « actu tech » and « Plantes vertes » `#3F71D3`; « Infra & DevOps » keeps `#AA0000` and its subcategories display it; « Modèles » keeps `#123456`; « Dev », « IA », « Maison & quotidien » and « Voyages & sorties » have their palette colour

#### Scenario: A root created later keeps no colour, even under a starting name
- **GIVEN** a database at version 13 where, after « Plantes » was renamed, the user created a root « Plantes », and the AI proposed a root
- **WHEN** the backend migrates it and the user lists the categories
- **THEN** both have `color` null and `display_color` `#3F71D3`

#### Scenario: A deleted or merged starting root gets no colour
- **GIVEN** a database at version 13 where « Jeux vidéo » was merged into « IA » and its tombstone still bears its name, and another category was deleted by hand
- **WHEN** the backend migrates it
- **THEN** neither tombstone has a colour, and neither is listed

#### Scenario: Every user's starting roots get their colour
- **GIVEN** a database at version 13 with two users, the second with its starting root « Cuisine » without colour and a root of its own
- **WHEN** the backend migrates it and each user lists the categories
- **THEN** the second user's « Cuisine » has `#BC5805` and its own root `display_color` `#3F71D3`, and each user's list holds only its own categories

#### Scenario: The palette is given once
- **GIVEN** a database migrated from version 13, where the user then edits « Cuisine » with the colour null and « Voyages & sorties » with `#AA0000`
- **WHEN** the backend starts again and the user lists the categories
- **THEN** « Cuisine » has `color` null and `display_color` `#3F71D3`, « Voyages & sorties » `#AA0000`, and its subcategory « Lille » the `display_color` `#AA0000`

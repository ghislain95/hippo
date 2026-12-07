# Delta: category-management

## MODIFIED Requirements

### Requirement: The categories are listed flat
`GET /api/categories` SHALL answer every live category of the user, active and proposed, in creation order, flat with `parent_id`, each as the sync answers it: its own and displayed colours, and the count of the user's live items in it and its subcategories, private ones included. A category without colour whose root has none either SHALL be displayed in the default category colour `#3F71D3`, the Dev blue of the category palette. Another user's categories MUST NOT be answered (RG-51, RG-59, RG-90).

#### Scenario: The starting tree is listed
- **GIVEN** a user just created
- **WHEN** the user lists the categories
- **THEN** the answer is `200` with the 24 starting categories in creation order, each subcategory with the `parent_id` of its root, `color` null and the `display_color` of its root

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

## ADDED Requirements

### Requirement: The starting roots carry the colours of the category palette
Each of the nine starting roots of `metier.md` §6 SHALL carry its own colour of the category palette: Dev `#3F71D3`, IA `#895FC9`, Infra & DevOps `#088187`, Actu tech `#667789`, Maison & quotidien `#946F04`, Cuisine `#BC5805`, Plantes `#32851B`, Jeux vidéo `#AD52A7`, Voyages & sorties `#C64955`; the starting subcategories have no colour of their own and inherit their root's. A new user SHALL get them with the starting tree. A database migrated from version 13 SHALL give its palette colour to each live root of each user that was seeded with the starting tree, still has no colour of its own and still bears exactly the name of a starting root; a root the user or the AI created, a root renamed (case included), moved under another root, deleted, merged or already coloured MUST keep its colour, and the migration MUST NOT change any member of a category but its colour, its `updated_at` and its modification sequence. The migration runs once: a colour the user changes afterwards MUST NOT be given back (RG-59, RG-90, ADR-0032).

#### Scenario: A new user's starting roots carry their palette colour
- **GIVEN** a user just created
- **WHEN** the user lists the categories
- **THEN** each of the nine roots has `color` and `display_color` its palette colour, and each of the 15 subcategories `color` null and the `display_color` of its root

#### Scenario: An existing starting tree gets the palette
- **GIVEN** a database at version 13 whose user has the 24 starting categories, untouched, without colour
- **WHEN** the backend migrates it and the user lists the categories
- **THEN** each root has its palette colour and each subcategory `color` null and the `display_color` of its root, the same colours as a user just created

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

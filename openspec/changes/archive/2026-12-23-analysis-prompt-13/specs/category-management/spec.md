## MODIFIED Requirements

### Requirement: The starting categories carry their icon
Each category of the starting tree of `metier.md` §6 SHALL carry the icon of that table, a key of the contract's list. A database migrated from version 15 SHALL give its icon to each live, active category of each user that was seeded with the starting tree and still bears exactly its starting name, « Actu tech » the icon `newspaper`, at whatever place the user moved it. A category the user or the AI created, even under a starting name, one renamed (case included), deleted or merged MUST get none; and the migration MUST NOT change any member of a category but its icon, its `updated_at` and its modification sequence: no name, parent, colour, description nor status. It runs once: an icon the user changes or clears afterwards MUST NOT be given back (RG-56, RG-90, RG-130, ADR-0032).

#### Scenario: A new user's starting categories carry their icon
- **GIVEN** a user just created
- **WHEN** the user lists the categories
- **THEN** each of the 25 has `icon` and `display_icon` the icon of the table of `metier.md` §6, each one in the contract's list

#### Scenario: An existing starting tree gets its icons
- **GIVEN** a database at version 15 whose user has the 24 starting categories of before, untouched
- **WHEN** the backend migrates it and the user lists the categories
- **THEN** each of the 24 has the icon a new user's category of the same name has, « Actu tech » `newspaper`, and the same name, parent and colour as before; its description is the one of before until the migration of the starting descriptions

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

### Requirement: A category has a position among its siblings
Every answer that holds a category SHALL give its `position` among its siblings, the roots or the categories directly under one same category: a number from 1, or null when it has none. The order of the siblings is: those with a position first, by position, then the others by name; the server gives the positions, the client sorts. A category created, proposed by the AI, moved under another parent by an edit or given another parent by a merge MUST have none, and no sibling is written for it; an edit that keeps the parent, and a merge for its target and for a category others are reunited with, MUST keep it. A database migrated from version 16 SHALL give a null position to every category, writing no row for it (RG-72, RG-74, RG-90, RG-132, ADR-0032).

#### Scenario: A category that arrives has no position
- **GIVEN** « Ménage » and « Bricolage » arranged in that order under « Maison & quotidien », and « Plantes », arranged among the roots
- **WHEN** the user creates « Jardin » under « Maison & quotidien », then moves « Plantes » under it
- **THEN** both are answered with `position` null, « Ménage » and « Bricolage » keep 1 and 2, and their `updated_at` is unchanged

#### Scenario: An edit that keeps the parent keeps the position
- **GIVEN** « Cuisine » at the position 2 among the roots
- **WHEN** the user renames it, then edits it with the parent null, which it has
- **THEN** both answers have `position` 2

#### Scenario: A merge keeps the positions of the target only
- **GIVEN** « Photo » holding « Outils », « Argentique » and « Retouche », arranged in that order, and « Dev » at the position 1 holding « Rust » and « Outils », arranged in that order
- **WHEN** the user merges « Photo » into « Dev »
- **THEN** « Dev » has the position 1, « Rust » 1, its « Outils » 2, and « Argentique » and « Retouche », now under it, none

#### Scenario: A deleted category leaves the others as they are
- **GIVEN** three roots arranged, the second one empty
- **WHEN** the user deletes the second
- **THEN** the others keep the positions 1 and 3, and their `updated_at` is unchanged

#### Scenario: An existing database gives no position
- **GIVEN** a database at version 16 with two users, their categories and a sync token of each
- **WHEN** the backend applies every migration before that of the starting descriptions, then that one too
- **THEN** every category of each user is listed with `position` null; before the last migration, each is otherwise as before and the modification sequence is unchanged; and a sync with each token answers only the starting types and sub-categories it describes

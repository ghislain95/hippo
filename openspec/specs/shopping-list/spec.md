# shopping-list Specification

## Purpose
The shopping list on the server (RG-109): one list per user, its two routes, what each change does to it, and why a change sent twice is applied once. The app's side is `shopping-list-screen` and, for the queue, `offline-writes`.

## Requirements

### Requirement: The user has one shopping list
`GET /api/shopping-list` SHALL answer `200` with every line of the user's list in the order they arrived, each with its `id`, `name`, `quantity` (or null), `ticked`, and the recipe it comes from (`item_id`, `recipe_title`, `portions` or null, `factor`), all null for a line typed by hand, with `Cache-Control: no-store`; an empty list when there is none (RG-90, RG-109).

#### Scenario: A list is answered whole and in order
- **GIVEN** a recipe of two ingredients put in the list, then « café » typed by hand
- **WHEN** the list is asked
- **THEN** it answers the two lines of the recipe, then « café » without recipe, none ticked

#### Scenario: A new user has an empty list
- **GIVEN** a user who never added anything
- **WHEN** the list is asked
- **THEN** it answers `200` with no line

#### Scenario: The list requires the token
- **GIVEN** a request without token
- **WHEN** the list is asked, or a change sent
- **THEN** each answers `401`

### Requirement: The list is changed by an ordered set of changes
`POST /api/shopping-list/changes` SHALL apply 1 to 100 changes in their order, all or nothing, and answer `200` with the whole list as `GET` does; each change SHALL have an `id` and exactly one of `put_recipe`, `add_line`, `tick` and `remove` (RG-102, RG-109).

#### Scenario: Several changes are applied in order
- **GIVEN** an empty list
- **WHEN** one request puts a recipe of two lines, ticks the first, adds « café » and removes the second
- **THEN** it answers the first line ticked and « café »

#### Scenario: A refused change applies nothing
- **GIVEN** a list with « café »
- **WHEN** a request removes it, then holds a change with two members
- **THEN** it answers `400`, and « café » is still there

#### Scenario: A change sent twice is applied once
- **GIVEN** a recipe put in the list by a change, then ticked and removed by another iPhone
- **WHEN** the first change is sent again, with a new one that adds « café »
- **THEN** the recipe does not come back, and « café » is there

#### Scenario: A body outside the contract is refused
- **GIVEN** a list with a ticked line
- **WHEN** are sent in turn: no change, 101 changes, a change without member, with two, a `tick` without `ticked`, with `ticked` null, with `ticked` twice, a `put_recipe` without `lines`, with no line, with the same line `id` twice, with a null name, with a factor of 0 in a line, a name of 501 characters, an undeclared member inside a line
- **THEN** each answers `400 about:blank`, and the list is unchanged

### Requirement: Putting a recipe replaces its lines
`put_recipe` SHALL make the lines of this recipe those it holds: a line whose `id` is already there SHALL be updated in its place and keep its tick, a new one SHALL arrive unticked at the end, and the others of this recipe SHALL be deleted; the lines of other recipes and those typed by hand SHALL not change, unless it holds their `id` (RG-109).

#### Scenario: A recipe put again keeps its place and its ticks
- **GIVEN** a recipe for six with épinards, ticked, and lait de coco, then « café »
- **WHEN** it is put again for eight with the same two ids and a third line
- **THEN** épinards, still ticked, and lait de coco come first with the new factor, then « café », then the third line, not ticked

#### Scenario: Ingredients left out leave the list
- **GIVEN** a recipe of three lines, and another recipe
- **WHEN** the first is put again with one of its lines
- **THEN** the two others are gone, and the second recipe is unchanged

### Requirement: Gestures on lines that are gone are ignored
`tick` and `remove` SHALL apply to the lines still in the list and ignore every other `id`; `add_line` SHALL change nothing when its line is already there (RG-102, RG-109).

#### Scenario: Ticking a line removed meanwhile changes nothing
- **GIVEN** a list with « café » and the `id` of a line removed since
- **WHEN** both are ticked
- **THEN** it answers `200` with « café » ticked, alone

### Requirement: The list belongs to its user and outlives its recipes
No answer SHALL hold a line of another user, and no change SHALL touch one, whatever the ids sent; deleting an item SHALL leave its lines in the list (RG-79, RG-90, RG-109).

#### Scenario: Another user's lines are out of reach
- **GIVEN** two users, each with a line
- **WHEN** the first ticks and removes the `id` of the other's line, and puts a recipe with it
- **THEN** the other user's list is unchanged, and the first one's answer holds their own lines only

#### Scenario: Deleting a recipe leaves its lines
- **GIVEN** a recipe in the list
- **WHEN** its item is deleted, then the list asked
- **THEN** its lines are there, with its title

### Requirement: Nothing of the list goes to the AI nor to the logs
The list SHALL never be part of a request to the AI, for a private recipe or not, and no log SHALL hold a name, a quantity nor a title of it (RG-12, RG-109, ADR-0027).

#### Scenario: A private recipe in the list is not sent
- **GIVEN** a private recipe in the list, and a public item waiting
- **WHEN** the nightly batch runs
- **THEN** the request holds the public item only, and nothing of the list

#### Scenario: Changing the list logs no content
- **GIVEN** a list changed by each kind of change, and by one refused
- **WHEN** the logs are read
- **THEN** they hold no name, quantity nor title

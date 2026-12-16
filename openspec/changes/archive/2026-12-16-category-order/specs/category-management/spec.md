## MODIFIED Requirements

### Requirement: Only the owner manages a category
Every category operation SHALL require the token, and answer `404` for a category of its path that is unknown, deleted (`DELETE` and a merge sent again excepted) or another user's, writing nothing; an arrangement answers `400 unknown-category` for one in its body (RG-90).

#### Scenario: The category operations need the token
- **WHEN** a client sends each of the six operations without a token, then with a wrong one
- **THEN** each answer is `401` and nothing is written

#### Scenario: Another user's category is not found
- **GIVEN** another user's empty category
- **WHEN** the user edits, deletes and merges it, then names it in an arrangement as a category to move, as a parent and as a sibling
- **THEN** the first three answers are `404`, the others `400 unknown-category`, and the other user's categories and items are unchanged

#### Scenario: A deleted category is not edited
- **GIVEN** a category deleted by hand and a merged one
- **WHEN** the user edits each
- **THEN** both answers are `404`

#### Scenario: A merged category cannot be chosen by hand
- **GIVEN** « Cuisine » merged into « Plantes »
- **WHEN** the user gives an item the category « Cuisine »
- **THEN** the answer is `400 unknown-category` and the item is unchanged

### Requirement: Managing categories sends nothing to the AI and logs no content
No category operation SHALL call the AI service nor queue an item; their log lines and error answers MUST hold ids and counts only, never a name, description, colour or title (RG-12, RG-56, ADR-0027).

#### Scenario: Managing categories sends nothing to the AI
- **GIVEN** public and private items, analysed and waiting
- **WHEN** the user creates, edits, arranges, merges, deletes and lists categories
- **THEN** the AI service receives no call and no item changes its status

#### Scenario: Managing categories logs no content
- **GIVEN** a category named and described `zanzibar` with an item titled `zanzibar`, and the log level `debug`
- **WHEN** the user creates, edits, arranges, merges and deletes it, with refused requests of each kind, and one that fails on a database error
- **THEN** no log line nor problem body contains `zanzibar`

## ADDED Requirements

### Requirement: A category has a position among its siblings
Every answer that holds a category SHALL give its `position` among its siblings, the roots or the categories directly under one same category: a number from 1, or null when it has none. The order of the siblings is: those with a position first, by position, then the others by name; the server gives the positions, the client sorts. A category created, proposed by the AI, moved under another parent by an edit or given another parent by a merge MUST have none, and no sibling is written for it; an edit that keeps the parent, and a merge for its target and for a category others are reunited with, MUST keep it. A database migrated from version 16 SHALL give a null position to every category, writing no row (RG-72, RG-74, RG-90, RG-132, ADR-0032).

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
- **WHEN** the backend migrates it
- **THEN** every category of each user is listed with `position` null and is otherwise as before, the modification sequence is unchanged, and a sync with each token answers no row

### Requirement: An arrangement moves and orders categories in one write
`PATCH /api/categories` SHALL apply together `moves`, each giving a category its new parent or none, and `orders`, each listing siblings in their order, then answer `204`. Moves are applied first; a move to the current parent changes nothing. Under the parent of an order, the listed categories that are there SHALL take the positions 1, 2, 3 and so on, and every other sibling lose its own; a listed category that is elsewhere MUST stay there unchanged. What is below a moved category follows it. Items, names, colours, icons and statuses MUST NOT change; only a category whose parent, position or displayed colour or icon changes is written, once (RG-51, RG-59, RG-72, RG-130, RG-132).

#### Scenario: Siblings take the order given
- **GIVEN** the starting roots, never arranged
- **WHEN** the user orders the roots « Cuisine », « Tech », « Plantes », « Maison & quotidien », « Voyages & sorties », « Jeux vidéo »
- **THEN** the answer is `204`, they have the positions 1 to 6 in that order, and no other category has a position

#### Scenario: A category is moved between two others
- **GIVEN** the starting tree, where « Dev », « IA », « Infra & DevOps » and « Actus » are under « Tech », and an item in the root « Plantes »
- **WHEN** the user moves « Plantes » under « Tech » and orders « Dev », « Plantes », « IA », « Infra & DevOps » and « Actus » there, in one arrangement
- **THEN** « Plantes » is under « Tech » at the position 2, with its item, whose `updated_at` is unchanged

#### Scenario: A category moved without an order has no position
- **GIVEN** « Plantes » at the position 3 among the roots, and the categories under « Tech » never arranged
- **WHEN** the user moves « Plantes » under « Tech », without an order
- **THEN** it is there with `position` null, and no other category is written

#### Scenario: Names swapped between two parents are accepted
- **GIVEN** « Outils » under « Dev » and « outils » under « Maison & quotidien »
- **WHEN** the user moves each under the parent of the other, in one arrangement
- **THEN** the answer is `204`, each is under its new parent with its own name and items, and a restart of the service changes nothing

#### Scenario: A category and its parent swap their places
- **GIVEN** « Tech » holding « Dev », which holds « Java & Spring »
- **WHEN** the user moves « Dev » to the root and « Tech » under « Dev », in one arrangement
- **THEN** the answer is `204`, « Dev » is a root holding « Java & Spring » and « Tech »

#### Scenario: A category the arrangement does not know comes last and stays where it is
- **GIVEN** the categories under « Tech » listed by the user, then a proposal « Kubernetes » filed there
- **WHEN** the user orders the ones listed
- **THEN** « Kubernetes » is still under « Tech », with `position` null

#### Scenario: A sibling moved elsewhere meanwhile stays there
- **GIVEN** « Cloud » listed under « Infra & DevOps », then moved to the root
- **WHEN** the user orders the categories of « Infra & DevOps » as listed
- **THEN** the answer is `204`, « Cloud » is still a root with `position` null, and the others are in the order given

#### Scenario: The last arrangement wins
- **GIVEN** the roots arranged, « Plantes » at the position 1
- **WHEN** the user orders the other roots without « Plantes »
- **THEN** they have the positions from 1, and « Plantes » none

#### Scenario: An arrangement does not accept a proposal
- **GIVEN** a proposed « Kubernetes » under « Infra & DevOps »
- **WHEN** the user moves it to the root and orders the roots with it
- **THEN** it has its parent null, its position, its reason, and is still `proposed`

#### Scenario: An arrangement sent again writes nothing
- **GIVEN** an arrangement with a move and two orders, applied
- **WHEN** the user sends it again
- **THEN** the answer is `204`, and no category has a new `updated_at`

### Requirement: An arrangement is refused as a whole
An arrangement SHALL be checked on the tree it would give, and write nothing when refused, in this order: `400 about:blank` outside the contract; `400 unknown-category` for a category or a parent that is unknown, deleted, merged or another user's; `400 category-loop` when a moved category would be below itself; `409 name-taken` when a moved category joins a sibling of the same normalised name. A write that fails MUST leave every category as it was (RG-51, RG-54, RG-74, RG-90, RG-132, ADR-0017).

#### Scenario: An arrangement outside the contract is refused
- **WHEN** the user sends `{}`, an undeclared member, a move without `parent_id`, a null `category_id`, an id of 0, an order without any category, the same category moved twice, the same siblings ordered twice, and the same category twice in an order
- **THEN** each answer is `400 about:blank` and the list is unchanged

#### Scenario: A category gone meanwhile refuses the arrangement
- **GIVEN** a category deleted by hand and a merged one
- **WHEN** the user moves another category and names each of them in turn as the category to move, as the parent of a move or of an order, and as a sibling
- **THEN** each answer is `400 unknown-category` and nothing moved

#### Scenario: A loop made of several moves is refused
- **GIVEN** the roots « Cuisine » and « Plantes »
- **WHEN** the user moves each under the other, in one arrangement
- **THEN** the answer is `400 category-loop` and both are still roots

#### Scenario: A name taken at the end is refused
- **GIVEN** « Outils » under « Dev » and « outils » under « Maison & quotidien »
- **WHEN** the user moves the first under « Maison & quotidien » and orders the roots, in one arrangement
- **THEN** the answer is `409 name-taken`, and neither the move nor the order is applied

#### Scenario: An arrangement that fails writes nothing
- **GIVEN** a database that refuses the write of the second category of an arrangement
- **WHEN** the user sends the arrangement
- **THEN** the answer is `500` and the list is unchanged

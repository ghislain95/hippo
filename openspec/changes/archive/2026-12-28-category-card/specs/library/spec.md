## ADDED Requirements

### Requirement: The page of a category offers its gestures
The bar of the page of a category SHALL have, after « Capturer » and « Filtrer », a menu « ⋯ » read « Gérer la catégorie », with the gestures its row has on the shelves, in the same order (`classification-actions`), « Supprimer » included when it is empty, and under the reason of the AI for a proposal. It SHALL follow the copy, and be absent from any other list and once the copy no longer holds the category. While a write waits, « Envoi au serveur… » SHALL be shown on the page and the gestures be disabled. Once the category is deleted or merged from there, its page SHALL close (RG-56, RG-72, RG-74, RG-131).

#### Scenario: The menu of the page is the one of the row
- **GIVEN** a copy holding Cuisine, with an item, the empty Ménage, and Kubernetes, proposed with a reason
- **WHEN** the page of each is opened
- **THEN** the menu of each has the actions of its row on the shelves, in the same order, Ménage alone with « Supprimer », and the one of Kubernetes is titled « Proposée par l'IA : « <reason> » »

#### Scenario: The page follows what its menu changed
- **GIVEN** the page of Cuisine, orange
- **WHEN** « Modifier… » is chosen, the swatch « Vert » and « Enregistrer » pressed, and the next sync brings it
- **THEN** the page is there once the card is closed, « Enregistré. » is said, and its header is green after the sync

#### Scenario: A subcategory is created from the page
- **GIVEN** the page of Voyages
- **WHEN** « Nouvelle sous-catégorie » is chosen, « Lille » created, and the next sync brings it
- **THEN** the card had « Voyages › » over its name, « « Lille » est dans Voyages. » is said, and Lille is among the subcategories of the page

#### Scenario: The page of a category that is no more closes
- **GIVEN** the page of the empty Ménage, then the page of Photo
- **WHEN** « Supprimer » is chosen and confirmed on the first, Photo merged into Maison on the second, and the server accepts each
- **THEN** each time the shelves are shown

#### Scenario: A refused deletion leaves the page
- **GIVEN** the page of the empty Ménage
- **WHEN** « Supprimer » is confirmed and the server answers `409` `urn:hippo:problem:category-not-empty`
- **THEN** « Hippo a refusé » is shown, and the page is still there

#### Scenario: Without a category there is no menu
- **WHEN** « Tous les éléments », a type and a tag are opened, then the page of Cuisine, that a sync then removes
- **THEN** « Gérer la catégorie » is absent from the first three, then there, then absent

# category-arrangement Specification

## Purpose
The « Organiser » screen of the app: the whole tree of categories rearranged by dragging, or without dragging by VoiceOver, kept as a draft and written to the server at once by « Terminé », and what happens to that work without network, after a refusal or when the categories change meanwhile.

Terms used below: **siblings** are the roots, or the categories directly under one same category; **arranged** siblings are those the user placed, which have a position (RG-132); the **copy** is the app's local copy (`offline-cache`); the **draft** is what the screen shows and « Terminé » sends. Every scenario runs in jest on a real SQLite copy and a fake server.

## Requirements

### Requirement: Organiser opens the whole tree for rearranging
« Organiser », beside « Catégories » on the shelves, SHALL be offered as soon as the copy holds two categories, and open a full screen with « Annuler », « Organiser », « Terminé », « Glisse une catégorie entre deux autres, ou sur une autre pour la mettre dedans. », and every category of the copy in the order of the shelves, unfolded as they are there; touching one that has subcategories folds or unfolds it. Each row SHALL show its icon, its name uncut, its number, « Proposée » for a proposal, and a handle at least 44 points wide and high, at every text size (RG-51, RG-73, RG-132).

#### Scenario: Organiser opens on the tree as the shelves show it
- **GIVEN** a copy holding Tech, unfolded on the shelves, Dev under it, folded, Java & Spring under Dev, Cuisine, and the proposed Kubernetes under Tech
- **WHEN** « Organiser » is pressed, then Dev touched
- **THEN** it read Cuisine, Tech, Dev, Kubernetes with « Proposée », then Java & Spring under Dev too, each with its number, and no tab, no search and no « Nouvelle catégorie » is shown

#### Scenario: A lone category is not arranged
- **GIVEN** a copy holding one category
- **WHEN** the library is shown
- **THEN** « Organiser » is not offered

#### Scenario: A row keeps its name and its handle at the largest text size
- **GIVEN** a category named « Conteneurs & orchestration » at the third level
- **WHEN** « Organiser » is shown at a standard text size, then at the largest accessibility size
- **THEN** its name is not cut and its handle is 44 points at least each time

### Requirement: A category is dragged by its handle
Dragging a category by its handle SHALL take with it all that is below it. Dropped between two categories, it SHALL go there, at their level, and their order becomes the user's; dropped onto one, it SHALL go inside it, last where the categories there were arranged and at its place by name where they never were, and that one is unfolded; dropped below every row, it becomes the last root. Dropped on itself, on a category below it, or interrupted, it SHALL stay where it was. A touch beside the handle MUST NOT drag (RG-51, RG-132).

#### Scenario: A category is dropped between two others
- **GIVEN** the roots Cuisine, Plantes and Tech, never arranged
- **WHEN** Tech is dragged by its handle above Cuisine
- **THEN** they read Tech, Cuisine, Plantes

#### Scenario: A category is dropped between two others of another level
- **GIVEN** Tech, unfolded on Dev and IA, and the root Plantes
- **WHEN** Plantes is dragged between Dev and IA
- **THEN** Plantes is under Tech, between them, set in as they are, and Tech counts its items

#### Scenario: A category dropped just under an unfolded one goes first inside it
- **GIVEN** Tech, unfolded on Dev and IA, and the root Plantes
- **WHEN** Plantes is dropped on the bottom edge of Tech
- **THEN** Tech holds Plantes, Dev, IA, in that order

#### Scenario: A category is dropped onto another
- **GIVEN** Maison, folded, with Bricolage and Ménage never arranged, Tech, folded, with IA then Dev arranged, and the roots Cuisine and Actus
- **WHEN** Cuisine is dropped onto Maison and Actus onto Tech
- **THEN** both are unfolded, Maison holds Bricolage, Cuisine, Ménage, and Tech holds IA, Dev, Actus

#### Scenario: A category is dropped below every row
- **GIVEN** the roots Cuisine and Tech, Tech unfolded on Dev, the last row
- **WHEN** Cuisine, then Dev, are dropped below every row
- **THEN** the roots are Tech, Cuisine, Dev

#### Scenario: A category dropped on itself or below itself stays
- **GIVEN** Tech, unfolded on Dev
- **WHEN** Tech is dropped on itself, then on Dev, then its drag is interrupted over Cuisine
- **THEN** nothing changed

#### Scenario: A touch beside the handle does not drag
- **GIVEN** the roots Cuisine and Tech
- **WHEN** a finger goes from the name of Tech to above Cuisine
- **THEN** nothing is dragged and the order is the same

#### Scenario: A folded category unfolds under a pause
- **GIVEN** Maison, folded, with Ménage under it, and the root Cuisine
- **WHEN** Cuisine is held over Maison for less than 0.65 second, then for longer, then dropped after Ménage
- **THEN** Maison was folded, then unfolded, and Cuisine is in it, after Ménage

#### Scenario: The list scrolls near its edges
- **GIVEN** more categories than the screen holds
- **WHEN** the first one is held near the bottom until the last row is shown, then dropped below it
- **THEN** the list scrolled as long as the finger was there and no further than its end, and the category is the last root

#### Scenario: A name taken at the place is refused at the drop
- **GIVEN** Outils under Dev and « outils » under Maison
- **WHEN** the first is dropped onto Maison
- **THEN** « « Outils » existe déjà sous Maison. Pour réunir les deux, fusionne-les. » is shown, and Outils is still under Dev

### Requirement: Terminé sends the whole arrangement once
Nothing SHALL be sent before « Terminé », which SHALL send the categories moved and the orders changed, and only them, in one request; once accepted, the screen closes, « Catégories réorganisées » is announced and one sync is requested. Without any change it SHALL close and send nothing. While the answer is awaited, « Envoi au serveur… » is shown and nothing can be touched (RG-56, RG-132, ADR-0018).

#### Scenario: Terminé sends the moves and the orders
- **GIVEN** the roots Cuisine, id 2, Maison, id 4, Plantes, id 5, and Tech, id 9, with Dev, id 1, under it, none arranged
- **WHEN** Tech is dropped above Cuisine, Plantes onto Maison, « Terminé » pressed, and the server answers `204`
- **THEN** the server received one request, `PATCH /api/categories` with the move of 5 under 4 and the order 9, 2, 4 of the roots, the screen is closed and one sync was requested

#### Scenario: What was put back is not sent
- **GIVEN** the roots Cuisine and Tech, never arranged
- **WHEN** Tech is dropped above Cuisine, then below it, and « Terminé » pressed
- **THEN** the screen is closed and nothing was sent

#### Scenario: Nothing is touched while the answer is awaited
- **GIVEN** a changed arrangement and a server that has not answered
- **WHEN** « Terminé » is pressed, then pressed again, and a category dragged
- **THEN** « Envoi au serveur… » is shown, one request was sent, and nothing moved

### Requirement: The work of the user is never lost in silence
« Annuler » SHALL close the screen and send nothing; any other way out SHALL ask « Abandonner ton rangement ? » when something changed. An arrangement without answer or refused SHALL be said, and stay on the screen to be sent again. When the copy changes meanwhile, the screen SHALL show what it brings, with what the user did still applied to the categories that remain; during a drag, only once it ends. A move this makes impossible, its category or its parent gone or a loop closed, SHALL be taken out and said once, the rest kept (RG-97, RG-132).

#### Scenario: Annuler changes nothing
- **GIVEN** Tech dropped above Cuisine
- **WHEN** « Annuler » is pressed
- **THEN** « Rien n'a changé » is announced, nothing was sent, and the shelves read Cuisine, Tech

#### Scenario: Another way out asks first
- **GIVEN** Tech dropped above Cuisine
- **WHEN** the app goes back from the screen otherwise than by « Annuler », « Continuer » is chosen, then it goes back again and « Abandonner » is chosen
- **THEN** « Abandonner ton rangement ? » was asked twice, the arrangement was still there after the first, and the shelves are shown as they were after the second

#### Scenario: Without network the arrangement stays and can be sent again
- **GIVEN** a changed arrangement and no network
- **WHEN** « Terminé » is pressed, then the network is back and « Terminé » pressed again
- **THEN** « Pas de réseau » with « Ton rangement reste à l'écran. Touche « Terminé » une fois connecté. » was shown, and the server received the arrangement once

#### Scenario: An arrangement accepted without its answer is not sent twice
- **GIVEN** a changed arrangement the server applied, its answer lost
- **WHEN** the next sync brings it and « Terminé » is pressed again
- **THEN** nothing is sent and the screen is closed

#### Scenario: A category gone meanwhile leaves the rest of the work
- **GIVEN** Plantes dropped onto Maison and Tech above Cuisine, and Plantes merged on the server meanwhile
- **WHEN** « Terminé » is pressed, the server answers `400` `urn:hippo:problem:unknown-category`, the sync removes Plantes, and « Terminé » is pressed again
- **THEN** « Tes catégories ont changé » was shown, Tech stayed above Cuisine, and the second request holds the order of the roots only

#### Scenario: A loop or a name taken meanwhile keeps the arrangement
- **GIVEN** a changed arrangement
- **WHEN** « Terminé » is answered `400` `urn:hippo:problem:category-loop`, then `409` `urn:hippo:problem:name-taken`
- **THEN** « Tes catégories ont changé » is shown each time, and the arrangement is still on the screen

#### Scenario: A move that became impossible is taken out and said
- **GIVEN** the roots Cuisine, Maison, Plantes and Tech, Plantes dropped onto Maison and Tech above Cuisine
- **WHEN** a sync puts Maison under Plantes, another brings the root Photo, then « Terminé » is pressed
- **THEN** « Tes catégories ont changé » with « Ce qui n'est plus possible a été retiré. Vérifie ton rangement, puis touche « Terminé ». » was shown once, Plantes is a root again, and the request holds no move, with Tech still above Cuisine

#### Scenario: A server that does not know the gesture is said
- **GIVEN** a changed arrangement and a server older than the gesture
- **WHEN** « Terminé » is pressed and the server answers `404`
- **THEN** « Serveur pas encore à jour » is shown, and not « Cette catégorie n'existe plus. »

#### Scenario: A category that appears meanwhile is shown at its place
- **GIVEN** Tech dropped above Cuisine, and IA being dragged
- **WHEN** a sync brings a proposed root Photo, then IA is dropped onto Tech
- **THEN** Photo is not shown during the drag, then is the last root, and Tech is still above Cuisine with IA in it

### Requirement: A category is arranged without dragging
Each row SHALL be one element for VoiceOver, read with its place among its siblings, and offer « Monter » and « Descendre », absent at an end, and « Déplacer vers… », which offers « Tout en haut, sans parent », then every category but itself and those below it, the current place checked, and changes the screen only, at one touch. Every change SHALL be announced (RG-132).

#### Scenario: VoiceOver moves a category up and down
- **GIVEN** the roots Cuisine, Plantes and Tech, never arranged
- **WHEN** « Monter » is chosen on Tech
- **THEN** they read Cuisine, Tech, Plantes, « Ordre changé, 2 sur 3 » is announced, Tech is read with « 2 sur 3 », Cuisine offers no « Monter » and Plantes no « Descendre »

#### Scenario: VoiceOver moves a category elsewhere
- **GIVEN** the roots Cuisine and Maison, with Ménage under Maison
- **WHEN** « Déplacer vers… » is chosen on Cuisine, then Maison, then on Ménage « Tout en haut, sans parent »
- **THEN** « Cuisine est dans Maison », then « Ménage est tout en haut » are announced, the screen shows both at their place, and nothing was sent

### Requirement: Every list of categories has the same order
The shelves, « Organiser », the filter, « Ranger », the card of a category, « Fusionner dans… » and the subcategories of a page SHALL list the categories in the one order the copy gives (`offline-cache`), online or not. On the shelves, where two roots stand on a line, what they unfold SHALL come under that line (`library-shelves`): the roots, and those under each, keep that order among themselves. In its card, the row of the category itself stands right under the place chosen, before the others there: it says where it goes, not its place among them (RG-97, RG-131, RG-132).

#### Scenario: Every list follows the order of the user
- **GIVEN** a copy with the roots Tech, Cuisine and Actus arranged in that order, IA then Dev arranged under Tech, an item, and no network
- **WHEN** each of these lists is opened, Tech unfolded where it can be
- **THEN** each shows the categories it offers in the order Tech, IA, Dev, Cuisine, Actus; the shelves too when they are in rows, and in the order Tech, Cuisine, IA, Dev, Actus when they are in tiles, two by line

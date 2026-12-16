## MODIFIED Requirements

### Requirement: A row offers the gestures its state allows
A long press on a row SHALL open the native context menu of its gestures, and VoiceOver SHALL offer the same gestures as actions of the row: a proposal offers « Accepter »; a category, at any level, « Modifier… » and « Nouvelle sous-catégorie », « Déplacer vers… » only when another place than its own exists, « Supprimer » only when the copy sees it without item nor subcategory; a type « Renommer… », a proposed one « Fusionner dans… »; a tag « Renommer… » and « Fusionner dans… », the latter only when a valid target exists (RG-56, RG-72, RG-74, RG-132).

#### Scenario: A proposed subcategory with items offers accept, edit and merge
- **GIVEN** a copy holding the root Infra & DevOps and its proposed subcategory Kubernetes with 3 items
- **WHEN** the actions of Kubernetes are read
- **THEN** they are « Accepter », « Modifier… », « Déplacer vers… », « Nouvelle sous-catégorie », « Fusionner dans… », in that order

#### Scenario: An empty active root offers every category gesture
- **GIVEN** a copy holding the active roots Ménage, without item nor subcategory, and Cuisine
- **WHEN** the actions of Ménage are read
- **THEN** they are « Modifier… », « Déplacer vers… », « Nouvelle sous-catégorie », « Fusionner dans… », « Supprimer », in that order

#### Scenario: A root with an empty subcategory offers no deletion
- **GIVEN** a copy holding the root Dev without item, and its subcategory Java & Spring without item
- **WHEN** the actions of Dev are read
- **THEN** « Supprimer » is not among them

#### Scenario: A lone category offers no merge
- **GIVEN** a copy holding the root Cuisine only
- **WHEN** the actions of Cuisine are read
- **THEN** « Fusionner dans… » is not among them

#### Scenario: An active type offers renaming only
- **GIVEN** a copy holding the active types Tuto and Recette
- **WHEN** the actions of Tuto are read
- **THEN** they are « Renommer… » only

#### Scenario: A proposed type offers accept, rename and merge
- **GIVEN** a copy holding the proposed type Guide vidéo and the active type Tuto
- **WHEN** the actions of Guide vidéo are read
- **THEN** they are « Accepter », « Renommer… », « Fusionner dans… », in that order

#### Scenario: A tag offers rename and merge
- **GIVEN** a copy holding the tags `k8s` and `kubernetes`, each carried by an item
- **WHEN** the actions of `k8s` are read
- **THEN** they are « Renommer… », « Fusionner dans… », in that order

#### Scenario: A subcategory with an empty subcategory offers no deletion
- **GIVEN** a copy holding Tech, Dev under it and Java & Spring under Dev, without any item
- **WHEN** the actions of Dev are read
- **THEN** « Supprimer » is not among them, while it is among those of Java & Spring

#### Scenario: A lone root offers no move
- **GIVEN** a copy holding the root Cuisine only, then Cuisine and Desserts under it
- **WHEN** the actions of Cuisine, then those of Desserts are read
- **THEN** « Déplacer vers… » is not among those of Cuisine either time, and is among those of Desserts

## ADDED Requirements

### Requirement: A category is moved from a sheet of every place
« Déplacer vers… » SHALL open a sheet titled with the category, offering « Tout en haut, sans parent », then every category but itself and those below it, in the order and with the setting in of the unfolded shelves, the current place checked, VoiceOver reading where a subcategory is after its name. Touching another place SHALL send the new parent at once, without confirmation; touching the current one closes the sheet and sends nothing. Once accepted, the sheet closes, VoiceOver says where the category is, and the category it went into is unfolded on the shelves with those above it. A refusal is said and leaves the sheet open, unless the category is gone (RG-51, RG-74, RG-102, RG-132).

#### Scenario: A category is moved by one touch
- **GIVEN** a copy holding the root Cuisine, id 2, with Desserts under it, and Maison, id 4, folded, with Ménage under it
- **WHEN** « Déplacer vers… » is chosen on Cuisine, Maison touched, the server answers `200` and the next sync gives Cuisine under Maison
- **THEN** « Tout en haut, sans parent », checked, Maison and Ménage were offered, and neither Cuisine nor Desserts; the server received `PATCH /api/categories/2` with the body `{"parent_id":4}`; « Cuisine est dans Maison » was announced; and on the shelves Maison is unfolded, with Cuisine then Ménage under it

#### Scenario: A category is moved to the root
- **GIVEN** a copy holding Maison and its subcategory Cuisine, id 2
- **WHEN** « Déplacer vers… » is chosen on Cuisine, « Tout en haut, sans parent » touched, and the server answers `200`
- **THEN** the server received the body `{"parent_id":null}`, and « Cuisine est tout en haut » was announced

#### Scenario: The current place sends nothing
- **GIVEN** a copy holding Maison and its subcategory Cuisine
- **WHEN** « Déplacer vers… » is chosen on Cuisine and Maison, checked, is touched
- **THEN** the sheet is closed and nothing was sent

#### Scenario: A name taken at the new place is said
- **GIVEN** a copy holding Dev with its subcategory Outils, and Maison
- **WHEN** Outils is moved to Maison and the server answers `409` `urn:hippo:problem:name-taken`
- **THEN** « « Outils » existe déjà sous Maison. Pour réunir les deux, fusionne-les. » is shown, and the sheet is still open

#### Scenario: A category gone meanwhile closes the sheet
- **GIVEN** a copy holding Cuisine, removed on the server meanwhile, and Maison
- **WHEN** Cuisine is moved to Maison and the server answers `404`
- **THEN** « Cette catégorie n'existe plus. » is shown and the sheet is closed

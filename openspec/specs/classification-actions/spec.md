# classification-actions Specification

## Purpose
The app-side management gestures on categories, content types and tags: which gestures a row offers, the one card that creates, edits and moves a category, with the whole tree in it, the sheet of a type, confirmations, online-only writes to the server followed by a sync, a lost answer sent again, and the refusals told to the user. Reached from the shelves of the library (`library-shelves`), and reused by the review (E5-06).

## Requirements

### Requirement: A gesture writes to the server, then asks for a sync
A gesture SHALL write to the server through the management routes, online only, and once the server answered, or failed to, the app SHALL request one sync; the app MUST NOT change its local copy itself, which shows the change once the sync has applied it. One exception: a category just created SHALL be shown at once, as the server answered it, on the shelves with its gestures disabled and in « Ranger », until the copy holds it; the shelves SHALL forget it when the next sync ends without it (RG-56, RG-97, ADR-0018, ADR-0035).

#### Scenario: Accepting a proposed category writes its status, then syncs
- **GIVEN** a copy holding the proposed category Kubernetes, id 7
- **WHEN** « Accepter » is chosen on it, the server answers `200`, and the next sync answers Kubernetes active
- **THEN** the server received `PATCH /api/categories/7` with the body `{"status":"active"}`, one sync was requested after its answer, and « Proposée » is no longer shown

#### Scenario: Accepting a proposed type writes its status, then syncs
- **GIVEN** a copy holding the proposed type `video_guide` named Guide vidéo
- **WHEN** « Accepter » is chosen on it and the server answers `200`
- **THEN** the server received `PATCH /api/content-types/video_guide` with the body `{"status":"active"}`, and one sync was requested after its answer

#### Scenario: The copy is unchanged until the sync applies the change
- **GIVEN** a copy holding the proposed category Kubernetes, and a sync that has not answered yet
- **WHEN** « Accepter » is chosen and the server answers `200`
- **THEN** « Proposée » is still shown on Kubernetes until the sync's page is applied

#### Scenario: A refused write also asks for a sync
- **GIVEN** a copy holding the empty category Ménage, id 9
- **WHEN** it is deleted and the server answers `409` `urn:hippo:problem:category-not-empty`
- **THEN** one sync was requested after the answer

#### Scenario: A category just created is on the shelves before the sync
- **GIVEN** the shelves, and a sync that has not answered yet
- **WHEN** the root Jardin is created, then the sync brings it, then Balcon is created and its sync ends without it
- **THEN** Jardin is shown once, at its place, before the sync and after it, its gestures disabled before it and offered after it; Balcon is shown, then gone

### Requirement: A category is edited in the same card, that sends only what changed
« Modifier… » SHALL open the card on « Couleur et icône », to rename, describe, move and recolour a category and to change its icon, starting from the copy; « Enregistrer » SHALL stay disabled while nothing changed, and SHALL send only the members changed, so that a name or description the AI wrote and the user did not touch is never sent back. Once accepted, the card SHALL close and « Enregistré. », or where the category is now when it was moved, be said (RG-52, RG-72, RG-74, RG-130).

#### Scenario: Only the changed member is sent
- **GIVEN** a copy holding the category Cuisine, id 2, described « Recettes »
- **WHEN** « Modifier… » is chosen, the description changed to « Recettes et astuces » and « Enregistrer » pressed
- **THEN** the server received `PATCH /api/categories/2` with the body `{"description":"Recettes et astuces"}` only, and « Enregistré. » is said

#### Scenario: Nothing changed keeps Enregistrer disabled
- **GIVEN** a copy holding the category Cuisine
- **WHEN** « Modifier… » is chosen, the name changed and changed back
- **THEN** « Enregistrer » is disabled and nothing was sent

#### Scenario: A name with a line break is shown on one line and not sent untouched
- **GIVEN** a copy holding a proposed category whose name holds a line break between « Infra » and « cloud », and whose description is 250 characters long
- **WHEN** « Modifier… » is chosen, the colour changed and « Enregistrer » pressed
- **THEN** the name field reads « Infra cloud », and the server received a body with `color` only

#### Scenario: A cleared description is sent as null
- **GIVEN** a copy holding the category Cuisine, id 2, described « Recettes »
- **WHEN** its description is emptied and « Enregistrer » pressed
- **THEN** the server received `PATCH /api/categories/2` with the body `{"description":null}`

#### Scenario: The sheet of a proposal says what accepts it
- **GIVEN** a copy holding the proposed category Kubernetes
- **WHEN** « Modifier… » is chosen on it
- **THEN** « Proposée par l'IA. Renommer l'accepte ; changer la description, l'emplacement, la couleur ou l'icône, non. » is visible

#### Scenario: A taken name under the parent is said under the field
- **GIVEN** a copy holding the root Infra & DevOps and its subcategory Kubernetes
- **WHEN** Kubernetes is renamed « Conteneurs » and the server answers `409` `urn:hippo:problem:name-taken`
- **THEN** « « Conteneurs » existe déjà sous Infra & DevOps. Pour réunir les deux, fusionne-les. » is shown under the name, and the card stays open

#### Scenario: A subcategory takes its root's colour again
- **GIVEN** a copy holding Voyages and its subcategory Lille, id 5, coloured `#B3366B`
- **WHEN** « Comme Voyages » is chosen for the colour and « Enregistrer » pressed
- **THEN** the server received `PATCH /api/categories/5` with the body `{"color":null}`

#### Scenario: A description too long is refused before sending
- **GIVEN** a copy holding the category Cuisine
- **WHEN** its description is replaced by 201 characters
- **THEN** « 200 caractères au plus. » is shown under it, « Enregistrer » is disabled, and nothing was sent

#### Scenario: A proposal renamed is accepted
- **GIVEN** a copy holding the proposed category Kubernetes, id 7
- **WHEN** it is renamed « Conteneurs » in its card, the server answers `200` with it active, and the next sync brings it
- **THEN** the server received the body `{"name":"Conteneurs"}` only, and « Proposée » is no longer shown

#### Scenario: A name shared before is not refused while it is not touched
- **GIVEN** a copy holding two roots « Outils », one of them id 6
- **WHEN** « Modifier… » is chosen on it, another colour chosen and « Enregistrer » pressed
- **THEN** the button never read « « Outils » existe déjà ici », and the server received `color` only

### Requirement: An empty category is deleted after a confirmation
« Supprimer » SHALL ask « Supprimer « <nom> » ? » with « Elle est vide. La suppression ne s'annule pas. », then delete the category; a category the server finds not empty is not deleted and the refusal is shown (RG-74, RG-98).

#### Scenario: A confirmed deletion is sent, then syncs
- **GIVEN** a copy holding the empty root Ménage, id 9
- **WHEN** « Supprimer » is chosen, « Supprimer » confirmed, and the server answers `204`
- **THEN** « Supprimer « Ménage » ? » and « Elle est vide. La suppression ne s'annule pas. » were shown, the server received `DELETE /api/categories/9`, and one sync was requested

#### Scenario: A category the server finds not empty is not deleted
- **GIVEN** a copy holding the empty root Ménage
- **WHEN** it is deleted and the server answers `409` `urn:hippo:problem:category-not-empty` with the detail « Seule une catégorie sans élément ni sous-catégorie peut être supprimée. »
- **THEN** « Hippo a refusé » is shown with that detail as is

### Requirement: Without network a gesture is refused and nothing is queued
A gesture whose request gets no answer (no network, no answer within 15 seconds, or `502`, `503`, `504`) SHALL show « Pas de réseau » with « Ce changement se fait sur le serveur. Réessaie une fois connecté. » and SHALL NOT be kept to be sent later; a merge is the exception below (RG-97, ADR-0018).

#### Scenario: Without network a gesture is refused
- **GIVEN** a copy holding the proposed category Kubernetes, and no network
- **WHEN** « Accepter » is chosen on it
- **THEN** « Pas de réseau » and « Ce changement se fait sur le serveur. Réessaie une fois connecté. » are shown, « Proposée » is still shown, and once the network is back and the app synced, no write was sent again

#### Scenario: A gateway error is no network
- **GIVEN** a copy holding the tag `helm`
- **WHEN** it is renamed and the server answers `503`
- **THEN** « Pas de réseau » is shown

#### Scenario: A server that does not answer within 15 seconds is no network
- **GIVEN** a copy holding the category Ménage, and a server that never answers
- **WHEN** it is deleted and 15 seconds pass
- **THEN** the request is cancelled and « Pas de réseau » is shown

### Requirement: A merge whose answer is lost can be sent again as is
A merge whose request gets no answer SHALL show « Serveur injoignable » with « La fusion a peut-être eu lieu. Réessayer la renvoie sans risque. », « Annuler » and « Réessayer », which sends the very same request again; the server then answers the target without writing (RG-72, RG-74).

#### Scenario: A merge sent again after a lost answer succeeds
- **GIVEN** a copy holding the tag `k8s`, id 5, and the tag `kubernetes`, id 3
- **WHEN** `k8s` is merged into `kubernetes`, the request gets no answer, « Réessayer » is pressed and the server answers `200` with `kubernetes`
- **THEN** the server received `POST /api/tags/5/merge` with the body `{"target_id":3}` twice, and a sync was requested after each attempt

### Requirement: One gesture at a time
While a write waits for its answer, the app SHALL show « Envoi au serveur… », SHALL disable the confirming button of its sheet, and SHALL NOT send another management write; a gesture chosen meanwhile sends nothing (RG-56).

#### Scenario: A second gesture while a write waits sends nothing
- **GIVEN** a copy holding the proposed categories Kubernetes and Helm, and a server that has not answered the acceptance of Kubernetes
- **WHEN** « Accepter » is chosen on Helm
- **THEN** « Envoi au serveur… » is visible, and the server received one request only

### Requirement: Managing logs nothing
No log line SHALL hold a category, type or tag name or description, a request body or the token, on success or failure (ADR-0027).

#### Scenario: Managing logs no name
- **GIVEN** a copy holding the category « Tarte tatin » and the tag `vinaigre`
- **WHEN** the category is renamed « Pâtisserie » and the server answers `400`, then the tag is merged without answer
- **THEN** no console output holds « Tarte », « Pâtisserie », `vinaigre` nor the token

### Requirement: A category can be placed under any category that is not below it
« Où la mettre » SHALL offer « Premier niveau » and every category of the copy at any level, proposals included, in the order and with the setting in of the unfolded shelves of the library, the category itself and those below it excluded, VoiceOver reading where a subcategory is after its name, as the shelves do; a category that has subcategories in the copy SHALL say « Ses sous-catégories la suivent. » (RG-51, RG-73, RG-132).

#### Scenario: A move sends the new parent
- **GIVEN** a copy holding the roots Kubernetes, id 7, and Infra & DevOps, id 3
- **WHEN** Kubernetes is placed under Infra & DevOps and « Enregistrer » pressed
- **THEN** the server received `PATCH /api/categories/7` with the body `{"parent_id":3}`

#### Scenario: The emplacement leaves out the category and what is below it
- **GIVEN** a copy holding Tech, Dev under it and Java & Spring under Dev, and Maison, with its subcategory Ménage
- **WHEN** « Où la mettre » is shown for Dev
- **THEN** « Premier niveau », Maison, Ménage and Tech are offered; Dev is only the row marked « Ici », under Tech, and Java & Spring is absent

#### Scenario: A category with subcategories is moved
- **GIVEN** a copy holding the root Dev, id 1, with its subcategory Java & Spring, and the root Tech, id 9
- **WHEN** « Modifier… » is chosen on Dev, Tech touched in « Où la mettre » and « Enregistrer » pressed
- **THEN** « Ses sous-catégories la suivent. » was visible, the header read « Tech › », and the server received `PATCH /api/categories/1` with the body `{"parent_id":9}`

#### Scenario: A loop the copy did not see is refused by the server
- **GIVEN** a copy where Dev, moved under Java on the server meanwhile, is still a root, and Java
- **WHEN** Java is placed under Dev and the server answers `400` `urn:hippo:problem:category-loop` with a detail
- **THEN** « Hippo a refusé » is shown with that detail as is, and the card stays open

#### Scenario: The emplacement tells apart two categories of the same name
- **GIVEN** a copy holding Tech, Dev under it and Outils under Dev, and Maison, with its own subcategory Outils, and the root Bricolage
- **WHEN** « Où la mettre » is shown for Bricolage
- **THEN** one is read « Outils, dans Tech › Dev » and the other « Outils, dans Maison », both show « Outils » only, and Maison is read without a place

### Requirement: An icon is chosen in a grid
« Couleur et icône » SHALL offer, under « Icône », every icon of the app's list in one grid that never scrolls sideways, in a fixed order, each a target of 44 points at least with a French name read by VoiceOver, the one chosen marked by a frame and read as selected; a category under another SHALL also offer « Comme <the one above it> », which sends no icon of its own. A root created without a choice sends none (RG-130).

#### Scenario: The grid offers every icon, and the parent's for a subcategory
- **GIVEN** a copy holding the root Voyages
- **WHEN** « Nouvelle catégorie » is opened, then « Nouvelle sous-catégorie » on Voyages
- **THEN** the first offers every icon of the contract's list once, each with a different French name, none selected, and no « Comme »; the second the same icons and « Comme Voyages », selected

#### Scenario: A category is created with its icon
- **GIVEN** a copy without any category
- **WHEN** « Nouvelle catégorie » is opened, « Jardin » typed, the icon « Arbre » chosen and the button pressed, and the server answers `201`
- **THEN** the server received `POST /api/categories` with the body `{"name":"Jardin","color":"#3F71D3","icon":"tree"}`

#### Scenario: Only the icon is sent when it alone changes
- **GIVEN** a copy holding the category Cuisine, id 2, with the icon `cutlery`
- **WHEN** « Modifier… » is chosen, « Couverts » is selected, « Carotte » is chosen and « Enregistrer » pressed
- **THEN** « Carotte » alone was selected, and the server received `PATCH /api/categories/2` with the body `{"icon":"carrot"}`

#### Scenario: A subcategory takes the icon above it again
- **GIVEN** a copy holding Voyages and its subcategory Lille, id 5, with the icon `map_pin`
- **WHEN** « Comme Voyages » is chosen for the icon and « Enregistrer » pressed
- **THEN** the server received `PATCH /api/categories/5` with the body `{"icon":null}`

#### Scenario: An icon the app does not know is kept
- **GIVEN** a copy holding the category Cuisine, id 2, with an icon key the app does not know
- **WHEN** « Modifier… » is chosen, the description changed and « Enregistrer » pressed
- **THEN** no icon was selected, and the server received a body with `description` only

#### Scenario: Every icon of the grid can be touched
- **WHEN** « Nouvelle catégorie » is opened at a standard text size, then at the largest accessibility size
- **THEN** each icon is a target of 44 by 44 points at least, and the symbol in it has the same size each time

### Requirement: A row offers the gestures of its kind and state
A long press on a row SHALL open the native context menu of its gestures, and VoiceOver SHALL offer the same gestures as actions of the row: a proposal offers « Accepter »; a category, at any level, « Modifier… » and « Nouvelle sous-catégorie », « Déplacer vers… » only when another place than its own exists, « Supprimer » only when the copy sees it without item nor subcategory; a type « Modifier… », and, without its own template, « Fusionner dans… », and « Supprimer » only when the copy sees it without item; a tag « Renommer… » and « Fusionner dans… », the latter only when a valid target exists (RG-56, RG-57, RG-72, RG-74, RG-132).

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

#### Scenario: A type with its own template offers its edition only
- **GIVEN** a copy holding the starting types Tuto and Recette, without any item
- **WHEN** the actions of Tuto are read
- **THEN** they are « Modifier… » only

#### Scenario: A proposed type offers accept, edit and merge
- **GIVEN** a copy holding the proposed type Guide vidéo with an item, and the active type Tuto
- **WHEN** the actions of Guide vidéo are read
- **THEN** they are « Accepter », « Modifier… », « Fusionner dans… », in that order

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

#### Scenario: An empty created type offers its deletion
- **GIVEN** a copy holding the created type Podcast without item, and Tuto
- **WHEN** the actions of Podcast are read, then again once an item has this type
- **THEN** they are « Modifier… », « Fusionner dans… », « Supprimer », in that order, then the first two only

### Requirement: A type is created and edited in one sheet that tells the AI reads it
« Nouveau type », and « Modifier… » on a type, SHALL open a sheet with Nom and Quand l'utiliser (facultatif), saying « Le nom et cette phrase sont lus par l'IA pour reconnaître ce type. », and, for a type without its own template, « Ses éléments prennent une fiche générique. ». « Créer » SHALL stay disabled while the name is blank, « Enregistrer » while nothing changed; each SHALL send only the members filled in or changed. A proposed type also shows the AI's reason and « Proposé par l'IA. Renommer l'accepte ; changer la phrase, non. » (RG-09, RG-52, RG-57, RG-72).

#### Scenario: A type is created
- **WHEN** « Nouveau type » is opened, « Podcast » and « Un épisode à écouter. » typed, « Créer » pressed, and the server answers `201`
- **THEN** both sentences were visible, « Créer » was disabled before the name was typed, the server received `POST /api/content-types` with the body `{"name":"Podcast","description":"Un épisode à écouter."}`, the sheet is closed and one sync was requested

#### Scenario: A type is renamed alone
- **GIVEN** a copy holding the starting type Tuto, described
- **WHEN** « Modifier… » is chosen, « Pas à pas » typed as its name and « Enregistrer » pressed
- **THEN** « Ses éléments prennent une fiche générique. » was absent, and the server received `PATCH /api/content-types/tutorial` with the body `{"name":"Pas à pas"}`

#### Scenario: A description is cleared from the sheet
- **GIVEN** a copy holding the created type Podcast, key `podcast`, described
- **WHEN** « Modifier… » is chosen, the sentence emptied and « Enregistrer » pressed
- **THEN** the server received `PATCH /api/content-types/podcast` with the body `{"description":null}`

#### Scenario: A proposed type shows why it was proposed
- **GIVEN** a copy holding the proposed type Guide vidéo with the reason « Vidéos pas à pas. »
- **WHEN** « Modifier… » is chosen
- **THEN** « Vidéos pas à pas. » and « Proposé par l'IA. Renommer l'accepte ; changer la phrase, non. » are visible, and the field Quand l'utiliser is empty

#### Scenario: A taken type name is said under the field
- **WHEN** a type « Recette » is created and the server answers `409` `urn:hippo:problem:name-taken`
- **THEN** « Un autre type porte déjà ce nom. » is shown under the name, and the sheet stays open with what was typed

#### Scenario: A type name or sentence too long is refused before sending
- **WHEN** a name of 41 characters, then one of 40 with a sentence of 201 characters, is typed in « Nouveau type »
- **THEN** « 40 caractères au plus. », then « 200 caractères au plus. », is shown under its field, « Créer » is disabled each time, and nothing was sent

#### Scenario: A type synced from an older server opens without a sentence
- **GIVEN** a copy whose row of Tuto has no `description`
- **WHEN** « Modifier… » is chosen on Tuto
- **THEN** the field Quand l'utiliser is empty and « Enregistrer » is disabled

### Requirement: The sheet of a category or a type keeps what was typed
Closing the sheet that creates or edits a category or a type while it holds a change, by « Annuler » or by pulling it down, SHALL ask « Abandonner tes changements ? », with « Continuer » and « Abandonner »; without a change, or once it is sent, it SHALL close at once. Nothing in it SHALL change until the answer comes. A refused name SHALL bring the sheet back to its top, or be said by an alert when the sheet was closed meanwhile. A creation answered `404` is a refusal like another. After an edition without answer, the next one SHALL send its members again, changed or not: the server may hold them (RG-54, RG-56, RG-74).

#### Scenario: Closing a sheet with changes asks first
- **GIVEN** the sheet « Nouveau type » with « Podcast » typed, then the sheet of the category Cuisine with another colour
- **WHEN** each is closed by « Annuler », then by pulling it down, « Continuer » chosen first and « Abandonner » after
- **THEN** « Abandonner tes changements ? » is asked each time; « Continuer » keeps what was typed, « Abandonner » closes the sheet, and nothing was sent

#### Scenario: Nothing is chosen in a sheet that is being sent
- **GIVEN** a copy holding Maison, and the sheet « Nouvelle catégorie » with « Jardin » typed, sent and not answered yet
- **WHEN** the row of Maison is touched, then « Vert » in « Couleur et icône », and the server answers that the name is taken
- **THEN** neither the place nor the colour changed; « Vert » can be chosen once the answer has come

#### Scenario: Closing a sheet without changes asks nothing
- **GIVEN** the sheet of the type Podcast, its name changed then typed back
- **WHEN** « Annuler » is pressed
- **THEN** the sheet is closed and nothing was asked

#### Scenario: A name refused after the sheet was closed is said
- **GIVEN** the creation of a type « Recette » waiting for its answer
- **WHEN** « Annuler » is pressed, then the server answers `409` `urn:hippo:problem:name-taken`
- **THEN** the sheet closed without asking, and « Un autre type porte déjà ce nom. » is said by an alert over the shelves

#### Scenario: A refused name brings the sheet back to its top
- **GIVEN** the sheet « Nouveau type » with « Recette » typed
- **WHEN** « Créer » is pressed twice, and the server answers `409` `urn:hippo:problem:name-taken` each time
- **THEN** each time the sheet goes back to its top and VoiceOver reads « Un autre type porte déjà ce nom. »

#### Scenario: A creation the server does not know keeps what was typed
- **WHEN** a type « Podcast » is created and the server answers `404`
- **THEN** « Hippo a refusé » and « Le serveur a refusé ce changement (HTTP 404). » are shown, and the sheet stays open with « Podcast »

#### Scenario: An edition without answer sends its members again
- **GIVEN** the type Podcast, key `podcast`, renamed « Émission » in its sheet, without answer
- **WHEN** « Podcast » is typed back and « Enregistrer » pressed
- **THEN** the server received `PATCH /api/content-types/podcast` with the body `{"name":"Podcast"}`

### Requirement: A merge offers its valid targets, then asks for confirmation
« Fusionner dans… » SHALL list the possible targets only: for a category, every category of the copy, at any level, but itself and those below it; for a type, every other type; for a tag, every other tag, by name, with a search. VoiceOver SHALL read where a subcategory is after its name, as the shelves of the library do. Choosing a target SHALL ask for a confirmation that names a target category by its whole path and says the merge cannot be undone; cancelling sends nothing. The confirmation of a type SHALL say that the fiches of its items keep their format: not all are generic, a type corrected by hand keeps its fiche. A type with its own template SHALL have no target and say « Ce type a son propre format : il ne se fusionne pas. » (RG-51, RG-60, RG-72, RG-74, RG-98).

#### Scenario: The category targets leave out what is impossible
- **GIVEN** a copy holding the roots Dev, with its subcategory Java & Spring, and Infra & DevOps, with its subcategory Kubernetes
- **WHEN** « Fusionner dans… » is chosen on Infra & DevOps
- **THEN** Dev and Java & Spring are offered, and neither Infra & DevOps nor Kubernetes

#### Scenario: A category without subcategory can go into another's subcategory
- **GIVEN** a copy holding the root Dev, with its subcategory Java & Spring, and the root Spring without subcategory
- **WHEN** « Fusionner dans… » is chosen on Spring
- **THEN** Dev and Java & Spring are offered

#### Scenario: A cancelled merge sends nothing
- **GIVEN** a copy holding the proposed subcategory Kubernetes with 3 items, and the root Infra & DevOps
- **WHEN** Infra & DevOps is chosen as its target, then « Annuler » in the confirmation
- **THEN** « Fusionner « Kubernetes » dans « Infra & DevOps » ? » and « Ses 3 éléments y passent et « Kubernetes » disparaît. Une fusion ne s'annule pas. » were shown, and nothing was sent

#### Scenario: A confirmed category merge sends its target, then syncs
- **GIVEN** a copy holding the category Kubernetes, id 7, and the root Infra & DevOps, id 3
- **WHEN** Infra & DevOps is chosen as its target, « Fusionner » confirmed, and the server answers `200`
- **THEN** the server received `POST /api/categories/7/merge` with the body `{"target_id":3}`, the sheet is closed and one sync was requested

#### Scenario: The confirmation of a root with subcategories says where they go
- **GIVEN** a copy holding the root Conteneurs, with its subcategory Helm, and the root Infra & DevOps
- **WHEN** Infra & DevOps is chosen as the target of Conteneurs
- **THEN** the confirmation also says « Ses sous-catégories passent sous Infra & DevOps ; celles de même nom y sont réunies. »

#### Scenario: A type merge says the fiches keep their format
- **GIVEN** a copy holding the proposed type `video_guide` named Guide vidéo with 4 items, and the type `tutorial` named Tuto
- **WHEN** Tuto is chosen as its target and « Fusionner » confirmed
- **THEN** « Fusionner le type « Guide vidéo » dans « Tuto » ? » and « Ses 4 éléments y passent. Leurs fiches gardent leur format jusqu'à une réanalyse. Une fusion ne s'annule pas. » were shown, and the server received `POST /api/content-types/video_guide/merge` with the body `{"target_key":"tutorial"}`

#### Scenario: A tag target is searched by name and confirmed
- **GIVEN** a copy holding the tags `k8s`, id 5, on 6 items, `kubernetes`, id 3, and `nas`
- **WHEN** « Fusionner dans… » is chosen on `k8s`, `kube` searched, `kubernetes` chosen and « Fusionner » confirmed
- **THEN** only `kubernetes` was listed after the search, « Fusionner le tag « k8s » dans « kubernetes » ? » and « Ses 6 éléments portent désormais « kubernetes ». Une fusion ne s'annule pas. » were shown, and the server received `POST /api/tags/5/merge` with the body `{"target_id":3}`

#### Scenario: The category targets leave out every level below
- **GIVEN** a copy holding Tech, Dev under it, Java & Spring under Dev and Spring Boot under Java & Spring
- **WHEN** « Fusionner dans… » is chosen on Dev
- **THEN** Tech is the only target offered

#### Scenario: The confirmation names a target subcategory by its whole path
- **GIVEN** a copy holding Maison and Dev, each with its own subcategory Outils, and the root Bricolage
- **WHEN** Outils, under Maison, is chosen as the target of Bricolage
- **THEN** « Fusionner « Bricolage » dans « Maison › Outils » ? » is shown

#### Scenario: The merge targets tell apart two categories of the same name
- **GIVEN** a copy holding Tech, Dev under it and Outils under Dev, and Maison, with its own subcategory Outils, and the root Bricolage
- **WHEN** « Fusionner dans… » is chosen on Bricolage
- **THEN** one is read « Outils, dans Tech › Dev » and the other « Outils, dans Maison », both show « Outils » only, and Maison is read without a place

#### Scenario: A type with its own template says it does not merge
- **GIVEN** a copy holding the starting type Tuto and the proposed type Guide vidéo
- **WHEN** the merge sheet of Tuto is opened by its link
- **THEN** « Ce type a son propre format : il ne se fusionne pas. » is shown, and no target is offered

### Requirement: An empty type is deleted after a confirmation
« Supprimer », on a type, SHALL ask « Supprimer le type « <nom> » ? » with « Il est vide. La suppression ne s'annule pas. », then delete it; a type the server finds not empty is not deleted and the refusal is shown (RG-57, RG-72, RG-98).

#### Scenario: A confirmed deletion of a type is sent, then syncs
- **GIVEN** a copy holding the created type Podcast, key `podcast`, without item
- **WHEN** « Supprimer » is chosen, « Supprimer » confirmed, and the server answers `204`
- **THEN** the confirmation named « Podcast », the server received `DELETE /api/content-types/podcast`, and one sync was requested

#### Scenario: A type the server finds not empty is not deleted
- **GIVEN** a copy holding the created type Podcast without item
- **WHEN** it is deleted and the server answers `409` `urn:hippo:problem:type-not-empty` with the detail « Seul un type sans élément peut être supprimé. Fusionne-le dans un autre pour le vider. »
- **THEN** « Hippo a refusé » is shown with that detail as is

#### Scenario: A created type is merged from the shelves
- **GIVEN** a copy holding the active type Podcast, key `podcast`, created by the user, with 2 items, and Tuto
- **WHEN** « Fusionner dans… » is chosen on Podcast, Tuto chosen and « Fusionner » confirmed
- **THEN** the server received `POST /api/content-types/podcast/merge` with the body `{"target_key":"tutorial"}`

### Requirement: A tag is renamed in a native prompt
« Renommer… », on a tag, SHALL open a prompt filled with the current name; an unchanged or blank name sends nothing; the prompt says « Minuscules, sans accent ; les espaces deviennent des tirets. », and the tag is then shown with the name the server kept, never the one typed (RG-58, RG-74).

#### Scenario: A tag is renamed and shown as the server kept it
- **GIVEN** a copy holding the tag `helm`, id 8, carried by an item
- **WHEN** « Renommer… » is chosen, « Kubernetes Helm » typed and « Renommer » pressed, the server answers `200` with the name `kubernetes-helm`, and the next sync answers the tag so named
- **THEN** the server received `PATCH /api/tags/8` with the body `{"name":"Kubernetes Helm"}`, and the cloud shows `kubernetes-helm` and never « Kubernetes Helm »

#### Scenario: A taken tag name points to merging
- **GIVEN** a copy holding the tags `k8s` and `kubernetes`
- **WHEN** `k8s` is renamed `kubernetes` and the server answers `409` `urn:hippo:problem:name-taken`
- **THEN** « Ce tag existe déjà. Pour réunir les deux, fusionne-les. » is shown

#### Scenario: An unchanged or blank name sends nothing
- **GIVEN** a copy holding the tag `helm`
- **WHEN** it is renamed « helm », then with spaces only
- **THEN** nothing was sent

### Requirement: A refused gesture says why
A refused gesture SHALL be said: `404`, but at a creation, as « Cette catégorie n'existe plus. », « Ce type n'existe plus. » or « Ce tag n'existe plus. »; `401` as « Accès refusé » with « Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli. »; any other refusal as « Hippo a refusé » with the server's `detail` as is, else « Le serveur a refusé ce changement (HTTP <code>). » (RG-56, RG-74).

#### Scenario: A category removed meanwhile is said gone
- **GIVEN** a copy holding the category Kubernetes, removed on the server meanwhile
- **WHEN** « Modifier… » is chosen, its name changed and « Enregistrer » pressed, and the server answers `404`
- **THEN** « Cette catégorie n'existe plus. » is shown and the sheet is closed

#### Scenario: A type given its own template meanwhile is not merged
- **GIVEN** a copy holding the proposed type Guide vidéo, given its own template on the server meanwhile
- **WHEN** it is merged into Tuto and the server answers `409` `urn:hippo:problem:type-has-template` with the detail « Un type qui a son propre format ne se fusionne pas et ne se supprime pas. »
- **THEN** « Hippo a refusé » is shown with that detail

#### Scenario: A refused token is said
- **GIVEN** a copy holding the proposed category Kubernetes
- **WHEN** « Accepter » is chosen and the server answers `401`
- **THEN** « Accès refusé » and « Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli. » are shown

#### Scenario: A refusal without detail gives its status
- **GIVEN** a copy holding the tag `helm`
- **WHEN** it is renamed and the server answers `400` `about:blank` without detail
- **THEN** « Hippo a refusé » and « Le serveur a refusé ce changement (HTTP 400). » are shown

### Requirement: The colour of a category is chosen among nine swatches
The colour SHALL be chosen among the nine swatches of the category palette, in a grid that never scrolls sideways, each with a French name read by VoiceOver, drawn in the shade of the theme and always sent as the colour the palette stores, whatever the shade drawn; a category under another SHALL also offer « Comme <the one above it> », which sends no colour of its own. A new root SHALL have a swatch selected from the opening, the first of those the fewest roots show, and keep it whatever a sync brings. A colour chosen SHALL be kept when the place changes (RG-59).

#### Scenario: Nine swatches, and the root's colour for a subcategory
- **GIVEN** a copy holding the root Voyages
- **WHEN** « Nouvelle catégorie » is opened, then « Nouvelle sous-catégorie » on Voyages
- **THEN** the first offers the swatches « Bleu », « Violet », « Bleu canard », « Ardoise », « Ocre », « Orange », « Vert », « Orchidée » and « Corail », in that order, one selected, and no « Comme », the second the same nine swatches, none selected, and « Comme Voyages », selected

#### Scenario: A swatch is sent as its stored colour in both themes
- **GIVEN** iOS in light appearance, then in dark appearance
- **WHEN** « Nouvelle catégorie » is opened, « Jardin » typed, the swatch « Vert » chosen and the button pressed
- **THEN** the swatch « Vert » is drawn `#4B6A3B`, then `#A0C08B`, and the server received the body `{"name":"Jardin","color":"#32851B"}` each time

#### Scenario: A colour stored in lower case selects its swatch
- **GIVEN** a copy holding the category Cuisine coloured `#bc5805`
- **WHEN** « Modifier… » is chosen on it
- **THEN** the swatch « Orange » is selected

#### Scenario: The colour follows the place until one is chosen
- **GIVEN** a copy holding Maison, « Ocre », and Tech, « Bleu »
- **WHEN** in the card of a new category Maison is touched, then Tech, then the swatch « Vert », then Maison again
- **THEN** its header is ochre, then blue, then green, then still green

### Requirement: One card creates, edits and moves a category
« Nouvelle catégorie », « Nouvelle sous-catégorie », « Modifier… », « Déplacer vers… » and the creation of « Ranger » SHALL open the same card: a header filled with the colour the category will show, with the path above its name (« Premier niveau », or « Maison › Travaux › »), its name, its icon on a button marked with a pencil, and its description, optional; two tabs, « Où la mettre » and « Couleur et icône »; one button at the bottom. It SHALL open on « Où la mettre », and for « Modifier… » on « Couleur et icône », which the button of the icon opens too. The header SHALL follow what is typed and chosen at once. The button SHALL read « Créer « <name> » » or « Enregistrer »; « Donne-lui un nom » while the name is blank, and « « <name> » existe déjà ici » when a sister has it where the category goes: it then sends nothing and puts the cursor in the name. What is written on the header SHALL have a contrast of 4.5:1 at least (RG-51, RG-54, RG-59, RG-74, RG-130).

#### Scenario: Every way in opens the same card, filled in
- **GIVEN** a copy holding Maison, and Travaux under it
- **WHEN** « Nouvelle catégorie », then « Nouvelle sous-catégorie », « Modifier… » and « Déplacer vers… » of Travaux, are chosen in turn
- **THEN** the header reads « Premier niveau » without a name, « Maison › Travaux › » without a name, then twice « Maison › » and « Travaux »; the third is on « Couleur et icône », the others on « Où la mettre »

#### Scenario: The header follows what is chosen
- **GIVEN** a copy holding Maison, « Ocre », with the icon `house`, and Tech, « Bleu »
- **WHEN** in the card of a new category « Bricolage » is typed, Maison touched, then the swatch « Vert »
- **THEN** the header reads « Bricolage », then « Maison › » on the ochre with the house, then is green with the house

#### Scenario: The button says what is missing
- **GIVEN** a copy holding Maison, and Outils under it
- **WHEN** in the card of a new category « outils » is typed and Maison touched, the button pressed, then « Premier niveau » touched
- **THEN** it read « Donne-lui un nom », then « Créer « outils » », then « « outils » existe déjà ici », which sent nothing and put the cursor in the name, then « Créer « outils » »

#### Scenario: The button of the icon opens the colours and the icons
- **WHEN** « Nouvelle catégorie » is opened and the icon of its header pressed
- **THEN** « Couleur et icône » is the tab selected, with the nine swatches and the icons

#### Scenario: What is written on the header is readable
- **WHEN** the header is filled with each colour of the palette, then with light, pale, black and white ones outside it, in both themes
- **THEN** the path, the name, what stands for a blank one, the description, the line about the AI, a refusal and the buttons of the bar have a contrast of 4.5:1 at least on it

### Requirement: A category is created in a card that tells the AI reads it
« Nouvelle catégorie » SHALL open the card without a name, on « Premier niveau », and « Nouvelle sous-catégorie » under its category, both saying under the description « L'IA lit le nom et la description pour ranger. », in sight until the category is sent. Nothing SHALL be sent while the name is blank or taken, and only the members set SHALL be: a root with the colour its header shows, a category under another without a colour nor an icon unless one was chosen. Once the server has created it, the card SHALL close, and a message say where it is: « « Jardin » est créée. » for a root, « « Lille » est dans Voyages. » otherwise. Without network, the card SHALL say « Pas de réseau. Créer et modifier demandent le serveur. » (RG-12, RG-51, RG-52, RG-54, RG-59, RG-74, RG-97, RG-130).

#### Scenario: Nothing is sent while the name is blank
- **WHEN** « Nouvelle catégorie » is opened and the button pressed with the name left blank, then holding spaces only
- **THEN** each time the button read « Donne-lui un nom », the cursor is put in the name and nothing is sent, and « L'IA lit le nom et la description pour ranger. » is visible

#### Scenario: A root is created with its swatch
- **WHEN** « Nouvelle catégorie » is opened, « Jardin » typed, the swatch « Vert » chosen and « Créer « Jardin » » pressed, and the server answers `201`
- **THEN** the server received `POST /api/categories` with the body `{"name":"Jardin","color":"#32851B"}`, the card is closed, « « Jardin » est créée. » is said and one sync was requested

#### Scenario: A subcategory is created under its root with the root's colour
- **GIVEN** a copy holding the root Voyages, id 4
- **WHEN** « Nouvelle sous-catégorie » is chosen on Voyages, the header reads « Voyages › », « Comme Voyages » is selected for the colour and for the icon, « Lille » is typed and the button pressed
- **THEN** the server received `POST /api/categories` with the body `{"name":"Lille","parent_id":4}`, and « « Lille » est dans Voyages. » is said

#### Scenario: A taken name is said under the name
- **WHEN** a root « Jardin » is created and the server answers `409` `urn:hippo:problem:name-taken`
- **THEN** « « Jardin » existe déjà à la racine. » is shown under the name, the button reads « « Jardin » existe déjà ici », and the card stays open with what was typed

#### Scenario: A name too long is refused before sending
- **WHEN** a name of 51 characters is typed in « Nouvelle catégorie »
- **THEN** « 50 caractères au plus. » is shown under the name, the button is disabled, and nothing was sent

#### Scenario: A subcategory is created under a subcategory
- **GIVEN** a copy holding Tech and its subcategory Dev, id 1
- **WHEN** « Nouvelle sous-catégorie » is chosen on Dev, « Rust » typed and the button pressed
- **THEN** the header read « Tech › Dev › », and the server received `POST /api/categories` with the body `{"name":"Rust","parent_id":1}`

#### Scenario: A root is created with the colour its header shows
- **GIVEN** a copy holding the roots Tech, « Bleu », and IA, « Violet »
- **WHEN** « Nouvelle catégorie » is opened, « Jardin » typed and the button pressed
- **THEN** the header was « Bleu canard » from the start, and the server received the body `{"name":"Jardin","color":"#088187"}`

#### Scenario: Without network the card says it and keeps what was typed
- **GIVEN** no network, told by the last sync
- **WHEN** « Nouvelle catégorie » is opened, « Jardin » typed and the button pressed
- **THEN** « Pas de réseau. Créer et modifier demandent le serveur. » was visible, « Pas de réseau » is said, the card stays open with « Jardin », and nothing is sent once the network is back

### Requirement: The card shows the category in its place in the tree
« Où la mettre » SHALL show « Premier niveau », then the whole tree, unfolded. Right under the place chosen SHALL stand the category itself, as a row in its colour, with its icon, its name as it is typed (« Ta catégorie » while it is blank) and « Nouvelle », or « Ici » for one that exists. Touching a row SHALL choose that place, and the row of the category slide under it, at once with reduced motion; nothing SHALL be sent. The tree SHALL open with that row in sight. « Chercher dans tes catégories » SHALL find a place as the field of « Ranger » does, each with where it is, the place chosen staying first with the category under it; choosing one SHALL empty the field, close the keyboard, and show the category in its place. The tree SHALL follow the copy, and so SHALL the place until one is touched. A place that is no longer one, gone from the copy or gone below the category, MUST NOT be replaced by another: the button SHALL read « Choisis où la mettre » and send nothing until a row is touched. Only the rows near what is seen SHALL be drawn, and typing a name MUST NOT draw the others again (RG-51, RG-73, RG-74, RG-132).

#### Scenario: The category goes under the place touched, at any level
- **GIVEN** a copy holding Tech, Dev under it, Java & Spring under Dev, and Maison
- **WHEN** in the card of a new category « Tests » is typed, then Java & Spring touched, then « Premier niveau »
- **THEN** it reads « Premier niveau », Tests « Nouvelle », Maison, Tech, Dev, Java & Spring; then Tests is right under Java & Spring, one step further in, the header reading « Tech › Dev › Java & Spring › »; then as at first; and nothing was sent

#### Scenario: The tree opens where the category is
- **GIVEN** a copy holding eighty categories, and Lille under the seventieth
- **WHEN** « Déplacer vers… » is chosen on Lille
- **THEN** the list is sent to the row of Lille, « Ici », without a movement

#### Scenario: A place is found by its name
- **GIVEN** a copy holding Maison and Ménage under it, and the card of a new category, its keyboard up
- **WHEN** « menage » is typed in « Chercher dans tes catégories », and the row found touched
- **THEN** it was shown with « Maison », after « Premier niveau », chosen, and the category under it; the field is then empty, the keyboard closed, and the category under Ménage, in the whole tree

#### Scenario: A place gone while the card is open is not replaced
- **GIVEN** the card of a new category, « Tests » typed and Dev touched
- **WHEN** a sync takes Dev out of the copy, the button is pressed, then « Premier niveau » touched
- **THEN** the button read « Choisis où la mettre », nothing was sent, « Tests » is still typed, and the button reads « Créer « Tests » »

#### Scenario: A long tree is drawn by what is in sight
- **GIVEN** a copy holding three hundred categories
- **WHEN** the card of a new category is opened, then a letter typed in its name
- **THEN** fewer than a hundred rows are there, and the row of the category alone is drawn again

### Requirement: A category is moved by the button of its card
« Déplacer vers… » SHALL open the card on « Où la mettre », the current place chosen. Touching another place SHALL write nothing: « Enregistrer », disabled until then, sends the new parent with what else changed. Once accepted, the card SHALL close, a message say where the category is, « « Cuisine » est dans Maison. » or « « Cuisine » est au premier niveau. », and the category it went into be unfolded on the shelves with those above it. A refusal SHALL be said and leave the card open, unless the category is gone (RG-51, RG-74, RG-102, RG-132).

#### Scenario: A category is moved once Enregistrer is pressed
- **GIVEN** a copy holding the root Cuisine, id 2, with Desserts under it, and Maison, id 4, folded, with Ménage under it
- **WHEN** « Déplacer vers… » is chosen on Cuisine, Maison touched, « Enregistrer » pressed, the server answers `200` and the next sync gives Cuisine under Maison
- **THEN** nothing was sent before the button; the server received `PATCH /api/categories/2` with the body `{"parent_id":4}`; « « Cuisine » est dans Maison. » is said; and on the shelves Maison is unfolded, with Cuisine then Ménage under it

#### Scenario: A category is moved to the first level
- **GIVEN** a copy holding Maison and its subcategory Cuisine, id 2
- **WHEN** « Déplacer vers… » is chosen on Cuisine, « Premier niveau » touched, « Enregistrer » pressed, and the server answers `200`
- **THEN** the server received the body `{"parent_id":null}`, and « « Cuisine » est au premier niveau. » is said

#### Scenario: The current place sends nothing
- **GIVEN** a copy holding Maison, its subcategory Cuisine, and Tech
- **WHEN** « Déplacer vers… » is chosen on Cuisine, Tech touched, then Maison, and the card closed by « Annuler »
- **THEN** « Enregistrer » was disabled, enabled, then disabled again, nothing was asked, and nothing was sent

#### Scenario: A move given up is asked about
- **GIVEN** the card of Cuisine, where Maison was touched
- **WHEN** it is pulled down, and « Abandonner » chosen
- **THEN** « Abandonner tes changements ? » was asked, nothing was sent, and Cuisine is where it was

#### Scenario: A name taken at the new place is said
- **GIVEN** a copy holding Dev with its subcategory Outils, and Maison, under which Outils was created from elsewhere since
- **WHEN** Outils of Dev is moved to Maison and the server answers `409` `urn:hippo:problem:name-taken`
- **THEN** « « Outils » existe déjà sous Maison. Pour réunir les deux, fusionne-les. » is shown, the button reads « « Outils » existe déjà ici », and the card is still open

#### Scenario: A category gone meanwhile closes the card
- **GIVEN** a copy holding Cuisine, removed on the server meanwhile, and Maison
- **WHEN** Cuisine is moved to Maison and the server answers `404`
- **THEN** « Cette catégorie n'existe plus. » is shown and the card is closed

### Requirement: The card is usable with the keyboard, large texts, VoiceOver and reduced motion
The header and the tabs SHALL stay above what scrolls, whose end is reachable above the keyboard and above the button; while a place is looked for, the header SHALL leave its room to what is found, the tabs staying, and come back after. On a window lower than 700 points and at the accessibility text sizes, all of it SHALL scroll, nothing being cut; at these sizes the button SHALL be in the bar of the card, as « Créer » or « Enregistrer », and what keeps it from sending be said under the name. Each target SHALL be 44 points at least. VoiceOver SHALL read two tabs and which one is selected, each place with its path and whether it is chosen, and the row of the category with its name, « nouvelle » or « ici », and where it is; the place it goes to SHALL be announced, the focus staying on what was touched. With reduced motion, nothing in the card SHALL move (RG-51, ADR-0051).

#### Scenario: Nothing of the card is hidden by the keyboard nor by the button
- **GIVEN** the card of a new category on a window of 402 by 874 points, and thirty categories
- **WHEN** its name takes the keyboard, then loses it
- **THEN** the room under the list is the height of the keyboard, then the one of the button, and the header and the tabs are outside what scrolls

#### Scenario: The header leaves its room to what is found
- **GIVEN** the card of a proposed category with a long description, on a window of 402 by 874 points, and thirty categories
- **WHEN** « Chercher dans tes catégories » takes the keyboard, then loses it
- **THEN** the tabs alone are over the list, right under the bar, with room for five rows at least above the keyboard, and what was typed is kept; then the header is back

#### Scenario: At the largest text sizes all of the card scrolls
- **GIVEN** the largest accessibility text size, then the standard one on a window of 375 by 667 points
- **WHEN** the card is opened on a name taken where it goes
- **THEN** the header and the tabs are in what scrolls, no name is limited to a number of lines; at the first, « Créer » is in the bar, disabled, and « « Outils » existe déjà ici » under the name; at the second, the button is at the bottom

#### Scenario: VoiceOver follows the place
- **GIVEN** a copy holding Maison and Ménage under it, and the card of a new category named « Tests »
- **WHEN** its rows are read, then Ménage touched
- **THEN** « Où la mettre » is read as a tab, selected, Ménage « Ménage, dans Maison », not selected, and the row of the category « Tests, nouvelle, au premier niveau »; then « Tests, dans Maison › Ménage » is announced, and Ménage is selected

#### Scenario: With reduced motion the card does not move
- **GIVEN** iOS set to reduce motion
- **WHEN** a place is touched, then the other tab, then a colour
- **THEN** each is at its place, in its colour, at once

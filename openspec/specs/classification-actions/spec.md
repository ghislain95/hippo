# classification-actions Specification

## Purpose
The app-side management gestures on categories, content types and tags: which gestures a row offers, the creation and edition sheets, confirmations, online-only writes to the server followed by a sync, a lost answer sent again, and the refusals told to the user. Reached from the shelves of the library (`library-shelves`), and reused by the review (E5-06).

## Requirements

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

### Requirement: A gesture writes to the server, then asks for a sync
A gesture SHALL write to the server through the management routes, online only, and once the server answered, or failed to, the app SHALL request one sync; the app MUST NOT change its local copy itself, which shows the change once the sync has applied it (RG-56, RG-97, ADR-0018, ADR-0035).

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

### Requirement: A category is created in a sheet that tells the AI reads it
« Nouvelle catégorie » and « Nouvelle sous-catégorie » SHALL open a sheet with Nom, Description (facultative), Emplacement, Couleur and Icône, saying « Le nom et la description sont lus par l'IA pour ranger tes éléments. »; « Créer » SHALL stay disabled while the name is blank, and SHALL send only the members filled in (RG-51, RG-52, RG-59, RG-74, RG-130).

#### Scenario: Créer is disabled while the name is blank
- **WHEN** « Nouvelle catégorie » is opened and the name is left blank, then holds spaces only
- **THEN** « Créer » is disabled each time, and « Le nom et la description sont lus par l'IA pour ranger tes éléments. » is visible

#### Scenario: A root is created with its swatch
- **WHEN** « Nouvelle catégorie » is opened, « Jardin » typed, the swatch « Vert » chosen and « Créer » pressed, and the server answers `201`
- **THEN** the server received `POST /api/categories` with the body `{"name":"Jardin","color":"#32851B"}`, the sheet is closed and one sync was requested

#### Scenario: A subcategory is created under its root with the root's colour
- **GIVEN** a copy holding the root Voyages, id 4
- **WHEN** « Nouvelle sous-catégorie » is chosen on Voyages, the emplacement reads « Sous Voyages » and « Couleur de la catégorie parente » is selected, « Lille » is typed and « Créer » pressed
- **THEN** the server received `POST /api/categories` with the body `{"name":"Lille","parent_id":4}`

#### Scenario: A taken name is said under the field with the way to merge
- **WHEN** a root « Jardin » is created and the server answers `409` `urn:hippo:problem:name-taken`
- **THEN** « « Jardin » existe déjà à la racine. Pour réunir les deux, fusionne-les. » is shown under the name, and the sheet stays open with what was typed

#### Scenario: A name too long is refused before sending
- **WHEN** a name of 51 characters is typed in « Nouvelle catégorie »
- **THEN** « 50 caractères au plus. » is shown under the name, « Créer » is disabled, and nothing was sent

#### Scenario: A subcategory is created under a subcategory
- **GIVEN** a copy holding Tech and its subcategory Dev, id 1
- **WHEN** « Nouvelle sous-catégorie » is chosen on Dev, « Rust » typed and « Créer » pressed
- **THEN** the emplacement read « Sous Tech › Dev », and the server received `POST /api/categories` with the body `{"name":"Rust","parent_id":1}`

### Requirement: A category is edited in one sheet that sends only what changed
« Modifier… » SHALL open one sheet to rename, describe, move and recolour a category and to change its icon, starting from the copy; « Enregistrer » SHALL stay disabled while nothing changed, and SHALL send only the members changed, so that a name or description the AI wrote and the user did not touch is never sent back (RG-52, RG-72, RG-74, RG-130).

#### Scenario: Only the changed member is sent
- **GIVEN** a copy holding the category Cuisine, id 2, described « Recettes »
- **WHEN** « Modifier… » is chosen, the description changed to « Recettes et astuces » and « Enregistrer » pressed
- **THEN** the server received `PATCH /api/categories/2` with the body `{"description":"Recettes et astuces"}` only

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
- **THEN** « « Conteneurs » existe déjà sous Infra & DevOps. Pour réunir les deux, fusionne-les. » is shown under the name, and the sheet stays open

#### Scenario: A subcategory takes its root's colour again
- **GIVEN** a copy holding the subcategory Lille, id 5, coloured `#B3366B`
- **WHEN** « Couleur de la catégorie parente » is chosen and « Enregistrer » pressed
- **THEN** the server received `PATCH /api/categories/5` with the body `{"color":null}`

#### Scenario: A description too long is refused before sending
- **GIVEN** a copy holding the category Cuisine
- **WHEN** its description is replaced by 201 characters
- **THEN** « 200 caractères au plus. » is shown under it, « Enregistrer » is disabled, and nothing was sent

### Requirement: A merge chooses a valid target, then asks for confirmation
« Fusionner dans… » SHALL list the possible targets only: for a category, every category of the copy, at any level, but itself and those below it; for a type, every other type; for a tag, every other tag, by name, with a search. VoiceOver SHALL read where a subcategory is after its name, as the shelves of the library do. Choosing a target SHALL ask for a confirmation that names a target category by its whole path and says the merge cannot be undone; cancelling sends nothing (RG-51, RG-72, RG-74, RG-98).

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

#### Scenario: A type merge says the fiches stay generic
- **GIVEN** a copy holding the proposed type `video_guide` named Guide vidéo with 4 items, and the type `tutorial` named Tuto
- **WHEN** Tuto is chosen as its target and « Fusionner » confirmed
- **THEN** « Fusionner le type « Guide vidéo » dans « Tuto » ? » and « Ses 4 éléments y passent. Leurs fiches restent génériques jusqu'à une réanalyse. Une fusion ne s'annule pas. » were shown, and the server received `POST /api/content-types/video_guide/merge` with the body `{"target_key":"tutorial"}`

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

### Requirement: A type or a tag is renamed in a native prompt
« Renommer… » SHALL open a prompt filled with the current name; an unchanged or blank name sends nothing; a tag's prompt says « Minuscules, sans accent ; les espaces deviennent des tirets. », and the tag is then shown with the name the server kept, never the one typed (RG-58, RG-72, RG-74).

#### Scenario: A tag is renamed and shown as the server kept it
- **GIVEN** a copy holding the tag `helm`, id 8, carried by an item
- **WHEN** « Renommer… » is chosen, « Kubernetes Helm » typed and « Renommer » pressed, the server answers `200` with the name `kubernetes-helm`, and the next sync answers the tag so named
- **THEN** the server received `PATCH /api/tags/8` with the body `{"name":"Kubernetes Helm"}`, and the cloud shows `kubernetes-helm` and never « Kubernetes Helm »

#### Scenario: A taken tag name points to merging
- **GIVEN** a copy holding the tags `k8s` and `kubernetes`
- **WHEN** `k8s` is renamed `kubernetes` and the server answers `409` `urn:hippo:problem:name-taken`
- **THEN** « Ce tag existe déjà. Pour réunir les deux, fusionne-les. » is shown

#### Scenario: An unchanged or blank name sends nothing
- **GIVEN** a copy holding the type Tuto and the tag `helm`
- **WHEN** Tuto is renamed « Tuto », then `helm` renamed with spaces only
- **THEN** nothing was sent

#### Scenario: A type is renamed with the name typed
- **GIVEN** a copy holding the proposed type `video_guide` named Guide vidéo
- **WHEN** « Renommer… » is chosen, « Vidéo pas à pas » typed and « Renommer » pressed
- **THEN** the prompt said « Proposé par l'IA. Renommer l'accepte. », and the server received `PATCH /api/content-types/video_guide` with the body `{"name":"Vidéo pas à pas"}`

#### Scenario: A type name too long is refused before sending
- **GIVEN** a copy holding the type Tuto
- **WHEN** it is renamed with 41 characters
- **THEN** « Le nom d'un type a 40 caractères au plus. » is shown and nothing was sent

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

### Requirement: A refusal of the server is said
A refused gesture SHALL be said: `404` as « Cette catégorie n'existe plus. », « Ce type n'existe plus. » or « Ce tag n'existe plus. »; `401` as « Accès refusé » with « Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli. »; any other refusal as « Hippo a refusé » with the server's `detail` as is, else « Le serveur a refusé ce changement (HTTP <code>). » (RG-56, RG-74).

#### Scenario: A category removed meanwhile is said gone
- **GIVEN** a copy holding the category Kubernetes, removed on the server meanwhile
- **WHEN** « Modifier… » is chosen, its name changed and « Enregistrer » pressed, and the server answers `404`
- **THEN** « Cette catégorie n'existe plus. » is shown and the sheet is closed

#### Scenario: A type accepted meanwhile is not merged
- **GIVEN** a copy holding the proposed type Guide vidéo, accepted on the server meanwhile
- **WHEN** it is merged into Tuto and the server answers `409` `urn:hippo:problem:type-not-proposed` with the detail « Seul un type de contenu proposé peut être fusionné. »
- **THEN** « Hippo a refusé » is shown with that detail

#### Scenario: A refused token is said
- **GIVEN** a copy holding the proposed category Kubernetes
- **WHEN** « Accepter » is chosen and the server answers `401`
- **THEN** « Accès refusé » and « Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli. » are shown

#### Scenario: A refusal without detail gives its status
- **GIVEN** a copy holding the tag `helm`
- **WHEN** it is renamed and the server answers `400` `about:blank` without detail
- **THEN** « Hippo a refusé » and « Le serveur a refusé ce changement (HTTP 400). » are shown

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

### Requirement: Colours are chosen among the swatches of the category palette
The colour SHALL be chosen among the nine swatches of the category palette, each with a French name read by VoiceOver, drawn in the shade of the theme and always sent as its light colour; a subcategory SHALL also offer « Couleur de la catégorie parente », which sends no colour of its own; a root created without a swatch takes the server's default colour (RG-59).

#### Scenario: Nine swatches, and the root's colour for a subcategory
- **GIVEN** a copy holding the root Voyages
- **WHEN** « Nouvelle catégorie » is opened, then « Nouvelle sous-catégorie » on Voyages
- **THEN** the first offers the swatches « Bleu », « Violet », « Bleu canard », « Ardoise », « Ocre », « Orange », « Vert », « Orchidée » and « Corail », in that order, and no « Couleur de la catégorie parente », the second the same nine swatches and « Couleur de la catégorie parente », selected

#### Scenario: A swatch is sent as its light colour in the dark theme
- **GIVEN** iOS in dark appearance
- **WHEN** « Nouvelle catégorie » is opened, « Jardin » typed, the swatch « Vert » chosen and « Créer » pressed
- **THEN** the swatch « Vert » is drawn `#76B668`, and the server received the body `{"name":"Jardin","color":"#32851B"}`

#### Scenario: A colour stored in lower case selects its swatch
- **GIVEN** a copy holding the category Cuisine coloured `#bc5805`
- **WHEN** « Modifier… » is chosen on it
- **THEN** the swatch « Orange » is selected

### Requirement: A category can be placed under any category that is not below it
The emplacement SHALL offer « Catégorie racine » and every category of the copy at any level, proposals included, in the order and with the setting in of the unfolded shelves of the library, the category itself and those below it excluded, VoiceOver reading where a subcategory is after its name, as the shelves do; a category that has subcategories in the copy SHALL say « Ses sous-catégories la suivent. » (RG-51).

#### Scenario: A move sends the new parent
- **GIVEN** a copy holding the roots Kubernetes, id 7, and Infra & DevOps, id 3
- **WHEN** Kubernetes is placed under Infra & DevOps and « Enregistrer » pressed
- **THEN** the server received `PATCH /api/categories/7` with the body `{"parent_id":3}`

#### Scenario: The emplacement leaves out the category and what is below it
- **GIVEN** a copy holding Tech, Dev under it and Java & Spring under Dev, and Maison, with its subcategory Ménage
- **WHEN** « Modifier… » is chosen on Dev and its emplacement opened
- **THEN** « Catégorie racine », Maison, Ménage and Tech are offered, and neither Dev nor Java & Spring

#### Scenario: A category with subcategories is moved
- **GIVEN** a copy holding the root Dev, id 1, with its subcategory Java & Spring, and the root Tech, id 9
- **WHEN** « Modifier… » is chosen on Dev, Tech chosen as its emplacement and « Enregistrer » pressed
- **THEN** « Ses sous-catégories la suivent. » was visible, the emplacement read « Sous Tech », and the server received `PATCH /api/categories/1` with the body `{"parent_id":9}`

#### Scenario: A loop the copy did not see is refused by the server
- **GIVEN** a copy where Dev, moved under Java on the server meanwhile, is still a root, and Java
- **WHEN** Java is placed under Dev and the server answers `400` `urn:hippo:problem:category-loop` with a detail
- **THEN** « Hippo a refusé » is shown with that detail as is, and the sheet stays open

#### Scenario: The emplacement tells apart two categories of the same name
- **GIVEN** a copy holding Tech, Dev under it and Outils under Dev, and Maison, with its own subcategory Outils, and the root Bricolage
- **WHEN** « Modifier… » is chosen on Bricolage and its emplacement opened
- **THEN** one is read « Outils, dans Tech › Dev » and the other « Outils, dans Maison », both show « Outils » only, and Maison is read without a place

### Requirement: An icon is chosen in a grid
The sheet SHALL offer, under « Icône », every icon of the app's list in one grid, in a fixed order, each a target of 44 points at least with a French name read by VoiceOver, the one chosen marked by a frame and read as selected; a subcategory SHALL also offer « Icône de la catégorie parente », which sends no icon of its own. A root created without a choice sends none (RG-130).

#### Scenario: The grid offers every icon, and the parent's for a subcategory
- **GIVEN** a copy holding the root Voyages
- **WHEN** « Nouvelle catégorie » is opened, then « Nouvelle sous-catégorie » on Voyages
- **THEN** the first offers every icon of the contract's list once, each with a different French name, none selected, and no « Icône de la catégorie parente »; the second the same icons and « Icône de la catégorie parente », selected

#### Scenario: A category is created with its icon
- **WHEN** « Nouvelle catégorie » is opened, « Jardin » typed, the icon « Arbre » chosen and « Créer » pressed, and the server answers `201`
- **THEN** the server received `POST /api/categories` with the body `{"name":"Jardin","icon":"tree"}`

#### Scenario: Only the icon is sent when it alone changes
- **GIVEN** a copy holding the category Cuisine, id 2, with the icon `cutlery`
- **WHEN** « Modifier… » is chosen, « Couverts » is selected, « Carotte » is chosen and « Enregistrer » pressed
- **THEN** « Carotte » alone was selected, and the server received `PATCH /api/categories/2` with the body `{"icon":"carrot"}`

#### Scenario: A subcategory takes the icon above it again
- **GIVEN** a copy holding the subcategory Lille, id 5, with the icon `map_pin`
- **WHEN** « Icône de la catégorie parente » is chosen and « Enregistrer » pressed
- **THEN** the server received `PATCH /api/categories/5` with the body `{"icon":null}`

#### Scenario: An icon the app does not know is kept
- **GIVEN** a copy holding the category Cuisine, id 2, with an icon key the app does not know
- **WHEN** « Modifier… » is chosen, the description changed and « Enregistrer » pressed
- **THEN** no icon was selected, and the server received a body with `description` only

#### Scenario: Every icon of the grid can be touched
- **WHEN** « Nouvelle catégorie » is opened at a standard text size, then at the largest accessibility size
- **THEN** each icon is a target of 44 by 44 points at least, and the symbol in it has the same size each time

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

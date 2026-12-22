## ADDED Requirements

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
- **GIVEN** the sheet « Nouvelle catégorie » with « Jardin » typed, sent and not answered yet
- **WHEN** « Vert », then « Sous une autre catégorie… », is touched, and the server answers that the name is taken
- **THEN** no colour is chosen and the place was not opened; « Vert » can be chosen once the answer has come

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

## REMOVED Requirements

### Requirement: A row offers the gestures its state allows
**Reason**: a type is edited in a sheet, merged when active too, and deleted: « An active type offers renaming only » and « A proposed type offers accept, rename and merge » no longer hold.
**Migration**: replaced by « A row offers the gestures of its kind and state », which keeps every other scenario word for word.

### Requirement: A type or a tag is renamed in a native prompt
**Reason**: a type is renamed in its sheet: « A type is created and edited in one sheet that tells the AI reads it » takes « A type is renamed with the name typed » and « A type name too long is refused before sending ».
**Migration**: replaced by « A tag is renamed in a native prompt », which keeps every other scenario word for word.

### Requirement: A refusal of the server is said
**Reason**: the server no longer refuses to merge an accepted type: « A type accepted meanwhile is not merged » gives way to a type given its own template meanwhile.
**Migration**: replaced by « A refused gesture says why », which keeps every other scenario word for word.

### Requirement: A merge chooses a valid target, then asks for confirmation
**Reason**: the fiches of a merged type are not all generic: « A type merge says the fiches stay generic » no longer holds.
**Migration**: replaced by « A merge offers its valid targets, then asks for confirmation », which keeps every other scenario word for word.

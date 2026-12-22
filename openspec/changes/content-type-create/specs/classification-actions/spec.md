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
« Nouveau type », and « Modifier… » on a type, SHALL open a sheet with Nom and Quand l'utiliser (facultatif), saying « Le nom et cette phrase sont lus par l'IA pour reconnaître ce type. », and, for a type without its own template, « Ses fiches prennent le format général. ». « Créer » SHALL stay disabled while the name is blank, « Enregistrer » while nothing changed; each SHALL send only the members filled in or changed. A proposed type also shows the AI's reason and « Proposé par l'IA. Renommer l'accepte ; changer la phrase, non. » (RG-09, RG-52, RG-57, RG-72).

#### Scenario: A type is created
- **WHEN** « Nouveau type » is opened, « Podcast » and « Un épisode à écouter. » typed, « Créer » pressed, and the server answers `201`
- **THEN** both sentences were visible, « Créer » was disabled before the name was typed, the server received `POST /api/content-types` with the body `{"name":"Podcast","description":"Un épisode à écouter."}`, the sheet is closed and one sync was requested

#### Scenario: A type is renamed alone
- **GIVEN** a copy holding the starting type Tuto, described
- **WHEN** « Modifier… » is chosen, « Pas à pas » typed as its name and « Enregistrer » pressed
- **THEN** « Ses fiches prennent le format général. » was absent, and the server received `PATCH /api/content-types/tutorial` with the body `{"name":"Pas à pas"}`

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
A refused gesture SHALL be said: `404` as « Cette catégorie n'existe plus. », « Ce type n'existe plus. » or « Ce tag n'existe plus. »; `401` as « Accès refusé » with « Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli. »; any other refusal as « Hippo a refusé » with the server's `detail` as is, else « Le serveur a refusé ce changement (HTTP <code>). » (RG-56, RG-74).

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

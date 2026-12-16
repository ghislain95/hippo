# Spec Delta

## MODIFIED Requirements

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

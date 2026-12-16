# item-fiche Specification (delta)

## MODIFIED Requirements

### Requirement: The fiche shows what the item is
The fiche SHALL show, above its content, the category dot and the whole path of the category, from the root down (« Racine › Sous-catégorie »), when the copy holds the category, the title, the line « site · type · N min » without orphan separator, the tags by name, a pin when pinned and a lock when private, all as they stand with the pending writes (RG-11, RG-59, RG-77, RG-102).

#### Scenario: The header tells what the item is
- **GIVEN** a pinned link of spring.io in Dev › Java & Spring, of type Article technique, 8 minutes, tagged `java` and `spring-boot`, with the `tech_article` example fiche
- **WHEN** its fiche is opened
- **THEN** « Dev › Java & Spring », its title, « spring.io · Article technique · 8 min », `java`, `spring-boot` and « Épinglé » are visible

#### Scenario: A private item shows its lock
- **GIVEN** a private note with the `generic` example fiche
- **WHEN** its fiche is opened
- **THEN** « Privé » is visible next to its title

#### Scenario: The header shows the whole path of a category at any level
- **GIVEN** an item in Spring Boot, under Java & Spring, under Dev, under Tech
- **WHEN** its fiche is opened
- **THEN** « Tech › Dev › Java & Spring › Spring Boot » is visible

### Requirement: The Corriger sheet corrects the category, the type and the tags
« Corriger… » SHALL open the sheet « Corriger » with the rows Catégorie, Type and Tags showing their current value; each opens its choice, where VoiceOver SHALL read where a subcategory is after its name, as Explorer does; « OK » writes each changed field alone, with or without network, and « Annuler » writes nothing. The sheet SHALL open for any item of the copy by its id (RG-58, RG-60, RG-73, RG-102).

#### Scenario: Corriger shows the current values
- **GIVEN** an item in Dev › Java & Spring, of type Article technique, tagged `java`
- **WHEN** « Corriger… » is chosen
- **THEN** the sheet shows « Java & Spring », « Article technique » and `java`

#### Scenario: OK writes only the field that changed
- **GIVEN** the Corriger sheet of an item in Dev
- **WHEN** the category Cuisine is chosen and « OK » pressed
- **THEN** the server received exactly one `PATCH /api/items/{id}` with `{"category_id":<Cuisine>}`, and the fiche shows « Cuisine »

#### Scenario: Two changed fields are written apart
- **GIVEN** the Corriger sheet of an item
- **WHEN** another type and another category are chosen and « OK » pressed
- **THEN** the server received two `PATCH /api/items/{id}`, one with `content_type` only and one with `category_id` only

#### Scenario: À trier comes first and clears the category
- **GIVEN** the Corriger sheet of an item in Dev
- **WHEN** the category choice is opened, « À trier » chosen and « OK » pressed
- **THEN** « À trier » was the first choice, and the server received `{"category_id":null}`

#### Scenario: A proposed category is marked and can be chosen
- **GIVEN** a proposed category Kubernetes in the copy
- **WHEN** the category choice is opened and Kubernetes chosen
- **THEN** it carried « Proposée », « Une correction n'est jamais défaite par une réanalyse. » was visible, and « OK » sends it

#### Scenario: The type choice lists the types with their proposals
- **GIVEN** a copy holding the 7 starting types and a proposed type Guide vidéo
- **WHEN** the type choice is opened
- **THEN** the 8 types are listed, Guide vidéo with « Proposé »

#### Scenario: Annuler and an unchanged value write nothing
- **GIVEN** the Corriger sheet of an item
- **WHEN** a category is chosen and « Annuler » pressed, then the sheet is opened again and « OK » pressed without change
- **THEN** no write was sent nor queued

#### Scenario: The sheet opens by an item id
- **GIVEN** an item of the copy and an id the copy does not hold
- **WHEN** the Corriger sheet is opened by the item's id, then by the unknown id
- **THEN** the first shows the item's values, the second « Cet élément n'est plus dans ta bibliothèque. »

#### Scenario: The category choice tells apart two categories of the same name
- **GIVEN** a copy holding Tech, Dev under it and Outils under Dev, and Maison, with its own subcategory Outils, and an item
- **WHEN** « Corriger… » is chosen on the item and the category choice opened
- **THEN** one is read « Outils, dans Tech › Dev » and the other « Outils, dans Maison », both show « Outils » only, and Maison is read without a place

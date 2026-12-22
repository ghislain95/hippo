## ADDED Requirements

### Requirement: An item is filed from its fiche
Touching the category of the header, « À trier » included, or « Aussi dans », SHALL open the sheet « Ranger » of the item, for any item of the copy, private ones included. Each change made in it SHALL be saved at once, with or without network, and the sheet SHALL stay open until it is closed. It SHALL open on the item as its last write makes it, even before the copy shows that write, and show what the item has again once the server refused one (RG-13, RG-50, RG-60, RG-73, RG-102).

#### Scenario: Touching the category opens Ranger and a change is saved at once
- **GIVEN** the fiche of an item in Dev, with network
- **WHEN** its category is touched, then Cuisine checked
- **THEN** « Ranger » is still open, and the server received one `PATCH /api/items/{id}` with `{"category_id":<Dev>,"secondary_category_ids":[<Cuisine>]}` before the sheet was closed

#### Scenario: An item in À trier is filed without network
- **GIVEN** the fiche of a private item without category, and a server that does not answer
- **WHEN** « À trier » is touched, then Maison checked, and the sheet closed
- **THEN** the header shows « Maison », and the queue holds one pending write of the category

#### Scenario: Unfolding and closing write nothing
- **GIVEN** the sheet « Ranger » of an item in Dev, under Tech, and Maison holding Jardin
- **WHEN** Maison is unfolded, Tech folded, and the sheet closed
- **THEN** nothing was sent nor queued, and no message is shown

#### Scenario: Ranger opened again at once starts from the last choice
- **GIVEN** « Ranger » opened on an item in IA, Cuisine checked, IA unchecked and the sheet closed
- **WHEN** « Ranger » is opened again at once, then Dev checked
- **THEN** it opened with Cuisine alone checked, and the last request received is `{"category_id":<Cuisine>,"secondary_category_ids":[<Dev>]}`

#### Scenario: A change the server refuses leaves the box as it was
- **GIVEN** « Ranger » opened on an item in IA, and a server that refuses the next write
- **WHEN** Dev is checked, the refusal received, and the sheet closed
- **THEN** Dev was no longer checked before the sheet was closed, the item is in IA only, and no « Rangé dans » is shown

### Requirement: Ranger shows the tree of the library with a box on each category
« Ranger » SHALL show the categories as the shelves of the library do (`library-shelves`), in the order of the user, with their icon, their number and « Proposée », each with a box at its left, in the colour of the category, checked when the item is in it. When the sheet opens, the branches that hold a checked category SHALL be unfolded, and the others folded. On a category that has subcategories, the box SHALL check it, and the rest of the row and its arrow unfold it or fold it; on another, the whole row SHALL check it. What is unfolded in the sheet MUST NOT change the shelves (RG-50, RG-51, RG-59, RG-73, RG-130, RG-131, RG-132).

#### Scenario: The branches of the item are unfolded, the others folded
- **GIVEN** Tech holding Dev, which holds Java & Spring, Maison holding Jardin, and an item in Java & Spring
- **WHEN** « Ranger » is opened, then Maison touched on its name
- **THEN** Java & Spring was visible under Dev, under Tech, and checked, and Jardin was not visible; Jardin is then under Maison, Maison is not checked, and nothing was written

#### Scenario: A category that has subcategories is checked by its box
- **GIVEN** « Ranger » opened on an item in Cuisine, and Tech, folded, holding Dev
- **WHEN** the box of Tech is touched
- **THEN** Tech is checked and still folded, and Dev is not among the categories of the item

#### Scenario: A category without subcategory is checked by its whole row
- **GIVEN** « Ranger » opened on an item in Cuisine, and Maison without subcategory
- **WHEN** Maison is touched on its name, then on its box
- **THEN** it was checked, then no longer is

#### Scenario: The shelves stay as they were
- **GIVEN** the shelves with every category folded
- **WHEN** Tech is unfolded in « Ranger », and the sheet closed
- **THEN** Tech is folded on the shelves

#### Scenario: VoiceOver says what is checked and names the gestures
- **GIVEN** « Ranger » opened on an item in Dev, under Tech, and in Cuisine, without subcategory, as another category
- **WHEN** the rows are read
- **THEN** Dev is read with its place and its number, checked, « catégorie principale »; Cuisine checked, with the action « En principale »; the box of Tech is read « Tech », not checked, apart from its row, read folded or unfolded; and each has a target of 44 points at least

### Requirement: The categories of an item are checked, one of them the main one
In « Ranger », checking a category SHALL put the item in it and unchecking it take the item out, as many as wanted: only a category beyond the 50 others the server takes SHALL be refused, in words, before anything is written. The first one checked SHALL be the main one and carry « Principale »; each other one checked SHALL carry « En principale », which exchanges the two, the former main one then coming first among the others. Unchecking the main one SHALL make the first of the others the main one: those the item had when the sheet opened, in the order of the tree, then those checked since, in the order they were. Without any left, the item SHALL go to À trier, and the sheet SHALL say « Sans catégorie, l'élément est dans À trier. » (RG-13, RG-50, RG-60).

#### Scenario: Categories are checked and unchecked
- **GIVEN** « Ranger » opened on an item in IA
- **WHEN** Infra is checked, then Dev, then Infra unchecked
- **THEN** the last request received is `{"category_id":<IA>,"secondary_category_ids":[<Dev>]}`, IA carries « Principale », Dev « En principale », and the header reads « Aussi dans Dev »

#### Scenario: More than three categories are accepted
- **GIVEN** « Ranger » opened on an item in IA, and four other categories
- **WHEN** the four are checked
- **THEN** the item is in the five, IA is still the main one, and no message limits their number

#### Scenario: One category more than the server takes is refused in words
- **GIVEN** « Ranger » opened on an item in IA, and in 50 other categories
- **WHEN** Dev is touched
- **THEN** « 51 catégories au plus » is said, Dev is not checked, and nothing was sent; once one of the others is unchecked, Dev can be checked

#### Scenario: En principale exchanges the two
- **GIVEN** « Ranger » opened on an item in IA, and in Infra as another category
- **WHEN** « En principale » is pressed on Infra
- **THEN** the last request received is `{"category_id":<Infra>,"secondary_category_ids":[<IA>]}`, Infra carries « Principale » and IA « En principale »

#### Scenario: Unchecking the main category makes the first of the tree the main one
- **GIVEN** an item in IA, and in Maison and Dev as other categories, Dev before Maison in the tree
- **WHEN** « Ranger » is opened and IA unchecked
- **THEN** Dev is the main category and Maison another one

#### Scenario: Those checked in the sheet come after, in the order they were
- **GIVEN** « Ranger » opened on an item in IA, and in Maison as another category, Cuisine and Dev being before Maison in the tree
- **WHEN** Dev is checked, then Cuisine, then IA, Maison and Dev unchecked, in that order
- **THEN** the main category was Maison, then Dev, then Cuisine

#### Scenario: Unchecking the last category puts the item in À trier and says it
- **GIVEN** « Ranger » opened on an item in IA only
- **WHEN** IA is unchecked, then Cuisine checked
- **THEN** « Sans catégorie, l'élément est dans À trier. » was shown and `{"category_id":null,"secondary_category_ids":[]}` received, then Cuisine carries « Principale » and the sentence is gone

### Requirement: Ranger also gives the type
Under the categories, « Ranger » SHALL show the types under « Type », the current one marked, the proposed ones with « Proposé », then « Nouveau type », which opens the creation of a type (`classification-actions`). A touch on another type SHALL save it at once, with or without network, and the sheet SHALL stay open; for an item with a fiche it SHALL say « La fiche garde sa mise en forme. » (RG-57, RG-60, RG-63, RG-102).

#### Scenario: A category and a type are given in one sheet
- **GIVEN** « Ranger » opened on an item in Dev, of type Astuce
- **WHEN** Cuisine is checked, then Tuto touched
- **THEN** the server received two `PATCH /api/items/{id}`, one with the categories only and one with `{"content_type":"tutorial"}`, Tuto is marked, and « Ranger » is still open

#### Scenario: A type created from Ranger can be given at once
- **GIVEN** « Ranger » opened on an item of type Astuce, with network
- **WHEN** « Nouveau type » is touched, the type Podcast created, and its form closed
- **THEN** « Ranger » lists Podcast, the item is still of type Astuce, and a touch on Podcast gives it

### Requirement: The type is chosen from the header
Touching the type in the header, or « Choisir un type » when the item has none, SHALL open the list of the types, the current one marked, the proposed ones with « Proposé »; a touch on another one SHALL save it at once, with or without network, and close the sheet. For an item with a fiche, it SHALL say « La fiche garde sa mise en forme. », and MUST NOT propose an analysis (RG-57, RG-60, RG-63, RG-73, RG-102).

#### Scenario: A type is chosen in two touches
- **GIVEN** the fiche of an item of type Astuce, with the `tip` example fiche
- **WHEN** Astuce is touched in the header, then Tuto
- **THEN** « La fiche garde sa mise en forme. » was visible, the server received one `PATCH /api/items/{id}` with `{"content_type":"tutorial"}`, the sheet is closed, the header shows « Tuto » and the fiche is unchanged

#### Scenario: An item without a type is given one
- **GIVEN** the fiche of a private item without type
- **WHEN** « Choisir un type » is touched, then Note
- **THEN** the header shows « Note », and nothing else than this write was sent for the item

#### Scenario: Touching the current type writes nothing
- **GIVEN** the choice of the type of an item of type Astuce
- **WHEN** Astuce is touched
- **THEN** the sheet is closed, and nothing was sent nor queued

### Requirement: A filing made from the fiche can be undone
Once « Ranger » or the choice of the type is closed after a change, a message SHALL say what the item is now, « Rangé dans <main category>. » or « Dans À trier. » when its categories changed, followed by « Type : <type>. » when its type did, with « Annuler », which SHALL write back what it was just before the first change made in the sheet. An item that is no longer where the last change put it, moved from elsewhere or that change refused, SHALL get no message for it. A type given to an item that had none is said without « Annuler », or stays and is said to when « Annuler » brings back the categories. When one of the categories to bring back no longer exists, nothing SHALL be written for them and a message SHALL say it (RG-60, RG-74, RG-102).

#### Scenario: Annuler brings back every category
- **GIVEN** an item in IA, and in Infra as another category, both unchecked in « Ranger », then Cuisine checked, and the sheet closed
- **WHEN** « Annuler » is pressed in « Rangé dans Cuisine. »
- **THEN** the header shows IA and « Aussi dans Infra », and the last request received is `{"category_id":<IA>,"secondary_category_ids":[<Infra>]}`

#### Scenario: A filing that ends as it began says nothing
- **GIVEN** « Ranger » opened on an item in Dev
- **WHEN** Cuisine is checked, then unchecked, and the sheet closed
- **THEN** the item is in Dev only, and no message is shown

#### Scenario: An item moved from elsewhere after the last gesture is not said
- **GIVEN** « Ranger » opened on an item in IA, and Cuisine checked
- **WHEN** a sync brings the item moved to Maison, and the sheet is closed
- **THEN** no message is shown, the item is in Maison, and nothing else was sent

#### Scenario: Annuler brings back the type
- **GIVEN** an item of type Astuce given the type Tuto from the header
- **WHEN** « Annuler » is pressed in « Type : Tuto. »
- **THEN** the header shows « Astuce », and the last request received is `{"content_type":"tip"}`

#### Scenario: Annuler brings back the categories and the type
- **GIVEN** an item in Dev, of type Astuce, put in Cuisine only and given the type Tuto in one opening of « Ranger »
- **WHEN** « Annuler » is pressed in « Rangé dans Cuisine. Type : Tuto. »
- **THEN** the header shows Dev and « Astuce »

#### Scenario: A first type is said without Annuler
- **GIVEN** an item without type given the type Note from the header
- **WHEN** the message « Type : Note. » is shown
- **THEN** it has no « Annuler »

#### Scenario: Annuler brings back the categories and leaves a first type
- **GIVEN** an item in Dev, without type, put in Cuisine too and given the type Note in one opening of « Ranger »
- **WHEN** « Annuler » is pressed in « Rangé dans Dev. Type : Note. »
- **THEN** the item is in Dev only, « Le type reste : Note. » is said, and no write of the type was sent

#### Scenario: A category deleted meanwhile is not brought back
- **GIVEN** an item moved from IA to Cuisine in « Ranger », the sheet closed, then IA deleted from elsewhere and the copy synced
- **WHEN** « Annuler » is pressed
- **THEN** « Une de ces catégories n'existe plus. L'élément reste où il est. » is said, nothing is sent, and the header shows Cuisine

### Requirement: The Corriger sheet corrects the categories, the type and the tags
« Corriger… » SHALL open the sheet « Corriger » with the rows Catégorie, Type and Tags showing their current value; each opens its choice, that of the category being the tree of « Ranger », with the same gestures; « OK » writes each changed field alone, with or without network, and « Annuler » writes nothing. A category that leaves the copy while the sheet is open SHALL leave the draft alone, the rest of it staying: the one it was merged into takes its place when the item was in it, else the main one gives its place to the first of the others. A draft left without any by this SHALL go back to the categories of the item; one the user emptied SHALL stay in À trier. When « OK » could not keep a change on the iPhone, « Enregistrement impossible » SHALL be said and the sheet SHALL stay open with its draft; « OK » again SHALL write only what was not kept. The sheet SHALL open for any item of the copy by its id (RG-50, RG-58, RG-60, RG-73, RG-102).

#### Scenario: Corriger shows the current values
- **GIVEN** an item in Dev › Java & Spring, of type Article technique, tagged `java`
- **WHEN** « Corriger… » is chosen
- **THEN** the sheet shows « Java & Spring », « Article technique » and `java`

#### Scenario: OK writes only the field that changed
- **GIVEN** the Corriger sheet of an item in Dev
- **WHEN** Dev is unchecked, Cuisine checked and « OK » pressed
- **THEN** the server received exactly one `PATCH /api/items/{id}` with `{"category_id":<Cuisine>,"secondary_category_ids":[]}`, and the fiche shows « Cuisine »

#### Scenario: Two changed fields are written apart
- **GIVEN** the Corriger sheet of an item
- **WHEN** another type is chosen, another category checked and « OK » pressed
- **THEN** the server received two `PATCH /api/items/{id}`, one with `content_type` only and one with the categories only

#### Scenario: A proposed category is marked and can be chosen
- **GIVEN** a proposed category Kubernetes in the copy
- **WHEN** the category choice is opened and Kubernetes checked
- **THEN** it carried « Proposée », « Une correction n'est jamais défaite par une réanalyse. » was visible, and « OK » sends it

#### Scenario: The type choice lists the types with their proposals
- **GIVEN** a copy holding the 7 starting types and a proposed type Guide vidéo
- **WHEN** the type choice is opened
- **THEN** the 8 types are listed, Guide vidéo with « Proposé »

#### Scenario: Annuler and an unchanged value write nothing
- **GIVEN** the Corriger sheet of an item
- **WHEN** a category is checked and « Annuler » pressed, then the sheet is opened again and « OK » pressed without change
- **THEN** no write was sent nor queued

#### Scenario: The sheet opens by an item id
- **GIVEN** an item of the copy and an id the copy does not hold
- **WHEN** the Corriger sheet is opened by the item's id, then by the unknown id
- **THEN** the first shows the item's values, the second « Cet élément n'est plus dans ta bibliothèque. »

#### Scenario: The category choice tells apart two categories of the same name
- **GIVEN** a copy holding Tech, Dev under it and Outils under Dev, and Maison, with its own subcategory Outils, and an item
- **WHEN** « Corriger… » is chosen on the item, the category choice opened, and Tech, Dev and Maison unfolded
- **THEN** one is read « Outils, dans Tech › Dev » and the other « Outils, dans Maison », both show « Outils » only, and Maison is read without a place

#### Scenario: Unchecking its only category puts the item in À trier with OK
- **GIVEN** the Corriger sheet of an item in Dev
- **WHEN** Dev is unchecked in the category choice, then « OK » pressed
- **THEN** the row Catégorie read « À trier », and the server received `{"category_id":null,"secondary_category_ids":[]}` after « OK », nothing before

#### Scenario: Several categories are corrected at once with OK
- **GIVEN** the Corriger sheet of an item in IA
- **WHEN** Infra is checked in the category choice, « Corriger » pressed to go back, then « OK »
- **THEN** the row Catégorie read « IA, Infra », and the server received one `PATCH /api/items/{id}` with `{"category_id":<IA>,"secondary_category_ids":[<Infra>]}`

#### Scenario: A category of the draft deleted meanwhile leaves the others
- **GIVEN** the Corriger sheet of an item in IA, where Cuisine, Infra then Dev were checked and IA unchecked
- **WHEN** a sync takes Infra out of the copy, then another one Cuisine, and « OK » is pressed
- **THEN** the row Catégorie read « Cuisine, Dev », then « Dev », and the server received `{"category_id":<Dev>,"secondary_category_ids":[]}`

#### Scenario: A draft left without any category goes back to those of the item
- **GIVEN** the Corriger sheet of an item in IA, where Cuisine was checked and IA unchecked
- **WHEN** a sync takes Cuisine out of the copy, and « OK » is pressed
- **THEN** the row Catégorie read « IA », and nothing was sent

#### Scenario: OK that could not be kept leaves the sheet open with its draft
- **GIVEN** the Corriger sheet of an item in Dev, where Cuisine was checked and the type Tutoriel chosen, and an iPhone that cannot keep the categories
- **WHEN** « OK » is pressed, then « OK » again once it can
- **THEN** « Enregistrement impossible » was said, the sheet still showing « Dev, Cuisine » and « Tutoriel », then it is closed, and the server received the type once and the categories once

#### Scenario: A category merged meanwhile gives its place in the draft
- **GIVEN** the Corriger sheet of an item in IA, where Cuisine was checked
- **WHEN** a sync brings IA merged into Infra, and « OK » is pressed
- **THEN** the row Catégorie read « Infra, Cuisine », and the server received `{"category_id":<Infra>,"secondary_category_ids":[<Cuisine>]}`

## MODIFIED Requirements

### Requirement: The fiche shows what the item is
The fiche SHALL show, above its content, the icon of the category (`app-shell`) and its whole path, from the root down (« Racine › Sous-catégorie »), when the copy holds the category, « Aussi dans » and the names of its other categories when there are some, the title, the line « site · type · N min » without orphan separator, the tags by name, a pin when pinned and a lock when private, all as they stand with the pending writes (RG-11, RG-50, RG-59, RG-77, RG-102, RG-130).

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

#### Scenario: The header names the other categories
- **GIVEN** an item in Tech › IA, and in Infra and Dev, under Tech, as other categories, Infra arranged before Dev
- **WHEN** its fiche is opened
- **THEN** « Tech › IA » and « Aussi dans Infra, Dev » are visible

## REMOVED Requirements

### Requirement: The Corriger sheet corrects the category, the type and the tags
**Reason**: its category choice is the tree of « Ranger », without a choice « À trier »: « À trier comes first and clears the category » no longer holds.
**Migration**: replaced by « The Corriger sheet corrects the categories, the type and the tags », which keeps every other scenario; « Unchecking its only category puts the item in À trier with OK » takes the place of that one.

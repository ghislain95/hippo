## MODIFIED Requirements

### Requirement: The items are listed latest analysis first, with their category, type and tags from the copy
The screen SHALL list, in a section « Rangés cette nuit », every item of the review in the order answered, each with its category path, « Aussi dans » and the names of its other categories when there are some, title, site and type name, and tags, and the badge « Proposée » on a proposed category or « Proposé » on a proposed type. The names and the classification SHALL be those the copy holds for the item, following each sync; an item the copy does not hold yet is shown as the review answered it, with the names the copy holds (RG-50, RG-70, RG-73, ADR-0035).

#### Scenario: Items are listed in the order of the review with their names
- **GIVEN** a copy holding the items Helm (in Kubernetes under Infra & DevOps, type Tuto, tags `kubernetes` and `helm`, site helm.sh) and Tarte tatin (in Cuisine, type Recette), and a review answering Helm then Tarte tatin
- **WHEN** the review screen is shown
- **THEN** « Rangés cette nuit » lists Helm then Tarte tatin, Helm with « Infra & DevOps › Kubernetes », « helm.sh · Tuto », `kubernetes` and `helm`

#### Scenario: A proposed category or type carries its badge
- **GIVEN** a copy holding Helm in the proposed category Kubernetes, and a prompt guide of the proposed type Guide vidéo, both in the review
- **WHEN** the review screen is shown
- **THEN** Helm's card shows « Proposée » and the prompt guide's card shows « Proposé »

#### Scenario: The cards follow the copy after a gesture
- **GIVEN** the review screen showing Helm in the proposed category Kubernetes, with « Proposée »
- **WHEN** « Accepter » is pressed on Kubernetes, the server answers `200`, and the next sync answers Kubernetes active
- **THEN** Helm's card no longer shows « Proposée »

#### Scenario: An item not in the copy yet is listed as the review answered it
- **GIVEN** a copy holding the category Cuisine and not the item Tarte tatin, and a review answering Tarte tatin in Cuisine
- **WHEN** the review screen is shown
- **THEN** Tarte tatin is listed with « Cuisine »

#### Scenario: A private item with a result is listed
- **GIVEN** a review answering an item checked Privé after its analysis
- **WHEN** the review screen is shown
- **THEN** the item is listed with the « Privé » sign

#### Scenario: Touching an item opens it in the Aujourd'hui tab
- **GIVEN** the review screen showing Helm
- **WHEN** Helm's card is pressed
- **THEN** Helm is shown in the Aujourd'hui tab, and going back shows the review screen

#### Scenario: The other categories of an item are named in the review
- **GIVEN** a copy holding Helm in Kubernetes, and in Dev as another category, and a review answering Helm
- **WHEN** the review screen is shown
- **THEN** Helm's card shows « Infra & DevOps › Kubernetes » and « Aussi dans Dev »

### Requirement: An item of the review can be corrected from its context menu
A long press on an item of « Rangés cette nuit » SHALL open its native menu with « Ouvrir » and « Corriger… », offered to VoiceOver as actions of its card too. « Ouvrir » SHALL do what a touch does; « Corriger… » SHALL open the item's Corriger sheet above the review, whose category choice has the tree and the gestures of « Ranger » (`item-fiche`), and whose writes are queued, with or without network. Back on the review, the review shown MUST NOT be read again and the card SHALL show the item as the copy holds it with its pending writes (RG-50, RG-60, RG-71, RG-73, RG-102).

#### Scenario: The menu of an item offers Ouvrir and Corriger
- **GIVEN** the review screen showing Helm
- **WHEN** Helm's card is long pressed
- **THEN** its menu offers « Ouvrir » then « Corriger… », and VoiceOver offers the same two actions on the card

#### Scenario: Ouvrir opens the item in the Aujourd'hui tab
- **GIVEN** the review screen showing Helm
- **WHEN** « Ouvrir » is chosen in Helm's menu
- **THEN** Helm is shown in the Aujourd'hui tab, and going back shows the review screen

#### Scenario: Corriger opens the item's sheet above the review
- **GIVEN** the review screen showing Helm in Kubernetes, type Tuto, with the tags `kubernetes` and `helm`
- **WHEN** « Corriger… » is chosen in Helm's menu
- **THEN** the sheet « Corriger » is shown with « Kubernetes », « Tuto », `kubernetes` and `helm`

#### Scenario: Annuler comes back to the review without writing
- **GIVEN** the Corriger sheet of Helm opened from the review, its category changed to Cuisine
- **WHEN** « Annuler » is pressed
- **THEN** the review screen is shown, Helm's card still shows « Infra & DevOps › Kubernetes », nothing was sent, nothing waits in the queue, and the server received one `GET /api/review` in all

#### Scenario: A correction is sent and shown on the card
- **GIVEN** the Corriger sheet of Helm, id H, opened from the review, and a server that accepts writes
- **WHEN** Kubernetes is unchecked, Cuisine checked and « OK » pressed
- **THEN** the review screen is shown, Helm's card shows « Cuisine » without « Proposée », the server received `PATCH /api/items/H` with the body `{"category_id":<Cuisine>,"secondary_category_ids":[]}`, and one `GET /api/review` in all

#### Scenario: A correction without network is shown at once and sent later
- **GIVEN** the review screen showing Helm, and a server that no longer answers
- **WHEN** « Corriger… » is chosen in Helm's menu, its type changed to Article technique, « OK » pressed, then the server answers again
- **THEN** Helm's card showed « Article technique » before any answer, no « Pas de réseau » was said, and the server then received `PATCH /api/items/H` with the body `{"content_type":"tech_article"}`

#### Scenario: A private item of the review is corrected like the others
- **GIVEN** the review screen showing an item checked Privé after its analysis
- **WHEN** « Corriger… » is chosen in its menu, its tags changed, and « OK » pressed
- **THEN** the server received `PATCH /api/items/<id>` with its new tags, and nothing else was sent

#### Scenario: The main category is exchanged from the review
- **GIVEN** the Corriger sheet of Helm, id H, in Kubernetes, opened from the review
- **WHEN** Cuisine is checked, « En principale » pressed on it, and « OK » pressed
- **THEN** Helm's card shows « Cuisine » and « Aussi dans Kubernetes », and the server received one `PATCH /api/items/H` with the body `{"category_id":<Cuisine>,"secondary_category_ids":[<Kubernetes>]}`

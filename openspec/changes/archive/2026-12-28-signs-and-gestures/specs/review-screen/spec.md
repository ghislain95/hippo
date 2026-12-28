## MODIFIED Requirements

### Requirement: An item of the review can be corrected from its context menu
A long press on an item of « Rangés cette nuit » SHALL open its native menu with « Ouvrir » and « Corriger… », offered to VoiceOver as actions of its card too. « Ouvrir » SHALL do what a touch does; « Corriger… » SHALL open the sheet « Corriger » of the item above the review (`filing-sheet`), whose writes are queued, with or without network. Back on the review, the review shown MUST NOT be read again, and the list SHALL stay where it was, showing the item as the copy holds it with its pending writes (RG-50, RG-60, RG-71, RG-73, RG-102).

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
- **GIVEN** the sheet of Helm opened from the review, Cuisine touched in it
- **WHEN** « Annuler » is pressed
- **THEN** the review screen is shown, Helm's card still shows « Infra & DevOps › Kubernetes », nothing was sent, nothing waits in the queue, and the server received one `GET /api/review` in all

#### Scenario: A correction is sent and shown on the card
- **GIVEN** the sheet of Helm, id H, opened from the list of the review, and a server that accepts writes
- **WHEN** Cuisine is touched and « Ranger dans Cuisine » pressed
- **THEN** the review screen is shown, Helm's card shows « Cuisine » without « Proposée », the server received `PATCH /api/items/H` with the body `{"category_id":<Cuisine>,"secondary_category_ids":[]}`, and one `GET /api/review` in all

#### Scenario: A correction without network is shown at once and sent later
- **GIVEN** the review screen showing Helm, and a server that no longer answers
- **WHEN** « Corriger… » is chosen in Helm's menu, its type changed to Article technique, the button of the sheet pressed, then the server answers again
- **THEN** Helm's card showed « Article technique » before any answer, no « Pas de réseau » was said, and the server then received `PATCH /api/items/H` with the body `{"content_type":"tech_article"}`

#### Scenario: A private item of the review is corrected like the others
- **GIVEN** the review screen showing an item checked Privé after its analysis
- **WHEN** « Corriger… » is chosen in its menu, its tags changed, and the button of the sheet pressed
- **THEN** the server received `PATCH /api/items/<id>` with its new tags, and nothing else was sent

#### Scenario: The main category is exchanged from the review
- **GIVEN** the sheet of Helm, id H, in Kubernetes, opened from the list of the review
- **WHEN** Cuisine is added by its box, then its name touched, and the button pressed
- **THEN** Helm's card shows « Cuisine » and « Aussi dans Kubernetes », and the server received one `PATCH /api/items/H` with the body `{"category_id":<Cuisine>,"secondary_category_ids":[<Kubernetes>]}`

### Requirement: A card follows the finger and a gesture never writes
A finger that moves sideways SHALL move the card with it. Let go past a third of the width of the screen, or thrown outwards, the card of an item SHALL do what « Bien rangé » does to the right and what « Corriger » does to the left, the card then coming back; the word of the side SHALL show during the gesture, and the next card SHALL come to its place as the card goes to the right, and back with it. Let go before, or thrown back towards its place, it SHALL come back and do nothing. The card of a proposal SHALL be passed to the right and MUST NOT move to the left. A gesture MUST NOT write, delete, complete nor close anything, and MUST NOT take the vertical scroll nor the back gesture of the left edge (RG-71, RG-73, RG-148, ADR-0051).

#### Scenario: A card taken to the right is passed
- **GIVEN** a review showing Helm, then Tarte tatin
- **WHEN** the card is taken past a third of the width to the right and let go
- **THEN** « Bien rangé » was shown on it, Tarte tatin is shown, and nothing was sent

#### Scenario: A card taken to the left opens Corriger and comes back
- **GIVEN** the card of Helm
- **WHEN** it is taken past a third of the width to the left and let go, then the sheet is closed with « Annuler »
- **THEN** the sheet « Corriger » of Helm was shown, the card of Helm is shown again, at the same place, and nothing was sent

#### Scenario: A card let go too early comes back
- **GIVEN** the card of Helm
- **WHEN** it is taken to a quarter of the width, on each side, and let go without speed
- **THEN** Helm is still shown and no sheet was opened

#### Scenario: A card thrown goes without the distance
- **GIVEN** a review showing Helm, then Tarte tatin
- **WHEN** the card is let go to the right at 900 points a second after 60 points
- **THEN** Tarte tatin is shown

#### Scenario: A card brought back before the finger lets go does nothing
- **GIVEN** the card of Helm taken past a third of the width to the right
- **WHEN** it is brought back near its place, then let go
- **THEN** Helm is still shown

#### Scenario: The next card rises with the finger
- **GIVEN** a review showing Helm, then Tarte tatin behind it, smaller and lower
- **WHEN** the card of Helm is taken to the right up to a third of the width, then brought back and let go
- **THEN** the card of Tarte tatin was at its full size and place at the third, and is behind again, smaller and lower

#### Scenario: A proposal does not go to the left
- **GIVEN** the card of the proposed category Kubernetes
- **WHEN** it is taken to the left past a third of the width and let go, then to the right
- **THEN** it did not move to the left, then the next card is shown, and nothing was sent on Kubernetes

#### Scenario: The left edge stays to the back gesture of iOS
- **WHEN** the review screen is shown
- **THEN** its back gesture is the one of the left edge only, not of the whole screen

### Requirement: Bien rangé or a filing goes to the next card and records nothing
Under the card of an item, « Bien rangé » SHALL pass it and show the next one, and « Corriger » SHALL open its sheet, titled « Corriger », above the review (`filing-sheet`). Closed by « Annuler » or by pulling it down, the same card SHALL be shown. Closed by its button, even without a change, the card SHALL show its new filing, then pass by itself once the sheet is gone, within a second, unless something else is done meanwhile: a finger laid on the card SHALL keep it. « Annuler » of its message SHALL bring it back when it is the last one passed. An item filed from its fiche or from the list MUST NOT pass its card, and « Annuler » of that filing MUST NOT bring a card back. Under the card of a proposal, « Plus tard », then « Suivante » once it is treated, SHALL pass it; a treated proposal stays in place and MUST NOT pass by itself. Passing a card MUST NOT send nor queue anything: only « Terminer » records the review (RG-60, RG-71, RG-73, RG-102, RG-148).

#### Scenario: Bien rangé shows the next card and sends nothing
- **GIVEN** a review showing Helm, then Tarte tatin
- **WHEN** « Bien rangé » is pressed
- **THEN** Tarte tatin is shown with « 2 sur 2 », the server received nothing but the review and its sync, and nothing waits in the queue

#### Scenario: A card filed in the sheet goes to its new category by itself
- **GIVEN** a review showing Helm in Kubernetes, then Tarte tatin, and a server that accepts writes
- **WHEN** « Corriger » is pressed, Cuisine touched, and « Ranger dans Cuisine » pressed
- **THEN** the card of Helm shows « Cuisine » once the sheet is gone, then Tarte tatin is shown with « 2 sur 2 », and the server received no `POST /api/review/done`

#### Scenario: Annuler of the message brings the card back
- **GIVEN** the card of Helm just filed in Cuisine and passed, Tarte tatin being shown
- **WHEN** « Annuler » is pressed in « Rangé dans Cuisine. »
- **THEN** the card of Helm is shown again, with « Kubernetes »

#### Scenario: Annuler of the message brings back no other card
- **GIVEN** the card of Helm just filed in Cuisine and passed, then the one of Tarte tatin passed
- **WHEN** « Annuler » is pressed in « Rangé dans Cuisine. »
- **THEN** Helm is in Kubernetes again, and the card shown has not changed

#### Scenario: The sheet closed without its button keeps the card
- **GIVEN** the card of Helm, its sheet opened and Cuisine touched
- **WHEN** the sheet is closed by « Annuler », then opened again and pulled down
- **THEN** the card of Helm is still shown each time, with « Kubernetes »

#### Scenario: An item filed from its fiche keeps its card
- **GIVEN** the fiche of Helm opened from its card
- **WHEN** it is filed in Cuisine from « Corriger », then the user goes back
- **THEN** the card of Helm is shown, with « Cuisine »

#### Scenario: Annuler of a filing made from the list moves no card
- **GIVEN** the card of Helm passed by « Bien rangé », then Helm filed in Cuisine from the list
- **WHEN** « Annuler » is pressed in « Rangé dans Cuisine. », then « Cartes »
- **THEN** the card shown is still the one after Helm, « 2 sur 2 »

#### Scenario: A finger on the card keeps it
- **GIVEN** the card of Helm just filed in Cuisine from « Corriger », and not passed yet
- **WHEN** a finger is laid on it, held, then let go
- **THEN** Helm is still shown, « 1 sur 3 »

#### Scenario: Corriger works without network
- **GIVEN** the card of Helm, and a server that no longer answers
- **WHEN** its type is changed to Article technique from « Corriger », and the button of the sheet pressed
- **THEN** the card showed « Article technique », the next card is shown, and the queue holds one pending write

#### Scenario: Plus tard leaves the proposal untreated
- **GIVEN** the card of the proposed category Kubernetes, then an item
- **WHEN** « Plus tard » is pressed
- **THEN** the item is shown, and nothing was sent on Kubernetes

#### Scenario: A treated proposal stays until Suivante
- **GIVEN** the card of the proposed category Kubernetes, then an item
- **WHEN** « Accepter » is pressed and the server answers `200`, then « Suivante » is pressed
- **THEN** the card showed « ✓ Acceptée » with « Suivante » in place of « Plus tard », then the item is shown

#### Scenario: A quick second press passes a second card
- **GIVEN** a review of four items on its first card
- **WHEN** « Bien rangé » is pressed twice, the second time while the first card is still leaving
- **THEN** the third card is shown, « 3 sur 4 »

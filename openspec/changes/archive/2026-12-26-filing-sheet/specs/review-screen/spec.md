# review-screen

## MODIFIED Requirements

### Requirement: An item of the review can be corrected from its context menu
A long press on an item of « Rangés cette nuit » SHALL open its native menu with « Ouvrir » and « Corriger… », offered to VoiceOver as actions of its card too. « Ouvrir » SHALL do what a touch does; « Corriger… » SHALL open the sheet « Ranger » of the item above the review (`filing-sheet`), whose writes are queued, with or without network. Back on the review, the review shown MUST NOT be read again, and the list SHALL stay where it was, showing the item as the copy holds it with its pending writes (RG-50, RG-60, RG-71, RG-73, RG-102).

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
- **THEN** the sheet « Ranger » is shown with « Kubernetes », « Tuto », `kubernetes` and `helm`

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
- **THEN** the sheet « Ranger » of Helm was shown, the card of Helm is shown again, at the same place, and nothing was sent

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

### Requirement: The review opens card by card, what asks for a look first
A review that holds something SHALL open on one card, under the count and the date of the last review: the proposals first, then every item of the review, first those that ask for a look (À trier, a proposed category or type, « Contenu partiel », a failed or waiting analysis), then the others, each group in the order answered. The place of the card SHALL be said (« 3 sur 12 ») between « Précédente » and « Tout voir ». The order MUST NOT change while the screen stays open (RG-70, RG-71, RG-148).

#### Scenario: The first card is shown alone with its place
- **GIVEN** a review answering the proposed category Kubernetes and three items
- **WHEN** the review screen is shown
- **THEN** the card of Kubernetes is shown with « 1 sur 4 », « Précédente » is disabled, and no item is read by VoiceOver yet

#### Scenario: What asks for a look comes before the rest
- **GIVEN** a review answering, in this order, Helm in Dev, a note in À trier, Tarte tatin in Cuisine, an item in a proposed category, one whose content is partial and one whose last analysis failed
- **WHEN** the cards are passed one by one
- **THEN** they are the note, the item in a proposed category, the partial one, the failed one, then Helm, then Tarte tatin

#### Scenario: No item of the review is left out of the cards
- **GIVEN** a review answering two proposals and sixty items
- **WHEN** the cards are passed one by one
- **THEN** each proposal and each item was shown once, and the last place was « 62 sur 62 »

#### Scenario: A correction does not move the cards
- **GIVEN** the card of an item in À trier, « 1 sur 3 »
- **WHEN** it is given the category Cuisine from its card
- **THEN** the same card is shown, « 1 sur 3 », with « Cuisine », then it passes by itself, and « Précédente » brings it back as « 1 sur 3 »

#### Scenario: A review of a single item has one card then the last page
- **GIVEN** a review answering one item
- **WHEN** the review screen is shown, then « Bien rangé » pressed
- **THEN** « 1 sur 1 » was shown, then the last page

### Requirement: The cards are usable with large texts, VoiceOver and reduced motion
At the accessibility text sizes, a card SHALL grow with its text, nothing being cut, and scroll with its buttons after it. VoiceOver SHALL read the card shown only, with its place (« 3 sur 12 »), offer « Bien rangé », « Corriger… » and « Précédente » as its actions, and go to the new card, or to the title of the last page, each time it changes. With reduced motion, a card SHALL follow the finger flat and fade once passed, without flying (RG-148, ADR-0051).

#### Scenario: Nothing is cut at the largest text size
- **GIVEN** the largest accessibility text size, and an item with a long title and a long essential
- **WHEN** its card is shown
- **THEN** neither is limited in lines, there is no image, and « Corriger » and « Bien rangé » come after the card, in the scroll

#### Scenario: VoiceOver has every gesture as an action
- **GIVEN** VoiceOver on, and the second card of a review, an item
- **WHEN** its actions « Corriger… », « Bien rangé » and « Précédente » are used in turn, the sheet being closed with « Annuler » after the first
- **THEN** its sheet opened, then the third card was shown, then the second again

#### Scenario: VoiceOver says the place of the card
- **GIVEN** VoiceOver on, and a review of a proposed category, then an item
- **WHEN** the first card is read, then the second
- **THEN** « 1 sur 2 », then « 2 sur 2 » are read with them

#### Scenario: VoiceOver follows the card shown
- **GIVEN** VoiceOver on, and a review of two items
- **WHEN** both cards are passed
- **THEN** the focus went to the second card, then to « Tout est vu », and the card behind was never read

#### Scenario: With reduced motion a card fades in place
- **GIVEN** iOS set to reduce motion
- **WHEN** a card is passed, by its button then by the finger
- **THEN** the next card is there at once, and the one passed fades without turning, shrinking nor flying

## ADDED Requirements

### Requirement: Bien rangé or a filing goes to the next card and records nothing
Under the card of an item, « Bien rangé » SHALL pass it and show the next one, and « Corriger » SHALL open its sheet « Ranger » above the review (`filing-sheet`). Closed by « Annuler » or by pulling it down, the same card SHALL be shown. Closed by its button, even without a change, the card SHALL show its new filing, then pass by itself once the sheet is gone, within a second, unless something else is done meanwhile: a finger laid on the card SHALL keep it. « Annuler » of its message SHALL bring it back when it is the last one passed. An item filed from its fiche or from the list MUST NOT pass its card, and « Annuler » of that filing MUST NOT bring a card back. Under the card of a proposal, « Plus tard », then « Suivante » once it is treated, SHALL pass it; a treated proposal stays in place and MUST NOT pass by itself. Passing a card MUST NOT send nor queue anything: only « Terminer » records the review (RG-60, RG-71, RG-73, RG-102, RG-148).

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
- **WHEN** « Annuler » is pressed in « Rangé dans Cuisine. », then « En cartes »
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

### Requirement: A card passed goes to its category, shown once it received one
Under the cards, a row SHALL show the root categories that received a card, in the order of the library, each with how many of its items were passed, those that received one last when there is no room for all; none at zero SHALL be shown but the one a card is about to go to. A card passed SHALL go to the one its item is filed in, which arrives with it when it was not there, and out by the right when its item has none. The room of the row SHALL be the same whatever it shows: no card moves when a category arrives or leaves. While the finger holds a card past the third to the right, and until it is gone, its category SHALL be in the row and stand out and the others fade, every number staying legible in both themes. A write that waits MUST NOT move the card nor the row. The row is a picture of what is written on the cards: it SHALL be hidden from VoiceOver, MUST NOT be touched, and SHALL be absent at the accessibility text sizes and when the card would keep less than 320 points of height (RG-50, RG-132, RG-148).

#### Scenario: Only the categories that received a card are shown
- **GIVEN** a review of a note in À trier, Helm in Kubernetes under Tech, and Tarte tatin in Cuisine
- **WHEN** the cards of the note, then of Helm, are passed
- **THEN** the row showed nothing at first, nothing after the note, then Tech with 1, and never Cuisine

#### Scenario: A category arrives without moving a card
- **GIVEN** the review on its first card, the row empty
- **WHEN** the first card is passed, then brought back
- **THEN** the height of the cards and the place of the buttons are the same all along

#### Scenario: The last ones that received a card are kept when there is no room
- **GIVEN** a review whose items are in seven root categories, on a screen with room for six
- **WHEN** the seven cards are passed
- **THEN** the row shows the last six, in the order of the library

#### Scenario: The category a card would go to appears and stands out
- **GIVEN** the row showing Cuisine with 1, and the card of Helm, in Tech
- **WHEN** it is taken past a third of the width to the right, then let go on its way back
- **THEN** Tech was there with 0 and stood out, Cuisine had faded, then Cuisine alone is shown

#### Scenario: A write that waits moves nothing
- **GIVEN** the card of a proposed category, with the row
- **WHEN** « Accepter » is pressed and the server has not answered yet
- **THEN** « Envoi au serveur… » is shown in place of the count, the card and the row staying where they were

#### Scenario: Précédente takes the card back from its category
- **GIVEN** the row showing Tech with 1
- **WHEN** « Précédente » brings Helm back
- **THEN** the card comes from where Tech was, and Tech is no longer in the row

#### Scenario: A corrected item goes to its new category
- **GIVEN** the card of Helm, in Tech, and a row without Cuisine
- **WHEN** it is given Cuisine from « Corriger »
- **THEN** its card goes to Cuisine, which the row shows with 1, and Tech is not there

#### Scenario: The row leaves its room to the card
- **WHEN** the cards are shown at an accessibility text size, then on a screen too low for 320 points of card
- **THEN** the row is absent from both, and a card is passed as before

#### Scenario: What was alive in the review still is
- **GIVEN** a review of two items, with the real engine of the movements
- **WHEN** the first card is taken past the third by the finger and let go, the second filed from its sheet, and the last page reached
- **THEN** the iPhone vibrated at the threshold, then on the last page, the next card rose with the finger, each card flew to its category, which grew or arrived as it landed, and the mascot is on the last page

#### Scenario: With reduced motion a category is there at once
- **GIVEN** iOS set to reduce motion
- **WHEN** a card is passed
- **THEN** its category is in the row at once, without growing, and the others are at their new place at once

## REMOVED Requirements

### Requirement: Bien rangé goes to the next card and records nothing
**Reason**: a card filed from its sheet now passes by itself, as on the mock-up; it stayed before.

**Migration**: « Bien rangé or a filing goes to the next card and records nothing », which keeps the rest as it was.

### Requirement: A card passed goes to its category
**Reason**: the row shows only the categories that received a card (Ghislain, 25 December 2026); it showed all of them, from zero.

**Migration**: « A card passed goes to its category, shown once it received one », which keeps the rest as it was.

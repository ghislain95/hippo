## MODIFIED Requirements

### Requirement: A fiche opened from a card of the review can be settled there
A fiche opened from a card of the review SHALL show « Plus tard », « Corriger » and « Bien rangé » in a bar at its bottom, whatever the scroll, as long as the copy holds the item; at the accessibility text sizes, the bar SHALL end the fiche instead of covering it; opened from anywhere else, the list of the review included, it MUST NOT show them. « Bien rangé » SHALL close the fiche, then, once it is closed, pass its card (`review-screen`), without waiting more than a second for iOS to tell it; « Plus tard » SHALL do the same and put its card off; « Corriger » SHALL open the sheet « Corriger » (`filing-sheet`) above the fiche, which stays open and is not left for it, whatever is filed: filing passes no card there; pressed while that sheet opens, « Plus tard » and « Bien rangé » SHALL do nothing. Once the server has accepted to analyse the item again tonight, that fiche SHALL close by itself, if it is still the screen shown; opened from anywhere else, it stays. Two quick presses on what opens a sheet, here or anywhere in a fiche, SHALL open it once. The bar MUST NOT hide the end of the fiche, which SHALL be counted as seen only above it. Nothing else changes: the whole fiche is there, opening it starts its reading, closing it records its position (RG-33, RG-60, RG-75, RG-76, RG-148).

#### Scenario: Bien rangé in the fiche closes it and passes the card
- **GIVEN** a review showing the card of Helm, then Tarte tatin, and the fiche of Helm opened from its card
- **WHEN** « Bien rangé » is pressed in the fiche
- **THEN** the review is shown again on the card of Tarte tatin, and the server received no `POST /api/review/done`

#### Scenario: The card leaves once the fiche is closed
- **GIVEN** the fiche of Helm opened from its card, Tarte tatin being next
- **WHEN** « Bien rangé » is pressed, and the fiche has started to close
- **THEN** the card of Helm is still the one shown, then Tarte tatin once the fiche is closed, or within a second when iOS does not tell it

#### Scenario: Corriger in the fiche opens the sheet and keeps the fiche
- **GIVEN** the fiche of Helm opened from its card, and a server that accepts writes
- **WHEN** « Corriger » is pressed, the type changed to Article technique, and the button of the sheet pressed
- **THEN** the fiche of Helm is still shown, with « Article technique » and its three buttons, and going back shows the card of Helm with « Article technique »

#### Scenario: Bien rangé pressed while Corriger opens does nothing, and answers once it is closed
- **GIVEN** the fiche of Helm opened from its card
- **WHEN** « Corriger » then « Bien rangé » are pressed before the sheet covers them, the sheet closed with « Annuler », and « Bien rangé » pressed again
- **THEN** the sheet « Corriger » was shown, then the fiche of Helm, then the review on its next card

#### Scenario: Two presses on Corriger open one sheet
- **GIVEN** the card of Helm, then its fiche opened from it
- **WHEN** « Corriger » is pressed twice in a row on each, and « Annuler » once
- **THEN** each time, the screen « Corriger » was pressed on is shown again

#### Scenario: Corriger in a short fiche does not mark it as read, going back does
- **GIVEN** the fiche of an item to read, opened from its card, whose end shows without scrolling
- **WHEN** « Corriger » is pressed, the sheet closed with « Annuler », then « Bien rangé » pressed
- **THEN** the item was still in progress once the sheet was closed, and is read once the fiche is

#### Scenario: At the largest text sizes the bar ends the fiche instead of covering it
- **GIVEN** the fiche of Helm opened from its card
- **WHEN** it is shown at a standard text size, then at an accessibility size
- **THEN** « Plus tard », « Corriger » and « Bien rangé » are over the bottom of the screen, their height left free under the fiche, then are the last lines of the fiche, nothing being covered

#### Scenario: A fiche opened from elsewhere has no such bar
- **GIVEN** the same item in « À lire », in the Bibliothèque and in the list of the review
- **WHEN** its fiche is opened from each
- **THEN** « Bien rangé » and « Plus tard » are absent from the three

#### Scenario: The fiche opened from a card is whole
- **GIVEN** the example fiche of each content type, in a review
- **WHEN** each is opened from its card
- **THEN** each shows every section it shows when opened from the Bibliothèque

#### Scenario: The bar does not count as fiche already seen
- **GIVEN** a fiche opened from its card, whose template ends 3 000 points down a content of 4 000, in a visible area of 800 of which the bar covers 80
- **WHEN** it is scrolled to 2 200, then to 2 280
- **THEN** the progress shown is less than 100 %, then 100 %

#### Scenario: An item whose last analysis failed is settled the same way
- **GIVEN** a review showing the card of an item whose last analysis failed after an earlier one, with « Échec »
- **WHEN** its card is touched
- **THEN** its earlier fiche is shown whole with its notice, « Corriger » and « Bien rangé » at its bottom

#### Scenario: An item the copy does not hold yet has no bar
- **GIVEN** a review showing the card of an item the copy does not hold yet
- **WHEN** its card is touched
- **THEN** its screen says that it is not in the copy, without « Corriger » nor « Bien rangé », and going back shows the same card

#### Scenario: Opening a fiche from a card starts its reading
- **GIVEN** a review showing the card of an item to read, with a fiche
- **WHEN** the card is touched, then the user goes back
- **THEN** the item is in progress, and the card alone, before the touch, had changed nothing

#### Scenario: Plus tard in the fiche closes it and puts the card off
- **GIVEN** a review of Helm, then Tarte tatin, and the fiche of Helm opened from its card
- **WHEN** « Plus tard » is pressed in the fiche
- **THEN** the card of Helm is still shown as the fiche closes, then Tarte tatin with « 1 sur 2 » and « Remise en bas de la pile. »

#### Scenario: A fiche to be analysed again tonight closes only over its card
- **GIVEN** the same analysed item opened from its card, then from the Bibliothèque
- **WHEN** « Réanalyser cette nuit » is chosen in each and accepted
- **THEN** the first fiche closed by itself, and the second is still shown

### Requirement: The fiche opens the sheet that files its item
Touching the category of the header, « À trier » included, or « Aussi dans », SHALL open the sheet « Ranger » of the item on « Catégorie » (`filing-sheet`), for any item of the copy, private ones included. Touching the type, or « Choisir un type » when the item has none, SHALL open it on « Type ». « Corriger… » in the menu SHALL open the same sheet on « Catégorie », titled « Corriger ». The fiche SHALL then show the item as filed, with or without network, and MUST NOT propose an analysis (RG-13, RG-50, RG-57, RG-60, RG-63, RG-102).

#### Scenario: Each way in opens the sheet on its kind
- **GIVEN** the fiche of an item in Dev, and in Infra as another category, of type Astuce
- **WHEN** its category, « Aussi dans Infra », its type, then « Corriger… » of the menu are touched, the sheet closed each time
- **THEN** the sheet was « Ranger » on « Catégorie », « Ranger » on « Catégorie », « Ranger » on « Type », then « Corriger » on « Catégorie », and nothing was written

#### Scenario: An item in À trier is filed without network
- **GIVEN** the fiche of a private item without category, and a server that does not answer
- **WHEN** « À trier » is touched, then Maison, then « Ranger dans Maison »
- **THEN** the header shows « Maison », and the queue holds one pending write of the category

#### Scenario: A type is chosen from the header
- **GIVEN** the fiche of an item of type Astuce, with the `tip` example fiche
- **WHEN** Astuce is touched in the header, then Tuto, then the button of the sheet
- **THEN** « La fiche garde sa mise en forme. » was visible, the server received one `PATCH /api/items/{id}` with `{"content_type":"tutorial"}`, the header shows « Tuto » and the fiche is unchanged

#### Scenario: An item without a type is given one
- **GIVEN** the fiche of a private item without type
- **WHEN** « Choisir un type » is touched, then Note, then the button of the sheet
- **THEN** the header shows « Note », and nothing else than this write was sent for the item

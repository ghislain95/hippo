# item-fiche

## MODIFIED Requirements

### Requirement: A fiche opened from a card of the review can be settled there
A fiche opened from a card of the review SHALL show « Corriger » and « Bien rangé » in a bar at its bottom, whatever the scroll, as long as the copy holds the item; at the accessibility text sizes, the bar SHALL end the fiche instead of covering it; opened from anywhere else, the list of the review included, it MUST NOT show them. « Bien rangé » SHALL close the fiche, then, once it is closed, pass its card (`review-screen`), without waiting more than a second for iOS to tell it; « Corriger » SHALL open the sheet « Ranger » (`filing-sheet`) above the fiche, which stays open and is not left for it, whatever is filed: the card is passed by « Bien rangé » alone there; pressed while that sheet opens, « Bien rangé » SHALL do nothing. Two quick presses on what opens a sheet, here or anywhere in a fiche, SHALL open it once. The bar MUST NOT hide the end of the fiche, which SHALL be counted as seen only above it. Nothing else changes: the whole fiche is there, opening it starts its reading, closing it records its position (RG-60, RG-75, RG-76, RG-148).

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
- **THEN** the fiche of Helm is still shown, with « Article technique » and its two buttons, and going back shows the card of Helm with « Article technique »

#### Scenario: Bien rangé pressed while Corriger opens does nothing, and answers once it is closed
- **GIVEN** the fiche of Helm opened from its card
- **WHEN** « Corriger » then « Bien rangé » are pressed before the sheet covers them, the sheet closed with « Annuler », and « Bien rangé » pressed again
- **THEN** the sheet « Ranger » was shown, then the fiche of Helm, then the review on its next card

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
- **THEN** « Corriger » and « Bien rangé » are over the bottom of the screen, their height left free under the fiche, then are the last lines of the fiche, nothing being covered

#### Scenario: A fiche opened from elsewhere has no such bar
- **GIVEN** the same item in « À lire », in the Bibliothèque and in the list of the review
- **WHEN** its fiche is opened from each
- **THEN** « Bien rangé » is absent from the three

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

## ADDED Requirements

### Requirement: The fiche opens the sheet that files its item
Touching the category of the header, « À trier » included, or « Aussi dans », and « Corriger… » in the menu, SHALL open the sheet « Ranger » of the item on « Catégorie » (`filing-sheet`), for any item of the copy, private ones included. Touching the type, or « Choisir un type » when the item has none, SHALL open it on « Type ». The fiche SHALL then show the item as filed, with or without network, and MUST NOT propose an analysis (RG-13, RG-50, RG-57, RG-60, RG-63, RG-102).

#### Scenario: Each way in opens the sheet on its kind
- **GIVEN** the fiche of an item in Dev, and in Infra as another category, of type Astuce
- **WHEN** its category, « Aussi dans Infra », its type, then « Corriger… » of the menu are touched, the sheet closed each time
- **THEN** « Ranger » was opened on « Catégorie », « Catégorie », « Type », « Catégorie », and nothing was written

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

## REMOVED Requirements

### Requirement: An item is filed from its fiche
**Reason**: « Corriger » and « Ranger » are one sheet, validated by a button (Ghislain, 25 December 2026): a change is no longer saved at once.

**Migration**: « The fiche opens the sheet that files its item » here, and `filing-sheet`, « One button writes what changed, and nothing before ».

### Requirement: Tags are chosen normalised and five at most
**Reason**: « Corriger » and « Ranger » are one sheet, validated by a button (Ghislain, 25 December 2026).

**Migration**: `filing-sheet`, « Tags are chosen or created, five at most ».

### Requirement: Ranger shows the tree of the library with a box on each category
**Reason**: « Corriger » and « Ranger » are one sheet, validated by a button (Ghislain, 25 December 2026).

**Migration**: `filing-sheet`, « The categories are those of the library, unfolded where the item is » and « One touch moves an item, the box adds a category ». A touch on a name no longer unfolds: the arrow does.

### Requirement: The categories of an item are checked, one of them the main one
**Reason**: « Corriger » and « Ranger » are one sheet, validated by a button (Ghislain, 25 December 2026).

**Migration**: `filing-sheet`, « One touch moves an item, the box adds a category ». The button « En principale » is a touch on the name, and an action of VoiceOver.

### Requirement: Ranger also gives the type
**Reason**: « Corriger » and « Ranger » are one sheet, validated by a button (Ghislain, 25 December 2026).

**Migration**: `filing-sheet`, « A type is chosen or created ».

### Requirement: The type is chosen from the header
**Reason**: « Corriger » and « Ranger » are one sheet, validated by a button (Ghislain, 25 December 2026).

**Migration**: « The fiche opens the sheet that files its item » here: the same sheet, opened on « Type ».

### Requirement: A filing made from the fiche can be undone
**Reason**: « Corriger » and « Ranger » are one sheet, validated by a button (Ghislain, 25 December 2026).

**Migration**: `filing-sheet`, « A filing is said and can be undone », from wherever the sheet was opened.

### Requirement: The Corriger sheet corrects the categories, the type and the tags
**Reason**: « Corriger » and « Ranger » are one sheet, validated by a button (Ghislain, 25 December 2026).

**Migration**: `filing-sheet`, « One button writes what changed, and nothing before » and « The draft follows what leaves the copy ».

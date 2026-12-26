# Delta for floating-bars

## MODIFIED Requirements

### Requirement: The tabs leave where one reads or sorts
The tab bar SHALL be hidden on a fiche, on the review and on the screen of an event of the edition, whichever tab they are in and whatever they show, and SHALL be there on every other screen of the tabs. It SHALL stay hidden behind a sheet opened from one of them, and come back when the screen is left. When a fiche that grew from a card (`card-opening`) closes, they SHALL come back as it goes into its place, without waiting for iOS to tell its end, and MUST NOT show over a fiche whose closing is only tried, nor over one that something covers whole, « Pas à pas » or an image. With reduced motion, it SHALL go without sliding (RG-122, RG-148, ADR-0057).

#### Scenario: The tabs leave on a fiche and come back
- **GIVEN** the Bibliothèque, with its tabs
- **WHEN** an item is opened from it, then left
- **THEN** the tabs are hidden on the fiche, and there again on the Bibliothèque

#### Scenario: The tabs leave on the review and on an event
- **GIVEN** Aujourd'hui, with a review and an edition
- **WHEN** the review is opened and left, then an event opened and left
- **THEN** the tabs are hidden on both, and there on Aujourd'hui each time

#### Scenario: A sheet over a fiche does not bring the tabs back
- **GIVEN** a fiche, without tabs
- **WHEN** « Annoter » opens its sheet, then the sheet is closed
- **THEN** the tabs stayed hidden all along

#### Scenario: A fiche opened from a fiche keeps the tabs away
- **GIVEN** a fiche linked to another
- **WHEN** the other is opened from it, then left
- **THEN** the tabs stayed hidden all along

#### Scenario: The other tab keeps its own
- **GIVEN** a fiche open in the Bibliothèque
- **WHEN** a link shows Aujourd'hui, then the tab Bibliothèque is touched
- **THEN** the tabs are there on Aujourd'hui, then hidden again, the fiche still shown

#### Scenario: Reduced motion takes the slide away
- **GIVEN** iOS set to reduce motion
- **WHEN** a fiche is opened
- **THEN** the tabs are hidden without animation

#### Scenario: The tabs come back as a fiche goes into its card
- **GIVEN** a fiche opened from a card of Aujourd'hui
- **WHEN** it is pulled half way and let go, then closed for good
- **THEN** no tab shows the first time; the second time the tabs are there before iOS tells the end

#### Scenario: A fiche closed over a screen without tabs does not bring them back
- **GIVEN** a fiche opened from a card of the review
- **WHEN** it is closed
- **THEN** the tabs stayed hidden all along

#### Scenario: What covers a whole fiche does not bring the tabs back
- **GIVEN** a fiche opened from a card of Aujourd'hui
- **WHEN** « Pas à pas » is opened over it, then left
- **THEN** the tabs stayed hidden all along, and closing the fiche brings them back

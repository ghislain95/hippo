# Spec Delta

## MODIFIED Requirements

### Requirement: The tabs leave where one reads or sorts
The tab bar SHALL be hidden on a fiche, on the review, on the screen of an event of the edition and on « Plonger », whichever tab they are in and whatever they show, and SHALL be there on every other screen of the tabs. It SHALL stay hidden behind a sheet opened from one of them, and come back when the screen is left. When a fiche that grew from a card, or the cards of an edition that grew from a line (`card-opening`), closes, they SHALL come back as it goes into its place, without waiting for iOS to tell its end, and MUST NOT show over one whose closing is only tried, nor over one that something covers whole, « Pas à pas » or an image. With reduced motion, it SHALL go without sliding (RG-122, RG-148, RG-152, ADR-0057).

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

#### Scenario: The tabs come back as the cards of an edition close
- **GIVEN** the cards of an edition, opened from a line of Aujourd'hui
- **WHEN** they are pulled half way and let go, then closed for good
- **THEN** no tab shows the first time; the second time the tabs are there before iOS tells the end

#### Scenario: The tabs leave on « Plonger »
- **GIVEN** the Bibliothèque, with its tabs
- **WHEN** « Plonger » is opened, the list of a period opened from it, then both left
- **THEN** the tabs are hidden on « Plonger », there on the list, hidden again on « Plonger », then there on the Bibliothèque

#### Scenario: A fiche closed over « Plonger » does not bring the tabs back
- **GIVEN** a fiche opened from a card of « Plonger »
- **WHEN** it is pulled down and closed
- **THEN** the tabs stayed hidden all along

### Requirement: A control of a floating bar is in the glass of iOS, or on a plain surface
The controls of a floating bar SHALL be drawn in the glass of iOS where it exists, in the theme of the app even when it is not that of the iPhone, and on the surface colour of the theme with a thin edge where it does not; over the water of « Plonger », dark in both themes, it SHALL be that of the dark theme. The one main action of a bar SHALL be filled with ink. When iOS is set to reduce transparency, the plain surface SHALL be used, whatever the iPhone has. Each SHALL be at least 44 points high and answer the finger once, by one movement, with reduced motion too; what is not a button SHALL NOT answer it. Several actions MAY share one pill, which is then the only glass: none has its own. A text on the glass SHALL be readable in both themes, done or not, and the ring SHALL be seen before anything is read. « Reprendre à N % », which stands above the bar and leaves by itself, keeps its own colour (ADR-0057).

#### Scenario: Glass where iOS has it
- **GIVEN** an iOS that has the glass, and the dark theme chosen in the app on an iPhone in light
- **WHEN** the review shows a card
- **THEN** « Corriger » is on dark glass, and « Bien rangé » filled with the action colour

#### Scenario: A plain surface without the glass
- **GIVEN** an iOS without the glass
- **WHEN** the review shows a card
- **THEN** « Corriger » is on the surface colour with an edge, and its text is readable in both themes

#### Scenario: Reduced transparency takes the glass away
- **GIVEN** an iOS that has the glass
- **WHEN** it is set to reduce transparency while the review shows a card, then set back
- **THEN** « Corriger » is on the surface colour with an edge, then on glass again

#### Scenario: A press is seen with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** « Corriger » is held
- **THEN** its text and its icon are paler until it is let go, and it does not change size

#### Scenario: The actions of an event share one glass
- **GIVEN** an iOS that has the glass, then one that has not
- **WHEN** the card of an event is shown, « Garder » done
- **THEN** its four actions are in one glass, then on one surface with an edge, none of them has a ground of its own, and « Gardée » and « Suivre » are readable in both themes

#### Scenario: Over dark water the glass is dark in both themes
- **GIVEN** the light theme, on an iOS that has the glass, then on one that has not
- **WHEN** « Remonter » is shown on « Plonger »
- **THEN** it is on dark glass, then on the surface colour of the dark theme with its edge, and its text is readable on that surface

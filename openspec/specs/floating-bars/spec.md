# floating-bars Specification

## Purpose
What stands at the bottom of a screen: the tabs where one navigates, one floating bar where one reads, sorts or goes down « Plonger », the bar of actions of an event, and how the content passes under it.

## Requirements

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

### Requirement: What floats at the bottom lets the page be read around it
A bar at the bottom of a fiche, of the review or of an event SHALL float over the page, away from its sides, above the home indicator. Its place SHALL be the same from its first drawing, whatever the tab bar does meanwhile; it SHALL rise to it each time it appears, go down when it leaves a page that stays the same, the review at its end or the cards of an edition on the last one, and do both at once with reduced motion, whose end SHALL not make a bar already there rise again. What stands above it SHALL be at its own place from its first drawing too. The page SHALL fade into its own colour from above what floats, entirely at the lower edge of the bar: no opaque band SHALL cross the screen above that edge, and nothing of the page SHALL be seen below it. The fade SHALL be over the page and behind all that floats, the row of categories of the review included, and there as long as one of them is: it goes down with the last one. At the end of the review it SHALL leave with the buttons, as the last card flies, and come back only once the night is down, never over it (`review-screen`). It MUST NOT take a touch. The end of the content SHALL stop above what floats. At the accessibility text sizes, the buttons of the review end the page instead (`review-screen`, `item-fiche`), and the actions of an event its card (`story-screen`), without a fade (RG-122, RG-148, RG-149).

#### Scenario: No opaque band at the bottom
- **GIVEN** in turn the review on a card, a fiche opened from it, a fiche opened from the library and the card of an event
- **WHEN** each is shown, in the light theme then in the dark one
- **THEN** its bar has no ground of its own from side to side, and a fade in the colour of the page, clear at its top and full at the lower edge of the bar, goes down to the bottom of the screen

#### Scenario: The row of categories stays over the fade
- **GIVEN** a review of two cards with its row of categories
- **WHEN** both are passed, up to « Tout est vu »
- **THEN** a fade is behind the row on each card, never over it, is gone before the night rises, and the row with it

#### Scenario: The bar is at its place before the tabs are gone
- **GIVEN** a screen whose bottom inset still counts the tab bar
- **WHEN** a fiche is opened
- **THEN** its bar is right above the home indicator at once, and does not move when the inset changes

#### Scenario: What stands above the bar does not jump
- **GIVEN** a fiche in progress, opened from the library, with « Reprendre à 40 % »
- **WHEN** it is first drawn, then its bar laid out
- **THEN** « Reprendre à 40 % » is above the bar both times, at the same place

#### Scenario: The bar goes down after the last card
- **GIVEN** the review on its last card
- **WHEN** it is passed, then « Précédente » touched on « Tout est vu »
- **THEN** the bar goes down and can no longer be touched nor read, then rises again with the card

#### Scenario: The end of the page is above the bar
- **GIVEN** an event whose text is longer than the screen
- **WHEN** it is scrolled to its end
- **THEN** the last line of its card is whole above the bar

#### Scenario: Large texts end the page with the buttons
- **GIVEN** the review on a card
- **WHEN** it is shown at an accessibility text size
- **THEN** « Corriger » and « Bien rangé » are after the card, in the scroll, and no fade is shown

#### Scenario: The bar does not rise again when reduced motion ends
- **GIVEN** a bar at its place
- **WHEN** iOS is set to reduce motion, then no longer
- **THEN** the bar stays where it is, without a movement

### Requirement: A message stands right above what floats
The message of an action SHALL be right above the tab bar where the tabs are, and right above the floating bar where they are not, without a gap left for the tabs (RG-134, RG-137).

#### Scenario: A message still shown when an event is opened is above its bar
- **GIVEN** an event dismissed by a swipe of its line, « Écartée. » shown
- **WHEN** another event is opened while the message is shown
- **THEN** the message is right above the bar of that event, with no room kept for the tabs, and above the tabs again once a link shows the other tab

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

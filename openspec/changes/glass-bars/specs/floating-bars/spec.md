# Spec Delta

## Purpose
What stands at the bottom of a screen: the tabs where one navigates, one floating bar where one reads or sorts, and how the content passes under it.

## ADDED Requirements

### Requirement: The tabs leave where one reads or sorts
The tab bar SHALL be hidden on a fiche, on the review and on the screen of an event of the edition, whichever tab they are in and whatever they show, and SHALL be there on every other screen of the tabs. It SHALL stay hidden behind a sheet opened from one of them, and come back when the screen is left. With reduced motion, it SHALL go without sliding (RG-122, RG-148, ADR-0057).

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

### Requirement: What floats at the bottom lets the page be read around it
A bar at the bottom of a fiche, of the review or of an event SHALL float over the page, away from its sides, above the home indicator, at that place from the first moment it is seen, whatever the tab bar does meanwhile. The page SHALL fade into its own colour from above what floats, entirely at the lower edge of the bar: no opaque band SHALL cross the screen above that edge, and nothing of the page SHALL be seen below it. The fade SHALL be over the page and behind all that floats, the row of categories of the review included, and there as long as one of them is; it MUST NOT take a touch. The end of the content SHALL stop above what floats. At the accessibility text sizes, the buttons of the review end the page instead (`review-screen`, `item-fiche`), without a fade (RG-122, RG-148, RG-149).

#### Scenario: No opaque band at the bottom
- **GIVEN** in turn the review on a card, a fiche opened from it, a fiche opened from the library and an event with neighbours
- **WHEN** each is shown, in the light theme then in the dark one
- **THEN** its bar has no ground of its own from side to side, and a fade in the colour of the page, clear at its top and full at the lower edge of the bar, goes down to the bottom of the screen

#### Scenario: The row of categories stays over the fade
- **GIVEN** a review of two cards with its row of categories
- **WHEN** both are passed, up to « Tout est vu »
- **THEN** a fade is behind the row on each card and on the last page, and never over it

#### Scenario: The bar is at its place before the tabs are gone
- **GIVEN** a screen whose bottom inset still counts the tab bar
- **WHEN** a fiche is opened
- **THEN** its bar is right above the home indicator at once, and does not move when the inset changes

#### Scenario: The end of the page is above the bar
- **GIVEN** an event whose text is longer than the screen
- **WHEN** it is scrolled to its end
- **THEN** « Pas pour moi » is whole above the bar

#### Scenario: Large texts end the page with the buttons
- **GIVEN** the review on a card
- **WHEN** it is shown at an accessibility text size
- **THEN** « Corriger » and « Bien rangé » are after the card, in the scroll, and no fade is shown

### Requirement: A floating control is in the glass of iOS, or on a plain surface
The controls that float SHALL be drawn in the glass of iOS where it exists, in the theme of the app even when it is not that of the iPhone, and on the surface colour of the theme with a thin edge where it does not. The one main action of a bar SHALL be filled with ink. Each SHALL be at least 44 points high and answer the finger, with reduced motion too (ADR-0057).

#### Scenario: Glass where iOS has it
- **GIVEN** an iOS that has the glass, and the dark theme chosen in the app on an iPhone in light
- **WHEN** the review shows a card
- **THEN** « Corriger » is on dark glass, and « Bien rangé » filled with the action colour

#### Scenario: A plain surface without the glass
- **GIVEN** an iOS without the glass
- **WHEN** the review shows a card
- **THEN** « Corriger » is on the surface colour with an edge, and its text is readable in both themes

#### Scenario: A press is seen with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** « Corriger » is held
- **THEN** its text and its icon are paler until it is let go, and it does not change size

### Requirement: A message stands right above what floats
The message of an action SHALL be right above the tab bar where the tabs are, and right above the floating bar where they are not, without a gap left for the tabs (RG-134, RG-137).

#### Scenario: The message on an event is above its bar
- **GIVEN** an event with neighbours
- **WHEN** « Garder » is touched
- **THEN** its message is right above the bar, with no room kept for the tabs

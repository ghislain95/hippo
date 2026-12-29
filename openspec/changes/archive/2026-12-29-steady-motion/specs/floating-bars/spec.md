# Delta

## MODIFIED Requirements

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

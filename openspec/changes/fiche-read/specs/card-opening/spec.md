# Spec Delta

## MODIFIED Requirements

### Requirement: A screen goes back into its own card or into none
Closed by the back button, from the left edge or by a pull, a screen SHALL go back into the card it was opened from while that card shows the same thing, and MUST NOT go into the card of another. When its card has gone, as that of an item to read once opened, it SHALL close to the middle of the screen, over a page already up to date. While a card grows, the page it is on SHALL keep what it shows, and take what changed once the screen covers it, or 1.5 s later at the latest (RG-75, RG-100, RG-101, RG-151).

#### Scenario: The card of an item read further takes its fiche back
- **GIVEN** « Reprendre la lecture » on an item at 20 %
- **WHEN** it is opened, read to 40 %, then closed
- **THEN** the fiche went back into the same card, which says 40 %

#### Scenario: A fiche never goes back into the card of another item
- **GIVEN** two items in progress, and two forgotten ones
- **WHEN** the card of « Reprendre la lecture » is opened and read to its end, then that of « Remonté à la surface » is opened, each closed
- **THEN** each block shows another item, on a card that no fiche went back into

#### Scenario: Aujourd'hui is up to date before the fiche closes
- **GIVEN** three items to read
- **WHEN** the first card of « À lire » is touched, and its fiche covers the page
- **THEN** under it, « À lire » shows the two others and « Reprendre la lecture » is absent; scrolled to 20 %, « Reprendre la lecture » shows it before the fiche is closed, and closing the fiche moves nothing on the page either way

#### Scenario: The page keeps still while a card grows
- **GIVEN** three items to read and none in progress
- **WHEN** the first card of « À lire » is touched, and its fiche is not over the page yet
- **THEN** Aujourd'hui still shows the three cards at their places, without « Reprendre la lecture »; it is up to date once the fiche covers it, and 1.5 s after the touch even if iOS tells nothing

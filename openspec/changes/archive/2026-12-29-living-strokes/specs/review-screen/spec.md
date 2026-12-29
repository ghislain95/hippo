# Delta

## MODIFIED Requirements

### Requirement: The pile steps aside to let a card go under it
As a card is put off, the pile SHALL step aside to the right, smaller, its first four cards seen one behind the other, each with an edge in the colour of its category; the card SHALL be drawn out on the left, whole and marked « Remise à plus tard », then go in under the others, which move up by one place, and the pile SHALL come back to its place: in about eight tenths of a second, and in about two thirds of it when another card was put off less than four seconds before. « Précédente » SHALL play it the other way round, in about six tenths of a second. The buttons SHALL answer from the start, whatever moves; the cards take no finger until the pile is back. Whatever stops the movement, the cards SHALL end at their place (RG-148, ADR-0051).

#### Scenario: The card is drawn out, then goes under the others
- **GIVEN** a review of five items, with the real engine of the movements
- **WHEN** « Plus tard » is pressed
- **THEN** the first card is over the others and on the left of the pile half-way, under them at the end, the second is in front at its full size and place, and nothing is left drawn of the first one

#### Scenario: A pile of two exchanges its cards
- **GIVEN** a review of two items
- **WHEN** « Plus tard » is pressed
- **THEN** at the end the second card is in front, and the first one behind it, at the place of the next card

#### Scenario: The buttons answer while the pile moves
- **GIVEN** a card just put off, the pile being aside
- **WHEN** « Bien rangé » is pressed
- **THEN** the card in front is passed at once, « 2 sur 5 », and every card ends at its place

#### Scenario: A second card put off soon after goes faster
- **GIVEN** a card put off, and the pile back at its place
- **WHEN** another card is put off two seconds later, then another one five seconds after that
- **THEN** the second movement is shorter than the first, and the third as long as the first

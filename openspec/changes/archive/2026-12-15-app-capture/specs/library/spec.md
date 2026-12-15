# Spec Delta

## ADDED Requirements

### Requirement: The library shows the captures to send above its cards
While captures wait to be sent, the library SHALL show the « À envoyer » block (`capture-screen`) above its cards, only without search nor filter; a capture to send MUST NOT be in a result nor in a count (RG-06, RG-96).

#### Scenario: The block is above the cards
- **GIVEN** a copy with two items and a link captured without network
- **WHEN** the library is shown
- **THEN** « À envoyer · 1 » is visible above the two cards

#### Scenario: A search hides the block and does not find the capture
- **GIVEN** a note `levain` captured without network
- **WHEN** `levain` is searched
- **THEN** « À envoyer » is not visible and no result is listed

#### Scenario: A filter hides the block
- **GIVEN** a link captured without network
- **WHEN** the filter « À lire » is chosen
- **THEN** « À envoyer » is not visible

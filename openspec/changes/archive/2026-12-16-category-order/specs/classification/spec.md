## ADDED Requirements

### Requirement: The order of the user is not given to the AI
The référentiel SHALL keep its own order, the creation order among the categories of one parent, whatever their positions, and MUST NOT hold a position. A category created from a proposal SHALL have no position, so that it comes last among siblings the user arranged (RG-52, RG-53, RG-56, RG-132).

#### Scenario: An arrangement without a move changes nothing the AI receives
- **GIVEN** a user with one `extracted` public item, whose request was read
- **WHEN** the user orders the roots and the categories under « Dev » backwards, then the pass sends the batch
- **THEN** the whole request is, byte for byte, the one of before

#### Scenario: A proposal comes last among arranged siblings
- **GIVEN** the categories under the root « Maison & quotidien » arranged, and a valid response proposing « Jardin » under it
- **WHEN** the batch is applied
- **THEN** « Jardin » is under « Maison & quotidien », `proposed`, with `position` null, and the others keep their positions and their `updated_at`

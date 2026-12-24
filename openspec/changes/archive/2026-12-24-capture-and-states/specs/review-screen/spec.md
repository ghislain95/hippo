# Delta for review-screen

## MODIFIED Requirements

### Requirement: The review screen says when it cannot show a review
Without an answer to `GET /api/review` within 15 seconds, or with `502`, `503` or `504`, the screen SHALL show « Pas de réseau », « La revue se fait avec le serveur. Tes éléments restent lisibles dans la Bibliothèque. » and « Réessayer », which reads the review again; « Terminer » is not offered then. A `401` SHALL show « Accès refusé » with « Réessayer »; any other error SHALL show « Revue indisponible » with its HTTP status and « Réessayer » (RG-73, RG-97, ADR-0018).

#### Scenario: The review offline says so and can be read again
- **GIVEN** a copy with an item analysed since the last review, and a server that does not answer the review
- **WHEN** the review screen is opened, then « Réessayer » is pressed once the server answers
- **THEN** « Pas de réseau » and « La revue se fait avec le serveur. Tes éléments restent lisibles dans la Bibliothèque. » were shown without « Terminer », then the review is shown

#### Scenario: A review without answer within 15 seconds is offline
- **GIVEN** a server that never answers the review
- **WHEN** the review screen has waited 15 seconds
- **THEN** the request is cancelled and « Pas de réseau » is shown

#### Scenario: A refused token is shown on the screen
- **WHEN** the review screen is opened and the server answers the review with `401`
- **THEN** « Accès refusé » is shown with « Réessayer », without « Terminer »

#### Scenario: A server error is shown with its status
- **WHEN** the review screen is opened and the server answers the review with `500`
- **THEN** « Revue indisponible » and « Le serveur a répondu HTTP 500. » are shown with « Réessayer », without « Terminer »

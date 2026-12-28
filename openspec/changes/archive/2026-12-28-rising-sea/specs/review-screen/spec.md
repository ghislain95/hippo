## MODIFIED Requirements

### Requirement: The review screen reads the review from the server, once per opening
Pressing « Faire la revue » SHALL open the review screen in the Aujourd'hui tab, titled « Revue de la nuit ». Each opening SHALL send one `GET /api/review` with the build-time token and request one sync. Opened under the sea (`rising-sea`), the review SHALL be read from the touch on, without waiting for its screen; opened otherwise, once its screen is there. The review shown MUST NOT be read again while the screen stays open, whatever gesture is made and whichever of the cards or the list is shown; a new opening reads it again, and MUST NOT show the former one meanwhile. A review read then not opened SHALL be abandoned, and nothing of it kept (RG-70, RG-71, ADR-0018).

#### Scenario: Pressing the block opens the review and reads it
- **GIVEN** a copy with an item analysed since the last review, and a server that answers the review with that item
- **WHEN** « Faire la revue » is pressed
- **THEN** the review screen is shown in the Aujourd'hui tab with « Revue de la nuit », the server received one `GET /api/review` with the bearer token, and one sync was requested

#### Scenario: The review is read while the sea rises
- **GIVEN** a server that has not answered yet
- **WHEN** « Faire la revue » is pressed
- **THEN** the server has received one `GET /api/review` while Aujourd'hui is still the screen shown, and none more once the review is open and answered

#### Scenario: A gesture does not read the review again
- **GIVEN** the review screen showing the proposed category Kubernetes
- **WHEN** « Accepter » is pressed on it, the server answers `200`, and the sync after it is applied
- **THEN** the server received one `GET /api/review` in all

#### Scenario: Coming back from an item keeps the review as shown
- **GIVEN** the proposed category Kubernetes accepted in the review, and the list of the review shown
- **WHEN** an item is opened, then the user goes back
- **THEN** the list shows the same items, « ✓ Acceptée » on Kubernetes, and the server received one `GET /api/review` in all

#### Scenario: Opening the review again reads it again
- **GIVEN** the review screen opened, then left by going back to Aujourd'hui
- **WHEN** « Faire la revue » is pressed again
- **THEN** the server received a second `GET /api/review`

#### Scenario: A review read but not opened is not kept
- **GIVEN** « Faire la revue » pressed, the server having answered, and another screen brought by a link before the sea covers
- **WHEN** the user comes back to Aujourd'hui and presses « Faire la revue » again
- **THEN** the server received a second `GET /api/review`, and the review shows its answer, never the first one

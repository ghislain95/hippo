## MODIFIED Requirements

### Requirement: The blocks under the scene enter once
The title of the edition, its sections, « Reprendre la lecture », the title of « À lire » then its pile, and the item that comes back up, when laid out below the visible area at the opening, SHALL enter the first time a scroll of the user reaches them, as `app-motion` says (« What is further down enters once, when it first comes into view »); the scene and its text SHALL be there at once (ADR-0051).

#### Scenario: « À lire » enters when the scroll reaches it
- **GIVEN** a long edition, with « À lire » below the visible area
- **WHEN** the user scrolls to « À lire », away, then back
- **THEN** its title with « Tout voir », then its pile with its buttons, entered once, the first time the scroll reached it, and the sentence of the scene was visible from the first drawing

#### Scenario: The return to the top hides nothing
- **GIVEN** a long edition whose end was reached by the scroll
- **WHEN** « J'ai terminé » is touched
- **THEN** every block of the screen is fully visible

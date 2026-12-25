# Delta for today-scene

## MODIFIED Requirements

### Requirement: The blocks under the scene enter once
The title of the edition, its sections, « Reprendre la lecture », the title of « À lire » then each of its cards, and the item that comes back up, when laid out below the visible area at the opening, SHALL enter the first time a scroll of the user reaches them, as `app-motion` says (« What is further down enters once, when it first comes into view »); the scene and its text SHALL be there at once (ADR-0051).

#### Scenario: « À lire » enters when the scroll reaches it
- **GIVEN** a long edition, with « À lire » below the visible area
- **WHEN** the user scrolls to « À lire », away, then back
- **THEN** its title with « Tout voir », then each of its cards with its buttons, entered once, the first time the scroll reached it, and the sentence of the scene was visible from the first drawing

#### Scenario: The return to the top hides nothing
- **GIVEN** a long edition whose end was reached by the scroll
- **WHEN** « J'ai terminé » is touched
- **THEN** every block of the screen is fully visible

### Requirement: What lived in Aujourd'hui is still there
No change of Aujourd'hui SHALL take away what lives in it: the mascot in the pose of the hour, that blinks, dives and leans with the scroll, answers the finger, leaves bubbles, and hops at « J'ai terminé »; three waves, each at its pace; the sun, the moon, the stars, the light on the water; the strip of water and its ink line; the blocks that enter once; the ink thread and the mascot at its tip. What moves by itself while no finger is on the screen SHALL be the scene alone, and rest with it.

#### Scenario: Nothing that lived has left Aujourd'hui
- **GIVEN** an edition to read, items to read, at 09:00 then at 23:00
- **WHEN** Aujourd'hui is shown, its mascot touched, the page scrolled past its scene to its end and back, and « J'ai terminé » is touched
- **THEN** the pose, the blink, the answer and its bubbles, the dive and its lean, the hop, the three waves, the sun then the moon and its stars, the glitter, the strip with its line, the thread and its swimmer, and the entrance of the blocks were each seen

#### Scenario: Nothing more moves by itself
- **GIVEN** Aujourd'hui shown with all its blocks, its entrances over
- **WHEN** no finger touches it for a minute
- **THEN** the views that move are those of the scene, as many as before this change, then none

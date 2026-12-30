# Spec delta: item-fiche

## MODIFIED Requirements

### Requirement: An image item shows its image, loaded on demand
An image item SHALL show its image on top, loaded from `/api/assets/{asset_id}` with the build's token and kept by the system's cache; not loaded, it SHALL say « Image disponible avec le réseau » in the place of the image, a square at most, so that an image no taller than wide comes back without moving the text; pressed, it SHALL show full screen, growing from its place on the fiche. There, a pinch SHALL enlarge it, a double tap SHALL enlarge it where it is touched then give it back its size, and a pull down, a button « Fermer » or the escape gesture of VoiceOver SHALL close it, the image going back to its place. With reduced motion it SHALL fade instead of growing (RG-45, RG-76, RG-90, ADR-0016, ADR-0018).

#### Scenario: The image is asked with the token
- **GIVEN** an image item with the asset A1
- **WHEN** its fiche is opened
- **THEN** its image is asked at `<server>/api/assets/A1` with the header `Authorization: Bearer <token>`

#### Scenario: An image that does not load says so
- **GIVEN** an image item whose image fails to load
- **WHEN** its fiche is opened
- **THEN** « Image disponible avec le réseau » is visible

#### Scenario: Pressing the image shows it full screen
- **WHEN** the image of an image item is pressed
- **THEN** it is shown full screen, and closing it shows the fiche again

#### Scenario: A pull down closes the image
- **GIVEN** an image shown full screen, at its size
- **WHEN** it is pulled down and let go
- **THEN** it goes back to its place, and the fiche is there

#### Scenario: A double tap enlarges the image where it is touched
- **GIVEN** a long screenshot shown full screen
- **WHEN** it is touched twice
- **THEN** it is as wide as the screen at least, and two more touches give it back its size

#### Scenario: The image fades with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the image is pressed, then closed
- **THEN** it comes and leaves without growing

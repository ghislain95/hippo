## MODIFIED Requirements

### Requirement: The app shows the cover where the item already stands
A card of Aujourd'hui and a row of the Bibliothèque SHALL show the cover of their item as a thumbnail, and a card of the review SHALL show it on top, twice as wide as tall, all three at the standard text sizes only; the fiche of a link SHALL show it on top, in a frame never taller than 16:9. It SHALL be asked at `/api/assets/{id}` with the build's token and kept by the system's cache. Without a cover, each SHALL be as before (RG-147, ADR-0018). A cover that a sync brings to a fiche already open SHALL wait for its next opening, so that the text being read never moves; while the item has no fiche to read, it SHALL show at once (RG-76).

#### Scenario: A card shows the cover of its item
- **GIVEN** a link to read with the cover C1
- **WHEN** Aujourd'hui is shown
- **THEN** its card shows the image `<server>/api/assets/C1`, asked with `Authorization: Bearer <token>`, and its category as before

#### Scenario: A row shows the cover of its item
- **GIVEN** a link of Dev with the cover C1
- **WHEN** its row is shown
- **THEN** it shows that image at its right, and the icon of Dev at its left as before

#### Scenario: The fiche of a link shows its cover on top
- **GIVEN** a link with a cover of 450 × 800
- **WHEN** its fiche is opened
- **THEN** the image is above the title, in a 16:9 frame

#### Scenario: An item without cover is shown as before
- **GIVEN** a link without cover, and one copied before the update, without the member
- **WHEN** their cards, rows and fiches are shown
- **THEN** none has a place for an image, and no image is asked

#### Scenario: Thumbnails leave their room to the largest texts
- **GIVEN** a link with a cover
- **WHEN** its card and its row are shown at an accessibility text size
- **THEN** neither shows the thumbnail, and its fiche shows the cover

#### Scenario: A cover that comes during the reading waits for the next opening
- **GIVEN** the fiche of a link without cover, open and scrolled
- **WHEN** a sync brings its cover, then the fiche is closed and opened again
- **THEN** the open fiche shows no cover, and the next opening shows it on top

#### Scenario: A cover that comes before there is a fiche shows at once
- **GIVEN** the open screen of a link just captured, without cover nor fiche
- **WHEN** a sync brings its cover, then another its fiche
- **THEN** the cover is shown after the first, and still after the second

#### Scenario: A card of the review shows the cover on top
- **GIVEN** a review answering a link with the cover C1, then a link without cover
- **WHEN** the card of each is shown, then the first again at an accessibility text size
- **THEN** the first shows the image `<server>/api/assets/C1` above its title, hidden from VoiceOver, the second has no place for an image, and at the accessibility size the first has none either

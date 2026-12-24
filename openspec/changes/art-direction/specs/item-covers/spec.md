# Delta for item-covers

## REMOVED Requirements

### Requirement: The app shows the cover where the item already stands
**Reason**: an item without cover is no longer shown « as before »: its ink pattern takes the place.
**Migration**: replaced by « The app shows the cover, or the pattern of the item, in one place », which keeps every other scenario.

## ADDED Requirements

### Requirement: The app shows the cover, or the pattern of the item, in one place
A card of Aujourd'hui and a row of the Bibliothèque SHALL show the cover of their item as a thumbnail, and a card of the review SHALL show it on top, twice as wide as tall, all three at the standard text sizes only; the fiche of a link SHALL show it on top, in a frame never taller than 16:9, ended by the ink line. It SHALL be asked at `/api/assets/{id}` with the build's token and kept by the system's cache. Without a cover, the card and the row SHALL show in the same place the ink pattern of the item (`ink-drawings`) on the colour of its main category, or on the theme's teal without one, with the icon of its kind, and no image SHALL be asked; the card of the review and the fiche of a link or of a note SHALL show the same in a lower band, the fiche of a captured image keeping its own image on top as before (RG-147, RG-59, ADR-0018). A cover that a sync brings to a fiche already open SHALL wait for its next opening, so that the text being read never moves; while the item has no fiche to read, it SHALL show at once (RG-76).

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
- **THEN** the image is above the title, in a 16:9 frame ended by the ink line

#### Scenario: An item without cover shows its ink pattern
- **GIVEN** a link of Dev without cover, one copied before the update, without the member, a note of Dev, and a private link of Dev without cover
- **WHEN** their cards, rows and fiches are shown
- **THEN** each shows, where a cover would be, its pattern on the colour of Dev with the icon of its kind, on the fiche in a band lower than 16:9 ended by the ink line, and no image is asked

#### Scenario: An item without category shows its pattern on teal
- **GIVEN** a link without cover nor category
- **WHEN** its card is shown
- **THEN** its pattern is on the theme's teal, readable under the icon

#### Scenario: A captured image keeps its own image on its fiche
- **GIVEN** a captured image of Dev
- **WHEN** its row, then its fiche are shown
- **THEN** the row shows its pattern with the icon of an image, and the fiche shows the image itself and no pattern

#### Scenario: Thumbnails leave their room to the largest texts
- **GIVEN** a link with a cover, and one without
- **WHEN** their cards and rows are shown at an accessibility text size
- **THEN** none shows a thumbnail nor a pattern, and their fiches show the cover and the pattern

#### Scenario: A cover that comes during the reading waits for the next opening
- **GIVEN** the fiche of a link without cover, open and scrolled
- **WHEN** a sync brings its cover, then the fiche is closed and opened again
- **THEN** the open fiche keeps its pattern in the same band, and the next opening shows the cover on top

#### Scenario: A cover that comes before there is a fiche shows at once
- **GIVEN** the open screen of a link just captured, without cover nor fiche
- **WHEN** a sync brings its cover, then another its fiche
- **THEN** the cover is shown after the first, and still after the second

#### Scenario: A card of the review shows the cover on top
- **GIVEN** a review answering a link with the cover C1, then a link without cover
- **WHEN** the card of each is shown, then both again at an accessibility text size
- **THEN** the first shows the image `<server>/api/assets/C1` above its title, hidden from VoiceOver, the second its pattern in a band half as tall, and at the accessibility size neither has a place for an image

## MODIFIED Requirements

### Requirement: A cover that is not loaded says nothing
A cover that does not load SHALL leave in its place, at the same size, the ink pattern of the item with the icon of its kind, without a message, and be asked again after the next sync that succeeds, whatever the failure came from. A cover and a pattern SHALL be hidden from VoiceOver, and the labels of cards and rows SHALL not change (RG-147, RG-97).

#### Scenario: Offline, a cover never seen leaves an icon
- **GIVEN** the app offline and a link whose image does not load
- **WHEN** its card, its row and its fiche are shown
- **THEN** each shows the icon of a link over its pattern, in the place and at the size of the image, and « Image disponible avec le réseau » nowhere

#### Scenario: A cover is asked again once the network is back
- **GIVEN** a card whose cover did not load offline
- **WHEN** a sync succeeds
- **THEN** its image is asked again

#### Scenario: A cover that failed while the app was not offline is asked again
- **GIVEN** an app up to date, and a card whose cover did not load
- **WHEN** the next sync succeeds
- **THEN** its image is asked again

#### Scenario: VoiceOver reads a card as before
- **GIVEN** the same link with and without cover
- **WHEN** its card and its row are shown
- **THEN** their labels are the same, and neither the image nor the pattern is an accessibility element

# item-covers

## ADDED Requirements

### Requirement: The cover of a shared preview is a small copy of it
A link that holds a shared preview SHALL have as cover a copy Hippo makes of it, as for a captured image: within the same bounds, without asking anything of a site nor of an AI, and never sent to one. It SHALL be made as soon as the preview is there and the item is no longer `queued`, even though the extraction had settled that the link has no cover. A failure of the NAS SHALL leave it to the night, three tries at most, among the captured images. A copy that cannot be used SHALL leave the item without cover, its picture in its fiche unchanged (RG-147, RG-154, RG-12).

#### Scenario: A post gets its cover from its preview
- **GIVEN** a post of Reddit `extracted`, settled without cover, and one still `queued`
- **WHEN** a preview of 1024 × 1024 is sent for each, and the second is extracted
- **THEN** each has a cover of 800 × 800, a JPEG under 300 KiB, its preview is served byte for byte, and no site was asked

#### Scenario: A stop leaves the cover of a preview to the night
- **GIVEN** a preview kept, and a backend stopped during the copy
- **WHEN** it starts again and the next night comes
- **THEN** the item has its cover, and Reddit was asked nothing

#### Scenario: The cover of a preview never goes to the AI
- **GIVEN** a public post of Reddit with a preview of 1024 × 1024 and its cover
- **WHEN** the night analysis runs
- **THEN** its request holds one image, of 1024 × 1024, and neither the bytes nor the id of the cover

## MODIFIED Requirements

### Requirement: The page of a post of Reddit is never asked for a cover
Neither the extraction nor the night SHALL ask Reddit for the cover of a post, nor follow a link to one: without a shared preview the item has none, and shows its pattern (RG-147, RG-154).

#### Scenario: A night asks nothing of Reddit
- **GIVEN** posts of Reddit extracted before the update, and one by a short address whose requests met a network outage until it fell back
- **WHEN** a night passes
- **THEN** nothing was asked of Reddit, and `cover` is null for each

#### Scenario: A night stops before a post
- **GIVEN** a link of before the update that redirects to a post of Reddit
- **WHEN** a night passes
- **THEN** the link was asked and the post was not, and `cover` is null

### Requirement: The app shows the cover, or the pattern of the item, in one place
A card of Aujourd'hui SHALL show the cover of its item, behind its title on a large one (`today`) and as a thumbnail on the others, a row of the Bibliothèque SHALL show it as a thumbnail, and a card of the review SHALL show it on top, twice as wide as tall, all three at the standard text sizes only; the fiche of a link SHALL show it on top, in a frame never taller than 16:9, ended by the ink line. It SHALL be asked at `/api/assets/{id}` with the build's token and kept by the system's cache. Without a cover, the card and the row SHALL show in the same place the ink pattern of the item (`ink-drawings`) on the colour of its main category, or on the theme's teal without one, with the icon of its kind, and no image SHALL be asked; the card of the review and the fiche of a link or of a note SHALL show the same in a lower band, the fiche of a captured image, or of a link that holds a shared preview (`item-fiche`), showing that image itself on top, once, and never its cover (RG-147, RG-154, RG-59, ADR-0018). A cover that a sync brings to a fiche already open SHALL wait for its next opening, so that the text being read never moves; while the item has no fiche to read, it SHALL show at once (RG-76).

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
- **GIVEN** a captured image of Dev with the cover C1, and another without cover
- **WHEN** their rows, then their fiches are shown
- **THEN** the first row shows C1 and the second its pattern with the icon of an image, and each fiche shows the captured image itself, once, with neither cover nor pattern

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

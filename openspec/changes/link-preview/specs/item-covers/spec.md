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

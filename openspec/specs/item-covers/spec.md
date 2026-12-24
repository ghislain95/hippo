# item-covers Specification

## Purpose
Describes the cover of a link: the image its page announces, or the one Instagram and YouTube give, taken once after the extraction without delaying it and without AI, kept as a small copy, looked for again at night for the links already there and after an outage, served to its owner only, deleted and saved with its item, never sent to an AI (RG-12, RG-23, RG-27, RG-63, RG-147, ADR-0054); and how the app shows it on the cards, the rows and the fiche, or what stands there without it.

Terms used below: a **cover** is the reduced copy kept for a link, apart from the captured images (`image-assets`); the **night** is the catch-up of the covers, at 2:15 in Paris. The scenarios of the server run on a real SQLite database with every migration applied and pages served by the tests; those of the app run in jest on a real SQLite copy.

## Requirements

### Requirement: The cover of a link is the image its page gives
A link whose page answers with a success status SHALL have as cover the image that page declares: `og:image`, else `twitter:image`, resolved against the final address of the page and asked in https. For an Instagram reel or post it SHALL be the cover its page gives, for a YouTube video the largest thumbnail its page gives. An address that leads to the page itself SHALL count as none. A PDF, a note, an image and a link-only item SHALL have none (RG-147, RG-23, RG-104, RG-125).

#### Scenario: The preview image of a page becomes the cover
- **GIVEN** a page that declares an `og:image` and a `twitter:image`
- **WHEN** its link has been extracted
- **THEN** the item has a cover made from the `og:image`, and the other image was never asked

#### Scenario: The Twitter image serves without og:image
- **GIVEN** a page that declares a `twitter:image` only
- **WHEN** its link has been extracted
- **THEN** the item has a cover made from it

#### Scenario: A relative image address follows the final page
- **GIVEN** a link that redirects to another page, whose `og:image` is `/img/cover.jpg`
- **WHEN** it has been extracted
- **THEN** the image was asked to the site of the final page

#### Scenario: A page without main text still gives its cover
- **GIVEN** a page of a paywall, with an `og:image` and no main text
- **WHEN** its link has been extracted
- **THEN** the item is a `fallback` with a cover

#### Scenario: A reel has the cover its page gives
- **GIVEN** a public reel whose embed page gives a caption, a video and a cover
- **WHEN** its link has been extracted
- **THEN** the item has a cover made from it, and the video was never asked

#### Scenario: A video has its largest thumbnail
- **GIVEN** a YouTube video whose page lists five thumbnails
- **WHEN** its link has been extracted
- **THEN** the item has a cover made from the largest, and no other was asked

#### Scenario: What has no page image asks for none
- **GIVEN** a note, a captured image, a PDF, a link-only item, a page without image and a page that answers `404` with an `og:image`
- **WHEN** they have been extracted
- **THEN** each has `cover` null, and no image was asked

#### Scenario: A page that names itself as its image is asked once
- **GIVEN** pages whose `og:image` is `#`, `?` and their own address
- **WHEN** their links have been extracted
- **THEN** each has `cover` null, and its page was asked once

### Requirement: A cover never delays nor fails an extraction
The cover SHALL be asked once the item is `extracted`, and SHALL change nothing else of it. A cover that does not come SHALL leave the item without cover and never be asked again. Only a stop of the backend, an outage of the network and a refusal of Instagram SHALL leave the link to the night, three tries in all; an article kept from an edition, which the night never asks, SHALL then have no cover for good (RG-147, RG-20, RG-125).

#### Scenario: The item is extracted before its cover comes
- **GIVEN** a page whose image does not answer yet
- **WHEN** its link is captured
- **THEN** the item is `extracted` with its title and content while the image is awaited

#### Scenario: A cover that does not come is not asked again
- **GIVEN** links whose images answer `404`, answer too late, and refuse the connection
- **WHEN** they have been extracted, then a night passes
- **THEN** each is `extracted` with its content and `cover` null, and each image was asked once

#### Scenario: A stop during a cover leaves the link to the night
- **GIVEN** a link `extracted` whose image is being downloaded
- **WHEN** the backend stops, starts again, and the next night comes
- **THEN** no file was left by the stop, and the item has its cover after that night

#### Scenario: A kept article has one look for its cover
- **GIVEN** two articles kept from an edition: the network fails while the image of one is asked, the backend stops while the image of the other is downloaded
- **WHEN** the backend runs again with the network, and a night passes
- **THEN** both are `extracted` with `cover` null, and the night asked neither their pages nor their images

### Requirement: The address of an image follows the network policy
An image SHALL be asked under the address policy of a page: no local nor private address, redirects included, ten redirects at most and in https. It SHALL have 5 seconds and 8 MiB at most, and its request SHALL say nothing of the user, the item nor the page (RG-147, RG-27, RG-92).

#### Scenario: An image on the home network is never asked
- **GIVEN** a page whose `og:image` names an address of the home network, and one whose image redirects to it
- **WHEN** their links have been extracted
- **THEN** that address received nothing, and both items have `cover` null

#### Scenario: An image too heavy is not kept
- **GIVEN** a page whose image is above 8 MiB without saying its size
- **WHEN** its link has been extracted
- **THEN** the download stopped at the bound, `cover` is null, and the temporary folder is empty

#### Scenario: The request of an image says nothing of the user
- **GIVEN** a page that sets a cookie, with an image on another host
- **WHEN** its link has been extracted
- **THEN** the request of the image has no cookie and no `Referer`, and holds neither the address of the page nor an id

### Requirement: One small copy is kept and never the original
Hippo SHALL keep of an image one JPEG copy it made: 800 pixels on its longer side and 300 KiB at most, upright, never enlarged, without metadata. A file it cannot read as an image, or whose copy has a side under 200 pixels, SHALL give no cover (RG-147).

#### Scenario: A large photo is kept as a small copy
- **GIVEN** a page whose image is a 2400 × 1600 JPEG with a camera name and a place in its metadata
- **WHEN** its link has been extracted
- **THEN** the cover is a JPEG of 800 × 533, under 300 KiB, that holds neither, and the images folder holds this file alone

#### Scenario: A small image is not enlarged
- **GIVEN** a page whose image is a 400 × 300 PNG
- **WHEN** its link has been extracted
- **THEN** the cover is a JPEG of 400 × 300

#### Scenario: A useless image is not kept
- **GIVEN** pages whose images measure 1 × 1, 199 × 400 and 1600 × 300, and one of 200 × 200
- **WHEN** their links have been extracted
- **THEN** only the last has a cover, and no file remains of the others

#### Scenario: A file that is not an image is not kept
- **GIVEN** pages whose images are an SVG drawing, an HTML page and a cut JPEG
- **WHEN** their links have been extracted
- **THEN** the three items have `cover` null, and no file remains

### Requirement: An item carries its cover
`Item` and `ItemSummary` SHALL carry `cover`: the id, width and height of the item's cover, or null. An item whose cover has just been kept SHALL be answered by the next incremental sync; the update that brings the covers MUST NOT bring any item again (RG-147, RG-97, ADR-0017, ADR-0035).

#### Scenario: The list and the detail carry the cover
- **GIVEN** a link with a cover of 800 × 533 and a note
- **WHEN** the user lists the items and reads each
- **THEN** the link has the same `cover` in both, with its id, 800 and 533, and the note has `cover` null

#### Scenario: A cover comes with the next sync
- **GIVEN** a link synced before its cover was kept
- **WHEN** the user sends a sync with the last token
- **THEN** the sync answers the item with its `cover`

#### Scenario: The update of the covers brings no item again
- **GIVEN** a database of before the update with links, and a token of its last sync
- **WHEN** the backend starts with the update and the user sends a sync with that token
- **THEN** the sync answers no item

### Requirement: A cover is served to its owner only
`GET /api/assets/{asset_id}` SHALL answer the copy kept to its owner, as `image/jpeg`, with the headers of an image, and to anyone else the `404` of an image, which no cache keeps (RG-147, RG-90, ADR-0018).

#### Scenario: A cover is downloaded
- **GIVEN** a link of the user with a cover
- **WHEN** they request the asset of its id
- **THEN** the answer is `200` with the bytes kept, `Content-Type: image/jpeg`, `X-Content-Type-Options: nosniff` and `Cache-Control: private, max-age=31536000, immutable`

#### Scenario: Another user's cover is not found
- **GIVEN** a cover of another user
- **WHEN** the user requests it, lists, syncs and exports
- **THEN** the request answers `404` with `Cache-Control: no-store`, and no answer holds its id nor its bytes

### Requirement: No cover ever reaches an AI
No request to an AI service SHALL hold the bytes, the id nor the address of a cover, for any item. A private link SHALL have its cover like another; it SHALL go from its site to the NAS and to its owner only (RG-147, RG-12, RG-92).

#### Scenario: No cover in what the AI receives
- **GIVEN** a public web page, a public reel and a private link, each with a cover
- **WHEN** the night analysis runs, then the page is analysed at once
- **THEN** no request to an AI service holds the bytes, the id or the address of a cover kept, and the private link is in none

#### Scenario: A private link has its cover
- **GIVEN** a private link whose page declares an image
- **WHEN** it has been extracted
- **THEN** it has a cover, its owner downloads it, and the AI services received nothing

### Requirement: A cover leaves with its item
Deleting an item SHALL remove its cover and its file. A cover that arrives for an item deleted meanwhile SHALL not be kept (RG-79, RG-147).

#### Scenario: Deleting an item removes its cover
- **GIVEN** a link with a cover
- **WHEN** the user deletes it
- **THEN** the cover answers `404`, and its file is no longer in the images folder

#### Scenario: An item deleted during the download keeps no cover
- **GIVEN** a link whose image is being downloaded
- **WHEN** the user deletes it and the image arrives
- **THEN** no file remains in the images folder, and the next sync answers a tombstone only

### Requirement: Covers are backed up and not exported
A backup SHALL hold the covers with the images. The Markdown export SHALL hold none and name none (RG-98, RG-91, RG-147).

#### Scenario: A backup holds the covers
- **GIVEN** a link with a cover
- **WHEN** a backup runs
- **THEN** its `assets/` holds the file of the cover, byte for byte

#### Scenario: The export holds no cover
- **GIVEN** a link with a cover and an image item
- **WHEN** the user exports
- **THEN** the archive holds the captured image alone, and the file of the link embeds no image

### Requirement: Links already there are looked at once by night
Each night Hippo SHALL look for the cover of at most 20 links never looked at, the newest first, of which at most 5 on Instagram, one at a time and without AI, and take nothing else from their pages. Each link SHALL be looked at once ever; one that fails on the network or that Instagram refuses SHALL go behind the others, three tries at most. A refusal SHALL end the turn of Instagram for the night; the login page is one for a reel or a post only, and leaves another link of Instagram without cover for good. Instagram SHALL be asked nothing while a reel or a post waits for its extraction or for the batch. Link-only items, kept news and deleted items SHALL never be looked at (RG-147, RG-63, RG-125).

#### Scenario: A night looks at the twenty newest links
- **GIVEN** 25 links extracted before the update, whose pages declare an image
- **WHEN** a night passes, then another
- **THEN** the 20 newest have a cover after the first, all 25 after the second, and each page was asked once

#### Scenario: A link without image is not looked at again
- **GIVEN** links of before the update whose pages have no image, answer `404` and answer a PDF
- **WHEN** two nights pass
- **THEN** each page was asked once, `cover` is null, and the PDF was not downloaded

#### Scenario: Only the cover of a link changes
- **GIVEN** an analysed link of before the update, read and annotated, whose page has another title and text today
- **WHEN** a night passes
- **THEN** it has a cover, and its title, content, fiche, status, dates of capture and analysis, reading state and annotations are the same

#### Scenario: At most five Instagram links a night
- **GIVEN** 8 reels and 3 pages of before the update, the reels the newest
- **WHEN** a night passes
- **THEN** 5 reels and the 3 pages were asked

#### Scenario: A refusal of Instagram ends its turn for the night
- **GIVEN** 3 reels and a page of before the update, and an Instagram that answers `429`
- **WHEN** a night passes, and Instagram answers again the next one
- **THEN** the first night asked Instagram once and gave the page its cover, and the next gives the 3 reels theirs

#### Scenario: A profile behind the login page does not end the turn of the reels
- **GIVEN** 3 reels of before the update and 2 newer Instagram profiles, whose pages send to the login page
- **WHEN** a night passes, then another
- **THEN** the 3 reels have their covers after the first, and each profile was asked once and has `cover` null

#### Scenario: The reels that wait for their analysis go before the covers of Instagram
- **GIVEN** 2 reels and a page of before the update, and a new reel, of this user or another, that waits for its extraction or for the batch
- **WHEN** a night passes, then another once the batch has taken the new reel
- **THEN** the first night gave the page its cover and asked Instagram nothing, and the next gives the 2 reels theirs

#### Scenario: An outage of the network ends the night
- **GIVEN** 5 links of before the update and a NAS without network
- **WHEN** a night passes, then another with the network
- **THEN** the first night tried 3 links and changed no item, and the next gives the 5 their covers

#### Scenario: A link that never answers does not hold back the others
- **GIVEN** 22 links of before the update, the newest failing on the network every night
- **WHEN** four nights pass
- **THEN** the 21 others have their covers, and the newest was tried on three nights only

#### Scenario: What must not be looked at is not
- **GIVEN** of before the update: a link-only item, a kept news item, a deleted link, a note, an image; and a link still `queued`
- **WHEN** a night passes
- **THEN** none of their addresses was asked for a cover

#### Scenario: A new capture goes before the links already there
- **GIVEN** a night looking at links of before the update
- **WHEN** a link is captured
- **THEN** it is extracted before the next link already there is asked

### Requirement: Covers keep content out of the logs
No log line SHALL hold the address or the host of an image or of its page, a title, nor the path of a file: an item id, an outcome, a reason, a status and a duration only (RG-147, RG-27, ADR-0027).

#### Scenario: Cover logs hold no content
- **GIVEN** links whose covers are kept, missing, too heavy, refused and unreadable, their addresses holding a marker
- **WHEN** they have been extracted and a night has passed
- **THEN** no log line holds the marker, a host nor a title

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

### Requirement: The app shows the cover, or the pattern of the item, in one place
A card of Aujourd'hui SHALL show the cover of its item, behind its title on a large one (`today`) and as a thumbnail on the others, a row of the Bibliothèque SHALL show it as a thumbnail, and a card of the review SHALL show it on top, twice as wide as tall, all three at the standard text sizes only; the fiche of a link SHALL show it on top, in a frame never taller than 16:9, ended by the ink line. It SHALL be asked at `/api/assets/{id}` with the build's token and kept by the system's cache. Without a cover, the card and the row SHALL show in the same place the ink pattern of the item (`ink-drawings`) on the colour of its main category, or on the theme's teal without one, with the icon of its kind, and no image SHALL be asked; the card of the review and the fiche of a link or of a note SHALL show the same in a lower band, the fiche of a captured image keeping its own image on top as before (RG-147, RG-59, ADR-0018). A cover that a sync brings to a fiche already open SHALL wait for its next opening, so that the text being read never moves; while the item has no fiche to read, it SHALL show at once (RG-76).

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

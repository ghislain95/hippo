# Delta: reel-screen

## MODIFIED Requirements

### Requirement: A screen reading leaves nothing behind
Neither the video, the cover, the pictures nor the sheets that a screen reading downloads or draws SHALL stay on the NAS after the step, whatever its end; the reading SHALL store no image and SHALL NOT change the cover of the item (`item-covers`), and a backend that stops meanwhile SHALL write no outcome on the item (RG-79, RG-98, RG-107, RG-147).

#### Scenario: No file remains after a screen reading
- **GIVEN** reels whose screens end as `read`, `cover`, `unreadable` and `unavailable`, one of them with its cover kept at its extraction
- **WHEN** they have been analysed
- **THEN** the temporary folder is empty, the images folder holds that cover alone, unchanged, and a backup holds no video nor other picture

#### Scenario: A stop during the reading leaves the reel in the queue
- **GIVEN** a nightly pass waiting for the reading
- **WHEN** the backend stops
- **THEN** it stops within its usual time, the item is still `extracted` without screen outcome, and the highest cost of the reading stays in the month's spend

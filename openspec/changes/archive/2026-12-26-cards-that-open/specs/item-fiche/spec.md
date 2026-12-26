# Delta for item-fiche

## MODIFIED Requirements

### Requirement: The cover of a fiche fills the width and follows the scroll
The cover of a fiche SHALL be as wide as the screen, right under the native bar. Pulled down at the top, it SHALL grow from its lower edge to fill the space opened, and come back with the finger; scrolled, its image SHALL leave slower than the text, inside its frame. The place of the text below it MUST NOT depend on any of this. It SHALL stay still with reduced motion, and MUST NOT grow in a fiche that grew from a card (`card-opening`), where pulling down closes the fiche. Without a cover, the pattern of the item SHALL do the same (`item-covers`); the fiche of a captured image has neither: it shows the image itself, which does not follow the scroll (RG-76, RG-147, ADR-0051).

#### Scenario: The cover grows when the fiche is pulled
- **GIVEN** the fiche of a link with a cover drawn 200 points high
- **WHEN** it is pulled 50 points below its rest
- **THEN** the cover is drawn 250 points high from the same lower edge, and the header keeps its place in the content

#### Scenario: The cover leaves slower than the text
- **GIVEN** the same fiche
- **WHEN** it is scrolled by 100 points
- **THEN** the image moved less than the header, and nothing is drawn outside its frame

#### Scenario: The cover stays still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the fiche is pulled, then scrolled
- **THEN** the cover keeps its size, and moves with the text

#### Scenario: A fiche opened from a card of the review does not stretch its cover
- **GIVEN** a link with a cover, opened from a card of the review
- **WHEN** it is pulled down
- **THEN** its cover keeps its size

#### Scenario: A fiche opened from « Reprendre la lecture » does not stretch its cover
- **GIVEN** a link in progress with a cover, opened from « Reprendre la lecture »
- **WHEN** it is pulled down
- **THEN** its cover keeps its size, and the bar of the review is not shown

#### Scenario: The cover still stretches in a fiche opened by a push
- **GIVEN** a link to read with a cover, on a card of « À lire » and on a row of a list
- **WHEN** it is opened from the card, from « Ouvrir » of its menu, then from the row, and pulled down each time
- **THEN** its cover keeps its size the first time, and grows the two others

### Requirement: The titles of a fiche rise at its first reading
In a fiche that arrives (« The first screen of a fiche arrives once »), the title of the item SHALL rise from behind its line with its header, and the title of each section further down SHALL rise as its section enters, once each. Where the first screen does not arrive, a fiche opened from the review included, its titles SHALL be at their place at once. In a fiche already read, or opened again, every title SHALL be at its place and every stroke whole, at once; where nothing was read when the item was opened, the scroll SHALL draw the strokes, whatever the opening. A title SHALL stay what the « Sommaire » and VoiceOver go to, and the one of the item SHALL still be copied by a long press (RG-76, RG-149, ADR-0051).

#### Scenario: The titles of a fiche rise at its first reading
- **GIVEN** a `tech_article` fiche never read, longer than the screen
- **WHEN** it is opened, then scrolled to its end by the user
- **THEN** the title of the item rose with its header, then the one of each section once, as it came into view

#### Scenario: The titles of a fiche already read are simply there
- **GIVEN** a fiche read up to 40 %, another one « Lu », and one never read, opened from a card of the review
- **WHEN** each is opened
- **THEN** no title of its first screen rises; in the first two no title further down does either and every stroke is whole, in the third the scroll draws the strokes

#### Scenario: The « Sommaire » finds titles at their place
- **GIVEN** a fiche at its first reading, its sections not reached yet
- **WHEN** a section is chosen in the « Sommaire »
- **THEN** every title is at its place before the page moves, and VoiceOver is on the title chosen

## REMOVED Requirements

### Requirement: What a fiche opens on arrives once
**Reason**: its scenario « A fiche opened by the zoom does not arrive » no longer holds: most fiches never read are now opened from a card, and they arrive as it grows, as Ghislain chose on the mock-up of 25 December 2026.
**Migration**: replaced by « The first screen of a fiche arrives once », which keeps its three other scenarios. A fiche opened from a card of the review is still simply there.

## ADDED Requirements

### Requirement: The first screen of a fiche arrives once
A fiche opened before any of it was read SHALL bring in turn its header with its origin, then its essential (the portions of a recipe), then its facts: each rises by 24 points and fades in, in 400 ms, 60 ms after the one before; with reduced motion they only fade in, together, in 160 ms. Everything else is there at once. A fiche of which 1 % or more was read, or that is « Lu », SHALL be simply there, its sections further down too, as SHALL a fiche opened again since the app started, even left unread, one that another analysis brings while the item is open, and the first screen of a fiche opened from a card of the review. One that grows from another card SHALL arrive as it grows. What arrives MUST be visible by default: a movement that does not start hides nothing (RG-76, ADR-0051).

#### Scenario: The first screen arrives in turn
- **GIVEN** a `place` fiche never read
- **WHEN** it is opened
- **THEN** its header and its origin arrive at once, « À faire » 60 ms later and its facts 120 ms later, and each is visible even if its movement does not start

#### Scenario: A fiche already read does not arrive again
- **GIVEN** a fiche read up to 40 %, another one « Lu », one just read up to 40 % and left, and one just opened and left unread
- **WHEN** each is opened
- **THEN** its first screen and every section further down are at their place, fully visible, and none moves when scrolled into view

#### Scenario: A fiche that comes while the item is open is simply there
- **GIVEN** an item open without fiche, and a fiche open that a sync replaces by another analysis
- **WHEN** the fiche comes
- **THEN** no part of it arrives nor waits for the scroll

#### Scenario: A fiche never read arrives as its card grows
- **GIVEN** the app just started, a fiche in progress at 0 %, one to read and a forgotten one, never read
- **WHEN** each is opened from its card of Aujourd'hui, then another from a card of the review
- **THEN** the first screen of the three arrives in turn, and that of the last is at its place at once

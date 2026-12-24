## MODIFIED Requirements

### Requirement: The cover of a fiche fills the width and follows the scroll
The cover of a fiche SHALL be as wide as the screen, right under the native bar. Pulled down at the top, it SHALL grow from its lower edge to fill the space opened, and come back with the finger; scrolled, its image SHALL leave slower than the text, inside its frame. The place of the text below it MUST NOT depend on any of this. It SHALL stay still with reduced motion, and MUST NOT grow in a fiche opened by a zoom, from a card of the review or from a large cover of Aujourd'hui, where pulling down closes the fiche. Without a cover, the pattern of the item SHALL do the same (`item-covers`); the fiche of a captured image has neither: it shows the image itself, which does not follow the scroll (RG-76, RG-147, ADR-0051).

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

### Requirement: What a fiche opens on arrives once
A fiche opened before any of it was read SHALL bring in turn its header with its origin, then its essential (the portions of a recipe), then its facts: each rises by 24 points and fades in, in 400 ms, 60 ms after the one before; with reduced motion they only fade in, together, in 160 ms. Everything else is there at once. A fiche of which 1 % or more was read, or that is « Lu », SHALL be simply there, its sections further down too, as SHALL a fiche opened again since the app started, even left unread, one that another analysis brings while the item is open, and the first screen of a fiche opened by a zoom, from a card of the review or from a large cover of Aujourd'hui. What arrives MUST be visible by default: a movement that does not start hides nothing (RG-76, ADR-0051).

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

#### Scenario: A fiche opened by the zoom does not arrive
- **GIVEN** the app just started, a fiche in progress at 0 %, and a forgotten one never read
- **WHEN** the first is opened from « Reprendre la lecture », then the second from « Remonté à la surface »
- **THEN** the first screen of the first is at its place at once, and the one of the second arrives in turn

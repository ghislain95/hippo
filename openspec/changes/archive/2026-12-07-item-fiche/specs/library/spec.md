## ADDED Requirements

### Requirement: A card opens the item's fiche
Pressing a card SHALL open the fiche of its item (`item-fiche`) in the same tab; opening an item to read that has a fiche records its reading, so that its card reads « En cours » when the list is shown again (RG-45, RG-75, RG-76).

#### Scenario: A card opens the fiche of its item
- **GIVEN** a link to read with the `tech_article` example fiche
- **WHEN** its card is pressed, then the back button
- **THEN** the TL;DR of its fiche was visible, and the library shows its card « En cours »

## MODIFIED Requirements

### Requirement: The original opens outside the app
« Ouvrir l'original » of the fiche SHALL open the item's URL when it is `http` or `https`, be absent otherwise (a note shows its text, an image its image), and say « Impossible d'ouvrir l'original. » when it fails (RG-02, RG-45).

#### Scenario: The original opens in the browser
- **GIVEN** a link `https://example.com/a`
- **WHEN** « Ouvrir l'original » is pressed
- **THEN** that URL is opened

#### Scenario: Another scheme is never opened
- **GIVEN** items whose URL is null, `javascript:alert(1)` and `file:///etc/hosts`
- **WHEN** each is opened
- **THEN** « Ouvrir l'original » is absent

#### Scenario: An original that does not open is said
- **GIVEN** a link that cannot be opened
- **WHEN** « Ouvrir l'original » is pressed
- **THEN** « Impossible d'ouvrir l'original. » is visible

## REMOVED Requirements

### Requirement: An item opens on what is known of it
**Reason**: the temporary item screen of the `library` change (« La fiche arrive avec la prochaine version. ») is replaced by the fiche (E5-04), which records the reading (RG-75).
**Migration**: a card opens the fiche (« A card opens the item's fiche »); what the item screen showed (header, capture note, text of a note, an item removed while open, an unknown item) is specified by `item-fiche`.

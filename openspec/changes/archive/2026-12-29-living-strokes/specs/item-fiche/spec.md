# Delta

## MODIFIED Requirements

### Requirement: The titles of a fiche rise at its first reading
In a fiche that arrives (« The first screen of a fiche arrives once »), the title of the item SHALL rise from behind its line with its header, and the title of each section further down, then of each block under the fiche, SHALL rise as it enters, once each. Where the first screen does not arrive, a fiche opened from the review included, its titles SHALL be at their place at once. In a fiche already read, or opened again, every title SHALL be at its place at once. The scroll SHALL draw the strokes under the titles, and take them back, whatever the opening and whatever was read (`ink-drawings`). A title SHALL stay what the « Sommaire » and VoiceOver go to, and the one of the item SHALL still be copied by a long press (RG-76, RG-149, ADR-0051).

#### Scenario: The titles of a fiche rise at its first reading
- **GIVEN** a `tech_article` fiche never read, longer than the screen
- **WHEN** it is opened, then scrolled to its end by the user
- **THEN** the title of the item rose with its header, then the one of each section once, as it came into view

#### Scenario: The titles of a fiche already read are simply there
- **GIVEN** a fiche read up to 40 %, another one « Lu », and one never read, opened from a card of the review
- **WHEN** each is opened
- **THEN** no title of its first screen rises; in the first two no title further down does either; in all three the scroll draws the strokes

#### Scenario: The « Sommaire » finds titles at their place
- **GIVEN** a fiche at its first reading, its sections not reached yet
- **WHEN** a section is chosen in the « Sommaire »
- **THEN** every title is at its place before the page moves, and VoiceOver is on the title chosen

### Requirement: What is under a fiche comes as its sections do
At the first reading of a fiche, « Cherché à ta demande », « Comparé à ta demande », « Trouvé sur le web », « Dans tes autres fiches », « Noté par toi », the user's annotations and note, and « L'original » SHALL enter as a section does (`app-motion`), each title with its stroke of ink (`ink-drawings`), and the texts they hold SHALL take their ink. Their buttons SHALL be there with them. None of it MUST move the text above, change the end of the reading, or what the « Sommaire » and VoiceOver go to. A block that a sync brings while the user reads, and all of them in a fiche already read, SHALL be simply there, their strokes alone following the scroll (RG-75, RG-143, RG-144, RG-145, RG-149, RG-155, RG-158).

#### Scenario: The blocks under a fiche enter when the scroll reaches them
- **GIVEN** a fiche never read, with an answer searched, one compared, a web supplement, a linked fiche, annotations and a note, all below the first screen
- **WHEN** the user scrolls to its end
- **THEN** each of these blocks entered once, its title risen from its line with its stroke

#### Scenario: A block that a sync brings while the user reads is simply there
- **GIVEN** a fiche at its first reading, scrolled by the user
- **WHEN** a sync brings its web supplement
- **THEN** the supplement is at its place, its title and its sentences whole

#### Scenario: What is under a fiche does not change its reading
- **GIVEN** the same fiche with and without what is under it, at its first reading
- **WHEN** each is scrolled to the end of its template
- **THEN** both are read to 100 %, and the « Sommaire » goes to each block at its place

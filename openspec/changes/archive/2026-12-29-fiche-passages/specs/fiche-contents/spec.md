## MODIFIED Requirements

### Requirement: The table of contents lists what the fiche really shows
The button SHALL open a sheet « Sommaire » that lists, each whole at any length and at any text size: « Début de la fiche »; the title of each section the template shows, in the order of the screen, an empty list having none, nor a section whose passages the user has all removed; then, apart, what is present below the template, in the order of the screen: « Cherché à ta demande » and « Comparé à ta demande » while a request of the kind is shown, « Trouvé sur le web » while a supplement is shown, « Dans tes autres fiches » while a link is, « Mes annotations », then « Note de capture » or « Texte de la note ». The last title that has reached the top of the visible area, « Début de la fiche » before the first one, SHALL be marked by the words « Tu es ici ». Nothing SHALL be marked as read. « OK » SHALL close the sheet and leave the fiche where it was. It is read from the copy, also offline (RG-42, RG-97, RG-103, RG-143, RG-144, RG-149, RG-158, RG-164).

#### Scenario: Every section shown has its line, in its order
- **GIVEN** in turn the example fiche of each content type with three sections or more, with two free sections where its template allows them
- **WHEN** its « Sommaire » is opened
- **THEN** the lines between « Début de la fiche » and the parts below are exactly the titles of sections of the fiche, in the same order

#### Scenario: An empty list has no line
- **GIVEN** the `tech_article` example with no pitfall and no link, and three other sections
- **WHEN** its « Sommaire » is opened
- **THEN** neither « Pièges » nor « Liens » is listed

#### Scenario: A long title is whole
- **GIVEN** a section whose title has 180 characters, at the largest text size
- **WHEN** the « Sommaire » is opened
- **THEN** the whole title is on its line, with no limit of lines

#### Scenario: Two sections of the same title are two lines
- **GIVEN** a fiche with two sections titled « Installation »
- **WHEN** the second line « Installation » is pressed
- **THEN** the fiche is scrolled to the second of them

#### Scenario: The parts below the fiche are listed when present
- **GIVEN** a note with annotations, and a link without annotation nor capture note, each with a fiche of three sections
- **WHEN** the « Sommaire » of each is opened
- **THEN** the first lists « Mes annotations » then « Texte de la note » last, and the second ends with its last section

#### Scenario: The section being read is said in words
- **GIVEN** a fiche of six sections scrolled until « Pièges », the fourth, is the last title that has reached the top of the visible area
- **WHEN** its « Sommaire » is opened
- **THEN** « Tu es ici » is on the line « Pièges » alone, and VoiceOver reads « Pièges, section 4 sur 6, tu es ici »

#### Scenario: OK leaves the fiche where it was
- **GIVEN** a fiche read to 42 %, its « Sommaire » open
- **WHEN** « OK » is pressed
- **THEN** the fiche is where it was, and no position was sent because of the sheet

#### Scenario: The table of contents is read offline
- **GIVEN** the sync state offline
- **WHEN** the « Sommaire » is opened and a line pressed
- **THEN** the fiche goes to that section

#### Scenario: A table of contents opened for an item that is gone says so
- **WHEN** the sheet is opened with an id the copy does not hold
- **THEN** « Cet élément n'est plus dans ta bibliothèque. » is visible, and « OK » closes it

#### Scenario: The other fiches have their line
- **GIVEN** the fiche of three sections of « Installer Orane », with annotations, linked to « Orane sur un NAS »
- **WHEN** its « Sommaire » is opened, then « Dans tes autres fiches » pressed
- **THEN** « Dans tes autres fiches » was listed after the last section and before « Mes annotations », the fiche is scrolled to this heading, and VoiceOver is asked to go to it

#### Scenario: What was found on the web has its line
- **GIVEN** the fiche of three sections of « Installer Orane », with a web supplement, a link to « Orane sur un NAS » and annotations
- **WHEN** its « Sommaire » is opened, then « Trouvé sur le web » pressed
- **THEN** « Trouvé sur le web » was listed after the last section and before « Dans tes autres fiches », the fiche is scrolled to this heading, and VoiceOver is asked to go to it

#### Scenario: A supplement just removed has no line
- **GIVEN** the same fiche, whose supplement was removed while the sync asked after it has not come
- **WHEN** its « Sommaire » is opened
- **THEN** « Trouvé sur le web » is not listed

#### Scenario: The requests have their lines
- **GIVEN** a fiche of three sections with an answered search, a comparison that waits and a web supplement
- **WHEN** its « Sommaire » is opened, then « Comparé à ta demande » pressed
- **THEN** « Cherché à ta demande », « Comparé à ta demande » and « Trouvé sur le web » were listed in this order after the last section, and the fiche is scrolled to the second

#### Scenario: A section emptied by the user has no line
- **GIVEN** a `tech_article` fiche of four sections, whose pitfalls are all removed
- **WHEN** its « Sommaire » is opened, then one pitfall put back and « Sommaire » opened again
- **THEN** « Pièges » is listed the second time only

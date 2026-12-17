# edition-screen Delta

## ADDED Requirements

### Requirement: The edition leads to the page of the watch
The edition block SHALL end with « Régler ta veille », in every state in which it shows something, which opens the page « Ta veille » in the same tab (RG-122, RG-126).

#### Scenario: The line under the edition opens the page
- **GIVEN** an edition to read, then the same one read
- **WHEN** « Régler ta veille » is pressed on each
- **THEN** the page « Ta veille » is open, and going back shows Aujourd'hui

## MODIFIED Requirements

### Requirement: The edition is scanned by its titles and has an end
Aujourd'hui SHALL show the edition of the edition day: « L'édition du matin », the number of its events and its reading time, « Actualités », « Ta veille », each with its events in the order of the edition, all folded, then « C'est tout pour ce matin » and « Prochaine édition vers 6 h 15. ». A folded event SHALL show its title and, under it, how many media tell it, or the name of the only one (RG-97, RG-114, RG-122).

#### Scenario: An edition is shown by its titles
- **GIVEN** an edition of 6 minutes with two general events, of three media and of one media named « Octet », and a tech event
- **WHEN** Aujourd'hui is shown, the server not answering
- **THEN** « 3 événements · 6 min de lecture », both sections, the three titles in order, « 3 médias », « Octet » and the end are visible, and no sentence is

#### Scenario: Two articles of one media count for one
- **GIVEN** an event of two articles of « Octet » and one of « La Dune »
- **WHEN** Aujourd'hui is shown
- **THEN** the event shows « 2 médias »

### Requirement: What is missing is said without filling
An empty section SHALL say « Rien de marquant. » or « Rien d'utile à tes thèmes. »; a section whose events have no sentence at all, « Les titres seuls, sans texte rédigé. ». An edition without any event SHALL say « Un jour calme : rien à raconter. », or « Les sources n'ont pas pu être lues. » when they could not, without section, end nor « J'ai terminé » (RG-114, RG-116, RG-122).

#### Scenario: A poor day is short and says so
- **GIVEN** an edition of one general event and no tech event
- **WHEN** Aujourd'hui is shown
- **THEN** « 1 événement · 1 min de lecture » is visible, and « Ta veille » says « Rien d'utile à tes thèmes. »

#### Scenario: An edition of titles says so
- **GIVEN** an edition whose general events have sentences, and whose tech events have none
- **WHEN** Aujourd'hui is shown
- **THEN** « Les titres seuls, sans texte rédigé. » is under « Ta veille » only

#### Scenario: An empty edition has nothing to finish
- **GIVEN** an edition without event, then one without event whose sources could not be read
- **WHEN** Aujourd'hui is shown on each
- **THEN** the first says « Un jour calme : rien à raconter. », the second « Les sources n'ont pas pu être lues. », and neither has « J'ai terminé »

#### Scenario: A past edition has the new name of the section
- **GIVEN** a copy that holds an edition received by an earlier version of the app
- **WHEN** it is opened from « Matins précédents », without network
- **THEN** its second section is « Ta veille », and « Veille tech » is nowhere

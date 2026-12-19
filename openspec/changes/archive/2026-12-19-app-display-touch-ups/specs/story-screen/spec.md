## MODIFIED Requirements

### Requirement: Opening the screen marks the event read
Arriving on the screen of an unread event, by its line or by « Précédente » or « Suivante », SHALL mark it read through the queue, with or without network, once. An envelope at the right of the navigation bar SHALL change its state, as in Mail: « Marquer non lue » (`envelope.badge`) on a read event, « Marquer lue » (`envelope.open`) on an unread one, the icons and words of the menu of its line, without a message; an event made unread there SHALL stay unread until its screen is opened again (RG-102, RG-123).

#### Scenario: An event opened is read
- **GIVEN** an unread event, and a server that does not answer
- **WHEN** its line is touched, then « Aujourd'hui »
- **THEN** the bar showed « Marquer non lue », the line has no dot and a grey title, and the queue holds `{"read":true}` for it

#### Scenario: An event made unread on its screen stays unread
- **GIVEN** the screen of an event just opened
- **WHEN** « Marquer non lue » is touched, then « Aujourd'hui »
- **THEN** the bar showed « Marquer lue », no message was shown, and the line has its dot

#### Scenario: A read event opened again sends nothing
- **GIVEN** a read event
- **WHEN** its line is touched
- **THEN** the bar shows « Marquer non lue », and nothing was queued

### Requirement: The screen is usable with VoiceOver and at any text size
The title SHALL be a header, whole at any text size. A tag SHALL be a button whose label starts with what it shows, then names its other media, « La Croix +1, avec Octet »; an article, a link labelled with its medium, its title and what the AI did of it. « Précédente », « Suivante », the envelope, « Garder », « Suivre », « Pas pour moi » and the list of the media SHALL be controls at least 44 points high that name the event. Once « Suivante » or « Précédente » is touched, the focus SHALL be on the new title (RG-122).

#### Scenario: A tag and an article say where they go
- **GIVEN** a sentence of « La Croix » and « Octet », and an article of « Octet » titled « Le marais gagne du terrain » read by the AI
- **WHEN** they are read by their roles
- **THEN** the tag is a button labelled « La Croix +1, avec Octet », and the article a link labelled « Octet, Le marais gagne du terrain, lu par l'IA »

#### Scenario: Every control of the screen is tall enough
- **GIVEN** the screen of an event with sentences, several media and a neighbour on each side, at the largest text size
- **WHEN** it is shown
- **THEN** « Précédente », « Suivante », the envelope, the tags, « Garder », « Suivre », « Pas pour moi » and the list of the media are at least 44 points high, and the title is not cut

#### Scenario: The focus follows Suivante
- **WHEN** « Suivante » is touched
- **THEN** the focus of VoiceOver is on the title of the next event
